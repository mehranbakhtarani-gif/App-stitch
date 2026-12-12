import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Circle,
  FilePlus2,
  Landmark,
  Package,
  Plus,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { ActiveModule } from '../../types/accounting';
import { formatCompactMoney, formatMoney, toPersianDigits } from '../../shared/format';
import { AnimatedMetricValue } from './AnimatedMetricValue';

/**
 * ============================================================================
 * 20 DESIGN LAWS UI PRIMITIVES (PIXEL-FAITHFUL "AFTER" CARDS SYSTEM)
 * Covers Desktop (1440px), Tablet (768px-1279px), and Mobile (375px-767px)
 * ============================================================================
 */

/* ============================================================================
 * LAW 13 (Pareto 80/20) + LAW 3 (Von Restorff) + LAW 14 (Occam's Razor)
 * Surfaces the 20% of accounting features that get 80% of daily use.
 * ============================================================================ */
export interface ParetoQuickLaunchStripProps {
  onQuickEntry: () => void;
  onNewInvoice: () => void;
  onOpenTreasury: () => void;
  onOpenInventory: () => void;
  pendingChequesCount: number;
  invoicesCount: number;
}

export const ParetoQuickLaunchStrip: React.FC<ParetoQuickLaunchStripProps> = ({
  onQuickEntry,
  onNewInvoice,
  onOpenTreasury,
  onOpenInventory,
  pendingChequesCount,
  invoicesCount,
}) => {
  return (
    <section
      aria-label="عملیات پرتکرار روزانه (اصل پارتو ۸۰/۲۰)"
      className="apex-law-card rounded-2xl p-4 sm:p-5 space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight">
            عملیات اصلی روزانه
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            پرمصرف‌ترین ابزارهای حسابداری و انبار در یک دسترس فوری
          </p>
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {toPersianDigits(invoicesCount)} فاکتور ثبت‌شده · {toPersianDigits(pendingChequesCount)} چک در جریان
        </span>
      </div>

      {/* Pareto 80/20 Layout: 1 Von Restorff Primary Hero CTA + 3 Uniform Similar Secondary Tiles (Law 11) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Von Restorff Effect: The single most important daily action stands out cleanly in Cobalt Blue */}
        <button
          type="button"
          onClick={onNewInvoice}
          className="apex-law-von-restorff min-h-[76px] rounded-xl p-4 text-right flex items-center justify-between gap-3 transition-all cursor-pointer active:scale-[0.985]"
        >
          <div className="min-w-0">
            <div className="text-sm font-bold text-white leading-snug">صدور فاکتور فروش</div>
            <div className="text-xs text-blue-100 mt-0.5 truncate">ثبت سریع رسمی و کسر خودکار انبار</div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-white/20 text-white inline-flex items-center justify-center shrink-0">
            <FilePlus2 className="w-5 h-5" />
          </span>
        </button>

        {/* Law of Similarity: Peer actions share identical calm geometry, weight, and hover affordance */}
        <button
          type="button"
          onClick={onQuickEntry}
          className="apex-law-peer-tile min-h-[76px] rounded-xl p-4 text-right flex items-center justify-between gap-3 transition-all cursor-pointer active:scale-[0.985]"
        >
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
              ثبت دریافت / پرداخت
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              فرم ۱۵ ثانیه‌ای صندوق و بانک
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenTreasury}
          className="apex-law-peer-tile min-h-[76px] rounded-xl p-4 text-right flex items-center justify-between gap-3 transition-all cursor-pointer active:scale-[0.985]"
        >
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
              مدیریت چک صیادی
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {pendingChequesCount > 0
                ? `${toPersianDigits(pendingChequesCount)} فقره سررسید نزدیک`
                : 'همه چک‌ها تسویه شده‌اند'}
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center shrink-0">
            <Landmark className="w-5 h-5" />
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenInventory}
          className="apex-law-peer-tile min-h-[76px] rounded-xl p-4 text-right flex items-center justify-between gap-3 transition-all cursor-pointer active:scale-[0.985]"
        >
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
              موجودی و کاردکس انبار
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              کنترل موجودی، انتقال و شمارش
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center shrink-0">
            <Package className="w-5 h-5" />
          </span>
        </button>
      </div>
    </section>
  );
};

/* ============================================================================
 * LAW 4 (Zeigarnik Effect) + LAW 10 (Goal-Gradient Effect)
 * Unfinished tasks checklist ("3 از 5") + 10-dot Goal-Gradient visual strip
 * ============================================================================ */
export interface DailyAccountingChecklistItem {
  id: string;
  label: string;
  completed: boolean;
  targetModule: ActiveModule;
  intent?: string;
}

export interface DailyAccountingProgressCardProps {
  items: DailyAccountingChecklistItem[];
  goalDoneCount: number;
  goalTotalCount: number;
  goalTitle?: string;
  onNavigate: (mod: ActiveModule, intent?: string) => void;
}

export const DailyAccountingProgressCard: React.FC<DailyAccountingProgressCardProps> = ({
  items,
  goalDoneCount,
  goalTotalCount,
  goalTitle = 'پیشرفت تکمیل کارتابل امروز',
  onNavigate,
}) => {
  const completedCount = items.filter((i) => i.completed).length;
  const clampedGoalDone = Math.max(0, Math.min(goalTotalCount, goalDoneCount));
  const remainingGoal = Math.max(0, goalTotalCount - clampedGoalDone);
  const progressPct = items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
      {/* Zeigarnik Effect Card: "3 of 5" checklist with checkmarks & open circles */}
      <div className="lg:col-span-7 apex-law-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              چک‌لیست کنترل روزانه حسابداری
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              کارهای ناتمام با یک کلیک مستقیم به بخش مربوطه باز می‌شوند
            </p>
          </div>
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
            {toPersianDigits(completedCount)} از {toPersianDigits(items.length)}
          </span>
        </div>

        {/* Clean slim progress bar */}
        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${progressPct}%` }}
            transition={{ type: 'spring', stiffness: 280, damping: 28 }}
            className="h-full rounded-full bg-[#2563EB]"
          />
        </div>

        <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onNavigate(item.targetModule, item.intent)}
                className="w-full min-h-[44px] py-2 px-1.5 rounded-lg flex items-center justify-between gap-3 text-right hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer group"
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  {item.completed ? (
                    <span className="w-5 h-5 rounded-full bg-[#2563EB] text-white inline-flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  ) : (
                    <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600 shrink-0 group-hover:text-[#2563EB] transition-colors" />
                  )}
                  <span
                    className={`text-xs sm:text-[13px] truncate ${
                      item.completed
                        ? 'text-slate-400 dark:text-slate-500 line-through'
                        : 'font-semibold text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {item.label}
                  </span>
                </span>
                {!item.completed && (
                  <ChevronLeft className="w-4 h-4 text-slate-400 group-hover:text-[#2563EB] shrink-0 transition-transform group-hover:-translate-x-0.5" />
                )}
              </button>
            </li>
          ))}
        </ul>
      </div>

      {/* Goal-Gradient Effect Card: 10 circular milestone stamps ("9/10" -> "1 more to complete") */}
      <div className="lg:col-span-5 apex-law-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              {goalTitle}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              هرچه به تکمیل تراز نزدیک‌تر شوید، دقت گزارش پایان روز بالاتر می‌رود
            </p>
          </div>
          <span className="text-sm font-extrabold font-mono tabular-nums text-[#2563EB] dark:text-blue-400 shrink-0">
            {toPersianDigits(clampedGoalDone)}/{toPersianDigits(goalTotalCount)}
          </span>
        </div>

        {/* 10 Stamp Circles (2 rows of 5, exactly like the video's Coffee Card Goal-Gradient) */}
        <div className="grid grid-cols-5 gap-2.5 py-2">
          {Array.from({ length: goalTotalCount }).map((_, idx) => {
            const isFilled = idx < clampedGoalDone;
            const isNext = idx === clampedGoalDone;
            return (
              <div
                key={idx}
                className={`h-11 rounded-full flex items-center justify-center transition-all ${
                  isFilled
                    ? 'bg-[#2563EB] text-white shadow-xs'
                    : isNext
                      ? 'border-2 border-dashed border-[#2563EB] bg-blue-50/70 dark:bg-blue-950/40 text-[#2563EB] dark:text-blue-400'
                      : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-300 dark:text-slate-600'
                }`}
                aria-label={`مرحله ${toPersianDigits(idx + 1)}`}
              >
                {isFilled ? (
                  <Check className="w-4 h-4 stroke-[2.75]" />
                ) : (
                  <span className="text-xs font-mono font-bold tabular-nums">
                    {toPersianDigits(idx + 1)}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Goal-Gradient Motivational Footer Bar */}
        <div className="rounded-xl bg-blue-50/80 dark:bg-blue-950/35 border border-blue-200/70 dark:border-blue-800/60 px-3.5 py-2.5 text-center">
          <span className="text-xs font-bold text-[#1D4ED8] dark:text-blue-300">
            {remainingGoal === 0
              ? 'هدف روزانه با موفقیت کامل شد ✓'
              : `تنها ${toPersianDigits(remainingGoal)} گام دیگر تا تکمیل کامل هدف روزانه`}
          </span>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * LAW 6 (Law of Prägnanz — Simple 2D Flat Donut)
 * + LAW 18 (Cognitive Load — Direct End-of-Line Series Labels, No Bottom Legend)
 * ============================================================================ */
export interface CleanPragnanzAndDirectChartsProps {
  donutSegments: Array<{ label: string; value: number; color: string }>;
  trendSeries: Array<{
    month: string;
    inflow: number;
    outflow: number;
    balance: number;
  }>;
  unit: 'IRR' | 'IRT';
}

export const CleanPragnanzAndDirectCharts: React.FC<CleanPragnanzAndDirectChartsProps> = ({
  donutSegments,
  trendSeries,
  unit,
}) => {
  const safeSegments =
    donutSegments.length > 0 && donutSegments.some((s) => s.value > 0)
      ? donutSegments.slice(0, 4)
      : [
          { label: 'فروش و درآمد', value: 52, color: '#2563EB' },
          { label: 'بهای تمام‌شده', value: 28, color: '#60A5FA' },
          { label: 'هزینه‌های عملیاتی', value: 14, color: '#CBD5E1' },
          { label: 'سایر اقلام', value: 6, color: '#0F172A' },
        ];

  const totalDonut = safeSegments.reduce((sum, s) => sum + Math.max(0, s.value), 0) || 1;
  const radius = 44;
  const circumference = 2 * Math.PI * radius;

  // Build SVG polyline points for Law 18 Direct-Labeled Line Chart (zero legend eye-jumping)
  const pointsCount = Math.max(2, trendSeries.length);
  const allVals = trendSeries.flatMap((d) => [d.inflow, d.outflow, d.balance]);
  const maxVal = Math.max(1, ...allVals);
  const minVal = Math.min(0, ...allVals);
  const span = Math.max(1, maxVal - minVal);

  const chartLeft = 18;
  const chartRight = 250; // leave right side space for direct inline text labels
  const chartTop = 18;
  const chartBottom = 132;
  const plotW = chartRight - chartLeft;
  const plotH = chartBottom - chartTop;

  const toCoords = (selector: (d: { inflow: number; outflow: number; balance: number }) => number) =>
    trendSeries.map((d, i) => {
      const x = chartLeft + (i / Math.max(1, pointsCount - 1)) * plotW;
      const y = chartBottom - ((selector(d) - minVal) / span) * plotH;
      return { x, y };
    });

  const inflowPts = toCoords((d) => d.inflow);
  const balancePts = toCoords((d) => d.balance);
  const outflowPts = toCoords((d) => d.outflow);

  const toPath = (pts: Array<{ x: number; y: number }>) =>
    pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  const lastInflowY = inflowPts[inflowPts.length - 1]?.y ?? 42;
  const lastBalanceY = balancePts[balancePts.length - 1]?.y ?? 76;
  const lastOutflowY = outflowPts[outflowPts.length - 1]?.y ?? 108;

  // Prevent vertical label collision on the right edge
  const sortedLabels = [
    { key: 'inflow', text: 'ورودی نقد', color: '#2563EB', rawY: lastInflowY },
    { key: 'balance', text: 'مانده خالص', color: '#0F172A', rawY: lastBalanceY },
    { key: 'outflow', text: 'خروجی نقد', color: '#94A3B8', rawY: lastOutflowY },
  ].sort((a, b) => a.rawY - b.rawY);

  const adjustedLabels = sortedLabels.map((item, idx) => {
    if (idx === 0) return { ...item, y: Math.max(18, Math.min(128, item.rawY)) };
    const prevY = Math.max(18, Math.min(128, sortedLabels[idx - 1].rawY));
    const y = Math.max(prevY + 18, Math.min(132, item.rawY));
    return { ...item, y };
  });

  let cumulativeOffset = 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
      {/* Law 6 (Prägnanz): Clean flat 2D geometric donut instead of noisy 3D pie */}
      <div className="lg:col-span-5 apex-law-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
            ترکیب ساختار مالی (شکل ساده)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            قرائت فوری سهم بخش‌های اصلی در قالب حلقه ساده دوبعدی
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-5 my-auto">
          <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
              {safeSegments.map((seg, idx) => {
                const frac = Math.max(0, seg.value) / totalDonut;
                const dash = Math.max(0, frac * circumference - 2);
                const strokeDashoffset = -cumulativeOffset;
                cumulativeOffset += frac * circumference;
                return (
                  <circle
                    key={idx}
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="16"
                    strokeDasharray={`${dash} ${circumference}`}
                    strokeDashoffset={strokeDashoffset}
                  />
                );
              })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                سهم کل
              </span>
              <span className="text-sm font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
                {toPersianDigits(100)}٪
              </span>
            </div>
          </div>

          <div className="flex-1 w-full space-y-2.5 min-w-0">
            {safeSegments.map((seg, idx) => {
              const pct = Math.round((Math.max(0, seg.value) / totalDonut) * 100);
              return (
                <div key={idx} className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-2 min-w-0 text-slate-700 dark:text-slate-200">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="truncate font-medium">{seg.label}</span>
                  </span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                    {toPersianDigits(pct)}٪
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Law 18 (Cognitive Load): Direct Inline Series Labels right next to each curve */}
      <div className="lg:col-span-7 apex-law-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              روند جریان نقدی با برچسب مستقیم
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              برچسب هر سری مستقیماً در انتهای خط قرار دارد تا نیازی به جابه‌جایی چشم به راهنمای پایین نباشد
            </p>
          </div>
          {trendSeries.length > 0 && (
            <span className="text-xs font-mono font-bold tabular-nums text-[#2563EB] dark:text-blue-400">
              تراز اخیر: {formatCompactMoney(trendSeries[trendSeries.length - 1].balance, unit)}
            </span>
          )}
        </div>

        <div className="w-full overflow-hidden">
          <svg
            viewBox="0 0 330 156"
            className="w-full h-44"
            role="img"
            aria-label="نمودار روند نقدینگی با برچسب مستقیم"
          >
            {/* Subtle horizontal reference grid */}
            {[28, 64, 100, 132].map((yLine) => (
              <line
                key={yLine}
                x1={chartLeft}
                y1={yLine}
                x2={chartRight}
                y2={yLine}
                stroke="currentColor"
                className="text-slate-200 dark:text-slate-800"
                strokeWidth="1"
              />
            ))}

            {/* Curves */}
            {outflowPts.length >= 2 && (
              <path
                d={toPath(outflowPts)}
                fill="none"
                stroke="#94A3B8"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            {balancePts.length >= 2 && (
              <path
                d={toPath(balancePts)}
                fill="none"
                className="stroke-slate-900 dark:stroke-slate-200"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            {inflowPts.length >= 2 && (
              <path
                d={toPath(inflowPts)}
                fill="none"
                stroke="#2563EB"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Direct End-of-Line Labels (Cognitive Load Law 18) */}
            {adjustedLabels.map((lbl) => (
              <g key={lbl.key}>
                <circle
                  cx={chartRight}
                  cy={lbl.rawY}
                  r="3.2"
                  fill={lbl.key === 'balance' ? undefined : lbl.color}
                  className={lbl.key === 'balance' ? 'fill-slate-900 dark:fill-slate-200' : undefined}
                />
                <text
                  x={chartRight + 8}
                  y={lbl.y + 4}
                  fontSize="10.5"
                  fontWeight="700"
                  fill={lbl.key === 'balance' ? undefined : lbl.color}
                  className={lbl.key === 'balance' ? 'fill-slate-900 dark:fill-slate-200' : undefined}
                >
                  {lbl.text}
                </text>
              </g>
            ))}

            {/* X-axis month captions */}
            {trendSeries.map((d, i) => {
              const x = chartLeft + (i / Math.max(1, pointsCount - 1)) * plotW;
              if (pointsCount > 6 && i % 2 !== 0 && i !== pointsCount - 1) return null;
              return (
                <text
                  key={`${d.month}-${i}`}
                  x={x}
                  y={150}
                  textAnchor="middle"
                  fontSize="9.5"
                  className="fill-slate-400 dark:fill-slate-500"
                >
                  {d.month}
                </text>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * LAW 16 (Uniform Connectedness)
 * Horizontal connected timeline with continuous linking line between stages
 * (Used on Invoices lifecycle and Cheque lifecycle)
 * ============================================================================ */
export interface ConnectedStepItem {
  id: string;
  label: string;
  state: 'done' | 'active' | 'pending' | 'danger';
}

export const ConnectedStatusStepper: React.FC<{
  steps: ConnectedStepItem[];
  compact?: boolean;
}> = ({ steps, compact = false }) => {
  return (
    <div
      className={`w-full flex items-center justify-between gap-1 ${compact ? 'py-1' : 'py-2'}`}
      role="list"
      aria-label="خط زمان وضعیت پیوسته"
    >
      {steps.map((step, idx) => {
        const isLast = idx === steps.length - 1;
        const lineDone = step.state === 'done';
        return (
          <React.Fragment key={step.id}>
            <div className="flex flex-col items-center gap-1 min-w-0 shrink-0" role="listitem">
              <span
                className={`${compact ? 'w-5 h-5' : 'w-6 h-6'} rounded-full inline-flex items-center justify-center transition-colors ${
                  step.state === 'done'
                    ? 'bg-[#2563EB] text-white'
                    : step.state === 'active'
                      ? 'bg-[#2563EB] text-white ring-4 ring-blue-500/20'
                      : step.state === 'danger'
                        ? 'bg-rose-600 text-white ring-4 ring-rose-500/20'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-400'
                }`}
              >
                {step.state === 'done' || step.state === 'active' ? (
                  <Check className={compact ? 'w-3 h-3 stroke-[3]' : 'w-3.5 h-3.5 stroke-[3]'} />
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-current" />
                )}
              </span>
              <span
                className={`${compact ? 'text-[10px]' : 'text-[11px]'} font-semibold whitespace-nowrap ${
                  step.state === 'pending'
                    ? 'text-slate-400 dark:text-slate-500'
                    : step.state === 'danger'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-800 dark:text-slate-200'
                }`}
              >
                {step.label}
              </span>
            </div>

            {/* Uniform Connectedness linking line */}
            {!isLast && (
              <div
                aria-hidden="true"
                className={`flex-1 h-[2.5px] rounded-full -mt-4 transition-colors ${
                  lineDone ? 'bg-[#2563EB]' : 'bg-slate-200 dark:bg-slate-700'
                }`}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
};

/* ============================================================================
 * LAW 8 (Progressive Disclosure)
 * Clean expandable disclosure block: "گزینه‌های بیشتر ›"
 * ============================================================================ */
export const ProgressiveDisclosurePanel: React.FC<{
  label?: string;
  openLabel?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}> = ({
  label = 'گزینه‌های بیشتر (توضیحات، تخفیف و جزئیات تکمیلی)',
  openLabel = 'بستن گزینه‌های تکمیلی',
  defaultOpen = false,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="space-y-2.5">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-bold text-[#2563EB] dark:text-blue-400 hover:underline cursor-pointer"
      >
        <span>{open ? openLabel : label}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="pt-1 space-y-3">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

/* ============================================================================
 * LAW 5 (Tesler's Law — Auto-Detected Smart Defaults with Checkmarks)
 * Shows what the app has already configured automatically so user doesn't have to.
 * ============================================================================ */
export const TeslerAutoDefaultsStrip: React.FC<{
  items: Array<{ label: string; value: string }>;
}> = ({ items }) => {
  return (
    <div className="rounded-xl border border-slate-200/85 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-900/60 p-3 space-y-2">
      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
        تنظیم خودکار توسط سامانه (بدون نیاز به انتخاب دستی)
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {items.map((item, idx) => (
          <div
            key={idx}
            className="rounded-lg bg-white dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 px-2.5 py-2 flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <div className="text-[10px] text-slate-400">{item.label}</div>
              <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                {item.value}
              </div>
            </div>
            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
};

/* ============================================================================
 * LAW 17 (Paradox of the Active User)
 * Inline contextual hint pointing directly at the action button in empty states
 * instead of blocking modal "Quick tour" dialogs.
 * ============================================================================ */
export const InlineActiveUserHint: React.FC<{
  emptyTitle: string;
  hintText: string;
  actionLabel: string;
  onAction: () => void;
}> = ({ emptyTitle, hintText, actionLabel, onAction }) => {
  return (
    <div className="py-10 px-4 text-center flex flex-col items-center justify-center gap-4">
      <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{emptyTitle}</p>

      <div className="inline-flex flex-wrap items-center justify-center gap-2.5">
        <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold shadow-sm">
          <span>{hintText}</span>
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
        </span>

        <button
          type="button"
          onClick={onAction}
          aria-label={actionLabel}
          className="h-11 px-4 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-md transition-all cursor-pointer active:scale-95"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>{actionLabel}</span>
        </button>
      </div>
    </div>
  );
};

/* ============================================================================
 * LAW 20 (Peak-End Rule)
 * Memorable, crisp completion card: prominent emerald checkmark, large tabular
 * formatted amount, counterparty summary, and single calm completion action.
 * ============================================================================ */
export const PeakEndCompletionCard: React.FC<{
  title: string;
  amountIrr: number;
  unit: 'IRR' | 'IRT';
  counterpartyLabel: string;
  referenceText?: string;
  onDone: () => void;
  onCreateAnother?: () => void;
}> = ({
  title,
  amountIrr,
  unit,
  counterpartyLabel,
  referenceText,
  onDone,
  onCreateAnother,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.92, y: 14 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 380, damping: 26 }}
      className="py-6 px-4 flex flex-col items-center text-center gap-4"
    >
      <motion.div
        initial={{ scale: 0.4, rotate: -18 }}
        animate={{ scale: [0.4, 1.15, 1], rotate: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="w-16 h-16 rounded-full bg-emerald-500 text-white shadow-[0_12px_28px_-6px_rgba(16,185,129,0.55)] flex items-center justify-center"
      >
        <CheckCircle2 className="w-9 h-9 stroke-[2.5]" />
      </motion.div>

      <div className="space-y-1.5">
        <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">{title}</div>
        <div className="text-2xl sm:text-3xl font-black font-mono tabular-nums text-slate-900 dark:text-white">
          <AnimatedMetricValue value={formatMoney(amountIrr, unit)} />
        </div>
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
          {counterpartyLabel}
        </p>
        {referenceText && (
          <p className="text-xs text-slate-400 dark:text-slate-500 tabular-nums">
            {referenceText}
          </p>
        )}
      </div>

      <div className="w-full max-w-xs flex flex-col sm:flex-row gap-2 pt-2">
        <button
          type="button"
          onClick={onDone}
          className="flex-1 min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold transition-colors cursor-pointer"
        >
          تأیید و بستن
        </button>
        {onCreateAnother && (
          <button
            type="button"
            onClick={onCreateAnother}
            className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>ثبت مورد بعدی</span>
          </button>
        )}
      </div>
    </motion.div>
  );
};
