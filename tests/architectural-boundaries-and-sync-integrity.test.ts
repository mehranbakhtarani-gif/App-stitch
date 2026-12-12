/**
 * Architectural Boundaries, Sync Loop Prevention, Reporting Isolation & Financial Precision Verification Suite
 *
 * Verifies all four Principal Software Architect constraints:
 *  1. Strict Layer Boundaries (Zero runtime UI-to-OperationalDB bypasses)
 *  2. Zero Infinite Sync Loops (origin:'sync' + depth counter + fingerprint guard) & Ledger Integrity on P2P merge
 *  3. Read-Only Reporting Isolation & Zero Circular Dependencies (Core Accounting <-> Extensions)
 *  4. Pure Shared Utilities (`src/shared/*`) with zero domain/DB coupling & zero floating-point drift
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  allocateProportionalIrr,
  calculateChequeRasGiri,
  isJalaliLeapYear,
  mulDivRoundIrr,
  mulQtyByIrr,
  percentOfIrr,
  roundQtyFixed,
  scaleFiniteDecimalToBigInt,
  sumIrrBigInt,
} from '../src/shared';
import { shouldSuppressLocalOutboxEnqueue } from '../src/hooks/useLocalFirstMeshSync';
import {
  enqueueDexieOutboxItem,
  mergeWorkspacesDeterministicLWW,
  shouldEnqueueOutboxForOrigin,
} from '../src/lib/localFolderDexieDb';
import { selectConfirmedBalancedVouchers } from '../src/lib/accountingReportBuilders';
import { isVoucherStructurallyBalanced } from '../src/lib/accountingEngine';
import {
  deduplicateBulkProductImportRows,
  generateMoadianTaxId22,
  normalizeInventoryProductPayload,
  planBulkStocktakingSummary,
} from '../src/lib/enterpriseAccounting';
import type { Product, Voucher } from '../src/types/accounting';

const root = process.cwd();
let passed = 0;
const testQueue: Array<{ name: string; fn: () => void | Promise<void> }> = [];

function test(name: string, fn: () => void | Promise<void>) {
  testQueue.push({ name, fn });
}

function listTsFilesRecursive(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listTsFilesRecursive(full));
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      results.push(full);
    }
  }
  return results;
}

console.log('\n[Test Suite] Architectural Boundaries, Sync Loop Prevention & Financial Precision\n');

// =========================================================================
// 1. STRICT LAYER BOUNDARIES (NO UI-TO-DB BYPASS)
// =========================================================================
test('1.1 Zero runtime imports of operationalDb anywhere in src/App.tsx or src/components/**', () => {
  const uiFiles = [
    path.join(root, 'src/App.tsx'),
    ...listTsFilesRecursive(path.join(root, 'src/components')),
  ];
  const violations: string[] = [];

  for (const filePath of uiFiles) {
    const src = fs.readFileSync(filePath, 'utf8');
    // Reject dynamic imports of operationalDb
    if (/import\(\s*['"][^'"]*operationalDb['"]\s*\)/.test(src)) {
      violations.push(`${path.relative(root, filePath)} (dynamic import of operationalDb)`);
    }
    // Reject value imports (allow only `import type ... from '...operationalDb'`)
    const importRegex = /^import\s+(?!type\b)[^;]*\bfrom\s+['"][^'"]*operationalDb['"]/gm;
    if (importRegex.test(src)) {
      violations.push(`${path.relative(root, filePath)} (runtime value import from operationalDb)`);
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Found direct UI-to-OperationalDB runtime bypasses: ${violations.join(', ')}`
  );
});

test('1.2 Core views (VouchersView, DashboardView, InvoicesView, InventoryView) have zero storage layer imports', () => {
  const coreViews = [
    'src/components/VouchersView.tsx',
    'src/components/DashboardView.tsx',
    'src/components/InvoicesView.tsx',
    'src/components/InventoryView.tsx',
  ];
  for (const rel of coreViews) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.equal(
      /import\s+(?!type\b)[\s\S]*?from\s+['"][^'"]*(operationalDb|localFolderDexieDb|offlineFirstCore)['"]/.test(src),
      false,
      `${rel} must not import runtime storage modules directly`
    );
  }
});

test('1.3 SystemResetCenter routes local IndexedDB/LocalStorage wipe strictly through RBAC-gated AccountingContext facade', () => {
  const src = fs.readFileSync(path.join(root, 'src/components/SystemResetCenter.tsx'), 'utf8');
  assert.ok(src.includes('purgeLocalStorageAndIndexedDb'));
  assert.equal(src.includes('wipeAllLocalIndexedDbs'), false);
  assert.equal(src.includes('clearHolooLocalStorageKeys'), false);
});

test('1.4 InventoryView delegates all product mutations, bulk import, and costing/stocktaking previews to AccountingContext/EnterpriseAccounting', () => {
  const invSrc = fs.readFileSync(path.join(root, 'src/components/InventoryView.tsx'), 'utf8');
  assert.equal(
    invSrc.includes("from '../lib/accountingEngine'"),
    false,
    'InventoryView must not import accountingEngine directly'
  );
  assert.ok(invSrc.includes('bulkImportProducts'));
  assert.ok(invSrc.includes('estimateStockAdjustmentValue'));
  assert.ok(invSrc.includes('planBulkStocktakingPreview'));
  assert.ok(invSrc.includes('normalizeInventoryProductPayload'));

  // Unit-verify pure EnterpriseAccounting helpers
  const normalized = normalizeInventoryProductPayload(
    {
      name: '  نخ پلی‌استر DTY 150/48  ',
      sku: '  dty-150  ',
      unit: 'کیلوگرم',
      buyPrice: 2_500_000.4,
      sellPrice: 3_100_000.6,
      stock: 10.1 + 20.2,
      reorderPoint: 2.5,
      kgPerCarton: 30,
    },
    { category: 'نخ پلی‌استر DTY', warehouse: 'انبار مرکزی نخ شادآباد' }
  );
  assert.equal(normalized.ok, true);
  if (normalized.ok) {
    assert.equal(normalized.normalizedSku, 'DTY-150');
    assert.equal(normalized.patch.name, 'نخ پلی‌استر DTY 150/48');
    assert.equal(normalized.patch.buyPrice, 2_500_000);
    assert.equal(normalized.patch.sellPrice, 3_100_001);
    assert.equal(normalized.stock, 30.3);
  }

  const existing: Product[] = [
    {
      id: 'p1',
      ownerId: 'demo',
      sku: 'A-100',
      name: 'نخ ویسکوز ۳۰/۱',
      category: 'نخ ویسکوز',
      unit: 'کیلوگرم',
      buyPrice: 1_000_000,
      sellPrice: 1_200_000,
      stock: 10,
      reorderPoint: 2,
      warehouse: 'انبار مرکزی',
      kgPerCarton: 25,
      vatExempt: false,
    },
  ];
  const dedup = deduplicateBulkProductImportRows(
    [
      {
        sku: 'a-100',
        name: 'تکراری',
        category: 'نخ ویسکوز',
        warehouse: 'انبار مرکزی',
        buyPrice: 100,
        sellPrice: 200,
        stock: 1,
        reorderPoint: 1,
      },
      {
        sku: 'B-200',
        name: 'نخ پنبه ۱۰۰٪',
        category: 'نخ پنبه',
        warehouse: 'انبار مرکزی',
        buyPrice: 500_000,
        sellPrice: 650_000,
        stock: 5,
        reorderPoint: 1,
      },
      {
        sku: 'b-200',
        name: 'تکراری داخل فایل',
        category: 'نخ پنبه',
        warehouse: 'انبار مرکزی',
        buyPrice: 500_000,
        sellPrice: 650_000,
        stock: 3,
        reorderPoint: 1,
      },
    ],
    existing
  );
  assert.equal(dedup.uniqueRows.length, 1);
  assert.equal(dedup.uniqueRows[0].product.sku, 'B-200');
  assert.equal(dedup.skippedCount, 2);

  const preview = planBulkStocktakingSummary({
    products: existing,
    bulkCounts: { p1: 12.5 },
    fiscalYear: '1405',
    defaultCostingMethod: 'moving_average',
    accounts: [],
  });
  assert.equal(preview.changedItems, 1);
  assert.equal(preview.surplusValue, 2_500_000);
  assert.equal(preview.shortageValue, 0);
});

// =========================================================================
// 2. PREVENT INFINITE SYNC LOOPS & PRESERVE LEDGER INTEGRITY
// =========================================================================
test('2.1 shouldSuppressLocalOutboxEnqueue blocks sync echo deterministically (origin:sync, depth>0, suppressed hash)', () => {
  const suppressed = new Set<string>(['hash_from_peer_a']);

  // Case A: Active remote import committing (depth > 0)
  assert.equal(
    shouldSuppressLocalOutboxEnqueue({
      activeRemoteImportDepth: 1,
      lastMutationOrigin: 'local',
      payloadHash: 'brand_new_hash',
      lastObservedFingerprint: 'old_hash',
      suppressedSyncFingerprints: new Set(),
    }),
    true
  );

  // Case B: Explicit origin === 'sync' tag
  assert.equal(
    shouldSuppressLocalOutboxEnqueue({
      activeRemoteImportDepth: 0,
      lastMutationOrigin: 'sync',
      payloadHash: 'brand_new_hash',
      lastObservedFingerprint: 'old_hash',
      suppressedSyncFingerprints: new Set(),
    }),
    true
  );

  // Case C: Delayed observer after wall-clock timer expired -> suppressed fingerprint STILL blocks echo!
  assert.equal(
    shouldSuppressLocalOutboxEnqueue({
      activeRemoteImportDepth: 0,
      lastMutationOrigin: 'local',
      payloadHash: 'hash_from_peer_a',
      lastObservedFingerprint: 'different_old_hash',
      suppressedSyncFingerprints: suppressed,
    }),
    true
  );

  // Case D: Genuine local mutation (origin === 'local', depth === 0, unseen hash) MUST be enqueued
  assert.equal(
    shouldSuppressLocalOutboxEnqueue({
      activeRemoteImportDepth: 0,
      lastMutationOrigin: 'local',
      payloadHash: 'genuine_local_voucher_hash',
      lastObservedFingerprint: 'old_hash',
      suppressedSyncFingerprints: suppressed,
    }),
    false
  );
});

test('2.2 OperationalDB propagates explicit MutationOrigin metadata into commits and BroadcastChannel', () => {
  const opDbSrc = fs.readFileSync(path.join(root, 'src/lib/operationalDb.ts'), 'utf8');
  assert.ok(opDbSrc.includes("export type MutationOrigin = 'local' | 'sync' | 'restore' | 'system'"));
  assert.ok(opDbSrc.includes('lastMutationOrigin: mutationOrigin'));
  assert.ok(opDbSrc.includes('broadcastOperationalRevision(nextRevision, options.tabId, mutationOrigin)'));
});

test('2.3 P2P merge rejects unbalanced/corrupt remote vouchers and protects permanent vouchers & atomic accounts', () => {
  const localSnap = JSON.stringify({
    accounts: [
      { id: 'acc_1', code: '10101', title: 'صندوق مرکزی', updatedAt: '2026-01-01T10:00:00.000Z', deviceId: 'dev_a' },
    ],
    vouchers: [
      {
        id: 'v_perm_1',
        voucherNumber: 1,
        date: '1405/01/10',
        status: 'permanent',
        updatedAt: '2026-01-01T10:00:00.000Z',
        deviceId: 'dev_a',
        lines: [
          { accountCode: '10101', debit: 5_000_000, credit: 0 },
          { accountCode: '60101', debit: 0, credit: 5_000_000 },
        ],
      },
    ],
  });

  const remoteSnapWithCorruptAndTamper = JSON.stringify({
    accounts: [
      { id: 'acc_1', code: '10101', title: 'صندوق شعبه', updatedAt: '2026-01-02T10:00:00.000Z', deviceId: 'dev_b' },
    ],
    vouchers: [
      // Attempt to tamper with sealed permanent voucher using newer wall clock
      {
        id: 'v_perm_1',
        voucherNumber: 1,
        date: '1405/01/10',
        status: 'permanent',
        updatedAt: '2026-01-05T10:00:00.000Z',
        deviceId: 'dev_b',
        lines: [
          { accountCode: '10101', debit: 9_000_000, credit: 0 },
          { accountCode: '60101', debit: 0, credit: 9_000_000 },
        ],
      },
      // Corrupt / unbalanced remote voucher (debit 7,000,000 != credit 6,000,000)
      {
        id: 'v_corrupt_99',
        voucherNumber: 99,
        date: '1405/01/12',
        status: 'draft',
        updatedAt: '2026-01-05T12:00:00.000Z',
        deviceId: 'dev_b',
        lines: [
          { accountCode: '10101', debit: 7_000_000, credit: 0 },
          { accountCode: '60101', debit: 0, credit: 6_000_000 },
        ],
      },
    ],
  });

  const merged = mergeWorkspacesDeterministicLWW(localSnap, remoteSnapWithCorruptAndTamper, 'dev_a');
  const mergedObj = JSON.parse(merged.mergedSnapshotJson) as {
    vouchers: Array<{ id: string; lines: Array<{ debit: number; credit: number }> }>;
  };

  // Corrupt unbalanced remote voucher MUST be rejected and NEVER enter merged vouchers
  assert.equal(mergedObj.vouchers.some((v) => v.id === 'v_corrupt_99'), false);
  // Sealed permanent voucher MUST retain original 5,000,000 lines
  const perm = mergedObj.vouchers.find((v) => v.id === 'v_perm_1');
  assert.ok(perm);
  assert.equal(perm.lines[0].debit, 5_000_000);
  // Both rejections MUST be recorded in protectedFinancialConflicts
  assert.equal(merged.protectedFinancialConflicts.length, 2);
  assert.ok(merged.protectedFinancialConflicts.some((c) => c.recordId === 'v_corrupt_99'));
  assert.ok(merged.protectedFinancialConflicts.some((c) => c.recordId === 'v_perm_1'));
});

test('2.4 LocalDeviceDB tags incoming P2P sync writes with origin:"sync" and blocks outbox echo loops', async () => {
  assert.equal(shouldEnqueueOutboxForOrigin('sync'), false);
  assert.equal(shouldEnqueueOutboxForOrigin('local'), true);
  assert.equal(shouldEnqueueOutboxForOrigin('relay'), true);
  assert.equal(shouldEnqueueOutboxForOrigin(undefined), true);

  const suppressed = await enqueueDexieOutboxItem({
    operationId: 'echo_sync_test_1',
    target: 'p2p_mesh',
    originDeviceId: 'holoo-mesh-mehran-phone1',
    origin: 'sync',
    summary: 'must never be echoed',
    payloadHash: 'abc123',
    deliveredToPeers: [],
    requiredPeers: ['holoo-mesh-mehran-laptop'],
    status: 'pending',
    retryCount: 0,
    errorMessage: null,
    voucherCount: 1,
    invoiceCount: 0,
    productCount: 0,
  });
  assert.equal(suppressed.status, 'synced');
  assert.equal(suppressed.errorMessage, 'suppressed_sync_origin_echo');

  const dexieSrc = fs.readFileSync(path.join(root, 'src/lib/localFolderDexieDb.ts'), 'utf8');
  assert.ok(dexieSrc.includes("export type LocalDeviceWriteOrigin = 'local' | 'sync' | 'relay' | 'restore' | 'system'"));
  assert.ok(dexieSrc.includes('options?: { origin?: LocalDeviceWriteOrigin }'));
  assert.ok(dexieSrc.includes('origin: writeOrigin'));
  assert.ok(dexieSrc.includes('export function subscribeLocalDeviceLiveWrite'));

  const meshHookSrc = fs.readFileSync(path.join(root, 'src/hooks/useLocalFirstMeshSync.ts'), 'utf8');
  const syncPersistMatches = meshHookSrc.match(/\{\s*origin:\s*'sync'\s*\}/g) || [];
  assert.ok(
    syncPersistMatches.length >= 4,
    `Expected at least 4 persistTaggedSnapshotToDexie(..., { origin: 'sync' }) calls in useLocalFirstMeshSync.ts, found ${syncPersistMatches.length}`
  );
});

// =========================================================================
// 3. READ-ONLY REPORTING ISOLATION & ZERO CIRCULAR DEPENDENCIES
// =========================================================================
test('3.1 Zero circular import between AccountingContext and WorkspaceExtensionsContext', () => {
  const accCtxSrc = fs.readFileSync(path.join(root, 'src/context/AccountingContext.tsx'), 'utf8');
  assert.equal(
    accCtxSrc.includes("from './WorkspaceExtensionsContext'"),
    false,
    'AccountingContext must NOT import from WorkspaceExtensionsContext'
  );
  assert.ok(
    accCtxSrc.includes("from '../lib/workspaceExtensionsStore'"),
    'AccountingContext must import shared extension keys/state from workspaceExtensionsStore'
  );
});

test('3.2 Core Accounting (enterpriseAccounting.ts) has ZERO upward imports into apexExtensions.ts', () => {
  const entSrc = fs.readFileSync(path.join(root, 'src/lib/enterpriseAccounting.ts'), 'utf8');
  assert.equal(
    entSrc.includes("from './apexExtensions'"),
    false,
    'enterpriseAccounting must NOT import from apexExtensions'
  );
  const taxId = generateMoadianTaxId22('INV-1405-001', '1405/03/15', '411589203411');
  assert.equal(taxId.length, 22);
});

test('3.3 ReportsView has strictly read-only imports (zero DB imports & zero ledger mutations)', () => {
  const reportsSrc = fs.readFileSync(path.join(root, 'src/components/ReportsView.tsx'), 'utf8');
  assert.equal(
    /operationalDb|localFolderDexieDb|offlineFirstCore|createVoucher|updateVoucher|deleteVoucher|createInvoice/.test(
      reportsSrc
    ),
    false,
    'ReportsView must be strictly read-only'
  );
});

test('3.4 selectConfirmedBalancedVouchers filters out drafts and corrupt/unbalanced vouchers', () => {
  const makeVoucher = (
    id: string,
    status: 'permanent' | 'draft',
    lines: Array<{ accountCode: string; debit: number; credit: number }>
  ): Voucher =>
    ({
      id,
      ownerId: 'demo',
      voucherNumber: 1,
      date: '1405/02/01',
      description: id,
      status,
      voucherType: 'general',
      totalDebit: lines.reduce((s, l) => s + l.debit, 0),
      totalCredit: lines.reduce((s, l) => s + l.credit, 0),
      createdAt: '2026-01-01T00:00:00Z',
      lines: lines.map((l, idx) => ({
        id: `${id}_${idx}`,
        accountCode: l.accountCode,
        accountTitle: l.accountCode,
        description: '',
        debit: l.debit,
        credit: l.credit,
      })),
    }) as Voucher;

  const sample: Voucher[] = [
    makeVoucher('v_ok', 'permanent', [
      { accountCode: '10101', debit: 1_000_000, credit: 0 },
      { accountCode: '60101', debit: 0, credit: 1_000_000 },
    ]),
    makeVoucher('v_draft', 'draft', [
      { accountCode: '10101', debit: 500_000, credit: 0 },
      { accountCode: '60101', debit: 0, credit: 500_000 },
    ]),
    makeVoucher('v_corrupt_unbalanced', 'permanent', [
      { accountCode: '10101', debit: 2_000_000, credit: 0 },
      { accountCode: '60101', debit: 0, credit: 1_999_999 },
    ]),
    makeVoucher('v_corrupt_float', 'permanent', [
      { accountCode: '10101', debit: 100.5, credit: 0 },
      { accountCode: '60101', debit: 0, credit: 100.5 },
    ]),
  ];

  assert.equal(isVoucherStructurallyBalanced(sample[0]), true);
  assert.equal(isVoucherStructurallyBalanced(sample[2]), false);
  assert.equal(isVoucherStructurallyBalanced(sample[3]), false);

  const official = selectConfirmedBalancedVouchers(sample, { includeDrafts: false });
  assert.deepEqual(
    official.map((v) => v.id),
    ['v_ok']
  );

  const withDrafts = selectConfirmedBalancedVouchers(sample, { includeDrafts: true });
  assert.deepEqual(
    withDrafts.map((v) => v.id),
    ['v_ok', 'v_draft']
  );
});

// =========================================================================
// 4. PURE SHARED UTILITIES & ZERO FLOATING-POINT FINANCIAL DRIFT
// =========================================================================
test('4.1 All files under src/shared/ have ZERO imports from types/, lib/, context/, hooks/, or components/', () => {
  const sharedFiles = listTsFilesRecursive(path.join(root, 'src/shared'));
  assert.ok(sharedFiles.length >= 4);
  for (const filePath of sharedFiles) {
    const src = fs.readFileSync(filePath, 'utf8');
    const forbidden = /from\s+['"]\.\.\//;
    assert.equal(
      forbidden.test(src),
      false,
      `${path.relative(root, filePath)} must NOT import from parent domain/DB/UI folders`
    );
  }
});

test('4.2 MoneyMath eliminates IEEE-754 decimal midpoint drift and guarantees 0 Rial allocation residual', () => {
  // Classic IEEE-754 binary multiplication traps:
  // 1.015 * 100 === 101.49999999999999 in IEEE-754 float -> Math.round gave 101 (wrong)
  // Exact decimal scaling with Banker's Rounding gives 102n!
  assert.equal(scaleFiniteDecimalToBigInt(1.015, 100, 'test'), 102n);
  // 35.855 * 100 === 3585.4999999999995 -> exact Banker's Rounding gives 3586n!
  assert.equal(scaleFiniteDecimalToBigInt(35.855, 100, 'test'), 3586n);
  // 1.005 * 100 === 100.5 exact midpoint -> Banker's Rounding half-to-even gives 100n!
  assert.equal(scaleFiniteDecimalToBigInt(1.005, 100, 'test'), 100n);

  // Quantity fixed-point rounding eliminates 10.1 + 20.2 = 30.299999999999997 AND midpoint traps
  assert.equal(roundQtyFixed(10.1 + 20.2, 4), 30.3);
  assert.equal(roundQtyFixed(1.015, 2), 1.02);
  assert.equal(roundQtyFixed(35.855, 2), 35.86);

  // Exact BigInt intermediates exceeding 2^53 - 1
  const bigBase = 1_000_000_000_000; // 1 Trillion IRR
  assert.equal(mulDivRoundIrr(bigBase, 333.3333, 999.9999), 333_333_333_333);
  assert.equal(percentOfIrr(1_000_000_000, 0.1, true), 100_000_000);
  assert.equal(mulQtyByIrr(0.1 + 0.2, 10_000), 3_000);

  // Hamilton apportionment: sum(allocated) === totalIrr with ZERO residual drift
  const allocated = allocateProportionalIrr(100_000_001, [1, 1, 1]);
  assert.equal(sumIrrBigInt(allocated), 100_000_001n);
});

test('4.3 BigInt Cheque Ras-Giri avoids 2^53-1 overflow on multi-trillion Rial batches and respects Jalali leap years', () => {
  assert.equal(isJalaliLeapYear(1403), true);
  assert.equal(isJalaliLeapYear(1404), false);
  assert.equal(isJalaliLeapYear(1408), true);

  // 2 cheques of 100 Trillion IRR each (1e14 * 100 days = 1e16 > Number.MAX_SAFE_INTEGER = 9.007e15!)
  const ras = calculateChequeRasGiri(
    [
      { amount: 100_000_000_000_000, dueDate: '1405/01/01' },
      { amount: 100_000_000_000_000, dueDate: '1405/04/11' }, // exactly 103 days later (31+31+31+10)
    ],
    '1405/01/01'
  );
  // Exact midpoint of 0 and 103 is 51.5 -> Banker's Rounding half-to-even = 52 days!
  assert.equal(ras.totalAmount, 200_000_000_000_000);
  assert.equal(ras.weightedDaysFromBase, 52);
  assert.equal(ras.averageDueDate, '1405/02/22');
});

test('4.4 Zero remaining src/ or tests/ imports point to legacy lib/(moneyMath|jalaliCalendar|format)', () => {
  const skipSet = new Set([
    path.join(root, 'src/lib/moneyMath.ts'),
    path.join(root, 'src/lib/jalaliCalendar.ts'),
    path.join(root, 'src/lib/format.ts'),
  ]);
  const allFiles = [
    ...listTsFilesRecursive(path.join(root, 'src')),
    ...listTsFilesRecursive(path.join(root, 'tests')),
  ].filter((f) => !f.startsWith(path.join(root, 'src/shared') + path.sep) && !skipSet.has(f));

  const legacyImportRe = /from\s+['"][^'"]*?(lib\/|\.\/)(moneyMath|jalaliCalendar|format)['"]/;
  const stale: string[] = [];
  for (const f of allFiles) {
    const content = fs.readFileSync(f, 'utf8');
    if (legacyImportRe.test(content)) {
      stale.push(path.relative(root, f));
    }
  }
  assert.deepEqual(stale, [], `Found stale legacy shared utility imports in: ${stale.join(', ')}`);
});

async function main() {
  for (const item of testQueue) {
    try {
      await item.fn();
      passed += 1;
      console.log(`  PASS  ${item.name}`);
    } catch (err) {
      console.error(`  FAIL  ${item.name}`);
      throw err;
    }
  }
  console.log(`\nAll ${passed} architectural boundary, sync-loop, reporting & precision tests passed.\n`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
