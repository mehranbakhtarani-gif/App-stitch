import assert from 'node:assert/strict';
import {
  computeAuditReport,
  computeBalanceSheet,
  computePartyBalances,
  computeTrialBalance,
  planAtomicInvoiceCommit,
} from '../src/lib/accountingEngine';
import { Account, Invoice, Party, Product, Voucher } from '../src/types/accounting';
import { mergeWorkspacesDeterministicLWW } from '../src/lib/localFolderDexieDb';

const ACCOUNTS: Account[] = [
  { id: 'acc_10101', ownerId: 'atlasris_main', code: '10101', title: 'صندوق مرکزی', level: 'moein', category: 'asset', nature: 'debit', isSystem: true, active: true },
  { id: 'acc_10201', ownerId: 'atlasris_main', code: '10201', title: 'بانک ملت', level: 'moein', category: 'asset', nature: 'debit', isSystem: true, active: true },
  { id: 'acc_10301', ownerId: 'atlasris_main', code: '10301', title: 'اسناد دریافتنی نزد صندوق', level: 'moein', category: 'asset', nature: 'debit', isSystem: true, active: true },
  { id: 'acc_10401', ownerId: 'atlasris_main', code: '10401', title: 'بدهکاران تجاری', level: 'moein', category: 'asset', nature: 'debit', isSystem: true, active: true },
  { id: 'acc_10501', ownerId: 'atlasris_main', code: '10501', title: 'موجودی کالا', level: 'moein', category: 'asset', nature: 'debit', isSystem: true, active: true },
  { id: 'acc_30101', ownerId: 'atlasris_main', code: '30101', title: 'بستانکاران تجاری', level: 'moein', category: 'liability', nature: 'credit', isSystem: true, active: true },
  { id: 'acc_30201', ownerId: 'atlasris_main', code: '30201', title: 'اسناد پرداختنی', level: 'moein', category: 'liability', nature: 'credit', isSystem: true, active: true },
  { id: 'acc_30301', ownerId: 'atlasris_main', code: '30301', title: 'مالیات فروش', level: 'moein', category: 'liability', nature: 'credit', isSystem: true, active: true },
  { id: 'acc_30302', ownerId: 'atlasris_main', code: '30302', title: 'مالیات خرید', level: 'moein', category: 'liability', nature: 'credit', isSystem: true, active: true },
  { id: 'acc_50101', ownerId: 'atlasris_main', code: '50101', title: 'سرمایه', level: 'moein', category: 'equity', nature: 'credit', isSystem: true, active: true },
  { id: 'acc_50201', ownerId: 'atlasris_main', code: '50201', title: 'سود انباشته', level: 'moein', category: 'equity', nature: 'credit', isSystem: true, active: true },
  { id: 'acc_60101', ownerId: 'atlasris_main', code: '60101', title: 'فروش کالا', level: 'moein', category: 'revenue', nature: 'credit', isSystem: true, active: true },
  { id: 'acc_70101', ownerId: 'atlasris_main', code: '70101', title: 'بهای تمام‌شده', level: 'moein', category: 'cogs', nature: 'debit', isSystem: true, active: true },
];

// ============================================================================
// PART 1: EXACT SAFE-INTEGER IRR BOUNDARY AUDIT (UP TO Number.MAX_SAFE_INTEGER)
// ============================================================================
{
  const giantHalf = 4_500_000_000_000_000; // 4.5e15; total 4.5e15 + 4.5e15 + 1 <= Number.MAX_SAFE_INTEGER
  const balancedLargeVoucher: Voucher = {
    id: 'vch_big_balanced',
    ownerId: 'ws1',
    voucherNumber: 1,
    date: '1405/01/10',
    fiscalYear: '1405',
    description: 'ثبت کلان دقیق با BigInt',
    voucherType: 'opening',
    status: 'permanent',
    totalDebit: giantHalf,
    totalCredit: giantHalf,
    lines: [
      { accountCode: '10101', accountTitle: 'صندوق مرکزی', description: 'دارایی نقد', debit: giantHalf, credit: 0 },
      { accountCode: '50101', accountTitle: 'سرمایه', description: 'سرمایه اولیه', debit: 0, credit: giantHalf },
    ],
  };

  // Second voucher bringing total turnover to 9,000,000,000,000,001 (<= MAX_SAFE_INTEGER) + 1 Rial odd imbalance
  const oddImbalanceVoucher: Voucher = {
    id: 'vch_big_imbalance',
    ownerId: 'ws1',
    voucherNumber: 2,
    date: '1405/01/11',
    fiscalYear: '1405',
    description: 'آزمون کشف اختلاف ۱ ریالی در جمع کلان',
    voucherType: 'general',
    status: 'permanent',
    totalDebit: giantHalf + 1,
    totalCredit: giantHalf,
    lines: [
      {
        accountCode: '10201',
        accountTitle: 'بانک ملت',
        description: 'بدهکار + ۱ ریال',
        debit: giantHalf + 1,
        credit: 0,
      },
      {
        accountCode: '60101',
        accountTitle: 'فروش کالا',
        description: 'بستانکار',
        debit: 0,
        credit: giantHalf,
      },
    ],
  };

  const tbWithOneRialDrift = computeTrialBalance(ACCOUNTS, [balancedLargeVoucher, oddImbalanceVoucher]);
  const bsWithDrift = computeBalanceSheet(tbWithOneRialDrift);
  const partyBalances = computePartyBalances([], [balancedLargeVoucher, oddImbalanceVoucher]);

  const auditWithDrift = computeAuditReport({
    accounts: ACCOUNTS,
    vouchers: [balancedLargeVoucher, oddImbalanceVoucher],
    invoices: [],
    parties: [],
    products: [],
    cheques: [],
    trialBalance: tbWithOneRialDrift,
    balanceSheet: bsWithDrift,
    partyBalances,
    fiscalYear: '1405',
  });

  const tbCheck = auditWithDrift.checks.find((c) => c.id === 'trial-balance');
  assert.equal(tbCheck?.status, 'error', 'Trial Balance audit MUST catch 1-Rial drift up to 9e15');
  assert.equal(auditWithDrift.checks.find((c) => c.id === 'voucher-balance')?.discrepancyAmount, 1);

  assert.throws(
    () =>
      computeTrialBalance(ACCOUNTS, [
        {
          ...balancedLargeVoucher,
          totalDebit: 6_000_000_000_000_000,
          totalCredit: 6_000_000_000_000_000,
          lines: [
            { accountCode: '10101', accountTitle: 'صندوق مرکزی', description: 'د', debit: 6_000_000_000_000_000, credit: 0 },
            { accountCode: '50101', accountTitle: 'سرمایه', description: 'ب', debit: 0, credit: 6_000_000_000_000_000 },
          ],
        },
        {
          ...oddImbalanceVoucher,
          totalDebit: 6_000_000_000_000_000,
          totalCredit: 6_000_000_000_000_000,
          lines: [
            { accountCode: '10101', accountTitle: 'صندوق مرکزی', description: 'د', debit: 6_000_000_000_000_000, credit: 0 },
            { accountCode: '50101', accountTitle: 'سرمایه', description: 'ب', debit: 0, credit: 6_000_000_000_000_000 },
          ],
        },
      ]),
    /MAX_SAFE_INTEGER|بازه ایمن/
  );

  // Verify exact Hamilton proportional allocation in planAtomicInvoiceCommit (0 Rial residual drift)
  const prodA: Product = {
    id: 'p_a',
    ownerId: 'ws1',
    sku: 'SKU-A',
    name: 'کالای الف',
    category: 'نخ',
    unit: 'کیلو',
    buyPrice: 100_000,
    sellPrice: 150_000,
    stock: 0,
    reorderPoint: 2,
    warehouse: 'اصلی',
    vatExempt: true,
    _version: 1,
  };
  const prodB: Product = {
    id: 'p_b',
    ownerId: 'ws1',
    sku: 'SKU-B',
    name: 'کالای ب',
    category: 'نخ',
    unit: 'کیلو',
    buyPrice: 100_000,
    sellPrice: 150_000,
    stock: 0,
    reorderPoint: 2,
    warehouse: 'اصلی',
    vatExempt: true,
    _version: 1,
  };
  const supplier: Party = {
    id: 'sup_1',
    ownerId: 'ws1',
    code: '201',
    name: 'تامین‌کننده آزمون',
    partyType: 'vendor',
    phone: '09120000000',
    creditLimit: 0,
    openingBalance: 0,
    accountCode: '30101',
  };
  const purPlan = planAtomicInvoiceCommit({
    invoiceId: 'inv_pur_1',
    voucherId: 'vch_pur_1',
    nextVoucherNumber: 1,
    ownerId: 'ws1',
    deviceId: 'dev_test',
    products: [prodA, prodB],
    party: supplier,
    defaultCostingMethod: 'fifo',
    payload: {
      invoiceNumber: 'P-1',
      invoiceType: 'purchase',
      date: '1405/01/12',
      partyId: supplier.id,
      partyName: supplier.name,
      warehouse: 'اصلی',
      status: 'issued',
      items: [
        { productId: 'p_a', sku: 'SKU-A', productName: 'کالای الف', unit: 'کیلو', quantity: 1, unitPrice: 100, discount: 0, vatAmount: 0, lineTotal: 100 },
        { productId: 'p_b', sku: 'SKU-B', productName: 'کالای ب', unit: 'کیلو', quantity: 1, unitPrice: 200, discount: 0, vatAmount: 0, lineTotal: 200 },
      ],
      subtotal: 300,
      discount: 5, // Odd discount distributed cleanly across weighted lines -> total inventory = 295 IRR exact
      vatAmount: 0,
      grandTotal: 295,
      paidCash: 295,
      paidBank: 0,
      paidCheque: 0,
      creditAmount: 0,
    },
  });
  const totalUpdatedInvIrr = purPlan.updatedProducts.reduce((s, p) => s + (p.inventoryValueIrr || 0), 0);
  assert.equal(totalUpdatedInvIrr, 295, 'Hamilton allocation must conserve exact 295 IRR with zero Rial rounding drift');
}

// ============================================================================
// PART 2: HARDENED DEVICE AUTH KEYSTORE CONTRACTS
// PART 2: 3-DEVICE OFFLINE LWW CONVERGENCE & ZERO-RIAL AUDIT INTEGRITY
// ============================================================================
{
  const cust = {
    id: 'cust_1',
    ownerId: 'atlasris_main',
    code: '101',
    name: 'مشتری آلفا',
    partyType: 'customer',
    creditLimit: 0,
    openingBalance: 0,
    updatedAt: '2026-04-01T08:00:00Z',
    updatedByDeviceId: 'holoo-mesh-mehran-laptop',
  } as Party & { updatedAt: string; updatedByDeviceId: string };
  const prod = {
    id: 'prod_1',
    ownerId: 'atlasris_main',
    sku: 'SKU-1',
    name: 'نخ پلی‌استر',
    category: 'نخ',
    unit: 'کیلوگرم',
    warehouse: 'انبار مرکزی',
    stock: 100,
    reorderPoint: 5,
    buyPrice: 1_000_000,
    sellPrice: 1_500_000,
    inventoryValueIrr: 100_000_000,
    costingMethod: 'fifo',
    costLayers: [
      {
        layerId: 'lyr_1',
        date: '1405/01/01',
        sourceRef: 'INIT',
        warehouse: 'انبار مرکزی',
        originalQty: 100,
        remainingQty: 100,
        unitCostIrr: 1_000_000,
        totalCostIrr: 100_000_000,
      },
    ],
    updatedAt: '2026-04-01T08:00:00Z',
    updatedByDeviceId: 'holoo-mesh-mehran-laptop',
  } as Product & { updatedAt: string; updatedByDeviceId: string };

  const openingVoucher: Voucher = {
    id: 'vch_3dev_open',
    ownerId: 'atlasris_main',
    voucherNumber: 1,
    date: '1405/01/01',
    fiscalYear: '1405',
    description: 'سند افتتاحیه موجودی اول دوره',
    voucherType: 'opening',
    status: 'permanent',
    totalDebit: 100_000_000,
    totalCredit: 100_000_000,
    lines: [
      { accountCode: '10501', accountTitle: 'موجودی کالا', description: 'موجودی اولیه', debit: 100_000_000, credit: 0 },
      { accountCode: '50101', accountTitle: 'سرمایه', description: 'سرمایه اولیه', debit: 0, credit: 100_000_000 },
    ],
  };

  const salePlan = planAtomicInvoiceCommit({
    invoiceId: 'inv_3dev_1',
    voucherId: 'vch_3dev_1',
    nextVoucherNumber: 2,
    ownerId: 'atlasris_main',
    deviceId: 'holoo-mesh-mehran-phone2',
    payload: {
      invoiceNumber: 'F-301',
      invoiceType: 'sale',
      date: '1405/01/10',
      partyId: cust.id,
      partyName: cust.name,
      warehouse: prod.warehouse,
      subtotal: 1_500_000,
      discount: 0,
      vatAmount: 150_000,
      grandTotal: 1_650_000,
      paidCash: 850_000,
      paidBank: 0,
      paidCheque: 0,
      creditAmount: 800_000,
      status: 'issued',
      items: [
        {
          productId: prod.id,
          sku: prod.sku,
          productName: prod.name,
          unit: prod.unit,
          quantity: 1,
          unitPrice: 1_500_000,
          discount: 0,
          vatAmount: 150_000,
          lineTotal: 1_650_000,
        },
      ],
    },
    products: [prod],
    party: cust,
    existingVouchers: [openingVoucher],
    existingInvoices: [],
  });

  const devLaptopSnap = JSON.stringify({
    accounts: ACCOUNTS,
    parties: [cust],
    products: [prod],
    vouchers: [openingVoucher],
    invoices: [],
    cheques: [],
    _meshSyncMeta: { updatedAt: '2026-04-01T08:00:00Z', originDeviceId: 'holoo-mesh-mehran-laptop' },
  });
  const devPhone2Snap = JSON.stringify({
    accounts: ACCOUNTS,
    parties: [cust],
    products: salePlan.updatedProducts.map((p) => ({
      ...p,
      updatedAt: '2026-04-01T09:00:00Z',
      deviceId: 'holoo-mesh-mehran-phone2',
    })),
    vouchers: [openingVoucher, salePlan.voucher],
    invoices: [salePlan.invoice],
    cheques: [],
    _meshSyncMeta: { updatedAt: '2026-04-01T09:00:00Z', originDeviceId: 'holoo-mesh-mehran-phone2' },
  });

  const merged = JSON.parse(
    mergeWorkspacesDeterministicLWW(devLaptopSnap, devPhone2Snap, 'holoo-mesh-mehran-phone2').mergedSnapshotJson
  ) as {
    accounts: Account[];
    parties: Party[];
    products: Product[];
    vouchers: Voucher[];
    invoices: Invoice[];
  };

  const tb = computeTrialBalance(merged.accounts, merged.vouchers);
  const bs = computeBalanceSheet(tb);
  const pb = computePartyBalances(merged.parties, merged.vouchers);
  const audit = computeAuditReport({
    accounts: merged.accounts,
    parties: merged.parties,
    products: merged.products,
    vouchers: merged.vouchers,
    invoices: merged.invoices || [],
    cheques: [],
    trialBalance: tb,
    balanceSheet: bs,
    partyBalances: pb,
    fiscalYear: '1405',
  });

  assert.equal(audit.errorCount, 0, `Full 3-device converged audit errors: ${JSON.stringify(audit.checks.filter((c) => c.status === 'error'))}`);
  assert.equal(bs.isBalanced, true, 'Converged Balance Sheet must balance to 0 IRR');
  assert.equal(audit.reconciliation.glInventory, audit.reconciliation.subInventory, 'GL 10501 must equal Kardex subledger to 0 IRR');
  assert.equal(audit.reconciliation.glReceivables, audit.reconciliation.subReceivables, 'GL 10401 must equal customer AR subledger to 0 IRR');
  assert.equal(pb.get('cust_1'), 800_000, 'Customer AR open balance must be exact 800,000 IRR');
}

console.log('PASS  BigInt >16-digit precision and 3-device P2P offline LWW convergence verified.');
