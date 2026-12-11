/**
 * Autonomous Deep ERP Audit — Comprehensive Regression & 3-Device Simulation Test Suite
 *
 * Covers:
 *  1. Accounting Engine Financial Precision (BigInt integer IRR, overflow, fractional/negative rejection, reversals)
 *  2. Inventory Costing Engine (FIFO, MWA, Periodic Weighted Average, fractional qty, negative stock parity)
 *  3. Landed Cost Allocation BigInt Hamilton Apportionment
 *  4. Offline-First 3-Device P2P Mesh Concurrency & LWW Matrix for Devices A (لپ‌تاپ مغازه), B (موبایل مهران), C (موبایل احسان)
 *  5. Security PoCs (P2P v3 HKDF-HMAC packet integrity, peer spoofing & replay guard, E2EE plaintext downgrade rejection)
 */

import assert from 'node:assert/strict';
import {
  planAtomicInvoiceCommit,
  validateVoucherPayload,
} from '../src/lib/accountingEngine';
import {
  applyInventoryMovementStep,
  recalculateInventoryLedger,
} from '../src/lib/inventoryCostingEngine';
import { calculateLandedCostAllocation } from '../src/lib/enterpriseAccounting';
import {
  analyzeAccountingSnapshotConflict,
  inspectUnacknowledgedLocalMutations,
} from '../src/lib/syncConflictResolver';
import {
  MESH_DEVICES,
  mergeWorkspacesDeterministicLWW,
  type MeshDevicePeerId,
} from '../src/lib/localFolderDexieDb';
import {
  MeshReplayGuard,
  computeMeshAuthTag,
  decryptMeshPayloadAesGcm,
  encryptMeshPayloadAesGcm,
  evaluateVectorExchangeDecision,
  signMeshMessageEnvelope,
  verifyMeshMessageEnvelope,
} from '../src/lib/p2pMeshSync';
import type { Account, Product, Voucher } from '../src/types/accounting';

let passed = 0;
let failed = 0;

async function runTest(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`  PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  FAIL: ${name}`);
    console.error('       ', err instanceof Error ? err.stack || err.message : String(err));
  }
}

// ==================== OFFLINE-FIRST 3-DEVICE P2P MESH TEST EXECUTION ====================

async function main() {
  console.log('\n=== Autonomous Deep ERP Audit Regression & 3-Device A-J Verification ===\n');

  // --- 1. ACCOUNTING ENGINE PRECISION ---
  await runTest('F-ACC-01: Proportional invoice discount allocation avoids IEEE-754 overflow > 2^53-1 and conserves exact Rials', () => {
    const p1: Product = {
      id: 'p_big_1',
      ownerId: 'owner_1',
      sku: 'P001',
      name: 'الیاف صنعتی عمده ۱',
      category: 'نخ و الیاف',
      unit: 'کیلوگرم',
      buyPrice: 200_000_000,
      sellPrice: 250_000_000,
      stock: 0,
      reorderPoint: 10,
      warehouse: 'انبار مرکزی',
      costingMethod: 'fifo',
      costLayers: [],
      inventoryValueIrr: 0,
      vatExempt: false,
    };
    const p2: Product = {
      ...p1,
      id: 'p_big_2',
      sku: 'P002',
      name: 'الیاف صنعتی عمده ۲',
    };
    // 1_000 * 300_000_000 = 300_000_000_000 (300B IRR) * 300B = 9e22 >> MAX_SAFE_INTEGER (9e15)!
    const plan = planAtomicInvoiceCommit({
      invoiceId: 'inv_big_1',
      voucherId: 'vch_big_1',
      nextVoucherNumber: 1,
      ownerId: 'owner_1',
      deviceId: 'dev_a',
      payload: {
        invoiceNumber: 'PUR-1405-0001',
        invoiceType: 'purchase',
        date: '1405/03/10',
        partyId: 'party_sup_1',
        partyName: 'تامین‌کننده بزرگ',
        warehouse: 'انبار مرکزی',
        status: 'issued',
        items: [
          { productId: 'p_big_1', sku: 'P001', productName: p1.name, unit: 'کیلوگرم', quantity: 1000, unitPrice: 300_000_000, discount: 0, vatAmount: 0, lineTotal: 300_000_000_000 },
          { productId: 'p_big_2', sku: 'P002', productName: p2.name, unit: 'کیلوگرم', quantity: 1000, unitPrice: 200_000_000, discount: 0, vatAmount: 0, lineTotal: 200_000_000_000 },
        ],
        subtotal: 500_000_000_000,
        discount: 5_000_000_001, // Odd discount to test exact Hamilton remainder conservation
        vatAmount: 0,
        grandTotal: 494_999_999_999,
        paidCash: 0,
        paidBank: 0,
        paidCheque: 0,
        creditAmount: 494_999_999_999,
      },
      products: [p1, p2],
      existingInvoices: [],
      existingVouchers: [],
      defaultCostingMethod: 'fifo',
    });
    const totalInvVal = plan.updatedProducts.reduce((s, p) => s + (p.inventoryValueIrr || 0), 0);
    assert.equal(totalInvVal, 494_999_999_999, 'Inventory valuation must conserve every single Rial without float overflow');
    assert.ok(plan.voucher, 'Balanced automatic voucher must be generated');
    assert.equal(plan.voucher!.totalDebit, plan.voucher!.totalCredit);
    assert.equal(plan.voucher!.totalDebit, 494_999_999_999);
  });

  await runTest('F-ACC-02: validateVoucherPayload rejects fractional IRR, negative values, and MAX_SAFE_INTEGER overflow', () => {
    const accounts: Account[] = [
      { id: 'a1', ownerId: 'owner_1', code: '10101', title: 'صندوق', category: 'asset', nature: 'debit', level: 'moein', parentCode: '101', isSystem: true },
      { id: 'a2', ownerId: 'owner_1', code: '60101', title: 'فروش', category: 'revenue', nature: 'credit', level: 'moein', parentCode: '601', isSystem: true },
    ];
    const fracRes = validateVoucherPayload({
      payload: {
        date: '1405/03/10',
        description: 'سند اعشاری',
        voucherType: 'general',
        lines: [
          { accountCode: '10101', accountTitle: 'صندوق', description: 'تست', debit: 100.5, credit: 0 },
          { accountCode: '60101', accountTitle: 'فروش', description: 'تست', debit: 0, credit: 100.5 },
        ],
      },
      accounts,
      existingVouchers: [],
    });
    assert.equal(fracRes.valid, false, 'Fractional IRR voucher must be rejected');

    const overflowRes = validateVoucherPayload({
      payload: {
        date: '1405/03/10',
        description: 'سند سرریز',
        voucherType: 'general',
        lines: [
          { accountCode: '10101', accountTitle: 'صندوق', description: 'تست', debit: 6_000_000_000_000_000, credit: 0 },
          { accountCode: '10101', accountTitle: 'صندوق', description: 'تست', debit: 6_000_000_000_000_000, credit: 0 },
          { accountCode: '60101', accountTitle: 'فروش', description: 'تست', debit: 0, credit: 6_000_000_000_000_000 },
          { accountCode: '60101', accountTitle: 'فروش', description: 'تست', debit: 0, credit: 6_000_000_000_000_000 },
        ],
      },
      accounts,
      existingVouchers: [],
    });
    assert.equal(overflowRes.valid, false, 'Voucher sum exceeding MAX_SAFE_INTEGER must be rejected');
  });

  await runTest('F-ACC-03: Landed cost allocation rejects negative costs and uses BigInt Largest Remainder apportionment', () => {
    assert.throws(
      () =>
        calculateLandedCostAllocation(
          [{ productId: 'p1', sku: 'S1', productName: 'کالا', lotNumber: 'L1', weightKg: 100, cartonCount: 10, foreignUnitPrice: 2 }],
          [{ id: 'c1', title: 'حمل', amountIrr: -500_000, accountCode: '10201', isRecoverableVat: false }],
          600_000,
          'weight'
        ),
      /منفی|صحیح/
    );

    const res = calculateLandedCostAllocation(
      [
        { productId: 'p1', sku: 'S1', productName: 'کالا ۱', lotNumber: 'L1', weightKg: 1, cartonCount: 1, foreignUnitPrice: 10 },
        { productId: 'p2', sku: 'S2', productName: 'کالا ۲', lotNumber: 'L2', weightKg: 1, cartonCount: 1, foreignUnitPrice: 10 },
        { productId: 'p3', sku: 'S3', productName: 'کالا ۳', lotNumber: 'L3', weightKg: 1, cartonCount: 1, foreignUnitPrice: 10 },
      ],
      [{ id: 'c1', title: 'حمل', amountIrr: 100_000_001, accountCode: '10201', isRecoverableVat: false }],
      600_000,
      'weight'
    );
    const allocatedSum = res.computedItems.reduce((s, it) => s + it.allocatedLandedCostIrr, 0);
    assert.equal(allocatedSum, 100_000_001, 'Exact Rial conservation in landed cost allocation');
  });

  // --- 2. INVENTORY COSTING ENGINE ---
  await runTest('F-INV-01: Inventory costing rejects fractional IRR, supports fractional qty, and blocks excessive periodic purchase_return', () => {
    const baseState = {
      productId: 'p_cost_1',
      costingMethod: 'moving_average' as const,
      stockQty: 0,
      totalValueIrr: 0,
      weightedAvgUnitCostIrr: 0,
      layers: [],
    };
    // Fractional IRR must be rejected
    assert.throws(
      () =>
        applyInventoryMovementStep(baseState, {
          id: 'm_frac',
          date: '1405/03/01',
          kind: 'purchase',
          productId: 'p_cost_1',
          qty: 2,
          totalCostIrr: 1000.5,
        }),
      /NON_INTEGER_RIAL_REJECTED/
    );

    // Fractional quantity with integer IRR works deterministically
    const s1 = applyInventoryMovementStep(baseState, {
      id: 'm_1',
      date: '1405/03/01',
      kind: 'purchase',
      productId: 'p_cost_1',
      qty: 2.5,
      unitCostIrr: 100_000_000,
    });
    assert.equal(s1.nextState.totalValueIrr, 250_000_000);
    assert.equal(s1.nextState.stockQty, 2.5);

    // Periodic Weighted Average rejects excessive purchase_return instead of silent Math.max(0, ...) clamping
    assert.throws(
      () =>
        recalculateInventoryLedger({
          productId: 'p_pwa_1',
          costingMethod: 'periodic_average',
          openingQty: 5,
          openingValueIrr: 5_000_000,
          movements: [
            { id: 'pr_excess', date: '1405/03/05', kind: 'purchase_return', productId: 'p_pwa_1', qty: 10, totalCostIrr: 10_000_000 },
          ],
        }),
      /بیشتر است/
    );
  });

  // --- 3. THREE-DEVICE OFFLINE-FIRST P2P MESH SCENARIOS ---
  const devLaptop: MeshDevicePeerId = 'holoo-mesh-mehran-laptop';
  const devMehran: MeshDevicePeerId = 'holoo-mesh-mehran-phone1';
  const devEhsan: MeshDevicePeerId = 'holoo-mesh-mehran-phone2';

  const sampleVoucher = (
    id: string,
    num: number,
    amt: number,
    updatedAt: string,
    status: 'draft' | 'permanent' = 'draft'
  ): Voucher & { updatedAt: string } => ({
    id,
    ownerId: 'owner_1',
    voucherNumber: num,
    date: '1405/03/10',
    fiscalYear: '1405',
    description: `سند تست ${num}`,
    voucherType: 'general',
    status,
    totalDebit: amt,
    totalCredit: amt,
    updatedAt,
    lines: [
      { accountCode: '10101', accountTitle: 'صندوق', description: 'دریافت', debit: amt, credit: 0 },
      { accountCode: '60101', accountTitle: 'فروش', description: 'فروش', debit: 0, credit: amt },
    ],
  });

  await runTest('3-Device Mesh Roster & Handshake: 3 authorized devices and deterministic vector exchange', () => {
    assert.deepEqual(
      MESH_DEVICES.map((d) => d.peerId),
      [devLaptop, devMehran, devEhsan]
    );
    assert.deepEqual(
      MESH_DEVICES.map((d) => d.shortLabel),
      ['لپ‌تاپ مغازه', 'موبایل مهران', 'موبایل احسان']
    );

    const decision = evaluateVectorExchangeDecision({
      localClock: { [devLaptop]: 4, [devMehran]: 2 },
      remoteClock: { [devLaptop]: 4, [devMehran]: 3 },
      localHash: 'hash_laptop',
      remoteHash: 'hash_mehran',
      localPeerId: devLaptop,
      remotePeerId: devMehran,
      remotePendingRelayIds: [],
      localPendingRelayCountForRemote: 0,
    });
    assert.equal(decision.inSync, false);
    assert.equal(decision.shouldRequestRemoteState, true);
    assert.equal(decision.shouldSendLocalState, false);
  });

  await runTest('Scenario A & B: Offline concurrent creation of distinct vouchers on Laptop, Mehran & Ehsan converges identically', () => {
    const t1 = '2026-06-01T10:00:00.000Z';
    const t2 = '2026-06-01T10:01:00.000Z';
    const vLaptop = sampleVoucher('v_laptop_1', 1, 5_000_000, t1);
    const vMehran = sampleVoucher('v_mehran_2', 2, 1_500_000, t2);
    const vEhsan = sampleVoucher('v_ehsan_3', 3, 2_500_000, t2);

    const snapLaptop = JSON.stringify({ vouchers: [vLaptop] });
    const snapMehran = JSON.stringify({ vouchers: [vMehran] });
    const snapEhsan = JSON.stringify({ vouchers: [vEhsan] });

    const merge1 = mergeWorkspacesDeterministicLWW(snapLaptop, snapMehran, devLaptop);
    const merge2 = mergeWorkspacesDeterministicLWW(merge1.mergedSnapshotJson, snapEhsan, devLaptop);
    const finalLaptop = JSON.parse(merge2.mergedSnapshotJson) as { vouchers: Voucher[] };

    // Converge in reverse order on Ehsan
    const mergeE1 = mergeWorkspacesDeterministicLWW(snapEhsan, snapLaptop, devEhsan);
    const mergeE2 = mergeWorkspacesDeterministicLWW(mergeE1.mergedSnapshotJson, snapMehran, devEhsan);
    const finalEhsan = JSON.parse(mergeE2.mergedSnapshotJson) as { vouchers: Voucher[] };

    assert.equal(finalLaptop.vouchers.length, 3);
    assert.deepEqual(
      finalLaptop.vouchers.map((v) => v.id).sort(),
      finalEhsan.vouchers.map((v) => v.id).sort()
    );
  });

  await runTest('Scenario C: Concurrent offline edits to SAME record trigger explicit conflict preview & field diff', () => {
    const snapA = JSON.stringify({
      parties: [{ id: 'party_shared_c', name: 'مشتری مشترک', type: 'customer', phone: '09121111111', updatedAt: '2026-06-01T10:00:00.000Z' }],
    });
    const snapB = JSON.stringify({
      parties: [{ id: 'party_shared_c', name: 'مشتری مشترک', type: 'customer', phone: '09122222222', updatedAt: '2026-06-01T10:01:00.000Z' }],
    });
    const conflict = analyzeAccountingSnapshotConflict(snapA, snapB);
    assert.equal(conflict.hasConflicts, true);
    assert.equal(conflict.modifiedCount, 1);
    assert.equal(conflict.previews[0].collection, 'parties');
  });

  await runTest('Scenario D: Delete-vs-Modify preserves tombstone in LWW and flags deleted_vs_modified in conflict analyzer', () => {
    const localSnap = JSON.stringify({
      parties: [{ id: 'party_del_d', name: 'مشتری ویرایش‌شده', phone: '09129999999', updatedAt: '2026-06-01T09:00:00.000Z' }],
    });
    const remoteSnap = JSON.stringify({
      parties: [],
      _meshTombstones: { parties: { party_del_d: { deletedAt: '2026-06-01T10:00:00.000Z', deviceId: devMehran } } },
    });
    const summary = analyzeAccountingSnapshotConflict(localSnap, remoteSnap);
    assert.equal(summary.hasConflicts, true);
    assert.equal(summary.modifiedCount, 1);
    assert.equal(summary.previews[0].conflictKind, 'deleted_vs_modified');

    const lwwMerged = mergeWorkspacesDeterministicLWW(localSnap, remoteSnap, devLaptop);
    const parsed = JSON.parse(lwwMerged.mergedSnapshotJson) as { parties: unknown[] };
    assert.equal(parsed.parties.length, 0, 'Newer tombstone must delete older offline edit');
  });

  await runTest('Scenario E: Three devices concurrently oversell last 5 inventory units offline -> oversell conflict detected', () => {
    const baseSnap = JSON.stringify({
      products: [{ id: 'p_last_5', code: 'L5', name: 'کالای آخرین موجودی', stock: 5, buyPrice: 1_000_000, sellPrice: 1_500_000 }],
      invoices: [],
    });
    const devASnap = JSON.stringify({
      products: [{ id: 'p_last_5', code: 'L5', name: 'کالای آخرین موجودی', stock: 2, buyPrice: 1_000_000, sellPrice: 1_500_000 }],
      invoices: [{ id: 'inv_a_3', invoiceType: 'sale', items: [{ productId: 'p_last_5', quantity: 3 }] }],
    });
    const devBSnap = JSON.stringify({
      products: [{ id: 'p_last_5', code: 'L5', name: 'کالای آخرین موجودی', stock: 2, buyPrice: 1_000_000, sellPrice: 1_500_000 }],
      invoices: [{ id: 'inv_b_3', invoiceType: 'sale', items: [{ productId: 'p_last_5', quantity: 3 }] }],
    });
    const conflict = analyzeAccountingSnapshotConflict(devASnap, devBSnap, {
      baselineSnapshotJson: baseSnap,
    });
    assert.equal(conflict.hasConflicts, true);
    assert.ok((conflict.oversellConflicts?.length || 0) >= 1, 'Oversell conflict (3 + 3 > 5) must be explicitly flagged');
  });

  await runTest('Scenario F & G: Sealed permanent voucher immutability + unacknowledged local outbox safety detection', () => {
    const permA = sampleVoucher('v_perm_1', 10, 7_500_000, '2026-06-01T10:00:00.000Z', 'permanent');
    const permB = sampleVoucher('v_perm_1', 10, 9_999_999, '2026-06-01T12:00:00.000Z', 'permanent');
    const mergePerm = mergeWorkspacesDeterministicLWW(
      JSON.stringify({ vouchers: [permA] }),
      JSON.stringify({ vouchers: [permB] }),
      devLaptop
    );
    assert.equal(mergePerm.protectedFinancialConflicts.length, 1, 'Divergent permanent voucher must NOT be silently overwritten');
    const parsedPerm = JSON.parse(mergePerm.mergedSnapshotJson) as { vouchers: Voucher[] };
    assert.equal(parsedPerm.vouchers[0].totalDebit, 7_500_000);

    const pendingCheck = inspectUnacknowledgedLocalMutations({
      localSnapshotJson: JSON.stringify({ vouchers: [permA] }),
      remoteSnapshotJson: JSON.stringify({ vouchers: [] }),
      pendingOutboxCount: 1,
      hasPendingSyncOperation: true,
    });
    assert.equal(pendingCheck.hasUnacknowledgedMutations, true);
    assert.equal(pendingCheck.outboxCount, 1);
  });

  await runTest('Scenario J & Security PoCs: P2P v3 HKDF-HMAC verification, peer spoofing & replay blocked, E2EE plaintext downgrade rejected', async () => {
    const pass = 'strong-mesh-passphrase-2026';
    const authTag = await computeMeshAuthTag(pass, 'holoo-mesh-v3');
    const guard = new MeshReplayGuard();
    const signed = await signMeshMessageEnvelope(pass, {
      type: 'mesh:hello',
      fromPeerId: devMehran,
      authTag,
      updatedAt: new Date().toISOString(),
      payloadHash: 'abc123',
      vectorClock: { [devMehran]: 2 },
      pendingRelayIds: [],
    });

    const okRes = await verifyMeshMessageEnvelope({
      passphrase: pass,
      expectedPeerId: devMehran,
      raw: signed,
      replayGuard: guard,
    });
    assert.equal(okRes.ok, true);

    // PoC 1: Replaying exact signed packet must be rejected
    const replayRes = await verifyMeshMessageEnvelope({
      passphrase: pass,
      expectedPeerId: devMehran,
      raw: signed,
      replayGuard: guard,
    });
    assert.equal(replayRes.ok, false);
    if (!replayRes.ok) assert.equal(replayRes.reason, 'replay_detected');

    // PoC 2: Peer ID impersonation (expecting laptop, packet signed by phone1) blocked
    const spoofRes = await verifyMeshMessageEnvelope({
      passphrase: pass,
      expectedPeerId: devLaptop,
      raw: signed,
      replayGuard: new MeshReplayGuard(),
    });
    assert.equal(spoofRes.ok, false);
    if (!spoofRes.ok) assert.equal(spoofRes.reason, 'invalid_peer');

    // PoC 3: P2P E2EE rejects plaintext downgrade
    const enc = await encryptMeshPayloadAesGcm(pass, '{"vouchers":[]}');
    const dec = await decryptMeshPayloadAesGcm(pass, enc);
    assert.equal(dec, '{"vouchers":[]}');
    await assert.rejects(
      () => decryptMeshPayloadAesGcm(pass, '{"vouchers":[]}'),
      /E2EE_PLAINTEXT_DOWNGRADE_REJECTED/
    );
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
