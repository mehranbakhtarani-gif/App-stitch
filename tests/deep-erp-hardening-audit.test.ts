import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  IrrBoundaryError,
  addIrr,
  allocateProportionalIrr,
  assertStrictIntegerIrr,
  isStrictSafeIntegerIrr,
  mulDivRoundIrr,
  mulQtyByIrr,
  subIrr,
  sumIrr,
  sumIrrBigInt,
  toExactIrr,
  toExactIrrBigInt,
} from '../src/shared/moneyMath';
import {
  buildInvoiceVoucherLines,
  computeAuditReport,
  computeBalanceSheet,
  computeIncomeStatement,
  computeTrialBalance,
  computeVoucherIntegrityHash,
  planAtomicInvoiceCommit,
  validateVoucherPayload,
  verifyVoucherIntegrityHash,
} from '../src/lib/accountingEngine';
import {
  applyInventoryMovementStep,
  planWarehouseTransfer,
  recalculateInventoryLedger,
} from '../src/lib/inventoryCostingEngine';
import {
  getFiscalYearEndShamsiDate,
  isJalaliLeapYear,
  isValidJalaliDate,
} from '../src/shared/jalaliCalendar';
import {
  assertOperationalVoucherBalanced,
  OperationalRevisionConflictError,
  saveOperationalWorkspaceTx,
} from '../src/lib/operationalDb';
import {
  mergeWorkspacesDeterministicLWW,
  tagSnapshotWithSyncMetadata,
} from '../src/lib/localFolderDexieDb';
import {
  allocateDeviceInventoryQuotas,
  checkOfflineQuotaAvailability,
  detectMultiDeviceInventoryOversell,
} from '../src/lib/offlineInventoryQuota';
import { createHolooSeedData } from '../src/data/holooSeed';
import type { Invoice, Party, Product, Voucher } from '../src/types/accounting';

const INITIAL_ACCOUNTS = createHolooSeedData('atlasris_main').accounts;

function makeCustomer(): Party {
  return {
    id: 'cust_audit_1',
    ownerId: 'atlasris_main',
    code: '101',
    name: 'مشتری ممیزی عمیق',
    partyType: 'customer',
    phone: '09120001122',
    creditLimit: 0,
    openingBalance: 0,
    accountCode: '10401',
  };
}

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'prod_audit_1',
    ownerId: 'atlasris_main',
    sku: 'YRN-AUDIT-1',
    name: 'نخ اکریلیک صادراتی',
    category: 'نخ',
    unit: 'کیلو',
    buyPrice: 200_000,
    sellPrice: 300_000,
    stock: 10,
    reorderPoint: 2,
    warehouse: 'انبار مرکزی',
    vatExempt: true,
    costingMethod: 'fifo',
    inventoryValueIrr: 2_000_000,
    costLayers: [
      {
        layerId: 'layer_open_1',
        date: '1405/01/01',
        sourceRef: 'opening_balance',
        warehouse: 'انبار مرکزی',
        originalQty: 10,
        remainingQty: 10,
        unitCostIrr: 200_000,
        totalCostIrr: 2_000_000,
      },
    ],
    _version: 1,
    ...overrides,
  };
}

function testMonetaryPrecisionAndAccountingEngine() {
  // 1. Strict integer IRR guards
  assert.equal(isStrictSafeIntegerIrr(0), true);
  assert.equal(isStrictSafeIntegerIrr(1_500_000), true);
  assert.equal(isStrictSafeIntegerIrr(100.5), false);
  assert.equal(isStrictSafeIntegerIrr(Number.NaN), false);
  assert.equal(isStrictSafeIntegerIrr(Number.MAX_SAFE_INTEGER + 10), false);
  assert.throws(() => assertStrictIntegerIrr(123.45, 'مبلغ تست'), /عدد صحیح ریالی/);
  assert.equal(toExactIrrBigInt(4_500_000_000_000_000), 4_500_000_000_000_000n);
  assert.equal(sumIrrBigInt([4_500_000_000_000_000, 4_500_000_000_000_000, 1]), 9_000_000_000_000_001n);
  assert.throws(() => sumIrrBigInt([5_000_000_000_000_000, 5_000_000_000_000_000, 1]), IrrBoundaryError);
  assert.throws(() => sumIrr([6_000_000_000_000_000, 6_000_000_000_000_000]), IrrBoundaryError);
  assert.throws(() => addIrr(Number.MAX_SAFE_INTEGER, 1), IrrBoundaryError);
  assert.throws(() => subIrr(-Number.MAX_SAFE_INTEGER, 1), IrrBoundaryError);
  assert.throws(() => toExactIrr('9007199254740992'), IrrBoundaryError);
  assert.throws(() => mulQtyByIrr(Number.MAX_SAFE_INTEGER, 2), IrrBoundaryError);

  // 2. BigInt exact proportional allocation & mulDivRoundIrr above 2^53-1 intermediate product
  const hugeTotal = 3_000_000_000_000_001; // > 3e15 IRR
  const shares = allocateProportionalIrr(hugeTotal, [1, 1, 1]);
  assert.equal(sumIrrBigInt(shares), BigInt(hugeTotal), 'BigInt Hamilton allocation must conserve exact Rial sum');
  assert.equal(mulDivRoundIrr(9_000_000_000_000_000, 1.25, 3.75), 3_000_000_000_000_000);

  // 3. validateVoucherPayload rejects fractional Rials and non-numeric strings
  const fracRes = validateVoucherPayload({
    accounts: INITIAL_ACCOUNTS,
    payload: {
      date: '1405/01/15',
      description: 'سند با اعشار ریالی نامعتبر',
      voucherType: 'general',
      lines: [
        { accountCode: '10101', accountTitle: 'صندوق', description: 'بدهکار', debit: 1000.5, credit: 0 },
        { accountCode: '60101', accountTitle: 'فروش', description: 'بستانکار', debit: 0, credit: 1000.5 },
      ],
    },
  });
  assert.equal(fracRes.valid, false);
  assert.match(fracRes.errors.join(' '), /صحیح ریالی/);

  const strRes = validateVoucherPayload({
    accounts: INITIAL_ACCOUNTS,
    payload: {
      date: '1405/01/15',
      description: 'سند با مقدار متنی نامعتبر',
      voucherType: 'general',
      lines: [
        { accountCode: '10101', accountTitle: 'صندوق', description: 'بدهکار', debit: 'abc' as unknown as number, credit: 0 },
        { accountCode: '60101', accountTitle: 'فروش', description: 'بستانکار', debit: 0, credit: 1000 },
      ],
    },
  });
  assert.equal(strRes.valid, false);

  // 4. BigInt Trial Balance, Balance Sheet, Income Statement & Audit Report catch 1-Rial drift cleanly within MAX_SAFE_INTEGER
  //    and reject aggregates > Number.MAX_SAFE_INTEGER
  const hugeAmt = 4_500_000_000_000_000; // 4.5e15; 2 * 4.5e15 + 1 = 9_000_000_000_000_001 <= Number.MAX_SAFE_INTEGER
  const v1: Voucher = {
    id: 'v_huge_1',
    ownerId: 'atlasris_main',
    voucherNumber: 1,
    date: '1405/01/01',
    fiscalYear: '1405',
    description: 'سند کلان ۱',
    voucherType: 'general',
    status: 'permanent',
    totalDebit: hugeAmt,
    totalCredit: hugeAmt,
    lines: [
      { accountCode: '10101', accountTitle: 'صندوق', description: 'د', debit: hugeAmt, credit: 0 },
      { accountCode: '50101', accountTitle: 'سرمایه', description: 'ب', debit: 0, credit: hugeAmt },
    ],
  };
  const v2Drift: Voucher = {
    id: 'v_huge_2',
    ownerId: 'atlasris_main',
    voucherNumber: 2,
    date: '1405/01/02',
    fiscalYear: '1405',
    description: 'سند کلان با اختلاف ۱ ریال',
    voucherType: 'general',
    status: 'permanent',
    totalDebit: hugeAmt + 1,
    totalCredit: hugeAmt,
    lines: [
      { accountCode: '10201', accountTitle: 'بانک', description: 'د', debit: hugeAmt + 1, credit: 0 },
      { accountCode: '60101', accountTitle: 'فروش', description: 'ب', debit: 0, credit: hugeAmt },
    ],
  };
  const tb = computeTrialBalance(INITIAL_ACCOUNTS, [v1, v2Drift]);
  const tbDebitBig = sumIrrBigInt(tb.map((r) => r.balanceDebit));
  const tbCreditBig = sumIrrBigInt(tb.map((r) => r.balanceCredit));
  assert.equal(tbDebitBig - tbCreditBig, 1n, 'Trial balance BigInt sum must preserve exact 1-Rial imbalance within MAX_SAFE_INTEGER');
  const bsDrift = computeBalanceSheet(tb);
  assert.equal(bsDrift.isBalanced, false, 'Balance Sheet MUST detect 1-Rial imbalance');
  assert.throws(
    () =>
      computeTrialBalance(INITIAL_ACCOUNTS, [
        { ...v1, totalDebit: 6_000_000_000_000_000, totalCredit: 6_000_000_000_000_000, lines: [
          { accountCode: '10101', accountTitle: 'صندوق', description: 'د', debit: 6_000_000_000_000_000, credit: 0 },
          { accountCode: '50101', accountTitle: 'سرمایه', description: 'ب', debit: 0, credit: 6_000_000_000_000_000 },
        ]},
        { ...v2Drift, totalDebit: 6_000_000_000_000_000, totalCredit: 6_000_000_000_000_000, lines: [
          { accountCode: '10101', accountTitle: 'صندوق', description: 'د', debit: 6_000_000_000_000_000, credit: 0 },
          { accountCode: '50101', accountTitle: 'سرمایه', description: 'ب', debit: 0, credit: 6_000_000_000_000_000 },
        ]},
      ]),
    IrrBoundaryError
  );
  const audit = computeAuditReport({
    accounts: INITIAL_ACCOUNTS,
    vouchers: [v1, v2Drift],
    invoices: [],
    parties: [],
    products: [],
    cheques: [],
    trialBalance: tb,
    balanceSheet: bsDrift,
    partyBalances: new Map<string, number>(),
  });
  const vchCheck = audit.checks.find((c) => c.id === 'voucher-balance');
  const tbCheck = audit.checks.find((c) => c.id === 'trial-balance');
  assert.equal(vchCheck?.status, 'error', 'Audit voucher-balance MUST flag error on 1-Rial drift above 2^53-1');
  assert.equal(tbCheck?.status, 'error', 'Audit trial-balance MUST flag error on 1-Rial drift above 2^53-1');

  // Balanced large voucher checks for IncomeStatement & BalanceSheet
  const v2Balanced: Voucher = {
    ...v2Drift,
    totalDebit: hugeAmt,
    totalCredit: hugeAmt,
    lines: [
      { accountCode: '10201', accountTitle: 'بانک', description: 'د', debit: hugeAmt, credit: 0 },
      { accountCode: '60101', accountTitle: 'فروش', description: 'ب', debit: 0, credit: hugeAmt },
    ],
  };
  const tbBalanced = computeTrialBalance(INITIAL_ACCOUNTS, [v1, v2Balanced]);
  const pnl = computeIncomeStatement(tbBalanced);
  assert.equal(pnl.grossSales, hugeAmt);
  const bs = computeBalanceSheet(tbBalanced);
  assert.equal(bs.isBalanced, true);

  // 5. buildInvoiceVoucherLines & planAtomicInvoiceCommit reject vat > grandTotal, discount > subtotal & fractional Rials
  const cust = makeCustomer();
  const prod = makeProduct();

  assert.throws(() => {
    buildInvoiceVoucherLines(
      {
        id: 'inv_bad_vat',
        ownerId: 'atlasris_main',
        invoiceNumber: 'INV-BAD-VAT',
        invoiceType: 'sale',
        date: '1405/01/10',
        partyId: cust.id,
        partyName: cust.name,
        warehouse: 'انبار مرکزی',
        status: 'settled',
        items: [],
        subtotal: 1_000_000,
        discount: 0,
        vatAmount: 1_500_000,
        grandTotal: 1_000_000,
        paidCash: 1_000_000,
        paidBank: 0,
        paidCheque: 0,
        creditAmount: 0,
      } as Invoice,
      0
    );
  }, /مالیات/);

  assert.throws(() => {
    planAtomicInvoiceCommit({
      invoiceId: 'inv_frac_price',
      voucherId: 'vch_frac_price',
      nextVoucherNumber: 2,
      ownerId: 'atlasris_main',
      deviceId: 'dev_audit_1',
      products: [prod],
      party: cust,
      payload: {
        invoiceNumber: 'SL-FRAC',
        invoiceType: 'sale',
        date: '1405/01/12',
        partyId: cust.id,
        partyName: cust.name,
        warehouse: 'انبار مرکزی',
        status: 'settled',
        items: [
          {
            productId: prod.id,
            sku: prod.sku,
            productName: prod.name,
            unit: prod.unit,
            quantity: 1,
            unitPrice: 100_000.5,
            discount: 0,
            vatAmount: 0,
            lineTotal: 100_000.5,
          },
        ],
        subtotal: 100_000.5,
        discount: 0,
        vatAmount: 0,
        grandTotal: 100_000.5,
        paidCash: 100_000.5,
        paidBank: 0,
        paidCheque: 0,
        creditAmount: 0,
      },
    });
  }, /صحیح ریالی/);

  assert.throws(() => {
    planAtomicInvoiceCommit({
      invoiceId: 'inv_bad_disc',
      voucherId: 'vch_bad_disc',
      nextVoucherNumber: 2,
      ownerId: 'atlasris_main',
      deviceId: 'dev_audit_1',
      products: [prod],
      party: cust,
      payload: {
        invoiceNumber: 'SL-DISC',
        invoiceType: 'sale',
        date: '1405/01/12',
        partyId: cust.id,
        partyName: cust.name,
        warehouse: 'انبار مرکزی',
        status: 'settled',
        items: [
          {
            productId: prod.id,
            sku: prod.sku,
            productName: prod.name,
            unit: prod.unit,
            quantity: 1,
            unitPrice: 300_000,
            discount: 0,
            vatAmount: 0,
            lineTotal: 300_000,
          },
        ],
        subtotal: 300_000,
        discount: 400_000,
        vatAmount: 0,
        grandTotal: 0,
        paidCash: 0,
        paidBank: 0,
        paidCheque: 0,
        creditAmount: 0,
      },
    });
  }, /تخفیف/);

  // 6. Jalali leap year boundaries
  assert.equal(isJalaliLeapYear(1403), true);
  assert.equal(isJalaliLeapYear(1404), false);
  assert.equal(isValidJalaliDate('1403/12/30'), true);
  assert.equal(isValidJalaliDate('1404/12/30'), false);
  assert.equal(getFiscalYearEndShamsiDate('1403'), '1403/12/30');
  assert.equal(getFiscalYearEndShamsiDate('1404'), '1404/12/29');
  console.log('  ✓ 1. Monetary precision, BigInt >2^53-1 ledger guards, invoice rejection & Jalali calendar passed');
}

function testInventoryAndCostingHardening() {
  // 1. 4-decimal fractional weights preserved without 2-decimal truncation in FIFO, MWA, Periodic & Kardex
  const prod = makeProduct({
    stock: 12.3455,
    buyPrice: 200_000,
    inventoryValueIrr: 2_469_100,
    costLayers: [
      {
        layerId: 'l_dec',
        date: '1405/01/01',
        sourceRef: 'opening_balance',
        warehouse: 'انبار مرکزی',
        originalQty: 12.3455,
        remainingQty: 12.3455,
        unitCostIrr: 200_000,
        totalCostIrr: 2_469_100,
      },
    ],
  });

  const ledgerFifo = recalculateInventoryLedger({
    productId: prod.id,
    costingMethod: 'fifo',
    openingQty: 12.3455,
    openingValueIrr: 2_469_100,
    openingDate: '1405/01/01',
    warehouse: 'انبار مرکزی',
    movements: [
      {
        id: 'm1',
        date: '1405/01/05',
        kind: 'sale',
        productId: prod.id,
        warehouse: 'انبار مرکزی',
        qty: 3.1255,
      },
    ],
  });
  assert.equal(ledgerFifo.finalState.stockQty, 9.22, 'FIFO closingQty must retain 4-decimal precision');
  const saleKardex = ledgerFifo.kardex.find((k) => k.movementId === 'm1');
  assert.ok(saleKardex, 'Sale movement must appear in Kardex');
  assert.equal(saleKardex.outQty, 3.1255, 'Kardex outQty MUST NOT truncate 4-decimal weights to 2 decimals');
  assert.equal(saleKardex.balanceQty, 9.22);
  assert.equal(ledgerFifo.totalSalesQty, 3.1255);
  assert.equal(
    2_469_100 + ledgerFifo.totalPurchasesValueIrr - ledgerFifo.totalCogsIrr,
    ledgerFifo.finalState.totalValueIrr,
    'Inventory valuation conservation must hold with 0 IRR delta'
  );

  const ledgerMwa = recalculateInventoryLedger({
    productId: prod.id,
    costingMethod: 'moving_average',
    openingQty: 12.3455,
    openingValueIrr: 2_469_100,
    openingDate: '1405/01/01',
    warehouse: 'انبار مرکزی',
    movements: [
      {
        id: 'm1',
        date: '1405/01/05',
        kind: 'sale',
        productId: prod.id,
        warehouse: 'انبار مرکزی',
        qty: 3.1255,
      },
    ],
  });
  assert.equal(ledgerMwa.finalState.stockQty, 9.22);
  assert.equal(
    2_469_100 + ledgerMwa.totalPurchasesValueIrr - ledgerMwa.totalCogsIrr,
    ledgerMwa.finalState.totalValueIrr,
    'MWA valuation conservation must hold with 0 IRR delta'
  );

  // 2. planWarehouseTransfer preserves 4-decimal weight (no roundQty2 truncation)
  const transfer = planWarehouseTransfer({
    state: {
      productId: prod.id,
      costingMethod: 'fifo',
      stockQty: prod.stock,
      totalValueIrr: prod.inventoryValueIrr!,
      weightedAvgUnitCostIrr: prod.buyPrice,
      layers: prod.costLayers!,
    },
    fromWarehouse: 'انبار مرکزی',
    toWarehouse: 'انبار کارگاه',
    qty: 2.3455,
    date: '1405/01/06',
    transferId: 'TR-100',
  });
  assert.equal(transfer.qty, 2.3455, 'Warehouse transfer must preserve 4-decimal weight');
  assert.equal(transfer.pnlImpactIrr, 0);

  // 3. Negative cost explicitly rejected (never clamped silently to 0)
  assert.throws(() => {
    applyInventoryMovementStep(
      {
        productId: prod.id,
        costingMethod: 'fifo',
        stockQty: 5,
        totalValueIrr: 1_000_000,
        weightedAvgUnitCostIrr: 200_000,
        layers: [
          {
            layerId: 'l1',
            date: '1405/01/01',
            sourceRef: 'open',
            warehouse: 'انبار مرکزی',
            originalQty: 5,
            remainingQty: 5,
            unitCostIrr: 200_000,
            totalCostIrr: 1_000_000,
          },
        ],
      },
      {
        id: 'neg_cost',
        date: '1405/01/02',
        kind: 'purchase',
        productId: prod.id,
        warehouse: 'انبار مرکزی',
        qty: 2,
        unitCostIrr: -50_000,
      }
    );
  }, /منفی/);

  // 4. Negative stock hard-blocked
  assert.throws(() => {
    applyInventoryMovementStep(
      {
        productId: prod.id,
        costingMethod: 'fifo',
        stockQty: 5,
        totalValueIrr: 1_000_000,
        weightedAvgUnitCostIrr: 200_000,
        layers: [
          {
            layerId: 'l1',
            date: '1405/01/01',
            sourceRef: 'open',
            warehouse: 'انبار مرکزی',
            originalQty: 5,
            remainingQty: 5,
            unitCostIrr: 200_000,
            totalCostIrr: 1_000_000,
          },
        ],
      },
      {
        id: 'over_sale',
        date: '1405/01/02',
        kind: 'sale',
        productId: prod.id,
        warehouse: 'انبار مرکزی',
        qty: 6,
        allowNegativeStock: false,
      }
    );
  }, /موجودی/);

  // 5. Large IRR (> 10^14) proportional cost allocation via BigInt mulDivRoundIrr
  const hugeStep = applyInventoryMovementStep(
    {
      productId: 'prod_huge',
      costingMethod: 'fifo',
      stockQty: 3,
      totalValueIrr: 300_000_000_000_001,
      weightedAvgUnitCostIrr: 100_000_000_000_000,
      layers: [
        {
          layerId: 'l_huge',
          date: '1405/01/01',
          sourceRef: 'open',
          warehouse: 'انبار مرکزی',
          originalQty: 3,
          remainingQty: 3,
          unitCostIrr: 100_000_000_000_000,
          totalCostIrr: 300_000_000_000_001,
        },
      ],
    },
    {
      id: 'huge_sale',
      date: '1405/01/03',
      kind: 'sale',
      productId: 'prod_huge',
      warehouse: 'انبار مرکزی',
      qty: 1,
    }
  );
  assert.equal(
    hugeStep.cogsOrCostIrr + hugeStep.nextState.totalValueIrr,
    300_000_000_000_001,
    'Huge IRR FIFO split must conserve exact Rials'
  );
  console.log('  ✓ 2. Inventory 4-decimal precision, negative cost/stock blocks & BigInt valuation conservation passed');
}

async function testOperationalDbAndMultiTabGuards() {
  // 1. assertOperationalVoucherBalanced rejects fractional Rials & header mismatch
  assert.throws(() => {
    assertOperationalVoucherBalanced({
      id: 'v_op_frac',
      ownerId: 'atlasris_main',
      voucherNumber: 1,
      date: '1405/01/10',
      fiscalYear: '1405',
      description: 'اعشار',
      voucherType: 'general',
      status: 'draft',
      totalDebit: 100.5,
      totalCredit: 100.5,
      lines: [
        { accountCode: '10101', accountTitle: 'صندوق', description: 'د', debit: 100.5, credit: 0 },
        { accountCode: '60101', accountTitle: 'فروش', description: 'ب', debit: 0, credit: 100.5 },
      ],
    });
  }, /صحیح ریالی/);

  assert.throws(() => {
    assertOperationalVoucherBalanced({
      id: 'v_op_hdr',
      ownerId: 'atlasris_main',
      voucherNumber: 2,
      date: '1405/01/10',
      fiscalYear: '1405',
      description: 'عدم تطابق سربرگ',
      voucherType: 'general',
      status: 'draft',
      totalDebit: 2000,
      totalCredit: 2000,
      lines: [
        { accountCode: '10101', accountTitle: 'صندوق', description: 'د', debit: 1000, credit: 0 },
        { accountCode: '60101', accountTitle: 'فروش', description: 'ب', debit: 0, credit: 1000 },
      ],
    });
  }, /سربرگ/);

  // 2. OperationalRevisionConflictError carries exact expected vs actual revision
  const err = new OperationalRevisionConflictError(4, 7);
  assert.equal(err.code, 'LOCAL_REVISION_CONFLICT');
  assert.equal(err.expectedRevision, 4);
  assert.equal(err.actualRevision, 7);

  // 3. Mock IndexedDB stale-tab revision conflict verification via dbOverride in saveOperationalWorkspaceTx
  const storeData = new Map<string, Map<string, unknown>>();
  storeData.set('meta', new Map([['workspace_meta', { key: 'workspace_meta', localRevision: 9, updatedAt: new Date().toISOString() }]]));

  const mockDb = {
    objectStoreNames: { contains: () => true },
    transaction() {
      const tx: Record<string, unknown> = {
        objectStore(name: string) {
          if (!storeData.has(name)) storeData.set(name, new Map());
          const m = storeData.get(name)!;
          return {
            get(key: string) {
              const r: Record<string, unknown> = {};
              queueMicrotask(() => {
                r.result = m.get(key);
                if (typeof r.onsuccess === 'function') (r.onsuccess as () => void)();
              });
              return r;
            },
            put(val: Record<string, unknown>) {
              const k = String(val.id ?? val.code ?? val.key ?? val.operationId ?? '');
              m.set(k, val);
            },
            delete(key: string) {
              m.delete(key);
            },
            clear() {
              m.clear();
            },
          };
        },
        abort() {
          queueMicrotask(() => {
            if (typeof tx.onabort === 'function') (tx.onabort as () => void)();
          });
        },
      };
      return tx;
    },
    close() {},
  };

  await assert.rejects(
    () =>
      saveOperationalWorkspaceTx(
        {
          profile: {
            companyName: 'شرکت',
            fiscalYear: '1405',
            economicCode: '',
            nationalId: '',
            phone: '',
            address: '',
            defaultTaxRate: 10,
            defaultCostingMethod: 'fifo',
          } as unknown as Parameters<typeof saveOperationalWorkspaceTx>[0]['profile'],
          accounts: [],
          parties: [],
          products: [],
          vouchers: [],
          invoices: [],
          cheques: [],
          employees: [],
          assets: [],
          costCenters: [],
          currencies: [],
          exchangeRates: [],
          importDossiers: [],
          salesOrders: [],
          subcontractJobs: [],
          rbacOperators: [],
          auditLogs: [],
          localRevision: 5,
        },
        { expectedLocalRevision: 5, dbOverride: mockDb as unknown as IDBDatabase }
      ),
    (e: unknown) => e instanceof OperationalRevisionConflictError && e.expectedRevision === 5 && e.actualRevision === 9
  );
  console.log('  ✓ 3. IndexedDB operational voucher lock & multi-tab optimistic revision conflict passed');
}

function testLwwPermanentVoucherProtectionAndOversellPolicy() {
  // Scenario H: Stale/skewed clock attempting to overwrite OR tombstone-delete a permanent voucher
  const permanentVoucher: Voucher = {
    id: 'vch_sealed_101',
    ownerId: 'atlasris_main',
    voucherNumber: 101,
    date: '1405/01/15',
    fiscalYear: '1405',
    description: 'سند قطعی فروش اصلی',
    voucherType: 'sales',
    status: 'permanent',
    totalDebit: 1_000_000,
    totalCredit: 1_000_000,
    lines: [
      { accountCode: '10101', accountTitle: 'صندوق', description: 'نقد', debit: 1_000_000, credit: 0 },
      { accountCode: '60101', accountTitle: 'فروش', description: 'فروش', debit: 0, credit: 1_000_000 },
    ],
  };
  permanentVoucher.integrityHash = computeVoucherIntegrityHash(permanentVoucher);

  const localSnapJson = tagSnapshotWithSyncMetadata(
    JSON.stringify({ vouchers: [permanentVoucher] }),
    'device-mehran',
    '2026-04-04T10:00:00.000Z'
  );

  // Remote device has skewed future clock (+10 hours) attempting to tamper with the permanent voucher
  const tamperedRemoteJson = JSON.stringify({
    vouchers: [
      {
        ...permanentVoucher,
        description: 'تغییر غیرمجاز با ساعت جعلی',
        totalDebit: 500_000,
        totalCredit: 500_000,
        _updatedAt: '2026-04-04T20:00:00.000Z',
        _deviceId: 'device-ehsan',
      },
    ],
  });

  const mergeTamper = mergeWorkspacesDeterministicLWW(localSnapJson, tamperedRemoteJson, 'device-mehran');
  const mergedVouchers = (JSON.parse(mergeTamper.mergedSnapshotJson) as { vouchers: Voucher[] }).vouchers;
  assert.equal(mergedVouchers.length, 1);
  assert.equal(mergedVouchers[0].description, 'سند قطعی فروش اصلی', 'Permanent voucher MUST NOT be overwritten by skewed remote clock');
  assert.equal(mergedVouchers[0].totalDebit, 1_000_000);
  assert.equal(verifyVoucherIntegrityHash(mergedVouchers[0]), true);
  assert.ok(mergeTamper.protectedFinancialConflicts.length >= 1, 'Conflict MUST be logged in protectedFinancialConflicts');
  assert.match(mergeTamper.protectedFinancialConflicts[0].reason, /سند قطعی/);

  // Remote device with skewed future clock attempts to tombstone-delete the permanent voucher
  const remoteDeleteAttemptJson = JSON.stringify({
    vouchers: [
      {
        ...permanentVoucher,
        _deleted: true,
        _deletedAt: '2026-04-04T20:00:00.000Z',
        _updatedAt: '2026-04-04T20:00:00.000Z',
        _deviceId: 'device-ehsan',
      },
    ],
  });
  const mergeDelete = mergeWorkspacesDeterministicLWW(localSnapJson, remoteDeleteAttemptJson, 'device-mehran');
  const afterDelVouchers = (JSON.parse(mergeDelete.mergedSnapshotJson) as { vouchers: Voucher[] }).vouchers;
  assert.equal(afterDelVouchers.length, 1);
  assert.equal((afterDelVouchers[0] as unknown as Record<string, unknown>)._deleted, undefined, 'Permanent voucher MUST NOT be tombstone-deleted by LWW');
  assert.ok(mergeDelete.protectedFinancialConflicts.length >= 1);

  // Scenario E: 3-device offline overselling policy (stock = 10; مهران offline sells 7, احسان offline sells 6 => 13 > 10)
  const quotas = allocateDeviceInventoryQuotas({
    productId: 'prod_yarn_10',
    productName: 'نخ پنبه ۱۰ عددی',
    totalAvailableStock: 10,
    shares: [
      { deviceId: 'dev-mehran', deviceLabel: 'مهران', weight: 4 },
      { deviceId: 'dev-ehsan', deviceLabel: 'احسان', weight: 3 },
      { deviceId: 'dev-shop', deviceLabel: 'مغازه', weight: 3 },
    ],
  });
  assert.equal(
    quotas.reduce((s, q) => s + q.allocatedQuotaQty, 0),
    10,
    'Sum of independent offline device quotas must never exceed physical stock 10'
  );
  const mehranQuotaCheck = checkOfflineQuotaAvailability({
    productId: 'prod_yarn_10',
    productName: 'نخ پنبه ۱۰ عددی',
    deviceId: 'dev-mehran',
    deviceLabel: 'مهران',
    deviceQuotaQty: quotas[0].allocatedQuotaQty, // 4
    deviceAlreadySoldOfflineQty: 0,
    requestedQty: 7,
  });
  assert.equal(mehranQuotaCheck.allowed, false);
  assert.equal(mehranQuotaCheck.code, 'OFFLINE_DEVICE_QUOTA_EXCEEDED');

  // Even if both devices bypassed quotas, post-reconnect oversell detector MUST quarantine shortage = -3
  const oversell = detectMultiDeviceInventoryOversell({
    baselineProducts: [{ id: 'prod_yarn_10', name: 'نخ پنبه ۱۰ عددی', stock: 10 }],
    baselineInvoices: [],
    localProducts: [{ id: 'prod_yarn_10', name: 'نخ پنبه ۱۰ عددی', stock: 3 }],
    remoteProducts: [{ id: 'prod_yarn_10', name: 'نخ پنبه ۱۰ عددی', stock: 4 }],
    localInvoices: [
      {
        id: 'inv_m_off',
        invoiceType: 'sale',
        status: 'issued',
        items: [{ productId: 'prod_yarn_10', quantity: 7 }],
      },
    ],
    remoteInvoices: [
      {
        id: 'inv_e_off',
        invoiceType: 'sale',
        status: 'issued',
        items: [{ productId: 'prod_yarn_10', quantity: 6 }],
      },
    ],
  });
  assert.equal(oversell.hasOversellConflict, true);
  assert.equal(oversell.conflicts.length, 1);
  assert.equal(oversell.conflicts[0].combinedSoldQty, 13);
  assert.equal(oversell.conflicts[0].resultingCombinedStock, -3);
  assert.equal(oversell.conflicts[0].shortageQty, 3);
  console.log('  ✓ 4. LWW permanent-voucher protection (Scenario H) & 3-device offline oversell quota/detection (Scenario E) passed');
}

function testSyncOutboxAndMeshStaticRegressions() {
  assert.equal(fs.existsSync(path.resolve('src/hooks/useDualCloudSync.ts')), false);
  assert.equal(fs.existsSync(path.resolve('worker/index.js')), false);

  // Scenario J: useLocalFirstMeshSync never marks unacknowledged newer outbox items & checks financial conflict before folder restore
  const meshSrc = fs.readFileSync(path.resolve('src/hooks/useLocalFirstMeshSync.ts'), 'utf8');
  assert.doesNotMatch(
    meshSrc,
    /!explicitAckIds\.size\s*&&\s*item\.status\s*!==\s*'synced'/,
    'Premature outbox ACK fallback MUST NOT exist in useLocalFirstMeshSync.ts'
  );
  assert.match(
    meshSrc,
    /restoreFromSelectedFolder[\s\S]{0,1800}analyzeAccountingSnapshotConflict/,
    'restoreFromSelectedFolder must run analyzeAccountingSnapshotConflict before importing'
  );

  // Express server.ts preserves CSRF and offline-first standalone PWA health
  const serverSrc = fs.readFileSync(path.resolve('server.ts'), 'utf8');
  assert.match(serverSrc, /hasValidCsrfGuard/);
  assert.doesNotMatch(serverSrc, /\/api\/supabase/);
  console.log('  ✓ 5. P2P ACK, folder conflict guard (Scenario J) & offline-first server invariants passed');
}

async function main() {
  console.log('Running Deep ERP Hardening & 3-Device Audit Regression Suite...');
  testMonetaryPrecisionAndAccountingEngine();
  testInventoryAndCostingHardening();
  await testOperationalDbAndMultiTabGuards();
  testLwwPermanentVoucherProtectionAndOversellPolicy();
  testSyncOutboxAndMeshStaticRegressions();
  console.log('ALL 5 DEEP ERP HARDENING & 3-DEVICE AUDIT REGRESSION GROUPS PASSED ✅');
}

main().catch((err) => {
  console.error('DEEP ERP HARDENING AUDIT FAILED:', err);
  process.exit(1);
});
