import { useCallback, useEffect, useState } from 'react';
import type { Transition, Variants } from 'framer-motion';

export type SmartFpsTier = 60 | 120;
export type AdaptivePerfTier = '120' | '60' | 'eco';
export type PerformancePreferenceMode = 'auto' | AdaptivePerfTier;
export type RenderQualityMode = 'max_performance' | 'balanced' | 'max_quality';

export const PERF_MODE_STORAGE_KEY = 'apex_perf_mode_v1';
export const RENDER_QUALITY_STORAGE_KEY = 'billion_render_quality_v1';
const PERF_MODE_EVENT = 'apex:perf-mode-change';
const RENDER_QUALITY_EVENT = 'billion:render-quality-change';

export interface HardwareCapabilityHint {
  cores: number;
  deviceMemoryGb: number | null;
  saveData: boolean;
  coarsePointer: boolean;
  prefersReducedMotion: boolean;
  suggestedTier: AdaptivePerfTier;
}

export interface AdaptivePerformanceState {
  preference: PerformancePreferenceMode;
  effectiveTier: AdaptivePerfTier;
  renderQuality: RenderQualityMode;
  measuredFps: number;
  hardwareHint: HardwareCapabilityHint;
  setPreference: (mode: PerformancePreferenceMode) => void;
  setRenderQuality: (mode: RenderQualityMode) => void;
}

export interface RenderQualityState {
  mode: RenderQualityMode;
  effectiveTier: AdaptivePerfTier;
  measuredFps: number;
  hardwareHint: HardwareCapabilityHint;
  setMode: (mode: RenderQualityMode) => void;
}

let cachedMeasuredFps = 60;
let cachedRuntimeTier: AdaptivePerfTier = '60';
let probeStarted = false;
let monitorStarted = false;
const fpsListeners = new Set<(tier: SmartFpsTier) => void>();
const adaptiveListeners = new Set<() => void>();

export function perfPreferenceToRenderQuality(
  preference: PerformancePreferenceMode
): RenderQualityMode {
  if (preference === 'eco') return 'max_performance';
  if (preference === '120') return 'max_quality';
  return 'balanced';
}

export function renderQualityToPerfPreference(
  mode: RenderQualityMode
): PerformancePreferenceMode {
  if (mode === 'max_performance') return 'eco';
  if (mode === 'max_quality') return '120';
  return 'auto';
}

export function detectHardwarePerfHint(): HardwareCapabilityHint {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      cores: 8,
      deviceMemoryGb: 8,
      saveData: false,
      coarsePointer: false,
      prefersReducedMotion: false,
      suggestedTier: '60',
    };
  }

  const cores =
    typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency > 0
      ? navigator.hardwareConcurrency
      : 8;
  const rawMemory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const deviceMemoryGb =
    typeof rawMemory === 'number' && Number.isFinite(rawMemory) ? rawMemory : null;
  const rawConn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  const saveData = Boolean(rawConn?.saveData);
  const coarsePointer = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  const prefersReducedMotion = Boolean(
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );

  let suggestedTier: AdaptivePerfTier = '120';
  if (
    prefersReducedMotion ||
    saveData ||
    cores <= 2 ||
    (deviceMemoryGb !== null && deviceMemoryGb <= 2)
  ) {
    suggestedTier = 'eco';
  } else if (coarsePointer || cores <= 6 || (deviceMemoryGb !== null && deviceMemoryGb <= 6)) {
    suggestedTier = '60';
  }

  return {
    cores,
    deviceMemoryGb,
    saveData,
    coarsePointer,
    prefersReducedMotion,
    suggestedTier,
  };
}

export function loadRenderQualityMode(): RenderQualityMode {
  if (typeof window === 'undefined') return 'balanced';
  try {
    const raw = window.localStorage.getItem(RENDER_QUALITY_STORAGE_KEY);
    if (raw === 'max_performance' || raw === 'balanced' || raw === 'max_quality') {
      return raw;
    }
    const legacyPerf = window.localStorage.getItem(PERF_MODE_STORAGE_KEY);
    if (legacyPerf === 'eco') return 'max_performance';
    if (legacyPerf === '120') return 'max_quality';
  } catch {
    // ignore storage errors
  }
  return 'balanced';
}

export function loadPerformancePreference(): PerformancePreferenceMode {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = window.localStorage.getItem(PERF_MODE_STORAGE_KEY);
    if (raw === '120' || raw === '60' || raw === 'eco' || raw === 'auto') {
      return raw;
    }
    const qualityRaw = window.localStorage.getItem(RENDER_QUALITY_STORAGE_KEY);
    if (qualityRaw === 'max_performance') return 'eco';
    if (qualityRaw === 'max_quality') return '120';
  } catch {
    // ignore storage errors
  }
  return 'auto';
}

export function resolveEffectivePerfTier(
  preference: PerformancePreferenceMode,
  hardwareHint: HardwareCapabilityHint,
  runtimeTier: AdaptivePerfTier
): AdaptivePerfTier {
  if (preference !== 'auto') return preference;
  // Combine static hardware capability ceiling with dynamic runtime frame pacing
  const rank: Record<AdaptivePerfTier, number> = { eco: 0, '60': 1, '120': 2 };
  return rank[runtimeTier] < rank[hardwareHint.suggestedTier]
    ? runtimeTier
    : hardwareHint.suggestedTier;
}

export function applyPerfTierToDom(
  preference: PerformancePreferenceMode = loadPerformancePreference(),
  explicitRenderQuality?: RenderQualityMode
): AdaptivePerfTier {
  const hint = detectHardwarePerfHint();
  const effective = resolveEffectivePerfTier(preference, hint, cachedRuntimeTier);
  const renderQuality =
    explicitRenderQuality ??
    (preference === 'eco'
      ? 'max_performance'
      : preference === '120'
        ? 'max_quality'
        : loadRenderQualityMode());

  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.dataset.perfTier = effective;
    root.dataset.fpsTier = effective === '120' ? '120' : '60';
    root.dataset.renderQuality = renderQuality;
    // Disable expensive SVG displacement filters so 60Hz & 120Hz stay locked at full frame rate
    root.dataset.glisseRefraction = 'off';
    root.style.setProperty('--lg-glass-bend', '0');
    root.style.setProperty('--lg-glass-dispersion', '0');

    // Per-tier motion duration tuning for tangible responsiveness differences
    if (effective === 'eco' || renderQuality === 'max_performance') {
      root.style.setProperty('--apex-module-duration', '0ms');
      root.style.setProperty('--apex-tab-duration', '0ms');
      root.style.setProperty('--apex-tab-pill-duration', '90ms');
    } else if (effective === '120' || renderQuality === 'max_quality') {
      root.style.setProperty('--apex-module-duration', '150ms');
      root.style.setProperty('--apex-tab-duration', '130ms');
      root.style.setProperty('--apex-tab-pill-duration', '160ms');
    } else {
      root.style.setProperty('--apex-module-duration', '140ms');
      root.style.setProperty('--apex-tab-duration', '120ms');
      root.style.setProperty('--apex-tab-pill-duration', '150ms');
    }
  }
  return effective;
}

export function savePerformancePreference(mode: PerformancePreferenceMode): void {
  const mappedQuality = perfPreferenceToRenderQuality(mode);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PERF_MODE_STORAGE_KEY, mode);
      window.localStorage.setItem(RENDER_QUALITY_STORAGE_KEY, mappedQuality);
    } catch {
      // ignore storage errors
    }
  }
  const effective = applyPerfTierToDom(mode, mappedQuality);
  const legacyTier: SmartFpsTier = effective === '120' ? 120 : 60;
  fpsListeners.forEach((cb) => cb(legacyTier));
  adaptiveListeners.forEach((cb) => cb());
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PERF_MODE_EVENT, { detail: mode }));
    window.dispatchEvent(new CustomEvent(RENDER_QUALITY_EVENT, { detail: mappedQuality }));
  }
}

export function saveRenderQualityMode(mode: RenderQualityMode): void {
  const mappedPref = renderQualityToPerfPreference(mode);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(RENDER_QUALITY_STORAGE_KEY, mode);
      window.localStorage.setItem(PERF_MODE_STORAGE_KEY, mappedPref);
    } catch {
      // ignore storage errors
    }
  }
  const effective = applyPerfTierToDom(mappedPref, mode);
  const legacyTier: SmartFpsTier = effective === '120' ? 120 : 60;
  fpsListeners.forEach((cb) => cb(legacyTier));
  adaptiveListeners.forEach((cb) => cb());
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(RENDER_QUALITY_EVENT, { detail: mode }));
    window.dispatchEvent(new CustomEvent(PERF_MODE_EVENT, { detail: mappedPref }));
  }
}

function notifyAll() {
  const tier = applyPerfTierToDom();
  const legacyTier: SmartFpsTier = tier === '120' ? 120 : 60;
  fpsListeners.forEach((cb) => cb(legacyTier));
  adaptiveListeners.forEach((cb) => cb());
}

/**
 * Lightweight, non-blocking refresh-rate + frame-budget detector.
 * - Starts from conservative hardware heuristics (never blindly assumes 120Hz before probing).
 * - Samples ~16 animation frames on startup and pauses cleanly when tab is hidden.
 * - Runs a sparse periodic 10-frame budget check (~every 12s while visible) and
 *   automatically downgrades `120 -> 60 -> eco` on sustained frame drops (and recovers cleanly).
 */
export function startSmartFpsProbe(): void {
  if (typeof window === 'undefined' || probeStarted) return;
  probeStarted = true;

  const hint = detectHardwarePerfHint();
  cachedRuntimeTier = hint.suggestedTier === '120' ? '60' : hint.suggestedTier;
  applyPerfTierToDom();

  if (hint.prefersReducedMotion || document.visibilityState === 'hidden') {
    notifyAll();
  }

  let frames = 0;
  let startTs = 0;
  let rafId = 0;
  let settled = false;

  const sampleBurst = (ts: number) => {
    if (document.visibilityState === 'hidden') {
      settled = true;
      notifyAll();
      return;
    }
    if (startTs === 0) {
      startTs = ts;
    } else {
      frames += 1;
    }

    if (frames >= 16) {
      settled = true;
      const elapsed = ts - startTs;
      const measuredFps = elapsed > 0 ? Math.round((frames * 1000) / elapsed) : 60;
      cachedMeasuredFps = Math.max(24, Math.min(240, measuredFps));
      const avgMs = elapsed / frames;

      if (hint.suggestedTier === 'eco' || avgMs > 24 || measuredFps < 46) {
        cachedRuntimeTier = 'eco';
      } else if (measuredFps >= 88 && hint.suggestedTier === '120') {
        cachedRuntimeTier = '120';
      } else {
        cachedRuntimeTier = '60';
      }
      notifyAll();
      startAdaptiveMonitor();
      return;
    }

    rafId = window.requestAnimationFrame(sampleBurst);
  };

  rafId = window.requestAnimationFrame(sampleBurst);

  window.setTimeout(() => {
    if (!settled) {
      window.cancelAnimationFrame(rafId);
      settled = true;
      cachedRuntimeTier = hint.suggestedTier === '120' ? '60' : hint.suggestedTier;
      notifyAll();
      startAdaptiveMonitor();
    }
  }, 1500);
}

function startAdaptiveMonitor(): void {
  if (typeof window === 'undefined' || monitorStarted) return;
  monitorStarted = true;

  const runWindowSample = () => {
    if (document.visibilityState === 'hidden') return;

    let count = 0;
    let lastTs = 0;
    const deltas: number[] = [];

    const tick = (ts: number) => {
      if (document.visibilityState === 'hidden') return;
      if (lastTs > 0) {
        deltas.push(ts - lastTs);
      }
      lastTs = ts;
      count += 1;
      if (count < 10) {
        window.requestAnimationFrame(tick);
        return;
      }
      if (deltas.length < 4) return;
      const sorted = [...deltas].sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)];
      const p90 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))];
      const estFps = median > 0 ? Math.round(1000 / median) : 60;
      cachedMeasuredFps = Math.max(20, Math.min(240, estFps));

      if (loadPerformancePreference() !== 'auto') {
        adaptiveListeners.forEach((cb) => cb());
        return;
      }

      const hint = detectHardwarePerfHint();
      let nextTier: AdaptivePerfTier = cachedRuntimeTier;
      if (median > 26 || p90 > 38) {
        nextTier = 'eco';
      } else if (median > 14.5 && cachedRuntimeTier === '120') {
        nextTier = '60';
      } else if (median <= 10.5 && p90 <= 14 && hint.suggestedTier === '120') {
        nextTier = '120';
      } else if (median <= 18 && p90 <= 24 && cachedRuntimeTier === 'eco' && hint.suggestedTier !== 'eco') {
        nextTier = '60';
      }

      if (nextTier !== cachedRuntimeTier) {
        cachedRuntimeTier = nextTier;
        notifyAll();
      } else {
        adaptiveListeners.forEach((cb) => cb());
      }
    };

    window.requestAnimationFrame(tick);
  };

  window.setInterval(runWindowSample, 12000);
}

/**
 * Full device-adaptive performance hook exposing effective tier (`120` | `60` | `eco`),
 * user override preference (`auto` | `120` | `60` | `eco`), and hardware metrics.
 */
export function useAdaptivePerformance(): AdaptivePerformanceState {
  const [preference, setPrefState] = useState<PerformancePreferenceMode>(loadPerformancePreference);
  const [renderQuality, setQualityState] = useState<RenderQualityMode>(loadRenderQualityMode);
  const [hardwareHint] = useState<HardwareCapabilityHint>(() => detectHardwarePerfHint());
  const [, setTick] = useState(0);

  useEffect(() => {
    startSmartFpsProbe();
    applyPerfTierToDom(preference, renderQuality);

    const onUpdate = () => setTick((t) => t + 1);
    const onPerfCustom = (e: Event) => {
      const next = (e as CustomEvent<PerformancePreferenceMode>).detail;
      if (next) {
        setPrefState(next);
        setQualityState(perfPreferenceToRenderQuality(next));
      }
      onUpdate();
    };
    const onQualityCustom = (e: Event) => {
      const next = (e as CustomEvent<RenderQualityMode>).detail;
      if (next) {
        setQualityState(next);
        setPrefState(renderQualityToPerfPreference(next));
      }
      onUpdate();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === PERF_MODE_STORAGE_KEY || e.key === RENDER_QUALITY_STORAGE_KEY) {
        const nextPref = loadPerformancePreference();
        const nextQuality = loadRenderQualityMode();
        setPrefState(nextPref);
        setQualityState(nextQuality);
        applyPerfTierToDom(nextPref, nextQuality);
        onUpdate();
      }
    };
    adaptiveListeners.add(onUpdate);
    window.addEventListener(PERF_MODE_EVENT, onPerfCustom);
    window.addEventListener(RENDER_QUALITY_EVENT, onQualityCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      adaptiveListeners.delete(onUpdate);
      window.removeEventListener(PERF_MODE_EVENT, onPerfCustom);
      window.removeEventListener(RENDER_QUALITY_EVENT, onQualityCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, [preference, renderQuality]);

  const setPreference = useCallback((mode: PerformancePreferenceMode) => {
    setPrefState(mode);
    setQualityState(perfPreferenceToRenderQuality(mode));
    savePerformancePreference(mode);
  }, []);

  const setRenderQuality = useCallback((mode: RenderQualityMode) => {
    setQualityState(mode);
    setPrefState(renderQualityToPerfPreference(mode));
    saveRenderQualityMode(mode);
  }, []);

  const effectiveTier = resolveEffectivePerfTier(preference, hardwareHint, cachedRuntimeTier);

  return {
    preference,
    effectiveTier,
    renderQuality,
    measuredFps: cachedMeasuredFps,
    hardwareHint,
    setPreference,
    setRenderQuality,
  };
}

/**
 * Convenience hook specifically for the device-persisted Render Quality / Render Rate setting
 * (`max_performance` | `balanced` | `max_quality`).
 */
export function useRenderQualityMode(): RenderQualityState {
  const { renderQuality, effectiveTier, measuredFps, hardwareHint, setRenderQuality } =
    useAdaptivePerformance();
  return {
    mode: renderQuality,
    effectiveTier,
    measuredFps,
    hardwareHint,
    setMode: setRenderQuality,
  };
}

/**
 * Framer Motion staggered container & card item variants for the Glassmorphic Bento Grid.
 * Automatically disables heavy stagger in reducedMotion or 'eco' performance tier, and keeps
 * 60/120Hz crisp and fast without stalling layout/compositing.
 */
export function buildBentoEntranceVariants(
  fpsTier: SmartFpsTier,
  reducedMotion = false,
  perfTier?: AdaptivePerfTier
): {
  container: Variants;
  item: Variants;
} {
  if (reducedMotion || perfTier === 'eco') {
    return {
      container: {
        hidden: { opacity: 1 },
        visible: { opacity: 1 },
      },
      item: {
        hidden: { opacity: 1, y: 0 },
        visible: { opacity: 1, y: 0, transition: { duration: 0.01 } },
      },
    };
  }

  const transition: Transition =
    fpsTier === 120
      ? {
          type: 'spring',
          stiffness: 440,
          damping: 29,
          mass: 0.72,
        }
      : {
          type: 'spring',
          stiffness: 400,
          damping: 28,
          mass: 0.76,
        };

  return {
    container: {
      hidden: { opacity: 1 },
      visible: {
        opacity: 1,
        transition: {
          staggerChildren: 0.034,
          delayChildren: 0.012,
        },
      },
    },
    item: {
      hidden: {
        opacity: 0,
        y: 12,
        scale: 0.982,
      },
      visible: {
        opacity: 1,
        y: 0,
        scale: 1,
        transition,
      },
    },
  };
}
