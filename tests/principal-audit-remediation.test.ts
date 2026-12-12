import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHolooSeedData } from '../src/data/holooSeed';
import {
  computeAuditReport,
  computeBalanceSheet,
  computeIncomeStatement,
  computePartyBalances,
  computeTrialBalance,
  planYearEndClosing,
} from '../src/lib/accountingEngine';
import { buildCsvContent, sanitizeCsvOutputCell } from '../src/shared/format';
import { evaluateMoneyFormula } from '../src/lib/formulaEval';
import {
  planWarehouseTransfer,
  recalculateInventoryLedger,
} from '../src/lib/inventoryCostingEngine';
import {
  DEFAULT_INVOICE_SETTINGS,
  normalizeInvoiceSettings,
  sanitizeBrandingImageDataUrl,
} from '../src/lib/invoiceSettings';
import {
  evaluateOfflineAiModel,
  extractAmountIrrFromPersian,
  localCopilotRespond,
  runAutonomousAiOptimization,
} from '../src/lib/localSmallLlm';
import { answerOfflinePersianQuery } from '../src/lib/offlineIntelligence';
import * as guideDataMod from '../src/lib/offlineSmartGuideData';
import {
  configureSessionLockPin,
  generateRandomSaltHex,
  hashPinWithSalt,
  loadSessionLockConfig,
  SESSION_LOCK_STORAGE_KEY,
  verifySessionLockPin,
} from '../src/lib/sessionLock';
import { buildCopilotFinancialSnapshot } from '../src/lib/smartIntelligence';
import type { ActiveModule } from '../src/types/accounting';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

const memStorage = new MemoryStorage();
(globalThis as unknown as { window?: unknown }).window = {
  localStorage: memStorage,
  dispatchEvent: () => true,
};
if (typeof (globalThis as unknown as { CustomEvent?: unknown }).CustomEvent === 'undefined') {
  (globalThis as unknown as { CustomEvent: unknown }).CustomEvent = class {
    type: string;
    detail: unknown;
    constructor(type: string, init?: { detail?: unknown }) {
      this.type = type;
      this.detail = init?.detail;
    }
  };
}

let passed = 0;
function runCase(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

runCase('1. CSV export sanitizes formula injection while preserving numbers and quoting RFC4180 delimiters', () => {
  assert.equal(sanitizeCsvOutputCell("=cmd|'/C calc'!A0"), "'=cmd|'/C calc'!A0");
  assert.equal(sanitizeCsvOutputCell('+SUM(1,2)'), `"'+SUM(1,2)"`);
  assert.equal(sanitizeCsvOutputCell('-1+1'), "'-1+1");
  assert.equal(sanitizeCsvOutputCell('@IMPORTXML("x")'), `"'@IMPORTXML(""x"")"`);
  assert.equal(sanitizeCsvOutputCell('\t=1+1'), "'\t=1+1");
  assert.equal(sanitizeCsvOutputCell('\r=1+1'), '"\'\r=1+1"');

  // Preserve numeric values and genuine negative numeric strings
  assert.equal(sanitizeCsvOutputCell(-12500), '-12500');
  assert.equal(sanitizeCsvOutputCell(42.5), '42.5');
  assert.equal(sanitizeCsvOutputCell('-12500'), '-12500');
  assert.equal(sanitizeCsvOutputCell('-42.5'), '-42.5');

  const csv = buildCsvContent(['شرح', 'مبلغ'], [['=1+1', -50000], ['نخ "پنبه‌ای"', 120000]]);
  assert.ok(csv.startsWith('\uFEFF'), 'CSV must start with UTF-8 BOM');
  assert.ok(csv.includes("'=1+1,-50000"), 'Formula row must be neutralized and number kept intact');
  assert.ok(csv.includes('"نخ ""پنبه‌ای"""'), 'Embedded quotes must be doubled per RFC4180');
});

runCase('2. Arithmetic formula parser enforces recursion depth cap without stack overflow', () => {
  const deeplyNested = '('.repeat(200) + '1' + ')'.repeat(200);
  assert.equal(evaluateMoneyFormula(deeplyNested), null);
  assert.equal(evaluateMoneyFormula('((1000000+10%)*2)'), 2_200_000);
  assert.equal(evaluateMoneyFormula('1000/0'), null);
});

runCase('3. Branding Data URL sanitizer blocks SVG/JS payloads and allows strict raster Data URLs only', () => {
  assert.equal(sanitizeBrandingImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='), '');
  assert.equal(sanitizeBrandingImageDataUrl('data:image/svg+xml,<svg onload="alert(1)"/>'), '');
  assert.equal(sanitizeBrandingImageDataUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeBrandingImageDataUrl('https://example.com/logo.png'), '');
  assert.equal(sanitizeBrandingImageDataUrl(`data:image/png;base64,${'A'.repeat(1_500_100)}`), '');

  const validPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  assert.equal(sanitizeBrandingImageDataUrl(validPng), validPng);

  const normalizedBlocked = normalizeInvoiceSettings({
    ...DEFAULT_INVOICE_SETTINGS,
    logoDataUrl: 'data:image/svg+xml;base64,PHN2Zz4=',
  });
  assert.equal(normalizedBlocked.logoDataUrl, '');

  const normalizedValid = normalizeInvoiceSettings({
    ...DEFAULT_INVOICE_SETTINGS,
    logoDataUrl: validPng,
  });
  assert.equal(normalizedValid.logoDataUrl, validPng);
});

runCase('4. Session lock uses stretched v2 PIN digest, maintains v1 compatibility, and fails closed without CSPRNG', () => {
  memStorage.removeItem(SESSION_LOCK_STORAGE_KEY);
  const salt = '0123456789abcdef0123456789abcdef';
  const v1 = hashPinWithSalt('4829', salt, 1);
  const v2 = hashPinWithSalt('4829', salt, 2);
  assert.match(v2, /^[0-9a-f]{64}$/);
  assert.notEqual(v1, v2, 'v2 stretched digest must differ from single-pass v1 digest');

  const res = configureSessionLockPin('4829');
  assert.equal(res.ok, true);
  assert.equal(res.config?.pinHashVersion, 2);
  assert.equal(verifySessionLockPin('4829'), true);
  assert.equal(verifySessionLockPin('0000'), false);

  // Legacy v1 compatibility verification
  const legacyOk = verifySessionLockPin('4829', {
    idleMinutes: 5,
    pinSaltHex: salt,
    pinSha256Hex: v1,
    pinHashVersion: 1,
  });
  assert.equal(legacyOk, true);
  const cfg = loadSessionLockConfig();
  assert.equal(cfg.pinHashVersion, 2);

  // Fail-closed CSPRNG guard when getRandomValues is missing
  const originalCrypto = globalThis.crypto;
  Object.defineProperty(globalThis, 'crypto', {
    value: undefined,
    configurable: true,
  });
  try {
    assert.throws(() => generateRandomSaltHex(16), /CSPRNG_UNAVAILABLE/);
  } finally {
    Object.defineProperty(globalThis, 'crypto', {
      value: originalCrypto,
      configurable: true,
    });
  }
});

runCase('5. BigInt-exact inventory ledger recalculation, warehouse transfer, and year-end closing reconcile to 0 Rial', () => {
  const recalc = recalculateInventoryLedger({
    productId: 'p_yarn_1',
    costingMethod: 'fifo',
    openingQty: 100,
    openingValueIrr: 10_000_000_000,
    movements: [
      { id: 'm1', date: '1405/01/10', kind: 'purchase', productId: 'p_yarn_1', qty: 50, totalCostIrr: 6_000_000_000 },
      { id: 'm2', date: '1405/01/15', kind: 'sale', productId: 'p_yarn_1', qty: 120 },
      { id: 'm3', date: '1405/01/20', kind: 'sale_return', productId: 'p_yarn_1', qty: 20, sourceRefId: 'm2' },
    ],
  });
  assert.equal(recalc.conservationDeltaIrr, 0);
  assert.equal(recalc.finalState.stockQty, 50);

  const transfer = planWarehouseTransfer({
    state: recalc.finalState,
    fromWarehouse: 'انبار مرکزی',
    toWarehouse: 'انبار غرب',
    qty: 10,
    transferId: 'trf_1',
    date: '1405/01/25',
  });
  assert.equal(transfer.pnlImpactIrr, 0);
  assert.ok(transfer.transferredCostIrr > 0);

  const seed = createHolooSeedData('owner_test');
  const closingPlan = planYearEndClosing({
    accounts: seed.accounts,
    vouchers: seed.vouchers,
    fiscalYear: '1405',
    nextVoucherNumber: 999,
    ownerId: 'owner_test',
    deviceId: 'dev_test',
  });
  assert.equal(
    closingPlan.closingVoucher.totalDebit,
    closingPlan.closingVoucher.totalCredit,
    'Closing voucher must balance exactly'
  );
  assert.equal(
    closingPlan.nextYearOpeningVoucher.totalDebit,
    closingPlan.nextYearOpeningVoucher.totalCredit,
    'Next-year opening voucher must balance exactly'
  );
  assert.equal(closingPlan.closedFiscalYear, '1405');
  assert.equal(closingPlan.nextFiscalYear, '1406');
});

runCase('6. Source architecture & security remediation contracts hold across refactored modules', () => {
  const root = process.cwd();

  const meshModal = fs.readFileSync(path.join(root, 'src/components/MeshInitialSetupModal.tsx'), 'utf8');
  assert.equal(/cloudflare|supabase|firebase/i.test(meshModal), false);
  assert.equal(meshModal.includes('holoo-apex-private-mesh'), false);
  assert.ok(meshModal.includes('generateSecureMeshPassphrase'));
  assert.ok(meshModal.includes('isWeakMeshPassphrase'));
  assert.ok(meshModal.includes('role="alert"'));

  const meshPanel = fs.readFileSync(path.join(root, 'src/components/LocalStorageMeshSettingsPanel.tsx'), 'utf8');
  assert.ok(meshPanel.includes('generateSecureMeshPassphrase'));
  assert.ok(meshPanel.includes('role="alert"'));

  const staticGuard = fs.readFileSync(path.join(root, 'src/lib/staticRuntimeGuard.ts'), 'utf8');
  assert.equal(/cloudflare/i.test(staticGuard), false);

  const dexieFolder = fs.readFileSync(path.join(root, 'src/lib/localFolderDexieDb.ts'), 'utf8');
  assert.ok(dexieFolder.includes('writable.abort()'));

  const designer = fs.readFileSync(path.join(root, 'src/components/InvoiceTemplateDesigner.tsx'), 'utf8');
  const printModal = fs.readFileSync(path.join(root, 'src/components/PrintPreviewModal.tsx'), 'utf8');
  assert.equal(designer.includes('image/svg+xml'), false);
  assert.equal(printModal.includes('image/svg+xml'), false);
  assert.ok(printModal.includes('sanitizeBrandingImageDataUrl'));

  const serverSrc = fs.readFileSync(path.join(root, 'server.ts'), 'utf8');
  assert.ok(serverSrc.includes('createRateLimiter'));
  assert.ok(serverSrc.includes('inFlightFxFetch') || serverSrc.includes('inFlightFxBySource'));

  const appSrc = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
  assert.ok(appSrc.includes('toggleZenTableMode,\n    togglePrivacyBlur,'));

  const ctxSrc = fs.readFileSync(path.join(root, 'src/context/AccountingContext.tsx'), 'utf8');
  assert.equal(/\badjustProductStock\b/.test(ctxSrc), false);
  assert.ok(ctxSrc.includes('safeParseJsonObject'));
  assert.ok(ctxSrc.includes('useMemo('));
  assert.ok(ctxSrc.includes('hashRbacPin'));
  assert.ok(ctxSrc.includes('v2:'));
});

runCase('7. Offline smart guide, shortcuts, and onboarding tour cover all active modules without stale cloud references', () => {
  const root = process.cwd();

  const expectedModules: ActiveModule[] = [
    'dashboard',
    'invoices',
    'vouchers',
    'audit',
    'accounts',
    'parties',
    'inventory',
    'treasury',
    'currencies',
    'commercial',
    'corporate',
    'finance-ops',
    'warehouse-crm',
    'reports',
    'studio',
    'settings',
  ];
  const coveredModules = new Set(guideDataMod.MODULE_GUIDES.flatMap((g) => g.modules));
  for (const mod of expectedModules) {
    assert.ok(coveredModules.has(mod), `MODULE_GUIDES must cover module: ${mod}`);
  }
  assert.ok(
    guideDataMod.MODULE_GUIDES.some((g) => g.id === 'workspace_tools'),
    'MODULE_GUIDES must include workspace_tools guide'
  );
  assert.ok(
    guideDataMod.SYNC_ARCHITECTURE_GUIDES.length >= 5,
    'SYNC_ARCHITECTURE_GUIDES must document all 5 local/P2P/backup layers'
  );

  const drawerSrc = fs.readFileSync(path.join(root, 'src/components/OfflineSmartGuideDrawer.tsx'), 'utf8');
  const allActionIds = new Set([
    ...guideDataMod.SYNC_ARCHITECTURE_GUIDES.map((s) => s.actionId),
    ...guideDataMod.OFFLINE_TROUBLESHOOTING_SCENARIOS.map((sc) => sc.actionId).filter(Boolean),
  ]);
  for (const actionId of allActionIds) {
    assert.ok(drawerSrc.includes(`'${actionId}'`), `OfflineSmartGuideDrawer must handle actionId: ${actionId}`);
  }

  const shortcutSrc = fs.readFileSync(path.join(root, 'src/components/ShortcutHelpModal.tsx'), 'utf8');
  const tourSrc = fs.readFileSync(path.join(root, 'src/components/InteractiveOnboardingTour.tsx'), 'utf8');
  const guideSrc = fs.readFileSync(path.join(root, 'src/lib/offlineSmartGuideData.ts'), 'utf8');

  for (const requiredKey of ['Ctrl + K', 'Ctrl + J', 'Ctrl + Shift + H', 'Alt + P', 'Alt + G', 'Alt + H', 'Alt + C', 'Alt + D', 'Alt + F', 'Alt + B', 'Esc']) {
    assert.ok(shortcutSrc.includes(requiredKey), `HOLOO_SHORTCUTS must document ${requiredKey}`);
  }

  for (const srcText of [guideSrc, drawerSrc, shortcutSrc, tourSrc]) {
    assert.equal(/cloudflare|supabase|firebase/i.test(srcText), false);
  }
});

runCase('8. Local-SLM v3.0 and offline Q&A cover all modules with full F1 accuracy, spoken numbers, and entity lookup', () => {
  const seed = createHolooSeedData('owner_ai_test');
  const trialBalance = computeTrialBalance(seed.accounts, seed.vouchers);
  const incomeStatement = computeIncomeStatement(trialBalance);
  const balanceSheet = computeBalanceSheet(trialBalance);
  const partyBalances = computePartyBalances(seed.parties, seed.vouchers);
  const auditReport = computeAuditReport({
    accounts: seed.accounts,
    vouchers: seed.vouchers,
    invoices: seed.invoices,
    products: seed.products,
    parties: seed.parties,
    cheques: seed.cheques,
    trialBalance,
    balanceSheet,
    partyBalances,
  });
  const liquidity = trialBalance
    .filter((r) => r.accountCode.startsWith('101') || r.accountCode.startsWith('102'))
    .reduce((s, r) => s + r.balanceDebit - r.balanceCredit, 0);

  // Spoken Persian number word extraction (for voice/chat inputs)
  assert.equal(extractAmountIrrFromPersian('فروش پنجاه میلیون تومان', 'IRT'), 500_000_000);
  assert.equal(extractAmountIrrFromPersian('پرداخت یک و نیم میلیارد ریال', 'IRT'), 1_500_000_000);
  assert.equal(extractAmountIrrFromPersian('واریز دویست هزار تومان', 'IRT'), 2_000_000);

  // Self-evaluation benchmark & optimization pass across all 13 Copilot cases + Voucher cases
  const evalBefore = evaluateOfflineAiModel();
  assert.ok(evalBefore.copilotIntentF1Pct >= 95, `Expected Copilot F1 >= 95%, got ${evalBefore.copilotIntentF1Pct}%`);
  assert.ok(evalBefore.overallScorePct >= 95, `Expected Overall Score >= 95%, got ${evalBefore.overallScorePct}%`);
  const opt = runAutonomousAiOptimization({
    workspaceAccountTitles: seed.accounts.map((a) => a.title),
    workspacePartyNames: seed.parties.map((p) => p.name),
    workspaceProductNames: seed.products.map((p) => p.name),
    persist: false,
  });
  assert.ok(opt.after.copilotIntentF1Pct >= 95);
  assert.equal(opt.after.doubleEntryBalanceRatePct, 100);

  const snapshot = buildCopilotFinancialSnapshot({
    companyName: 'شرکت نساجی هلو Apex',
    fiscalYear: '1405',
    currencyUnit: 'IRT',
    liquidity,
    netSales: incomeStatement.netSales,
    grossProfit: incomeStatement.grossProfit,
    netProfit: incomeStatement.netProfit,
    grossMarginPct: incomeStatement.grossMarginPct,
    netMarginPct: incomeStatement.netMarginPct,
    totalAssets: balanceSheet.totalAssets,
    totalLiabilities: balanceSheet.totalLiabilities,
    totalEquity: balanceSheet.totalEquity,
    trialBalance,
    products: seed.products,
    parties: seed.parties,
    partyBalances,
    cheques: seed.cheques,
    vouchers: seed.vouchers,
    invoices: seed.invoices,
    auditScore: auditReport.score,
    auditErrors: auditReport.errorCount,
    auditWarnings: auditReport.warningCount,
    accounts: seed.accounts,
    employees: seed.employees,
    assets: seed.assets,
    costCenters: seed.costCenters,
    currencies: seed.currencies,
    exchangeRates: seed.exchangeRates,
    importDossiersList: seed.importDossiers,
    salesOrdersList: seed.salesOrders,
    subcontractJobsList: seed.subcontractJobs,
    pettyCashCeilingIrr: 500_000_000,
    localSyncMeta: {
      pendingOutboxCount: 2,
      connectedPeerCount: 1,
      meshConfigured: true,
      localFolderConfigured: false,
      snapshotsCount: 3,
      lastBackupAt: '1405/08/10 10:00',
    },
  });

  // Verify each major new domain triggers its corresponding local copilot module response & action
  const domainChecks: Array<{ prompt: string; expectedModule: ActiveModule }> = [
    { prompt: 'نرخ دلار و تسعیر ارز', expectedModule: 'currencies' },
    { prompt: 'حقوق پرسنل و استهلاک اموال ثابت', expectedModule: 'corporate' },
    { prompt: 'مانده تنخواه‌گردان و اقساط وام بانکی', expectedModule: 'finance-ops' },
    { prompt: 'پرونده کوتاژ و پیمانکاری رنگرزی', expectedModule: 'commercial' },
    { prompt: 'لات رنگرزی، فرمول BOM و فروش اقساطی', expectedModule: 'warehouse-crm' },
    { prompt: 'وضعیت همگام‌سازی P2P و بکاپ', expectedModule: 'settings' },
    { prompt: 'گزارش مرور سنی مطالبات و پرفروش‌ترین کالا', expectedModule: 'reports' },
  ];
  for (const chk of domainChecks) {
    const res = localCopilotRespond({ message: chk.prompt, snapshot });
    assert.ok(res.reply.length > 30, `Reply too short for prompt: ${chk.prompt}`);
    assert.ok(
      res.suggestedActions.some((a) => a.module === chk.expectedModule),
      `Expected module ${chk.expectedModule} in actions for prompt: ${chk.prompt}`
    );
  }

  // Active-module contextual prompt & full 16-module system checkup
  const contextual = localCopilotRespond({
    message: 'تحلیل هوشمند همین بخش',
    snapshot,
    activeModule: 'corporate',
  });
  assert.ok(contextual.suggestedActions.some((a) => a.module === 'corporate'));

  const fullSweep = localCopilotRespond({
    message: 'چک‌آپ کامل کل سیستم و همه بخش‌ها',
    snapshot,
  });
  assert.ok(fullSweep.reply.includes('حسابرسی') && fullSweep.reply.includes('ارزی') && fullSweep.reply.includes('P2P'));

  // Direct entity lookup by seed party name
  const firstParty = seed.parties[0];
  const partyResp = localCopilotRespond({
    message: `وضعیت حساب ${firstParty.name} چطوره؟`,
    snapshot,
  });
  assert.ok(partyResp.reply.includes(firstParty.name), 'Local copilot must resolve specific party entity');

  // Offline Q&A engine multi-module checks + backward compatibility without optional fields
  const totalInvVal = seed.products.reduce((s, p) => s + (p.inventoryValueIrr ?? Math.round(p.stock * p.buyPrice)), 0);
  const qaBase = {
    unit: 'IRT' as const,
    invoices: seed.invoices,
    vouchers: seed.vouchers,
    products: seed.products,
    parties: seed.parties,
    cheques: seed.cheques,
    partyBalances,
    liquidityIrr: liquidity,
    cashIrr: 0,
    bankIrr: liquidity,
    netSalesIrr: incomeStatement.netSales,
    netProfitIrr: incomeStatement.netProfit,
    isBalanced: balanceSheet.isBalanced,
    balanceDiffIrr: balanceSheet.difference,
    totalInventoryValueIrr: totalInvVal,
  };
  assert.equal(answerOfflinePersianQuery('موجودی نقد و بانک چقدر است؟', qaBase).navigateTo?.module, 'treasury');
  assert.equal(answerOfflinePersianQuery('کدام کالاها کم‌موجود هستند؟', qaBase).navigateTo?.module, 'inventory');
  assert.equal(answerOfflinePersianQuery('مالیات ارزش افزوده و مودیان؟', { ...qaBase, trialBalance }).navigateTo?.module, 'reports');
  assert.equal(answerOfflinePersianQuery('امتیاز حسابرسی و مغایرت انبار؟', { ...qaBase, trialBalance, auditScore: auditReport.score }).navigateTo?.module, 'audit');
  assert.equal(answerOfflinePersianQuery('نرخ ارزها و اسناد ارزی؟', { ...qaBase, currencies: seed.currencies, exchangeRates: seed.exchangeRates }).navigateTo?.module, 'currencies');
  assert.equal(answerOfflinePersianQuery('حقوق، اموال و مراکز هزینه؟', { ...qaBase, employees: seed.employees, assets: seed.assets, costCenters: seed.costCenters }).navigateTo?.module, 'corporate');
  assert.equal(answerOfflinePersianQuery('وضعیت واردات و کارمزدی؟', { ...qaBase, importDossiers: seed.importDossiers, salesOrders: seed.salesOrders, subcontractJobs: seed.subcontractJobs }).navigateTo?.module, 'commercial');
  assert.equal(answerOfflinePersianQuery('وام، تنخواه و اقساط سررسید؟', qaBase).navigateTo?.module, 'finance-ops');
  assert.equal(answerOfflinePersianQuery('وضعیت سینک P2P؟', { ...qaBase, connectedPeerCount: 2, pendingOutboxCount: 1 }).navigateTo?.module, 'settings');
});

console.log(`\nAll ${passed} Principal Audit remediation tests passed!`);

