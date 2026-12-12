import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import {
  Check,
  CheckCircle2,
  Hand,
  Loader2,
  MousePointerClick,
  RotateCcw,
  Send,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import {
  ANTICIPATION_SPRING,
  EXAGGERATED_POP_VARIANTS,
  type FlyToTargetPayload,
  getLastPointerOrigin,
  shouldDismissOnFling,
  SQUASH_STRETCH_TAP,
  subscribeFlyToTarget,
  triggerFlyToTarget,
} from '../../lib/uxMotionPrinciples';
import {
  MODAL_BACKDROP_TRANSITION,
  MODAL_DIALOG_ANIMATE,
  MODAL_DIALOG_EXIT,
  MODAL_DIALOG_INITIAL,
  MODAL_SPRING_TRANSITION,
} from '../../lib/modalMotion';
import { toPersianDigits } from '../../shared/format';
import { AnimatedMetricValue } from './AnimatedMetricValue';

/* ============================================================================
 * 1. MORPHING, INTERRUPTIBLE, ANTICIPATION & SQUASH-AND-STRETCH ACTION BUTTON
 *    Covers Principles: 3 (Exaggeration), 6 (Morph), 8 (Squash & Stretch),
 *    10 (Labour Illusion), 11 (Doherty <400ms), 12 (Anticipation),
 *    14 (Fitts's Law), 15 (Von Restorff), 17 (Interruptible), 18 (Peak-End)
 * ========================================================================== */

export interface MorphActionButtonProps {
  onClick: () => Promise<void | boolean> | void;
  label: string;
  loadingSteps?: readonly string[];
  successLabel?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  loading?: boolean;
  vonRestorff?: boolean;
  flyPayload?: FlyToTargetPayload;
  className?: string;
  tone?: 'indigo' | 'emerald' | 'teal';
}

export const MorphActionButton: React.FC<MorphActionButtonProps> = ({
  onClick,
  label,
  loadingSteps,
  successLabel = 'ثبت قطعی انجام شد ✓',
  icon,
  disabled = false,
  loading: externalLoading = false,
  vonRestorff = true,
  flyPayload,
  className = '',
  tone = 'indigo',
}) => {
  const [phase, setPhase] = useState<'idle' | 'windup' | 'morph_spinner' | 'labour' | 'peak_end' | 'canceled'>('idle');
  const [stepIdx, setStepIdx] = useState(0);
  const pointerDownInsideRef = useRef(false);
  const abortRef = useRef(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);

  const isBusy = externalLoading || phase === 'morph_spinner' || phase === 'labour';

  // Cycle through Labour Illusion steps if provided
  useEffect(() => {
    if (phase !== 'labour' || !loadingSteps || loadingSteps.length <= 1) return;
    const interval = window.setInterval(() => {
      setStepIdx((prev) => Math.min(loadingSteps.length - 1, prev + 1));
    }, 240);
    return () => window.clearInterval(interval);
  }, [phase, loadingSteps]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || isBusy) return;
    pointerDownInsideRef.current = true;
    abortRef.current = false;
    // Principle 12: Anticipation wind-up immediately (<16ms Doherty Threshold)
    setPhase('windup');
    if (e.clientX > 0 && typeof document !== 'undefined') {
      document.documentElement.style.setProperty('--apex-origin-x', `${Math.round(e.clientX)}px`);
      document.documentElement.style.setProperty('--apex-origin-y', `${Math.round(e.clientY)}px`);
    }
  };

  // Principle 17: Interruptible motion — if user slides finger/cursor off before release, cancel!
  const handlePointerLeave = () => {
    if (pointerDownInsideRef.current && phase === 'windup') {
      pointerDownInsideRef.current = false;
      abortRef.current = true;
      setPhase('canceled');
      window.setTimeout(() => {
        setPhase((p) => (p === 'canceled' ? 'idle' : p));
      }, 950);
    }
  };

  const handleTrigger = async (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;

    // Allow mid-flight interruption if user clicks while spinner/labour is running
    if (phase === 'morph_spinner' || phase === 'labour') {
      abortRef.current = true;
      setPhase('canceled');
      window.setTimeout(() => setPhase('idle'), 900);
      return;
    }

    if (abortRef.current) {
      abortRef.current = false;
      return;
    }
    pointerDownInsideRef.current = false;

    const rect = btnRef.current?.getBoundingClientRect();
    const sourceX = rect ? Math.round(rect.left + rect.width / 2) : e.clientX;
    const sourceY = rect ? Math.round(rect.top + rect.height / 2) : e.clientY;

    // Principle 6: Morph button into compact circular spinner first
    setPhase('morph_spinner');
    setStepIdx(0);

    try {
      await new Promise((r) => window.setTimeout(r, 170));
      if (abortRef.current) return;

      if (loadingSteps && loadingSteps.length > 0) {
        setPhase('labour');
        await new Promise((r) => window.setTimeout(r, 320));
      }
      if (abortRef.current) return;

      const res = await onClick();
      if (res === false || abortRef.current) {
        setPhase('idle');
        return;
      }

      // Principle 16: Change Blindness — fly item token to destination badge
      if (flyPayload) {
        triggerFlyToTarget({
          ...flyPayload,
          sourceX,
          sourceY,
        });
      }

      // Principle 18: Peak-end rule + Principle 3: Exaggeration celebratory pop
      setPhase('peak_end');
      window.setTimeout(() => {
        setPhase((p) => (p === 'peak_end' ? 'idle' : p));
      }, 1150);
    } catch {
      setPhase('idle');
    }
  };

  const toneClasses =
    tone === 'emerald'
      ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/25'
      : tone === 'teal'
        ? 'bg-teal-700 hover:bg-teal-800 text-white shadow-teal-700/25'
        : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-600/25';

  return (
    <motion.button
      ref={btnRef}
      layout
      type="button"
      disabled={disabled}
      onPointerDown={handlePointerDown}
      onPointerLeave={handlePointerLeave}
      onClick={(e) => void handleTrigger(e)}
      whileTap={disabled ? undefined : SQUASH_STRETCH_TAP}
      animate={
        phase === 'windup'
          ? { scaleX: 1.05, scaleY: 0.92, y: 1.5 }
          : phase === 'morph_spinner'
            ? { scaleX: 0.96, scaleY: 1.04, y: 0 }
            : phase === 'peak_end'
              ? { scale: [1, 1.09, 0.97, 1.02, 1], y: 0 }
              : phase === 'canceled'
                ? { x: [0, -6, 6, -3, 3, 0], scale: 0.97 }
                : { scaleX: 1, scaleY: 1, scale: 1, y: 0, x: 0 }
      }
      transition={ANTICIPATION_SPRING}
      className={`relative min-h-[44px] inline-flex items-center justify-center gap-2 font-bold text-xs select-none cursor-pointer overflow-hidden disabled:opacity-50 ${
        phase === 'morph_spinner'
          ? 'w-11 h-11 px-0 rounded-full'
          : 'px-5 py-2.5 rounded-xl'
      } ${
        phase === 'peak_end'
          ? 'bg-emerald-600 text-white ring-4 ring-emerald-500/25'
          : phase === 'canceled'
            ? 'bg-amber-600 text-white'
            : toneClasses
      } ${vonRestorff ? 'apex-von-restorff-cta shadow-md' : ''} ${className}`}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {phase === 'morph_spinner' ? (
          <motion.span
            key="spinner"
            initial={{ opacity: 0, scale: 0.5, rotate: -90 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            exit={{ opacity: 0, scale: 0.5, rotate: 90 }}
            transition={ANTICIPATION_SPRING}
            className="inline-flex items-center justify-center"
            title="برای لغو کلیک کنید"
          >
            <Loader2 className="w-5 h-5 animate-spin" />
          </motion.span>
        ) : phase === 'labour' && loadingSteps && loadingSteps.length > 0 ? (
          <motion.span
            key={`labour-${stepIdx}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.16 }}
            className="inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>{loadingSteps[stepIdx]}</span>
          </motion.span>
        ) : phase === 'peak_end' ? (
          <motion.span
            key="peak-end"
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={ANTICIPATION_SPRING}
            className="inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successLabel}</span>
          </motion.span>
        ) : phase === 'canceled' ? (
          <motion.span
            key="canceled"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>لغو شد (انصراف حین حرکت)</span>
          </motion.span>
        ) : (
          <motion.span
            key="idle"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={{ duration: 0.14 }}
            className="inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {icon || <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{label}</span>
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
};

/* ============================================================================
 * 2. CHANGE BLINDNESS FLY-TO-TARGET PORTAL OVERLAY
 *    Principle 16: Flies an animated token along a curved trajectory from the
 *    origin button to the corner badge (`[data-fly-target]`) and pulses the badge.
 * ========================================================================== */

interface ActiveFlyingToken extends Required<FlyToTargetPayload> {
  targetX: number;
  targetY: number;
}

export const FlyToTargetOverlay: React.FC = () => {
  const [tokens, setTokens] = useState<ActiveFlyingToken[]>([]);

  useEffect(() => {
    return subscribeFlyToTarget((payload) => {
      if (typeof document === 'undefined') return;
      const targetEl = document.querySelector<HTMLElement>(payload.targetSelector);
      const rect = targetEl?.getBoundingClientRect();
      // Default to top-left header badge area in RTL if target element is off-screen
      const targetX = rect && rect.width > 0 ? Math.round(rect.left + rect.width / 2) : 110;
      const targetY = rect && rect.height > 0 ? Math.round(rect.top + rect.height / 2) : 34;

      const token: ActiveFlyingToken = {
        ...payload,
        targetX,
        targetY,
      };
      setTokens((prev) => [...prev.slice(-4), token]);

      // Pulse the destination badge on arrival (Principle 3: Exaggeration + Principle 8: Squash & Stretch)
      window.setTimeout(() => {
        if (targetEl) {
          targetEl.classList.remove('apex-fly-target-hit');
          void targetEl.offsetWidth;
          targetEl.classList.add('apex-fly-target-hit');
          window.setTimeout(() => targetEl.classList.remove('apex-fly-target-hit'), 650);
        }
        setTokens((prev) => prev.filter((t) => t.id !== token.id));
      }, 580);
    });
  }, []);

  if (typeof document === 'undefined' || tokens.length === 0) return null;

  return createPortal(
    <div
      className="pointer-events-none fixed inset-0 z-[120] overflow-hidden no-print"
      aria-hidden="true"
    >
      <AnimatePresence>
        {tokens.map((t) => {
          const midX = Math.round((t.sourceX + t.targetX) / 2);
          const arcLiftY = Math.max(24, Math.min(t.sourceY, t.targetY) - 72);
          const toneBg =
            t.tone === 'emerald'
              ? 'bg-emerald-600 border-emerald-400 text-white shadow-emerald-600/40'
              : t.tone === 'amber'
                ? 'bg-amber-500 border-amber-300 text-slate-950 shadow-amber-500/40'
                : t.tone === 'rose'
                  ? 'bg-rose-600 border-rose-400 text-white shadow-rose-600/40'
                  : 'bg-indigo-600 border-indigo-400 text-white shadow-indigo-600/40';

          return (
            <motion.div
              key={t.id}
              initial={{
                opacity: 0,
                x: t.sourceX - 60,
                y: t.sourceY - 18,
                scaleX: 1.12,
                scaleY: 0.86,
              }}
              animate={{
                opacity: [0, 1, 1, 0.9, 0],
                x: [t.sourceX - 60, midX - 60, t.targetX - 45],
                y: [t.sourceY - 18, arcLiftY, t.targetY - 14],
                scaleX: [1.12, 0.94, 1.08, 0.45],
                scaleY: [0.86, 1.08, 0.92, 0.45],
              }}
              transition={{
                duration: 0.56,
                ease: [0.22, 1, 0.36, 1],
              }}
              className={`fixed top-0 left-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-bold shadow-xl ${toneBg}`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">{t.label}</span>
              {t.sublabel && (
                <span className="font-code text-[10px] opacity-90 whitespace-nowrap">
                  ({t.sublabel})
                </span>
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>,
    document.body
  );
};

/* ============================================================================
 * 3. INTERACTIVE 19-PRINCIPLE UX MOTION & PHYSICS STUDIO MODAL
 *    Allows the user to experience, inspect, and trigger all 19 principles live.
 * ========================================================================== */

export const UxMotionPrinciplesLabModal: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const [rollingDemoAmount, setRollingDemoAmount] = useState(148520000);
  const [staggerKey, setStaggerKey] = useState(0);
  const [exaggerationMode, setExaggerationMode] = useState<'idle' | 'celebrate' | 'shake'>('idle');
  const [sharedTab, setSharedTab] = useState<'ledger' | 'treasury' | 'inventory'>('ledger');
  const [showSkeletonDemo, setShowSkeletonDemo] = useState(false);
  const [dohertyLatencyMs, setDohertyLatencyMs] = useState<number>(12);
  const [flingDismissed, setFlingDismissed] = useState(false);
  const [lastOrigin, setLastOrigin] = useState(() => getLastPointerOrigin());

  const refreshOrigin = useCallback(() => {
    setLastOrigin(getLastPointerOrigin());
  }, []);

  useEffect(() => {
    if (!open) return;
    refreshOrigin();
    const onPointer = () => refreshOrigin();
    window.addEventListener('pointerdown', onPointer, { capture: true });
    return () => window.removeEventListener('pointerdown', onPointer, { capture: true });
  }, [open, refreshOrigin]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          dir="rtl"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={MODAL_BACKDROP_TRANSITION}
          onClick={onClose}
          className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-5 bg-slate-950/65 backdrop-blur-xs no-print"
          role="dialog"
          aria-modal="true"
          aria-label="آزمایشگاه و موتور ۱۹ اصل روانشناسی حرکت و تعامل"
        >
          <motion.div
            initial={MODAL_DIALOG_INITIAL}
            animate={MODAL_DIALOG_ANIMATE}
            exit={MODAL_DIALOG_EXIT}
            transition={MODAL_SPRING_TRANSITION}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.14, bottom: 0.45 }}
            onDragEnd={(_, info) => {
              if (shouldDismissOnFling(info, 'y', 1)) {
                onClose();
              }
            }}
            onClick={(e) => e.stopPropagation()}
            style={{
              transformOrigin: `${lastOrigin.x}px ${lastOrigin.y}px`,
            }}
            className="w-full max-w-5xl max-h-[90dvh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden text-right"
          >
            {/* Drag handle for Fling & Rubber-banding */}
            <div
              className="pt-2 pb-1 flex flex-col items-center justify-center cursor-grab active:cursor-grabbing select-none"
              title="با یک حرکت سریع به پایین (Fling) پنجره بسته می‌شود یا با کشیدن، کشسانی (Rubber-band) را حس کنید"
            >
              <span className="w-11 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>

            {/* Header */}
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white inline-flex items-center justify-center shrink-0">
                  <Zap className="w-4.5 h-4.5" />
                </span>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    موتور زنده ۱۹ اصل روانشناسی حرکت و فیزیک رابط کاربری
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    تمامی ۱۹ اصل به‌صورت سراسری در کارت‌های داشبورد، اعداد، مودال‌ها، کشوها و دکمه‌های برنامه فعال شده‌اند
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="بستن آزمایشگاه حرکت"
                className="min-w-[40px] min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Interactive Grid of all 19 Principles */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {/* 1. Rolling Numbers */}
                <div className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">
                      ۱. Rolling Numbers (چرخش ارقام)
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-semibold">
                      فعال در کل داشبورد
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-slate-500">تراز نقدینگی:</span>
                    <span className="text-base font-extrabold font-code text-indigo-600 dark:text-indigo-400">
                      <AnimatedMetricValue
                        value={toPersianDigits(rollingDemoAmount.toLocaleString('en-US'))}
                      />{' '}
                      <span className="text-[11px] font-normal">ریال</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setRollingDemoAmount((v) => v + Math.floor(125000 + Math.random() * 8900000))
                      }
                      className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-indigo-600 text-white font-bold cursor-pointer"
                    >
                      + افزایش رقم (چرخش رو به بالا)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setRollingDemoAmount((v) => Math.max(1000000, v - Math.floor(340000 + Math.random() * 4200000)))
                      }
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                    >
                      - کاهش
                    </button>
                  </div>
                </div>

                {/* 2. Staggering + 13. Skeleton Screens */}
                <div className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">
                      ۲ و ۱۳. Staggering & Skeleton
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setShowSkeletonDemo((s) => !s)}
                        className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[10.5px] font-semibold cursor-pointer"
                      >
                        {showSkeletonDemo ? 'نمایش داده' : 'وایرفریم اسکلتون'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowSkeletonDemo(false);
                          setStaggerKey((k) => k + 1);
                        }}
                        className="px-2 py-1 rounded-lg bg-slate-900 dark:bg-indigo-600 text-white text-[10.5px] font-semibold cursor-pointer"
                      >
                        پخش پلکانی
                      </button>
                    </div>
                  </div>
                  {showSkeletonDemo ? (
                    <div className="space-y-1.5" aria-label="اسکلتون وایرفریم">
                      {[1, 2, 3].map((i) => (
                        <div
                          key={i}
                          className="h-7 rounded-lg apex-shimmer-skeleton border border-slate-200/60 dark:border-slate-800"
                        />
                      ))}
                    </div>
                  ) : (
                    <motion.div
                      key={staggerKey}
                      initial="hidden"
                      animate="visible"
                      variants={{
                        hidden: { opacity: 1 },
                        visible: {
                          opacity: 1,
                          transition: { staggerChildren: 0.075 },
                        },
                      }}
                      className="space-y-1.5"
                    >
                      {[
                        '۱. سند دریافت نقدی #۱۴۰۵۰۱ — تراز تایید شد',
                        '۲. حواله انبار مرکزی شادآباد — ۴۵۰ کیلوگرم',
                        '۳. چک صیادی بانک ملت — سررسید ۱۵ فروردین',
                      ].map((row) => (
                        <motion.div
                          key={row}
                          variants={{
                            hidden: { opacity: 0, y: 10, scale: 0.97 },
                            visible: {
                              opacity: 1,
                              y: 0,
                              scale: 1,
                              transition: { type: 'spring', stiffness: 420, damping: 26 },
                            },
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 text-[11px] font-medium"
                        >
                          {row}
                        </motion.div>
                      ))}
                    </motion.div>
                  )}
                </div>

                {/* 3. Exaggeration + 8. Squash and Stretch */}
                <div className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">
                      ۳ و ۸. Exaggeration & Squash/Stretch
                    </span>
                    <span className="text-[10px] text-slate-500">فشردگی و جهش</span>
                  </div>
                  <motion.div
                    variants={EXAGGERATED_POP_VARIANTS}
                    animate={exaggerationMode}
                    onAnimationComplete={() => setExaggerationMode('idle')}
                    whileTap={{ scaleX: 1.09, scaleY: 0.88 }}
                    className={`p-2.5 rounded-xl border text-center font-bold select-none cursor-pointer ${
                      exaggerationMode === 'celebrate'
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 text-emerald-700 dark:text-emerald-300'
                        : exaggerationMode === 'shake'
                          ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-400 text-rose-700 dark:text-rose-300'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {exaggerationMode === 'celebrate'
                      ? '🎉 سند با موفقیت قطعی و تراز شد!'
                      : exaggerationMode === 'shake'
                        ? '⚠️ خطا: جمع بدهکار و بستانکار برابر نیست!'
                        : 'روی من کلیک کنید یا دکمه‌های زیر را بزنید'}
                  </motion.div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setExaggerationMode('celebrate')}
                      className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer"
                    >
                      تأکید موفقیت (Pop)
                    </button>
                    <button
                      type="button"
                      onClick={() => setExaggerationMode('shake')}
                      className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-rose-600 text-white font-bold cursor-pointer"
                    >
                      لرزش خطا (Shake)
                    </button>
                  </div>
                </div>

                {/* 4. Shared Element Transition + 11. Doherty Threshold (<400ms) */}
                <div className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">
                      ۴ و ۱۱. Shared Element & Doherty (&lt;400ms)
                    </span>
                    <span className="font-code text-[10.5px] text-emerald-600 dark:text-emerald-400 font-bold">
                      پاسخ: {toPersianDigits(dohertyLatencyMs)}ms
                    </span>
                  </div>
                  <LayoutGroup id="lab-shared-element-demo">
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900">
                      {[
                        { id: 'ledger' as const, label: 'دفتر کل', stat: '۱۲۸ سند' },
                        { id: 'treasury' as const, label: 'خزانه', stat: '۱۴ چک' },
                        { id: 'inventory' as const, label: 'انبار نخ', stat: '۳۶ کالا' },
                      ].map((item) => {
                        const active = sharedTab === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              const t0 = performance.now();
                              setSharedTab(item.id);
                              requestAnimationFrame(() => {
                                setDohertyLatencyMs(Math.max(4, Math.round(performance.now() - t0)));
                              });
                            }}
                            className={`relative py-1.5 px-2 rounded-lg text-[11px] font-bold cursor-pointer z-10 ${
                              active ? 'text-white' : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="lab-shared-pill"
                                transition={{ type: 'spring', stiffness: 460, damping: 30 }}
                                className="absolute inset-0 rounded-lg bg-indigo-600 -z-10 shadow-sm"
                              />
                            )}
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </LayoutGroup>
                  <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
                    کپسول فعال با <code className="font-code">layoutId</code> مشترک بین تب‌ها حرکت پیوسته دارد و زمان پاسخ زیر ۱۶ میلی‌ثانیه (آستانه دوهرتی &lt; ۴۰۰ms) است.
                  </div>
                </div>

                {/* 5. Origin Awareness + 16. Change Blindness (Fly to Cartable) */}
                <div className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">
                      ۵ و ۱۶. Origin Awareness & Fly-to-Badge
                    </span>
                    <span className="font-code text-[10px] text-slate-500">
                      ({toPersianDigits(lastOrigin.x)}, {toPersianDigits(lastOrigin.y)})
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    مختصات دقیق کلیک شما ذخیره شده تا پنجره‌ها از همان نقطه باز شوند و آیتم‌های جدید با خط سیر منحنی به نشانگر گوشه صفحه پرواز کنند:
                  </p>
                  <button
                    type="button"
                    onClick={(e) => {
                      triggerFlyToTarget({
                        label: 'سند جدید به کارتابل اضافه شد',
                        sublabel: '۴۵,۰۰۰,۰۰۰ ریال',
                        tone: 'emerald',
                        sourceX: e.clientX,
                        sourceY: e.clientY,
                      });
                    }}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>پرواز آیتم به کارتابل گوشه بالا (Fly-to-Target)</span>
                  </button>
                </div>

                {/* 6. Morph + 10. Labour Illusion + 12. Anticipation + 14. Fitts + 15. Von Restorff + 17. Interruptible + 18. Peak-End */}
                <div className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">
                      ۶، ۱۰، ۱۲، ۱۴، ۱۵، ۱۷ و ۱۸. Morph & Labour
                    </span>
                    <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold">
                      قابل لغو در میانه حرکت
                    </span>
                  </div>
                  <p className="text-[10.5px] text-slate-600 dark:text-slate-400">
                    دکمه زیر هنگام فشردن ابتدا جمع می‌شود (Anticipation)، به اسپینر دایره‌ای تبدیل می‌شود (Morph)، مراحل ممیزی را نشان می‌دهد (Labour Illusion) و در صورت نگه‌داشتن و کشیدن موس به بیرون، لغو می‌شود (Interruptible):
                  </p>
                  <div className="flex justify-center">
                    <MorphActionButton
                      label="ثبت و ممیزی هوشمند سند (Morph)"
                      loadingSteps={[
                        '۱. کنترل تراز بدهکار و بستانکار...',
                        '۲. بررسی شناسه صیادی و سقف اعتبار...',
                        '۳. امضای دیجیتال و ثبت در دفتر کل ✓',
                      ]}
                      successLabel="سند #۱۴۰۵۹۹ با موفقیت قطعی شد ✓"
                      flyPayload={{
                        label: 'سند #۱۴۰۵۹۹ قطعی شد',
                        sublabel: 'تراز کامل',
                        tone: 'indigo',
                      }}
                      onClick={async () => {
                        await new Promise((r) => window.setTimeout(r, 420));
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* 7. Scroll Snap + 9. Rubber Banding + 19. Fling */}
              <div className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 dark:text-white">
                    ۷، ۹ و ۱۹. Scroll Snap، کشسانی Rubber-Banding و پرتاب سریع Fling
                  </span>
                  <span className="text-[10.5px] text-slate-500">
                    کارت‌های زیر دارای قفل اسکرول (Scroll Snap) و کشسانی فنری هستند
                  </span>
                </div>

                <div className="apex-scroll-snap-x flex items-stretch gap-3 overflow-x-auto pb-1 no-scrollbar">
                  {[
                    {
                      title: 'قفل اسکرول کارت ۱ (Scroll Snap)',
                      desc: 'با رها کردن اسکرول افقی، کاروسل همیشه دقیقاً روی ابتدای یک کارت کامل قفل می‌شود.',
                    },
                    {
                      title: 'کشسانی انتهای مسیر (Rubber Banding)',
                      desc: 'کارت زیر را به چپ یا راست بکشید؛ با مقاومت کشسانی فنری کشیده شده و به جای خود برمی‌گردد.',
                    },
                    {
                      title: 'بستن با پرتاب سریع (Fling Gesture)',
                      desc: 'یک ضربه سریع (Flick) حتی با جابه‌جایی کم، سرعت را تشخیص داده و کارت یا کشو را می‌بندد.',
                    },
                  ].map((card, i) => (
                    <motion.div
                      key={card.title}
                      drag="x"
                      dragConstraints={{ left: 0, right: 0 }}
                      dragElastic={0.45}
                      whileDrag={{ scaleX: 1.04, scaleY: 0.96 }}
                      onDragEnd={(_, info) => {
                        if (shouldDismissOnFling(info, 'x', 1) || shouldDismissOnFling(info, 'x', -1)) {
                          setFlingDismissed(true);
                          window.setTimeout(() => setFlingDismissed(false), 1400);
                        }
                      }}
                      className="apex-scroll-snap-item min-w-[250px] sm:min-w-[280px] flex-1 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 cursor-grab active:cursor-grabbing select-none space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {toPersianDigits(i + 1)}. {card.title}
                        </span>
                        <Hand className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        {card.desc}
                      </p>
                    </motion.div>
                  ))}
                </div>
                {flingDismissed && (
                  <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5" />
                    <span>حرکت Fling با سرعت بالا تشخیص داده شد! (در کشوها و مودال‌ها باعث بستن فوری می‌شود)</span>
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-slate-500">
                <MousePointerClick className="w-3.5 h-3.5 text-indigo-500" />
                <span>نکته: می‌توانید همین پنجره را نیز با یک حرکت سریع رو به پایین (Fling) ببندید.</span>
              </span>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-5 py-1.5 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white font-bold cursor-pointer"
              >
                بستن
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
