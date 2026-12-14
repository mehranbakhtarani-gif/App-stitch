import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

const primitivesSrc = readProjectFile('src/components/ui/DesignLawsPrimitives.tsx');
const cssSrc = readProjectFile('src/index.css');
const searchSrc = readProjectFile('src/components/SmartGlobalSearch.tsx');
const desktopShellSrc = readProjectFile('src/components/stitch/StitchDesktopView.tsx');
const dashboardSrc = readProjectFile('src/components/DashboardView.tsx');
const quickEntrySrc = readProjectFile('src/components/MobileQuickEntrySheet.tsx');
const invoicesSrc = readProjectFile('src/components/InvoicesView.tsx');
const treasurySrc = readProjectFile('src/components/TreasuryView.tsx');

// 1. All 8 reusable 20-Design-Laws primitives are exported cleanly
for (const symbol of [
  'export const ParetoQuickLaunchStrip',
  'export const DailyAccountingProgressCard',
  'export const CleanPragnanzAndDirectCharts',
  'export const ConnectedStatusStepper',
  'export const ProgressiveDisclosurePanel',
  'export const TeslerAutoDefaultsStrip',
  'export const InlineActiveUserHint',
  'export const PeakEndCompletionCard',
]) {
  assert.ok(
    primitivesSrc.includes(symbol),
    `Expected DesignLawsPrimitives.tsx to export ${symbol}`
  );
}

// 2. Crisp "After" Precision Minimalism theme system (Light + Dark + Mobile/Tablet 44px touch targets)
for (const token of [
  '.apex-law-card',
  '.apex-law-von-restorff',
  '.apex-law-peer-tile',
  '.apex-law-common-region',
  '#2563eb',
  '#f8fafc',
  '#0b1120',
  'min-height: 44px',
]) {
  assert.ok(cssSrc.includes(token), `Expected src/index.css to define ${token}`);
}

// 3. Law 12 (Recognition over Recall) in SmartGlobalSearch.tsx
assert.ok(searchSrc.includes('apex_recent_searches_v1'), 'Expected persistent recent searches key');
assert.ok(searchSrc.includes('جستجوها و مراجعات اخیر'), 'Expected Recent searches section in modal');
assert.ok(searchSrc.includes('جستجوهای اخیر (انتخاب سریع)'), 'Expected Recent dropdown in inline search box');

// 4. Law 7 (Serial Position Effect) in App.tsx desktop sidebar & mobile drawer
assert.ok(desktopShellSrc.includes('Anchored Bottom Quick Invoice CTA (Law 7: Serial Position Effect)'), 'Expected Serial Position Effect CTA in StitchDesktopView sidebar');
assert.ok(desktopShellSrc.includes('ثبت سریع فاکتور'), 'Expected anchored primary CTA in desktop sidebar footer');
assert.ok(desktopShellSrc.includes('ثبت سریع فاکتور، سند حسابداری یا چک جدید'), 'Expected primary quick-create CTA in desktop shell');

// 5. Dashboard composition: the legacy design-law primitives remain exported,
// while the active Stitch dashboards provide the responsive implementation.
assert.ok(dashboardSrc.includes('StitchMobileDashboard'), 'DashboardView must mount the responsive mobile dashboard');
assert.ok(dashboardSrc.includes('StitchDesktopView'), 'DashboardView must mount the desktop dashboard');
const mobileDashboardSrc = readProjectFile('src/components/stitch/StitchMobileDashboard.tsx');
assert.ok(mobileDashboardSrc.includes('export const StitchMobileDashboard'), 'Expected the active mobile dashboard implementation');
assert.ok(mobileDashboardSrc.includes('financialSnapshot'), 'Mobile dashboard must consume live financial data');
assert.ok(mobileDashboardSrc.includes('onNavigate'), 'Mobile dashboard must expose working module navigation');
assert.ok(desktopShellSrc.includes('BentoSummaryCards'), 'Desktop dashboard must render its live KPI summary cards');
assert.ok(desktopShellSrc.includes('QuickActionsAndAlertsBentoCard'), 'Desktop dashboard must render quick actions and alerts');
assert.ok(desktopShellSrc.includes('AnalyticsSuitePanel'), 'Desktop dashboard must render its analytics suite');
assert.ok(primitivesSrc.includes('export const ParetoQuickLaunchStrip'), 'Expected the reusable Pareto primitive to remain available');
assert.ok(primitivesSrc.includes('export const DailyAccountingProgressCard'), 'Expected the reusable daily progress primitive to remain available');
assert.ok(primitivesSrc.includes('export const CleanPragnanzAndDirectCharts'), 'Expected the reusable direct-label chart primitive to remain available');
assert.ok(!dashboardSrc.includes('AurelaSpatialOsSection'), 'DashboardView must not import deleted AurelaSpatialOsSection');

// 6. MobileQuickEntrySheet wires Proximity (2), Tesler (5), Progressive Disclosure (8), Parkinson (15), Default Effect (19), Peak-End (20)
for (const marker of [
  'TeslerAutoDefaultsStrip',
  'ProgressiveDisclosurePanel',
  'PeakEndCompletionCard',
  'apex-law-common-region',
  'مبلغ آماده:',
  'مقدار سریع:',
  'پیش‌فرض',
]) {
  assert.ok(
    quickEntrySrc.includes(marker),
    `Expected MobileQuickEntrySheet.tsx to include ${marker}`
  );
}

// 7. InvoicesView & TreasuryView wire Law 16 (Uniform Connectedness) & Law 17 (Paradox of the Active User)
assert.ok(invoicesSrc.includes('ConnectedStatusStepper'), 'Expected ConnectedStatusStepper in InvoicesView');
assert.ok(invoicesSrc.includes('InlineActiveUserHint'), 'Expected InlineActiveUserHint in InvoicesView');
assert.ok(treasurySrc.includes('ConnectedStatusStepper'), 'Expected ConnectedStatusStepper in TreasuryView');
assert.ok(treasurySrc.includes('InlineActiveUserHint'), 'Expected InlineActiveUserHint in TreasuryView');

console.log('ALL 20 DESIGN LAWS UI VERIFICATION TESTS PASSED');

// 8. Invoice reference 16: mobile multi-unit entry remains fully usable and print preview
// keeps the selected invoice, paper presets, and phone-sized controls.
const printPreviewSrc = readProjectFile('src/components/PrintPreviewModal.tsx');
for (const marker of [
  'className="p-3 grid grid-cols-1 lg:grid-cols-12',
  'تعداد به {prod?.secondaryUnit || \'کارتن\'}',
  'تعداد به {prod?.bobbinUnit || \'بوبین\'}',
  'مقدار / وزن به {prod?.unit || \'کیلوگرم\'}',
  'فی هر',
  'تخفیف',
  '{formatMoney(comp?.lineTotal ?? 0, unit)}',
  'showCartonCol &&',
  'showBobbinCol &&',
  'Settlement & Totals',
]) {
  assert.ok(invoicesSrc.includes(marker), `Invoice composer must retain mobile field ${marker}`);
}
for (const marker of [
  'initialMode="invoices"',
  'initialInvoiceIds=',
  'selectedInvoicesList.map((i) => i.id)',
  'setShowPrintPreviewModal(true)',
]) {
  assert.ok(invoicesSrc.includes(marker), `Invoice print flow must preserve ${marker}`);
}
for (const marker of [
  "paperSize === 'a4-landscape'",
  "paperSize === 'invoice-a5'",
  "@page { size: A5 portrait;",
  "@page { size: A4 portrait;",
  'showMobileControls || orderedPages.length === 0',
  'setZoomPct(fit)',
  'disabled={orderedPages.length === 0}',
  'چاپ / PDF',
  'min-h-[44px]',
]) {
  assert.ok(printPreviewSrc.includes(marker), `Print preview must preserve responsive print feature ${marker}`);
}

// 9. Treasury reference 17: mobile summary, cashflow preview and navigation
// must remain visible through the tablet range while the desktop header waits
// until the lg shell breakpoint (the bottom dock is still active below lg).
const treasuryMobileSummary = 'aria-label="خلاصه خزانه‌داری و مدیریت چک صیادی"';
const treasuryCashflowSummary = 'aria-label="پیش‌بینی جریان نقدینگی خزانه"';
assert.ok(treasurySrc.includes(treasuryMobileSummary), 'Treasury must retain the mobile cash/cheque summary');
assert.ok(treasurySrc.includes(treasuryCashflowSummary), 'Treasury must retain the mobile cashflow summary');
assert.ok(treasurySrc.includes('className="lg:hidden glass-panel rounded-[26px]'), 'Treasury mobile summary must remain visible below lg');
assert.ok(treasurySrc.includes('className="lg:hidden glass-panel rounded-[22px]'), 'Treasury mobile cashflow card must remain visible below lg');
assert.ok(treasurySrc.includes('className="hidden lg:flex flex-col lg:flex-row'), 'Treasury desktop header must start at lg');
assert.ok(treasurySrc.includes('className="lg:hidden flex flex-col gap-2 no-print"'), 'Treasury mobile navigation/actions must remain visible below lg');

// 10. Every Stitch mobile workspace follows the shell's lg breakpoint so
// the mobile dock never coexists with prematurely hidden mobile summaries.
const inventoryResponsiveSrc = readProjectFile('src/components/InventoryView.tsx');
const partiesResponsiveSrc = readProjectFile('src/components/PartiesView.tsx');
const settingsResponsiveSrc = readProjectFile('src/components/SettingsView.tsx');
const reportsResponsiveSrc = readProjectFile('src/components/ReportsView.tsx');
for (const [label, source, markers] of [
  ['Inventory', inventoryResponsiveSrc, [
    'className="lg:hidden glass-panel rounded-[26px]',
    'className="lg:hidden glass-panel rounded-2xl',
    'className="hidden lg:flex flex-col lg:flex-row',
    'className="hidden lg:block"',
  ]],
  ['Parties', partiesResponsiveSrc, [
    'className="lg:hidden glass-panel rounded-[26px]',
    'className="hidden lg:flex flex-col sm:flex-row',
    'className="hidden lg:block"',
    'className="hidden lg:inline-flex items-center gap-2',
  ]],
  ['Settings', settingsResponsiveSrc, [
    'className="lg:hidden glass-panel rounded-[24px]',
    '<div className="hidden lg:block">',
  ]],
  ['Reports', reportsResponsiveSrc, [
    'className="lg:hidden glass-panel rounded-[24px]',
    '<div className="lg:hidden flex flex-col gap-2 no-print">',
    '<div className="hidden lg:block">',
  ]],
] as const) {
  for (const marker of markers) {
    assert.ok(source.includes(marker), `${label} mobile/tablet layout must retain ${marker}`);
  }
}
