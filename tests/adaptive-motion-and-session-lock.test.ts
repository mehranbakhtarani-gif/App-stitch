import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildBentoEntranceVariants,
  HardwareCapabilityHint,
  resolveEffectivePerfTier,
} from '../src/lib/smartMotion';
import { shouldAnimateTableLayout } from '../src/lib/tableMotion';
import {
  clearSessionLockPin,
  configureSessionLockPin,
  hasConfiguredSessionPin,
  loadSessionLockConfig,
  SESSION_LOCK_STORAGE_KEY,
  setIdleLockMinutes,
  verifySessionLockPin,
} from '../src/lib/sessionLock';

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
const dispatchedEvents: string[] = [];

(globalThis as unknown as { window?: unknown }).window = {
  localStorage: memStorage,
  dispatchEvent: (ev: { type?: string }) => {
    if (ev?.type) dispatchedEvents.push(ev.type);
    return true;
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

let passed = 0;
function runCase(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

const makeHint = (tier: '120' | '60' | 'eco'): HardwareCapabilityHint => ({
  cores: tier === '120' ? 8 : tier === '60' ? 6 : 4,
  deviceMemoryGb: tier === '120' ? 8 : tier === '60' ? 6 : 4,
  saveData: tier === 'eco',
  coarsePointer: tier !== '120',
  prefersReducedMotion: tier === 'eco',
  suggestedTier: tier,
});

runCase('1. Adaptive perf tier resolves auto conservatively and honors explicit overrides', () => {
  assert.equal(resolveEffectivePerfTier('auto', makeHint('eco'), '120'), 'eco');
  assert.equal(resolveEffectivePerfTier('auto', makeHint('120'), '60'), '60');
  assert.equal(resolveEffectivePerfTier('auto', makeHint('120'), '120'), '120');
  assert.equal(resolveEffectivePerfTier('120', makeHint('eco'), 'eco'), '120');
  assert.equal(resolveEffectivePerfTier('eco', makeHint('120'), '120'), 'eco');
});

runCase('2. Bento & Table motion automatically bypass expensive animations on eco tier', () => {
  const ecoVariants = buildBentoEntranceVariants(120, false, 'eco');
  assert.deepEqual(ecoVariants.item.hidden, { opacity: 1, y: 0 });
  assert.equal(shouldAnimateTableLayout(12, 'eco'), false);
  assert.equal(shouldAnimateTableLayout(48, '60'), true);
  assert.equal(shouldAnimateTableLayout(49, '60'), false);
  assert.equal(shouldAnimateTableLayout(80, '120'), true);
  assert.equal(shouldAnimateTableLayout(81, '120'), false);
});

runCase('3. Session lock fails closed before PIN setup and stores salted SHA-256 only', () => {
  memStorage.removeItem(SESSION_LOCK_STORAGE_KEY);
  assert.equal(hasConfiguredSessionPin(), false);
  assert.equal(verifySessionLockPin('0000'), false);
  assert.equal(verifySessionLockPin(''), false);

  const tooShort = configureSessionLockPin('123');
  assert.equal(tooShort.ok, false);

  const created = configureSessionLockPin('4829');
  assert.equal(created.ok, true);
  assert.equal(hasConfiguredSessionPin(), true);

  const rawStored = memStorage.getItem(SESSION_LOCK_STORAGE_KEY) || '';
  assert.equal(rawStored.includes('4829'), false, 'Plaintext PIN must never be persisted');

  const cfg = loadSessionLockConfig();
  assert.ok(cfg.pinSaltHex && cfg.pinSaltHex.length >= 32);
  assert.ok(cfg.pinSha256Hex && /^[0-9a-f]{64}$/.test(cfg.pinSha256Hex));

  assert.equal(verifySessionLockPin('4829'), true);
  assert.equal(verifySessionLockPin('9999'), false);
});

runCase('4. Session lock PIN rotation and removal require current PIN verification', () => {
  const rotateNoCur = configureSessionLockPin('7351');
  assert.equal(rotateNoCur.ok, false);

  const rotateWrong = configureSessionLockPin('7351', '1111');
  assert.equal(rotateWrong.ok, false);
  assert.equal(verifySessionLockPin('4829'), true);

  const rotateOk = configureSessionLockPin('7351', '4829');
  assert.equal(rotateOk.ok, true);
  assert.equal(verifySessionLockPin('4829'), false);
  assert.equal(verifySessionLockPin('7351'), true);

  setIdleLockMinutes(5);
  assert.equal(loadSessionLockConfig().idleMinutes, 5);

  const clearWrong = clearSessionLockPin('0000');
  assert.equal(clearWrong.ok, false);

  const clearOk = clearSessionLockPin('7351');
  assert.equal(clearOk.ok, true);
  assert.equal(hasConfiguredSessionPin(), false);
  assert.equal(loadSessionLockConfig().idleMinutes, 5);
  assert.ok(dispatchedEvents.includes('apex:session-lock-config-changed'));
});

runCase('5. Core shell and modules use ScrollableSegmentedStrip + MobileQuickEntrySheet + live SessionLockModal', () => {
  const root = process.cwd();
  const appSource = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
  const dashboardSource = fs.readFileSync(path.join(root, 'src/components/DashboardView.tsx'), 'utf8');
  const invoicesSource = fs.readFileSync(path.join(root, 'src/components/InvoicesView.tsx'), 'utf8');
  assert.ok(appSource.includes('holoo_zen_table_mode_v1'));
  assert.ok(appSource.includes('SessionLockModal'), 'App.tsx must actively mount SessionLockModal');
  assert.ok(dashboardSource.includes('MobileQuickEntrySheet'), 'DashboardView.tsx must actively mount MobileQuickEntrySheet');
  assert.ok(invoicesSource.includes('MobileQuickEntrySheet'), 'InvoicesView.tsx must actively mount MobileQuickEntrySheet');

  assert.equal(fs.existsSync(path.join(root, 'src/components/QuickPosSheet.tsx')), false, 'Dead QuickPosSheet.tsx should remain removed');
  assert.ok(fs.existsSync(path.join(root, 'src/components/MobileQuickEntrySheet.tsx')));
  assert.ok(fs.existsSync(path.join(root, 'src/components/SessionLockModal.tsx')));
  assert.ok(fs.existsSync(path.join(root, 'src/lib/smartMotion.ts')));

  for (const rel of [
    'src/components/PartiesView.tsx',
    'src/components/AppearanceStudioPopover.tsx',
    'src/components/SmartGlobalSearch.tsx',
  ]) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.equal(src.includes('<SegmentedControl'), false, `${rel} must use ScrollableSegmentedStrip`);
  }

  const stripSrc = fs.readFileSync(path.join(root, 'src/components/ui/ScrollableSegmentedStrip.tsx'), 'utf8');
  assert.ok(stripSrc.includes('onPointerDownCapture'), 'ScrollableSegmentedStrip must guard against Glisse pointer capture on scroll');
  assert.ok(stripSrc.includes('onTouchMoveCapture'), 'ScrollableSegmentedStrip must guard against Glisse touchmove preventDefault');
  assert.ok(stripSrc.includes('.lg-tab[data-selected]'), 'ScrollableSegmentedStrip must match Glisse data-selected attr');

  const cssSrc = fs.readFileSync(path.join(root, 'src/index.css'), 'utf8');
  assert.ok(cssSrc.includes('.no-scrollbar'), 'index.css must define .no-scrollbar');
  assert.ok(cssSrc.includes('overflow-y: hidden !important'), 'index.css must suppress stray vertical scrollbar on .apex-hscroll-strip');
});

runCase('6. Glisse 1.0 component & --lg-* token upgrades are active across core views', () => {
  const root = process.cwd();
  const dashboardSrc = fs.readFileSync(path.join(root, 'src/components/DashboardView.tsx'), 'utf8');
  assert.ok(dashboardSrc.includes('StitchMobileDashboard'), 'DashboardView must mount the responsive mobile dashboard');
  assert.ok(dashboardSrc.includes('StitchDesktopView'), 'DashboardView must mount the desktop dashboard');

  const offlineBentoSrc = fs.readFileSync(
    path.join(root, 'src/components/dashboard/OfflineIntelligenceBentoSection.tsx'),
    'utf8'
  );
  assert.ok(offlineBentoSrc.includes('glass-panel'), 'OfflineIntelligenceBentoSection must use the shared glass-panel surface styling');

  const resetSrc = fs.readFileSync(path.join(root, 'src/components/SystemResetCenter.tsx'), 'utf8');
  assert.ok(
    resetSrc.includes('<Dialog') && resetSrc.includes('<Input') && resetSrc.includes('<Checkbox'),
    'SystemResetCenter must use Glisse Dialog, Input clearable, and Checkbox'
  );

  const quickEntrySrc = fs.readFileSync(path.join(root, 'src/components/MobileQuickEntrySheet.tsx'), 'utf8');
  assert.ok(
    quickEntrySrc.includes('QuickEntrySegmented') || quickEntrySrc.includes('DesignLawsPrimitives'),
    'MobileQuickEntrySheet must be active and wired to DesignLawsPrimitives'
  );

  const syncConflictSrc = fs.readFileSync(
    path.join(root, 'src/components/SyncConflictResolutionModal.tsx'),
    'utf8'
  );
  assert.ok(syncConflictSrc.includes('<RadioGroup'), 'SyncConflictResolutionModal must use Glisse RadioGroup');

  const themeSrc = fs.readFileSync(path.join(root, 'src/lib/uiThemeCustomizer.ts'), 'utf8');
  assert.ok(
    themeSrc.includes("'--lg-fill'") &&
      themeSrc.includes("'--lg-on'") &&
      themeSrc.includes("'--lg-destructive'") &&
      themeSrc.includes("'--lg-sidebar-selection'"),
    'uiThemeCustomizer must sync --lg-* tokens'
  );

  const studioSrc = fs.readFileSync(
    path.join(root, 'src/components/AppearanceStudioPopover.tsx'),
    'utf8'
  );
  assert.ok(
    studioSrc.includes("'--lg-blur'") &&
      studioSrc.includes("'--lg-rim-shine'") &&
      studioSrc.includes("'--lg-press-stretch'") &&
      studioSrc.includes("'--lg-corner-shape'"),
    'AppearanceStudioPopover must sync --lg-blur, --lg-rim-shine, --lg-press-stretch, and --lg-corner-shape'
  );
});

console.log(`\nAll ${passed} adaptive motion & session lock tests passed!`);
