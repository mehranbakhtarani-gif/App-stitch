import type { Variants } from 'framer-motion';
import type { AdaptivePerfTier } from './smartMotion';

/**
 * Shared Framer Motion physics, coordinated skeleton-to-row loading delays,
 * and row-budget helpers for 120fps financial tables and segmented filters.
 *
 * Animates strictly GPU-composited properties (`transform`, `opacity`) and caps
 * animated row projection at MAX_ANIMATED_TABLE_ROWS (or disables in `eco` tier)
 * for zero-jank frame pacing.
 */

export const MAX_ANIMATED_TABLE_ROWS = 80;

export const FILTER_PILL_SPRING = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 38,
  mass: 0.72,
};

export const FILTER_PANEL_ENTER_TRANSITION = {
  height: { duration: 0.24, ease: [0.16, 1, 0.3, 1] as const },
  opacity: { duration: 0.18, ease: [0.16, 1, 0.3, 1] as const },
  y: { duration: 0.22, ease: [0.16, 1, 0.3, 1] as const },
};

export const FILTER_PANEL_EXIT_TRANSITION = {
  height: { duration: 0.19, ease: [0.4, 0, 1, 1] as const },
  opacity: { duration: 0.14, ease: [0.4, 0, 1, 1] as const },
  y: { duration: 0.16, ease: [0.4, 0, 1, 1] as const },
};

export const SEARCH_DROPDOWN_INITIAL = { opacity: 0, y: -6 };
export const SEARCH_DROPDOWN_ANIMATE = { opacity: 1, y: 0 };
export const SEARCH_DROPDOWN_EXIT = { opacity: 0, y: -4 };
export const SEARCH_DROPDOWN_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 34,
  mass: 0.72,
};

export const FILTER_CHIP_INITIAL = { opacity: 0, scale: 0.92, y: -2 };
export const FILTER_CHIP_ANIMATE = { opacity: 1, scale: 1, y: 0 };
export const FILTER_CHIP_EXIT = { opacity: 0, scale: 0.9, y: -2 };
export const FILTER_CHIP_TRANSITION = {
  type: 'spring' as const,
  stiffness: 500,
  damping: 34,
  mass: 0.68,
};

export const ROW_LAYOUT_TRANSITION = {
  layout: {
    type: 'spring' as const,
    stiffness: 440,
    damping: 36,
    mass: 0.75,
  },
  opacity: {
    duration: 0.16,
    ease: [0.16, 1, 0.3, 1] as const,
  },
  y: {
    duration: 0.18,
    ease: [0.16, 1, 0.3, 1] as const,
  },
};

export const TABLE_ROW_INITIAL = { opacity: 0, y: 6 };
export const TABLE_ROW_ANIMATE = { opacity: 1, y: 0 };
export const TABLE_ROW_EXIT = { opacity: 0, y: -4 };

export const MAX_STAGGERED_ROW_INDEX = 12;
export const STAGGER_STEP_SECONDS = 0.028;

export const SKELETON_ROW_STAGGER_SECONDS = STAGGER_STEP_SECONDS;
export const SKELETON_SHIMMER_STEP_MS = 38;

export function getSkeletonRowDelaySeconds(index: number): number {
  const safeIndex = typeof index === 'number' && Number.isFinite(index) ? index : 0;
  return Math.min(Math.max(0, safeIndex), MAX_STAGGERED_ROW_INDEX) * SKELETON_ROW_STAGGER_SECONDS;
}

export function getSkeletonRowShimmerDelayMs(index: number): string {
  const safeIndex = typeof index === 'number' && Number.isFinite(index) ? index : 0;
  return `${Math.min(Math.max(0, safeIndex), MAX_STAGGERED_ROW_INDEX) * SKELETON_SHIMMER_STEP_MS}ms`;
}

export const SKELETON_TBODY_VARIANTS: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      duration: 0.16,
      ease: [0.16, 1, 0.3, 1] as const,
      staggerChildren: SKELETON_ROW_STAGGER_SECONDS,
      delayChildren: 0.015,
    },
  },
  exit: {
    opacity: 0,
    transition: {
      duration: 0.14,
      ease: [0.4, 0, 1, 1] as const,
      staggerChildren: 0.014,
    },
  },
};

export const SKELETON_ROW_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 6 },
  visible: (index: number = 0) => {
    const delay = getSkeletonRowDelaySeconds(index);
    return {
      opacity: 1,
      y: 0,
      transition: {
        opacity: {
          duration: 0.18,
          delay,
          ease: [0.16, 1, 0.3, 1] as const,
        },
        y: {
          duration: 0.2,
          delay,
          ease: [0.16, 1, 0.3, 1] as const,
        },
      },
    };
  },
  exit: (index: number = 0) => {
    const delay = Math.min(Math.max(0, index), 6) * 0.012;
    return {
      opacity: 0,
      y: -3,
      transition: {
        duration: 0.12,
        delay,
        ease: [0.4, 0, 1, 1] as const,
      },
    };
  },
};

export const STAGGERED_TBODY_VARIANTS: Variants = {
  hidden: { opacity: 1 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: STAGGER_STEP_SECONDS,
      delayChildren: 0.02,
    },
  },
  exit: {
    opacity: 0,
    transition: {
      duration: 0.12,
      ease: [0.4, 0, 1, 1] as const,
    },
  },
};

export const STAGGERED_ROW_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: (index: number = 0) => {
    const safeIndex = typeof index === 'number' && Number.isFinite(index) ? index : 0;
    const delay = Math.min(Math.max(0, safeIndex), MAX_STAGGERED_ROW_INDEX) * STAGGER_STEP_SECONDS;
    return {
      opacity: 1,
      y: 0,
      transition: {
        opacity: {
          duration: 0.2,
          delay,
          ease: [0.16, 1, 0.3, 1] as const,
        },
        y: {
          duration: 0.22,
          delay,
          ease: [0.16, 1, 0.3, 1] as const,
        },
      },
    };
  },
  exit: {
    opacity: 0,
    y: -4,
    transition: {
      duration: 0.14,
      ease: [0.4, 0, 1, 1] as const,
    },
  },
};

export function shouldAnimateTableLayout(
  visibleRowCount: number,
  perfTier?: AdaptivePerfTier
): boolean {
  if (perfTier === 'eco') return false;
  const maxRows = perfTier === '60' ? 48 : MAX_ANIMATED_TABLE_ROWS;
  return visibleRowCount > 0 && visibleRowCount <= maxRows;
}
