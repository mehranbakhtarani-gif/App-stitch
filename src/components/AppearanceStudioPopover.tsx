import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from 'glisse';
import {
  BookOpen,
  Check,
  Cpu,
  Droplets,
  Eye,
  EyeOff,
  Gauge,
  Hash,
  Layers,
  Moon,
  Palette,
  Sparkles,
  Square,
  Sun,
  SunMedium,
  Type,
  Zap,
} from 'lucide-react';
import { toPersianDigits } from '../shared/format';
import { Z_LAYER } from '../lib/zIndex';
import {
  type PerformancePreferenceMode,
  type RenderQualityMode,
  useAdaptivePerformance,
} from '../lib/smartMotion';
import ScrollableSegmentedStrip from './ui/ScrollableSegmentedStrip';
import { SmoothSlider } from './ui/SmoothSlider';
import { SmoothSwitch } from './ui/SmoothSwitch';
import {
  applyUiThemeToDocument,
  DEFAULT_UI_THEME,
  resetUiThemeStorage,
} from '../lib/uiThemeCustomizer';
import { AnimatePresence, motion } from 'framer-motion';
import {
  MODAL_SPRING_TRANSITION,
  MODAL_TOP_ANIMATE,
  MODAL_TOP_EXIT,
  MODAL_TOP_INITIAL,
} from '../lib/modalMotion';
import { UxMotionPrinciplesLabModal } from './ui/UxPhysicsPrimitives';

export type AppearancePalette = 'indigo' | 'navy' | 'emerald' | 'oled';
export type AppearanceTextScale = 'sm' | 'md' | 'lg';
export type AppearanceGlassDepth = 'solid' | 'soft' | 'deep';
export type AppearanceCornerStyle = 'rounded' | 'sharp';

export interface AppearancePreferences {
  palette: AppearancePalette;
  textScale: AppearanceTextScale;
  glowIntensity: number; // 0 (disabled) to 100 (prominent)
  backdropBlurPx: number; // 0 to 48 (CSS backdrop-filter blur px)
  glassDepth: AppearanceGlassDepth;
  highContrastNumerals: boolean;
  cornerStyle: AppearanceCornerStyle;
  reducedMotion: boolean;
}

const APPEARANCE_KEY = 'apex_appearance_studio_v1';
const APPEARANCE_EVENT = 'apex:appearance-studio-change';
const PRIVACY_KEY = 'apex_privacy_blur_v1';
const PRIVACY_EVENT = 'apex:privacy-blur-change';

const DEFAULT_APPEARANCE: AppearancePreferences = {
  palette: 'indigo',
  textScale: 'md',
  glowIntensity: 75,
  backdropBlurPx: 24,
  glassDepth: 'soft',
  highContrastNumerals: false,
  cornerStyle: 'rounded',
  reducedMotion: false,
};

export function loadAppearancePreferences(): AppearancePreferences {
  if (typeof window === 'undefined') return DEFAULT_APPEARANCE;
  try {
    const raw = window.localStorage.getItem(APPEARANCE_KEY);
    if (!raw) return DEFAULT_APPEARANCE;
    const parsed = JSON.parse(raw) as Partial<AppearancePreferences>;
    const palette: AppearancePalette =
      parsed.palette === 'navy' ||
      parsed.palette === 'emerald' ||
      parsed.palette === 'oled' ||
      parsed.palette === 'indigo'
        ? parsed.palette
        : 'indigo';
    const textScale: AppearanceTextScale =
      parsed.textScale === 'sm' || parsed.textScale === 'md' || parsed.textScale === 'lg'
        ? parsed.textScale
        : 'md';
    const rawGlow =
      typeof parsed.glowIntensity === 'number' && Number.isFinite(parsed.glowIntensity)
        ? Math.max(0, Math.min(100, Math.round(parsed.glowIntensity)))
        : DEFAULT_APPEARANCE.glowIntensity;
    const rawBlur =
      typeof parsed.backdropBlurPx === 'number' && Number.isFinite(parsed.backdropBlurPx)
        ? Math.max(0, Math.min(48, Math.round(parsed.backdropBlurPx)))
        : DEFAULT_APPEARANCE.backdropBlurPx;
    const glassDepth: AppearanceGlassDepth =
      parsed.glassDepth === 'solid' || parsed.glassDepth === 'soft' || parsed.glassDepth === 'deep'
        ? parsed.glassDepth
        : 'soft';
    const cornerStyle: AppearanceCornerStyle =
      parsed.cornerStyle === 'sharp' || parsed.cornerStyle === 'rounded'
        ? parsed.cornerStyle
        : 'rounded';

    return {
      palette,
      textScale,
      glowIntensity: rawGlow,
      backdropBlurPx: rawBlur,
      glassDepth,
      highContrastNumerals: Boolean(parsed.highContrastNumerals),
      cornerStyle,
      reducedMotion: Boolean(parsed.reducedMotion),
    };
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

function computeTierScaledBlur(rawBlurPx: number, perfTier: string): {
  chromeBlur: number;
  cardBlur: number;
} {
  const clamped = Math.max(0, Math.min(48, Math.round(rawBlurPx)));
  if (clamped === 0 || perfTier === 'eco') {
    return { chromeBlur: 0, cardBlur: 0 };
  }
  if (perfTier === '120') {
    const chromeBlur = Math.max(2, Math.round((clamped / 48) * 20));
    const cardBlur = Math.max(2, Math.round((clamped / 48) * 10));
    return { chromeBlur, cardBlur };
  }
  const chromeBlur = Math.max(2, Math.round((clamped / 48) * 16));
  const cardBlur = Math.max(2, Math.round((clamped / 48) * 8));
  return { chromeBlur, cardBlur };
}

export function applyAppearanceToDom(prefs: AppearancePreferences): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.palette = prefs.palette;
  root.dataset.textScale = prefs.textScale;
  const clamped = Math.max(0, Math.min(100, Math.round(prefs.glowIntensity)));
  root.style.setProperty('--apex-glow-intensity', (clamped / 100).toFixed(2));
  root.dataset.glowDisabled = clamped === 0 ? 'true' : 'false';

  const clampedBlur = Math.max(
    0,
    Math.min(48, Math.round(prefs.backdropBlurPx ?? DEFAULT_APPEARANCE.backdropBlurPx))
  );
  const effectivePerfTier = root.dataset.perfTier || '60';
  const disableBlur =
    prefs.glassDepth === 'solid' || clampedBlur === 0 || effectivePerfTier === 'eco';
  const { chromeBlur, cardBlur } = disableBlur
    ? { chromeBlur: 0, cardBlur: 0 }
    : computeTierScaledBlur(clampedBlur, effectivePerfTier);

  root.style.setProperty('--apex-backdrop-blur', `${chromeBlur}px`);
  root.style.setProperty('--apex-backdrop-blur-strip', `${Math.max(0, Math.round(chromeBlur * 0.85))}px`);
  root.style.setProperty('--apex-backdrop-blur-popover', `${Math.max(0, Math.round(chromeBlur * 0.9))}px`);
  root.style.setProperty('--apex-backdrop-blur-card', `${cardBlur}px`);
  root.dataset.backdropBlur = String(clampedBlur);
  root.dataset.blurDisabled = disableBlur ? 'true' : 'false';

  // Keep heavy SVG displacement refraction off across all perf tiers for zero frame drops
  root.dataset.glisseRefraction = 'off';
  root.style.setProperty('--lg-glass-bend', '0');
  root.style.setProperty('--lg-glass-dispersion', '0');
  root.style.setProperty('--lg-blur', disableBlur ? '0px' : `${chromeBlur}px`);
  root.style.setProperty(
    '--lg-rim-shine',
    disableBlur ? '0' : (0.16 + (clamped / 100) * 0.48).toFixed(2)
  );
  root.style.setProperty(
    '--lg-press-stretch',
    prefs.reducedMotion || effectivePerfTier === 'eco' ? 'none' : 'normal'
  );
  root.style.setProperty('--lg-corner-shape', prefs.cornerStyle === 'sharp' ? 'round' : 'squircle');

  root.dataset.glassDepth = prefs.glassDepth;
  root.dataset.numeralsFocus = prefs.highContrastNumerals ? 'on' : 'off';
  root.dataset.cornerStyle = prefs.cornerStyle;
  root.dataset.reduceMotion = prefs.reducedMotion ? 'on' : 'off';
}

export function saveAppearancePreferences(prefs: AppearancePreferences): void {
  applyAppearanceToDom(prefs);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(APPEARANCE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(APPEARANCE_EVENT, { detail: prefs }));
}

export function useAppearancePreferences(): [
  AppearancePreferences,
  (patch: Partial<AppearancePreferences>) => void
] {
  const [prefs, setPrefs] = useState<AppearancePreferences>(loadAppearancePreferences);

  useEffect(() => {
    applyAppearanceToDom(prefs);
  }, [prefs]);

  useEffect(() => {
    const onCustom = (e: Event) => {
      const next = (e as CustomEvent<AppearancePreferences>).detail;
      if (next) setPrefs(next);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === APPEARANCE_KEY) {
        const next = loadAppearancePreferences();
        applyAppearanceToDom(next);
        setPrefs(next);
      }
    };
    window.addEventListener(APPEARANCE_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(APPEARANCE_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const update = useCallback((patch: Partial<AppearancePreferences>) => {
    const next = { ...loadAppearancePreferences(), ...patch };
    setPrefs(next);
    saveAppearancePreferences(next);
  }, []);

  return [prefs, update];
}

// ============================================================================
// PRIVACY BLUR MODE (Alt+H)
// ============================================================================

export function loadPrivacyBlur(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(PRIVACY_KEY) === 'on';
  } catch {
    return false;
  }
}

export function applyPrivacyBlurToDom(enabled: boolean): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.privacyBlur = enabled ? 'on' : 'off';
}

export function usePrivacyBlurMode(): {
  privacyBlur: boolean;
  setPrivacyBlur: (next: boolean) => void;
  togglePrivacyBlur: () => boolean;
} {
  const [privacyBlur, setPrivacyBlurState] = useState<boolean>(loadPrivacyBlur);

  useEffect(() => {
    applyPrivacyBlurToDom(privacyBlur);
  }, [privacyBlur]);

  useEffect(() => {
    const onCustom = (e: Event) => {
      const next = Boolean((e as CustomEvent<boolean>).detail);
      setPrivacyBlurState(next);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === PRIVACY_KEY) {
        const next = loadPrivacyBlur();
        applyPrivacyBlurToDom(next);
        setPrivacyBlurState(next);
      }
    };
    window.addEventListener(PRIVACY_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(PRIVACY_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setPrivacyBlur = useCallback((next: boolean) => {
    setPrivacyBlurState(next);
    applyPrivacyBlurToDom(next);
    try {
      window.localStorage.setItem(PRIVACY_KEY, next ? 'on' : 'off');
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new CustomEvent(PRIVACY_EVENT, { detail: next }));
  }, []);

  const togglePrivacyBlur = useCallback(() => {
    const next = !loadPrivacyBlur();
    setPrivacyBlur(next);
    return next;
  }, [setPrivacyBlur]);

  return { privacyBlur, setPrivacyBlur, togglePrivacyBlur };
}

// ============================================================================
// UI POPOVER: APPEARANCE STUDIO (GLISSE LIQUID GLASS CONTROLS)
// ============================================================================

const PALETTE_OPTIONS: Array<{
  id: AppearancePalette;
  label: string;
  desc: string;
  swatch: string;
  ring: string;
}> = [
  {
    id: 'indigo',
    label: 'نیلی کلاسیک',
    desc: 'تعادل مدرن و آرام',
    swatch: 'from-indigo-500 to-teal-500',
    ring: 'ring-indigo-500/40',
  },
  {
    id: 'navy',
    label: 'سرمه‌ای بانکی',
    desc: 'وقار رسمی سازمانی',
    swatch: 'from-blue-700 to-slate-800',
    ring: 'ring-blue-600/40',
  },
  {
    id: 'emerald',
    label: 'زمردی مالی',
    desc: 'تمرکز سبز و شفاف',
    swatch: 'from-emerald-600 to-teal-700',
    ring: 'ring-emerald-600/40',
  },
  {
    id: 'oled',
    label: 'کنتراست OLED',
    desc: 'مشکی مطلق در شب',
    swatch: 'from-zinc-950 via-slate-900 to-indigo-600',
    ring: 'ring-slate-500/50',
  },
];

export const AppearanceStudioPopover: React.FC<{
  onSwitchToDark?: () => void;
  themeMode?: 'dark' | 'light' | 'paper';
  onSelectThemeMode?: (mode: 'dark' | 'light' | 'paper') => void;
  onOpenAdvancedTheme?: () => void;
  open?: boolean;
  onOpenChange?: (next: boolean) => void;
}> = ({
  onSwitchToDark,
  themeMode,
  onSelectThemeMode,
  onOpenAdvancedTheme,
  open: controlledOpen,
  onOpenChange,
}) => {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const [showUxPhysicsLab, setShowUxPhysicsLab] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;
  const setOpen = useCallback(
    (nextOrUpdater: boolean | ((prev: boolean) => boolean)) => {
      const nextValue =
        typeof nextOrUpdater === 'function' ? nextOrUpdater(open) : nextOrUpdater;
      if (!isControlled) {
        setUncontrolledOpen(nextValue);
      }
      onOpenChange?.(nextValue);
    },
    [isControlled, onOpenChange, open]
  );

  const [prefs, updatePrefs] = useAppearancePreferences();
  const { privacyBlur, togglePrivacyBlur } = usePrivacyBlurMode();
  const adaptivePerf = useAdaptivePerformance();
  const rootRef = useRef<HTMLDivElement>(null);
  const glowLabelRef = useRef<HTMLSpanElement>(null);
  const blurLabelRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    applyAppearanceToDom(prefs);
  }, [prefs, adaptivePerf.effectiveTier, adaptivePerf.preference, adaptivePerf.renderQuality]);

  useEffect(() => {
    const onGlobalClose = () => setOpen(false);
    window.addEventListener('apex:close-topbar-popovers', onGlobalClose);
    return () => window.removeEventListener('apex:close-topbar-popovers', onGlobalClose);
  }, [setOpen]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, setOpen]);

  const isCustomized =
    prefs.palette !== 'indigo' ||
    prefs.textScale !== 'md' ||
    prefs.glowIntensity !== 75 ||
    prefs.backdropBlurPx !== DEFAULT_APPEARANCE.backdropBlurPx ||
    prefs.glassDepth !== 'soft' ||
    prefs.highContrastNumerals ||
    prefs.cornerStyle !== 'rounded' ||
    prefs.reducedMotion;

  return (
    <div ref={rootRef} className="relative flex items-center gap-1.5">
      {/* Only surface Privacy Blur chip in the top bar when actively enabled so user always knows amounts are hidden */}
      {privacyBlur && (
        <Button
          type="button"
          size="md"
          variant="glass"
          tint="#d97706"
          icon={<EyeOff />}
          onClick={() => togglePrivacyBlur()}
          title="حالت حریم خصوصی فعال است — کلیک یا Alt+H برای نمایش مبالغ"
          aria-label="غیرفعال‌سازی حالت حریم خصوصی مبالغ"
          aria-pressed={true}
          className="!rounded-full"
        >
          <span className="hidden xl:inline text-xs font-semibold">مخفی</span>
        </Button>
      )}

      {/* Single Uniform Glisse Appearance Studio Trigger */}
      <Button
        type="button"
        size="md"
        variant="glass"
        tint={open || isCustomized ? 'var(--lg-fill)' : undefined}
        icon={<Palette />}
        onClick={() => setOpen((p) => !p)}
        title="استودیو ظاهر، پوسته نمایش (روشن/تاریک/کاغذی) و حالت حریم خصوصی (Alt+H)"
        aria-label="استودیو ظاهر و پوسته نمایش"
        aria-expanded={open}
        className="!rounded-full"
      />

      <AnimatePresence>
        {open && (
          <motion.div
            initial={MODAL_TOP_INITIAL}
            animate={MODAL_TOP_ANIMATE}
            exit={MODAL_TOP_EXIT}
            transition={MODAL_SPRING_TRANSITION}
            role="dialog"
            aria-label="تنظیمات ظاهر و خوانایی"
            className={`fixed inset-x-3 top-[calc(env(safe-area-inset-top)+4rem)] sm:top-full sm:inset-x-auto sm:left-0 sm:absolute sm:mt-2 sm:w-[376px] max-h-[calc(100dvh-10.5rem)] sm:max-h-[82dvh] overflow-y-auto rounded-3xl apex-glass-popover p-4 ${Z_LAYER.popoverSurface} text-right space-y-3.5`}
          >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/60 dark:border-white/[0.08]">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#3B66F5] dark:text-[#6087FF] shrink-0" />
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                استودیو ظاهر و نرخ رندر
              </span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="glass"
              onClick={() => {
                updatePrefs(DEFAULT_APPEARANCE);
                resetUiThemeStorage();
                applyUiThemeToDocument(DEFAULT_UI_THEME);
              }}
            >
              بازنشانی
            </Button>
          </div>

          {/* 3-Mode Theme Switch (Light / Dark / Warm Accounting Paper) */}
          {themeMode && onSelectThemeMode && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                حالت پوسته صفحه
              </div>
              <ScrollableSegmentedStrip
                size="sm"
                aria-label="حالت پوسته صفحه"
                value={themeMode}
                tabWidth="106px"
                onValueChange={(val) => {
                  if (val === 'light' || val === 'dark' || val === 'paper') {
                    if (val !== 'dark' && prefs.palette === 'oled') {
                      updatePrefs({ palette: 'indigo' });
                    }
                    onSelectThemeMode(val);
                  }
                }}
                items={[
                  {
                    value: 'paper',
                    label: (
                      <span dir="rtl" className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold">
                        <BookOpen className="w-3.5 h-3.5 shrink-0" />
                        <span>کاغذی</span>
                      </span>
                    ),
                  },
                  {
                    value: 'dark',
                    label: (
                      <span dir="rtl" className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold">
                        <Moon className="w-3.5 h-3.5 shrink-0" />
                        <span>تاریک</span>
                      </span>
                    ),
                  },
                  {
                    value: 'light',
                    label: (
                      <span dir="rtl" className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold">
                        <Sun className="w-3.5 h-3.5 shrink-0" />
                        <span>روشن</span>
                      </span>
                    ),
                  },
                ]}
              />
            </div>
          )}

          {/* Privacy Blur Quick Toggle (Alt+H) */}
          <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl border border-slate-200/70 dark:border-white/[0.08] bg-white/45 dark:bg-white/[0.04]">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
              {privacyBlur ? (
                <EyeOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              ) : (
                <Eye className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
              )}
              <span>مخفی‌سازی مبالغ (Alt+H)</span>
            </span>
            <SmoothSwitch
              size="sm"
              tone="amber"
              checked={privacyBlur}
              onCheckedChange={() => togglePrivacyBlur()}
              aria-label="حالت حریم خصوصی و مخفی‌سازی مبالغ مالی"
            />
          </div>

          {/* Palette Picker */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              پالت رنگی تخصصی
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {PALETTE_OPTIONS.map((opt) => {
                const active = prefs.palette === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      resetUiThemeStorage();
                      applyUiThemeToDocument(DEFAULT_UI_THEME);
                      updatePrefs({ palette: opt.id });
                      if (opt.id === 'oled' && onSwitchToDark) {
                        onSwitchToDark();
                      }
                    }}
                    className={`p-2 rounded-2xl border text-right transition-all cursor-pointer ${
                      active
                        ? `border-indigo-500 bg-indigo-500/12 dark:bg-indigo-500/18 ring-2 ${opt.ring}`
                        : 'border-slate-200/70 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20 bg-white/40 dark:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5 mb-1">
                      <span
                        className={`w-6 h-3 rounded-md bg-gradient-to-l ${opt.swatch} shadow-inner`}
                      />
                      {active && (
                        <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      )}
                    </div>
                    <div className="text-[11.5px] font-bold text-slate-900 dark:text-slate-100">
                      {opt.label}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Option 1: Glass Blur & Opacity Depth */}
          <div className="pt-2 border-t border-slate-200/60 dark:border-white/[0.08] space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <Layers className="w-3.5 h-3.5" />
              <span>عمق شیشه و شکست نور (Liquid Glass)</span>
            </div>
            <ScrollableSegmentedStrip
              size="sm"
              aria-label="عمق شفافیت شیشه‌ای کارت‌ها"
              value={prefs.glassDepth}
              tabWidth="106px"
              onValueChange={(val) => {
                if (val === 'solid' || val === 'soft' || val === 'deep') {
                  updatePrefs({ glassDepth: val });
                }
              }}
              items={[
                { value: 'deep', label: <span dir="rtl" className="text-[11.5px] font-semibold">عمیق</span> },
                { value: 'soft', label: <span dir="rtl" className="text-[11.5px] font-semibold">ملایم</span> },
                { value: 'solid', label: <span dir="rtl" className="text-[11.5px] font-semibold">مات</span> },
              ]}
            />
          </div>

          {/* Glow Intensity SmoothSlider */}
          <div className="pt-2 border-t border-slate-200/60 dark:border-white/[0.08] space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <SunMedium className="w-3.5 h-3.5 text-[#3B66F5] dark:text-[#6087FF] shrink-0" />
                <span>شدت نور هوشمند کارت‌ها</span>
              </div>
              <span
                ref={glowLabelRef}
                className="text-[11px] font-code tabular-nums font-bold text-[#3B66F5] dark:text-[#6087FF] apex-privacy-unblur"
              >
                {prefs.glowIntensity === 0
                  ? 'خاموش'
                  : `${toPersianDigits(prefs.glowIntensity)}٪`}
              </span>
            </div>

            <div className="px-1">
              <SmoothSlider
                min={0}
                max={100}
                step={5}
                tone="indigo"
                value={prefs.glowIntensity}
                aria-label="شدت نور هوشمند کارت‌های داشبورد"
                onImmediateFrame={(val) => {
                  if (glowLabelRef.current) {
                    glowLabelRef.current.textContent =
                      val === 0 ? 'خاموش' : `${toPersianDigits(val)}٪`;
                  }
                  document.documentElement.style.setProperty(
                    '--apex-glow-intensity',
                    (val / 100).toFixed(2)
                  );
                }}
                onCommit={(nextVal) => updatePrefs({ glowIntensity: nextVal })}
              />
            </div>
          </div>

          {/* Backdrop-Filter Blur Intensity SmoothSlider */}
          <div className="pt-2 border-t border-slate-200/60 dark:border-white/[0.08] space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <Droplets className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                <span>شدت تاری پس‌زمینه (Blur)</span>
              </div>
              <span
                ref={blurLabelRef}
                className="text-[11px] font-code tabular-nums font-bold text-teal-700 dark:text-teal-400 apex-privacy-unblur"
              >
                {prefs.glassDepth === 'solid' || prefs.backdropBlurPx === 0
                  ? 'خاموش'
                  : `${toPersianDigits(prefs.backdropBlurPx)} px`}
              </span>
            </div>

            <div className="px-1">
              <SmoothSlider
                min={0}
                max={48}
                step={2}
                tone="teal"
                value={prefs.backdropBlurPx}
                aria-label="شدت تاری پس‌زمینه شیشه‌ای"
                onImmediateFrame={(val) => {
                  if (blurLabelRef.current) {
                    blurLabelRef.current.textContent =
                      val === 0 ? 'خاموش' : `${toPersianDigits(val)} px`;
                  }
                  const root = document.documentElement;
                  const perfTier = root.dataset.perfTier || '60';
                  const disableBlur = val === 0 || perfTier === 'eco';
                  const { chromeBlur, cardBlur } = disableBlur
                    ? { chromeBlur: 0, cardBlur: 0 }
                    : computeTierScaledBlur(val, perfTier);
                  root.style.setProperty('--apex-backdrop-blur', `${chromeBlur}px`);
                  root.style.setProperty('--apex-backdrop-blur-strip', `${Math.max(0, Math.round(chromeBlur * 0.85))}px`);
                  root.style.setProperty('--apex-backdrop-blur-popover', `${Math.max(0, Math.round(chromeBlur * 0.9))}px`);
                  root.style.setProperty('--apex-backdrop-blur-card', `${cardBlur}px`);
                  root.style.setProperty('--lg-blur', disableBlur ? '0px' : `${chromeBlur}px`);
                }}
                onCommit={(nextBlur) => {
                  updatePrefs({
                    backdropBlurPx: nextBlur,
                    ...(nextBlur > 0 && prefs.glassDepth === 'solid' ? { glassDepth: 'soft' } : {}),
                  });
                }}
              />
            </div>
            {prefs.glassDepth === 'solid' && (
              <div className="text-[10px] text-amber-700 dark:text-amber-300">
                در حالت مات، شکست نور و تاری غیرفعال است؛ با حرکت اسلایدر به حالت شیشه‌ای برمی‌گردد.
              </div>
            )}
          </div>

          {/* Render Rate / Render Quality Mode (Persisted per Device) */}
          <div className="pt-2 border-t border-slate-200/60 dark:border-white/[0.08] grid grid-cols-1 gap-2.5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Gauge className="w-3.5 h-3.5 text-[#3B66F5] dark:text-[#6087FF]" />
                  <span>تنظیم نرخ رندر دستگاه</span>
                </span>
                <span className="font-code text-[10px] text-slate-500 dark:text-slate-400">
                  ذخیره روی این دستگاه
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    {
                      id: 'max_performance' as RenderQualityMode,
                      title: 'بیشینه کارایی',
                      desc: 'سیستم‌های ضعیف · بدون لگ',
                    },
                    {
                      id: 'max_quality' as RenderQualityMode,
                      title: 'کیفیت حداکثری',
                      desc: 'سیستم‌های قدرتمند · ۱۲۰Hz',
                    },
                  ] as const
                ).map((item) => {
                  const active = adaptivePerf.renderQuality === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => adaptivePerf.setRenderQuality(item.id)}
                      className={`p-2.5 rounded-xl border text-right transition-colors cursor-pointer ${
                        active
                          ? 'border-[#3B66F5] bg-[#3B66F5]/10 dark:bg-[#3B66F5]/20 text-slate-900 dark:text-white'
                          : 'border-slate-200/80 dark:border-white/[0.08] bg-white/50 dark:bg-white/[0.03] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11.5px] font-bold">{item.title}</span>
                        {active && (
                          <Check className="w-3.5 h-3.5 text-[#3B66F5] dark:text-[#6087FF] shrink-0" />
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {item.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span>نرخ فریم تطبیقی</span>
                </span>
                <span className="font-code text-[10px] text-teal-700 dark:text-teal-300 tabular-nums">
                  {adaptivePerf.preference === 'eco'
                    ? 'بیشینه کارایی · بدون Blur'
                    : adaptivePerf.preference === '120'
                      ? 'کیفیت حداکثری · ۱۲۰Hz'
                      : adaptivePerf.preference === '60'
                        ? '۶۰Hz پایدار · بهینه'
                        : `هوشمند (${toPersianDigits(adaptivePerf.measuredFps)}Hz)`}
                </span>
              </div>
              <ScrollableSegmentedStrip
                size="sm"
                aria-label="عملکرد و نرخ فریم دستگاه"
                value={adaptivePerf.preference}
                tabWidth="84px"
                onValueChange={(val) => {
                  if (val === 'auto' || val === '120' || val === '60' || val === 'eco') {
                    adaptivePerf.setPreference(val as PerformancePreferenceMode);
                  }
                }}
                items={[
                  { value: 'eco', label: <span dir="rtl" className="text-[11px] font-semibold">کارایی</span> },
                  { value: '60', label: <span dir="rtl" className="text-[11px] font-semibold">۶۰Hz</span> },
                  { value: '120', label: <span dir="rtl" className="text-[11px] font-semibold">۱۲۰Hz</span> },
                  { value: 'auto', label: <span dir="rtl" className="text-[11px] font-semibold">هوشمند</span> },
                ]}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <Type className="w-3.5 h-3.5" />
                <span>مقیاس خوانایی فونت</span>
              </div>
              <ScrollableSegmentedStrip
                size="sm"
                aria-label="مقیاس خوانایی فونت"
                value={prefs.textScale}
                tabWidth="106px"
                onValueChange={(val) => {
                  if (val === 'sm' || val === 'md' || val === 'lg') {
                    updatePrefs({ textScale: val });
                  }
                }}
                items={[
                  { value: 'lg', label: <span dir="rtl" className="text-[11px] font-semibold">درشت ۱۱۲٪</span> },
                  { value: 'md', label: <span dir="rtl" className="text-[11px] font-semibold">استاندارد</span> },
                  { value: 'sm', label: <span dir="rtl" className="text-[11px] font-semibold">فشرده ۹۰٪</span> },
                ]}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <Square className="w-3.5 h-3.5" />
                <span>شعاع گوشه‌ها</span>
              </div>
              <ScrollableSegmentedStrip
                size="sm"
                aria-label="شعاع گوشه‌های پنجره‌ها"
                value={prefs.cornerStyle}
                tabWidth="156px"
                onValueChange={(val) => {
                  if (val === 'rounded' || val === 'sharp') {
                    updatePrefs({ cornerStyle: val });
                  }
                }}
                items={[
                  { value: 'sharp', label: <span dir="rtl" className="text-[11px] font-semibold">تیز اداری</span> },
                  { value: 'rounded', label: <span dir="rtl" className="text-[11px] font-semibold">گرد مدرن</span> },
                ]}
              />
            </div>
          </div>

          {/* Toggles: High-Contrast Numerals & Reduce Motion */}
          <div className="pt-2 border-t border-slate-200/60 dark:border-white/[0.08] space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-start gap-2 min-w-0">
                <Hash className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[11.5px] font-bold text-slate-900 dark:text-white">
                    تمرکز تایپوگرافی اعداد
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    پررنگ‌تر و خواناتر کردن ارقام و جداکننده‌های سه‌رقمی
                  </div>
                </div>
              </div>
              <SmoothSwitch
                size="sm"
                tone="teal"
                checked={prefs.highContrastNumerals}
                onCheckedChange={(checked) => updatePrefs({ highContrastNumerals: checked })}
                aria-label="تمرکز تایپوگرافی اعداد"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-start gap-2 min-w-0">
                <Zap className="w-3.5 h-3.5 text-[#3B66F5] dark:text-[#6087FF] mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[11.5px] font-bold text-slate-900 dark:text-white">
                    حالت سرعت آنی (حذف انیمیشن)
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    نمایش بدون تأخیر فرم‌ها هنگام ثبت پی‌درپی اسناد
                  </div>
                </div>
              </div>
              <SmoothSwitch
                size="sm"
                tone="indigo"
                checked={prefs.reducedMotion}
                onCheckedChange={(checked) => updatePrefs({ reducedMotion: checked })}
                aria-label="حالت سرعت آنی و حذف انیمیشن"
              />
            </div>

            <div className="pt-2 border-t border-slate-200/60 dark:border-white/[0.08] space-y-1.5">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setShowUxPhysicsLab(true);
                }}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-emerald-200/80 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/35 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/60 transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Zap className="w-3.5 h-3.5 shrink-0" />
                  <span>آزمایشگاه زنده ۱۹ اصل حرکت و فیزیک تعامل</span>
                </span>
                <span className="text-[10.5px] opacity-80">اجرا</span>
              </button>

              {onOpenAdvancedTheme && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenAdvancedTheme();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-indigo-200/80 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/35 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/80 dark:hover:bg-indigo-950/60 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Palette className="w-3.5 h-3.5 shrink-0" />
                    <span>سفارشی‌سازی پیشرفته رنگ برند و جداول</span>
                  </span>
                  <span className="text-[10.5px] opacity-80">تنظیمات</span>
                </button>
              )}
            </div>
          </div>
          </motion.div>
        )}
      </AnimatePresence>

      <UxMotionPrinciplesLabModal
        open={showUxPhysicsLab}
        onClose={() => setShowUxPhysicsLab(false)}
      />
    </div>
  );
};
