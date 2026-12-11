import React from 'react';

export interface SmoothSwitchProps {
  id?: string;
  checked: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  size?: 'sm' | 'md';
  tone?: 'indigo' | 'teal' | 'amber' | 'emerald';
  className?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

const TONE_ON_CLASSES: Record<NonNullable<SmoothSwitchProps['tone']>, string> = {
  indigo: 'bg-indigo-600 dark:bg-indigo-500 border-indigo-500/70',
  teal: 'bg-teal-600 dark:bg-teal-500 border-teal-500/70',
  amber: 'bg-amber-500 dark:bg-amber-500 border-amber-400/80',
  emerald: 'bg-emerald-600 dark:bg-emerald-500 border-emerald-500/70',
};

/**
 * Ultra-responsive 120fps GPU-composited toggle switch.
 * Replaces SVG-lens glass switches with pure `translate3d` thumb motion and zero frame drops.
 */
export const SmoothSwitch: React.FC<SmoothSwitchProps> = React.memo(
  ({
    id,
    checked,
    onCheckedChange,
    disabled = false,
    size = 'md',
    tone = 'indigo',
    className = '',
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
  }) => {
    const isSm = size === 'sm';
    const trackDims = isSm ? 'w-9 h-5' : 'w-11 h-6';
    const thumbDims = isSm ? 'w-3.5 h-3.5' : 'w-4.5 h-4.5';
    const translateX = isSm ? (checked ? 18 : 2) : checked ? 22 : 2;

    return (
      <button
        id={id}
        type="button"
        role="switch"
        dir="ltr"
        aria-checked={checked}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        disabled={disabled}
        onClick={() => {
          if (!disabled) onCheckedChange?.(!checked);
        }}
        className={`relative inline-flex items-center shrink-0 rounded-full border transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 focus-visible:ring-offset-1 ${trackDims} ${
          checked
            ? TONE_ON_CLASSES[tone]
            : 'bg-slate-200/95 dark:bg-slate-700/85 border-slate-300/80 dark:border-white/15'
        } ${disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'} ${className}`}
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none block rounded-full bg-white shadow-[0_1px_3px_rgba(15,23,42,0.28)] will-change-transform ${thumbDims}`}
          style={{
            transform: `translate3d(${translateX}px, 0, 0)`,
            transition: 'transform var(--apex-switch-duration, 160ms) cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
      </button>
    );
  }
);

SmoothSwitch.displayName = 'SmoothSwitch';
