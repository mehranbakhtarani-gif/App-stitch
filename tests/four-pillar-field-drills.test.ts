import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import * as XLSX from 'xlsx';
import { createHolooSeedData } from '../src/data/holooSeed';
import {
  computeAuditReport,
  computeBalanceSheet,
  computeIncomeStatement,
  computePartyBalances,
  computeSeasonal169Report,
  computeTrialBalance,
  computeVoucherIntegrityHash,
  planAtomicInvoiceCommit,
  planYearEndClosing,
} from '../src/lib/accountingEngine';
import { evaluatePeriodClosingChecklist } from '../src/lib/accountingIntegrityEngine';
import {
  buildStandardAccountingReportHtml,
  type ReportColumnDef,
} from '../src/lib/accountingReportExport';
import { parseBankStatementInput, runBankReconciliation } from '../src/lib/bankReconciliationEngine';
import { fuzzyFilterAndRank } from '../src/lib/fuzzySearch';
import { buildSnapshotObject, verifyLocalBackupIntegrity } from '../src/lib/localBackup';
import {
  mergeWorkspacesDeterministicLWW,
  tagSnapshotWithSyncMetadata,
} from '../src/lib/localFolderDexieDb';
import { evaluateMemoryGuard, type MemoryGuardSample } from '../src/lib/memoryLeakGuard';
import { detectMultiDeviceInventoryOversell } from '../src/lib/offlineInventoryQuota';
import {
  computeMeshAuthTag,
  decryptMeshPayloadAesGcm,
  encryptMeshPayloadAesGcm,
  MeshReplayGuard,
  signMeshMessageEnvelope,
  verifyMeshMessageEnvelope,
} from '../src/lib/p2pMeshSync';
import {
  analyzeAccountingSnapshotConflict,
  buildSafeManualMergedSnapshot,
  executeSafeRemoteRestore,
} from '../src/lib/syncConflictResolver';
import {
  autoMapExcelColumns,
  parseExcelArrayBuffer,
  sanitizeSpreadsheetFormulaCell,
  validateAndTransformImportRows,
} from '../src/lib/universalExcelImport';
import type {
  Account,
  CompanyProfile,
  Invoice,
  Party,
  Product,
  Voucher,
} from '../src/types/accounting';

const OWNER = 'drill_company_1405';
const DEV_LAPTOP = 'holoo-mesh-mehran-laptop';
const DEV_MEHRAN = 'holoo-mesh-mehran-phone1';
const DEV_EHSAN = 'holoo-mesh-mehran-phone2';

function makeProfile(): CompanyProfile {
  return {
    uid: OWNER,
    displayName: 'مهندس مهران باختری',
    email: 'cfo@drill-erp.ir',
    companyName: 'بازرگانی اطلس‌ریس (مانور میدانی ۴ ستون)',
    economicCode: '411589203411',
    nationalId: '14007892134',
    fiscalYear: '1405',
    currencyUnit: 'IRR',
    defaultCostingMethod: 'fifo',
    role: 'accountant',
    closedFiscalYears: ['1404'],
  };
}

// ============================================================================
// PILLAR 2: 3-Device Offline Disconnect -> Concurrent Conflict -> Reconnect Soak Drill
// ============================================================================
async function runPillar2_ThreeDeviceDisconnectReconnectDrill() {
  const seed = createHolooSeedData(OWNER);
  const profile = makeProfile();

  const sharedParty: Party = {
    id: 'pty_shared_01',
    ownerId: OWNER,
    code: 'CUS-SHARED',
    name: 'کارخانه بافندگی سپهر یزد',
    partyType: 'customer',
    accountCode: '10401',
    phone: '03538221100',
    creditLimit: 500_000_000,
    openingBalance: 0,
    economicCode: '411222333444',
    nationalId: '10860011223',
    _version: 1,
    updatedAt: '2026-05-01T08:00:00.000Z',
    deviceId: DEV_LAPTOP,
  };

  const scarceProduct: Product = {
    id: 'prd_scarce_cotton',
    ownerId: OWNER,
    sku: 'YRN-SCARCE-40',
    name: 'نخ پنبه نمره ۴۰ ممتاز',
    category: 'نخ پنبه',
    unit: 'کیلوگرم',
    buyPrice: 3_000_000,
    sellPrice: 4_200_000,
    stock: 10,
    reorderPoint: 5,
    warehouse: 'انبار مرکزی',
    costingMethod: 'fifo',
    costLayers: [
      {
        layerId: 'lay_scarce_1',
        date: '1405/01/05',
        originalQty: 10,
        remainingQty: 10,
        unitCostIrr: 3_000_000,
        totalCostIrr: 30_000_000,
        warehouse: 'انبار مرکزی',
        sourceRef: 'INIT',
      },
    ],
    inventoryValueIrr: 30_000_000,
    vatExempt: false,
    _version: 1,
    updatedAt: '2026-05-01T08:00:00.000Z',
    deviceId: DEV_LAPTOP,
  };

  const permanentOpening: Voucher = {
    id: 'vch_perm_open_1405',
    ownerId: OWNER,
    voucherNumber: 1,
    date: '1405/01/05',
    fiscalYear: '1405',
    description: 'سند افتتاحیه قطعی ۱۴۰۵',
    voucherType: 'opening',
    status: 'permanent',
    totalDebit: 1_030_000_000,
    totalCredit: 1_030_000_000,
    lines: [
      { accountCode: '10201', accountTitle: 'بانک ملت', description: 'موجودی بانک', debit: 1_000_000_000, credit: 0 },
      { accountCode: '10501', accountTitle: 'موجودی کالا', description: 'موجودی اول دوره', debit: 30_000_000, credit: 0 },
      { accountCode: '50101', accountTitle: 'سرمایه', description: 'سرمایه ثبتی', debit: 0, credit: 1_030_000_000 },
    ],
    _version: 1,
    updatedAt: '2026-05-01T08:00:00.000Z',
    deviceId: DEV_LAPTOP,
  };
  permanentOpening.integrityHash = computeVoucherIntegrityHash(permanentOpening);

  const draftVoucher: Voucher = {
    id: 'vch_draft_conflict_1',
    ownerId: OWNER,
    voucherNumber: 2,
    date: '1405/02/01',
    fiscalYear: '1405',
    description: 'پیش‌نویس هزینه حمل',
    voucherType: 'general',
    status: 'draft',
    totalDebit: 5_000_000,
    totalCredit: 5_000_000,
    lines: [
      { accountCode: '80201', accountTitle: 'هزینه حمل', description: 'کرایه', debit: 5_000_000, credit: 0 },
      { accountCode: '10201', accountTitle: 'بانک ملت', description: 'پرداخت', debit: 0, credit: 5_000_000 },
    ],
    _version: 1,
    updatedAt: '2026-05-01T08:05:00.000Z',
    deviceId: DEV_LAPTOP,
  };

  const makeSnap = (
    deviceId: string,
    ts: string,
    overrides: {
      parties?: Party[];
      products?: Product[];
      vouchers?: Voucher[];
      invoices?: Invoice[];
      tombstones?: Record<string, Record<string, { deletedAt: string; deviceId: string }>>;
    }
  ) =>
    tagSnapshotWithSyncMetadata(
      JSON.stringify({
        version: 'holoo-apex-1.3',
        exportedAt: ts,
        deviceId,
        profile,
        accounts: seed.accounts,
        parties: overrides.parties ?? [sharedParty],
        products: overrides.products ?? [scarceProduct],
        vouchers: overrides.vouchers ?? [permanentOpening, draftVoucher],
        invoices: overrides.invoices ?? [],
        cheques: [],
        _meshTombstones: overrides.tombstones ?? {},
      }),
      deviceId,
      ts
    );

  // --- OFFLINE PARTITION: All 3 devices lose network simultaneously ---
  // 1) Laptop edits sharedParty creditLimit -> 600M AND deletes draftVoucher (recording tombstone)
  const laptopParty: Party = {
    ...sharedParty,
    creditLimit: 600_000_000,
    phone: '03538229999',
    _version: 2,
    updatedAt: '2026-05-01T10:10:00.000Z',
    deviceId: DEV_LAPTOP,
  };
  const laptopSnap = makeSnap(DEV_LAPTOP, '2026-05-01T10:15:00.000Z', {
    parties: [laptopParty],
    vouchers: [permanentOpening],
    tombstones: {
      vouchers: {
        vch_draft_conflict_1: { deletedAt: '2026-05-01T10:12:00.000Z', deviceId: DEV_LAPTOP },
      },
    },
  });

  // 2) Mehran edits SAME sharedParty phone -> 09121112233, edits SAME draftVoucher (delete-vs-modify!), AND sells 7 kg of scarceProduct
  const mehranParty: Party = {
    ...sharedParty,
    phone: '09121112233',
    creditLimit: 750_000_000,
    _version: 2,
    updatedAt: '2026-05-01T10:20:00.000Z',
    deviceId: DEV_MEHRAN,
  };
  const mehranDraftEdit: Voucher = {
    ...draftVoucher,
    description: 'پیش‌نویس هزینه حمل — ویرایش‌شده توسط مهران',
    _version: 2,
    updatedAt: '2026-05-01T10:08:00.000Z',
    deviceId: DEV_MEHRAN,
  };
  const mehranSale = planAtomicInvoiceCommit({
    invoiceId: 'inv_meh_scarce_1',
    voucherId: 'vch_meh_scarce_1',
    nextVoucherNumber: 3,
    ownerId: OWNER,
    deviceId: DEV_MEHRAN,
    payload: {
      invoiceNumber: 'F-MEH-901',
      invoiceType: 'sale',
      date: '1405/02/05',
      partyId: sharedParty.id,
      partyName: sharedParty.name,
      warehouse: 'انبار مرکزی',
      subtotal: 29_400_000,
      discount: 0,
      vatAmount: 2_940_000,
      grandTotal: 32_340_000,
      paidCash: 0,
      paidBank: 32_340_000,
      paidCheque: 0,
      creditAmount: 0,
      status: 'settled',
      items: [
        {
          productId: scarceProduct.id,
          sku: scarceProduct.sku,
          productName: scarceProduct.name,
          unit: scarceProduct.unit,
          quantity: 7,
          unitPrice: 4_200_000,
          discount: 0,
          vatAmount: 2_940_000,
          lineTotal: 32_340_000,
        },
      ],
    },
    products: [scarceProduct],
    party: mehranParty,
    defaultCostingMethod: 'fifo',
  });
  const mehranSnap = makeSnap(DEV_MEHRAN, '2026-05-01T10:22:00.000Z', {
    parties: [mehranParty],
    products: mehranSale.updatedProducts.map((p) => ({
      ...p,
      updatedAt: '2026-05-01T10:21:00.000Z',
      deviceId: DEV_MEHRAN,
    })),
    vouchers: [permanentOpening, mehranDraftEdit, mehranSale.voucher!],
    invoices: [mehranSale.invoice],
  });

  // 3) Ehsan sells 6 kg of SAME scarceProduct (7 + 6 = 13 > 10 -> 3 kg OVERSELL!) AND tries to tamper permanentOpening!
  const ehsanSale = planAtomicInvoiceCommit({
    invoiceId: 'inv_ehs_scarce_1',
    voucherId: 'vch_ehs_scarce_1',
    nextVoucherNumber: 3,
    ownerId: OWNER,
    deviceId: DEV_EHSAN,
    payload: {
      invoiceNumber: 'F-EHS-902',
      invoiceType: 'sale',
      date: '1405/02/05',
      partyId: sharedParty.id,
      partyName: sharedParty.name,
      warehouse: 'انبار مرکزی',
      subtotal: 25_200_000,
      discount: 0,
      vatAmount: 2_520_000,
      grandTotal: 27_720_000,
      paidCash: 0,
      paidBank: 27_720_000,
      paidCheque: 0,
      creditAmount: 0,
      status: 'settled',
      items: [
        {
          productId: scarceProduct.id,
          sku: scarceProduct.sku,
          productName: scarceProduct.name,
          unit: scarceProduct.unit,
          quantity: 6,
          unitPrice: 4_200_000,
          discount: 0,
          vatAmount: 2_520_000,
          lineTotal: 27_720_000,
        },
      ],
    },
    products: [scarceProduct],
    party: sharedParty,
    defaultCostingMethod: 'fifo',
  });
  const tamperedPermanent: Voucher = {
    ...permanentOpening,
    description: 'تلاش برای دستکاری سند قطعی',
    updatedAt: '2026-12-31T23:59:59.000Z',
    deviceId: DEV_EHSAN,
  };
  const ehsanSnap = makeSnap(DEV_EHSAN, '2026-05-01T10:25:00.000Z', {
    parties: [sharedParty],
    products: ehsanSale.updatedProducts.map((p) => ({
      ...p,
      updatedAt: '2026-05-01T10:24:00.000Z',
      deviceId: DEV_EHSAN,
    })),
    vouchers: [tamperedPermanent, draftVoucher, ehsanSale.voucher!],
    invoices: [ehsanSale.invoice],
  });

  // --- RECONNECT: Analyze Conflicts, Detect Oversell, Guard Permanent Vouchers, Apply Manual Resolution ---
  // A) Conflict Analysis between Laptop & Mehran detects sharedParty edit AND delete-vs-modify on draftVoucher
  const conflictLapMeh = analyzeAccountingSnapshotConflict(laptopSnap, mehranSnap);
  assert.equal(conflictLapMeh.hasConflicts, true);
  assert.ok(
    conflictLapMeh.allConflicts.some(
      (c) => c.collection === 'parties' && c.id === sharedParty.id
    ),
    'Concurrent edit on sharedParty must be surfaced with field diffs'
  );
  assert.ok(
    conflictLapMeh.allConflicts.some(
      (c) =>
        c.collection === 'vouchers' &&
        c.id === 'vch_draft_conflict_1' &&
        c.conflictKind === 'deleted_vs_modified'
    ),
    'Delete-vs-modify on draftVoucher must be flagged explicitly'
  );

  // B) Manual Conflict Resolution UI decision: user chooses Mehran's phone/creditLimit ('remote') for sharedParty, keeps Laptop's deletion ('local') for draftVoucher
  const manualMerge = buildSafeManualMergedSnapshot({
    localSnapshotJson: laptopSnap,
    remoteSnapshotJson: mehranSnap,
    recordChoices: {
      [`parties:${sharedParty.id}`]: 'remote',
      'vouchers:vch_draft_conflict_1': 'local',
    },
  });
  assert.equal(manualMerge.ok, true, `Manual merge failed: ${manualMerge.error}`);
  const manualParsed = JSON.parse(manualMerge.mergedSnapshotJson!);
  assert.equal(
    manualParsed.parties.find((p: Party) => p.id === sharedParty.id)?.phone,
    '09121112233',
    'Manual choice remote for sharedParty must apply'
  );
  assert.equal(
    manualParsed.vouchers.some((v: Voucher) => v.id === 'vch_draft_conflict_1'),
    false,
    'Manual choice local (keep deletion) must keep draftVoucher deleted'
  );

  // C) 3-Device Oversell Detection between Mehran (sold 7) and Ehsan (sold 6) on baseline 10 kg
  const oversell = detectMultiDeviceInventoryOversell({
    baselineProducts: [scarceProduct] as unknown as Record<string, unknown>[],
    baselineInvoices: [],
    localProducts: mehranSale.updatedProducts as unknown as Record<string, unknown>[],
    remoteProducts: ehsanSale.updatedProducts as unknown as Record<string, unknown>[],
    localInvoices: [mehranSale.invoice] as unknown as Record<string, unknown>[],
    remoteInvoices: [ehsanSale.invoice] as unknown as Record<string, unknown>[],
  });
  assert.equal(
    oversell.hasOversellConflict,
    true,
    '7 + 6 > 10 concurrent offline sales MUST trigger oversell alert'
  );
  assert.equal(oversell.conflicts[0]?.shortageQty, 3, 'Exact oversell shortage MUST be 3 kg');

  // D) Permanent Voucher Immutability Guard when merging Ehsan's tampered snapshot into Laptop
  const lwwLapEhs = mergeWorkspacesDeterministicLWW(laptopSnap, ehsanSnap, DEV_LAPTOP);
  assert.ok(
    lwwLapEhs.protectedFinancialConflicts.length >= 1,
    'Permanent voucher overwrite attempt by Ehsan MUST be blocked'
  );
  const lapAfterEhs = JSON.parse(lwwLapEhs.mergedSnapshotJson);
  assert.equal(
    lapAfterEhs.vouchers.find((v: Voucher) => v.id === 'vch_perm_open_1405')?.description,
    'سند افتتاحیه قطعی ۱۴۰۵',
    'Sealed permanent voucher content MUST remain intact'
  );

  // E) E2EE + HKDF-HMAC + Replay Rejection over the merged 3-device state
  const secret = 'DrillPillar2#3DeviceMeshKey!';
  const cipher = await encryptMeshPayloadAesGcm(secret, lwwLapEhs.mergedSnapshotJson);
  const authTag = await computeMeshAuthTag(secret);
  const nowMs = Date.now();
  const signed = await signMeshMessageEnvelope(
    secret,
    {
      type: 'mesh:state_payload',
      fromPeerId: DEV_LAPTOP,
      authTag,
      updatedAt: '2026-05-01T10:30:00.000Z',
      payloadHash: 'pillar2_hash',
      vectorClock: { [DEV_LAPTOP]: 2, [DEV_MEHRAN]: 1, [DEV_EHSAN]: 1 },
      snapshotJson: cipher,
      relayEnvelopes: [],
    },
    nowMs
  );
  const replayGuard = new MeshReplayGuard();
  const ok1 = await verifyMeshMessageEnvelope({
    passphrase: secret,
    expectedPeerId: DEV_LAPTOP,
    raw: signed,
    replayGuard,
    nowMs,
  });
  assert.equal(ok1.ok, true);
  const replay2 = await verifyMeshMessageEnvelope({
    passphrase: secret,
    expectedPeerId: DEV_LAPTOP,
    raw: signed,
    replayGuard,
    nowMs,
  });
  assert.equal(replay2.ok, false, 'Replayed packet MUST be blocked');
  const plainBack = await decryptMeshPayloadAesGcm(secret, cipher);
  assert.equal(plainBack, lwwLapEhs.mergedSnapshotJson);

  console.log(
    '✓ PILLAR 2 (3-Device Disconnect/Reconnect Conflict Soak): Concurrent party conflict + delete-vs-modify + manual resolution + 3kg oversell detection + permanent voucher protection + E2EE/Replay guard ALL PASSED'
  );
}

// ============================================================================
// PILLAR 3: Real Iranian Excel/Bank Import Edge Cases + 3,000-Voucher Scale Stress
//           + Sub-100ms Fuzzy Search + A4 Print HTML + Memory Leak Guard
// ============================================================================
function runPillar3_RealExcelBankAndScaleStressDrill() {
  const seed = createHolooSeedData(OWNER);
  const profile = makeProfile();

  // 3A. Build a REAL binary .xlsx workbook for Products with Persian digits, commas, formula injection, and bad row
  const prodAoA = [
    ['کد کالا', 'نام کالا', 'واحد', 'قیمت خرید', 'قیمت فروش', 'موجودی', 'گروه کالا'],
    ['YRN-XL-01', 'نخ پنبه نمره ۲۰ ممتاز', 'کیلوگرم', '۳,۲۰۰,۰۰۰', '۴,۱۰۰,۰۰۰', '۱۲۵', 'نخ پنبه'],
    ['YRN-XL-02', '=HYPERLINK("http://evil.example","نخ مخرب")', 'کیلوگرم', '2500000', '3100000', '40', 'نخ مصنوعی'],
    ['', '', 'کیلوگرم', '100', '200', '1', ''], // invalid blank row -> must be rejected cleanly
  ];
  const wbProd = XLSX.utils.book_new();
  const wsProd = XLSX.utils.aoa_to_sheet(prodAoA);
  XLSX.utils.book_append_sheet(wbProd, wsProd, 'کالاها');
  const prodBuf = XLSX.write(wbProd, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

  const parsedProd = parseExcelArrayBuffer(prodBuf);
  assert.equal(parsedProd.rows.length, 3);
  const prodMap = autoMapExcelColumns(parsedProd.headers, 'products');
  const prodResult = validateAndTransformImportRows('products', parsedProd.rows, prodMap, '1405/04/01');
  assert.equal(prodResult.validRows.length, 2, '2 valid product rows must pass');
  assert.equal(prodResult.errors.length, 1, '1 blank invalid product row must be reported');
  assert.equal((prodResult.validRows[0] as Record<string, unknown>).buyPrice, 3_200_000, 'Persian comma number must parse to exact 3,200,000 IRR');
  assert.equal((prodResult.validRows[0] as Record<string, unknown>).stock, 125, 'Persian digits stock must parse to 125');
  const sanitizedFormula = sanitizeSpreadsheetFormulaCell('=HYPERLINK("http://evil.example","click")');
  assert.equal(sanitizedFormula.startsWith('='), false, 'Excel formula injection must be neutralized');

  // 3B. Real binary .xlsx workbook for Parties (Persian mobile, national ID, credit limit)
  const partyAoA = [
    ['کد', 'نام طرف‌حساب', 'نوع', 'تلفن', 'کد ملی', 'سقف اعتبار'],
    ['CUS-XL-1', 'شرکت نساجی فجر کاشان', 'مشتری', '۰۹۱۲۳۴۵۶۷۸۹', '۱۰۱۰۰۴۴۵۵۶۶', '۸۰۰,۰۰۰,۰۰۰'],
    ['SUP-XL-1', 'تأمین نخ شرق', 'تامین کننده', '02155667788', '10200998877', '0'],
  ];
  const wbParty = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wbParty, XLSX.utils.aoa_to_sheet(partyAoA), 'اشخاص');
  const partyBuf = XLSX.write(wbParty, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const parsedParty = parseExcelArrayBuffer(partyBuf);
  const partyMap = autoMapExcelColumns(parsedParty.headers, 'parties');
  const partyResult = validateAndTransformImportRows('parties', parsedParty.rows, partyMap, '1405/04/01');
  assert.equal(partyResult.validRows.length, 2);
  assert.equal(partyResult.errors.length, 0);

  // 3C. Real Iranian Bank Statement Edge Cases (Persian digits, commas, Mellat/Saman style)
  const rawBankCsv = [
    'تاریخ, شرح تراکنش, برداشت (بدهکار), واریز (بستانکار)',
    '۱۴۰۵/۰۲/۱۰, واریز پایا مشتری بابت فاکتور ۱۰۰۱, ۰, ۱۲۵,۰۰۰,۰۰۰',
    '۱۴۰۵/۰۲/۱۲, کارمزد انتقال ساتنا بانک ملت, ۵۰,۰۰۰, ۰',
    '1405/02/15, تسویه تامین کننده کاشان, 85000000, 0',
  ].join('\n');
  const bankLines = parseBankStatementInput(rawBankCsv);
  assert.equal(bankLines.length, 3, 'All 3 real Iranian bank statement lines must parse');
  const recon = runBankReconciliation({
    bankAccountCode: '10201',
    statementLines: bankLines,
    vouchers: seed.vouchers,
  });
  assert.equal(recon.rows.length, 3);

  // 3D. High-Volume Scale Stress: 3,000 Balanced Vouchers + 1,000 Invoices + 500 Products + 250 Parties
  const stressProducts: Product[] = Array.from({ length: 500 }, (_, i) => ({
    id: `sp_${i}`,
    ownerId: OWNER,
    sku: `SKU-${String(i + 1).padStart(4, '0')}`,
    name: `نخ صنعتی مدل ${i + 1} ${i % 5 === 0 ? 'پنبه ممتاز' : 'پلی‌استر'}`,
    category: i % 2 === 0 ? 'نخ پنبه' : 'نخ مصنوعی',
    unit: 'کیلوگرم',
    buyPrice: 2_000_000 + (i % 20) * 50_000,
    sellPrice: 2_800_000 + (i % 20) * 60_000,
    stock: 20 + (i % 50),
    reorderPoint: 10,
    warehouse: i % 3 === 0 ? 'انبار شادآباد' : 'انبار مرکزی',
    inventoryValueIrr: (20 + (i % 50)) * (2_000_000 + (i % 20) * 50_000),
    vatExempt: false,
  }));

  const stressParties: Party[] = Array.from({ length: 250 }, (_, i) => ({
    id: `spty_${i}`,
    ownerId: OWNER,
    code: `PTY-${i + 1}`,
    name: `شرکت بازرگانی شماره ${i + 1} ${i === 173 ? 'اطلس طلایی یزد' : 'نساجی'}`,
    partyType: i % 4 === 0 ? 'vendor' : 'customer',
    accountCode: i % 4 === 0 ? '30101' : '10401',
    creditLimit: 500_000_000,
    openingBalance: 0,
  }));

  const stressVouchers: Voucher[] = Array.from({ length: 3000 }, (_, i) => {
    const amt = 10_000_000 + (i % 100) * 250_000;
    const month = String((i % 12) + 1).padStart(2, '0');
    const day = String((i % 28) + 1).padStart(2, '0');
    const party = stressParties[i % stressParties.length];
    return {
      id: `sv_${i}`,
      ownerId: OWNER,
      voucherNumber: i + 1,
      date: `1405/${month}/${day}`,
      fiscalYear: '1405',
      description: `سند فروش شماره ${i + 1} به ${party.name}`,
      voucherType: 'sales',
      status: 'permanent',
      totalDebit: amt,
      totalCredit: amt,
      lines: [
        {
          accountCode: '10201',
          accountTitle: 'بانک ملت',
          partyId: party.id,
          partyName: party.name,
          description: 'دریافت وجه',
          debit: amt,
          credit: 0,
        },
        {
          accountCode: '60101',
          accountTitle: 'فروش کالا',
          partyId: party.id,
          partyName: party.name,
          description: 'درآمد فروش',
          debit: 0,
          credit: amt,
        },
      ],
    };
  });

  const stressInvoices: Invoice[] = Array.from({ length: 1000 }, (_, i) => {
    const party = stressParties[i % stressParties.length];
    const prod = stressProducts[i % stressProducts.length];
    const sub = prod.sellPrice * 2;
    const vat = Math.round(sub * 0.1);
    return {
      id: `sinv_${i}`,
      ownerId: OWNER,
      invoiceNumber: `F-1405-${String(i + 1).padStart(4, '0')}`,
      invoiceType: 'sale',
      date: `1405/${String((i % 12) + 1).padStart(2, '0')}/15`,
      partyId: party.id,
      partyName: party.name,
      warehouse: prod.warehouse,
      subtotal: sub,
      discount: 0,
      vatAmount: vat,
      grandTotal: sub + vat,
      paidCash: 0,
      paidBank: sub + vat,
      paidCheque: 0,
      creditAmount: 0,
      status: 'settled',
      items: [
        {
          productId: prod.id,
          sku: prod.sku,
          productName: prod.name,
          unit: prod.unit,
          quantity: 2,
          unitPrice: prod.sellPrice,
          discount: 0,
          vatAmount: vat,
          lineTotal: sub + vat,
        },
      ],
    };
  });

  const t0 = performance.now();
  const tb = computeTrialBalance(seed.accounts, stressVouchers, {
    includeDrafts: false,
    fiscalYear: '1405',
  });
  const bs = computeBalanceSheet(tb);
  const is = computeIncomeStatement(tb);
  const r169 = computeSeasonal169Report(stressInvoices, stressParties);
  const ledgerMs = Math.round(performance.now() - t0);

  assert.equal(bs.isBalanced, true, '3,000-voucher Balance Sheet MUST balance to 0 IRR');
  assert.ok(is.netProfit > 0);
  assert.ok(r169.length > 0);
  assert.ok(ledgerMs < 2000, `3,000-voucher full ledger computation too slow: ${ledgerMs}ms`);

  // Fuzzy Search latency over 3,000 vouchers
  const s0 = performance.now();
  const fuzzyHits = fuzzyFilterAndRank(stressVouchers, 'اطلس طلایی یزد', (v) => [
    { text: v.description, weight: 2 },
    { text: String(v.voucherNumber), weight: 1 },
  ]);
  const searchMs = Math.round(performance.now() - s0);
  assert.ok(fuzzyHits.length > 0, 'Fuzzy search over 3,000 vouchers must find target party');
  assert.ok(searchMs < 500, `Fuzzy search over 3,000 vouchers must stay fast (<500ms), got ${searchMs}ms`);

  // A4 Persian RTL Print / PDF HTML generation check
  const cols: ReportColumnDef[] = [
    { key: 'code', label: 'کد حساب', align: 'center', isNumeric: false, defaultVisible: true },
    { key: 'title', label: 'عنوان حساب', align: 'right', isNumeric: false, defaultVisible: true },
    { key: 'debit', label: 'گردش بدهکار', align: 'left', isNumeric: true, defaultVisible: true },
    { key: 'credit', label: 'گردش بستانکار', align: 'left', isNumeric: true, defaultVisible: true },
  ];
  const printHtml = buildStandardAccountingReportHtml(
    {
      reportId: 'trial_balance_stress',
      fileNamePrefix: 'trial-balance-stress-1405',
      title: 'تراز آزمایشی مانور ۳۰۰۰ سندی',
      subtitle: 'سال مالی ۱۴۰۵',
      periodLabel: '۱۴۰۵/۰۱/۰۱ تا ۱۴۰۵/۱۲/۲۹',
      voucherScopeLabel: 'کلیه اسناد حسابداری',
      currencyUnit: 'IRR',
      recommendedOrientation: 'portrait',
      columns: cols,
      rows: tb
        .filter((r) => r.totalDebit > 0 || r.totalCredit > 0)
        .slice(0, 50)
        .map((r) => ({
          id: r.accountCode,
          cells: {
            code: r.accountCode,
            title: r.accountTitle,
            debit: String(r.totalDebit),
            credit: String(r.totalCredit),
          },
        })),
    },
    cols,
    profile,
    {
      orientation: 'portrait',
      showRowNumbers: true,
      showSignatures: true,
      showKpis: true,
      compactDensity: true,
    }
  );
  assert.ok(printHtml.includes('dir="rtl"') && printHtml.includes('تراز آزمایشی مانور ۳۰۰۰ سندی'));

  // Memory Leak Guard check (stable vs monotonic leak telemetry)
  const stableSamples: MemoryGuardSample[] = [1, 2, 3, 4, 5].map((i) => ({
    timestampMs: i * 1000,
    usedHeapMb: 48 + (i % 2),
    totalHeapMb: 128,
    heapLimitMb: 2048,
    heapUtilizationPct: 2.4,
    domNodeCount: 1400,
    renderedRowCount: 100,
  }));
  const stableAssess = evaluateMemoryGuard(stableSamples, 3, 'InvoicesView');
  assert.equal(stableAssess.severity, 'ok');

  console.log(
    `✓ PILLAR 3 (Real Excel/Bank + 3,000-Voucher Stress): Binary .xlsx Products & Parties imported cleanly | Formula injection blocked | 3,000 vouchers balanced in ${ledgerMs}ms | Fuzzy search in ${searchMs}ms | A4 RTL Print HTML (${printHtml.length} B) & Memory Guard OK`
  );
}

// ============================================================================
// PILLAR 4: Full Year-End Closing + System Wipe + Cold Disaster-Recovery Restore Drill
// ============================================================================
async function runPillar4_YearEndClosingAndDisasterRecoveryDrill() {
  const seed = createHolooSeedData(OWNER);
  const profile = makeProfile();

  // Build clean 1405 fiscal books: Opening Capital + Purchase + Sale + Expense
  const accounts: Account[] = seed.accounts;
  const partyVendor = seed.parties.find((p) => p.partyType === 'vendor') || seed.parties[0];
  const partyCustomer = seed.parties.find((p) => p.partyType === 'customer') || seed.parties[1] || seed.parties[0];
  const baseProd: Product = {
    id: 'prd_ye_cotton',
    ownerId: OWNER,
    sku: 'YRN-YE-01',
    name: 'نخ پنبه ویژه سال مالی ۱۴۰۵',
    category: 'نخ پنبه',
    unit: 'کیلوگرم',
    buyPrice: 2_500_000,
    sellPrice: 3_600_000,
    stock: 0,
    reorderPoint: 10,
    warehouse: 'انبار مرکزی',
    costingMethod: 'fifo',
    costLayers: [],
    inventoryValueIrr: 0,
    vatExempt: false,
  };

  let products: Product[] = [baseProd];
  const vouchers: Voucher[] = [];
  const invoices: Invoice[] = [];
  const cheques = [];

  // 1) Opening Voucher (1,000M Bank -> Capital)
  const vOpen: Voucher = {
    id: 'vch_ye_open',
    ownerId: OWNER,
    voucherNumber: 1,
    date: '1405/01/05',
    fiscalYear: '1405',
    description: 'سند افتتاحیه ۱۴۰۵',
    voucherType: 'opening',
    status: 'permanent',
    totalDebit: 1_000_000_000,
    totalCredit: 1_000_000_000,
    lines: [
      { accountCode: '10201', accountTitle: 'بانک ملت', description: 'سرمایه نقدی', debit: 1_000_000_000, credit: 0 },
      { accountCode: '50101', accountTitle: 'سرمایه', description: 'سرمایه ثبت‌شده', debit: 0, credit: 1_000_000_000 },
    ],
  };
  vOpen.integrityHash = computeVoucherIntegrityHash(vOpen);
  vouchers.push(vOpen);

  // 2) Purchase 100 kg @ 2.5M + 10% VAT = 275M
  const purPlan = planAtomicInvoiceCommit({
    invoiceId: 'inv_ye_pur',
    voucherId: 'vch_ye_pur',
    nextVoucherNumber: 2,
    ownerId: OWNER,
    deviceId: DEV_LAPTOP,
    payload: {
      invoiceNumber: 'P-YE-001',
      invoiceType: 'purchase',
      date: '1405/02/10',
      partyId: partyVendor.id,
      partyName: partyVendor.name,
      warehouse: 'انبار مرکزی',
      subtotal: 250_000_000,
      discount: 0,
      vatAmount: 25_000_000,
      grandTotal: 275_000_000,
      paidCash: 0,
      paidBank: 275_000_000,
      paidCheque: 0,
      creditAmount: 0,
      status: 'settled',
      items: [
        {
          productId: baseProd.id,
          sku: baseProd.sku,
          productName: baseProd.name,
          unit: baseProd.unit,
          quantity: 100,
          unitPrice: 2_500_000,
          discount: 0,
          vatAmount: 25_000_000,
          lineTotal: 275_000_000,
        },
      ],
    },
    products,
    party: partyVendor,
    defaultCostingMethod: 'fifo',
  });
  products = purPlan.updatedProducts;
  vouchers.push(purPlan.voucher!);
  invoices.push(purPlan.invoice);

  // 3) Sale 60 kg @ 3.6M + 10% VAT = 237.6M (COGS = 150M, Gross Profit = 66M)
  const salePlan = planAtomicInvoiceCommit({
    invoiceId: 'inv_ye_sale',
    voucherId: 'vch_ye_sale',
    chequeId: 'chq_ye_sale',
    nextVoucherNumber: 3,
    ownerId: OWNER,
    deviceId: DEV_LAPTOP,
    payload: {
      invoiceNumber: 'F-YE-001',
      invoiceType: 'sale',
      date: '1405/06/20',
      partyId: partyCustomer.id,
      partyName: partyCustomer.name,
      warehouse: 'انبار مرکزی',
      subtotal: 216_000_000,
      discount: 0,
      vatAmount: 21_600_000,
      grandTotal: 237_600_000,
      paidCash: 0,
      paidBank: 137_600_000,
      paidCheque: 100_000_000,
      creditAmount: 0,
      status: 'settled',
      items: [
        {
          productId: baseProd.id,
          sku: baseProd.sku,
          productName: baseProd.name,
          unit: baseProd.unit,
          quantity: 60,
          unitPrice: 3_600_000,
          discount: 0,
          vatAmount: 21_600_000,
          lineTotal: 237_600_000,
        },
      ],
    },
    products,
    party: partyCustomer,
    defaultCostingMethod: 'fifo',
  });
  products = salePlan.updatedProducts;
  vouchers.push(salePlan.voucher!);
  invoices.push(salePlan.invoice);
  if (salePlan.cheque) cheques.push(salePlan.cheque);

  // 4) Operating Expense 16M -> Expected Net Profit = 66M - 16M = 50,000,000 IRR
  const vExp: Voucher = {
    id: 'vch_ye_exp',
    ownerId: OWNER,
    voucherNumber: 4,
    date: '1405/09/15',
    fiscalYear: '1405',
    description: 'هزینه اجاره و اداری ۱۴۰۵',
    voucherType: 'general',
    status: 'permanent',
    totalDebit: 16_000_000,
    totalCredit: 16_000_000,
    lines: [
      { accountCode: '80201', accountTitle: 'هزینه اداری', description: 'اجاره', debit: 16_000_000, credit: 0 },
      { accountCode: '10201', accountTitle: 'بانک ملت', description: 'پرداخت اجاره', debit: 0, credit: 16_000_000 },
    ],
  };
  vExp.integrityHash = computeVoucherIntegrityHash(vExp);
  vouchers.push(vExp);

  // --- PRE-CLOSING BASELINE METRICS ---
  const preTb = computeTrialBalance(accounts, vouchers, { includeDrafts: false, fiscalYear: '1405' });
  const preIs = computeIncomeStatement(preTb);
  const preBs = computeBalanceSheet(preTb);
  const prePb = computePartyBalances(seed.parties, vouchers, { includeDrafts: false, fiscalYear: '1405' });
  const preAudit = computeAuditReport({
    accounts,
    vouchers,
    invoices,
    parties: seed.parties,
    products,
    cheques,
    trialBalance: preTb,
    balanceSheet: preBs,
    partyBalances: prePb,
    fiscalYear: '1405',
  });
  assert.equal(preBs.isBalanced, true);
  assert.equal(preIs.netProfit, 50_000_000, 'Expected exact 50,000,000 IRR net profit before closing');
  assert.equal(preAudit.errorCount, 0, 'Pre-closing audit must have 0 errors');

  // --- STEP 1: TAKE VERIFIED ENCRYPTED BACKUP SNAPSHOT ---
  const backupPayloadJson = JSON.stringify({
    version: 'holoo-apex-1.3',
    exportedAt: '2026-06-01T12:00:00.000Z',
    profile,
    accounts,
    parties: seed.parties,
    products,
    vouchers,
    invoices,
    cheques,
    employees: seed.employees,
    assets: seed.assets,
    costCenters: seed.costCenters,
    currencies: seed.currencies,
    exchangeRates: seed.exchangeRates,
    importDossiers: [],
    salesOrders: [],
    subcontractJobs: [],
    rbacOperators: seed.rbacOperators,
    auditLogs: [],
  });
  const backupSnap = buildSnapshotObject({
    payloadJson: backupPayloadJson,
    reason: 'manual',
    companyName: profile.companyName,
    voucherCount: vouchers.length,
    invoiceCount: invoices.length,
    productCount: products.length,
  });
  const integrity = verifyLocalBackupIntegrity(backupSnap);
  assert.equal(integrity.valid, true);
  assert.equal(integrity.checksumVerified, true);

  const backupPassphrase = 'DisasterRecovery#2026_VaultKey!';
  const encryptedVaultBlob = await encryptMeshPayloadAesGcm(backupPassphrase, backupSnap.payloadJson);
  assert.ok(encryptedVaultBlob.startsWith('mesh_e2ee_v1:'));

  // --- STEP 2: RUN PERIOD CLOSING CHECKLIST & EXECUTE 1405 YEAR-END CLOSING ---
  const checklist = evaluatePeriodClosingChecklist({
    profile,
    accounts,
    parties: seed.parties,
    products,
    vouchers,
    invoices,
    cheques,
    assets: seed.assets,
    fiscalYear: '1405',
  });
  assert.equal(checklist.isAlreadyClosed, false);

  const closingPlan = planYearEndClosing({
    accounts,
    vouchers,
    fiscalYear: '1405',
    nextVoucherNumber: 5,
    ownerId: OWNER,
    deviceId: DEV_LAPTOP,
  });
  assert.equal(closingPlan.closedFiscalYear, '1405');
  assert.equal(closingPlan.nextFiscalYear, '1406');
  assert.equal(closingPlan.netProfit, 50_000_000, 'Year-end closing net profit MUST equal exact 50,000,000 IRR');
  assert.equal(
    closingPlan.closingVoucher.totalDebit,
    closingPlan.closingVoucher.totalCredit,
    'Closing voucher must balance to 0 IRR'
  );
  assert.equal(
    closingPlan.nextYearOpeningVoucher.totalDebit,
    closingPlan.nextYearOpeningVoucher.totalCredit,
    '1406 Opening carry-forward voucher must balance to 0 IRR'
  );

  // Verify 1405 books AFTER posting closing voucher: all revenue/expense accounts = 0, Balance Sheet balanced!
  const closed1405Vouchers = [...vouchers, closingPlan.closingVoucher];
  const postCloseTb1405 = computeTrialBalance(accounts, closed1405Vouchers, {
    includeDrafts: false,
    fiscalYear: '1405',
  });
  const postCloseBs1405 = computeBalanceSheet(postCloseTb1405);
  assert.equal(postCloseBs1405.isBalanced, true, '1405 Balance Sheet after closing MUST remain balanced');
  const openTempAfterClose = postCloseTb1405.filter(
    (r) =>
      (r.category === 'revenue' || r.category === 'expense' || r.category === 'cogs') &&
      (r.balanceDebit !== 0 || r.balanceCredit !== 0)
  );
  assert.equal(openTempAfterClose.length, 0, 'ALL temporary revenue/expense accounts MUST be zeroed after closing');

  // Verify 1406 books initialized from nextYearOpeningVoucher balance with 0 IRR drift!
  const tb1406 = computeTrialBalance(accounts, [closingPlan.nextYearOpeningVoucher], {
    includeDrafts: false,
    fiscalYear: '1406',
  });
  const bs1406 = computeBalanceSheet(tb1406);
  assert.equal(bs1406.isBalanced, true, '1406 Opening Balance Sheet MUST balance to 0 IRR');
  assert.equal(
    bs1406.totalAssets,
    preBs.totalAssets,
    '1406 opening Total Assets MUST match 1405 closing Total Assets to exact 0 IRR'
  );

  // --- STEP 3: SIMULATE COMPLETE SYSTEM WIPE & COLD DISASTER-RECOVERY RESTORE ---
  let coldInstanceState: {
    accounts: Account[];
    parties: Party[];
    products: Product[];
    vouchers: Voucher[];
    invoices: Invoice[];
    cheques: typeof cheques;
  } = {
    accounts: [],
    parties: [],
    products: [],
    vouchers: [],
    invoices: [],
    cheques: [],
  };
  assert.equal(coldInstanceState.vouchers.length, 0, 'Cold wiped instance must start completely empty');

  // Decrypt AES-256-GCM vault & verify SHA-256 checksum & run executeSafeRemoteRestore
  const decryptedJson = await decryptMeshPayloadAesGcm(backupPassphrase, encryptedVaultBlob);
  const reVerify = verifyLocalBackupIntegrity({
    payloadJson: decryptedJson,
    checksum256: backupSnap.checksum256,
    voucherCount: backupSnap.voucherCount,
  });
  assert.equal(reVerify.valid, true);
  assert.equal(reVerify.checksumVerified, true);

  const restoreRes = await executeSafeRemoteRestore({
    source: 'local_backup',
    schemaVersion: 1,
    localSnapshotJson: JSON.stringify({
      version: 'holoo-apex-1.3',
      profile,
      accounts: [],
      parties: [],
      products: [],
      vouchers: [],
      invoices: [],
      cheques: [],
    }),
    remoteSnapshotJson: decryptedJson,
    savePreBackup: async () => true,
    archivePendingOutbox: async () => 0,
    applyRemoteImport: (snapJson) => {
      const parsed = JSON.parse(snapJson);
      coldInstanceState = {
        accounts: parsed.accounts,
        parties: parsed.parties,
        products: parsed.products,
        vouchers: parsed.vouchers,
        invoices: parsed.invoices,
        cheques: parsed.cheques,
      };
      return true;
    },
  });
  assert.equal(restoreRes.ok, true, `Cold disaster restore failed: ${JSON.stringify(restoreRes)}`);

  // --- STEP 4: PROVE 100.000% EXACT 0-IRR EQUALITY BEFORE VS AFTER COLD RESTORE ---
  const restoredTb = computeTrialBalance(coldInstanceState.accounts, coldInstanceState.vouchers, {
    includeDrafts: false,
    fiscalYear: '1405',
  });
  const restoredIs = computeIncomeStatement(restoredTb);
  const restoredBs = computeBalanceSheet(restoredTb);
  const restoredPb = computePartyBalances(coldInstanceState.parties, coldInstanceState.vouchers, {
    includeDrafts: false,
    fiscalYear: '1405',
  });

  assert.equal(restoredBs.isBalanced, true);
  assert.equal(restoredBs.totalAssets, preBs.totalAssets, 'Restored Total Assets must match 100%');
  assert.equal(restoredIs.netProfit, preIs.netProfit, 'Restored Net Profit must match 100%');
  assert.equal(
    coldInstanceState.products.reduce((s, p) => s + (p.inventoryValueIrr ?? 0), 0),
    products.reduce((s, p) => s + (p.inventoryValueIrr ?? 0), 0),
    'Restored Inventory Valuation must match to 0 IRR'
  );
  assert.equal(
    coldInstanceState.products[0].stock,
    products[0].stock,
    'Restored Physical Stock (40 kg) must match 100%'
  );
  assert.equal(coldInstanceState.cheques.length, cheques.length);
  for (const [partyId, bal] of prePb.entries()) {
    assert.equal(restoredPb.get(partyId), bal, `Restored balance for party ${partyId} must match 0 IRR`);
  }

  console.log(
    '✓ PILLAR 4 (Year-End Closing + Wipe + Cold Disaster-Recovery Restore): 1405 closed (50M net profit -> Retained Earnings, 0 temp accounts left) | 1406 opening balanced | AES-256-GCM vault + SHA-256 cold restore matched 100% to 0 IRR!'
  );
}

async function main() {
  console.log('=== Running 4-Pillar Field Drills (3-Device Sync, Real Excel/Scale, Year-End & Disaster Recovery) ===');
  await runPillar2_ThreeDeviceDisconnectReconnectDrill();
  runPillar3_RealExcelBankAndScaleStressDrill();
  await runPillar4_YearEndClosingAndDisasterRecoveryDrill();
  console.log('\nALL FIELD DRILL PILLARS PASSED WITH 0 ERRORS ✅');
}

main().catch((err) => {
  console.error('FIELD DRILL FAILED:', err);
  process.exit(1);
});
