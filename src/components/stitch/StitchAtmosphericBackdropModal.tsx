import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CloudRain, CloudSnow, ImagePlus, RotateCcw, Sparkles, Sun, Sunset, Trash2, Waves, X } from 'lucide-react';
import { Z_LAYER } from '../../lib/zIndex';

export type StitchBackdropPresetId = 'obsidian' | 'aurora' | 'oceanic' | 'amber-dusk';
export type StitchWeatherMoodId = 'clear' | 'rainy' | 'cloudy' | 'snowy';

export interface StitchBackdropConfig {
  presetId: StitchBackdropPresetId;
  weatherMood: StitchWeatherMoodId;
  customImageDataUrl: string | null;
  dimOpacity: number; // 0.15 to 0.85
}

const STORAGE_KEY = 'billion_spatial_backdrop_v1';

const DEFAULT_CONFIG: StitchBackdropConfig = {
  presetId: 'obsidian',
  weatherMood: 'clear',
  customImageDataUrl: null,
  dimOpacity: 0.62,
};

export const STITCH_BACKDROP_PRESETS: Array<{
  id: StitchBackdropPresetId;
  label: string;
  desc: string;
  swatch: string;
  darkBg: string;
  lightBg: string;
}> = [
  {
    id: 'obsidian',
    label: 'اوبسیدین شبانه (پیش‌فرض)',
    desc: 'شبکه فضایی اوبسیدین با هاله فیروزه‌ای یخی و زمردی',
    swatch: 'linear-gradient(135deg, #0B131E 0%, #132030 55%, #123447 100%)',
    darkBg:
      'linear-gradient(to right, rgba(103,232,249,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(103,232,249,0.03) 1px, transparent 1px), radial-gradient(circle at 78% 18%, rgba(56,189,248,0.17) 0%, transparent 45%), radial-gradient(circle at 18% 76%, rgba(52,211,153,0.10) 0%, transparent 44%), radial-gradient(circle at 50% 50%, #132030 0%, #0B131E 100%)',
    lightBg:
      'linear-gradient(to right, rgba(0,102,138,0.032) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,102,138,0.032) 1px, transparent 1px), radial-gradient(circle at 80% 15%, rgba(56,189,248,0.15) 0%, transparent 45%), radial-gradient(circle at 20% 80%, rgba(52,211,153,0.09) 0%, transparent 45%), linear-gradient(135deg, #F8F9FF 0%, #E7EEFE 100%)',
  },
  {
    id: 'aurora',
    label: 'شفق قطبی فیروزه‌ای',
    desc: 'طیف درخشان فیروزه‌ای-زمردی الهام‌گرفته از شفق شمالی',
    swatch: 'linear-gradient(135deg, #071923 0%, #0D3A46 50%, #0F4B43 100%)',
    darkBg:
      'linear-gradient(to right, rgba(103,232,249,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(103,232,249,0.035) 1px, transparent 1px), radial-gradient(circle at 72% 14%, rgba(52,211,153,0.22) 0%, transparent 48%), radial-gradient(circle at 24% 82%, rgba(56,189,248,0.22) 0%, transparent 48%), linear-gradient(145deg, #07131D 0%, #0B2532 55%, #091722 100%)',
    lightBg:
      'radial-gradient(circle at 72% 14%, rgba(16,185,129,0.16) 0%, transparent 48%), radial-gradient(circle at 24% 82%, rgba(14,165,233,0.16) 0%, transparent 48%), linear-gradient(145deg, #F3FDFB 0%, #E6F4FE 100%)',
  },
  {
    id: 'oceanic',
    label: 'عمق اقیانوس آرام',
    desc: 'آبی لاجوردی عمیق با کنتراست حداکثری برای جداول مالی',
    swatch: 'linear-gradient(135deg, #070E1E 0%, #0E2346 55%, #133A63 100%)',
    darkBg:
      'linear-gradient(to right, rgba(56,189,248,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.03) 1px, transparent 1px), radial-gradient(circle at 84% 20%, rgba(37,99,235,0.24) 0%, transparent 46%), radial-gradient(circle at 16% 78%, rgba(56,189,248,0.18) 0%, transparent 46%), linear-gradient(155deg, #060C18 0%, #0D1E3B 55%, #07101F 100%)',
    lightBg:
      'radial-gradient(circle at 84% 20%, rgba(59,130,246,0.14) 0%, transparent 46%), radial-gradient(circle at 16% 78%, rgba(14,165,233,0.14) 0%, transparent 46%), linear-gradient(155deg, #F4F8FF 0%, #E4EEFF 100%)',
  },
  {
    id: 'amber-dusk',
    label: 'غروب کهربایی اجرایی',
    desc: 'ترکیب اوبسیدین با گرمای طلایی-کهربایی برای جلسات مدیریتی',
    swatch: 'linear-gradient(135deg, #13111C 0%, #241D2E 55%, #3B281E 100%)',
    darkBg:
      'linear-gradient(to right, rgba(245,158,11,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(245,158,11,0.03) 1px, transparent 1px), radial-gradient(circle at 78% 18%, rgba(245,158,11,0.17) 0%, transparent 46%), radial-gradient(circle at 20% 80%, rgba(56,189,248,0.13) 0%, transparent 46%), linear-gradient(145deg, #0E1019 0%, #1B1826 55%, #12121D 100%)',
    lightBg:
      'radial-gradient(circle at 78% 18%, rgba(245,158,11,0.13) 0%, transparent 46%), radial-gradient(circle at 20% 80%, rgba(56,189,248,0.10) 0%, transparent 46%), linear-gradient(145deg, #FFFBF3 0%, #F4EFE6 100%)',
  },
];

const WEATHER_OVERLAYS: Record<StitchWeatherMoodId, { label: string; overlay: string }> = {
  clear: { label: 'صاف و شفاف', overlay: 'none' },
  rainy: {
    label: 'بارانی آرام',
    overlay:
      'repeating-linear-gradient(112deg, rgba(103,232,249,0.04) 0px, rgba(103,232,249,0.04) 1px, transparent 1px, transparent 22px)',
  },
  cloudy: {
    label: 'ابری مه‌آلود',
    overlay:
      'radial-gradient(ellipse at 30% 20%, rgba(148,163,184,0.14) 0%, transparent 55%), radial-gradient(ellipse at 70% 80%, rgba(148,163,184,0.10) 0%, transparent 55%)',
  },
  snowy: {
    label: 'برفی یخی',
    overlay:
      'radial-gradient(circle at 20% 30%, rgba(224,242,254,0.16) 0%, transparent 32%), radial-gradient(circle at 80% 70%, rgba(186,230,253,0.14) 0%, transparent 36%)',
  },
};

function loadConfig(): StitchBackdropConfig {
  if (typeof window === 'undefined') return DEFAULT_CONFIG;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<StitchBackdropConfig>;
    return {
      presetId:
        parsed.presetId && STITCH_BACKDROP_PRESETS.some((p) => p.id === parsed.presetId)
          ? parsed.presetId
          : 'obsidian',
      weatherMood:
        parsed.weatherMood && parsed.weatherMood in WEATHER_OVERLAYS
          ? parsed.weatherMood
          : 'clear',
      customImageDataUrl:
        typeof parsed.customImageDataUrl === 'string' && parsed.customImageDataUrl.startsWith('data:image/')
          ? parsed.customImageDataUrl
          : null,
      dimOpacity:
        typeof parsed.dimOpacity === 'number' && parsed.dimOpacity >= 0.15 && parsed.dimOpacity <= 0.85
          ? parsed.dimOpacity
          : 0.62,
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function useStitchBackdrop(themeMode: 'dark' | 'light' | 'paper') {
  const [config, setConfig] = useState<StitchBackdropConfig>(loadConfig);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore quota errors cleanly
    }
  }, [config]);

  const updateConfig = useCallback((patch: Partial<StitchBackdropConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetConfig = useCallback(() => {
    setConfig(DEFAULT_CONFIG);
  }, []);

  const backdropStyle = useMemo<React.CSSProperties | undefined>(() => {
    if (themeMode === 'paper') return undefined;
    const isDark = themeMode === 'dark';
    const weatherLayer = WEATHER_OVERLAYS[config.weatherMood]?.overlay;

    if (config.customImageDataUrl) {
      const dimColor = isDark
        ? `rgba(11, 19, 30, ${config.dimOpacity})`
        : `rgba(248, 249, 255, ${Math.max(0.35, config.dimOpacity)})`;
      return {
        backgroundImage: `linear-gradient(${dimColor}, ${dimColor}), url("${config.customImageDataUrl}")`,
        backgroundSize: 'cover, cover',
        backgroundPosition: 'center, center',
        backgroundAttachment: 'fixed',
      };
    }

    const preset = STITCH_BACKDROP_PRESETS.find((p) => p.id === config.presetId) ?? STITCH_BACKDROP_PRESETS[0];
    if (config.presetId === 'obsidian' && config.weatherMood === 'clear') {
      return undefined; // Use pure CSS .spatial-canvas-bg
    }

    const baseBg = isDark ? preset.darkBg : preset.lightBg;
    const combined = weatherLayer && weatherLayer !== 'none' ? `${weatherLayer}, ${baseBg}` : baseBg;
    return {
      backgroundImage: combined,
      backgroundSize:
        preset.id === 'obsidian' || isDark
          ? weatherLayer && weatherLayer !== 'none'
            ? '100% 100%, 48px 48px, 48px 48px, 100% 100%, 100% 100%, 100% 100%'
            : '48px 48px, 48px 48px, 100% 100%, 100% 100%, 100% 100%'
          : '100% 100%',
      backgroundAttachment: 'fixed',
    };
  }, [config, themeMode]);

  return { config, updateConfig, resetConfig, backdropStyle };
}

export const StitchAtmosphericBackdropModal: React.FC<{
  open: boolean;
  onClose: () => void;
  config: StitchBackdropConfig;
  onUpdate: (patch: Partial<StitchBackdropConfig>) => void;
  onReset: () => void;
}> = ({ open, onClose, config, onUpdate, onReset }) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [uploadErr, setUploadErr] = useState<string | null>(null);

  const handleImageUpload = (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    setUploadErr(null);
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadErr('لطفاً یک فایل تصویری معتبر (JPG / PNG / WebP) انتخاب کنید.');
      return;
    }
    if (file.size > 2.5 * 1024 * 1024) {
      setUploadErr('حجم تصویر پس‌زمینه نباید بیشتر از ۲.۵ مگابایت باشد.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdate({ customImageDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className={`fixed inset-0 ${Z_LAYER.modalOverlay} flex items-center justify-center p-4 bg-obsidian/70 backdrop-blur-md`}
          role="dialog"
          aria-modal="true"
          aria-label="تنظیمات پس‌زمینه فضایی Billion.co"
          dir="rtl"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg glass-panel active-card-glow rounded-[26px] p-5 space-y-5 max-h-[88dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-white/10">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-2xl bg-sky-accent/15 border border-ice-cyan/40 flex items-center justify-center text-light-primary dark:text-ice-cyan">
                  <Sparkles className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-light-on-surface dark:text-crisp-white">
                    استودیو پس‌زمینه فضایی (Atmospheric Backdrop)
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-cool-gray">
                    تغییر اتمسفر نوری، حالت جوی یا تصویر دلخواه پشت کارت‌های شیشه‌ای
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="بستن پنجره پس‌زمینه"
                className="w-8 h-8 rounded-full glass-pill flex items-center justify-center text-slate-500 dark:text-cool-gray hover:text-light-primary dark:hover:text-ice-cyan cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Ambient Gradient Presets */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-light-on-surface dark:text-crisp-white">
                  طیف‌های فضایی آماده
                </span>
                <button
                  type="button"
                  onClick={onReset}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-cool-gray hover:text-ice-cyan cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>بازنشانی پیش‌فرض</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {STITCH_BACKDROP_PRESETS.map((preset) => {
                  const selected = !config.customImageDataUrl && config.presetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onUpdate({ presetId: preset.id, customImageDataUrl: null })}
                      className={`glass-subcard rounded-2xl p-3 text-right flex items-center gap-3 cursor-pointer ${
                        selected ? 'active-card-glow' : 'hover:border-ice-cyan/40'
                      }`}
                    >
                      <span
                        className="w-10 h-10 rounded-xl border border-white/20 shrink-0 shadow-inner"
                        style={{ background: preset.swatch }}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-light-on-surface dark:text-crisp-white truncate">
                          {preset.label}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-cool-gray line-clamp-1 mt-0.5">
                          {preset.desc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Weather Atmospheric Layer */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-light-on-surface dark:text-crisp-white">
                لایه اتمسفر جوی
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { id: 'clear', label: 'شفاف', Icon: Sun },
                    { id: 'rainy', label: 'بارانی', Icon: CloudRain },
                    { id: 'cloudy', label: 'مه‌آلود', Icon: Waves },
                    { id: 'snowy', label: 'یخی', Icon: CloudSnow },
                  ] as Array<{ id: StitchWeatherMoodId; label: string; Icon: React.ComponentType<{ className?: string }> }>
                ).map(({ id, label, Icon }) => {
                  const active = config.weatherMood === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onUpdate({ weatherMood: id })}
                      className={`rounded-2xl px-3 py-2.5 flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer transition-all ${
                        active
                          ? 'bg-light-primary dark:bg-sky-accent text-white dark:text-dark-on-primary cyan-glow'
                          : 'glass-subcard text-slate-600 dark:text-cool-gray hover:text-crisp-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Backdrop Image Upload */}
            <div className="glass-subcard rounded-2xl p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sunset className="w-4 h-4 text-ice-cyan" />
                  <span className="text-xs font-bold text-light-on-surface dark:text-crisp-white">
                    تصویر پس‌زمینه دلخواه (آفلاین در دستگاه)
                  </span>
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleImageUpload}
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="stitch-glass-btn rounded-full px-3 py-1.5 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-sky-accent" />
                    <span>انتخاب تصویر</span>
                  </button>
                  {config.customImageDataUrl && (
                    <button
                      type="button"
                      onClick={() => onUpdate({ customImageDataUrl: null })}
                      aria-label="حذف تصویر دلخواه"
                      className="p-1.5 rounded-full bg-coral-alert/15 border border-coral-alert/35 text-coral-alert cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {uploadErr && <p className="text-[11px] text-coral-alert font-semibold">{uploadErr}</p>}

              {config.customImageDataUrl && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[11px] text-cool-gray">
                    <span>شدت تیرگی لایه محافظ خوانایی متن</span>
                    <span className="font-mono font-bold text-ice-cyan">
                      {Math.round(config.dimOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.15}
                    max={0.85}
                    step={0.05}
                    value={config.dimOpacity}
                    onChange={(e) => onUpdate({ dimOpacity: Number(e.target.value) })}
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
