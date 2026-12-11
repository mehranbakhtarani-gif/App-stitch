import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAdaptivePerformance } from '../../lib/smartMotion';

interface AnimatedMetricValueProps {
  /** Formatted string value (including Persian digits & separators) */
  value: string;
  className?: string;
}

const PERSIAN_DIGIT_SET = new Set(['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹']);
const ASCII_DIGIT_SET = new Set(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']);

function isDigitChar(ch: string): boolean {
  return PERSIAN_DIGIT_SET.has(ch) || ASCII_DIGIT_SET.has(ch);
}

function extractNumericMagnitude(str: string): number {
  const normalized = str
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[^0-9.-]/g, '');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Principle 1: Rolling Numbers (Roll Changing Digits)
 * - Splits formatted financial strings into individual character columns.
 * - Separators (`،`, `,`, `.`, `/`, `%`, `٪`, `+`, `-`) remain rock-steady.
 * - Only the digits that actually change roll vertically on an odometer-style spring wheel,
 *   with a subtle right-to-left stagger across digit place values!
 * - Uses compositor-only `transform` (`y`, `scaleY`) and `opacity` (zero layout thrash).
 * - Automatically snaps instantaneously in `max_performance` / `eco` mode or reduced-motion.
 */
export const AnimatedMetricValue: React.FC<AnimatedMetricValueProps> = ({
  value,
  className = '',
}) => {
  const { renderQuality, effectiveTier, hardwareHint } = useAdaptivePerformance();
  const skipMotion =
    renderQuality === 'max_performance' ||
    effectiveTier === 'eco' ||
    hardwareHint.prefersReducedMotion;

  const prevValueRef = useRef(value);
  const [direction, setDirection] = useState<1 | -1>(1);

  useEffect(() => {
    if (prevValueRef.current !== value) {
      const prevNum = extractNumericMagnitude(prevValueRef.current);
      const nextNum = extractNumericMagnitude(value);
      setDirection(nextNum >= prevNum ? 1 : -1);
      prevValueRef.current = value;
    }
  }, [value]);

  const columns = useMemo(() => {
    const chars = Array.from(value);
    const totalLen = chars.length;
    return chars.map((ch, idx) => {
      // Key by place-from-right so ones/tens/hundreds columns match even when digit count grows
      const placeFromRight = totalLen - 1 - idx;
      return {
        ch,
        isDigit: isDigitChar(ch),
        placeKey: `col-${placeFromRight}`,
        staggerDelay: Math.min(0.09, placeFromRight * 0.012),
      };
    });
  }, [value]);

  if (skipMotion) {
    return <span className={className}>{value}</span>;
  }

  return (
    <span
      dir="ltr"
      aria-label={value}
      className={`inline-flex items-baseline tabular-nums ${className}`}
    >
      {columns.map((col) => {
        if (!col.isDigit) {
          return (
            <span key={`${col.placeKey}-sep-${col.ch}`} className="inline-block">
              {col.ch}
            </span>
          );
        }

        return (
          <span
            key={col.placeKey}
            className="relative inline-flex overflow-hidden align-baseline"
            style={{ height: '1.15em', lineHeight: '1.15em' }}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={`${col.placeKey}-${col.ch}`}
                initial={{
                  opacity: 0,
                  y: direction > 0 ? '75%' : '-75%',
                  scaleY: 1.18,
                  scaleX: 0.92,
                }}
                animate={{
                  opacity: 1,
                  y: '0%',
                  scaleY: 1,
                  scaleX: 1,
                }}
                exit={{
                  opacity: 0,
                  y: direction > 0 ? '-75%' : '75%',
                  scaleY: 0.85,
                }}
                transition={{
                  type: 'spring',
                  stiffness: 460,
                  damping: 28,
                  mass: 0.62,
                  delay: col.staggerDelay,
                }}
                className="inline-block will-change-transform"
              >
                {col.ch}
              </motion.span>
            </AnimatePresence>
          </span>
        );
      })}
    </span>
  );
};
