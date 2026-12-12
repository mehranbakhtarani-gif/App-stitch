import React, { useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, type Variants } from 'framer-motion';
import {
  closestCenter,
  defaultDropAnimationSideEffects,
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  DropAnimation,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Maximize2,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import type { DashboardKpiCardId } from '../../lib/dashboardLayout';
import { BentoKpiCardSkeleton } from './DashboardCardSkeletons';
import { AnimatedMetricValue } from '../ui/AnimatedMetricValue';
import { useAdaptivePerformance } from '../../lib/smartMotion';

export type SparklineTone = 'emerald' | 'indigo' | 'coral';

export interface BentoSummaryCardItem {
  id: DashboardKpiCardId;
  kicker?: string;
  title: string;
  amount: string;
  unitText: string;
  badgeText: string;
  tone: SparklineTone;
  amountAccent?: 'default' | 'indigo' | 'emerald' | 'coral';
  surfaceToneClass?: string;
  subtext?: string;
  sparkline: number[];
  /** Optional prior-period sparkline points for Period-over-Period overlay */
  previousSparkline?: number[];
  /** Percentage change vs previous period (e.g. +14.2 or -6.5) */
  periodDeltaPct?: number;
  /** Human-readable prior period value label */
  previousPeriodText?: string;
  onClick: () => void;
}

function buildSmoothSparklinePaths(values: number[], width = 260, height = 46): {
  linePath: string;
  areaPath: string;
} {
  const safe = values.length >= 2 ? values : [12, 18, 15, 22, 20, 28, 26, 34];
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const range = max - min || 1;
  const padY = 6;
  const usableH = height - padY * 2;
  const stepX = width / (safe.length - 1);

  const pts = safe.map((v, i) => ({
    x: Number((i * stepX).toFixed(2)),
    y: Number((height - padY - ((v - min) / range) * usableH).toFixed(2)),
  }));

  let line = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cx = Number(((p0.x + p1.x) / 2).toFixed(2));
    line += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }

  const area = `${line} L ${pts[pts.length - 1].x} ${height} L ${pts[0].x} ${height} Z`;
  return { linePath: line, areaPath: area };
}

const TONE_CONFIG: Record<
  SparklineTone,
  {
    stroke: string;
    glow: string;
    trendText: string;
  }
> = {
  emerald: {
    stroke: '#34D399',
    glow: 'rgba(52, 211, 153, 0.40)',
    trendText: 'text-emerald-700 dark:text-[#34D399]',
  },
  indigo: {
    stroke: '#38BDF8',
    glow: 'rgba(103, 232, 249, 0.42)',
    trendText: 'text-[#00668A] dark:text-[#67E8F9]',
  },
  coral: {
    stroke: '#FB7185',
    glow: 'rgba(251, 113, 133, 0.38)',
    trendText: 'text-rose-600 dark:text-[#FB7185]',
  },
};

const dropAnimation: DropAnimation = {
  duration: 210,
  easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  sideEffects: defaultDropAnimationSideEffects({
    styles: {
      active: {
        opacity: '0.32',
      },
    },
  }),
};

function buildAlignedSparklinePaths(
  current: number[],
  previous?: number[],
  width = 260,
  height = 46
): {
  linePath: string;
  areaPath: string;
  prevLinePath: string | null;
} {
  const safeCur = current.length >= 2 ? current : [12, 18, 15, 22, 20, 28, 26, 34];
  const safePrev = previous && previous.length >= 2 ? previous : null;
  const allVals = safePrev ? [...safeCur, ...safePrev] : safeCur;
  const min = Math.min(...allVals);
  const max = Math.max(...allVals);
  const range = max - min || 1;
  const padY = 6;
  const usableH = height - padY * 2;

  const toPath = (vals: number[]) => {
    const stepX = width / (vals.length - 1);
    const pts = vals.map((v, i) => ({
      x: Number((i * stepX).toFixed(2)),
      y: Number((height - padY - ((v - min) / range) * usableH).toFixed(2)),
    }));
    let line = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = Number(((p0.x + p1.x) / 2).toFixed(2));
      line += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    const area = `${line} L ${pts[pts.length - 1].x} ${height} L ${pts[0].x} ${height} Z`;
    return { line, area };
  };

  const cur = toPath(safeCur);
  const prev = safePrev ? toPath(safePrev) : null;
  return {
    linePath: cur.line,
    areaPath: cur.area,
    prevLinePath: prev ? prev.line : null,
  };
}

const SparklineSvg: React.FC<{
  data: number[];
  previousData?: number[];
  showComparison?: boolean;
  compact?: boolean;
  tone: SparklineTone;
}> = ({ data, previousData, showComparison = false, compact = false, tone }) => {
  const uid = useId().replace(/:/g, '');
  const { renderQuality, effectiveTier, hardwareHint } = useAdaptivePerformance();
  const skipMotion =
    renderQuality === 'max_performance' ||
    effectiveTier === 'eco' ||
    hardwareHint.prefersReducedMotion;
  const cfg = TONE_CONFIG[tone];
  const { linePath, areaPath, prevLinePath } = showComparison
    ? buildAlignedSparklinePaths(data, previousData)
    : { ...buildSmoothSparklinePaths(data), prevLinePath: null };

  return (
    <div
      className={`w-full overflow-hidden ${compact ? 'h-8 mt-2' : 'h-11 mt-3'}`}
      dir="ltr"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 260 46"
        preserveAspectRatio="none"
        className="w-full h-full overflow-visible"
      >
        <defs>
          <linearGradient id={`sparkGrad-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={cfg.stroke} stopOpacity="0.28" />
            <stop offset="100%" stopColor={cfg.stroke} stopOpacity="0.01" />
          </linearGradient>
          <filter id={`sparkGlow-${uid}`} x="-10%" y="-30%" width="120%" height="160%">
            <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor={cfg.glow} />
          </filter>
        </defs>
        <motion.path
          d={areaPath}
          fill={`url(#sparkGrad-${uid})`}
          initial={false}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        />
        {showComparison && prevLinePath && (
          <motion.path
            d={prevLinePath}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.38"
            strokeWidth="1.6"
            strokeDasharray="4 3"
            strokeLinecap="round"
            initial={false}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2 }}
            className="text-slate-500 dark:text-slate-300"
          />
        )}
        <motion.path
          d={linePath}
          fill="none"
          stroke={cfg.stroke}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter={skipMotion ? undefined : `url(#sparkGlow-${uid})`}
          initial={false}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
    </div>
  );
};

interface KpiCardContentProps {
  card: BentoSummaryCardItem;
  isCustomizing: boolean;
  isDragging?: boolean;
  isOverlay?: boolean;
  balanceGlowClass?: string;
  showPeriodComparison?: boolean;
  compact?: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMoveStep?: (id: DashboardKpiCardId, direction: 'up' | 'down') => void;
  onExpand?: (id: DashboardKpiCardId) => void;
  onCustomize?: (id: DashboardKpiCardId) => void;
  onRemove?: (id: DashboardKpiCardId) => void;
  dragHandleRef?: (element: HTMLElement | null) => void;
  dragHandleProps?: React.ButtonHTMLAttributes<HTMLButtonElement>;
}

const KpiCardSurface: React.FC<KpiCardContentProps> = ({
  card,
  isCustomizing,
  isDragging = false,
  isOverlay = false,
  balanceGlowClass: _balanceGlowClass = 'apex-bento-glow-neutral',
  showPeriodComparison = false,
  compact = false,
  canMoveUp = false,
  canMoveDown = false,
  onMoveStep,
  onExpand,
  onCustomize,
  onRemove,
  dragHandleRef,
  dragHandleProps,
}) => {
  const cfg = TONE_CONFIG[card.tone];
  const amountColor =
    card.amountAccent === 'indigo'
      ? 'text-[#00668A] dark:text-[#67E8F9]'
      : card.amountAccent === 'emerald'
        ? 'text-emerald-700 dark:text-[#34D399]'
        : card.amountAccent === 'coral'
          ? 'text-rose-600 dark:text-[#FB7185]'
          : 'text-[#141C27] dark:text-[#F8FAFC]';

  const stopPointer = (e: React.PointerEvent) => {
    e.stopPropagation();
  };

  return (
    <div
      role="button"
      tabIndex={0}
      style={{ borderRadius: compact ? 20 : 24 }}
      onClick={() => {
        if (!isCustomizing && !isDragging) {
          card.onClick();
        }
      }}
      onKeyDown={(e) => {
        if (!isCustomizing && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          card.onClick();
        }
      }}
      data-hover-elevate={isDragging || isOverlay || isCustomizing ? 'off' : 'on'}
      className={`group relative h-full glass-panel glisse-card-elevate ${card.surfaceToneClass || ''} ${
        compact ? 'p-3.5 pb-2.5 sm:p-4 sm:pb-3' : 'p-4 pb-3 sm:p-5 sm:pb-3.5'
      } flex flex-col justify-between text-right overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/50 ${
        isOverlay
          ? 'ring-2 ring-cyan-400/60 shadow-2xl cursor-grabbing bg-white/95 dark:bg-[#121C2A]/95'
          : isDragging
            ? 'border-dashed border-sky-400 shadow-none'
            : isCustomizing
              ? 'ring-1 ring-dashed ring-sky-400/70 select-none'
              : 'cursor-pointer'
      }`}
    >
      {/* Header Row with Drag Handle, Direct Step Buttons, Expand, Customize & Delete */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          {card.kicker && (
            <div className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 leading-snug mb-1">
              {card.kicker}
            </div>
          )}
          <div className="text-xs font-medium text-slate-600 dark:text-slate-300 leading-snug">
            {card.title}
          </div>
        </div>
        <div className="inline-flex items-center gap-1 -mt-1 -ml-1 shrink-0">
          {isCustomizing && !isOverlay && onMoveStep && (
            <>
              <button
                type="button"
                disabled={!canMoveUp}
                onPointerDown={stopPointer}
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveStep(card.id, 'up');
                }}
                title={`انتقال «${card.title}» به بالا`}
                aria-label={`انتقال کارت ${card.title} به بالا`}
                className="h-8 w-8 rounded-lg border border-slate-200/80 dark:border-white/[0.12] bg-white/80 dark:bg-[#0B131E]/75 text-slate-600 dark:text-slate-300 hover:text-[#00668A] dark:hover:text-[#67E8F9] disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center justify-center cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5 shrink-0" />
              </button>
              <button
                type="button"
                disabled={!canMoveDown}
                onPointerDown={stopPointer}
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveStep(card.id, 'down');
                }}
                title={`انتقال «${card.title}» به پایین`}
                aria-label={`انتقال کارت ${card.title} به پایین`}
                className="h-8 w-8 rounded-lg border border-slate-200/80 dark:border-white/[0.12] bg-white/80 dark:bg-[#0B131E]/75 text-slate-600 dark:text-slate-300 hover:text-[#00668A] dark:hover:text-[#67E8F9] disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center justify-center cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5 shrink-0" />
              </button>
            </>
          )}
          {onCustomize && !isOverlay && (
            <button
              type="button"
              onPointerDown={stopPointer}
              onClick={(e) => {
                e.stopPropagation();
                onCustomize(card.id);
              }}
              title={`تنظیمات کارت «${card.title}»`}
              aria-label={`تنظیمات کارت ${card.title}`}
              className={`h-8 w-8 rounded-lg border inline-flex items-center justify-center transition-colors cursor-pointer ${
                isCustomizing
                  ? 'border-[#00668A]/35 dark:border-cyan-300/45 bg-white/85 dark:bg-sky-400/15 text-[#00668A] dark:text-[#67E8F9]'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-[#00668A] dark:hover:text-[#67E8F9] hover:bg-slate-100/75 dark:hover:bg-white/[0.08]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}
          {isCustomizing && !isOverlay && onRemove && (
            <button
              type="button"
              onPointerDown={stopPointer}
              onClick={(e) => {
                e.stopPropagation();
                onRemove(card.id);
              }}
              title={`حذف کارت «${card.title}»`}
              aria-label={`حذف کارت ${card.title}`}
              className="h-8 w-8 rounded-lg border border-slate-200/80 dark:border-white/[0.12] bg-white/80 dark:bg-[#0B131E]/75 text-slate-500 hover:text-rose-600 dark:hover:text-[#FB7185] inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}
          {onExpand && !isOverlay && (
            <button
              type="button"
              onPointerDown={stopPointer}
              onClick={(e) => {
                e.stopPropagation();
                onExpand(card.id);
              }}
              title={`نمایش «${card.title}» در ابعاد کامل`}
              aria-label={`نمایش در ابعاد کامل ${card.title}`}
              className="h-8 w-8 rounded-lg border border-transparent text-slate-500 dark:text-slate-400 hover:text-[#00668A] dark:hover:text-[#67E8F9] hover:bg-slate-100/75 dark:hover:bg-white/[0.08] inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/50"
            >
              <Maximize2 className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}
          <button
            ref={dragHandleRef}
            type="button"
            data-drag-handle="true"
            onClick={(e) => e.stopPropagation()}
            title={`کشیدن برای جابه‌جایی کارت «${card.title}»`}
            aria-label={`جابه‌جایی کارت ${card.title}`}
            {...dragHandleProps}
            className={`h-8 w-8 rounded-lg border inline-flex items-center justify-center touch-none select-none shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/50 ${
              isOverlay
                ? 'cursor-grabbing bg-[#00668A] dark:bg-sky-400 border-cyan-300 text-white dark:text-[#00354A]'
                : isCustomizing
                  ? 'cursor-grab bg-sky-400/15 border-[#00668A]/35 dark:border-cyan-300/45 text-[#00668A] dark:text-[#67E8F9] hover:bg-sky-400/25'
                  : 'cursor-grab border-transparent text-slate-500 dark:text-slate-400 hover:text-[#00668A] dark:hover:text-[#67E8F9] hover:bg-slate-100/75 dark:hover:bg-white/[0.08]'
            }`}
          >
            <GripVertical className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Value + Clean Unboxed Trend Metadata Row */}
      <div className={`${compact ? 'mt-2' : 'mt-3'} flex items-baseline justify-between gap-2 flex-wrap`}>
        <div className="flex items-baseline gap-1.5 min-w-0 flex-wrap">
          <AnimatedMetricValue
            value={card.amount}
            className={`${
              compact ? 'text-lg sm:text-[21px]' : 'text-xl sm:text-2xl xl:text-[26px]'
            } font-extrabold tracking-tight tabular-nums font-code break-words ${amountColor}`}
          />
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
            {card.unitText}
          </span>
        </div>

        <span
          className={`text-[11px] font-bold tabular-nums font-code whitespace-nowrap shrink-0 ${cfg.trendText}`}
        >
          {card.badgeText}
        </span>
      </div>

      {card.subtext && (
        <div className={`${compact ? 'mt-1 text-[10.5px]' : 'mt-1.5 text-[11px]'} text-slate-500 dark:text-slate-400 leading-snug tabular-nums truncate`}>
          {card.subtext}
        </div>
      )}

      {/* Period-over-Period Comparison Delta Row */}
      {showPeriodComparison && typeof card.periodDeltaPct === 'number' && (
        <div className="mt-1.5 flex items-center justify-between gap-2 text-[10.5px] pt-1.5 border-t border-slate-200/70 dark:border-slate-800/80 tabular-nums">
          <span className="text-slate-500 dark:text-slate-400 leading-snug">
            {card.previousPeriodText || 'نسبت به دوره قبل (خط‌چین)'}
          </span>
          <span
            className={`font-code font-bold whitespace-nowrap shrink-0 ${
              card.periodDeltaPct >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
            dir="ltr"
          >
            {card.periodDeltaPct >= 0 ? '▲ +' : '▼ '}
            {Math.abs(card.periodDeltaPct).toFixed(1)}%
          </span>
        </div>
      )}

      {/* Smooth SVG Area Sparkline (with optional dashed Period-over-Period comparison line) */}
      <SparklineSvg
        data={card.sparkline}
        previousData={card.previousSparkline}
        showComparison={showPeriodComparison}
        compact={compact}
        tone={card.tone}
      />
    </div>
  );
};

const SortableKpiCard: React.FC<{
  card: BentoSummaryCardItem;
  isCustomizing: boolean;
  isAnyDragging: boolean;
  balanceGlowClass?: string;
  showPeriodComparison?: boolean;
  compact?: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMoveStep?: (id: DashboardKpiCardId, direction: 'up' | 'down') => void;
  onExpand?: (id: DashboardKpiCardId) => void;
  onCustomize?: (id: DashboardKpiCardId) => void;
  onRemove?: (id: DashboardKpiCardId) => void;
}> = ({
  card,
  isCustomizing,
  isAnyDragging,
  balanceGlowClass,
  showPeriodComparison,
  compact,
  canMoveUp,
  canMoveDown,
  onMoveStep,
  onExpand,
  onCustomize,
  onRemove,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: card.id,
    transition: {
      duration: 210,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    },
  });

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-bento-slot="true"
      data-hover-elevate={isDragging || isAnyDragging || isCustomizing ? 'off' : undefined}
      className={`min-w-0 apex-bento-motion-item ${isDragging ? 'z-30 opacity-40' : 'z-0 hover:z-20 focus-within:z-20'}`}
    >
      <KpiCardSurface
        card={card}
        isCustomizing={isCustomizing}
        isDragging={isDragging}
        balanceGlowClass={balanceGlowClass}
        showPeriodComparison={showPeriodComparison}
        compact={compact}
        canMoveUp={canMoveUp}
        canMoveDown={canMoveDown}
        onMoveStep={onMoveStep}
        onExpand={onExpand}
        onCustomize={onCustomize}
        onRemove={onRemove}
        dragHandleRef={setActivatorNodeRef}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
};

export const BentoSummaryCards: React.FC<{
  cards: BentoSummaryCardItem[];
  isLoading?: boolean;
  isCustomizing?: boolean;
  balanceGlowClass?: string;
  showPeriodComparison?: boolean;
  layout?: 'grid' | 'stacked';
  itemVariants?: Variants;
  onReorder?: (activeId: DashboardKpiCardId, overId: DashboardKpiCardId) => void;
  onMoveStep?: (id: DashboardKpiCardId, direction: 'up' | 'down') => void;
  onExpand?: (id: DashboardKpiCardId) => void;
  onCustomize?: (id: DashboardKpiCardId) => void;
  onRemove?: (id: DashboardKpiCardId) => void;
}> = ({
  cards,
  isLoading = false,
  isCustomizing = false,
  balanceGlowClass = 'apex-bento-glow-neutral',
  showPeriodComparison = false,
  layout = 'grid',
  onReorder,
  onMoveStep,
  onExpand,
  onCustomize,
  onRemove,
}) => {
  const [activeId, setActiveId] = useState<DashboardKpiCardId | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 4 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 120, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const itemIds = useMemo(() => cards.map((c) => c.id), [cards]);
  const activeCard = useMemo(
    () => (activeId ? cards.find((c) => c.id === activeId) ?? null : null),
    [activeId, cards]
  );

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as DashboardKpiCardId);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);
    if (over && active.id !== over.id) {
      onReorder?.(active.id as DashboardKpiCardId, over.id as DashboardKpiCardId);
    }
  };

  const containerLayoutClass =
    layout === 'stacked'
      ? 'grid grid-cols-1 min-[520px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-1 gap-2.5 sm:gap-3 h-full'
      : 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4';

  if (isLoading) {
    const skeletonCount = Math.max(3, cards.length);
    return (
      <section
        aria-label="در حال بارگذاری شاخص‌های کلیدی مالی"
        aria-busy="true"
        className={containerLayoutClass}
      >
        {Array.from({ length: skeletonCount }).map((_, idx) => (
          <div key={idx} className="min-w-0">
            <BentoKpiCardSkeleton showPeriodComparison={showPeriodComparison} />
          </div>
        ))}
      </section>
    );
  }

  const overlayPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <DragOverlay dropAnimation={dropAnimation}>
            {activeCard ? (
              <div dir="rtl" className="w-[300px] sm:w-[340px]">
                <KpiCardSurface
                  card={activeCard}
                  isCustomizing={isCustomizing}
                  balanceGlowClass={balanceGlowClass}
                  showPeriodComparison={showPeriodComparison}
                  compact={layout === 'stacked'}
                  isOverlay
                />
              </div>
            ) : null}
          </DragOverlay>,
          document.body
        )
      : null;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveId(null)}
    >
      <SortableContext items={itemIds} strategy={rectSortingStrategy}>
        <section
          aria-label="شاخص‌های کلیدی مالی قابل جابه‌جایی"
          className={containerLayoutClass}
        >
          {cards.map((card, idx) => (
            <SortableKpiCard
              key={card.id}
              card={card}
              isCustomizing={isCustomizing}
              isAnyDragging={activeId !== null}
              balanceGlowClass={balanceGlowClass}
              showPeriodComparison={showPeriodComparison}
              compact={layout === 'stacked'}
              canMoveUp={idx > 0}
              canMoveDown={idx < cards.length - 1}
              onMoveStep={onMoveStep}
              onExpand={onExpand}
              onCustomize={onCustomize}
              onRemove={onRemove}
            />
          ))}
        </section>
      </SortableContext>

      {overlayPortal}
    </DndContext>
  );
};
