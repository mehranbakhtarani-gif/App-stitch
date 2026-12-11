import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  convertForeignToIrr,
  convertIrrToForeign,
  getEffectiveExchangeRate,
} from '../src/lib/currency';
import {
  createDefaultDashboardLayout,
  normalizeDashboardLayout,
  reorderIds,
  toggleDashboardWidgetVisibility,
} from '../src/lib/dashboardLayout';

const root = process.cwd();
const menuSource = fs.readFileSync(path.join(root, 'src/lib/holooMenuTree.ts'), 'utf8');
const menuItems = new Map<string, string>();
for (const match of menuSource.matchAll(/key:\s*'([^']+)'[\s\S]{0,300}?module:\s*'([^']+)'/g)) {
  menuItems.set(match[1], match[2]);
}

const dashboardFiles = [
  'src/components/DashboardView.tsx',
  'src/components/DashboardWidget.tsx',
  'src/components/DashboardChequeAlerts.tsx',
  'src/components/LiveFxTickerCard.tsx',
  'src/components/dashboard/AnalyticsSuitePanel.tsx',
  'src/components/dashboard/HolooOperationsPanel.tsx',
  'src/components/dashboard/AccountWatchlistCard.tsx',
  'src/components/dashboard/QuickActionsAndAlertsBentoCard.tsx',
  'src/components/dashboard/RecentInvoicesBentoCard.tsx',
];

let checkedRoutes = 0;
for (const relativePath of dashboardFiles) {
  const source = fs.readFileSync(path.join(root, relativePath), 'utf8');
  for (const match of source.matchAll(/onNavigate\(\s*'([^']+)'\s*,\s*'([^']*)'\s*,\s*'([^']+)'\s*\)/g)) {
    const [, moduleName, , subKey] = match;
    checkedRoutes += 1;
    assert.equal(
      menuItems.get(subKey),
      moduleName,
      `Dashboard route ${relativePath} sends ${subKey} to the wrong or missing module`
    );
  }
}
assert.ok(checkedRoutes >= 50, 'Dashboard route audit should cover all current shortcut links');

const tickerSource = fs.readFileSync(path.join(root, 'src/components/LiveFxTickerCard.tsx'), 'utf8');
const analyticsSource = fs.readFileSync(path.join(root, 'src/components/dashboard/AnalyticsSuitePanel.tsx'), 'utf8');
const dashboardSource = fs.readFileSync(path.join(root, 'src/components/DashboardView.tsx'), 'utf8');
const serverSource = fs.readFileSync(path.join(root, 'server.ts'), 'utf8');
assert.ok(tickerSource.includes("onNavigate('currencies', 'rates', 'tr-fx-reval')"), 'FX manage button must use the registered currency submenu');
assert.ok(!analyticsSource.includes('LiveFxTickerCard'), 'The live FX card must not be duplicated in analytics');
assert.ok(dashboardSource.includes('وضعیت مالی و حساب‌ها') && dashboardSource.includes('پیگیری‌ها و عملیات روزانه') && dashboardSource.includes('تحلیل هوشمند و پایش'), 'Executive dashboard cards must be grouped by business purpose');
assert.ok(dashboardSource.indexOf('وضعیت مالی و حساب‌ها') < dashboardSource.indexOf('پیگیری‌ها و عملیات روزانه'), 'Financial cards must precede daily operations');
assert.ok(dashboardSource.indexOf('پیگیری‌ها و عملیات روزانه') < dashboardSource.indexOf('تحلیل هوشمند و پایش'), 'Daily operations must precede intelligence and monitoring');
const chequeAlertsSource = fs.readFileSync(path.join(root, 'src/components/DashboardChequeAlerts.tsx'), 'utf8');
const treasurySource = fs.readFileSync(path.join(root, 'src/components/TreasuryView.tsx'), 'utf8');
assert.ok(chequeAlertsSource.includes("onNavigate('treasury', 'transfer', 'tr-transfer')") && treasurySource.includes("initialIntent === 'transfer'"), 'Bank shortfall transfer shortcut must open the transfer tab');
assert.ok(tickerSource.includes('aria-label="انتخاب منبع نرخ ارز"') && tickerSource.includes('netarz'), 'FX ticker must expose a selectable second source');
assert.ok(serverSource.includes("'/api/live-fx'") && serverSource.includes('tgju.org') && serverSource.includes('alanchand.com'), 'Optional local server must handle /api/live-fx with TGJU and AlanChand support');

const defaults = createDefaultDashboardLayout();
assert.deepEqual(normalizeDashboardLayout(null), defaults);
const reordered = reorderIds(defaults.widgetOrder, 'urgent_cheques', 'recent_invoices');
assert.deepEqual(reordered, ['urgent_cheques', 'recent_invoices', 'quick_actions', 'liquidity_pulse']);
const hidden = toggleDashboardWidgetVisibility(defaults, 'quick_actions');
assert.ok(hidden.hiddenWidgets.includes('quick_actions'));
assert.ok(!toggleDashboardWidgetVisibility(hidden, 'quick_actions').hiddenWidgets.includes('quick_actions'));
const malformed = normalizeDashboardLayout({ widgetOrder: ['unknown', 'quick_actions', 'quick_actions'], hiddenWidgets: ['bad-id'] });
assert.deepEqual(malformed.widgetOrder, ['quick_actions', 'recent_invoices', 'liquidity_pulse', 'urgent_cheques']);
assert.deepEqual(malformed.hiddenWidgets, []);

assert.equal(convertForeignToIrr(1.25, 100_000), 125_000);
assert.equal(convertIrrToForeign(125_000, 100_000, 2), 1.25);
const currencies = [{
  id: 'usd',
  ownerId: 'owner',
  code: 'USD',
  name: 'دلار آمریکا',
  symbol: '$',
  isBase: false,
  decimalPlaces: 2,
  defaultRateToIrr: 900_000,
  active: true,
}];
const exchangeRates = [{
  id: 'rate-1',
  ownerId: 'owner',
  currencyCode: 'USD',
  date: '1405/09/01',
  rateToIrr: 1_000_000,
  rateType: 'market' as const,
}];
assert.equal(getEffectiveExchangeRate('USD', '1405/09/01', exchangeRates, currencies).rateToIrr, 1_000_000);
assert.equal(getEffectiveExchangeRate('USD', '1405/09/02', exchangeRates, currencies).rateToIrr, 1_000_000);
assert.equal(getEffectiveExchangeRate('USD', '1405/08/30', [], currencies).rateToIrr, 900_000);

console.log(`✓ Dashboard and FX card audit passed (${checkedRoutes} navigation targets, card layout, currency math, local/live FX config)`);
