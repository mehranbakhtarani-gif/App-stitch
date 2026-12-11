import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface SegmentedStripItem {
  value: string;
  label: React.ReactNode;
  disabled?: boolean;
}

interface ScrollableSegmentedStripProps {
  items: SegmentedStripItem[];
  value: string | null;
  onValueChange: (value: string) => void;
  'aria-label': string;
  size?: 'sm' | 'md' | 'lg';
  tabWidth?: string;
  className?: string;
  centerWhenFits?: boolean;
  /** Default true for RTL Persian layout when items are passed with `.reverse()` inside `dir="ltr"` */
  rtlReversed?: boolean;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', { shell: string; track: string; tab: string }> = {
  sm: {
    shell: 'p-1 rounded-2xl gap-0.5',
    track: 'gap-0.5',
    tab: 'min-h-[32px] px-3 py-1 text-[11.5px] rounded-xl',
  },
  md: {
    shell: 'p-1 rounded-2xl gap-1',
    track: 'gap-1',
    tab: 'min-h-[36px] px-3.5 py-1.5 text-xs rounded-xl',
  },
  lg: {
    shell: 'p-1.5 rounded-2xl gap-1',
    track: 'gap-1',
    tab: 'min-h-[40px] px-4 py-2 text-xs rounded-xl',
  },
};

/**
 * Ultra-fluid 120fps GPU-composited horizontal segmented tab strip.
 * - Replaces heavy SVG-lens Glisse `<SegmentedControl>` with a pure GPU `translate3d` sliding capsule
 * - Smoothly animates active indicator width + horizontal slide with zero SVG/backdrop-filter overhead
 * - Native horizontal touch/wheel scroll + automatic active tab centering + crisp chevron buttons
 */
export const ScrollableSegmentedStrip: React.FC<ScrollableSegmentedStripProps> = ({
  items,
  value,
  onValueChange,
  'aria-label': ariaLabel,
  size = 'sm',
  tabWidth,
  className = '',
  centerWhenFits = true,
  rtlReversed = true,
}) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const buttonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const hasMeasuredPillRef = useRef(false);

  const [overflowState, setOverflowState] = useState<{
    isOverflowing: boolean;
    canScrollLeft: boolean;
    canScrollRight: boolean;
  }>({
    isOverflowing: false,
    canScrollLeft: false,
    canScrollRight: false,
  });

  const updatePillPosition = useCallback((animate: boolean) => {
    const pill = pillRef.current;
    const track = trackRef.current;
    if (!pill || !track) return;

    const activeBtn = value !== null ? buttonRefs.current.get(value) : undefined;
    if (!activeBtn) {
      pill.style.opacity = '0';
      return;
    }

    const left = activeBtn.offsetLeft;
    const width = activeBtn.offsetWidth;
    if (width <= 0) return;

    if (!animate || !hasMeasuredPillRef.current) {
      pill.style.transition = 'none';
      pill.style.width = `${width}px`;
      pill.style.transform = `translate3d(${left}px, 0, 0)`;
      pill.style.opacity = '1';
      // Force style commit before enabling animated transitions on future switches
      void pill.offsetWidth;
      hasMeasuredPillRef.current = true;
      return;
    }

    pill.style.transition =
      'transform var(--apex-tab-pill-duration, 240ms) cubic-bezier(0.22, 1, 0.36, 1), width var(--apex-tab-pill-duration, 240ms) cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms ease';
    pill.style.width = `${width}px`;
    pill.style.transform = `translate3d(${left}px, 0, 0)`;
    pill.style.opacity = '1';
  }, [value]);

  const measureOverflow = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const isOverflowing = maxScroll > 6;
    if (!isOverflowing) {
      setOverflowState((prev) =>
        !prev.isOverflowing && !prev.canScrollLeft && !prev.canScrollRight
          ? prev
          : { isOverflowing: false, canScrollLeft: false, canScrollRight: false }
      );
      return;
    }
    const left = el.scrollLeft;
    const canScrollLeft = left > 4;
    const canScrollRight = left < maxScroll - 4;
    setOverflowState((prev) =>
      prev.isOverflowing === isOverflowing &&
      prev.canScrollLeft === canScrollLeft &&
      prev.canScrollRight === canScrollRight
        ? prev
        : { isOverflowing, canScrollLeft, canScrollRight }
    );
  }, []);

  // Measure and animate pill position cleanly whenever active tab or item set changes
  useLayoutEffect(() => {
    updatePillPosition(hasMeasuredPillRef.current);
  }, [value, items.length, tabWidth, size, updatePillPosition]);

  // Align RTL reversed strip on initial mount or when item set changes without aborting active tab transitions
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const raf = window.requestAnimationFrame(() => {
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      if (maxScroll > 6 && rtlReversed) {
        el.scrollLeft = maxScroll;
      }
      measureOverflow();
      if (!hasMeasuredPillRef.current) {
        updatePillPosition(false);
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [items.length, rtlReversed, measureOverflow, updatePillPosition]);

  // Keep active tab centered into view when value changes
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    if (maxScroll <= 6) return;
    const raf = window.requestAnimationFrame(() => {
      const activeBtn = value !== null ? buttonRefs.current.get(value) : undefined;
      if (activeBtn) {
        const target = Math.max(
          0,
          Math.min(maxScroll, activeBtn.offsetLeft - el.clientWidth / 2 + activeBtn.offsetWidth / 2)
        );
        el.scrollTo({ left: target, behavior: 'smooth' });
      }
      measureOverflow();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [value, measureOverflow]);

  useEffect(() => {
    const el = scrollerRef.current;
    const track = trackRef.current;
    if (!el) return;
    measureOverflow();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        measureOverflow();
        updatePillPosition(false);
      });
      ro.observe(el);
      if (track) ro.observe(track);
    }
    const onResize = () => {
      measureOverflow();
      updatePillPosition(false);
    };
    window.addEventListener('resize', onResize, { passive: true });
    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (cancelled) return;
        measureOverflow();
        updatePillPosition(false);
      });
    }
    return () => {
      cancelled = true;
      ro?.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [measureOverflow, updatePillPosition]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = scrollerRef.current;
    if (!el) return;
    if (el.scrollWidth <= el.clientWidth + 4) return;
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(delta) > 0) {
      el.scrollLeft += delta;
      measureOverflow();
    }
  };

  const scrollByStep = (dir: 'left' | 'right') => {
    const el = scrollerRef.current;
    if (!el) return;
    const step = Math.max(130, Math.round(el.clientWidth * 0.6));
    el.scrollBy({ left: dir === 'left' ? -step : step, behavior: 'smooth' });
  };

  const sizeTokens = SIZE_CLASSES[size];
  const edgeFadeMask = overflowState.isOverflowing
    ? overflowState.canScrollLeft && overflowState.canScrollRight
      ? 'linear-gradient(to right, transparent 0px, black 14px, black calc(100% - 14px), transparent 100%)'
      : overflowState.canScrollLeft
        ? 'linear-gradient(to right, transparent 0px, black 14px, black 100%)'
        : overflowState.canScrollRight
          ? 'linear-gradient(to right, black 0px, black calc(100% - 14px), transparent 100%)'
          : undefined
    : undefined;

  return (
    <div
      dir="ltr"
      className={`apex-strip-shell relative min-w-0 max-w-full flex items-center overflow-hidden ${sizeTokens.shell} ${className}`}
    >
      {overflowState.isOverflowing && (
        <button
          type="button"
          onClick={() => scrollByStep('left')}
          disabled={!overflowState.canScrollLeft}
          aria-label="اسکرول به چپ"
          className={`inline-flex items-center justify-center w-7 self-stretch rounded-xl border transition-all shrink-0 z-10 ${
            overflowState.canScrollLeft
              ? 'bg-white/85 dark:bg-white/[0.08] border-slate-200/75 dark:border-white/[0.1] text-slate-700 dark:text-slate-100 shadow-xs hover:bg-white dark:hover:bg-white/[0.14] active:scale-95 cursor-pointer'
              : 'bg-transparent border-transparent text-slate-500 dark:text-slate-600 opacity-35 cursor-default'
          }`}
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
      )}

      <div
        ref={scrollerRef}
        onScroll={measureOverflow}
        onWheel={handleWheel}
        onPointerDownCapture={(e) => e.stopPropagation()}
        onTouchMoveCapture={(e) => e.stopPropagation()}
        style={
          edgeFadeMask
            ? {
                maskImage: edgeFadeMask,
                WebkitMaskImage: edgeFadeMask,
              }
            : undefined
        }
        className={`apex-hscroll-strip snap-x snap-proximity no-scrollbar min-w-0 flex-1 overflow-x-auto overflow-y-hidden ${
          centerWhenFits && !overflowState.isOverflowing ? 'flex justify-center' : 'flex justify-start'
        }`}
      >
        <div
          ref={trackRef}
          role="tablist"
          aria-label={ariaLabel}
          className={`relative inline-flex shrink-0 items-center ${sizeTokens.track}`}
        >
          {/* GPU-Composited Sliding Active Capsule (replaces .lg-tab[data-selected] lens) */}
          <span
            ref={pillRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-0 left-0 rounded-xl bg-white dark:bg-[#3B66F5] border border-[#3B66F5]/20 dark:border-[#6087FF]/45 shadow-[0_2px_10px_-2px_rgba(59,102,245,0.22),0_1px_2px_rgba(15,23,42,0.06)] dark:shadow-[0_4px_14px_-3px_rgba(59,102,245,0.45)] will-change-transform"
            style={{ opacity: 0, width: 0, transform: 'translate3d(0px, 0, 0)' }}
          />

          {items.map((item) => {
            const isSelected = item.value === value;
            return (
              <button
                key={item.value}
                ref={(node) => {
                  if (node) buttonRefs.current.set(item.value, node);
                  else buttonRefs.current.delete(item.value);
                }}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-selected={isSelected ? '' : undefined}
                disabled={item.disabled}
                onClick={() => {
                  if (!item.disabled && item.value !== value) {
                    onValueChange(item.value);
                  }
                }}
                style={tabWidth ? { minWidth: tabWidth } : undefined}
                className={`snap-start apex-squash-press relative z-10 inline-flex items-center justify-center whitespace-nowrap select-none font-medium transition-colors duration-150 ${sizeTokens.tab} ${
                  isSelected
                    ? 'text-[#2554EB] dark:text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                } ${item.disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {overflowState.isOverflowing && (
        <button
          type="button"
          onClick={() => scrollByStep('right')}
          disabled={!overflowState.canScrollRight}
          aria-label="اسکرول به راست"
          className={`inline-flex items-center justify-center w-7 self-stretch rounded-xl border transition-all shrink-0 z-10 ${
            overflowState.canScrollRight
              ? 'bg-white/85 dark:bg-white/[0.08] border-slate-200/75 dark:border-white/[0.1] text-slate-700 dark:text-slate-100 shadow-xs hover:bg-white dark:hover:bg-white/[0.14] active:scale-95 cursor-pointer'
              : 'bg-transparent border-transparent text-slate-500 dark:text-slate-600 opacity-35 cursor-default'
          }`}
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};

export default ScrollableSegmentedStrip;
