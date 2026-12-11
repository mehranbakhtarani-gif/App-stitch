import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  FILTER_CHIP_ANIMATE,
  FILTER_CHIP_EXIT,
  FILTER_CHIP_INITIAL,
  FILTER_CHIP_TRANSITION,
  FILTER_PANEL_ENTER_TRANSITION,
  FILTER_PANEL_EXIT_TRANSITION,
} from '../../lib/tableMotion';

type BreakpointKey = 'sm' | 'md' | 'lg';

const BREAKPOINT_QUERIES: Record<BreakpointKey, string> = {
  sm: '(min-width: 640px)',
  md: '(min-width: 768px)',
  lg: '(min-width: 1024px)',
};

function useMatchesBreakpoint(bp: BreakpointKey | false): boolean {
  const [matches, setMatches] = useState<boolean>(() => {
    if (!bp || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia(BREAKPOINT_QUERIES[bp]).matches;
  });

  useEffect(() => {
    if (!bp || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      setMatches(false);
      return;
    }
    const mq = window.matchMedia(BREAKPOINT_QUERIES[bp]);
    const sync = () => setMatches(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [bp]);

  return matches;
}

interface AnimatedFilterPanelProps {
  /** Whether the filter or inline search panel is currently open */
  open: boolean;
  /**
   * When set (e.g. "sm"), the panel stays permanently visible on viewports >= that breakpoint
   * and animates smoothly in/out on smaller viewports. Set to `false` to animate on all viewports.
   */
  alwaysOpenAbove?: BreakpointKey | false;
  /** Optional class applied to the animated outer container */
  className?: string;
  /** Optional class applied to the inner content wrapper */
  innerClassName?: string;
  children: React.ReactNode;
}

/**
 * Smooth Framer Motion expand/collapse container for table filter panels and inline search bars.
 * - Keeps overflow hidden ONLY while animating height, then restores overflow: visible once settled
 *   so nested popovers (column pickers, focus rings, dropdowns) are never clipped.
 * - Honors OS/user `prefers-reduced-motion`.
 */
export const AnimatedFilterPanel: React.FC<AnimatedFilterPanelProps> = ({
  open,
  alwaysOpenAbove = false,
  className = '',
  innerClassName = '',
  children,
}) => {
  const isAboveBreakpoint = useMatchesBreakpoint(alwaysOpenAbove);
  const prefersReducedMotion = useReducedMotion();
  const isVisible = isAboveBreakpoint || open;
  const [allowOverflowVisible, setAllowOverflowVisible] = useState<boolean>(isVisible);

  useEffect(() => {
    if (!isVisible) {
      setAllowOverflowVisible(false);
    }
  }, [isVisible]);

  // On viewports above the breakpoint, render directly without height animation overhead
  if (isAboveBreakpoint) {
    return (
      <div className={className}>
        {innerClassName ? <div className={innerClassName}>{children}</div> : children}
      </div>
    );
  }

  return (
    <AnimatePresence initial={false}>
      {isVisible && (
        <motion.div
          key="animated-filter-panel"
          initial={prefersReducedMotion ? { opacity: 1 } : { height: 0, opacity: 0, y: -6 }}
          animate={{
            height: 'auto',
            opacity: 1,
            y: 0,
            transition: prefersReducedMotion ? { duration: 0.01 } : FILTER_PANEL_ENTER_TRANSITION,
          }}
          exit={
            prefersReducedMotion
              ? { opacity: 0, transition: { duration: 0.01 } }
              : {
                  height: 0,
                  opacity: 0,
                  y: -4,
                  transition: FILTER_PANEL_EXIT_TRANSITION,
                }
          }
          onAnimationStart={() => setAllowOverflowVisible(false)}
          onAnimationComplete={() => {
            if (isVisible) setAllowOverflowVisible(true);
          }}
          style={{ overflow: allowOverflowVisible ? 'visible' : 'hidden' }}
          className={`will-change-[height,opacity,transform] ${className}`}
        >
          {innerClassName ? <div className={innerClassName}>{children}</div> : children}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface AnimatedFilterBadgeProps {
  show: boolean;
  className?: string;
  children: React.ReactNode;
}

/**
 * Smooth spring pop-in/out wrapper for live table search counters, clear-filter buttons,
 * and active filter status badges.
 */
export const AnimatedFilterBadge: React.FC<AnimatedFilterBadgeProps> = ({
  show,
  className = '',
  children,
}) => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <AnimatePresence mode="popLayout" initial={false}>
      {show && (
        <motion.div
          key="animated-filter-badge"
          layout={!prefersReducedMotion}
          initial={prefersReducedMotion ? { opacity: 1 } : FILTER_CHIP_INITIAL}
          animate={FILTER_CHIP_ANIMATE}
          exit={prefersReducedMotion ? { opacity: 0 } : FILTER_CHIP_EXIT}
          transition={prefersReducedMotion ? { duration: 0.01 } : FILTER_CHIP_TRANSITION}
          className={`inline-flex items-center ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
