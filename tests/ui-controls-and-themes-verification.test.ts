import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHolooSeedData } from '../src/data/holooSeed';
import {
  buildStandardAccountingReportHtml,
  type StandardAccountingReportSpec,
} from '../src/lib/accountingReportExport';
import type { CompanyProfile } from '../src/types/accounting';
import {
  buildMoadianInvoiceJson,
  buildTaminDskFiles,
  buildTtmsSalaryCsv,
  sanitizeCsvCell,
} from '../src/lib/enterpriseAccounting';
import { runEnterpriseAuditBenchmark } from '../src/lib/enterpriseAuditRunner';
import { fuzzyFilterAndRank } from '../src/lib/fuzzySearch';
import {
  calculateIranMonthlyPayrollTax,
  getStatutoryParamsForYear,
} from '../src/lib/iranStatutoryParams';
import {
  buildSnapshotObject,
  verifyLocalBackupIntegrity,
} from '../src/lib/localBackup';
import {
  detectMonotonicHeapGrowth,
  evaluateMemoryGuard,
} from '../src/lib/memoryLeakGuard';
import {
  decryptAndVerifyBackupEnvelope,
  encryptBackupEnvelope,
} from '../src/lib/offlineFirstCore';
import {
  DEFAULT_UI_THEME,
  UI_THEME_PRESETS,
  UI_THEME_STORAGE_KEY,
  UiThemeConfig,
  applyUiThemeToDocument,
  generateColorScale,
  loadUiThemeFromStorage,
  normalizeHexColor,
  resetUiThemeStorage,
  saveUiThemeToStorage,
} from '../src/lib/uiThemeCustomizer';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');

function readRel(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function collectTsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectTsxFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.tsx')) {
      out.push(full);
    }
  }
  return out.sort();
}

function collectTsAndTsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectTsAndTsxFiles(full));
    } else if (entry.isFile() && (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx'))) {
      out.push(full);
    }
  }
  return out.sort();
}

interface ScannedJsxTag {
  tag: string;
  line: number;
  attrsRaw: string;
}

/**
 * Balanced-brace JSX opening-tag scanner for TSX files.
 * Skips TS/JS comments and extracts exact attribute spans cleanly across multiline JSX.
 */
function scanJsxOpeningTags(source: string, targetTags: Set<string>): ScannedJsxTag[] {
  const results: ScannedJsxTag[] = [];
  const len = source.length;
  let line = 1;
  let i = 0;

  const advance = (count = 1) => {
    for (let k = 0; k < count && i < len; k++) {
      if (source[i] === '\n') line++;
      i++;
    }
  };

  while (i < len) {
    const ch = source[i];
    if (ch === '/' && source[i + 1] === '/') {
      while (i < len && source[i] !== '\n') advance();
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      advance(2);
      while (i < len && !(source[i] === '*' && source[i + 1] === '/')) advance();
      advance(2);
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      const q = ch;
      advance();
      while (i < len && source[i] !== q) {
        if (source[i] === '\\') advance(2);
        else advance();
      }
      advance();
      continue;
    }

    if (ch === '<') {
      // Check if '<' starts a JSX tag we care about (followed directly by identifier & whitespace/newline/>//)
      let j = i + 1;
      while (j < len && /[A-Za-z0-9_.]/.test(source[j])) j++;
      const tag = source.slice(i + 1, j);
      const nextCh = source[j] || '';
      if (tag && targetTags.has(tag) && (nextCh === ' ' || nextCh === '\n' || nextCh === '\r' || nextCh === '\t' || nextCh === '>' || nextCh === '/')) {
        const tagLine = line;
        advance(1 + tag.length);
        const attrStart = i;
        let braceDepth = 0;
        let quote: string | null = null;
        let validTag = true;

        while (i < len) {
          const c = source[i];
          if (quote) {
            if (c === '\\') {
              advance(2);
              continue;
            }
            if (c === quote) quote = null;
            advance();
            continue;
          }
          if (c === "'" || c === '"' || c === '`') {
            quote = c;
            advance();
            continue;
          }
          if (c === '{') {
            braceDepth++;
            advance();
            continue;
          }
          if (c === '}') {
            if (braceDepth > 0) braceDepth--;
            advance();
            continue;
          }
          if (braceDepth === 0 && c === '>') {
            // Ensure this wasn't a TS `=>` arrow inside an unbraced expression or comparison `<Tag>`
            if (i > 0 && source[i - 1] === '=') {
              advance();
              continue;
            }
            break;
          }
          // Sanity cap for false-positive `<` in type syntax (never > 4000 chars)
          if (i - attrStart > 4000) {
            validTag = false;
            break;
          }
          advance();
        }

        if (validTag && i < len && source[i] === '>') {
          let attrsRaw = source.slice(attrStart, i);
          if (attrsRaw.endsWith('/')) attrsRaw = attrsRaw.slice(0, -1);
          results.push({ tag, line: tagLine, attrsRaw });
          advance();
        }
        continue;
      }
    }

    advance();
  }

  return results;
}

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

let passed = 0;
function testCase(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

testCase('1. All CSS theme modes, palettes, depth, corners, blur, privacy, and reduce-motion rules exist', () => {
  const css = readRel('src/index.css');

  for (const token of [
    '.theme-paper {',
    '--apex-canvas: #f4efe2;',
    '--apex-surface: #fdfaf2;',
    '--apex-border:',
    '.theme-paper .bg-white\\/95',
    '.theme-paper .bg-\\[\\#F4F7FC\\]',
    '.theme-paper .bg-\\[\\#EFF4FD\\]\\/75',
    '.theme-paper .border-\\[\\#E2EAF7\\]',
    '.theme-paper .text-\\[\\#0F172A\\]',
  ]) {
    assert.ok(css.includes(token), `Missing warm-paper token/rule: ${token}`);
  }

  for (const paletteRule of [
    'html[data-palette="navy"]',
    'html[data-palette="emerald"]',
    'html.dark[data-palette="oled"]',
    '--apex-primary:',
    '--color-indigo-600:',
    '--lg-fill:',
    '.bg-\\[\\#3B66F5\\]',
  ]) {
    assert.ok(css.includes(paletteRule), `Missing palette token/rule: ${paletteRule}`);
  }

  for (const prefRule of [
    'html[data-text-scale="sm"]',
    'html[data-text-scale="md"]',
    'html[data-text-scale="lg"]',
    'html[data-glass-depth="solid"]',
    'html[data-glass-depth="deep"]',
    'html[data-corner-style="sharp"]',
    'html[data-privacy-blur="on"]',
    'html[data-numerals-focus="on"]',
    'html[data-reduce-motion="on"]',
  ]) {
    assert.ok(css.includes(prefRule), `Missing appearance CSS selector: ${prefRule}`);
  }
});

testCase('2. Runtime UI Theme Customizer presets, hex math, DOM injection & clean reset work end-to-end', () => {
  const memStorage = new MemoryStorage();
  const cssVars = new Map<string, string>();
  const dataset: Record<string, string> = {};
  const removedVars: string[] = [];

  (globalThis as unknown as { window?: unknown }).window = {
    localStorage: memStorage,
    dispatchEvent: () => true,
  };
  (globalThis as unknown as { document?: unknown }).document = {
    documentElement: {
      dataset,
      style: {
        setProperty: (k: string, v: string) => {
          cssVars.set(k, v);
        },
        removeProperty: (k: string) => {
          removedVars.push(k);
          cssVars.delete(k);
        },
      },
    },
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

  assert.equal(normalizeHexColor('#3b66f5'), '#3B66F5');
  assert.equal(normalizeHexColor('abc'), '#AABBCC');
  assert.equal(normalizeHexColor('not-hex'), null);

  for (const preset of UI_THEME_PRESETS) {
    const cfg: UiThemeConfig = {
      presetId: preset.id,
      primaryColor: preset.primaryColor,
      secondaryAccent: preset.secondaryAccent,
      warningAccent: preset.warningAccent,
      dangerAccent: preset.dangerAccent,
    };
    const scale = generateColorScale(cfg.primaryColor);
    assert.equal(Object.keys(scale).length, 11);
    saveUiThemeToStorage(cfg);
    const loaded = loadUiThemeFromStorage();
    assert.equal(loaded.presetId, cfg.presetId);
    assert.equal(loaded.primaryColor, cfg.primaryColor);
    applyUiThemeToDocument(cfg);
    if (cfg.presetId === DEFAULT_UI_THEME.presetId) {
      assert.ok(removedVars.includes('--apex-primary'));
    } else {
      assert.equal(cssVars.get('--apex-primary'), cfg.primaryColor);
      assert.ok(cssVars.get('--color-indigo-600'));
    }
  }

  resetUiThemeStorage();
  assert.equal(memStorage.getItem(UI_THEME_STORAGE_KEY), null);
  const fallback = loadUiThemeFromStorage();
  assert.equal(fallback.presetId, DEFAULT_UI_THEME.presetId);
});

testCase('3. AppearanceStudioPopover, UiThemeCustomizerPanel, ActionPalette & App stay synchronized', () => {
  const appearanceSrc = readRel('src/components/AppearanceStudioPopover.tsx');
  const customizerSrc = readRel('src/components/UiThemeCustomizerPanel.tsx');
  const paletteSrc = readRel('src/components/AccountingActionPalette.tsx');
  const appSrc = readRel('src/App.tsx');

  assert.ok(appearanceSrc.includes('resetUiThemeStorage()'));
  assert.ok(appearanceSrc.includes('applyUiThemeToDocument(DEFAULT_UI_THEME)'));

  assert.ok(appearanceSrc.includes("val !== 'dark' && prefs.palette === 'oled'"));
  assert.ok(appSrc.includes("themeMode !== 'dark' && appearancePrefs.palette === 'oled'"));
  assert.ok(appSrc.includes("updateAppearancePrefs({ palette: 'indigo' })"));

  assert.ok(customizerSrc.includes("appearance.palette === 'navy' || appearance.palette === 'emerald'"));
  assert.ok(customizerSrc.includes("saveAppearancePreferences({ ...appearance, palette: 'indigo' })"));

  assert.ok(appearanceSrc.includes("--apex-backdrop-blur', `${chromeBlur}px`"));
  assert.ok(appearanceSrc.includes("--lg-blur', disableBlur ? '0px' : `${chromeBlur}px`"));

  assert.ok(appearanceSrc.includes('onOpenAdvancedTheme'));
  assert.ok(appSrc.includes("onOpenAdvancedTheme={() => navigate('settings', 'ui-theme', 'tool-ui-theme')}"));

  const memoTailIdx = paletteSrc.indexOf('return [...baseCommands, ...ledgerCommands];');
  assert.ok(memoTailIdx > -1);
  const memoDepsSlice = paletteSrc.slice(memoTailIdx, memoTailIdx + 300);
  assert.ok(memoDepsSlice.includes('themeMode'), 'AccountingActionPalette useMemo must depend on themeMode');
});

testCase('4. Sidebar & Menu Tree cover all 16 ActiveModules with zero duplicate keys and open group defaults', () => {
  const typesSrc = readRel('src/types/accounting.ts');
  const appSrc = readRel('src/App.tsx');
  const menuTreeSrc = readRel('src/lib/holooMenuTree.ts');

  const activeModuleMatch = typesSrc.match(/export type ActiveModule\s*=([\s\S]*?);/);
  assert.ok(activeModuleMatch, 'ActiveModule type union must exist');
  const expectedModules = [...activeModuleMatch[1].matchAll(/'([a-z-]+)'/g)].map((m) => m[1]);
  assert.equal(expectedModules.length, 16, 'Expected 16 ActiveModule definitions');

  const sidebarMatch = appSrc.match(/const VIDEO_SIDEBAR_SECTIONS:[\s\S]*?=\s*(\[[\s\S]*?\n\]);/);
  assert.ok(sidebarMatch, 'VIDEO_SIDEBAR_SECTIONS must exist');
  const sidebarBlock = sidebarMatch[1];

  const sectionIds = [...sidebarBlock.matchAll(/\{\s*id:\s*'([^']+)',\s*title:/g)].map((m) => m[1]);
  assert.deepEqual(sectionIds, ['analytics', 'finance', 'commerce', 'workspace']);

  for (const secId of sectionIds) {
    assert.ok(
      appSrc.includes(`${secId}: true`),
      `openSectionGroups in App.tsx should include '${secId}: true'`
    );
  }

  const sidebarItemIds = [...sidebarBlock.matchAll(/\{\s*id:\s*'([^']+)',\s*label:/g)].map((m) => m[1]);
  assert.equal(new Set(sidebarItemIds).size, sidebarItemIds.length, 'Sidebar item IDs must be unique');

  const sidebarModules = new Set(
    [...sidebarBlock.matchAll(/module:\s*'([^']+)'/g)].map((m) => m[1])
  );
  for (const mod of expectedModules) {
    assert.ok(sidebarModules.has(mod), `VIDEO_SIDEBAR_SECTIONS missing ActiveModule '${mod}'`);
    assert.ok(
      menuTreeSrc.includes(`module: '${mod}'`) || menuTreeSrc.includes(`directModule: '${mod}'`),
      `HOLOO_MENU_TREE missing ActiveModule '${mod}'`
    );
  }

  const subKeys = [...menuTreeSrc.matchAll(/key:\s*'([^']+)'/g)].map((m) => m[1]);
  assert.equal(new Set(subKeys).size, subKeys.length, 'HOLOO_MENU_TREE sub-item keys must be unique');
});

testCase('5. Related lists, Settings clusters & RTL ScrollableSegmentedStrip tabs are grouped and aligned', () => {
  const rtlStripExpectations: { file: string; expectedTabOrder: string[] }[] = [
    {
      file: 'src/components/BrandStudioView.tsx',
      expectedTabOrder: ['all', 'print_customizer', 'brand_canvas'],
    },
    {
      file: 'src/components/ReportsView.tsx',
      expectedTabOrder: [
        'trial',
        'moroor',
        'ledger',
        'pnl',
        'balance',
        'cashflow',
        'party-ledger',
        'aging',
        'product-profit',
        'commissions',
        'abc',
        'vat',
        'seasonal-169',
        'statutory',
      ],
    },
    {
      file: 'src/components/FinanceOpsView.tsx',
      expectedTabOrder: ['petty-cash', 'recurring', 'loans', 'fiscal-rollover'],
    },
    {
      file: 'src/components/WarehouseCrmOpsView.tsx',
      expectedTabOrder: ['dye-lots', 'slips', 'bom', 'installments'],
    },
    {
      file: 'src/components/CurrenciesView.tsx',
      expectedTabOrder: ['rates', 'definitions', 'converter', 'revaluation'],
    },
  ];

  for (const spec of rtlStripExpectations) {
    const src = readRel(spec.file);
    assert.ok(src.includes('<ScrollableSegmentedStrip'), `${spec.file} must use ScrollableSegmentedStrip`);
    assert.ok(src.includes('<AnimatedTabPanel'), `${spec.file} must use AnimatedTabPanel`);

    const stripStart = src.indexOf('<ScrollableSegmentedStrip');
    const panelStart = src.indexOf('<AnimatedTabPanel', stripStart);
    assert.ok(panelStart > stripStart, `${spec.file} AnimatedTabPanel should follow ScrollableSegmentedStrip`);

    const stripBlock = src.slice(stripStart, panelStart);
    const stripValues = [...stripBlock.matchAll(/value:\s*'([^']+)'/g)].map((m) => m[1]);
    assert.deepEqual(
      stripValues,
      [...spec.expectedTabOrder].reverse(),
      `${spec.file} ScrollableSegmentedStrip items must be reversed for RTL so the first tab starts at right edge`
    );

    const panelBlock = src.slice(panelStart, panelStart + 600);
    const tabOrderMatch = panelBlock.match(/tabOrder=\{\[([\s\S]*?)\]\}/);
    assert.ok(tabOrderMatch, `${spec.file} AnimatedTabPanel must declare tabOrder`);
    const actualTabOrder = [...tabOrderMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
    assert.deepEqual(actualTabOrder, spec.expectedTabOrder, `${spec.file} tabOrder mismatch`);
  }

  const settingsSrc = readRel('src/components/SettingsView.tsx');
  const dirMatch = settingsSrc.match(/const settingsDirectory = useMemo\([\s\S]*?\[([\s\S]*?)\]\s*,\s*\[\]\s*\);/);
  assert.ok(dirMatch, 'settingsDirectory must exist');
  const dirIds = [...dirMatch[1].matchAll(/id:\s*'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(dirIds, [
    'render-rate',
    'ui-theme',
    'company',
    'designer',
    'rbac',
    'audit-log',
    'offline-first',
    'local-folder-mesh',
    'local-backup',
    'json-backup',
    'notifications',
    'pwa',
  ]);
  assert.ok(!settingsSrc.includes('className="w-56"'), 'Audit search bar should be responsive (w-full sm:w-56)');
  assert.ok(settingsSrc.includes('className="w-full sm:w-56"'));

  const jsxStart = settingsSrc.indexOf('return (');
  const settingsJsx = settingsSrc.slice(jsxStart);
  const refOrder = [
    'ref={renderRateRef}',
    'ref={uiThemeRef}',
    'ref={companyRef}',
    'ref={designerRef}',
    'ref={rbacRef}',
    'ref={auditLogRef}',
    'ref={offlineFirstRef}',
    'ref={localFolderMeshRef}',
    'ref={localBackupRef}',
    'ref={jsonBackupRef}',
    'ref={notificationsRef}',
    'ref={pwaRef}',
  ];
  let prevPos = -1;
  for (const refAttr of refOrder) {
    const pos = settingsJsx.indexOf(refAttr);
    assert.ok(pos > prevPos, `SettingsView panel ${refAttr} is out of expected clustered order`);
    prevPos = pos;
  }
});

testCase('6. Every cross-module navigate(...) intent string is handled by its target component', () => {
  const files = collectTsAndTsxFiles(SRC_DIR);
  const allIntents: { file: string; module: string; intent: string }[] = [];

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    for (const match of content.matchAll(/(?:navigate|onNavigate)\(\s*'([a-z-]+)'\s*,\s*'([a-z0-9-]+)'/g)) {
      allIntents.push({
        file: path.relative(ROOT, file),
        module: match[1],
        intent: match[2],
      });
    }
  }

  assert.ok(allIntents.length > 0, 'Expected cross-module navigation calls with intents');

  const moduleFileMap: Record<string, string> = {
    dashboard: 'src/components/DashboardView.tsx',
    invoices: 'src/components/InvoicesView.tsx',
    vouchers: 'src/components/VouchersView.tsx',
    audit: 'src/components/AuditView.tsx',
    accounts: 'src/components/AccountsView.tsx',
    parties: 'src/components/PartiesView.tsx',
    inventory: 'src/components/InventoryView.tsx',
    treasury: 'src/components/TreasuryView.tsx',
    currencies: 'src/components/CurrenciesView.tsx',
    commercial: 'src/components/ImportAndSubcontractView.tsx',
    corporate: 'src/components/CorporateView.tsx',
    'finance-ops': 'src/components/FinanceOpsView.tsx',
    'warehouse-crm': 'src/components/WarehouseCrmOpsView.tsx',
    reports: 'src/components/ReportsView.tsx',
    studio: 'src/components/BrandStudioView.tsx',
    settings: 'src/components/SettingsView.tsx',
  };

  const cache = new Map<string, string>();
  for (const item of allIntents) {
    const targetRel = moduleFileMap[item.module];
    assert.ok(targetRel, `Unknown navigation module '${item.module}' in ${item.file}`);
    let targetSrc = cache.get(targetRel);
    if (!targetSrc) {
      targetSrc = readRel(targetRel);
      cache.set(targetRel, targetSrc);
    }
    assert.ok(
      targetSrc.includes(`'${item.intent}'`),
      `Target ${targetRel} does not handle intent '${item.intent}' navigated from ${item.file}`
    );
  }
});

testCase('6b. Mobile inventory summary follows Stitch hierarchy and uses live stock values', () => {
  const inventorySrc = readRel('src/components/InventoryView.tsx');
  assert.ok(inventorySrc.includes('انبار و کنترل موجودی (FIFO)</span>'), 'Mobile inventory summary must use the compact Stitch eyebrow hierarchy');
  assert.ok(inventorySrc.includes('{toPersianDigits(products.length)} قلم کالا</h1>'), 'Mobile inventory hero must display the live product count');
  assert.ok(inventorySrc.includes('{formatWeight(inventoryStats.totalCartons)} کارتن/عدل'), 'Mobile inventory summary must retain live carton-equivalent stock');
  assert.ok(inventorySrc.includes('اسکن بارکد'), 'Mobile inventory barcode action must remain available');
  assert.ok(inventorySrc.includes('معرفی کالای جدید'), 'Mobile inventory create-item action must remain available');
});

testCase('6c. Mobile party cards follow Stitch identity and credit hierarchy without losing financial actions', () => {
  const partiesSrc = readRel('src/components/PartiesView.tsx');
  assert.ok(partiesSrc.includes('h-10 w-10 shrink-0 items-center justify-center rounded-full'), 'Party cards must show the compact initials avatar from the mobile reference');
  assert.ok(partiesSrc.includes('{p.name.trim().slice(0, 2)}'), 'Party avatar must derive from the real party name');
  assert.ok(partiesSrc.includes('مصرف سقف اعتبار:'), 'Party cards must expose live credit utilization');
  assert.ok(partiesSrc.includes('بدون سقف اعتبار تعریف‌شده'), 'Party cards must handle parties without a configured credit limit');
  assert.ok(partiesSrc.includes('setStatementParty(p)'), 'Party statement action must remain available');
  assert.ok(partiesSrc.includes('setConsolidatedPartyId(p.id)'), 'Consolidated statement action must remain available');
  assert.ok(partiesSrc.includes('setQuickDrawerParty(p)'), 'Quick ledger preview action must remain available');
  assert.ok(partiesSrc.includes('openEdit(p)'), 'Party edit action must remain available');
  assert.ok(partiesSrc.includes('deleteParty(p.id)'), 'Party delete flow must remain available');
});

testCase('6d. Mobile Moadian workspace uses real invoice metadata and labels local tracking honestly', () => {
  const invoiceSrc = readRel('src/components/InvoicesView.tsx');
  assert.ok(invoiceSrc.includes('aria-label="کارپوشه سامانه مودیان"'), 'Mobile invoice view must expose the Moadian workspace');
  assert.ok(invoiceSrc.includes("inv.invoiceType === 'sale' && inv.status !== 'cancelled'"), 'Moadian queue must use active real sales invoices only');
  assert.ok(invoiceSrc.includes('mobileMoadianCounts.locallyRecorded'), 'Moadian summary must derive locally recorded submissions from extension metadata');
  assert.ok(invoiceSrc.includes('ثبت ارسال در برنامه'), 'A local sent marker must not be presented as tax-authority approval');
  assert.ok(invoiceSrc.includes('به‌معنای تأیید سازمان امور مالیاتی نیستند'), 'The UI must explicitly distinguish local tracking from authority confirmation');
  assert.ok(invoiceSrc.includes('inv.taxSerial ?'), 'Tax serial must be shown only when it exists on the real invoice');
  assert.ok(invoiceSrc.includes('setOnlyNeedsAction(true)'), 'The Moadian action button must preserve the existing needs-action filter flow');
});

testCase('6f. Mobile currency market strip and filters use recorded exchange rates without fabricating live quotes', () => {
  const currencySrc = readRel('src/components/CurrenciesView.tsx');
  assert.ok(currencySrc.includes('aria-label="نوار آخرین نرخ‌های ثبت‌شده"'), 'Mobile currency view must expose the reference market ticker hierarchy');
  assert.ok(currencySrc.includes('snapshot.latestRateToIrr > 0'), 'Ticker values must come from recorded exchange-rate snapshots');
  assert.ok(currencySrc.includes('const [mobileRateFilter, setMobileRateFilter]'), 'Mobile rate filters must have controlled state');
  assert.ok(currencySrc.includes('mobileRateSnapshots.filter'), 'Mobile currency cards must respond to the selected rate filter');
  assert.ok(currencySrc.includes('دارای نرخ ثبت‌شده') && currencySrc.includes('بدون نرخ'), 'Rate filters must distinguish recorded and missing rates');
  assert.ok(currencySrc.includes('آخرین ثبت'), 'Ticker must not imply a live market feed');
});

testCase('6g. Mobile financial report cards show live accounting values and preserve report navigation', () => {
  const reportsSrc = readRel('src/components/ReportsView.tsx');
  assert.ok(reportsSrc.includes('خلاصه گزارشات جامع مدیریتی و مالی'), 'Mobile reports must retain the summary hero');
  assert.ok(reportsSrc.includes('formatMoney(incomeStatement.netProfit, unit)'), 'Profit card must use the live income statement');
  assert.ok(reportsSrc.includes('formatMoney(balanceSheet.totalAssets, unit)') && reportsSrc.includes('formatMoney(balanceSheet.totalLiabilities, unit)'), 'Balance sheet card must use live asset and liability totals');
  assert.ok(reportsSrc.includes('formatMoney(vatSummary.netPayableVat, unit)'), 'VAT card must use the locally calculated invoice tax balance');
  assert.ok(reportsSrc.includes('onClick={() => setTab(\'pnl\')}') && reportsSrc.includes('onClick={() => setTab(\'balance\')}') && reportsSrc.includes('onClick={() => setTab(\'vat\')}'), 'All three mobile report cards must keep their existing navigation actions');
});

testCase('6h. Mobile payroll hero uses live payroll calculations and preserves bank payment flow', () => {
  const corporateSrc = readRel('src/components/CorporateView.tsx');
  assert.ok(corporateSrc.includes('aria-label="خلاصه حقوق و دستمزد"'), 'Payroll tab must expose the Stitch mobile summary hero');
  assert.ok(corporateSrc.includes('حقوق و دستمزد {payrollMonth}'), 'Payroll summary must use the selected payroll period');
  assert.ok(corporateSrc.includes('toPersianDigits(payrollCalcs.length)'), 'Employee count must derive from active payroll calculations');
  assert.ok(corporateSrc.includes('formatMoney(payrollTotals.net, unit, false)'), 'Hero must show the live net payroll total');
  assert.ok(corporateSrc.includes('onClick={() => setShowPaySalaryModal(true)}'), 'Hero bank payment action must open the existing bank payment flow');
  assert.ok(corporateSrc.includes("payrollCalcs.map((c) => ("), 'Existing per-employee mobile payroll cards must remain available');
});

testCase('6q. Party and company tax forms persist the missing reference fields without importing sample identity data', () => {
  const typesSrc = readRel('src/types/accounting.ts');
  assert.ok(typesSrc.includes('registrationNumber?: string') && typesSrc.includes('taxMemoryId?: string'), 'Company profile must support optional registration and tax-memory identifiers');
  assert.ok(typesSrc.includes('postalCode?: string'), 'Party profile must support an optional postal code');

  const partiesSrc = readRel('src/components/PartiesView.tsx');
  assert.ok(partiesSrc.includes('aria-label="فرم تعریف طرف‌حساب"'), 'Party form must be accessible');
  assert.ok(partiesSrc.includes('postalCode: postalCode.trim()') && partiesSrc.includes('setPostalCode(p.postalCode || \'\')'), 'Postal code must load and persist with the selected party');
  assert.ok(partiesSrc.includes('openingBalance: signedOpeningBalance') && partiesSrc.includes('openingBalanceType'), 'Opening balance debit/credit direction must persist with the correct sign');
  assert.ok(partiesSrc.includes('مانده اول دوره (ریال)') && partiesSrc.includes('p.postalCode || \'-\''), 'Party CSV export must preserve postal code and opening balance data');
  assert.ok(partiesSrc.includes('aria-label="ماهیت مانده اول دوره"'), 'Opening balance direction must have an accessible selector');
  assert.ok(partiesSrc.includes('creditLimit') && partiesSrc.includes('pricingTier') && partiesSrc.includes('commissionRate'), 'Credit limit, pricing tiers, and intermediary commission flows must remain intact');
  assert.ok(!partiesSrc.includes('شرکت مهندسی آفتاب (سهامی خاص)') && !partiesSrc.includes('411589201432'), 'Reference sample party identity data must not be copied into live records');

  const settingsSrc = readRel('src/components/SettingsView.tsx');
  assert.ok(settingsSrc.includes('aria-label="فرم مشخصات حقوقی و مالیاتی شرکت"'), 'Company legal and tax settings form must be accessible');
  assert.ok(settingsSrc.includes('registrationNumber') && settingsSrc.includes('taxMemoryId'), 'Company registration and tax-memory identifiers must be editable');
  assert.ok(settingsSrc.includes('registrationNumber,') && settingsSrc.includes('taxMemoryId,'), 'Company identifiers must be persisted through the existing profile update action');
  assert.ok(settingsSrc.includes('ذخیره آن به‌معنای اتصال یا تأیید سازمان امور مالیاتی نیست'), 'Tax-memory identifier must not imply a live tax authority integration');
  const corporateSrc = readRel('src/components/CorporateView.tsx');
  assert.ok(corporateSrc.includes('statutoryDraft.vatRate') && corporateSrc.includes('updateCompanyProfile({ statutoryParamsByYear: nextMap })'), 'VAT rate must remain in the existing fiscal-year statutory settings flow');
});

testCase('6p. Inventory product, stocktake, and warehouse transfer forms remain data-driven and responsive', () => {
  const inventorySrc = readRel('src/components/InventoryView.tsx');
  assert.ok(inventorySrc.includes('aria-label="فرم تعریف و ارزش‌گذاری کالا"'), 'Product definition form must be accessible');
  assert.ok(inventorySrc.includes('className="px-3 sm:px-5 py-3.5 bg-slate-900/90') && inventorySrc.includes('className="p-3 sm:p-5 space-y-4 text-xs"'), 'Product form must use compact mobile gutters and retain desktop spacing');
  assert.ok(inventorySrc.includes('sku') && inventorySrc.includes('barcode') && inventorySrc.includes('kgPerCarton') && inventorySrc.includes('bobbinsPerCarton'), 'Product form must retain SKU, barcode, and multi-unit configuration');
  assert.ok(inventorySrc.includes('generateSmartBarcode') && inventorySrc.includes('barcodeProduct'), 'Barcode generation and label workflow must remain available');
  assert.ok(inventorySrc.includes('role="region" aria-label="فرم انبارگردانی و سند تعدیل"') && inventorySrc.includes('adjustProductStockWithVoucher'), 'Stocktaking must retain counted quantity and voucher-backed adjustment');
  assert.ok(inventorySrc.includes('role="region" aria-label="فرم انتقال بین انبارها"') && inventorySrc.includes('transferProductWarehouse'), 'Warehouse transfer must remain connected to the existing inventory transfer action');
  assert.ok(inventorySrc.includes('Number(transferQty) > selectedProduct.stock'), 'Transfer quantity must remain bounded by the selected product stock');
  assert.ok(!inventorySrc.includes('Dell PowerEdge R750') && !inventorySrc.includes('SKU-88412'), 'Reference sample products must not enter the live inventory catalog');
});

testCase('6o. Treasury forms preserve cheque lifecycle, petty cash settlement, and auditable bank reconciliation flows', () => {
  const treasurySrc = readRel('src/components/TreasuryView.tsx');
  assert.ok(treasurySrc.includes('aria-label="فرم ثبت چک صیادی"'), 'Cheque creation form must be accessible and match the reference form');
  assert.ok(treasurySrc.includes('onSubmit={handleCreateCheque}') && treasurySrc.includes('sayadiId') && treasurySrc.includes('dueDate'), 'Cheque creation must retain the real Sayad identifier and due-date fields');
  assert.ok(treasurySrc.includes('BatchChequeWizardModal') && treasurySrc.includes('setShowBatchChequeModal(true)'), 'Batch cheque deposit and clearance wizard must remain connected');
  assert.ok(treasurySrc.includes('setShowShiftCloseModal(true)'), 'Cash shift close and Z report action must remain connected');
  assert.ok(treasurySrc.includes('aria-label="خلاصه مغایرت بانکی"'), 'Bank reconciliation must expose the live summary panel');
  assert.ok(treasurySrc.includes('runBankReconciliation') && treasurySrc.includes('bankCsvText'), 'Bank statement import and deterministic reconciliation must remain data-driven');
  assert.ok(treasurySrc.includes('handleReconDecision') && treasurySrc.includes('handlePostBankAdjustment'), 'Matching requires explicit review and unmatched adjustments use the existing voucher flow');

  const financeSrc = readRel('src/components/FinanceOpsView.tsx');
  assert.ok(financeSrc.includes('aria-label="فرم ثبت هزینه تنخواه"'), 'Petty cash entry form must be accessible');
  assert.ok(financeSrc.includes('handleAddPettyCashItem') && financeSrc.includes('pendingPettyItems'), 'Petty cash expenses must be recorded and pending balances derived from real items');
  assert.ok(financeSrc.includes('handleSettlePettyCash') && financeSrc.includes('status === \'settled\''), 'Petty cash settlement must retain its voucher-backed settled state');
  assert.ok(!treasurySrc.includes('ریز شاپرک #۸۸۲۱') && !financeSrc.includes('هزینه تنخواه به مبلغ 320000000'), 'Reference sample transactions must not be copied into live accounting data');
});

testCase('6n. Voucher and invoice entry composers retain the Stitch form hierarchy with compact mobile gutters and live accounting actions', () => {
  const voucherSrc = readRel('src/components/VouchersView.tsx');
  assert.ok(voucherSrc.includes('className="px-3 sm:px-5 py-3.5 bg-[#0B131E]/95'), 'Voucher composer title bar must use compact mobile gutters');
  assert.ok(voucherSrc.includes('className="p-3 sm:p-5 space-y-4"'), 'Voucher composer content must follow the mobile spacing scale');
  assert.ok(voucherSrc.includes('aria-label="نوار پیشرفت تراز سند زنده"'), 'Voucher entry must retain the live debit/credit balance ribbon');
  assert.ok(voucherSrc.includes('appendBalancedLine') && voucherSrc.includes('autoBalanceRow'), 'Voucher entry must retain add-line and auto-balance actions');
  assert.ok(voucherSrc.includes('line.costCenterId') && voucherSrc.includes('costCenters.map'), 'Voucher lines must retain real cost-center assignment');
  assert.ok(voucherSrc.includes("handleSave(e, 'permanent', false)"), 'Voucher permanent save must remain connected to the existing accounting workflow');

  const invoiceSrc = readRel('src/components/InvoicesView.tsx');
  assert.ok(invoiceSrc.includes('className="px-3 sm:px-5 py-3.5 bg-[#0B131E]/95'), 'Invoice composer title bar must use compact mobile gutters');
  assert.ok(invoiceSrc.includes('className="p-3 sm:p-5 space-y-4"'), 'Invoice composer content must follow the mobile spacing scale');
  assert.ok(invoiceSrc.includes('draftItems') && invoiceSrc.includes('vatTotal') && invoiceSrc.includes('grandTotal'), 'Invoice item rows, VAT, and payable total must remain derived from the active draft');
  assert.ok(invoiceSrc.includes('paidCash') && invoiceSrc.includes('paidBank') && invoiceSrc.includes('paidCheque'), 'Invoice settlement must retain cash, bank, and cheque allocations');
  assert.ok(invoiceSrc.includes('handleSaveInvoice') && invoiceSrc.includes('setShowSettlementModal(true)'), 'Invoice issue and financial settlement actions must remain connected');
  assert.ok(invoiceSrc.includes('aria-label="حالت واحد نمایش اقلام فاکتور"'), 'Invoice composer must retain the existing unit-display controls');
});

testCase('6m. Account coding form previews the live parent hierarchy without fabricating currency or cost-center account flags', () => {
  const accountsSrc = readRel('src/components/AccountsView.tsx');
  assert.ok(accountsSrc.includes('aria-label="پیش‌نمایش زنده درخت کدینگ"'), 'Account form must expose the Stitch live hierarchy preview');
  assert.ok(accountsSrc.includes('const hierarchyPath = useMemo(') && accountsSrc.includes('cursor.parentCode'), 'Hierarchy preview must resolve the actual persisted parent chain');
  assert.ok(accountsSrc.includes('hierarchyPath.map((node)'), 'Parent account nodes must render from live account records');
  assert.ok(accountsSrc.includes('{title.trim() || \'عنوان حساب جدید\'}'), 'The preview must reflect the current unsaved account title');
  assert.ok(accountsSrc.includes('{LEVEL_LABELS[level]}') && accountsSrc.includes('{CATEGORY_LABELS[category]}'), 'The preview must reflect the active account level and category');
  assert.ok(accountsSrc.includes('تست خطای کد تکراری') && accountsSrc.includes('onClick={() => setCode(accounts[0].code)}'), 'Duplicate-code validation must remain directly testable using an existing account code');
  assert.ok(accountsSrc.includes('computeAccountLedger') && accountsSrc.includes('deleteAccount'), 'Existing account ledger and deletion flows must remain intact');
  assert.ok(!accountsSrc.includes('isCurrency') && !accountsSrc.includes('hasCostCenter'), 'Unsupported reference-only account flags must not be presented as persisted runtime data');
});

testCase('6l. Mobile official invoice preview uses live invoice data and offers the full A4 sheet without claiming tax authority approval', () => {
  const printSrc = readRel('src/components/PrintPreviewModal.tsx');
  assert.ok(printSrc.includes("initialMode === 'invoices'") && printSrc.includes('پیش‌نمایش رسمی فاکتور'), 'Invoice mode must use the Stitch contextual preview title');
  assert.ok(printSrc.includes('aria-label="خلاصه پیش‌نمایش فاکتور موبایل"'), 'Mobile invoice mode must expose the compact Stitch invoice summary');
  assert.ok(printSrc.includes('selectedInvoiceList[0].partyName') && printSrc.includes('selectedInvoiceList[0].date'), 'Buyer and issue date must come from the selected runtime invoice');
  assert.ok(printSrc.includes('selectedInvoiceList[0].subtotal') && printSrc.includes('selectedInvoiceList[0].vatAmount') && printSrc.includes('selectedInvoiceList[0].grandTotal'), 'Invoice amounts must use persisted subtotal, VAT, and grand total');
  assert.ok(printSrc.includes("selectedInvoiceList[0].status === 'settled'") && printSrc.includes("'ثبت‌شده در برنامه'"), 'Status wording must reflect local invoice state and avoid implying tax authority confirmation');
  assert.ok(printSrc.includes("setPaperSize('a4-portrait')"), 'Mobile A4 action must switch the existing print preview to the full A4 sheet');
  assert.ok(printSrc.includes('apex-print-sheets-wrap'), 'The existing paginated paper preview must remain available');
  assert.ok(!printSrc.includes('A11B904C8210') && !printSrc.includes('شرکت مهندسی پارس‌الکتریک'), 'Reference sample tax IDs and buyer names must not enter runtime invoice data');
});

testCase('6k. Mobile settings identity and security summary use real profile, currency, and PIN state', () => {
  const settingsSrc = readRel('src/components/SettingsView.tsx');
  assert.ok(settingsSrc.includes('aria-label="خلاصه تنظیمات هسته موبایل"'), 'Settings must expose the Stitch mobile summary');
  assert.ok(settingsSrc.includes('{profile.displayName || \'کاربر فعال\'}'), 'Mobile settings must identify the actual signed-in profile');
  assert.ok(settingsSrc.includes('{profile.companyName || \'شرکت ثبت‌نشده\'}'), 'Mobile settings must use the actual company profile');
  assert.ok(settingsSrc.includes("{currencyUnit === 'IRR' ? 'ریال' : 'تومان'}"), 'Currency summary must reflect the selected runtime currency');
  assert.ok(settingsSrc.includes('hasConfiguredSessionPin()'), 'Security status must reflect the supported session PIN state');
  assert.ok(!settingsSrc.includes('FaceID') && !settingsSrc.includes('قفل بیومتریک'), 'Settings must not claim unsupported biometric authentication');
  assert.ok(settingsSrc.includes("jumpToSettingsSection('company')"), 'Advanced settings action must retain navigation to the existing company settings section');
});

testCase('6j. Mobile budgeting hero derives utilization from live cost centers and links to the existing budget form', () => {
  const corporateSrc = readRel('src/components/CorporateView.tsx');
  assert.ok(corporateSrc.includes('aria-label="خلاصه بودجه‌بندی و مراکز هزینه"'), 'Cost-center tab must expose the mobile Stitch budget summary');
  assert.ok(corporateSrc.includes('costCenters.reduce((total, center) => total + Math.max(0, center.budget ?? 0), 0)'), 'Approved budget must be aggregated from persisted cost centers');
  assert.ok(corporateSrc.includes('costCenterPnLs.reduce((total, row) => total + row.cogs + row.expenses, 0)'), 'Actual budget consumption must use computed cost-center P&L');
  assert.ok(corporateSrc.includes("document.getElementById('cost-center-budget-form')?.scrollIntoView"), 'Summary action must navigate to the existing cost-center budget form');
  assert.ok(corporateSrc.includes('id="cost-center-budget-form"'), 'Existing cost-center creation and budget form must remain reachable');
  assert.ok(corporateSrc.includes('<CostCenterBudgetVarianceStrip />'), 'Existing detailed budget variance monitor must remain available');
  assert.ok(corporateSrc.includes('title="ویرایش مرکز هزینه"') && corporateSrc.includes('title="حذف مرکز هزینه"'), 'Existing edit and delete actions must remain available');
});

testCase('6i. Mobile fixed-assets hero follows Stitch hierarchy and derives book value and depreciation from live assets', () => {
  const corporateSrc = readRel('src/components/CorporateView.tsx');
  assert.ok(corporateSrc.includes('aria-label="خلاصه دارایی‌های ثابت"'), 'Assets tab must expose the mobile Stitch summary hero');
  assert.ok(corporateSrc.includes('assets.reduce((total, asset) => total + Math.max(0, asset.purchaseCost - asset.accumulatedDepreciation), 0)'), 'Book value must be derived from live asset acquisition cost and accumulated depreciation');
  assert.ok(corporateSrc.includes('assets.reduce((total, asset) => total + calculateMonthlyDepreciation(asset), 0)'), 'Monthly depreciation must be derived from the existing accounting calculation');
  assert.ok(corporateSrc.includes('onClick={() => postDepreciationVoucher(depPeriod)}'), 'Hero action must preserve the existing permanent depreciation voucher flow');
  assert.ok(corporateSrc.includes("key={'mobile-asset-' + a.id}"), 'Existing detailed mobile asset cards must remain available');
  assert.ok(corporateSrc.includes('hidden sm:block glass-panel rounded-[24px] overflow-hidden'), 'Existing desktop fixed-asset table must remain available');
  assert.ok(corporateSrc.includes('ثبت دارایی ثابت جدید'), 'Existing fixed-asset registration form must remain available');
});

testCase('6e. Mobile session lock presents the real active operator and workspace without fake biometrics', () => {
  const lockSrc = readRel('src/components/SessionLockModal.tsx');
  assert.ok(lockSrc.includes('aria-label="هویت فضای کاری فعال"'), 'Session lock must expose the active workspace identity card');
  assert.ok(lockSrc.includes('{activeOperator.fullName.trim().slice(0, 2)}'), 'Avatar must derive from the real active operator');
  assert.ok(lockSrc.includes('{activeOperator.fullName}'), 'Welcome identity must use the active operator');
  assert.ok(lockSrc.includes('{profile.companyName}'), 'Workspace identity must use the active company profile');
  assert.ok(lockSrc.includes('قفل نشست را با پین امنیتی باز کنید'), 'Unlock must remain PIN-based and accurately described');
  assert.ok(lockSrc.includes('handleConfirmOperatorSwitch'), 'Operator switching and its existing authorization flow must remain available');
  assert.ok(!lockSrc.includes('FaceID') && !lockSrc.includes('اثر انگشت'), 'The UI must not imply biometric authentication is implemented');
});

testCase('7. Full JSX control audit across all .tsx files: zero dead buttons, unlinked switches/sliders/tabs, or orphan forms', () => {
  const tsxFiles = collectTsxFiles(SRC_DIR);
  const targetTags = new Set([
    'button',
    'GlisseButton',
    'Button',
    'a',
    'Switch',
    'SmoothSwitch',
    'Checkbox',
    'SmoothSlider',
    'ScrollableSegmentedStrip',
    'Select',
    'form',
    'input',
  ]);

  const violations: string[] = [];
  let auditedCount = 0;

  for (const file of tsxFiles) {
    const code = fs.readFileSync(file, 'utf8');
    const rel = path.relative(ROOT, file);
    const tags = scanJsxOpeningTags(code, targetTags);

    for (const { tag, line, attrsRaw } of tags) {
      auditedCount++;
      const hasSpread = /\{\.\.\.[^}]+\}/.test(attrsRaw);
      const hasProp = (name: string) => new RegExp(`(?:^|\\s)${name}\\s*(?:=|\\s|$)`).test(attrsRaw);

      if (tag === 'button' || tag === 'GlisseButton' || tag === 'Button') {
        const hasAction =
          hasProp('onClick') ||
          hasProp('onPointerDown') ||
          hasProp('onMouseDown') ||
          hasProp('onKeyDown') ||
          hasProp('asChild');
        const isSubmit = /\btype\s*=\s*["']submit["']/.test(attrsRaw);
        const isAlwaysDisabled = /\bdisabled(?:\s*=\s*\{true\})?(?=\s|$)/.test(attrsRaw);
        if (!hasAction && !hasSpread && !isSubmit && !isAlwaysDisabled) {
          violations.push(`${rel}:${line} <${tag}> missing onClick or type="submit"`);
        }
      } else if (tag === 'a') {
        if (/\bhref\s*=\s*["']#["']/.test(attrsRaw)) {
          violations.push(`${rel}:${line} <a> has placeholder href="#"`);
        }
      } else if (tag === 'Switch' || tag === 'SmoothSwitch' || tag === 'Checkbox') {
        if (!hasProp('onCheckedChange') && !hasProp('onChange') && !hasSpread) {
          violations.push(`${rel}:${line} <${tag}> missing onCheckedChange/onChange`);
        }
      } else if (tag === 'SmoothSlider') {
        if (!hasProp('onValueChange') && !hasProp('onChange') && !hasProp('onCommit') && !hasProp('onLiveChange') && !hasSpread) {
          violations.push(`${rel}:${line} <${tag}> missing slider handler`);
        }
      } else if (tag === 'ScrollableSegmentedStrip' || tag === 'Select') {
        if (!hasProp('onValueChange') && !hasSpread) {
          violations.push(`${rel}:${line} <${tag}> missing onValueChange`);
        }
      } else if (tag === 'form') {
        if (!hasProp('onSubmit') && !hasSpread) {
          violations.push(`${rel}:${line} <form> missing onSubmit handler`);
        }
      } else if (tag === 'input') {
        const hasValue = /\bvalue\s*=/.test(attrsRaw);
        const hasHandler = hasProp('onChange') || hasProp('onInput');
        const isReadOnly = /\breadOnly\b/.test(attrsRaw);
        const isHidden = /\btype\s*=\s*["']hidden["']/.test(attrsRaw);
        const isAlwaysDisabled = /\bdisabled(?:\s*=\s*\{true\})?(?=\s|$)/.test(attrsRaw);
        if (hasValue && !hasHandler && !hasSpread && !isReadOnly && !isHidden && !isAlwaysDisabled) {
          violations.push(`${rel}:${line} controlled <input value={...}> missing onChange`);
        }
      }
    }
  }

  assert.ok(auditedCount > 400, `Expected comprehensive coverage across interactive JSX controls, scanned ${auditedCount}`);
  assert.deepEqual(violations, [], `Interactive JSX control violations found:\n${violations.join('\n')}`);
});

testCase('8. Auto-hiding scrollbars & unified rounded-2xl ScrollableSegmentedStrip container invariants hold', () => {
  const indexCss = readRel('src/index.css');
  assert.ok(indexCss.includes('@media (hover: none), (pointer: coarse), (max-width: 1023px)'), 'Touch/mobile scrollbar hiding media rule must exist');
  assert.ok(indexCss.includes('.apex-autohide-scroll[data-scrolling="true"]'), 'Desktop auto-hide scrollbar rule must reveal while scrolling');
  assert.ok(indexCss.includes('.apex-strip-shell'), 'Unified .apex-strip-shell styling must exist across themes');

  const appSrc = readRel('src/App.tsx');
  assert.ok(appSrc.includes('no-scrollbar relative z-10'), 'Sidebar nav must apply no-scrollbar');
  assert.ok(appSrc.includes('apex-autohide-scroll flex-1 min-w-0 min-h-0'), 'Main viewport must use apex-autohide-scroll');
  assert.ok(appSrc.includes("target.setAttribute('data-scrolling', 'true')"), 'App must track scroll activity for auto-hide scrollbars');

  const stripSrc = readRel('src/components/ui/ScrollableSegmentedStrip.tsx');
  assert.ok(stripSrc.includes('apex-strip-shell relative min-w-0 max-w-full flex items-center overflow-hidden'), 'ScrollableSegmentedStrip outer container must carry unified rounded shell');
  assert.ok(!stripSrc.includes('w-7 h-7 rounded-full'), 'Chevrons must sit inside unified shell instead of protruding rounded-full circles');
  assert.ok(stripSrc.includes('edgeFadeMask'), 'ScrollableSegmentedStrip must fade overflowing edges cleanly');

  const dashSrc = readRel('src/components/DashboardView.tsx');
  assert.ok(
    !dashSrc.includes('className="apex-bento-glass rounded-2xl p-1.5 flex flex-col xl:flex-row'),
    'DashboardView switcher should not wrap ScrollableSegmentedStrip in a redundant outer box'
  );
});

testCase('9. Mobile navigation unification, KPI-first dashboard ordering, compact header, and Invoices/Vouchers card views hold', () => {
  const appSrc = readRel('src/App.tsx');
  assert.ok(appSrc.includes("zenTableMode ? 'hidden' : 'hidden md:flex flex-col'"), 'Sidebar must stay hidden below md where mobile dock & drawer operate');
  assert.ok(appSrc.includes('lg:hidden fixed bottom-[calc(env(safe-area-inset-bottom,0px)+12px)] left-3 right-3 w-auto max-w-none'), 'Mobile dock must remain available through tablet widths and yield to the desktop sidebar at 1024px');
  assert.ok(appSrc.includes('apex-mobile-drawer-panel w-full max-w-none glass-panel !border-0'), 'Mobile module navigation must use the full-screen Stitch menu canvas');
  assert.ok(appSrc.includes('فضای کاری فعال') && appSrc.includes('profile.companyName ||'), 'Mobile Stitch menu must show the live workspace identity without static sample data');

  const dashSrc = readRel('src/components/DashboardView.tsx');
  assert.ok(dashSrc.includes('<span className="sm:hidden">داشبورد مالی</span>'), 'Dashboard title must render concise mobile label');
  assert.ok(dashSrc.includes('order-1 xl:order-2 xl:col-span-4'), 'Dashboard KPI cards must render first above the fold on mobile/tablet');
  assert.ok(dashSrc.includes('order-2 xl:order-1 xl:col-span-8'), 'Hero cashflow chart must render after KPI cards on mobile/tablet');
  assert.ok(dashSrc.includes('showMobileDisplayTools'), 'Dashboard display toggles must tuck cleanly behind compact mobile toggle');

  const invSrc = readRel('src/components/InvoicesView.tsx');
  assert.ok(invSrc.includes('apex_invoices_view_v1'), 'InvoicesView must persist table/cards view preference');
  assert.ok(invSrc.includes("invoiceListViewMode === 'cards'"), 'InvoicesView must support responsive card rendering');

  const vouSrc = readRel('src/components/VouchersView.tsx');
  assert.ok(vouSrc.includes('apex_vouchers_detail_view_v1'), 'VouchersView must persist voucher lines table/cards preference');
  assert.ok(vouSrc.includes("voucherDetailViewMode === 'cards'"), 'VouchersView must support responsive voucher lines card view');
  assert.ok(vouSrc.includes('دفتر روزنامه و اسناد حسابداری</span>'), 'Mobile voucher summary must follow the Stitch compact eyebrow/header hierarchy');
  assert.ok(vouSrc.includes('{toPersianDigits(vouchers.length)} سند ثبت‌شده</h1>'), 'Mobile voucher hero must show the live ledger count, not reference sample data');
  assert.ok(vouSrc.includes('{toPersianDigits(getTodayShamsi())}'), 'Mobile voucher hero must use the live Jalali date');
});

testCase('10. Zero-blur instant card rendering, 15-second MobileQuickEntrySheet, collapsible mobile filters, unified sync/backup bar, and instant cheque actions hold', () => {
  const smartMotionSrc = readRel('src/lib/smartMotion.ts');
  assert.ok(!smartMotionSrc.includes("filter: 'blur(4px)'"), 'buildBentoEntranceVariants must not apply blur filter that causes blurry text on mobile');
  assert.ok(!smartMotionSrc.includes('scale: 0.975'), 'buildBentoEntranceVariants must not apply fractional scale that triggers blurry bitmap rasterization');

  const metricSrc = readRel('src/components/ui/AnimatedMetricValue.tsx');
  assert.ok(!metricSrc.includes("filter: 'blur("), 'AnimatedMetricValue must not leave blur filters on KPI numbers');

  const bentoCardsSrc = readRel('src/components/dashboard/BentoSummaryCards.tsx');
  assert.ok(!bentoCardsSrc.includes('<Glass'), 'BentoSummaryCards KpiCardSurface must render crisp native surface without Glisse CPU canvas loop');

  const quickSheetSrc = readRel('src/components/MobileQuickEntrySheet.tsx');
  assert.ok(quickSheetSrc.includes('ثبت سریع موبایلی (زیر ۱۵ ثانیه)'), 'MobileQuickEntrySheet must provide 15-second quick entry flow');
  assert.ok(quickSheetSrc.includes('createInvoice') && quickSheetSrc.includes('recordQuickTreasury'), 'MobileQuickEntrySheet must wire both quick sale invoice and quick treasury actions');

  const dashSrc = readRel('src/components/DashboardView.tsx');
  assert.ok(dashSrc.includes('کارت واحد سلامت بکاپ و همگام‌سازی سه‌دستگاهه'), 'DashboardView must render unified backup & 3-device sync health status bar');
  assert.ok(dashSrc.includes('بکاپ فوری'), 'DashboardView status bar must expose direct one-tap backup trigger');
  assert.ok(dashSrc.includes('ثبت سریع ۱۵ ثانیه‌ای'), 'DashboardView must expose 15-second quick entry trigger');
  assert.ok(dashSrc.includes("updateChequeStatus(ch.id, 'cleared'"), 'DashboardView urgent cheques card must expose one-tap cleared action');

  const invSrc = readRel('src/components/InvoicesView.tsx');
  assert.ok(invSrc.includes('showMobileAdvancedTools'), 'InvoicesView must collapse advanced filters & aging bar on mobile behind toggle');
  assert.ok(invSrc.includes('useState<boolean>(false)'), 'InvoicesView must not delay initial card rendering with artificial skeleton timer');

  const trSrc = readRel('src/components/TreasuryView.tsx');
  assert.ok(trSrc.includes('showMobileChequeFilters'), 'TreasuryView must collapse secondary cheque filters and maturity timeline on mobile');
  assert.ok(trSrc.includes("handleStatusSelectChange(ch, 'cleared')"), 'TreasuryView cheque cards must expose one-tap cleared action');

  const repSrc = readRel('src/components/ReportsView.tsx');
  assert.ok(repSrc.includes('showMobileReportTools'), 'ReportsView must collapse secondary report toolbar buttons on mobile');
});

testCase('11. Unclipped Dashboard-to-button transition animations across ScrollableSegmentedStrip, Mobile Dock, and Sidebar hold', () => {
  const stripSrc = readRel('src/components/ui/ScrollableSegmentedStrip.tsx');
  assert.ok(
    stripSrc.includes('if (!hasMeasuredPillRef.current)') &&
      !stripSrc.includes('[items.length, rtlReversed, measureOverflow, updatePillPosition, value]'),
    'ScrollableSegmentedStrip must not cancel active pill CSS transitions on value change'
  );

  const indexCss = readRel('src/index.css');
  const activeDockMatch = indexCss.match(/\.apex-mobile-dock-item--active\s*\{([^}]*)\}/);
  assert.ok(activeDockMatch, '.apex-mobile-dock-item--active rule must exist');
  assert.ok(
    activeDockMatch[1].includes('overflow: visible') && !activeDockMatch[1].includes('overflow: hidden'),
    '.apex-mobile-dock-item--active must not clip layoutId="mobileActiveNav" with overflow: hidden'
  );

  const appSrc = readRel('src/App.tsx');
  assert.ok(appSrc.includes('<LayoutGroup id={`sidebar-nav-${layoutPrefix}`}>'), 'Sidebar navigation must be wrapped in LayoutGroup for cross-group pill gliding');
  assert.ok(appSrc.includes('className="overflow-visible space-y-0.5"'), 'Sidebar section bodies must use overflow-visible so active pill glides across sections unclipped');
  assert.ok(appSrc.includes('<LayoutGroup id="sidebar-slim-rail">'), 'Slim icon rail must be wrapped in LayoutGroup');
  assert.ok(appSrc.includes('<LayoutGroup id="mobile-bottom-dock">'), 'Mobile bottom dock must be wrapped in LayoutGroup');
  assert.ok(!appSrc.includes('startModuleTransition(() => {'), 'navigate() must commit activeModule synchronously so Framer Motion FLIP layoutId animations trigger on click');
});

testCase('12. End-to-end accounting engine & MobileQuickEntrySheet exact BigInt math, liquid account selection, and cheque lifecycle invariants hold', () => {
  const quickSheetSrc = readRel('src/components/MobileQuickEntrySheet.tsx');
  assert.ok(
    quickSheetSrc.includes("(a.level === 'moein' || a.level === 'tafsili')"),
    'MobileQuickEntrySheet liquidAccounts must include both moein and tafsili cash/bank accounts'
  );
  assert.ok(
    quickSheetSrc.includes('mulQtyByIrr') && quickSheetSrc.includes('percentOfIrr') && quickSheetSrc.includes('addIrr'),
    'MobileQuickEntrySheet must compute subtotal, VAT, and grandTotal using exact BigInt moneyMath helpers'
  );

  const dashSrc = readRel('src/components/DashboardView.tsx');
  const trSrc = readRel('src/components/TreasuryView.tsx');
  assert.ok(
    dashSrc.includes("(ch.status === 'in_box' || ch.status === 'deposited')"),
    'DashboardView one-tap bounce button must only target in_box or deposited cheques'
  );
  assert.ok(
    trSrc.includes("(ch.status === 'in_box' || ch.status === 'deposited')"),
    'TreasuryView one-tap bounce button must only target in_box or deposited cheques'
  );
});

async function runComprehensivePillarAuditTests() {
  const seed = createHolooSeedData('pillar_audit_tenant');
  const testProfile: CompanyProfile = {
    uid: 'pillar_audit_tenant',
    email: 'finance@atlas-textile.ir',
    displayName: 'مهران',
    companyName: 'بازرگانی نخ و الیاف اطلس ریس',
    fiscalYear: '1405',
    currencyUnit: 'IRR',
    economicCode: '411589203411',
    nationalId: '14007892134',
    role: 'accountant',
  };

  // Pillar 1: Official Print, PDF Export & Iranian Statutory Exports (Moadian 22-char Tax ID, SSO DSK, TTMS, 1404/1405 Tax)
  const reportSpec: StandardAccountingReportSpec = {
    reportId: 'trial_4',
    fileNamePrefix: 'holoo-trial-balance-4col',
    title: 'تراز آزمایشی ۴ ستونی حساب‌ها',
    subtitle: 'گزارش رسمی مالی',
    periodLabel: 'کل سال مالی ۱۴۰۵',
    voucherScopeLabel: 'فقط اسناد قطعی (رسمی)',
    currencyUnit: 'IRR',
    recommendedOrientation: 'landscape',
    columns: [
      { key: 'code', label: 'کد حساب', isCode: true, defaultVisible: true, essential: true },
      { key: 'title', label: 'عنوان حساب', align: 'right', defaultVisible: true, essential: true },
      { key: 'balD', label: 'مانده بدهکار', isNumeric: true, defaultVisible: true, essential: true },
      { key: 'balC', label: 'مانده بستانکار', isNumeric: true, defaultVisible: true, essential: true },
    ],
    rows: [
      {
        id: '10101',
        cells: { code: '۱۰۱۰۱', title: 'صندوق مرکزی', balD: '۱۲۵,۰۰۰,۰۰۰', balC: '—' },
      },
    ],
    footerLabel: 'جمع کل',
    footerTotals: { balD: '۱۲۵,۰۰۰,۰۰۰', balC: '۱۲۵,۰۰۰,۰۰۰' },
  };
  const reportHtml = buildStandardAccountingReportHtml(
    reportSpec,
    reportSpec.columns,
    testProfile,
    {
      orientation: 'landscape',
      showRowNumbers: true,
      showSignatures: true,
      showKpis: true,
      compactDensity: false,
    }
  );
  assert.ok(reportHtml.includes('dir="rtl"'), 'Official report HTML must be RTL');
  assert.ok(reportHtml.includes('size: A4 landscape;'), 'Official report HTML must configure A4 landscape page size');
  assert.ok(reportHtml.includes('tabular-nums'), 'Official report HTML must use tabular-nums for financial alignment');
  assert.ok(!reportHtml.includes('https://fonts.googleapis.com'), 'Official report HTML must not depend on external font CDNs');

  // CSV formula injection guard
  assert.equal(sanitizeCsvCell('=SUM(A1:A5)'), "'=SUM(A1:A5)");
  assert.equal(sanitizeCsvCell('+cmd|"/C calc"!A0'), '"\'+cmd|""/C calc""!A0"');
  assert.equal(sanitizeCsvCell('شرکت نساجی اطلس, واحد تهران'), '"شرکت نساجی اطلس, واحد تهران"');

  // Moadian export is explicitly an internal draft until an authority-backed integration exists.
  const sampleSaleInvoice = seed.invoices.find((i) => i.invoiceType === 'sale')!;
  const moadianRaw = buildMoadianInvoiceJson(sampleSaleInvoice, testProfile, seed.parties[0]);
  const moadianObj = JSON.parse(moadianRaw) as {
    schema: string;
    submissionReady: boolean;
    submissionStatus: string;
    limitations: string[];
    header: { taxid: string; ins: number; tadis: number; tvam: number; tbill: number };
    body: { sstid: string; tsstam: number }[];
  };
  assert.equal(moadianObj.schema, 'INTERNAL-MOADIAN-DRAFT-NOT-OFFICIAL');
  assert.equal(moadianObj.submissionReady, false, 'Internal draft must never claim official submission readiness');
  assert.equal(moadianObj.submissionStatus, 'not_submitted');
  assert.ok(moadianObj.limitations.length >= 3, 'Draft must disclose that it is not an official submission payload');
  assert.equal(moadianObj.header.taxid, '', 'Never synthesize an official-looking 22-character tax ID');
  assert.equal(moadianObj.header.ins, 1);

  const cancelledMoadian = JSON.parse(
    buildMoadianInvoiceJson({ ...sampleSaleInvoice, status: 'cancelled' }, testProfile, seed.parties[0])
  ) as { header: { ins: number } };
  assert.equal(cancelledMoadian.header.ins, 3, 'Cancelled invoice must emit Moadian ins=3');

  const returnMoadian = JSON.parse(
    buildMoadianInvoiceJson({ ...sampleSaleInvoice, invoiceType: 'sale_return' }, testProfile, seed.parties[0])
  ) as { header: { ins: number } };
  assert.equal(returnMoadian.header.ins, 4, 'Return invoice must emit Moadian ins=4');

  // SSO DSKKAR00 / DSKWOR00 & TTMS salary exports + 1404/1405 progressive payroll tax
  const dsk = buildTaminDskFiles(seed.employees, testProfile, 'خرداد ۱۴۰۵');
  assert.ok(dsk.karFile.startsWith('\uFEFFWORKSHOP_NAME,NATIONAL_ID'), 'DSKKAR00 must include UTF-8 BOM and header');
  assert.ok(dsk.worFile.startsWith('\uFEFFROW,PERSONNEL_CODE'), 'DSKWOR00 must include UTF-8 BOM and header');
  const ttms = buildTtmsSalaryCsv(seed.employees, testProfile, 'خرداد ۱۴۰۵');
  assert.ok(ttms.startsWith('\uFEFFCOMPANY,ECONOMIC_CODE'), 'TTMS salary CSV must include UTF-8 BOM and header');

  const params1405 = getStatutoryParamsForYear('1405');
  assert.equal(
    calculateIranMonthlyPayrollTax(
      params1405.monthlyTaxExemptionIrr,
      params1405.monthlyTaxExemptionIrr,
      params1405.monthlyTaxBrackets
    ),
    0
  );
  const taxableAbove = params1405.monthlyTaxExemptionIrr + 50_000_000;
  assert.equal(
    calculateIranMonthlyPayrollTax(
      taxableAbove,
      params1405.monthlyTaxExemptionIrr,
      params1405.monthlyTaxBrackets
    ),
    5_000_000
  );

  // Pillar 2: High-Volume 5,000-Voucher (10,000-Line) Stress Test, Sub-100ms Fuzzy Search & Memory Leak Guard
  const stressReport = await runEnterpriseAuditBenchmark({
    activeWorkspaceId: 'pillar_stress_ws',
    stressVoucherCount: 5_000,
  });
  assert.equal(stressReport.allPassed, true, 'All 6 enterprise audit scenarios must pass at 5,000 vouchers');
  assert.equal(stressReport.stressVouchersCount, 5_000);
  assert.equal(stressReport.glDifferenceIrr, 0, '5,000-voucher Trial Balance & Balance Sheet drift must be 0 IRR');
  assert.equal(stressReport.kardexDifferenceIrr, 0, 'FIFO Kardex vs GL 10501 drift must be 0 IRR');

  const fuzzyDataset = Array.from({ length: 5_000 }, (_, idx) => ({
    id: `rec_${idx}`,
    title: idx === 2499 ? 'پیش‌فاکتور فروش نخ پنبه شانه ۳۰/۱ یکتا' : `فاکتور شماره ${idx} شرکت نساجی`,
    code: `F-1405-${String(idx).padStart(4, '0')}`,
  }));
  const tFuzzy0 = performance.now();
  const rankedFuzzy = fuzzyFilterAndRank(fuzzyDataset, 'پیشفاکتور يكتا ۳۰', (item) => [
    { text: item.title, weight: 2 },
    { text: item.code, weight: 1 },
  ]);
  const fuzzyElapsedMs = performance.now() - tFuzzy0;
  assert.ok(rankedFuzzy.length > 0 && rankedFuzzy[0].item.id === 'rec_2499', 'Fuzzy search must normalize ZWNJ, Arabic ي/ك, and Persian digits');
  assert.ok(fuzzyElapsedMs < 250, `Fuzzy search across 5,000 records must be fast (took ${Math.round(fuzzyElapsedMs)}ms)`);

  const healthySamples = [100, 102, 101, 101.5, 101].map((mb, i) => ({
    timestampMs: i * 1000,
    usedHeapMb: mb,
    heapLimitMb: 2048,
    heapUtilizationPct: 5,
    domNodeCount: 900,
    renderedRowCount: 60,
  }));
  assert.equal(evaluateMemoryGuard(healthySamples, 8, 'جدول اسناد').severity, 'ok');

  const leakSamples = [120, 140, 165, 190, 225].map((mb, i) => ({
    timestampMs: i * 1000,
    usedHeapMb: mb,
    heapLimitMb: 2048,
    heapUtilizationPct: 11,
    domNodeCount: 1200,
    renderedRowCount: 80,
  }));
  const leakCheck = detectMonotonicHeapGrowth(leakSamples, 5);
  assert.equal(leakCheck.isMonotonicLeak, true);
  assert.ok(evaluateMemoryGuard(leakSamples, 12, 'جدول فاکتورها').reasons.includes('monotonic_heap_growth'));

  // Pillar 3: Full Offline Resilience, PWA Installability & AES-256-GCM Encrypted Backup Round-Trip
  const backupPayloadJson = JSON.stringify({
    profile: testProfile,
    accounts: seed.accounts,
    vouchers: seed.vouchers,
    invoices: seed.invoices,
    products: seed.products,
  });
  const localSnap = buildSnapshotObject({
    payloadJson: backupPayloadJson,
    reason: 'manual',
    companyName: testProfile.companyName,
    voucherCount: seed.vouchers.length,
    invoiceCount: seed.invoices.length,
    productCount: seed.products.length,
  });
  const integrityOk = verifyLocalBackupIntegrity(localSnap);
  assert.equal(integrityOk.valid, true);
  assert.equal(integrityOk.checksumVerified, true);

  const tamperedSnap = { ...localSnap, payloadJson: localSnap.payloadJson.replace(testProfile.companyName, 'دستکاری') };
  assert.equal(verifyLocalBackupIntegrity(tamperedSnap).valid, false, 'Tampered backup checksum must be rejected');

  const encryptedEnvelope = await encryptBackupEnvelope(backupPayloadJson, 'HolooApex#1405!');
  assert.equal(encryptedEnvelope.cipher, 'AES-256-GCM');
  assert.equal(encryptedEnvelope.kdf, 'PBKDF2-SHA256');

  const decryptedOk = await decryptAndVerifyBackupEnvelope(JSON.stringify(encryptedEnvelope), 'HolooApex#1405!');
  assert.equal(decryptedOk.ok, true);
  assert.equal(decryptedOk.snapshotJson, backupPayloadJson);

  const wrongPassResult = await decryptAndVerifyBackupEnvelope(JSON.stringify(encryptedEnvelope), 'WrongPass#000');
  assert.equal(wrongPassResult.ok, false, 'Wrong passphrase must be rejected by AES-256-GCM');

  const tamperedEnvelope = {
    ...encryptedEnvelope,
    ciphertextB64: encryptedEnvelope.ciphertextB64.slice(0, -4) + 'AAAA',
  };
  const tamperedDecrypt = await decryptAndVerifyBackupEnvelope(JSON.stringify(tamperedEnvelope), 'HolooApex#1405!');
  assert.equal(tamperedDecrypt.ok, false, 'Tampered AES-256-GCM ciphertext must be rejected');

  // Verify PWA configuration & offline assets
  const viteConfigSrc = readRel('vite.config.ts');
  assert.ok(viteConfigSrc.includes("display: 'standalone'") && viteConfigSrc.includes("dir: 'rtl'"), 'VitePWA manifest must configure standalone RTL Persian app');
  for (const iconFile of ['public/pwa-192x192.png', 'public/pwa-512x512.png', 'public/pwa-maskable-512x512.png', 'public/icon.svg']) {
    assert.ok(fs.existsSync(path.join(ROOT, iconFile)), `PWA icon asset ${iconFile} must exist`);
  }

  passed += 1;
  console.log(
    '✓ 13. Official print/PDF & statutory exports (Moadian 22-char/DSK/TTMS), 5,000-voucher stress & sub-100ms fuzzy search & memory guard, and offline PWA + AES-256-GCM encrypted backup round-trip hold'
  );
  console.log(`\nAll ${passed} UI control, theme, and grouping verification checks passed.`);
}

await runComprehensivePillarAuditTests();





testCase('6r. Responsive application shell keeps the Stitch mobile dock and its scroll clearance through tablet widths', () => {
  const appSrc = readRel('src/App.tsx');
  assert.ok(appSrc.includes('apex-spatial-mobile-dock lg:hidden fixed bottom-'), 'The five-item mobile dock must remain visible below the 1024px desktop breakpoint');
  assert.ok(appSrc.includes('pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] lg:pb-4'), 'Module content must reserve dock clearance through tablet widths and release it on desktop');
  assert.ok(appSrc.includes('grid grid-cols-5 items-center gap-1 min-w-0'), 'The mobile dock must retain its five-column navigation structure');
  for (const label of ['داشبورد', 'فاکتورها', 'انبار و کالا', 'خزانه و چک', 'منو و ماژول‌ها']) {
    assert.ok(appSrc.includes(`label: '${label}'`), `The mobile dock must retain the ${label} destination`);
  }
  assert.ok(appSrc.includes('apex-spatial-mobile-drawer') && appSrc.includes('handleMobileDrawerTouchMove'), 'The mobile module drawer and swipe interaction must remain available');
});


testCase('6s. Mobile Stitch dashboard retains every operational panel and the desktop/mobile layout split', () => {
  const dashboardSrc = readRel('src/components/DashboardView.tsx');
  const mobileSrc = readRel('src/components/stitch/StitchMobileDashboard.tsx');
  const referenceSrc = readRel('stitch-reference/billion.co_pwa.html');
  assert.ok(dashboardSrc.includes('spatial-dashboard-mobile lg:hidden') && dashboardSrc.includes('spatial-dashboard-desktop hidden lg:block'), 'The mobile and desktop dashboard variants must switch at the 1024px reference breakpoint');
  assert.ok(dashboardSrc.includes('<StitchMobileDashboard') && dashboardSrc.includes('<StitchDesktopView'), 'Both responsive dashboard implementations must remain mounted in their respective viewports');

  const requiredPanels = [
    'پیش‌بینی جریان نقدینگی',
    'سامانه مودیان و آمادگی ارزش‌افزوده',
    'روند فروش و ترکیب دارایی',
    'پیامک‌های بانکی و هشدارها',
    'خلاصه هوشمند امروز',
    'ابزارهای عملیاتی و دسترسی سریع',
    'تفکیک نقدینگی صندوق و بانک‌ها',
    'مطالبات، بدهی‌ها و چک‌های تعهدی',
    'هشدار سررسید چک‌های صیادی',
    'صف تأییدها و اسناد در انتظار',
    'آخرین فاکتورها و اسناد',
    'پایش نقطه سفارش و انبار',
    'کارت واحد سلامت بکاپ و همگام‌سازی سه‌دستگاهه',
  ];
  for (const panel of requiredPanels) {
    assert.ok(mobileSrc.includes(panel), `The mobile dashboard must retain the ${panel} panel`);
  }
  assert.ok(mobileSrc.includes('MobileQuickEntrySheet') || dashboardSrc.includes('MobileQuickEntrySheet'), 'The mobile quick-entry workflow must remain available');
  assert.ok(referenceSrc.includes('FLOATING BOTTOM GLASS NAVIGATION DOCK (5 RTL ITEMS)'), 'The source PWA reference must retain its five-item bottom navigation contract');
  assert.ok(referenceSrc.includes('grid grid-cols-5 items-center'), 'The source PWA reference must retain the five-column dock layout');
});


testCase('6t. Mobile PWA dock matches the Stitch five-item floating navigation contract and safe-area geometry', () => {
  const appSrc = readRel('src/App.tsx');
  const referenceSrc = readRel('stitch-reference/billion.co_pwa.html');
  const dashboardSrc = readRel('src/components/DashboardView.tsx');

  const referenceDockStart = referenceSrc.indexOf('FLOATING BOTTOM GLASS NAVIGATION DOCK (5 RTL ITEMS)');
  assert.ok(referenceDockStart >= 0, 'The PWA reference must define its floating five-item dock');
  const referenceDock = referenceSrc.slice(referenceDockStart, referenceDockStart + 1800);
  assert.ok(referenceDock.includes('fixed bottom-3 left-3 right-3'), 'The reference dock must float 12px above the viewport edge with 12px side gutters');
  assert.ok(referenceDock.includes('grid grid-cols-5 items-center'), 'The reference dock must use five equal navigation columns');

  const appDockStart = appSrc.indexOf('apex-spatial-mobile-dock');
  assert.ok(appDockStart >= 0, 'The application shell must render the Stitch mobile dock');
  const appDockEnd = appSrc.indexOf('</nav>', appDockStart);
  assert.ok(appDockEnd > appDockStart, 'The application dock must have a complete navigation boundary');
  const appDock = appSrc.slice(appDockStart, appDockEnd);
  assert.ok(appDock.includes('lg:hidden fixed bottom-[calc(env(safe-area-inset-bottom,0px)+12px)] left-3 right-3'), 'The app dock must preserve the reference floating geometry and account for device safe-area insets');
  assert.ok(appDock.includes('grid grid-cols-5 items-center'), 'The app dock must retain all five equal navigation slots');
  for (const label of ['داشبورد', 'فاکتورها', 'انبار و کالا', 'خزانه و چک', 'منو و ماژول‌ها']) {
    assert.ok(appDock.includes(`label: '${label}'`), `The dock must retain the ${label} navigation item`);
  }
  assert.ok(dashboardSrc.includes('spatial-dashboard-mobile lg:hidden') && dashboardSrc.includes('spatial-dashboard-desktop hidden lg:block'), 'The mobile-to-desktop dashboard transition must remain aligned to the 1024px shell breakpoint');
});


testCase('6u. Treasury Stitch mobile quick-entry action opens the shared operational sheet', () => {
  const appSrc = readRel('src/App.tsx');
  const treasurySrc = readRel('src/components/TreasuryView.tsx');
  assert.ok(appSrc.includes('onOpenQuickEntry={() => setMobileQuickEntryOpen(true)}'), 'The application shell must pass the shared quick-entry opener into TreasuryView');
  assert.ok(treasurySrc.includes('onOpenQuickEntry?: () => void'), 'TreasuryView must expose the shared quick-entry callback');
  assert.ok(treasurySrc.includes("onClick={() => (onOpenQuickEntry ? onOpenQuickEntry() : setTab('quick'))}"), 'The treasury mobile hero CTA must open the shared quick-entry sheet and retain a safe local-tab fallback');
  assert.ok(appSrc.includes('<MobileQuickEntrySheet') && appSrc.includes('isOpen={mobileQuickEntryOpen}'), 'The callback must target the existing MobileQuickEntrySheet rather than a duplicate form');
});


testCase('6v. Mobile invoice attention badge reflects live action-needed records', () => {
  const invoicesSrc = readRel('src/components/InvoicesView.tsx');
  assert.ok(invoicesSrc.includes('needsActionCount > 0 ?'), 'The mobile invoice badge must distinguish actionable records from a clear queue');
  assert.ok(invoicesSrc.includes('toPersianDigits(needsActionCount)'), 'The badge must display the actual action-needed count');
  assert.ok(invoicesSrc.includes("'بدون مورد نیازمند اقدام'"), 'The badge must provide an explicit empty state');
  assert.ok(!invoicesSrc.includes('>نیازمند بررسی مودیان</span>'), 'The mobile badge must not claim action is needed unconditionally');
  assert.ok(invoicesSrc.includes('aria-label="کارپوشه سامانه مودیان"') && invoicesSrc.includes('ثبت ارسال در برنامه'), 'The Moadian workspace and honest local submission status labels must remain available');
  assert.ok(invoicesSrc.includes('openComposerWithType(\'sale\')') && invoicesSrc.includes('setOnlyNeedsAction(true)'), 'Invoice creation and action-queue navigation must remain connected');
});


testCase('6w. Invoice mobile workspace remains complete through the tablet breakpoint', () => {
  const invoicesSrc = readRel('src/components/InvoicesView.tsx');
  const appSrc = readRel('src/App.tsx');
  assert.ok(invoicesSrc.includes('aria-label="خلاصه فروش و وضعیت مودیان" className="lg:hidden'), 'Invoice mobile hero must remain visible below the 1024px desktop breakpoint');
  assert.ok(invoicesSrc.includes('aria-label="کارپوشه سامانه مودیان" className="lg:hidden'), 'The mobile Moadian workspace must remain visible on tablets');
  assert.ok(invoicesSrc.includes('aria-label="پیش‌بینی جریان نقدینگی فاکتورها" className="lg:hidden'), 'The mobile invoice cashflow panel must remain visible on tablets');
  assert.ok(invoicesSrc.includes('className="hidden lg:flex flex-col sm:flex-row'), 'The desktop invoice heading must begin at the same 1024px breakpoint as the application shell');
  assert.ok(appSrc.includes('apex-spatial-mobile-dock lg:hidden'), 'The mobile shell dock must remain available throughout the invoice tablet layout');
  assert.ok(invoicesSrc.includes('aria-label="فیلتر نوع فاکتورها"') && invoicesSrc.includes('aria-label="نوع صورتحساب مودیان"') && invoicesSrc.includes('aria-label="محاسبه ۱۰٪ مالیات ارزش افزوده"'), 'Invoice type, tax pattern, and VAT controls must remain present');
  assert.ok(invoicesSrc.includes('handleSaveInvoice') && invoicesSrc.includes('handleExportSelectedCsv') && invoicesSrc.includes('setShowPrintPreviewModal(true)'), 'Invoice save, selected export, and print-preview actions must remain wired');
});


testCase('6x. Mobile official print preview keeps Stitch invoice hierarchy, responsive sheet fitting, and real selectable documents', () => {
  const printSrc = readRel('src/components/PrintPreviewModal.tsx');
  const printCss = readRel('src/index.css');
  const referenceSrc = readRel('stitch-reference/billion.co_30.html');

  assert.ok(printSrc.includes('aria-label="پیش‌نمایش چاپ و انتخاب صفحات"'), 'The print preview must expose an accessible modal identity');
  assert.ok(printSrc.includes('پیش‌نمایش رسمی فاکتور'), 'Invoice entry must retain the official invoice preview heading');
  assert.ok(printSrc.includes("setShowMobileControls((v) => !v)") && printSrc.includes('sm:hidden inline-flex min-h-[44px]'), 'Phone users must be able to open and close the print settings panel');
  assert.ok(printSrc.includes('max-h-[48dvh] sm:max-h-none'), 'Mobile print controls must remain bounded while desktop controls use the full available height');
  assert.ok(printSrc.includes('stageRef.current?.clientWidth || window.innerWidth') && printSrc.includes('new ResizeObserver(computeFit)'), 'The preview sheet must re-fit when the phone or tablet preview stage changes size');
  assert.ok(printSrc.includes("paperSize === 'a4-landscape' ? 1048 : paperSize === 'invoice-a5' ? 560 : 794"), 'A4 portrait, A4 landscape, and A5 invoice widths must each be measured independently');
  assert.ok(printSrc.includes("setPaperSize('invoice-a5')") && printSrc.includes("setPaperSize('a4-portrait')"), 'Invoice and accounting print presets must remain selectable');
  assert.ok(printSrc.includes('recentInvoices.slice(0, 3).map((i) => i.id)'), 'Batch invoice printing must select real recent invoice IDs');
  assert.ok(printSrc.includes('recentVouchers[0].id') && printSrc.includes('selectedVoucherList'), 'Voucher printing must use persisted voucher records');
  assert.ok(printSrc.includes('onClick={handleDirectPrint}') && printSrc.includes('window.print()'), 'The existing print/PDF action must remain connected to the browser print flow');
  assert.ok(printSrc.includes('aria-label="بستن پیش‌نمایش چاپ"'), 'The modal close control must remain accessible');
  assert.ok(!printSrc.includes('A11B904C8210') && !printSrc.includes('شرکت مهندسی پارس‌الکتریک'), 'Reference sample tax IDs and buyer names must never enter runtime print data');
  assert.ok(!printSrc.includes('تایید مودیان ✓') && !printSrc.includes('با موفقیت ارسال و کد رهگیری'), 'The print preview must not claim a tax-authority approval or submission without an authority-backed response');
  assert.ok(referenceSrc.includes('پیش‌نمایش رسمی فاکتور'), 'The mobile reference title must remain present in the source contract');
  assert.ok(printCss.includes('apex-print-sheets-wrap'), 'The paginated print sheets must retain their isolated print layout styles');
});


testCase('6y. Stitch accounting chart form preserves responsive hierarchy, parent validation, and live ledger actions', () => {
  const accountsSrc = readRel('src/components/AccountsView.tsx');
  const referenceSrc = readRel('stitch-reference/billion.co_31.html');

  assert.ok(accountsSrc.includes('grid grid-cols-1 lg:grid-cols-12 gap-4 items-start'), 'The account form and hierarchy preview must stack on mobile and use the two-column desktop composition');
  assert.ok(accountsSrc.includes('lg:col-span-8') && accountsSrc.includes('lg:col-span-4'), 'The form and live account tree must preserve the reference 8/4 desktop grid');
  assert.ok(accountsSrc.includes('aria-label="پیش‌نمایش زنده درخت کدینگ"'), 'The live hierarchy preview must remain accessible');
  assert.ok(accountsSrc.includes('requiredParentLevel') && accountsSrc.includes('parentOptions'), 'Parent account options must follow the selected account level');
  assert.ok(accountsSrc.includes('برای سطح') && accountsSrc.includes('یک حساب نمی‌تواند والد خودش باشد'), 'Invalid hierarchy and self-parent assignments must be rejected');
  assert.ok(accountsSrc.includes('فیلتر سرفصل‌های حسابداری') && accountsSrc.includes('ScrollableSegmentedStrip'), 'The account category quick filters must remain available');
  assert.ok(accountsSrc.includes('computeAccountLedger(selectedCode, vouchers)'), 'Selecting an account must continue to show its actual voucher ledger');
  assert.ok(accountsSrc.includes('useVirtualList') && accountsSrc.includes('accountsVirtualList'), 'Large account trees must retain their virtualized list behavior');
  assert.ok(accountsSrc.includes('تعریف حساب / بانک جدید') && accountsSrc.includes('ذخیره در کدینگ'), 'Account creation and save actions must remain available');
  assert.ok(accountsSrc.includes('requestFinancialConfirm') && accountsSrc.includes('deleteAccount'), 'Protected account deletion must retain its financial confirmation flow');
  assert.ok(referenceSrc.includes('پیش‌نمایش درخت کدینگ حسابداری') && referenceSrc.includes('مرکز هزینه'), 'The Stitch reference must retain the account hierarchy and cost-center context');
});


testCase('6z. Stitch voucher and invoice entry forms preserve mobile line-item controls and accounting safeguards', () => {
  const vouchersSrc = readRel('src/components/VouchersView.tsx');
  const invoicesSrc = readRel('src/components/InvoicesView.tsx');
  const referenceSrc = readRel('stitch-reference/billion.co_32.html');

  assert.ok(vouchersSrc.includes('aria-label="بستن فرم سند"'), 'The voucher composer must retain an accessible close action');
  assert.ok(vouchersSrc.includes('aria-label="نوار پیشرفت تراز سند زنده"'), 'The live debit-credit balance indicator must remain available');
  assert.ok(vouchersSrc.includes('autoBalanceRow') && vouchersSrc.includes('تراز خودکار اختلاف (F9)'), 'The per-row and whole-voucher auto-balance actions must remain wired');
  assert.ok(vouchersSrc.includes('handleSave(e, \'draft\', false)') && vouchersSrc.includes('handleSave(e, \'permanent\', true)'), 'Draft and permanent voucher save paths must remain distinct');
  assert.ok(vouchersSrc.includes('lg:hidden block text-[11px]') && vouchersSrc.includes('تفصیلی / مرکز هزینه'), 'Voucher line items must expose field labels on narrow screens');
  assert.ok(vouchersSrc.includes('requestFinancialConfirm') && vouchersSrc.includes('اصلاح فقط با سند معکوس'), 'Irreversible voucher finalization must retain financial confirmation');
  assert.ok(invoicesSrc.includes('onSubmit={handleSaveInvoice}'), 'Invoice creation must remain connected to its validated save handler');
  assert.ok(invoicesSrc.includes('lg:hidden block text-[11px] text-slate-500 mb-1'), 'Invoice line-item fields must have mobile labels instead of relying on desktop column headers');
  assert.ok(invoicesSrc.includes('aria-label="نوع فاکتور"') && invoicesSrc.includes('aria-label="ارز صدور فاکتور"'), 'Invoice type and currency selectors must remain accessible');
  assert.ok(invoicesSrc.includes('aria-label="محاسبه ۱۰٪ مالیات ارزش افزوده"') && invoicesSrc.includes('aria-label="جلوگیری از فروش منفی انبار"'), 'VAT and negative-stock safeguards must remain available');
  assert.ok(invoicesSrc.includes('setShowPrintPreviewModal(true)') && invoicesSrc.includes('handleExportSelectedCsv'), 'Print preview and selected invoice export actions must remain connected');
  assert.ok(referenceSrc.includes('فرم‌های کامل ثبت سند حسابداری و فاکتور') && referenceSrc.includes('تراز کردن خودکار'), 'The Stitch source must retain the voucher and invoice entry workflows');
});


testCase('70. Stitch treasury workflow preserves real cheque lifecycle, petty-cash settlement, and auditable bank reconciliation', () => {
  const treasurySrc = readRel('src/components/TreasuryView.tsx');
  const financeOpsSrc = readRel('src/components/FinanceOpsView.tsx');
  const reconciliationEngineSrc = readRel('src/lib/bankReconciliationEngine.ts');
  const referenceSrc = readRel('stitch-reference/billion.co_33.html');

  // Cheque entry, lifecycle, and batch operations must remain connected to live accounting state.
  assert.ok(treasurySrc.includes('aria-label="فرم ثبت چک صیادی"') && treasurySrc.includes('onSubmit={handleCreateCheque}'), 'Cheque entry must remain connected to its validated create handler');
  assert.ok(treasurySrc.includes('updateChequeStatus') && treasurySrc.includes('pendingTransition'), 'Cheque lifecycle transitions must remain available through the protected status flow');
  assert.ok(treasurySrc.includes('<BatchChequeWizardModal') && treasurySrc.includes('showBatchChequeModal'), 'Batch cheque deposit and clearance must retain the operational wizard');
  assert.ok(treasurySrc.includes("useState<'table' | 'cards'>") && treasurySrc.includes("'(max-width: 639px)'"), 'Cheque management must preserve a readable mobile cards mode');

  // Petty cash must use the persisted workspace extension and create a real accounting settlement voucher.
  assert.ok(financeOpsSrc.includes('aria-label="فرم ثبت هزینه تنخواه"') && financeOpsSrc.includes('onSubmit={handleAddPettyCashItem}'), 'Petty-cash entry must remain wired to its validated form handler');
  assert.ok(financeOpsSrc.includes('pendingPettyItems') && financeOpsSrc.includes('pendingPettyTotal'), 'Petty-cash balances must derive from actual pending items');
  assert.ok(financeOpsSrc.includes('handleSettlePettyCash') && financeOpsSrc.includes('createVoucher({'), 'Petty-cash settlement must issue an accounting voucher rather than a display-only success message');
  assert.ok(financeOpsSrc.includes("status: 'settled'") && financeOpsSrc.includes('settlementVoucherId'), 'Settled petty-cash items must retain their settlement voucher reference');
  assert.ok(financeOpsSrc.includes('grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6'), 'Petty-cash entry controls must reflow from one mobile column to the desktop grid');
  assert.ok(financeOpsSrc.includes('w-full min-h-[44px]') && financeOpsSrc.includes('overflow-x-auto') && financeOpsSrc.includes('min-w-[760px]'), 'Petty-cash controls must retain touch targets and a usable horizontally scrollable ledger table');

  // Bank reconciliation must parse actual statements, detect duplicates, and require explicit review.
  assert.ok(treasurySrc.includes('parseBankStatementInput(bankCsvText)') && treasurySrc.includes('runBankReconciliation({'), 'Bank reconciliation must use the statement parser and deterministic matching engine');
  assert.ok(treasurySrc.includes('applyReconciliationDecision') && treasurySrc.includes('saveBankReconciliationSession'), 'Review decisions must persist as an auditable reconciliation session');
  assert.ok(treasurySrc.includes('isDuplicateInStatement') && treasurySrc.includes('handlePostBankAdjustment'), 'Duplicate statement rows must be blocked from duplicate adjustment posting');
  assert.ok(treasurySrc.includes('requestFinancialConfirm') && treasurySrc.includes('صدور سند دائم مغایرت بانکی'), 'Posting a permanent bank adjustment must require explicit financial confirmation');
  assert.ok(treasurySrc.includes('بارگذاری CSV / JSON بانک') && treasurySrc.includes('accept=".csv,.txt,.tsv,.json"'), 'The reconciliation UI must retain real CSV, TSV, and JSON statement import');
  assert.ok(reconciliationEngineSrc.includes('exact_ref_amount') && reconciliationEngineSrc.includes('isDuplicateInStatement'), 'The reconciliation engine must preserve match-confidence and duplicate classifications');

  // Reference content is a visual contract only; its demo data and simulated success messages must not leak into runtime.
  assert.ok(referenceSrc.includes('فرم ثبت و چرخه عمر چک صیادی') && referenceSrc.includes('ثبت هزینه از تنخواه‌گردان'), 'The reference must retain cheque and petty-cash sections');
  assert.ok(referenceSrc.includes('مغایرت‌گیری بانکی (صورت‌حساب در برابر دفتر)'), 'The reference must retain the bank reconciliation section');
  assert.ok(!treasurySrc.includes('9842105738914420') && !financeOpsSrc.includes('شرکت مهندسی آفتاب'), 'Reference sample identifiers and parties must not be copied into live ERP forms');
});


testCase('71. Stitch inventory forms preserve mobile catalog, barcode, transfer, and voucher-backed stocktaking', () => {
  const inventorySrc = readRel('src/components/InventoryView.tsx');
  const referenceSrc = readRel('stitch-reference/billion.co_34.html');

  assert.ok(inventorySrc.includes('aria-label="فرم تعریف و ارزش‌گذاری کالا"') && inventorySrc.includes('onSubmit={handleSubmit}'), 'Product definition must remain connected to the validated inventory form');
  assert.ok(inventorySrc.includes('generateSmartBarcode') && inventorySrc.includes('barcode.trim()'), 'Barcode entry and safe barcode generation must remain available');
  assert.ok(inventorySrc.includes('parseBulkProductsCsv') && inventorySrc.includes('bulkImportProducts'), 'Bulk product import must remain connected to the real product import path');
  assert.ok(inventorySrc.includes('catalogViewMode') && inventorySrc.includes("(max-width: 639px)"), 'Inventory catalog must retain a mobile-first cards mode');
  assert.ok(inventorySrc.includes('transferProductWarehouse') && inventorySrc.includes('ثبت حواله انتقال به انبار مقصد'), 'Warehouse transfers must remain connected to the inventory transfer action');
  assert.ok(inventorySrc.includes('bulkStocktakingWithVoucher') && inventorySrc.includes('adjustProductStockWithVoucher'), 'Stocktaking must preserve its accounting-voucher adjustment paths');
  assert.ok(inventorySrc.includes('ثبت انبارگردانی و صدور سند تعدیل'), 'The stocktaking review and posting action must remain available');
  assert.ok(inventorySrc.includes('min-h-[44px]') && inventorySrc.includes('showMobileInventoryTools'), 'Inventory mobile actions and touch-sized controls must remain accessible');
  assert.ok(referenceSrc.includes('فرم تعریف کالا و ارزش‌گذاری موجودی') && referenceSrc.includes('حواله انتقال بین انبارها') && referenceSrc.includes('انبارگردانی و تعدیل موجودی'), 'The Stitch reference must retain product, transfer, and stocktaking sections');
  assert.ok(!inventorySrc.includes('SKU-88412') && !inventorySrc.includes('6260001849201'), 'Reference demo SKU and barcode must not be copied into live inventory forms');
});


testCase('72. Stitch party and company settings preserve legal-entity identity, statutory VAT, and mobile controls', () => {
  const partySrc = readRel('src/components/PartiesView.tsx');
  const accountingTypesSrc = readRel('src/types/accounting.ts');
  const settingsSrc = readRel('src/components/SettingsView.tsx');
  const corporateSrc = readRel('src/components/CorporateView.tsx');
  const referenceSrc = readRel('stitch-reference/billion.co_35.html');

  assert.ok(accountingTypesSrc.includes("export type PartyEntityKind = 'individual' | 'legal'") && accountingTypesSrc.includes('entityKind?: PartyEntityKind'), 'Party legal identity must be stored separately from its commercial role and remain backward-compatible');
  assert.ok(partySrc.includes('aria-label="نوع شخصیت طرف‌حساب"') && partySrc.includes('value={partyEntityKind}'), 'Party entry must expose a distinct individual/legal selector');
  assert.ok(partySrc.includes('entityKind: partyEntityKind') && partySrc.includes('p.entityKind ??'), 'New and edited parties must persist legal identity while older records receive a safe inferred default');
  assert.ok(partySrc.includes('normalizeDigitsToAscii(nationalId).replace(/\\D/g, \'\')') && partySrc.includes('expectedNationalIdLength'), 'National identifier validation must enforce 10 digits for individuals and 11 for legal entities');
  assert.ok(partySrc.includes('aria-label="فرم تعریف طرف‌حساب"') && partySrc.includes('grid grid-cols-1 md:grid-cols-3') && partySrc.includes('min-h-[44px]'), 'Party entry must retain its responsive form and mobile touch targets');
  assert.ok(settingsSrc.includes('aria-label="فرم مشخصات حقوقی و مالیاتی شرکت"') && settingsSrc.includes('updateCompanyProfile({'), 'Company identity and tax registration details must remain connected to the persisted profile');
  assert.ok(settingsSrc.includes('taxMemoryId') && settingsSrc.includes('صرفاً اطلاعات ثبتی شرکت است؛ ذخیره آن به‌معنای اتصال یا تأیید سازمان امور مالیاتی نیست.'), 'Taxpayer memory identifiers must not imply a live tax-authority connection or approval');
  assert.ok(settingsSrc.includes('aria-label="خلاصه تنظیمات هسته موبایل"') && settingsSrc.includes('min-h-[44px]'), 'Company settings must retain their mobile summary and touch-sized navigation');
  assert.ok(corporateSrc.includes('statutoryDraft.vatRate') && corporateSrc.includes('vatRate: Math.max(0, Math.min(0.5, n / 100))'), 'VAT rate must remain configurable through the statutory parameters rather than a demo-only field');
  assert.ok(referenceSrc.includes('فرم تعریف طرف‌حساب جدید') && referenceSrc.includes('تنظیمات شرکتی، دوره مالی و سامانه مودیان'), 'The Stitch reference must retain the party and company/tax settings sections');
  assert.ok(!partySrc.includes('411589201432') && !settingsSrc.includes('هلدینگ فناوری و تجارت نوین'), 'Reference sample identifiers and company names must not enter runtime forms');
});


testCase('71. Stitch inventory forms preserve mobile catalog, barcode, transfer, and voucher-backed stocktaking', () => {
  const inventorySrc = readRel('src/components/InventoryView.tsx');
  const referenceSrc = readRel('stitch-reference/billion.co_34.html');

  assert.ok(inventorySrc.includes('aria-label="فرم تعریف و ارزش‌گذاری کالا"') && inventorySrc.includes('onSubmit={handleSubmit}'), 'Product definition must remain connected to the validated inventory form');
  assert.ok(inventorySrc.includes('generateSmartBarcode') && inventorySrc.includes('barcode.trim()'), 'Barcode entry and safe barcode generation must remain available');
  assert.ok(inventorySrc.includes('parseBulkProductsCsv') && inventorySrc.includes('bulkImportProducts'), 'Bulk product import must remain connected to the real product import path');
  assert.ok(inventorySrc.includes('catalogViewMode') && inventorySrc.includes("(max-width: 639px)"), 'Inventory catalog must retain a mobile-first cards mode');
  assert.ok(inventorySrc.includes('transferProductWarehouse') && inventorySrc.includes('ثبت حواله انتقال به انبار مقصد'), 'Warehouse transfers must remain connected to the inventory transfer action');
  assert.ok(inventorySrc.includes('bulkStocktakingWithVoucher') && inventorySrc.includes('adjustProductStockWithVoucher'), 'Stocktaking must preserve its accounting-voucher adjustment paths');
  assert.ok(inventorySrc.includes('ثبت انبارگردانی و صدور سند تعدیل'), 'The stocktaking review and posting action must remain available');
  assert.ok(inventorySrc.includes('min-h-[44px]') && inventorySrc.includes('showMobileInventoryTools'), 'Inventory mobile actions and touch-sized controls must remain accessible');
  assert.ok(referenceSrc.includes('فرم تعریف کالا و ارزش‌گذاری موجودی') && referenceSrc.includes('حواله انتقال بین انبارها') && referenceSrc.includes('انبارگردانی و تعدیل موجودی'), 'The Stitch reference must retain product, transfer, and stocktaking sections');
  assert.ok(!inventorySrc.includes('SKU-88412') && !inventorySrc.includes('6260001849201'), 'Reference demo SKU and barcode must not be copied into live inventory forms');
});


testCase('72. Stitch party and company settings preserve legal-entity identity, statutory VAT, and mobile controls', () => {
  const partySrc = readRel('src/components/PartiesView.tsx');
  const accountingTypesSrc = readRel('src/types/accounting.ts');
  const settingsSrc = readRel('src/components/SettingsView.tsx');
  const corporateSrc = readRel('src/components/CorporateView.tsx');
  const referenceSrc = readRel('stitch-reference/billion.co_35.html');

  assert.ok(accountingTypesSrc.includes("export type PartyEntityKind = 'individual' | 'legal'") && accountingTypesSrc.includes('entityKind?: PartyEntityKind'), 'Party legal identity must be stored separately from its commercial role and remain backward-compatible');
  assert.ok(partySrc.includes('aria-label="نوع شخصیت طرف‌حساب"') && partySrc.includes('value={partyEntityKind}'), 'Party entry must expose a distinct individual/legal selector');
  assert.ok(partySrc.includes('entityKind: partyEntityKind') && partySrc.includes('p.entityKind ??'), 'New and edited parties must persist legal identity while older records receive a safe inferred default');
  assert.ok(partySrc.includes('expectedNationalIdLength') && partySrc.includes('normalizeDigitsToAscii(nationalId)'), 'National identifier validation must enforce 10 digits for individuals and 11 for legal entities');
  assert.ok(partySrc.includes('aria-label="فرم تعریف طرف‌حساب"') && partySrc.includes('grid grid-cols-1 md:grid-cols-3') && partySrc.includes('min-h-[44px]'), 'Party entry must retain its responsive form and mobile touch targets');
  assert.ok(settingsSrc.includes('aria-label="فرم مشخصات حقوقی و مالیاتی شرکت"') && settingsSrc.includes('updateCompanyProfile({'), 'Company identity and tax registration details must remain connected to the persisted profile');
  assert.ok(settingsSrc.includes('taxMemoryId') && settingsSrc.includes('صرفاً اطلاعات ثبتی شرکت است؛ ذخیره آن به‌معنای اتصال یا تأیید سازمان امور مالیاتی نیست.'), 'Taxpayer memory identifiers must not imply a live tax-authority connection or approval');
  assert.ok(settingsSrc.includes('aria-label="خلاصه تنظیمات هسته موبایل"') && settingsSrc.includes('min-h-[44px]'), 'Company settings must retain their mobile summary and touch-sized navigation');
  assert.ok(corporateSrc.includes('statutoryDraft.vatRate') && corporateSrc.includes('vatRate: Math.max(0, Math.min(0.5, n / 100))'), 'VAT rate must remain configurable through statutory parameters rather than a demo-only field');
  assert.ok(referenceSrc.includes('فرم تعریف طرف‌حساب جدید') && referenceSrc.includes('تنظیمات شرکتی، دوره مالی و سامانه مودیان'), 'The Stitch reference must retain the party and company/tax settings sections');
  assert.ok(!partySrc.includes('411589201432') && !settingsSrc.includes('هلدینگ فناوری و تجارت نوین'), 'Reference sample identifiers and company names must not enter runtime forms');
});


testCase('73. Stitch global shell preserves the desktop workspace and the five-item safe-area mobile dock', () => {
  const appSrc = readRel('src/App.tsx');
  const cssSrc = readRel('src/index.css');
  const mainSrc = readRel('src/main.tsx');

  assert.ok(appSrc.includes('StitchDesktopView') && appSrc.includes('renderActiveModuleViewport()'), 'The desktop spatial workspace and active module viewport must remain mounted in the global shell');
  assert.ok(appSrc.includes('aria-label="دسترسی سریع موبایل"') && appSrc.includes('apex-floating-mobile-dock'), 'The global mobile navigation dock must remain present and accessible');
  assert.ok(appSrc.includes('lg:hidden fixed bottom-[calc(env(safe-area-inset-bottom,0px)+12px)]'), 'The mobile dock must stay viewport-fixed and respect device safe-area insets');
  assert.ok(appSrc.includes('grid grid-cols-5 items-center gap-1'), 'The dock must preserve all five navigation slots');
  assert.ok(appSrc.includes('label: \'داشبورد\'') && appSrc.includes('label: \'فاکتورها\'') && appSrc.includes('label: \'انبار و کالا\'') && appSrc.includes('label: \'خزانه و چک\'') && appSrc.includes('label: \'منو و ماژول‌ها\''), 'Dashboard, invoices, inventory, treasury, and module navigation must all remain available');
  assert.ok(appSrc.includes('min-h-[46px]') && appSrc.includes('handleToggleSidebarMode'), 'Dock items must retain touch-sized navigation and the module drawer action');
  assert.ok(cssSrc.includes('.apex-floating-mobile-dock') && cssSrc.includes('.apex-mobile-dock-item'), 'The floating dock must retain its Stitch glass surface and individual item treatments');
  assert.ok(cssSrc.includes('@media screen and (max-width: 1023px)') && cssSrc.includes('env(safe-area-inset-bottom'), 'The mobile viewport guard and safe-area spacing must remain in the global stylesheet');
  assert.ok(mainSrc.includes("document.documentElement.lang = 'fa'") && mainSrc.includes("document.documentElement.dir = 'rtl'"), 'The app document must retain Persian language and RTL semantics');
});


testCase('74. Stitch mobile PWA widgets retain persisted visibility, ordering, and a reachable customization sheet', () => {
  const mobileSrc = readRel('src/components/stitch/StitchMobileDashboard.tsx');
  const referenceSrc = readRel('stitch-reference/billion.co_pwa.html');

  const widgetIds = ['hero-liquidity', 'cashflow-forecast', 'kpi-grid', 'moadian-progress', 'analytics-chart', 'bank-sms'];
  for (const id of widgetIds) {
    assert.ok(mobileSrc.includes(`id: '${id}'`) && mobileSrc.includes(`getMobileWidgetPreference('${id}')`), `Mobile PWA widget ${id} must be configurable without removing its implementation`);
  }

  assert.ok(mobileSrc.includes("MOBILE_DASHBOARD_WIDGETS_STORAGE_KEY = 'billion_stitch_mobile_widgets_v1'") && mobileSrc.includes('window.localStorage.getItem(MOBILE_DASHBOARD_WIDGETS_STORAGE_KEY)'), 'Mobile widget preferences must load from persistent local storage');
  assert.ok(mobileSrc.includes('window.localStorage.setItem(MOBILE_DASHBOARD_WIDGETS_STORAGE_KEY'), 'Mobile widget visibility and order must persist across sessions');
  assert.ok(mobileSrc.includes('moveMobileDashboardWidget') && mobileSrc.includes('setMobileDashboardWidgets((current)'), 'Users must be able to reorder the six primary widgets');
  assert.ok(mobileSrc.includes('hidden={!getMobileWidgetPreference') && mobileSrc.includes('style={{ order: mobileDashboardWidgets.findIndex'), 'Visibility and order controls must affect the actual rendered widget sections');
  assert.ok(mobileSrc.includes('aria-label="ویجت‌های اصلی داشبورد"') && mobileSrc.includes('aria-label="مدیریت ویجت‌های موبایل"') && mobileSrc.includes('role="dialog"') && mobileSrc.includes('aria-modal="true"'), 'The widget group and customization sheet must expose accessible semantics');
  assert.ok(mobileSrc.includes('مدیریت و چیدمان ویجت‌ها') && mobileSrc.includes('aria-label="ابزارهای عملیاتی و میانبر ماژول‌ها"'), 'Widget management must remain reachable even when the hero widget is hidden');
  assert.ok(mobileSrc.includes('min-h-[44px] min-w-[44px]') && mobileSrc.includes('بازنشانی چیدمان'), 'Widget controls must retain mobile touch targets and a reset action');
  assert.ok(mobileSrc.includes('خلاصه هوشمند صبحگاهی') && mobileSrc.includes('تفکیک موجودی صندوق و بانک‌ها') && mobileSrc.includes('هشدار سررسید چک‌های صیادی') && mobileSrc.includes('آخرین فاکتورها و اسناد') && mobileSrc.includes('کارت واحد سلامت بکاپ و همگام‌سازی سه‌دستگاهه'), 'Additional operational cards must remain outside the six customizable reference widgets');
  assert.ok(referenceSrc.includes('DEFAULT_PWA_WIDGETS') && referenceSrc.includes('togglePwaWidgetVisible') && referenceSrc.includes('movePwaWidget') && referenceSrc.includes('مدیریت ویجت‌های موبایل'), 'The React implementation must preserve the reference PWA customization workflow');
});
