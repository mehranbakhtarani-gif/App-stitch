import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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
  planBulkStocktakingWithCostLayers,
  planChequeStatusTransition,
  planInvoiceCancellation,
  planProductWarehouseTransferWithVoucher,
  planProformaToSaleConversion,
  planYearEndClosing,
  validateVoucherPayload,
  verifyVoucherIntegrityHash,
} from '../src/lib/accountingEngine';
import {
  evaluatePeriodClosingChecklist,
  runIndependentAuditMode,
} from '../src/lib/accountingIntegrityEngine';
import {
  applyInventoryMovementStep,
  recalculateInventoryLedger,
} from '../src/lib/inventoryCostingEngine';
import {
  computeMultiWarehouseMatrix,
  computeWarehouseProductKardex,
  evaluateWarehouseShortageSurplus,
  executeTrackedWarehouseTransfer,
} from '../src/lib/multiWarehouseEngine';
import {
  allocateDeviceInventoryQuotas,
  checkOfflineQuotaAvailability,
  detectMultiDeviceInventoryOversell,
} from '../src/lib/offlineInventoryQuota';
import { checkOperatorPermission } from '../src/lib/enterpriseAccounting';
import {
  mergeWorkspacesDeterministicLWW,
  tagSnapshotWithSyncMetadata,
  type MeshSyncOutboxItem,
} from '../src/lib/localFolderDexieDb';
import {
  buildRelayEnvelopesFromOutbox,
  compactRelayEnvelopesForPeer,
  computeMeshAuthTag,
  decryptMeshPayloadAesGcm,
  encryptMeshPayloadAesGcm,
  evaluateVectorExchangeDecision,
  isMeshChunkEnvelope,
  MeshChunkReassembler,
  MeshReplayGuard,
  MeshUpdateBatcher,
  type MeshWireMessage,
  sendWithMeshChunking,
  signMeshMessageEnvelope,
  verifyMeshMessageEnvelope,
} from '../src/lib/p2pMeshSync';
import {
  analyzeAccountingSnapshotConflict,
  executeSafeRemoteRestore,
  inspectUnacknowledgedLocalMutations,
} from '../src/lib/syncConflictResolver';
import type {
  Account,
  Cheque,
  CompanyProfile,
  Invoice,
  Party,
  Product,
  RbacOperator,
  Voucher,
  VoucherLine,
} from '../src/types/accounting';

const OWNER = 'sim_company_atlas_1405';
const DEV_LAPTOP = 'holoo-mesh-mehran-laptop';
const DEV_MEHRAN = 'holoo-mesh-mehran-phone1';
const DEV_EHSAN = 'holoo-mesh-mehran-phone2';

interface SimulatedReplicaState {
  deviceId: string;
  deviceLabel: string;
  profile: CompanyProfile;
  accounts: Account[];
  parties: Party[];
  products: Product[];
  vouchers: Voucher[];
  invoices: Invoice[];
  cheques: Cheque[];
  rbacOperators: RbacOperator[];
  _meshTombstones: Record<string, Record<string, { deletedAt: string; deviceId: string }>>;
}

function cloneState<T>(val: T): T {
  return JSON.parse(JSON.stringify(val));
}

function buildSnapshotJson(replica: SimulatedReplicaState, timestampIso: string): string {
  const raw = JSON.stringify({
    version: 'holoo-apex-1.3',
    exportedAt: timestampIso,
    deviceId: replica.deviceId,
    deviceLabel: replica.deviceLabel,
    profile: replica.profile,
    accounts: replica.accounts,
    parties: replica.parties,
    products: replica.products,
    vouchers: replica.vouchers,
    invoices: replica.invoices,
    cheques: replica.cheques,
    employees: [],
    assets: [],
    costCenters: [],
    currencies: createHolooSeedData(OWNER).currencies,
    exchangeRates: [],
    importDossiers: [],
    salesOrders: [],
    subcontractJobs: [],
    rbacOperators: replica.rbacOperators,
    auditLogs: [],
    _meshTombstones: replica._meshTombstones,
  });
  return tagSnapshotWithSyncMetadata(raw, replica.deviceId, timestampIso);
}

function applyMergedJsonToReplica(replica: SimulatedReplicaState, mergedJson: string): SimulatedReplicaState {
  const parsed = JSON.parse(mergedJson) as Record<string, unknown>;
  return {
    ...replica,
    profile: (parsed.profile as CompanyProfile) || replica.profile,
    accounts: (parsed.accounts as Account[]) || replica.accounts,
    parties: (parsed.parties as Party[]) || [],
    products: (parsed.products as Product[]) || [],
    vouchers: (parsed.vouchers as Voucher[]) || [],
    invoices: (parsed.invoices as Invoice[]) || [],
    cheques: (parsed.cheques as Cheque[]) || [],
    rbacOperators: (parsed.rbacOperators as RbacOperator[]) || replica.rbacOperators,
    _meshTombstones:
      (parsed._meshTombstones as Record<string, Record<string, { deletedAt: string; deviceId: string }>>) ||
      {},
  };
}

function createInitialBlankReplica(deviceId: string, deviceLabel: string): SimulatedReplicaState {
  const seed = createHolooSeedData(OWNER);
  return {
    deviceId,
    deviceLabel,
    profile: {
      uid: OWNER,
      displayName: 'خانم کاظمی (حسابدار ارشد)',
      email: 'finance@atlas-sim.ir',
      companyName: 'بازرگانی اطلس‌ریس (شبیه‌سازی سه‌کاربره)',
      economicCode: '411589203411',
      nationalId: '14007892134',
      fiscalYear: '1405',
      currencyUnit: 'IRR',
      defaultCostingMethod: 'fifo',
      role: 'accountant',
      closedFiscalYears: ['1404'],
    },
    accounts: seed.accounts,
    parties: [
      {
        id: 'pty_sup_1',
        ownerId: OWNER,
        code: 'SUP-01',
        name: 'کارخانه ریسندگی کاشان',
        partyType: 'vendor',
        accountCode: '30101',
        phone: '03155441122',
        creditLimit: 0,
        openingBalance: 0,
        economicCode: '411111222333',
        nationalId: '10100112233',
        updatedAt: '2026-04-01T08:00:00.000Z',
        deviceId,
      },
      {
        id: 'pty_cus_1',
        ownerId: OWNER,
        code: 'CUS-01',
        name: 'بافندگی طوس مشهد',
        partyType: 'customer',
        accountCode: '10401',
        phone: '05133445566',
        creditLimit: 300_000_000,
        openingBalance: 0,
        economicCode: '411444555666',
        nationalId: '10200334455',
        updatedAt: '2026-04-01T08:00:00.000Z',
        deviceId,
      },
      {
        id: 'pty_cus_2',
        ownerId: OWNER,
        code: 'CUS-02',
        name: 'تولیدی پوشاک البرز',
        partyType: 'customer',
        accountCode: '10401',
        phone: '02166778899',
        creditLimit: 250_000_000,
        openingBalance: 0,
        economicCode: '411777888999',
        nationalId: '10300556677',
        updatedAt: '2026-04-01T08:00:00.000Z',
        deviceId,
      },
    ],
    products: [
      {
        id: 'prd_cotton_30',
        ownerId: OWNER,
        sku: 'YRN-CTN-30',
        name: 'نخ پنبه ۱۰۰٪ نمره ۳۰/۱ شانه‌شده',
        category: 'نخ پنبه',
        unit: 'کیلوگرم',
        secondaryUnit: 'کارتن',
        kgPerCarton: 25,
        buyPrice: 3_000_000,
        sellPrice: 4_000_000,
        stock: 0,
        reorderPoint: 15,
        warehouse: 'انبار مرکزی',
        costingMethod: 'fifo',
        costLayers: [],
        inventoryValueIrr: 0,
        vatExempt: false,
        updatedAt: '2026-04-01T08:00:00.000Z',
        deviceId,
      },
      {
        id: 'prd_poly_75',
        ownerId: OWNER,
        sku: 'YRN-PLY-75',
        name: 'نخ فیلامنت پلی‌استر ۷۵/۳۶ DTY',
        category: 'نخ مصنوعی',
        unit: 'کیلوگرم',
        secondaryUnit: 'کارتن',
        kgPerCarton: 30,
        buyPrice: 2_000_000,
        sellPrice: 2_800_000,
        stock: 0,
        reorderPoint: 10,
        warehouse: 'انبار مرکزی',
        costingMethod: 'moving_average',
        costLayers: [],
        inventoryValueIrr: 0,
        vatExempt: false,
        updatedAt: '2026-04-01T08:00:00.000Z',
        deviceId,
      },
    ],
    vouchers: [],
    invoices: [],
    cheques: [],
    rbacOperators: seed.rbacOperators,
    _meshTombstones: {},
  };
}

function nextVoucherNum(replica: SimulatedReplicaState): number {
  return replica.vouchers.reduce((m, v) => Math.max(m, v.voucherNumber || 0), 0) + 1;
}

function commitAtomicInvoice(
  replica: SimulatedReplicaState,
  opts: {
    invoiceId: string;
    voucherId: string;
    chequeId?: string;
    payload: Omit<Invoice, 'id' | 'ownerId' | 'voucherId'>;
    defaultCostingMethod?: 'fifo' | 'moving_average' | 'periodic_average';
    offlineDeviceQuotaByProductId?: Record<string, { quotaQty: number; alreadySoldOfflineQty: number }>;
    timestampIso?: string;
  }
) {
  const party = replica.parties.find((p) => p.id === opts.payload.partyId);
  const tb = computeTrialBalance(replica.accounts, replica.vouchers, {
    includeDrafts: false,
    fiscalYear: replica.profile.fiscalYear,
  });
  const pBalances = computePartyBalances(replica.parties, replica.vouchers, {
    includeDrafts: false,
    fiscalYear: replica.profile.fiscalYear,
  });
  const origInv = opts.payload.sourceInvoiceId
    ? replica.invoices.find((i) => i.id === opts.payload.sourceInvoiceId)
    : undefined;

  const plan = planAtomicInvoiceCommit({
    invoiceId: opts.invoiceId,
    voucherId: opts.voucherId,
    chequeId: opts.chequeId,
    nextVoucherNumber: nextVoucherNum(replica),
    ownerId: OWNER,
    deviceId: replica.deviceId,
    deviceLabel: replica.deviceLabel,
    payload: opts.payload,
    products: replica.products,
    trialBalance: tb,
    party,
    currentPartyBalance: party ? pBalances.get(party.id) ?? 0 : 0,
    enforceCashOverdraftGuard: true,
    defaultCostingMethod: opts.defaultCostingMethod ?? replica.profile.defaultCostingMethod ?? 'fifo',
    originalInvoice: origInv,
    existingInvoices: replica.invoices,
    existingVouchers: replica.vouchers,
    closedFiscalYears: replica.profile.closedFiscalYears,
    offlineDeviceQuotaByProductId: opts.offlineDeviceQuotaByProductId,
  });

  const stamp = opts.timestampIso || new Date().toISOString();
  const updMap = new Map(
    plan.updatedProducts.map((p) => [p.id, { ...p, updatedAt: stamp, deviceId: replica.deviceId }])
  );
  replica.products = replica.products.map((p) => updMap.get(p.id) ?? p);
  if (plan.voucher) {
    replica.vouchers.push({ ...plan.voucher, updatedAt: stamp, deviceId: replica.deviceId });
  }
  if (plan.cheque) {
    replica.cheques.push({ ...plan.cheque, updatedAt: stamp, deviceId: replica.deviceId });
  }
  replica.invoices.push({ ...plan.invoice, updatedAt: stamp, deviceId: replica.deviceId });
  return plan;
}

function verifyReplicaFullAccountingHealth(replica: SimulatedReplicaState, label: string) {
  const tb = computeTrialBalance(replica.accounts, replica.vouchers, {
    includeDrafts: false,
    fiscalYear: replica.profile.fiscalYear,
  });
  const is = computeIncomeStatement(
    computeTrialBalance(replica.accounts, replica.vouchers, {
      includeDrafts: false,
      fiscalYear: replica.profile.fiscalYear,
      excludeClosing: true,
    })
  );
  const bs = computeBalanceSheet(tb);
  const pb = computePartyBalances(replica.parties, replica.vouchers, {
    includeDrafts: false,
    fiscalYear: replica.profile.fiscalYear,
  });
  const audit = computeAuditReport({
    accounts: replica.accounts,
    vouchers: replica.vouchers,
    invoices: replica.invoices,
    parties: replica.parties,
    products: replica.products,
    cheques: replica.cheques,
    trialBalance: tb,
    balanceSheet: bs,
    partyBalances: pb,
    fiscalYear: replica.profile.fiscalYear,
  });
  const indep = runIndependentAuditMode({
    profile: replica.profile,
    accounts: replica.accounts,
    vouchers: replica.vouchers,
    invoices: replica.invoices,
    parties: replica.parties,
    products: replica.products,
    cheques: replica.cheques,
    fiscalYear: replica.profile.fiscalYear,
  });

  assert.equal(audit.errorCount, 0, `${label}: Audit errors found: ${JSON.stringify(audit.checks.filter((c) => c.status === 'error'))}`);
  assert.equal(audit.reconciliation.glInventory, audit.reconciliation.subInventory, `${label}: GL 10501 vs Subledger inventory must match to 0 IRR`);
  assert.equal(audit.reconciliation.glReceivables, audit.reconciliation.subReceivables, `${label}: GL 10401 vs Customer AR must match`);
  assert.equal(audit.reconciliation.glPayables, audit.reconciliation.subPayables, `${label}: GL 30101 vs Vendor AP must match`);
  assert.equal(audit.reconciliation.glChequesReceivableBox, audit.reconciliation.subChequesReceivableBox, `${label}: GL 10301 vs Box Receivable Cheques must match`);
  assert.equal(audit.reconciliation.glChequesReceivableBank, audit.reconciliation.subChequesReceivableBank, `${label}: GL 10302 vs Deposited Cheques must match`);
  assert.equal(audit.reconciliation.glChequesPayable, audit.reconciliation.subChequesPayable, `${label}: GL 30201 vs Payable Cheques must match`);
  assert.equal(audit.reconciliation.glSalesVat, audit.reconciliation.invSalesVat, `${label}: GL 30301 vs Sales VAT must match`);
  assert.equal(audit.reconciliation.glPurchaseVat, audit.reconciliation.invPurchaseVat, `${label}: GL 30302 vs Purchase VAT must match`);
  assert.equal(bs.isBalanced, true, `${label}: Balance sheet Assets vs Liabilities+Equity+Profit must balance`);

  const chqAuditCheck = audit.checks.find((c) => c.id === 'cheques-gl-reconcile');
  assert.equal(chqAuditCheck?.status, 'pass', `${label}: cheques-gl-reconcile must pass: ${JSON.stringify(chqAuditCheck)}`);

  const invGlCheck = audit.checks.find((c) => c.id === 'inventory-gl-reconcile');
  assert.equal(invGlCheck?.status, 'pass', `${label}: inventory-gl-reconcile must pass: ${JSON.stringify(invGlCheck)}`);

  const chqIndep = indep.allFindings.find((f) => f.controlArea === 'cheques');
  assert.equal(chqIndep, undefined, `${label}: Independent Audit Control 7 (Cheques/Sayadi) failed: ${JSON.stringify(chqIndep)}`);

  const balIndep = indep.allFindings.find((f) => f.controlArea === 'voucher_balance' || f.controlArea === 'gl_subsidiary');
  assert.equal(balIndep, undefined, `${label}: Independent Audit Balance/GL failed: ${JSON.stringify(balIndep)}`);

  return { tb, is, bs, pb, audit, indep };
}

async function runSimulation() {
  console.log('=== Running 3-User Real-World Accounting, Inventory & P2P Sync Simulation ===');

  // ---------------------------------------------------------------------------
  // STAGE 1: User 1 (Accountant on Laptop) — Opening, Purchases, Multi-Warehouse
  // ---------------------------------------------------------------------------
  let laptop = createInitialBlankReplica(DEV_LAPTOP, 'لپ‌تاپ مغازه');

  // 1A. RBAC check: Sales Officer (Mehran) cannot delete records or finalize permanent vouchers directly
  const sellerOp = laptop.rbacOperators.find((o) => o.role === 'sales_officer') ?? laptop.rbacOperators[0];
  if (sellerOp.role === 'sales_officer') {
    assert.equal(checkOperatorPermission(sellerOp, 'canIssueInvoice').allowed, true);
    assert.equal(checkOperatorPermission(sellerOp, 'canDeleteRecords').allowed, false);
    assert.equal(checkOperatorPermission(sellerOp, 'canFinalizeVoucher').allowed, false);
  }

  // 1B. Opening capital voucher (Cash 100M, Bank 900M -> Capital 1B)
  const openLines: VoucherLine[] = [
    { accountCode: '10101', accountTitle: 'صندوق مرکزی شرکت', description: 'موجودی اول دوره صندوق', debit: 100_000_000, credit: 0 },
    { accountCode: '10201', accountTitle: 'بانک ملت — حساب جاری شرکتی', description: 'موجودی اول دوره بانک', debit: 900_000_000, credit: 0 },
    { accountCode: '50101', accountTitle: 'سرمایه ثبت‌شده شرکت', description: 'سرمایه اولیه', debit: 0, credit: 1_000_000_000 },
  ];
  const openCheck = validateVoucherPayload({
    payload: { date: '1405/01/05', description: 'سند افتتاحیه سال ۱۴۰۵', voucherType: 'opening', lines: openLines },
    accounts: laptop.accounts,
    parties: laptop.parties,
    closedFiscalYears: laptop.profile.closedFiscalYears,
  });
  assert.equal(openCheck.valid, true, `Opening voucher validation failed: ${openCheck.errors.join(', ')}`);
  const baseOpen: Voucher = {
    id: 'vch_open_1405',
    ownerId: OWNER,
    voucherNumber: 1,
    date: '1405/01/05',
    fiscalYear: '1405',
    description: 'سند افتتاحیه سال ۱۴۰۵',
    voucherType: 'opening',
    status: 'permanent',
    totalDebit: openCheck.totalDebit,
    totalCredit: openCheck.totalCredit,
    lines: openCheck.sanitizedLines,
    _version: 1,
    updatedByDevice: DEV_LAPTOP,
    updatedAt: '2026-04-01T08:05:00.000Z',
    deviceId: DEV_LAPTOP,
  };
  baseOpen.integrityHash = computeVoucherIntegrityHash(baseOpen);
  laptop.vouchers.push(baseOpen);

  // 1C. Purchase #1 (Product A Cotton FIFO, 100 kg @ 3,000,000 + 10% VAT = 330M; Paid Bank 130M + Cheque 100M + Credit 100M)
  const pur1Plan = commitAtomicInvoice(laptop, {
    invoiceId: 'inv_pur_1',
    voucherId: 'vch_pur_1',
    chequeId: 'chq_pur_1',
    timestampIso: '2026-04-01T08:10:00.000Z',
    payload: {
      invoiceNumber: 'P-1405-001',
      invoiceType: 'purchase',
      date: '1405/01/10',
      partyId: 'pty_sup_1',
      partyName: 'کارخانه ریسندگی کاشان',
      warehouse: 'انبار مرکزی',
      subtotal: 300_000_000,
      discount: 0,
      vatAmount: 30_000_000,
      grandTotal: 330_000_000,
      paidCash: 0,
      paidBank: 130_000_000,
      paidCheque: 100_000_000,
      creditAmount: 100_000_000,
      status: 'issued',
      items: [
        {
          productId: 'prd_cotton_30',
          sku: 'YRN-CTN-30',
          productName: 'نخ پنبه ۱۰۰٪ نمره ۳۰/۱ شانه‌شده',
          unit: 'کیلوگرم',
          quantity: 100,
          unitPrice: 3_000_000,
          discount: 0,
          vatAmount: 30_000_000,
          lineTotal: 330_000_000,
        },
      ],
    },
  });
  assert.ok(pur1Plan.cheque, 'Payable Sayadi cheque must be created atomically');
  assert.equal(
    /^\d{16}$/.test(pur1Plan.cheque.sayadiId),
    true,
    `Auto-generated Sayadi ID "${pur1Plan.cheque.sayadiId}" MUST be exactly 16 numeric digits`
  );

  // 1D. Purchase #2 & #3 (Product B Polyester MWA in two different price batches: 50@2M and 50@2.6M -> avg 2.3M)
  commitAtomicInvoice(laptop, {
    invoiceId: 'inv_pur_2',
    voucherId: 'vch_pur_2',
    timestampIso: '2026-04-01T08:15:00.000Z',
    defaultCostingMethod: 'moving_average',
    payload: {
      invoiceNumber: 'P-1405-002',
      invoiceType: 'purchase',
      date: '1405/01/12',
      partyId: 'pty_sup_1',
      partyName: 'کارخانه ریسندگی کاشان',
      warehouse: 'انبار مرکزی',
      subtotal: 100_000_000,
      discount: 0,
      vatAmount: 10_000_000,
      grandTotal: 110_000_000,
      paidCash: 0,
      paidBank: 110_000_000,
      paidCheque: 0,
      creditAmount: 0,
      status: 'settled',
      items: [
        {
          productId: 'prd_poly_75',
          sku: 'YRN-PLY-75',
          productName: 'نخ فیلامنت پلی‌استر ۷۵/۳۶ DTY',
          unit: 'کیلوگرم',
          quantity: 50,
          unitPrice: 2_000_000,
          discount: 0,
          vatAmount: 10_000_000,
          lineTotal: 110_000_000,
        },
      ],
    },
  });
  commitAtomicInvoice(laptop, {
    invoiceId: 'inv_pur_3',
    voucherId: 'vch_pur_3',
    timestampIso: '2026-04-01T08:20:00.000Z',
    defaultCostingMethod: 'moving_average',
    payload: {
      invoiceNumber: 'P-1405-003',
      invoiceType: 'purchase',
      date: '1405/01/14',
      partyId: 'pty_sup_1',
      partyName: 'کارخانه ریسندگی کاشان',
      warehouse: 'انبار مرکزی',
      subtotal: 130_000_000,
      discount: 0,
      vatAmount: 13_000_000,
      grandTotal: 143_000_000,
      paidCash: 0,
      paidBank: 143_000_000,
      paidCheque: 0,
      creditAmount: 0,
      status: 'settled',
      items: [
        {
          productId: 'prd_poly_75',
          sku: 'YRN-PLY-75',
          productName: 'نخ فیلامنت پلی‌استر ۷۵/۳۶ DTY',
          unit: 'کیلوگرم',
          quantity: 50,
          unitPrice: 2_600_000,
          discount: 0,
          vatAmount: 13_000_000,
          lineTotal: 143_000_000,
        },
      ],
    },
  });
  const polyAfterPur = laptop.products.find((p) => p.id === 'prd_poly_75')!;
  assert.equal(polyAfterPur.stock, 100);
  assert.equal(polyAfterPur.buyPrice, 2_300_000, 'Moving weighted average of 50@2M + 50@2.6M MUST be 2.3M');

  // 1E. Inter-warehouse Transfer: Move 40 kg of Cotton Yarn from 'انبار مرکزی' -> 'انبار شادآباد'
  const cottonBeforeTrf = laptop.products.find((p) => p.id === 'prd_cotton_30')!;
  const whPlan = planProductWarehouseTransferWithVoucher({
    product: cottonBeforeTrf,
    targetWarehouse: 'انبار شادآباد',
    date: '1405/01/15',
    qty: 40,
    costingMethod: 'fifo',
    closedFiscalYears: laptop.profile.closedFiscalYears,
    accounts: laptop.accounts,
    ownerId: OWNER,
    referenceId: 'wh_trf_sim_1',
    voucherId: 'vch_trf_sim_1',
    nextVoucherNumber: nextVoucherNum(laptop),
    deviceId: DEV_LAPTOP,
  });
  assert.equal(whPlan.pnlImpactIrr, 0);
  laptop.products = laptop.products.map((p) =>
    p.id === cottonBeforeTrf.id
      ? { ...whPlan.updatedProduct, updatedAt: '2026-04-01T08:25:00.000Z', deviceId: DEV_LAPTOP }
      : p
  );
  if (whPlan.voucher) {
    laptop.vouchers.push({ ...whPlan.voucher, updatedAt: '2026-04-01T08:25:00.000Z', deviceId: DEV_LAPTOP });
  }

  const mwBeforeSale = computeMultiWarehouseMatrix({
    products: laptop.products,
    defaultCostingMethod: 'fifo',
  });
  const centralCottonPos = mwBeforeSale.positions.find(
    (p) => p.productId === 'prd_cotton_30' && p.warehouse === 'انبار مرکزی'
  );
  const shadCottonPos = mwBeforeSale.positions.find(
    (p) => p.productId === 'prd_cotton_30' && p.warehouse === 'انبار شادآباد'
  );
  assert.equal(centralCottonPos?.physicalQty, 60);
  assert.equal(shadCottonPos?.physicalQty, 40);

  // 1F. Warehouse Isolation Guard: Attempting to sell 50 kg from 'انبار شادآباد' (only has 40 kg) MUST throw!
  assert.throws(
    () =>
      planAtomicInvoiceCommit({
        invoiceId: 'inv_bad_wh',
        voucherId: 'vch_bad_wh',
        nextVoucherNumber: 99,
        ownerId: OWNER,
        deviceId: DEV_LAPTOP,
        payload: {
          invoiceNumber: 'F-BAD-WH',
          invoiceType: 'sale',
          date: '1405/01/16',
          partyId: 'pty_cus_1',
          partyName: 'بافندگی طوس مشهد',
          warehouse: 'انبار شادآباد',
          subtotal: 200_000_000,
          discount: 0,
          vatAmount: 20_000_000,
          grandTotal: 220_000_000,
          paidCash: 220_000_000,
          paidBank: 0,
          paidCheque: 0,
          creditAmount: 0,
          status: 'settled',
          items: [
            {
              productId: 'prd_cotton_30',
              sku: 'YRN-CTN-30',
              productName: 'نخ پنبه ۱۰۰٪ نمره ۳۰/۱ شانه‌شده',
              unit: 'کیلوگرم',
              quantity: 50,
              unitPrice: 4_000_000,
              discount: 0,
              vatAmount: 20_000_000,
              lineTotal: 220_000_000,
            },
          ],
        },
        products: laptop.products,
        defaultCostingMethod: 'fifo',
      }),
    /موجودی انبار/,
    'Selling 50 kg from انبار شادآباد (which only holds 40 kg) MUST reject instead of silently draining انبار مرکزی!'
  );

  // 1G. Laptop checks Baseline Audit before syncing to Mehran & Ehsan
  verifyReplicaFullAccountingHealth(laptop, 'Stage1-Laptop');

  // ---------------------------------------------------------------------------
  // STAGE 2: Initial 3-Device Mesh Sync (Laptop -> Mehran & Ehsan)
  // Verify P2P v3 E2EE + HKDF-HMAC + Replay Guard + Chunking/Reassembly
  // ---------------------------------------------------------------------------
  const syncT1 = '2026-04-01T09:00:00.000Z';
  const syncNowMs = Date.now();
  const laptopSnapT1 = buildSnapshotJson(laptop, syncT1);
  const meshSecret = 'AtlasRis#Mesh_2026_StrongKey!';
  const authTag = await computeMeshAuthTag(meshSecret);

  // Encrypt snapshot E2EE (AES-256-GCM with workspace-scoped HKDF+PBKDF2)
  const cipherSnapshot = await encryptMeshPayloadAesGcm(meshSecret, laptopSnapT1);
  assert.ok(cipherSnapshot.startsWith('mesh_e2ee_v1:'), 'E2EE ciphertext must start with mesh_e2ee_v1: prefix');

  const signedEnvelope = await signMeshMessageEnvelope(
    meshSecret,
    {
      type: 'mesh:state_payload',
      fromPeerId: DEV_LAPTOP,
      authTag,
      updatedAt: syncT1,
      payloadHash: 'sim_hash_t1',
      vectorClock: { [DEV_LAPTOP]: 3 },
      snapshotJson: cipherSnapshot,
      relayEnvelopes: [],
    },
    syncNowMs
  );

  // Chunk & send over mock RTCDataChannel
  const sentFrames: unknown[] = [];
  const mockConn = {
    open: true,
    send: (data: unknown) => {
      sentFrames.push(data);
    },
    dataChannel: { bufferedAmount: 0 },
  };
  const chunkSendRes = await sendWithMeshChunking(mockConn, signedEnvelope, {
    chunkSize: 4096,
    thresholdBytes: 4096,
  });
  assert.equal(chunkSendRes.chunked, true, 'Large snapshot must be split into SCTP-safe chunks');
  assert.ok(sentFrames.length >= 2);

  // Reassemble on Mehran's phone & verify MAC + replay protection
  const reassembler = new MeshChunkReassembler();
  let reassembledMsg: MeshWireMessage | null = null;
  for (const frame of sentFrames) {
    assert.equal(isMeshChunkEnvelope(frame), true);
    if (isMeshChunkEnvelope(frame)) {
      const res = reassembler.ingest(DEV_LAPTOP, frame, syncNowMs);
      if (res.status === 'complete') {
        reassembledMsg = res.payload as MeshWireMessage;
      }
    }
  }
  assert.ok(reassembledMsg, 'Chunk reassembly must produce complete signed envelope');

  const replayGuard = new MeshReplayGuard();
  const verifyOk = await verifyMeshMessageEnvelope({
    passphrase: meshSecret,
    expectedPeerId: DEV_LAPTOP,
    raw: reassembledMsg,
    replayGuard,
    nowMs: syncNowMs,
  });
  assert.equal(verifyOk.ok, true, `Valid P2P v3 packet failed verification: ${JSON.stringify(verifyOk)}`);

  // Replay attack MUST fail
  const replayBlocked = await verifyMeshMessageEnvelope({
    passphrase: meshSecret,
    expectedPeerId: DEV_LAPTOP,
    raw: reassembledMsg,
    replayGuard,
    nowMs: syncNowMs,
  });
  assert.equal(replayBlocked.ok, false);
  if (!replayBlocked.ok) assert.equal(replayBlocked.reason, 'replay_detected');

  // Spoofed sender MUST fail
  const spoofGuard = new MeshReplayGuard();
  const spoofRejected = await verifyMeshMessageEnvelope({
    passphrase: meshSecret,
    expectedPeerId: DEV_EHSAN,
    raw: reassembledMsg,
    replayGuard: spoofGuard,
    nowMs: syncNowMs,
  });
  assert.equal(spoofRejected.ok, false, 'Spoofed expectedPeerId MUST fail verification');

  const decryptedForMehran = await decryptMeshPayloadAesGcm(
    meshSecret,
    (reassembledMsg as Extract<MeshWireMessage, { type: 'mesh:state_payload' }>).snapshotJson
  );
  assert.equal(decryptedForMehran, laptopSnapT1);

  let mehran = applyMergedJsonToReplica(
    createInitialBlankReplica(DEV_MEHRAN, 'موبایل مهران'),
    decryptedForMehran
  );
  let ehsan = applyMergedJsonToReplica(
    createInitialBlankReplica(DEV_EHSAN, 'موبایل احسان'),
    mergeWorkspacesDeterministicLWW(
      buildSnapshotJson(createInitialBlankReplica(DEV_EHSAN, 'موبایل احسان'), syncT1),
      laptopSnapT1,
      DEV_EHSAN
    ).mergedSnapshotJson
  );

  // Check vector clock & batcher decision
  const vcDec = evaluateVectorExchangeDecision({
    localHash: 'h1',
    remoteHash: 'h2',
    localClock: { [DEV_LAPTOP]: 3, [DEV_MEHRAN]: 0 },
    remoteClock: { [DEV_LAPTOP]: 2, [DEV_MEHRAN]: 1 },
    localPeerId: DEV_LAPTOP,
    remotePeerId: DEV_MEHRAN,
    remotePendingRelayIds: [],
    localPendingRelayCountForRemote: 0,
  });
  assert.equal(vcDec.shouldSendLocalState, true);
  assert.equal(vcDec.shouldRequestRemoteState, true);

  let flushedOpCount = 0;
  const batcher = new MeshUpdateBatcher(
    (payload) => {
      flushedOpCount += payload.batchedCount;
    },
    { batchWindowMs: 5000, maxBatchDelayMs: 10000, maxBatchSize: 5 }
  );
  batcher.enqueue('op_a');
  batcher.enqueue('op_b');
  assert.equal(batcher.getPendingCount(), 2);
  const flushRes = batcher.flushNow();
  assert.equal(flushRes?.batchedCount, 2);
  assert.equal(flushedOpCount, 2);
  batcher.dispose();

  // ---------------------------------------------------------------------------
  // STAGE 3: All 3 Users Go Offline & Operate Simultaneously on Non-Conflicting
  // Entities + Offline Quota + Multi-Warehouse Sale + Sale Return + Tombstones
  // ---------------------------------------------------------------------------
  // Offline Quota Allocation on Cotton Yarn (60 kg in انبار مرکزی split safely across 3 devices, or Polyester 100 kg split)
  const polyTarget = mehran.products.find((p) => p.id === 'prd_poly_75')!;
  const polyQuota = allocateDeviceInventoryQuotas({
    productId: polyTarget.id,
    productName: polyTarget.name,
    totalAvailableStock: polyTarget.stock,
    shares: [
      { deviceId: DEV_LAPTOP, deviceLabel: 'لپ‌تاپ مغازه' },
      { deviceId: DEV_MEHRAN, deviceLabel: 'موبایل مهران' },
      { deviceId: DEV_EHSAN, deviceLabel: 'موبایل احسان' },
    ],
  });
  assert.equal(
    polyQuota.reduce((s, q) => s + q.allocatedQuotaQty, 0),
    100,
    '3-device offline quotas must sum cleanly without oversell'
  );

  // 3A. User 1 (Laptop offline at T=10:00):
  //   - Creates a draft voucher vch_draft_1 and then DELETES it cleanly (recording tombstone!)
  //   - Creates a Proforma invoice and converts it to a Sale Invoice with Cheque (20 kg Poly)
  const draftV: Voucher = {
    id: 'vch_draft_tmp',
    ownerId: OWNER,
    voucherNumber: nextVoucherNum(laptop),
    date: '1405/01/18',
    fiscalYear: '1405',
    description: 'سند پیش‌نویس موقت هزینه آزمایشی',
    voucherType: 'general',
    status: 'draft',
    totalDebit: 1_000_000,
    totalCredit: 1_000_000,
    lines: [
      { accountCode: '80201', accountTitle: 'هزینه عمومی', description: 'تست', debit: 1_000_000, credit: 0 },
      { accountCode: '10101', accountTitle: 'صندوق مرکزی', description: 'تست', debit: 0, credit: 1_000_000 },
    ],
    _version: 1,
    updatedAt: '2026-04-01T09:10:00.000Z',
    deviceId: DEV_LAPTOP,
  };
  laptop.vouchers.push(draftV);
  // First push draftV to Ehsan before Laptop deletes it (so Ehsan holds a stale copy!)
  ehsan = applyMergedJsonToReplica(
    ehsan,
    mergeWorkspacesDeterministicLWW(
      buildSnapshotJson(ehsan, '2026-04-01T09:12:00.000Z'),
      buildSnapshotJson(laptop, '2026-04-01T09:12:00.000Z'),
      DEV_EHSAN
    ).mergedSnapshotJson
  );
  assert.ok(ehsan.vouchers.some((v) => v.id === 'vch_draft_tmp'));

  // Laptop now deletes draftV and records durable tombstone
  laptop.vouchers = laptop.vouchers.filter((v) => v.id !== 'vch_draft_tmp');
  laptop._meshTombstones.vouchers = {
    ...(laptop._meshTombstones.vouchers || {}),
    vch_draft_tmp: { deletedAt: '2026-04-01T09:30:00.000Z', deviceId: DEV_LAPTOP },
  };

  // Laptop creates & converts Proforma -> Official Sale (20 kg Polyester -> remaining 80 kg)
  const proformaInv: Invoice = {
    id: 'inv_prof_1',
    ownerId: OWNER,
    invoiceNumber: 'PF-1405-001',
    invoiceType: 'proforma',
    date: '1405/01/18',
    partyId: 'pty_cus_2',
    partyName: 'تولیدی پوشاک البرز',
    warehouse: 'انبار مرکزی',
    subtotal: 56_000_000,
    discount: 0,
    vatAmount: 5_600_000,
    grandTotal: 61_600_000,
    paidCash: 0,
    paidBank: 21_600_000,
    paidCheque: 40_000_000,
    creditAmount: 0,
    status: 'issued',
    items: [
      {
        productId: 'prd_poly_75',
        sku: 'YRN-PLY-75',
        productName: 'نخ فیلامنت پلی‌استر ۷۵/۳۶ DTY',
        unit: 'کیلوگرم',
        quantity: 20,
        unitPrice: 2_800_000,
        discount: 0,
        vatAmount: 5_600_000,
        lineTotal: 61_600_000,
      },
    ],
  };
  const convPlan = planProformaToSaleConversion({
    proforma: proformaInv,
    conversionDate: '1405/01/19',
    products: laptop.products,
    parties: laptop.parties,
    existingInvoices: laptop.invoices,
    existingVouchers: laptop.vouchers,
    costingMethod: 'moving_average',
    closedFiscalYears: laptop.profile.closedFiscalYears,
    ownerId: OWNER,
    voucherId: 'vch_conv_1',
    nextVoucherNumber: nextVoucherNum(laptop),
    chequeId: 'chq_conv_1',
    deviceId: DEV_LAPTOP,
  });
  assert.ok(convPlan.cheque && /^\d{16}$/.test(convPlan.cheque.sayadiId), 'Converted proforma cheque Sayadi MUST be 16 digits');
  const convMap = new Map(
    convPlan.updatedProducts.map((p) => [p.id, { ...p, updatedAt: '2026-04-01T10:00:00.000Z', deviceId: DEV_LAPTOP }])
  );
  laptop.products = laptop.products.map((p) => convMap.get(p.id) ?? p);
  if (convPlan.voucher) laptop.vouchers.push({ ...convPlan.voucher, updatedAt: '2026-04-01T10:00:00.000Z', deviceId: DEV_LAPTOP });
  if (convPlan.cheque) laptop.cheques.push({ ...convPlan.cheque, updatedAt: '2026-04-01T10:00:00.000Z', deviceId: DEV_LAPTOP });
  laptop.invoices.push({ ...convPlan.invoice, updatedAt: '2026-04-01T10:00:00.000Z', deviceId: DEV_LAPTOP });

  // Laptop moves Cheque chq_conv_1: in_box -> deposited -> cleared (10301 -> 10302 -> 10201)
  const depTransition = planChequeStatusTransition({
    cheque: laptop.cheques.find((c) => c.id === 'chq_conv_1')!,
    newStatus: 'deposited',
    accounts: laptop.accounts,
    parties: laptop.parties,
    bankAccountCode: '10201',
  });
  assert.equal(depTransition.ok, true);
  const depV: Voucher = {
    id: 'vch_chq_dep_1',
    ownerId: OWNER,
    voucherNumber: nextVoucherNum(laptop),
    date: '1405/01/20',
    fiscalYear: '1405',
    description: depTransition.description,
    voucherType: 'treasury',
    status: 'permanent',
    totalDebit: 40_000_000,
    totalCredit: 40_000_000,
    lines: depTransition.lines,
    _version: 1,
    updatedAt: '2026-04-01T10:05:00.000Z',
    deviceId: DEV_LAPTOP,
  };
  depV.integrityHash = computeVoucherIntegrityHash(depV);
  laptop.vouchers.push(depV);
  laptop.cheques = laptop.cheques.map((c) =>
    c.id === 'chq_conv_1'
      ? { ...c, status: 'deposited', _version: (c._version ?? 1) + 1, updatedAt: '2026-04-01T10:05:00.000Z', deviceId: DEV_LAPTOP }
      : c
  );

  // 3B. User 2 (Mehran offline at T=10:15):
  //   - Edits Customer 1 phone & creditLimit (LWW timestamp strictly newer than 08:00!)
  //   - Sells 15 kg Cotton from 'انبار مرکزی' (credit 66M), within offline quota!
  //   - Checks quota guard rejects if Mehran tries to exceed his quota
  mehran.parties = mehran.parties.map((p) =>
    p.id === 'pty_cus_1'
      ? {
          ...p,
          phone: '05139990000',
          creditLimit: 400_000_000,
          _version: (p._version ?? 1) + 1,
          updatedAt: '2026-04-01T10:15:00.000Z',
          updatedByDevice: DEV_MEHRAN,
          deviceId: DEV_MEHRAN,
        }
      : p
  );
  const quotaOk = checkOfflineQuotaAvailability({
    productId: 'prd_cotton_30',
    productName: 'نخ پنبه',
    deviceId: DEV_MEHRAN,
    deviceLabel: 'موبایل مهران',
    deviceQuotaQty: 20,
    deviceAlreadySoldOfflineQty: 0,
    requestedQty: 15,
    allowNegativeStock: false,
  });
  assert.equal(quotaOk.allowed, true);
  commitAtomicInvoice(mehran, {
    invoiceId: 'inv_meh_sale_1',
    voucherId: 'vch_meh_sale_1',
    timestampIso: '2026-04-01T10:18:00.000Z',
    offlineDeviceQuotaByProductId: {
      prd_cotton_30: { quotaQty: 20, alreadySoldOfflineQty: 0 },
    },
    payload: {
      invoiceNumber: 'F-MEH-101',
      invoiceType: 'sale',
      date: '1405/01/21',
      partyId: 'pty_cus_1',
      partyName: 'بافندگی طوس مشهد',
      warehouse: 'انبار مرکزی',
      subtotal: 60_000_000,
      discount: 0,
      vatAmount: 6_000_000,
      grandTotal: 66_000_000,
      paidCash: 0,
      paidBank: 0,
      paidCheque: 0,
      creditAmount: 66_000_000,
      status: 'issued',
      items: [
        {
          productId: 'prd_cotton_30',
          sku: 'YRN-CTN-30',
          productName: 'نخ پنبه ۱۰۰٪ نمره ۳۰/۱ شانه‌شده',
          unit: 'کیلوگرم',
          quantity: 15,
          unitPrice: 4_000_000,
          discount: 0,
          vatAmount: 6_000_000,
          lineTotal: 66_000_000,
        },
      ],
    },
  });

  // 3C. User 3 (Ehsan offline at T=10:25):
  //   - Sells 10 kg Cotton FROM 'انبار شادآباد' (which has 40 kg!), then gets Sale Return of 4 kg -> 34 kg left in شادآباد
  commitAtomicInvoice(ehsan, {
    invoiceId: 'inv_ehs_sale_1',
    voucherId: 'vch_ehs_sale_1',
    chequeId: 'chq_ehs_sale_1',
    timestampIso: '2026-04-01T10:25:00.000Z',
    payload: {
      invoiceNumber: 'F-EHS-201',
      invoiceType: 'sale',
      date: '1405/01/22',
      partyId: 'pty_cus_2',
      partyName: 'تولیدی پوشاک البرز',
      warehouse: 'انبار شادآباد',
      subtotal: 40_000_000,
      discount: 0,
      vatAmount: 4_000_000,
      grandTotal: 44_000_000,
      paidCash: 14_000_000,
      paidBank: 0,
      paidCheque: 30_000_000,
      creditAmount: 0,
      status: 'settled',
      items: [
        {
          productId: 'prd_cotton_30',
          sku: 'YRN-CTN-30',
          productName: 'نخ پنبه ۱۰۰٪ نمره ۳۰/۱ شانه‌شده',
          unit: 'کیلوگرم',
          quantity: 10,
          unitPrice: 4_000_000,
          discount: 0,
          vatAmount: 4_000_000,
          lineTotal: 44_000_000,
        },
      ],
    },
  });

  // Check Ehsan's انبار شادآباد physical stock dropped ONLY in شادآباد (40 -> 30), while انبار مرکزی remained 60!
  const ehsMwAfterSale = computeMultiWarehouseMatrix({
    products: ehsan.products,
    defaultCostingMethod: 'fifo',
  });
  assert.equal(
    ehsMwAfterSale.positions.find((p) => p.productId === 'prd_cotton_30' && p.warehouse === 'انبار مرکزی')?.physicalQty,
    60,
    'Sale from انبار شادآباد MUST NOT touch انبار مرکزی FIFO layers!'
  );
  assert.equal(
    ehsMwAfterSale.positions.find((p) => p.productId === 'prd_cotton_30' && p.warehouse === 'انبار شادآباد')?.physicalQty,
    30,
    'انبار شادآباد FIFO stock must be 40 - 10 = 30 kg'
  );

  // Ehsan records Sale Return of 4 kg to انبار شادآباد recovering exact 3M FIFO cost
  commitAtomicInvoice(ehsan, {
    invoiceId: 'inv_ehs_sret_1',
    voucherId: 'vch_ehs_sret_1',
    timestampIso: '2026-04-01T10:30:00.000Z',
    payload: {
      invoiceNumber: 'SR-EHS-201',
      invoiceType: 'sale_return',
      sourceInvoiceId: 'inv_ehs_sale_1',
      date: '1405/01/23',
      partyId: 'pty_cus_2',
      partyName: 'تولیدی پوشاک البرز',
      warehouse: 'انبار شادآباد',
      subtotal: 16_000_000,
      discount: 0,
      vatAmount: 1_600_000,
      grandTotal: 17_600_000,
      paidCash: 17_600_000,
      paidBank: 0,
      paidCheque: 0,
      creditAmount: 0,
      status: 'settled',
      items: [
        {
          productId: 'prd_cotton_30',
          sku: 'YRN-CTN-30',
          productName: 'نخ پنبه ۱۰۰٪ نمره ۳۰/۱ شانه‌شده',
          unit: 'کیلوگرم',
          quantity: 4,
          unitPrice: 4_000_000,
          discount: 0,
          vatAmount: 1_600_000,
          lineTotal: 17_600_000,
        },
      ],
    },
  });
  verifyReplicaFullAccountingHealth(ehsan, 'Stage3-Ehsan-Offline');
  verifyReplicaFullAccountingHealth(mehran, 'Stage3-Mehran-Offline');
  verifyReplicaFullAccountingHealth(laptop, 'Stage3-Laptop-Offline');

  // ---------------------------------------------------------------------------
  // STAGE 4: 3-Device Mesh Reconnection, Relay & Conflict Scenarios
  // ---------------------------------------------------------------------------
  // 4A. Test Relay Envelope Compaction for Peer 3
  const outboxSamples: MeshSyncOutboxItem[] = [
    {
      operationId: 'op_1',
      target: 'p2p_mesh',
      originDeviceId: DEV_MEHRAN,
      summary: 'edit 1',
      payloadHash: 'h1',
      snapshotJson: '{"id":1}',
      deliveredToPeers: [],
      requiredPeers: [DEV_EHSAN],
      status: 'pending',
      retryCount: 0,
      errorMessage: null,
      voucherCount: 1,
      invoiceCount: 1,
      productCount: 2,
      createdAt: '2026-04-01T10:15:00.000Z',
      updatedAt: '2026-04-01T10:15:00.000Z',
    },
    {
      operationId: 'op_2',
      target: 'p2p_mesh',
      originDeviceId: DEV_MEHRAN,
      summary: 'edit 2',
      payloadHash: 'h2',
      snapshotJson: '{"id":2}',
      deliveredToPeers: [],
      requiredPeers: [DEV_EHSAN],
      status: 'pending',
      retryCount: 0,
      errorMessage: null,
      voucherCount: 2,
      invoiceCount: 2,
      productCount: 2,
      createdAt: '2026-04-01T10:18:00.000Z',
      updatedAt: '2026-04-01T10:18:00.000Z',
    },
  ];
  const relayEnvs = buildRelayEnvelopesFromOutbox(outboxSamples, '{"id":2}');
  const compacted = compactRelayEnvelopesForPeer(relayEnvs, DEV_EHSAN, 'main_hash_other');
  assert.equal(compacted.length, 2, 'Metadata for ACK routing should remain while superseded snapshot is stripped');
  assert.equal(compacted.find((e) => e.operationId === 'op_1')?.snapshotJson, '', 'Superseded op_1 snapshot MUST be compacted to empty string');
  assert.equal(compacted.find((e) => e.operationId === 'op_2')?.snapshotJson, '{"id":2}', 'Newest op_2 snapshot MUST be retained');

  // 4B. LWW Convergence & Tombstone Non-Resurrection (Laptop deleted vch_draft_tmp, Ehsan has stale copy)
  const laptopJson = buildSnapshotJson(laptop, '2026-04-01T11:00:00.000Z');
  const mehranJson = buildSnapshotJson(mehran, '2026-04-01T11:00:00.000Z');
  const ehsanJson = buildSnapshotJson(ehsan, '2026-04-01T11:00:00.000Z');

  // Notice Cotton Yarn was modified on both Mehran (-15 مرکزی) and Ehsan (-6 شادآباد) concurrently ->
  // Conflict Analyzer MUST flag the concurrent product stock collision AND keep separate invoices visible!
  const conflictMehEhs = analyzeAccountingSnapshotConflict(mehranJson, ehsanJson);
  assert.equal(conflictMehEhs.hasConflicts, true);
  assert.equal(conflictMehEhs.hasFinancialConflicts, true);
  assert.ok(
    conflictMehEhs.allConflicts.some((c) => c.collection === 'products' && c.id === 'prd_cotton_30'),
    'Concurrent offline product stock edits on Mehran & Ehsan MUST be flagged in conflict analyzer'
  );

  // Merge Laptop + Ehsan: vch_draft_tmp MUST stay deleted via _meshTombstones!
  const lwwLapEhs = mergeWorkspacesDeterministicLWW(ehsanJson, laptopJson, DEV_EHSAN);
  const ehsanAfterLaptopMerge = applyMergedJsonToReplica(ehsan, lwwLapEhs.mergedSnapshotJson);
  assert.equal(
    ehsanAfterLaptopMerge.vouchers.some((v) => v.id === 'vch_draft_tmp'),
    false,
    'Deleted draft voucher on Laptop MUST NOT be resurrected by Ehsan stale copy'
  );

  // Merge Laptop + Mehran: Mehran's newer party update (05139990000 @ 10:15) MUST win over Laptop's 08:00 version!
  const lwwLapMeh = mergeWorkspacesDeterministicLWW(laptopJson, mehranJson, DEV_LAPTOP);
  const lapAfterMeh = applyMergedJsonToReplica(laptop, lwwLapMeh.mergedSnapshotJson);
  assert.equal(
    lapAfterMeh.parties.find((p) => p.id === 'pty_cus_1')?.phone,
    '05139990000',
    'Newer offline party edit on Mehran MUST win LWW cleanly'
  );

  // 4C. Permanent Voucher Immutability Guard (Ehsan cannot overwrite Laptop's permanent voucher via newer timestamp)
  const forgedEhsan = cloneState(ehsan);
  const tamperedOpen = {
    ...forgedEhsan.vouchers.find((v) => v.id === 'vch_open_1405')!,
    description: 'دستکاری مخرب',
    updatedAt: '2026-12-31T23:59:59.000Z',
    deviceId: DEV_EHSAN,
  };
  forgedEhsan.vouchers = forgedEhsan.vouchers.map((v) => (v.id === 'vch_open_1405' ? tamperedOpen : v));
  const immMerge = mergeWorkspacesDeterministicLWW(
    laptopJson,
    buildSnapshotJson(forgedEhsan, '2026-12-31T23:59:59.000Z'),
    DEV_LAPTOP
  );
  assert.ok(immMerge.protectedFinancialConflicts.length >= 1, 'Permanent voucher overwrite attempt MUST be blocked and flagged');
  const lapProtected = applyMergedJsonToReplica(laptop, immMerge.mergedSnapshotJson);
  assert.equal(
    lapProtected.vouchers.find((v) => v.id === 'vch_open_1405')?.description,
    'سند افتتاحیه سال ۱۴۰۵'
  );

  // 4D. 3-Device Oversell Detection Scenario (Baseline=10 remaining; Mehran sells 7, Ehsan sells 6 -> 13 > 10 -> shortage 3)
  const oversellCheck = detectMultiDeviceInventoryOversell({
    baselineProducts: [
      { ...laptop.products[0], id: 'prd_scarcity', name: 'کالای کم‌یاب', stock: 10 },
    ],
    baselineInvoices: [],
    localProducts: [
      { ...laptop.products[0], id: 'prd_scarcity', name: 'کالای کم‌یاب', stock: 3 },
    ],
    remoteProducts: [
      { ...laptop.products[0], id: 'prd_scarcity', name: 'کالای کم‌یاب', stock: 4 },
    ],
    localInvoices: [
      {
        id: 'ov_loc',
        ownerId: OWNER,
        invoiceNumber: 'OV-1',
        invoiceType: 'sale',
        date: '1405/01/25',
        partyId: 'pty_cus_1',
        partyName: 'مشتری',
        warehouse: 'انبار مرکزی',
        subtotal: 7_000_000,
        discount: 0,
        vatAmount: 0,
        grandTotal: 7_000_000,
        paidCash: 7_000_000,
        paidBank: 0,
        paidCheque: 0,
        creditAmount: 0,
        status: 'settled',
        items: [{ productId: 'prd_scarcity', sku: 'SC', productName: 'کالای کم‌یاب', unit: 'کیلو', quantity: 7, unitPrice: 1_000_000, discount: 0, vatAmount: 0, lineTotal: 7_000_000 }],
      },
    ],
    remoteInvoices: [
      {
        id: 'ov_rem',
        ownerId: OWNER,
        invoiceNumber: 'OV-2',
        invoiceType: 'sale',
        date: '1405/01/25',
        partyId: 'pty_cus_2',
        partyName: 'مشتری ۲',
        warehouse: 'انبار مرکزی',
        subtotal: 6_000_000,
        discount: 0,
        vatAmount: 0,
        grandTotal: 6_000_000,
        paidCash: 6_000_000,
        paidBank: 0,
        paidCheque: 0,
        creditAmount: 0,
        status: 'settled',
        items: [{ productId: 'prd_scarcity', sku: 'SC', productName: 'کالای کم‌یاب', unit: 'کیلو', quantity: 6, unitPrice: 1_000_000, discount: 0, vatAmount: 0, lineTotal: 6_000_000 }],
      },
    ],
  });
  assert.equal(oversellCheck.hasOversellConflict, true);
  assert.equal(oversellCheck.conflicts[0].shortageQty, 3);

  // 4E. Safe Manual Merge + Unacknowledged Local Outbox Fail-Closed Guard
  const unack = inspectUnacknowledgedLocalMutations({
    localSnapshotJson: mehranJson,
    remoteSnapshotJson: ehsanJson,
    pendingOutboxCount: 2,
  });
  assert.equal(unack.hasUnacknowledgedMutations, true);

  const safeRestoreBlocked = await executeSafeRemoteRestore({
    source: 'p2p_mesh',
    localSnapshotJson: mehranJson,
    remoteSnapshotJson: ehsanJson,
    pendingOutboxCount: 2,
    isAutoResolved: true,
    schemaVersion: 3,
    savePreBackup: async () => true,
    archivePendingOutbox: async () => ({
      ok: true,
      expectedCount: 2,
      archivedCount: 2,
      verifiedRemainingPendingCount: 0,
      preRestoreBackupId: 'bak_1',
    }),
    applyRemoteImport: () => true,
  });
  assert.equal(safeRestoreBlocked.ok, false, 'Auto-restore MUST NOT wipe unacknowledged outbox silently');

  // ---------------------------------------------------------------------------
  // STAGE 5: Post-Merge Unified Ledger Rebuild + Full Accounting Operations
  // (Stocktaking, Bulk Stocktaking, Invoice Cancellation, Year-End Closing)
  // ---------------------------------------------------------------------------
  // Rebuild inventory cost layers deterministically from merged movements (like post-conflict recovery)
  const mergedUnified = cloneState(lapAfterMeh);
  // Also absorb Ehsan's synced post-tombstone invoices + vouchers + cheques
  for (const v of ehsanAfterLaptopMerge.vouchers) {
    if (!mergedUnified.vouchers.some((x) => x.id === v.id)) mergedUnified.vouchers.push(v);
  }
  for (const inv of ehsanAfterLaptopMerge.invoices) {
    if (!mergedUnified.invoices.some((x) => x.id === inv.id)) mergedUnified.invoices.push(inv);
  }
  for (const c of ehsanAfterLaptopMerge.cheques) {
    if (!mergedUnified.cheques.some((x) => x.id === c.id)) mergedUnified.cheques.push(c);
  }
  // Recalculate Cotton product from its purchase + sales + sale_return movements
  const cottonMovements = [
    { id: 'inv_pur_1', date: '1405/01/10', kind: 'purchase' as const, productId: 'prd_cotton_30', warehouse: 'انبار مرکزی', qty: 100, totalCostIrr: 300_000_000 },
    { id: 'inv_meh_sale_1', date: '1405/01/21', kind: 'sale' as const, productId: 'prd_cotton_30', warehouse: 'انبار مرکزی', qty: 15 },
    { id: 'inv_ehs_sale_1', date: '1405/01/22', kind: 'sale' as const, productId: 'prd_cotton_30', warehouse: 'انبار مرکزی', qty: 10 },
    { id: 'inv_ehs_sret_1', date: '1405/01/23', kind: 'sale_return' as const, productId: 'prd_cotton_30', warehouse: 'انبار مرکزی', qty: 4, unitCostIrr: 3_000_000, sourceRefId: 'inv_ehs_sale_1' },
  ];
  const cottonRecalc = recalculateInventoryLedger({
    productId: 'prd_cotton_30',
    warehouse: 'انبار مرکزی',
    costingMethod: 'fifo',
    movements: cottonMovements,
  });
  assert.equal(cottonRecalc.conservationDeltaIrr, 0, 'Recalculated FIFO conservation delta MUST be 0 IRR');
  assert.equal(cottonRecalc.finalState.stockQty, 79); // 100 - 15 - 10 + 4 = 79 kg

  const polyRecalc = recalculateInventoryLedger({
    productId: 'prd_poly_75',
    warehouse: 'انبار مرکزی',
    costingMethod: 'moving_average',
    movements: [
      { id: 'inv_pur_2', date: '1405/01/12', kind: 'purchase', productId: 'prd_poly_75', warehouse: 'انبار مرکزی', qty: 50, totalCostIrr: 100_000_000 },
      { id: 'inv_pur_3', date: '1405/01/14', kind: 'purchase', productId: 'prd_poly_75', warehouse: 'انبار مرکزی', qty: 50, totalCostIrr: 130_000_000 },
      { id: 'inv_prof_1_conv', date: '1405/01/19', kind: 'sale', productId: 'prd_poly_75', warehouse: 'انبار مرکزی', qty: 20 },
    ],
  });
  assert.equal(polyRecalc.conservationDeltaIrr, 0);
  assert.equal(polyRecalc.finalState.stockQty, 80);

  mergedUnified.products = mergedUnified.products.map((p) => {
    if (p.id === 'prd_cotton_30') {
      return {
        ...p,
        stock: cottonRecalc.finalState.stockQty,
        buyPrice: cottonRecalc.finalState.weightedAvgUnitCostIrr,
        costLayers: cottonRecalc.finalState.layers,
        inventoryValueIrr: cottonRecalc.finalState.totalValueIrr,
      };
    }
    if (p.id === 'prd_poly_75') {
      return {
        ...p,
        stock: polyRecalc.finalState.stockQty,
        buyPrice: polyRecalc.finalState.weightedAvgUnitCostIrr,
        costLayers: polyRecalc.finalState.layers,
        inventoryValueIrr: polyRecalc.finalState.totalValueIrr,
      };
    }
    return p;
  });

  // Verify Unified Multi-User Books BEFORE stocktaking
  verifyReplicaFullAccountingHealth(mergedUnified, 'Stage5-Unified-Before-Stocktake');

  // 5A. Single & Bulk Stocktaking (Surplus +1 on Cotton, Shortage -2 on Polyester)
  const bulkPlan = planBulkStocktakingWithCostLayers({
    products: mergedUnified.products,
    items: [
      { productId: 'prd_cotton_30', countedStock: 80 }, // +1 surplus
      { productId: 'prd_poly_75', countedStock: 78 }, // -2 shortage
    ],
    date: '1405/01/26',
    reason: 'انبارگردانی مشترک پایان ماه',
    accounts: mergedUnified.accounts,
    ownerId: OWNER,
    batchReferenceId: 'stk_bulk_sim',
    voucherId: 'vch_stk_bulk_sim',
    nextVoucherNumber: nextVoucherNum(mergedUnified),
    deviceId: DEV_LAPTOP,
  });
  mergedUnified.products = bulkPlan.updatedProducts;
  if (bulkPlan.voucher) mergedUnified.vouchers.push(bulkPlan.voucher);

  verifyReplicaFullAccountingHealth(mergedUnified, 'Stage5-Unified-After-BulkStocktake');

  // 5B. Invoice Cancellation (cancel Mehran's credit sale inv_meh_sale_1 -> restores 15 kg Cotton + reverses voucher)
  const cancelPlan = planInvoiceCancellation({
    invoice: mergedUnified.invoices.find((i) => i.id === 'inv_meh_sale_1')!,
    cancellationDate: '1405/01/27',
    products: mergedUnified.products,
    vouchers: mergedUnified.vouchers,
    cheques: mergedUnified.cheques,
    costingMethod: 'fifo',
    closedFiscalYears: mergedUnified.profile.closedFiscalYears,
    ownerId: OWNER,
    reversalVoucherId: 'vch_cancel_meh_1',
    nextVoucherNumber: nextVoucherNum(mergedUnified),
    deviceId: DEV_LAPTOP,
  });
  const cMap = new Map(cancelPlan.updatedProducts.map((p) => [p.id, p]));
  mergedUnified.products = mergedUnified.products.map((p) => cMap.get(p.id) ?? p);
  mergedUnified.invoices = mergedUnified.invoices.map((i) =>
    i.id === 'inv_meh_sale_1' ? { ...i, status: 'cancelled' } : i
  );
  if (cancelPlan.reversalVoucher) mergedUnified.vouchers.push(cancelPlan.reversalVoucher);

  verifyReplicaFullAccountingHealth(mergedUnified, 'Stage5-Unified-After-Cancel');

  // 5C. Seasonal 169 VAT Report & Closing Checklist
  const vat169 = computeSeasonal169Report(mergedUnified.invoices, mergedUnified.parties);
  assert.ok(vat169.length >= 2, 'Seasonal 169 report must cover both suppliers and customers');

  const preCloseCheck = evaluatePeriodClosingChecklist({
    profile: mergedUnified.profile,
    accounts: mergedUnified.accounts,
    vouchers: mergedUnified.vouchers,
    invoices: mergedUnified.invoices,
    parties: mergedUnified.parties,
    products: mergedUnified.products,
    cheques: mergedUnified.cheques,
    assets: [],
    fiscalYear: '1405',
  });
  assert.equal(preCloseCheck.canCloseNow, true, `Period closing checklist blocked unexpectedly: ${JSON.stringify(preCloseCheck.checks.filter((i) => i.status === 'fail'))}`);

  // 5D. Year-End Closing & Balanced 1406 Opening Voucher
  const yecPlan = planYearEndClosing({
    accounts: mergedUnified.accounts,
    vouchers: mergedUnified.vouchers,
    fiscalYear: '1405',
    nextVoucherNumber: nextVoucherNum(mergedUnified),
    ownerId: OWNER,
    deviceId: DEV_LAPTOP,
    closedFiscalYears: mergedUnified.profile.closedFiscalYears,
  });
  assert.equal(yecPlan.closingVoucher.totalDebit, yecPlan.closingVoucher.totalCredit);
  assert.equal(yecPlan.nextYearOpeningVoucher.totalDebit, yecPlan.nextYearOpeningVoucher.totalCredit);
  assert.equal(verifyVoucherIntegrityHash(yecPlan.closingVoucher), true);
  assert.equal(verifyVoucherIntegrityHash(yecPlan.nextYearOpeningVoucher), true);

  // 5E. In-Transit Warehouse Transfer Isolation + Tracked Kardex Verification
  const multiWhProd = mergedUnified.products.find((p) => p.id === 'prd_cotton_30')!;
  const trackedTrf = executeTrackedWarehouseTransfer({
    product: multiWhProd,
    qty: 10,
    fromWarehouse: 'انبار مرکزی',
    toWarehouse: 'انبار تبریز',
    date: '1405/01/28',
    transferNumber: 'TRF-1405-099',
    mode: 'in_transit',
    operatorName: 'خانم کاظمی',
    defaultCostingMethod: 'fifo',
    notes: 'حواله ارسال بین‌شهری به تبریز',
  });
  assert.equal(
    trackedTrf.updatedProduct.costLayers?.some((l) => (l.warehouse || '').startsWith('در راه → ')),
    true,
    'In-transit transfer MUST create in-transit virtual warehouse layer'
  );
  // Selling from تبریز BEFORE receipt MUST throw!
  assert.throws(
    () =>
      applyInventoryMovementStep(
        {
          productId: trackedTrf.updatedProduct.id,
          costingMethod: 'fifo',
          warehouse: trackedTrf.updatedProduct.warehouse,
          stockQty: trackedTrf.updatedProduct.stock,
          totalValueIrr: trackedTrf.updatedProduct.inventoryValueIrr || 0,
          weightedAvgUnitCostIrr: trackedTrf.updatedProduct.buyPrice,
          layers: trackedTrf.updatedProduct.costLayers || [],
        },
        {
          id: 'premature_tabriz_sale',
          date: '1405/01/29',
          kind: 'sale',
          productId: trackedTrf.updatedProduct.id,
          warehouse: 'انبار تبریز',
          qty: 5,
        }
      ),
    /موجودی انبار/,
    'Premature sale from destination warehouse while stock is still in-transit MUST throw!'
  );
  const kardexCentral = computeWarehouseProductKardex({
    product: multiWhProd,
    warehouse: 'انبار مرکزی',
    invoices: mergedUnified.invoices,
    transfers: [trackedTrf.transferRecord],
  });
  assert.ok(kardexCentral.length >= 1, 'Warehouse Kardex ledger must trace movements');
  const whCheck = evaluateWarehouseShortageSurplus({
    product: multiWhProd,
    warehouse: 'انبار مرکزی',
    countedQty: multiWhProd.stock,
    defaultCostingMethod: 'fifo',
  });
  assert.equal(whCheck.productId, multiWhProd.id);

  // ---------------------------------------------------------------------------
  // STAGE 6: Verify UI/Context/Sync Contract Remediation (Bugs #1-#4)
  // ---------------------------------------------------------------------------
  // 6A. In-place LWW update (cheque bankName + party creditLimit) propagates cleanly across all 3 devices
  const syncInPlaceT1 = '2026-04-02T11:00:00.000Z';
  const laptopInPlaceUpdated: SimulatedReplicaState = {
    ...mergedUnified,
    cheques: mergedUnified.cheques.map((c, idx) =>
      idx === 0
        ? {
            ...c,
            bankName: 'بانک تجارت (ویرایش درجا)',
            _version: (c._version ?? 1) + 1,
            updatedAt: '2026-04-02T11:05:00.000Z',
            deviceId: DEV_LAPTOP,
            updatedByDevice: DEV_LAPTOP,
          }
        : c
    ),
  };
  const mehranPreInPlace = buildSnapshotJson(mergedUnified, syncInPlaceT1);
  const laptopPostInPlace = buildSnapshotJson(laptopInPlaceUpdated, '2026-04-02T11:05:00.000Z');
  const inPlaceMerge = mergeWorkspacesDeterministicLWW(
    mehranPreInPlace,
    laptopPostInPlace,
    DEV_MEHRAN
  );
  assert.equal(inPlaceMerge.changed, true, 'In-place cheque edit with stamped updatedAt MUST trigger LWW merge update');
  assert.ok(inPlaceMerge.updatedCount >= 1);
  const parsedInPlace = JSON.parse(inPlaceMerge.mergedSnapshotJson) as { cheques: Cheque[] };
  assert.equal(
    parsedInPlace.cheques.some((c) => c.bankName === 'بانک تجارت (ویرایش درجا)'),
    true,
    'Merged snapshot MUST preserve the updated cheque bankName'
  );

  // 6B. Source-level contract checks on fixed application modules
  const accountingCtxSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/context/AccountingContext.tsx'),
    'utf8'
  );
  const meshHookSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/hooks/useLocalFirstMeshSync.ts'),
    'utf8'
  );
  const inspectorDrawerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/InvoiceInspectorDrawer.tsx'),
    'utf8'
  );
  const accountingEngineSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/lib/accountingEngine.ts'),
    'utf8'
  );

  // Check Bug #1 fix: 16-digit purely numeric auto-generated Sayadi ID in planAtomicInvoiceCommit
  assert.equal(
    accountingEngineSrc.includes('SYD${'),
    false,
    'Invalid SYD-prefixed Sayadi ID generator must never remain in accountingEngine.ts'
  );

  // Check Bug #2 fix: settleInvoiceBalance creates Cheque entity atomically & InvoiceInspectorDrawer uses 10301
  assert.ok(
    accountingCtxSrc.includes('settlementCheque: Cheque | undefined') &&
      accountingCtxSrc.includes('setCheques((prev) => [settlementCheque, ...prev])') &&
      accountingCtxSrc.includes('cheque: settlementCheque'),
    'settleInvoiceBalance must atomically create & persist Cheque entity when settling by cheque'
  );
  assert.ok(
    inspectorDrawerSrc.includes("setSettleAccountCode(isReceipt ? '10301' : '30201')") &&
      inspectorDrawerSrc.includes("chequeDetails?:"),
    'InvoiceInspectorDrawer must use 10301 for receivable cheques and forward chequeDetails'
  );

  // Check Bug #4 fix: _meshTombstones tracking + digestSyncCollection in stateRevisionSignal + relayProtectedConflicts
  assert.ok(
    accountingCtxSrc.includes("holoo_apex_mesh_tombstones_v1") &&
      accountingCtxSrc.includes('recordMeshTombstone(') &&
      accountingCtxSrc.includes('_meshTombstones: activeTombstones') &&
      accountingCtxSrc.includes('applyRestoredMeshTombstones(parsed._meshTombstones)'),
    'AccountingContext must durably track, export, and import _meshTombstones'
  );
  assert.ok(
    meshHookSrc.includes('digestSyncCollection(') &&
      meshHookSrc.includes('relayProtectedConflicts') &&
      meshHookSrc.includes("window.localStorage.getItem('holoo_apex_mesh_tombstones_v1')"),
    'useLocalFirstMeshSync must hash record versions/updatedAt/tombstones in stateRevisionSignal and collect relayProtectedConflicts'
  );

  console.log('✓ 3-User Simulation completed cleanly!');
}

runSimulation().catch((err) => {
  console.error('SIMULATION FAILED:', err);
  process.exit(1);
});
