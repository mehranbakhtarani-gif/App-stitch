import React from 'react';
import { motion } from 'framer-motion';
import { RotateCcw } from 'lucide-react';

export interface EmptyStateProps {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
  compact?: boolean;
  className?: string;
}

/**
 * Designed, restrained empty state for financial tables, ledgers, and card grids.
 * Follows single-elevation surface discipline, zero-pill metadata, and clear primary CTAs.
 */
export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  primaryActionLabel,
  onPrimaryAction,
  secondaryActionLabel,
  onSecondaryAction,
  hasActiveFilters = false,
  onResetFilters,
  compact = false,
  className = '',
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className={`w-full flex flex-col items-center justify-center text-center ${
        compact ? 'py-7 px-4' : 'py-12 px-5'
      } ${className}`}
      dir="rtl"
    >
      <div
        className={`${
          compact ? 'w-10 h-10 rounded-xl mb-2.5' : 'w-12 h-12 rounded-2xl mb-3.5'
        } flex items-center justify-center bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/70 text-slate-500 dark:text-slate-400`}
      >
        <Icon className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
      </div>

      <h3
        className={`${
          compact ? 'text-xs' : 'text-sm'
        } font-bold text-slate-800 dark:text-slate-100 max-w-md`}
      >
        {title}
      </h3>

      {description && (
        <p
          className={`${
            compact ? 'text-[11px] mt-1' : 'text-xs mt-1.5'
          } text-slate-500 dark:text-slate-400 max-w-md leading-relaxed`}
        >
          {description}
        </p>
      )}

      {(primaryActionLabel || secondaryActionLabel || (hasActiveFilters && onResetFilters)) && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {hasActiveFilters && onResetFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>پاک کردن فیلترها</span>
            </button>
          )}

          {primaryActionLabel && onPrimaryAction && (
            <button
              type="button"
              onClick={onPrimaryAction}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 shadow-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{primaryActionLabel}</span>
            </button>
          )}

          {secondaryActionLabel && onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{secondaryActionLabel}</span>
            </button>
          )}
        </div>
      )}
    </motion.div>
  );
};

export default EmptyState;
