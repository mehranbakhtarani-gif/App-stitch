import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export type SmoothSliderTone = 'indigo' | 'teal' | 'amber' | 'rose' | 'emerald' | 'sky';

export interface SmoothSliderProps {
  id?: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  /** Called during drag (throttled via rAF or liveThrottleMs) and guaranteed on commit */
  onChange?: (value: number) => void;
  /** Lightweight live preview callback during active drag (rAF or liveThrottleMs throttled) */
  onLiveChange?: (value: number) => void;
  /** Called synchronously on every drag frame for ultra-cheap direct-DOM text/ref readouts (0 React renders) */
  onImmediateFrame?: (value: number) => void;
  /** Called once when the user finishes dragging or adjusts via keyboard */
  onCommit?: (value: number) => void;
  /** Optional minimum ms between onLiveChange/onChange calls while dragging (0 = every rAF) */
  liveThrottleMs?: number;
  tone?: SmoothSliderTone;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

const TONE_CLASSES: Record<
  SmoothSliderTone,
  { fill: string; thumbBorder: string; focusRing: string; activeGlow: string }
> = {
  indigo: {
    fill: 'from-indigo-500 to-indigo-600 dark:from-indigo-400 dark:to-indigo-500',
    thumbBorder: 'border-indigo-500/85 dark:border-indigo-400',
    focusRing: 'ring-indigo-500/35',
    activeGlow: 'data-[dragging=true]:shadow-[0_0_0_5px_rgba(99,102,241,0.20),0_2px_6px_rgba(15,23,42,0.24)]',
  },
  teal: {
    fill: 'from-teal-500 to-teal-600 dark:from-teal-400 dark:to-teal-500',
    thumbBorder: 'border-teal-600/85 dark:border-teal-400',
    focusRing: 'ring-teal-500/35',
    activeGlow: 'data-[dragging=true]:shadow-[0_0_0_5px_rgba(20,184,166,0.20),0_2px_6px_rgba(15,23,42,0.24)]',
  },
  amber: {
    fill: 'from-amber-400 to-amber-500 dark:from-amber-400 dark:to-amber-500',
    thumbBorder: 'border-amber-500/85 dark:border-amber-400',
    focusRing: 'ring-amber-500/35',
    activeGlow: 'data-[dragging=true]:shadow-[0_0_0_5px_rgba(245,158,11,0.22),0_2px_6px_rgba(15,23,42,0.24)]',
  },
  rose: {
    fill: 'from-rose-500 to-rose-600 dark:from-rose-400 dark:to-rose-500',
    thumbBorder: 'border-rose-500/85 dark:border-rose-400',
    focusRing: 'ring-rose-500/35',
    activeGlow: 'data-[dragging=true]:shadow-[0_0_0_5px_rgba(244,63,94,0.20),0_2px_6px_rgba(15,23,42,0.24)]',
  },
  emerald: {
    fill: 'from-emerald-500 to-emerald-600 dark:from-emerald-400 dark:to-emerald-500',
    thumbBorder: 'border-emerald-500/85 dark:border-emerald-400',
    focusRing: 'ring-emerald-500/35',
    activeGlow: 'data-[dragging=true]:shadow-[0_0_0_5px_rgba(16,185,129,0.20),0_2px_6px_rgba(15,23,42,0.24)]',
  },
  sky: {
    fill: 'from-sky-500 to-sky-600 dark:from-sky-400 dark:to-sky-500',
    thumbBorder: 'border-sky-500/85 dark:border-sky-400',
    focusRing: 'ring-sky-500/35',
    activeGlow: 'data-[dragging=true]:shadow-[0_0_0_5px_rgba(14,165,233,0.20),0_2px_6px_rgba(15,23,42,0.24)]',
  },
};

const THUMB_SIZE_PX = 18;

function clampValue(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

function snapToStep(raw: number, min: number, max: number, step: number): number {
  const safeStep = step > 0 ? step : 1;
  const steps = Math.round((raw - min) / safeStep);
  // Avoid floating-point drift (e.g. 0.30000000000000004)
  const decimals = safeStep < 1 ? Math.min(4, String(safeStep).split('.')[1]?.length ?? 2) : 0;
  const snapped = Number((min + steps * safeStep).toFixed(decimals));
  return clampValue(snapped, min, max);
}

/**
 * True zero-lag 120fps GPU-composited slider:
 * - Captures pointer directly and measures track bounds ONCE on pointerdown (zero layout thrashing)
 * - Drives fill (`scaleX`) and thumb (`translate3d`) directly via DOM refs — ZERO React re-renders during drag
 * - Never animates CSS `left` (strictly GPU-composited transforms only)
 * - Coalesces parent `onLiveChange` / `onChange` via rAF + optional `liveThrottleMs`
 * - Guarantees final exact value flush via `onCommit` on pointer/touch/keyboard release
 */
export const SmoothSlider: React.FC<SmoothSliderProps> = React.memo(
  ({
    id,
    min,
    max,
    step = 1,
    value,
    onChange,
    onLiveChange,
    onImmediateFrame,
    onCommit,
    liveThrottleMs = 0,
    tone = 'indigo',
    disabled = false,
    className = '',
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
  }) => {
    const [isFocused, setIsFocused] = useState(false);

    const rootRef = useRef<HTMLDivElement | null>(null);
    const fillRef = useRef<HTMLDivElement | null>(null);
    const thumbRef = useRef<HTMLSpanElement | null>(null);

    const draggingRef = useRef(false);
    const pointerIdRef = useRef<number | null>(null);
    const trackRectRef = useRef<{ left: number; width: number }>({ left: 0, width: 0 });
    const latestValueRef = useRef(clampValue(value, min, max));
    const lastEmittedRef = useRef(clampValue(value, min, max));
    const lastEmitTsRef = useRef(0);
    const rafIdRef = useRef<number | null>(null);
    const throttleTimerRef = useRef<number | null>(null);

    const onChangeRef = useRef(onChange);
    const onLiveChangeRef = useRef(onLiveChange);
    const onImmediateFrameRef = useRef(onImmediateFrame);
    const onCommitRef = useRef(onCommit);
    onChangeRef.current = onChange;
    onLiveChangeRef.current = onLiveChange;
    onImmediateFrameRef.current = onImmediateFrame;
    onCommitRef.current = onCommit;

    const palette = TONE_CLASSES[tone];

    const paintDirectDom = useCallback(
      (val: number, activeDrag: boolean, trackWidthOverride?: number) => {
        const span = max - min;
        const progress = span > 0 ? Math.min(1, Math.max(0, (val - min) / span)) : 0;
        const fillEl = fillRef.current;
        const thumbEl = thumbRef.current;
        const rootEl = rootRef.current;

        const width =
          trackWidthOverride && trackWidthOverride > 0
            ? trackWidthOverride
            : rootEl?.clientWidth || trackRectRef.current.width || 0;

        if (fillEl) {
          fillEl.style.transition = activeDrag
            ? 'none'
            : 'transform 130ms cubic-bezier(0.22, 1, 0.36, 1)';
          fillEl.style.transform = `scaleX(${progress})`;
        }

        if (thumbEl) {
          const travelPx = Math.max(0, width - THUMB_SIZE_PX);
          const xPx = progress * travelPx;
          thumbEl.style.transition = activeDrag
            ? 'none'
            : 'transform 130ms cubic-bezier(0.22, 1, 0.36, 1)';
          thumbEl.style.transform = `translate3d(${xPx}px, -50%, 0) scale(${activeDrag ? 1.16 : 1})`;
        }

        if (rootEl) {
          rootEl.setAttribute('aria-valuenow', String(val));
        }
      },
      [min, max]
    );

    // Sync visual position on mount, resize, or external value change (when not actively dragging)
    useLayoutEffect(() => {
      if (draggingRef.current) return;
      const clamped = clampValue(value, min, max);
      latestValueRef.current = clamped;
      lastEmittedRef.current = clamped;
      paintDirectDom(clamped, false);
    }, [value, min, max, paintDirectDom]);

    useEffect(() => {
      const rootEl = rootRef.current;
      if (!rootEl || typeof ResizeObserver === 'undefined') return;
      const ro = new ResizeObserver(() => {
        if (!draggingRef.current) {
          paintDirectDom(latestValueRef.current, false, rootEl.clientWidth);
        }
      });
      ro.observe(rootEl);
      return () => ro.disconnect();
    }, [paintDirectDom]);

    useEffect(() => {
      return () => {
        if (rafIdRef.current !== null) {
          window.cancelAnimationFrame(rafIdRef.current);
          rafIdRef.current = null;
        }
        if (throttleTimerRef.current !== null) {
          window.clearTimeout(throttleTimerRef.current);
          throttleTimerRef.current = null;
        }
      };
    }, []);

    const emitLiveValue = useCallback((val: number) => {
      if (val === lastEmittedRef.current) return;
      lastEmittedRef.current = val;
      lastEmitTsRef.current = performance.now();
      onLiveChangeRef.current?.(val);
      onChangeRef.current?.(val);
    }, []);

    const scheduleLiveEmit = useCallback(
      (next: number) => {
        latestValueRef.current = next;
        onImmediateFrameRef.current?.(next);

        if (liveThrottleMs > 0) {
          const now = performance.now();
          const elapsed = now - lastEmitTsRef.current;
          if (elapsed >= liveThrottleMs) {
            if (throttleTimerRef.current !== null) {
              window.clearTimeout(throttleTimerRef.current);
              throttleTimerRef.current = null;
            }
            emitLiveValue(next);
          } else if (throttleTimerRef.current === null) {
            throttleTimerRef.current = window.setTimeout(() => {
              throttleTimerRef.current = null;
              emitLiveValue(latestValueRef.current);
            }, liveThrottleMs - elapsed);
          }
          return;
        }

        if (rafIdRef.current !== null) return;
        rafIdRef.current = window.requestAnimationFrame(() => {
          rafIdRef.current = null;
          emitLiveValue(latestValueRef.current);
        });
      },
      [emitLiveValue, liveThrottleMs]
    );

    const flushCommit = useCallback(() => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      if (throttleTimerRef.current !== null) {
        window.clearTimeout(throttleTimerRef.current);
        throttleTimerRef.current = null;
      }
      const finalVal = latestValueRef.current;
      onImmediateFrameRef.current?.(finalVal);
      if (finalVal !== lastEmittedRef.current) {
        lastEmittedRef.current = finalVal;
        onLiveChangeRef.current?.(finalVal);
        onChangeRef.current?.(finalVal);
      }
      onCommitRef.current?.(finalVal);
    }, []);

    const valueFromClientX = useCallback(
      (clientX: number): number => {
        const { left, width } = trackRectRef.current;
        if (width <= 0) return latestValueRef.current;
        const usableWidth = Math.max(1, width - THUMB_SIZE_PX);
        const ratio = Math.min(1, Math.max(0, (clientX - left - THUMB_SIZE_PX / 2) / usableWidth));
        const raw = min + ratio * (max - min);
        return snapToStep(raw, min, max, step);
      },
      [min, max, step]
    );

    const setActiveVisualClasses = (active: boolean) => {
      const thumbEl = thumbRef.current;
      if (!thumbEl) return;
      thumbEl.dataset.dragging = active ? 'true' : 'false';
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabled) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const rootEl = rootRef.current;
      if (!rootEl) return;

      e.preventDefault();
      rootEl.focus({ preventScroll: true });

      const rect = rootEl.getBoundingClientRect();
      trackRectRef.current = { left: rect.left, width: rect.width };
      draggingRef.current = true;
      pointerIdRef.current = e.pointerId;
      setActiveVisualClasses(true);

      try {
        rootEl.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic pointer capture errors
      }

      const next = valueFromClientX(e.clientX);
      paintDirectDom(next, true, rect.width);
      scheduleLiveEmit(next);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (!draggingRef.current) return;
      if (pointerIdRef.current !== null && e.pointerId !== pointerIdRef.current) return;

      const next = valueFromClientX(e.clientX);
      if (next !== latestValueRef.current) {
        paintDirectDom(next, true, trackRectRef.current.width);
        scheduleLiveEmit(next);
      }
    };

    const finishPointerDrag = (e?: React.PointerEvent<HTMLDivElement>) => {
      if (!draggingRef.current) return;
      const rootEl = rootRef.current;
      if (rootEl && pointerIdRef.current !== null) {
        try {
          if (rootEl.hasPointerCapture(pointerIdRef.current)) {
            rootEl.releasePointerCapture(pointerIdRef.current);
          }
        } catch {
          // ignore release errors
        }
      }
      if (e && e.clientX !== 0) {
        const finalNext = valueFromClientX(e.clientX);
        latestValueRef.current = finalNext;
      }
      draggingRef.current = false;
      pointerIdRef.current = null;
      setActiveVisualClasses(false);
      paintDirectDom(latestValueRef.current, false, trackRectRef.current.width);
      flushCommit();
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (disabled) return;
      const safeStep = step > 0 ? step : 1;
      const bigStep = Math.max(safeStep, Math.round((max - min) / 10 / safeStep) * safeStep);
      let next: number | null = null;

      switch (e.key) {
        case 'ArrowRight':
        case 'ArrowUp':
          next = snapToStep(latestValueRef.current + safeStep, min, max, safeStep);
          break;
        case 'ArrowLeft':
        case 'ArrowDown':
          next = snapToStep(latestValueRef.current - safeStep, min, max, safeStep);
          break;
        case 'PageUp':
          next = snapToStep(latestValueRef.current + bigStep, min, max, safeStep);
          break;
        case 'PageDown':
          next = snapToStep(latestValueRef.current - bigStep, min, max, safeStep);
          break;
        case 'Home':
          next = min;
          break;
        case 'End':
          next = max;
          break;
        default:
          return;
      }

      e.preventDefault();
      latestValueRef.current = next;
      paintDirectDom(next, false);
      flushCommit();
    };

    const span = max - min;
    const initialProgress = span > 0 ? Math.min(1, Math.max(0, (clampValue(value, min, max) - min) / span)) : 0;

    return (
      <div
        ref={rootRef}
        id={id}
        dir="ltr"
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={clampValue(value, min, max)}
        aria-disabled={disabled}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointerDrag}
        onPointerCancel={() => finishPointerDrag()}
        onLostPointerCapture={() => finishPointerDrag()}
        onKeyDown={handleKeyDown}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        style={{ touchAction: 'none', contain: 'layout style' }}
        className={`relative flex items-center h-7 w-full select-none outline-none ${
          disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
        } ${className}`}
      >
        {/* Track Rail */}
        <div className="relative w-full h-1.5 rounded-full bg-slate-200/90 dark:bg-slate-700/80 overflow-hidden pointer-events-none">
          {/* Pure GPU Fill Bar */}
          <div
            ref={fillRef}
            className={`absolute inset-0 rounded-full bg-gradient-to-r ${palette.fill} origin-left will-change-transform`}
            style={{
              transform: `scaleX(${initialProgress})`,
            }}
          />
        </div>

        {/* Pure GPU Tactile Thumb (translate3d ONLY — zero layout left updates) */}
        <span
          ref={thumbRef}
          aria-hidden="true"
          data-dragging="false"
          className={`pointer-events-none absolute left-0 top-1/2 w-[18px] h-[18px] rounded-full bg-white dark:bg-slate-100 border-2 ${palette.thumbBorder} shadow-[0_1px_4px_rgba(15,23,42,0.22)] ${palette.activeGlow} will-change-transform ${
            isFocused ? `ring-4 ${palette.focusRing}` : ''
          }`}
          style={{
            transform: `translate3d(0px, -50%, 0) scale(1)`,
          }}
        />
      </div>
    );
  }
);

SmoothSlider.displayName = 'SmoothSlider';
