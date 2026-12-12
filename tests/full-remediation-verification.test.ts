import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  diffShamsiDays,
  getFiscalYearEndShamsiDate,
  getJalaliMonthLength,
  gregorianToJalali,
  isJalaliLeapYear,
  isValidJalaliDate,
  jalaliToGregorian,
  jalaliToJdn,
  jdnToJalali,
} from '../src/shared/jalaliCalendar';
import {
  calculateEidiAndSeverance,
  computeAuditReport,
  computeBalanceSheet,
  computePartyBalances,
  computeTrialBalance,
  computeVoucherIntegrityHash,
  isValidShamsiDate,
  MAX_VOUCHER_LINES,
  planBulkStocktakingWithCostLayers,
  planProductWarehouseTransferWithVoucher,
  planYearEndClosing,
} from '../src/lib/accountingEngine';
import {
  applyInventoryMovementStep,
  normalizeProductCostState,
} from '../src/lib/inventoryCostingEngine';
import {
  calculateChequeRasGiri,
  dayIndexToShamsi,
  shamsiToDayIndex,
} from '../src/shared/format';
import { getStatutoryParamsForYear } from '../src/lib/iranStatutoryParams';
import {
  allocateDeviceInventoryQuotas,
  checkOfflineQuotaAvailability,
  detectMultiDeviceInventoryOversell,
} from '../src/lib/offlineInventoryQuota';
import {
  analyzeAccountingSnapshotConflict,
  inspectUnacknowledgedLocalMutations,
} from '../src/lib/syncConflictResolver';
import type { Account, Product, Voucher } from '../src/types/accounting';

console.log('=== Running Full Accounting Remediation Verification Suite ===');

// ---------------------------------------------------------------------------
// 1. Exact Jalali Calendar & Leap-Year Arithmetic
// ---------------------------------------------------------------------------
assert.equal(isJalaliLeapYear(1395), true, '1395 SH is a leap year');
assert.equal(isJalaliLeapYear(1399), true, '1399 SH is a leap year');
assert.equal(isJalaliLeapYear(1403), true, '1403 SH is a leap year');
assert.equal(isJalaliLeapYear(1404), false, '1404 SH is NOT a leap year');
assert.equal(isJalaliLeapYear(1405), false, '1405 SH is NOT a leap year');
assert.equal(isJalaliLeapYear(1406), false, '1406 SH is NOT a leap year');
assert.equal(isJalaliLeapYear(1407), false, '1407 SH is NOT a leap year');
assert.equal(isJalaliLeapYear(1408), true, '1408 SH is a leap year');

assert.equal(getJalaliMonthLength(1403, 12), 30);
assert.equal(getJalaliMonthLength(1405, 12), 29);
assert.equal(isValidJalaliDate('1403/12/30'), true);
assert.equal(isValidJalaliDate('1405/12/30'), false, 'Esfand 30 in non-leap year 1405 MUST be rejected');
assert.equal(isValidShamsiDate('1405/12/30'), false, 'accountingEngine.isValidShamsiDate MUST reject 1405/12/30');
assert.equal(isValidJalaliDate('1408/12/30'), true);

// Exact Gregorian round-trip across leap boundary
const gLeap = jalaliToGregorian(1403, 12, 30);
assert.deepEqual(gLeap, { year: 2025, month: 3, day: 20 }, '1403/12/30 SH = 2025-03-20');
const jBack = gregorianToJalali(2025, 3, 20);
assert.deepEqual(jBack, { year: 1403, month: 12, day: 30 });
assert.deepEqual(jdnToJalali(jalaliToJdn(1405, 6, 31)), { year: 1405, month: 6, day: 31 });

// Exact day-diff across leap vs non-leap year-end
assert.equal(diffShamsiDays('1403/12/29', '1404/01/01'), 2, '1403 has 30-day Esfand (2 days from 12/29 to 01/01)');
assert.equal(diffShamsiDays('1404/12/29', '1405/01/01'), 1, '1404 has 29-day Esfand (1 day from 12/29 to 01/01)');

// Cheque Ras-Giri across leap-year boundary
const d1 = shamsiToDayIndex('1403/12/30');
assert.equal(dayIndexToShamsi(d1), '1403/12/30');
const ras = calculateChequeRasGiri(
  [
    { amount: 100_000_000, dueDate: '1403/12/20' },
    { amount: 100_000_000, dueDate: '1404/01/10' },
  ],
  '1403/12/20'
);
// 1403/12/20 -> 1403/12/30 = 10 days + 10 days into Farvardin 1404 = 20 days; midpoint = 10 days -> 1403/12/30
assert.equal(ras.averageDueDate, '1403/12/30', 'Ras-Giri midpoint across leap Esfand must land exactly on 1403/12/30');

// Fiscal-year closing date respects leap years
assert.equal(getFiscalYearEndShamsiDate('1403'), '1403/12/30');
assert.equal(getFiscalYearEndShamsiDate('1405'), '1405/12/29');

const sampleAccounts: Account[] = [
  { id: 'a1', ownerId: 'u1', code: '40101', title: 'فروش کالا', category: 'revenue', level: 'moein', nature: 'credit', isSystem: true, parentCode: '401' },
  { id: 'a2', ownerId: 'u1', code: '50101', title: 'بهای تمام‌شده', category: 'cogs', level: 'moein', nature: 'debit', isSystem: true, parentCode: '501' },
  { id: 'a3', ownerId: 'u1', code: '50201', title: 'سود (زیان) انباشته', category: 'equity', level: 'moein', nature: 'credit', isSystem: true, parentCode: '502' },
];
const sampleVouchers: Voucher[] = [
  {
    id: 'v1',
    ownerId: 'u1',
    voucherNumber: 1,
    date: '1403/11/10',
    fiscalYear: '1403',
    description: 'فروش نمونه',
    voucherType: 'sales',
    status: 'permanent',
    totalDebit: 500_000_000,
    totalCredit: 500_000_000,
    lines: [
      { accountCode: '50101', accountTitle: 'بهای تمام‌شده', description: 'COGS', debit: 300_000_000, credit: 0 },
      { accountCode: '50201', accountTitle: 'سود (زیان) انباشته', description: 'مابه التفاوت', debit: 200_000_000, credit: 0 },
      { accountCode: '40101', accountTitle: 'فروش کالا', description: 'فروش', debit: 0, credit: 500_000_000 },
    ],
  },
];
const closing1403 = planYearEndClosing({
  accounts: sampleAccounts,
  vouchers: sampleVouchers,
  fiscalYear: '1403',
  ownerId: 'u1',
  deviceId: 'dev_test',
  nextVoucherNumber: 2,
});
assert.equal(closing1403.closingVoucher.date, '1403/12/30', 'Leap-year 1403 closing voucher must be dated 1403/12/30');
assert.equal(closing1403.closingVoucher.totalDebit, closing1403.closingVoucher.totalCredit);

// ---------------------------------------------------------------------------
// 2. Authorized Negative Stock Preservation (Never Silently Clamped to 0)
// ---------------------------------------------------------------------------
const negativeProduct: Product = {
  id: 'p_neg',
  ownerId: 'u1',
  sku: 'YRN-NEG-1',
  name: 'نخ پلی‌استر ۳۰۰',
  category: 'پلی‌استر',
  unit: 'کیلوگرم',
  warehouse: 'انبار مرکزی',
  buyPrice: 2_000_000,
  sellPrice: 2_500_000,
  stock: -15,
  inventoryValueIrr: -30_000_000,
  reorderPoint: 10,
  vatExempt: false,
  costingMethod: 'moving_average',
};
const normalizedNeg = normalizeProductCostState(negativeProduct, 'moving_average');
assert.equal(normalizedNeg.stockQty, -15, 'Negative stockQty MUST be preserved, never silently clamped to 0');
assert.equal(normalizedNeg.totalValueIrr, -30_000_000, 'Signed negative inventory value MUST be preserved');

const positiveProduct: Product = { ...negativeProduct, stock: 5, inventoryValueIrr: 10_000_000 };
const stepNeg = applyInventoryMovementStep(
  normalizeProductCostState(positiveProduct, 'moving_average'),
  {
    id: 'mv_neg_test',
    productId: positiveProduct.id,
    kind: 'sale',
    qty: 8,
    date: '1405/02/01',
    allowNegativeStock: true,
  }
);
assert.equal(stepNeg.nextState.stockQty, -3, 'Authorized issue beyond stock preserves -3 deficit');
assert.equal(stepNeg.nextState.totalValueIrr, -6_000_000, 'Authorized issue preserves signed negative value -6,000,000 IRR');

// ---------------------------------------------------------------------------
// 3. Statutory Tax/Labor Verification Metadata & Eidi/Severance Calculation
// ---------------------------------------------------------------------------
const params1405 = getStatutoryParamsForYear('1405');
assert.equal(params1405.verificationStatus, 'provisional_needs_confirmation');
assert.equal(params1405.requiresUserVerification, true);

const eidiNoCap = calculateEidiAndSeverance({
  monthlyBaseSalaryIrr: 150_000_000,
  workedDaysInYear: 365,
  fiscalYear: '1405',
});
assert.equal(eidiNoCap.daysInYear, 365);
assert.equal(eidiNoCap.eidiGrossIrr, 300_000_000);
assert.equal(eidiNoCap.severanceIrr, 150_000_000);
assert.equal(eidiNoCap.requiresAccountantConfirmation, true, 'Must flag accountant confirmation when official Eidi cap is not provided');

const eidiWithConfirmedCap = calculateEidiAndSeverance({
  monthlyBaseSalaryIrr: 150_000_000,
  workedDaysInYear: 183,
  fiscalYear: '1403',
  confirmedStatutoryEidiCeilingIrr: 215_000_000,
});
assert.equal(eidiWithConfirmedCap.daysInYear, 366, 'Leap year 1403 uses 366 days denominator');
assert.equal(eidiWithConfirmedCap.statutoryCeilingApplied, true);
assert.equal(eidiWithConfirmedCap.requiresAccountantConfirmation, false);

// ---------------------------------------------------------------------------
// 4. Zero Cloud Proxy/Firebase/Supabase Footprint Across Runtime Codebase
// ---------------------------------------------------------------------------
const runtimeFiles = [
  'server.ts',
  'src/App.tsx',
  'src/context/AccountingContext.tsx',
  'src/context/WorkspaceExtensionsContext.tsx',
];
for (const file of runtimeFiles) {
  const content = fs.readFileSync(path.join(process.cwd(), file), 'utf8');
  assert.ok(!content.includes("from 'firebase/"), `${file} must NOT import Firebase SDK`);
  assert.ok(!content.includes('firebase/firestore'), `${file} must NOT reference Firestore`);
}
for (const removedFile of [
  'worker/index.js',
  'src/lib/dualCloudSync.ts',
  'src/lib/deviceAuth.ts',
  'src/hooks/useDualCloudSync.ts',
]) {
  assert.equal(fs.existsSync(path.join(process.cwd(), removedFile)), false, `${removedFile} must be removed`);
}

// ---------------------------------------------------------------------------
// 6. 3-Device Simultaneous Concurrency & Conflict Resolution Guard
// ---------------------------------------------------------------------------
const localMultiSnap = JSON.stringify({
  vouchers: [{ id: 'v1', voucherNumber: 1, totalDebit: 500_000, totalCredit: 500_000 }],
  invoices: [{ id: 'inv_m', invoiceNumber: 'M-1', grandTotal: 500_000 }],
  products: [],
  parties: [],
  cheques: [],
});
const remoteMultiSnap = JSON.stringify({
  vouchers: [{ id: 'v1', voucherNumber: 1, totalDebit: 500_000, totalCredit: 500_000 }],
  invoices: [{ id: 'inv_e', invoiceNumber: 'E-1', grandTotal: 750_000 }],
  products: [],
  parties: [],
  cheques: [],
});
const conflictSummaryCheck = analyzeAccountingSnapshotConflict(localMultiSnap, remoteMultiSnap);
assert.equal(conflictSummaryCheck.hasConflicts, true);
const outboxGuardCheck = inspectUnacknowledgedLocalMutations({
  localSnapshotJson: localMultiSnap,
  remoteSnapshotJson: remoteMultiSnap,
  pendingOutboxCount: 1,
});
assert.equal(outboxGuardCheck.hasUnacknowledgedMutations, true);

// ---------------------------------------------------------------------------
// 8. 3-Device Offline Quotas, 10-Stock / 7+6=13 Oversell Quarantine, & Standalone PWA
// ---------------------------------------------------------------------------

// 8B. Independent per-device offline inventory quotas for 10 units across مهران, احسان, مغازه
const quotas = allocateDeviceInventoryQuotas({
  productId: 'p_yarn_10',
  productName: 'دوک نخ ۱۰ عددی',
  totalAvailableStock: 10,
  shares: [
    { deviceId: 'dev_mehran', deviceLabel: 'مهران' },
    { deviceId: 'dev_ehsan', deviceLabel: 'احسان' },
    { deviceId: 'dev_maghazeh', deviceLabel: 'مغازه' },
  ],
});
assert.equal(quotas.length, 3);
const totalAllocated = quotas.reduce((sum, item) => sum + item.allocatedQuotaQty, 0);
assert.equal(totalAllocated, 10, 'Per-device offline quota split across 3 devices must equal total available stock');
const mehranQuota = quotas.find((q) => q.deviceLabel === 'مهران')!;
assert.equal(
  checkOfflineQuotaAvailability({
    productId: 'p_yarn_10',
    productName: 'دوک نخ ۱۰ عددی',
    deviceId: 'dev_mehran',
    deviceLabel: 'مهران',
    requestedQty: 7,
    deviceQuotaQty: mehranQuota.allocatedQuotaQty,
    deviceAlreadySoldOfflineQty: 0,
    allowNegativeStock: false,
  }).allowed,
  false,
  'Offline quota guard MUST stop مهران from selling 7 offline when quota is <= 4'
);
assert.equal(
  checkOfflineQuotaAvailability({
    productId: 'p_yarn_10',
    productName: 'دوک نخ ۱۰ عددی',
    deviceId: 'dev_mehran',
    deviceLabel: 'مهران',
    requestedQty: 7,
    deviceQuotaQty: mehranQuota.allocatedQuotaQty,
    deviceAlreadySoldOfflineQty: 0,
    allowNegativeStock: false,
  }).code,
  'OFFLINE_DEVICE_QUOTA_EXCEEDED'
);

// 8C. Concurrent offline oversell quarantine: Initial stock=10, مهران sells 7 offline + احسان sells 6 offline = 13 > 10
const baselineProducts = [{ id: 'p_yarn_10', name: 'دوک نخ ۱۰ عددی', stock: 10, unit: 'عدد' }];
const baselineInvoices: Array<Record<string, unknown>> = [];
const localProducts = [{ id: 'p_yarn_10', name: 'دوک نخ ۱۰ عددی', stock: 3, unit: 'عدد' }];
const localInvoices = [{
  id: 'inv_m_1',
  invoiceNumber: 'M-101',
  invoiceType: 'sale',
  date: '1405/03/01',
  partyName: 'مشتری مهران',
  items: [{ productId: 'p_yarn_10', productName: 'دوک نخ ۱۰ عددی', quantity: 7 }],
}];
const remoteProducts = [{ id: 'p_yarn_10', name: 'دوک نخ ۱۰ عددی', stock: 4, unit: 'عدد' }];
const remoteInvoices = [{
  id: 'inv_e_1',
  invoiceNumber: 'E-201',
  invoiceType: 'sale',
  date: '1405/03/01',
  partyName: 'مشتری احسان',
  items: [{ productId: 'p_yarn_10', productName: 'دوک نخ ۱۰ عددی', quantity: 6 }],
}];
const oversellReport = detectMultiDeviceInventoryOversell({
  baselineProducts,
  baselineInvoices,
  localProducts,
  remoteProducts,
  localInvoices,
  remoteInvoices,
});
assert.equal(oversellReport.hasOversellConflict, true);
assert.equal(oversellReport.conflicts.length, 1, '10 stock - 7 offline - 6 offline = -3 must flag exactly 1 oversell conflict');
assert.equal(oversellReport.conflicts[0].code, 'INVENTORY_OVERSELL_CONFLICT');
assert.equal(oversellReport.conflicts[0].localSoldQty, 7);
assert.equal(oversellReport.conflicts[0].remoteSoldQty, 6);
assert.equal(oversellReport.conflicts[0].combinedSoldQty, 13);
assert.equal(oversellReport.conflicts[0].resultingCombinedStock, -3);
assert.equal(oversellReport.conflicts[0].shortageQty, 3);
assert.equal(oversellReport.conflicts[0].finalizationBlocked, true);

const baselineSnap = JSON.stringify({ products: baselineProducts, invoices: baselineInvoices });
const localMehranSnap = JSON.stringify({ products: localProducts, invoices: localInvoices });
const remoteEhsanSnap = JSON.stringify({ products: remoteProducts, invoices: remoteInvoices });
const conflictSummary = analyzeAccountingSnapshotConflict(localMehranSnap, remoteEhsanSnap, { baselineSnapshotJson: baselineSnap });
assert.equal(conflictSummary.hasConflicts, true, 'Conflict resolver MUST flag concurrent offline oversell even when invoice IDs do not collide');
assert.equal(conflictSummary.oversellConflicts?.length, 1);

const serverSrc = fs.readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
assert.ok(serverSrc.includes('hasValidCsrfGuard'), 'server.ts must enforce CSRF guard on optional API routes');
assert.ok(!serverSrc.includes('/api/supabase'), 'server.ts must not expose Supabase endpoints');

const opDbSrc = fs.readFileSync(path.join(process.cwd(), 'src/lib/operationalDb.ts'), 'utf8');
const extCtxSrc = fs.readFileSync(path.join(process.cwd(), 'src/context/WorkspaceExtensionsContext.tsx'), 'utf8');
assert.ok(opDbSrc.includes('saveWorkspaceExtensionsIdb') && opDbSrc.includes('loadWorkspaceExtensionsIdb'), 'Issue #16 IDB helpers required');
assert.ok(extCtxSrc.includes('saveWorkspaceExtensionsIdb') && extCtxSrc.includes('loadWorkspaceExtensionsIdb'), 'WorkspaceExtensionsContext must persist & hydrate via IndexedDB');

const accCtxSrc = fs.readFileSync(path.join(process.cwd(), 'src/context/AccountingContext.tsx'), 'utf8');
assert.ok(accCtxSrc.includes('snapshot_payload') && accCtxSrc.includes('collection_name'), 'importBackupJson must support Cloud Snapshot JSON format');
assert.ok(accCtxSrc.includes('assertAnyPermission'), 'AccountingContext mutating paths must enforce RBAC guards');

const vouchersViewSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/VouchersView.tsx'), 'utf8');
assert.ok(vouchersViewSrc.includes('vouchers-bulk-action-toolbar'), 'VouchersView must render Bulk Action toolbar');
assert.ok(vouchersViewSrc.includes('selectAllCheckboxRef') && vouchersViewSrc.includes('.indeterminate = someVisibleSelected'), 'Select-All checkbox must handle indeterminate state');
assert.ok(vouchersViewSrc.includes('bulk-delete-vouchers-title') && vouchersViewSrc.includes('تأیید حذف گروهی اسناد حسابداری'), 'Bulk Delete confirmation dialog must state selected count');
assert.ok(vouchersViewSrc.includes('motion.tr') && vouchersViewSrc.includes('voucherFilterAnimKey'), 'VouchersView table rows must animate smoothly with framer-motion on load & filter');

const viteCfgSrc = fs.readFileSync(path.join(process.cwd(), 'vite.config.ts'), 'utf8');
assert.ok(viteCfgSrc.includes('woff2'), 'VitePWA workbox must precache offline bundled Vazirmatn woff2 fonts');

const pkgLockSrc = fs.readFileSync(path.join(process.cwd(), 'package-lock.json'), 'utf8');
assert.ok(!pkgLockSrc.includes('"node_modules/firebase"'), 'package-lock.json must contain zero Firebase dependencies');

const ciYmlSrc = fs.readFileSync(path.join(process.cwd(), '.github/workflows/ci.yml'), 'utf8');
assert.ok(ciYmlSrc.includes('npm ci'), 'CI workflow must use deterministic npm ci');

const appearanceSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/AppearanceStudioPopover.tsx'), 'utf8');
assert.ok(
  appearanceSrc.includes('backdropBlurPx') &&
    appearanceSrc.includes('--apex-backdrop-blur') &&
    appearanceSrc.includes('apex_appearance_studio_v1'),
  'AppearanceStudioPopover must persist backdropBlurPx in localStorage and apply --apex-backdrop-blur'
);
const indexCssSrc = fs.readFileSync(path.join(process.cwd(), 'src/index.css'), 'utf8');
assert.ok(
  indexCssSrc.includes('var(--apex-backdrop-blur') && indexCssSrc.includes('.apex-currency-unit'),
  'index.css must wire --apex-backdrop-blur across glass surfaces and define .apex-currency-unit'
);
const appTsxSrc = fs.readFileSync(path.join(process.cwd(), 'src/App.tsx'), 'utf8');
assert.ok(
  appTsxSrc.includes('holoo_zen_table_mode_v1') &&
    appTsxSrc.includes('scroll-pt-4') &&
    appTsxSrc.includes('hasBelowBar'),
  'App.tsx must persist zenTableMode, polish scroll-pt-4, and coordinate top-bar dividers'
);
const breadcrumbSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/SmartBreadcrumbBar.tsx'), 'utf8');
assert.ok(
  breadcrumbSrc.includes('TableDensityToggle') && breadcrumbSrc.includes('onToggleZenTableMode'),
  'SmartBreadcrumbBar must surface global TableDensityToggle and Zen full-width mode toggle'
);
assert.ok(
  vouchersViewSrc.includes('vouchers-bulk-action-toolbar') &&
    vouchersViewSrc.includes('activeSelectableVouchers') &&
    vouchersViewSrc.includes('selectedVouchersBulkSummary.draftIds.length === 0') &&
    vouchersViewSrc.includes('cartableSelectAllCheckboxRef'),
  'VouchersView bulk toolbar must stay synced with active visible pool and disable Delete when no drafts are selected'
);
assert.ok(
  accCtxSrc.includes('usedInCheque') &&
    accCtxSrc.includes('usedInSubcontract') &&
    accCtxSrc.includes('usedInAsset') &&
    accCtxSrc.includes('accumulatedDepreciation > 0'),
  'AccountingContext deletion paths must enforce cross-collection referential integrity'
);
assert.ok(
  vouchersViewSrc.includes('sticky top-0') && vouchersViewSrc.includes('formatMoneyParts'),
  'VouchersView must use sticky detail headers and quiet split currency suffixes'
);

// ---------------------------------------------------------------------------
// 9. Stage 8 & Stage 14: Bulk Stocktaking (1, 100, 101, 500, 1000 Items),
//    Inter-Warehouse Transfer Lineage, & Header-vs-Lines Voucher Balance Guard
// ---------------------------------------------------------------------------
assert.equal(MAX_VOUCHER_LINES, 5000, 'MAX_VOUCHER_LINES must be 5000 to support up to 2500 SKUs per bulk stocktaking');

const stocktakingAccounts: Account[] = [
  { id: 'acc_10501', ownerId: 'u1', code: '10501', title: 'موجودی انبار نخ و کالای وارداتی', category: 'asset', level: 'moein', nature: 'debit', isSystem: true, parentCode: '105' },
  { id: 'acc_30501', ownerId: 'u1', code: '30501', title: 'سرمایه اولیه و تراز افتتاحیه', category: 'equity', level: 'moein', nature: 'credit', isSystem: true, parentCode: '305' },
  { id: 'acc_40201', ownerId: 'u1', code: '40201', title: 'درآمد اضافات انبارگردانی و تعدیلات مثبت', category: 'revenue', level: 'moein', nature: 'credit', isSystem: true, parentCode: '402' },
  { id: 'acc_80401', ownerId: 'u1', code: '80401', title: 'کسری باسکول، انبارگردانی و ضایعات نخ', category: 'expense', level: 'moein', nature: 'debit', isSystem: true, parentCode: '804' },
];

for (const batchSize of [1, 100, 101, 500, 1000]) {
  const testProducts: Product[] = [];
  const countItems: Array<{ productId: string; countedStock: number }> = [];
  let initialInventoryTotalIrr = 0;

  for (let i = 1; i <= batchSize; i++) {
    const unitCost = 1_000_000 + (i % 7) * 100_000;
    const initialQty = 20;
    const initialVal = initialQty * unitCost;
    initialInventoryTotalIrr += initialVal;
    const pid = `prd_stk_${batchSize}_${i}`;
    testProducts.push({
      id: pid,
      ownerId: 'u1',
      sku: `SKU-${batchSize}-${i}`,
      name: `نخ تست انبارگردانی #${i}`,
      category: 'پلی‌استر',
      unit: 'کیلوگرم',
      warehouse: 'انبار مرکزی نخ شادآباد',
      buyPrice: unitCost,
      sellPrice: Math.round(unitCost * 1.2),
      stock: initialQty,
      inventoryValueIrr: initialVal,
      reorderPoint: 5,
      vatExempt: false,
      costingMethod: 'fifo',
      costLayers: [
        {
          layerId: `lyr_${pid}`,
          date: '1405/01/01',
          sourceRef: 'open',
          warehouse: 'انبار مرکزی نخ شادآباد',
          originalQty: initialQty,
          remainingQty: initialQty,
          unitCostIrr: unitCost,
          totalCostIrr: initialVal,
        },
      ],
    });
    // Alternate between +2 kg surplus (even) and -3 kg shortage (odd)
    countItems.push({
      productId: pid,
      countedStock: i % 2 === 0 ? initialQty + 2 : initialQty - 3,
    });
  }

  const openingVoucher: Voucher = {
    id: `v_open_${batchSize}`,
    ownerId: 'u1',
    voucherNumber: 1,
    date: '1405/01/01',
    fiscalYear: '1405',
    description: 'سند افتتاحیه انبار',
    voucherType: 'opening',
    status: 'permanent',
    totalDebit: initialInventoryTotalIrr,
    totalCredit: initialInventoryTotalIrr,
    lines: [
      { accountCode: '10501', accountTitle: 'موجودی انبار نخ و کالای وارداتی', description: 'افتتاحیه انبار', debit: initialInventoryTotalIrr, credit: 0 },
      { accountCode: '30501', accountTitle: 'سرمایه اولیه و تراز افتتاحیه', description: 'سرمایه اولیه', debit: 0, credit: initialInventoryTotalIrr },
    ],
  };

  const bulkResult = planBulkStocktakingWithCostLayers({
    items: countItems,
    products: testProducts,
    date: '1405/03/15',
    reason: `انبارگردانی گروهی ${batchSize} قلم`,
    costingMethod: 'fifo',
    allowNegativeStock: false,
    closedFiscalYears: [],
    accounts: stocktakingAccounts,
    ownerId: 'u1',
    batchReferenceId: `stk_batch_${batchSize}`,
    voucherId: `vch_stk_${batchSize}`,
    nextVoucherNumber: 2,
    deviceId: 'dev_mehran',
    fallbackFiscalYear: '1405',
  });

  assert.equal(bulkResult.adjustedCount, batchSize, `All ${batchSize} products must be planned`);
  assert.ok(bulkResult.voucher, `Consolidated voucher must be created for ${batchSize} products`);
  assert.equal(
    bulkResult.voucher!.lines.length,
    batchSize * 2,
    `Consolidated voucher for ${batchSize} products MUST contain ${batchSize * 2} lines without 100-line truncation`
  );
  const sumDebits = bulkResult.voucher!.lines.reduce((s, l) => s + l.debit, 0);
  const sumCredits = bulkResult.voucher!.lines.reduce((s, l) => s + l.credit, 0);
  assert.equal(sumDebits, sumCredits, `Line debits must equal line credits for ${batchSize} products`);
  assert.equal(bulkResult.voucher!.totalDebit, sumDebits, `Header totalDebit must equal sum of all ${batchSize * 2} lines`);
  assert.equal(bulkResult.voucher!.totalCredit, sumCredits, `Header totalCredit must equal sum of all ${batchSize * 2} lines`);
  assert.equal(
    bulkResult.voucher!.integrityHash,
    computeVoucherIntegrityHash(bulkResult.voucher!),
    `Integrity seal must be valid for ${batchSize}-item voucher`
  );

  // Reconcile GL 10501 against subledger after applying deltas
  const postProducts = testProducts.map((p) => {
    const d = bulkResult.productDeltas.get(p.id)!;
    return {
      ...p,
      stock: d.stock,
      buyPrice: d.buyPrice,
      costLayers: d.costLayers,
      inventoryValueIrr: d.inventoryValueIrr,
    };
  });
  const postVouchers = [openingVoucher, bulkResult.voucher!];
  const tb = computeTrialBalance(stocktakingAccounts, postVouchers, { includeDrafts: false, fiscalYear: '1405' });
  const bs = computeBalanceSheet(tb);
  const pb = computePartyBalances([], postVouchers, { includeDrafts: false, fiscalYear: '1405' });
  const audit = computeAuditReport({
    accounts: stocktakingAccounts,
    vouchers: postVouchers,
    invoices: [],
    parties: [],
    products: postProducts,
    cheques: [],
    trialBalance: tb,
    balanceSheet: bs,
    partyBalances: pb,
    fiscalYear: '1405',
  });
  const tbCheck = audit.checks.find((c) => c.id === 'trial-balance');
  assert.equal(tbCheck?.status, 'pass', `Trial balance must be balanced after ${batchSize}-item bulk stocktaking`);
  assert.equal(bs.isBalanced, true, `Balance sheet must be balanced after ${batchSize}-item bulk stocktaking`);
  const invCheck = audit.checks.find((c) => c.id === 'inventory-gl-reconcile');
  assert.equal(invCheck?.status, 'pass', `GL 10501 must reconcile to 0 Rial with inventory subledger for ${batchSize} items`);
  assert.equal(audit.reconciliation.glInventory, audit.reconciliation.subInventory);
}

// 9B. Inter-Warehouse Transfer with Cost Layer Relocation & Transfer Voucher
const whTransferProd: Product = {
  id: 'prd_trf_1',
  ownerId: 'u1',
  sku: 'YRN-TRF-01',
  name: 'نخ فیلامنت ۱۵۰ انتقال انبار',
  category: 'پلی‌استر',
  unit: 'کیلوگرم',
  warehouse: 'انبار مرکزی نخ شادآباد',
  buyPrice: 2_400_000,
  sellPrice: 2_900_000,
  stock: 50,
  inventoryValueIrr: 120_000_000,
  reorderPoint: 10,
  vatExempt: false,
  costingMethod: 'fifo',
  costLayers: [
    {
      layerId: 'lyr_trf_1',
      date: '1405/01/10',
      sourceRef: 'inv_1',
      warehouse: 'انبار مرکزی نخ شادآباد',
      originalQty: 50,
      remainingQty: 50,
      unitCostIrr: 2_400_000,
      totalCostIrr: 120_000_000,
    },
  ],
};

const trfPlan = planProductWarehouseTransferWithVoucher({
  product: whTransferProd,
  targetWarehouse: 'انبار گمرک غرب',
  date: '1405/03/20',
  costingMethod: 'fifo',
  closedFiscalYears: [],
  accounts: stocktakingAccounts,
  ownerId: 'u1',
  referenceId: 'wh_trf_test_01',
  voucherId: 'vch_trf_01',
  nextVoucherNumber: 15,
  deviceId: 'dev_mehran',
});
assert.equal(trfPlan.fromWarehouse, 'انبار مرکزی نخ شادآباد');
assert.equal(trfPlan.toWarehouse, 'انبار گمرک غرب');
assert.equal(trfPlan.transferredValueIrr, 120_000_000);
assert.equal(trfPlan.productDelta.warehouse, 'انبار گمرک غرب');
assert.equal(trfPlan.productDelta.costLayers[0].warehouse, 'انبار گمرک غرب', 'FIFO cost layers MUST relocate to target warehouse');
assert.ok(trfPlan.voucher, 'Inter-warehouse transfer MUST generate an official permanent transfer voucher');
assert.equal(trfPlan.voucher!.totalDebit, 120_000_000);
assert.equal(trfPlan.voucher!.totalCredit, 120_000_000);
assert.equal(trfPlan.voucher!.lines.length, 2);
assert.equal(trfPlan.voucher!.integrityHash, computeVoucherIntegrityHash(trfPlan.voucher!));

console.log('PASS  Full Accounting Remediation Verification Suite (Calendar, Inventory, Statutory, Zero-Cloud, 3-Device Conflict & Oversell Quarantine, Bulk Stocktaking 1..1000 Items, Warehouse Transfers, Issues #16-#20, VouchersView & UI Polish)');
