import React, { useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface AnimatedTabPanelProps {
  tabKey: string;
  /** Ordered list of tab keys (in visual RTL order, first = rightmost) for natural directional slide */
  tabOrder?: readonly string[];
  className?: string;
  children: React.ReactNode;
}

/**
 * Ultra-smooth, non-blocking 120fps GPU-composited tab panel transition using Framer Motion.
 * Automatically computes RTL directional slide (forward/backward) from `tabOrder`.
 */
export const AnimatedTabPanel: React.FC<AnimatedTabPanelProps> = ({
  tabKey,
  tabOrder,
  className = '',
  children,
}) => {
  const prevKeyRef = useRef<string>(tabKey);
  const dirRef = useRef<'forward' | 'backward' | 'fade'>('fade');

  if (prevKeyRef.current !== tabKey) {
    if (tabOrder && tabOrder.length > 1) {
      const prevIdx = tabOrder.indexOf(prevKeyRef.current);
      const nextIdx = tabOrder.indexOf(tabKey);
      if (prevIdx !== -1 && nextIdx !== -1 && prevIdx !== nextIdx) {
        dirRef.current = nextIdx > prevIdx ? 'forward' : 'backward';
      } else {
        dirRef.current = 'fade';
      }
    } else {
      dirRef.current = 'fade';
    }
    prevKeyRef.current = tabKey;
  }

  const slideX = dirRef.current === 'forward' ? 14 : dirRef.current === 'backward' ? -14 : 0;

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={tabKey}
        initial={{ opacity: 0, x: slideX, scale: 0.995 }}
        animate={{ opacity: 1, x: 0, scale: 1 }}
        exit={{ opacity: 0, x: -slideX, scale: 0.995 }}
        transition={{
          type: 'spring',
          stiffness: 400,
          damping: 34,
          mass: 0.8,
        }}
        className={`will-change-transform ${className}`}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};
