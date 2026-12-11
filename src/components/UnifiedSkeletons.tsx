import React from 'react';
import { ActiveModule } from '../types/accounting';
import { getSkeletonRowShimmerDelayMs } from '../lib/tableMotion';

interface ModuleSkeletonFallbackProps {
  activeModule?: ActiveModule;
}

/**
 * Unified 120fps GPU-Composited Shimmer Skeleton Fallback matched to module geometry
 * (Dashboard vs Financial Table Workspace) with staggered diagonal shimmer delays
 * so lazy module switches feel fluid and coordinated.
 */
export const ModuleSkeletonFallback: React.FC<ModuleSkeletonFallbackProps> = ({
  activeModule = 'dashboard',
}) => {
  const isDashboard = activeModule === 'dashboard';

  if (isDashboard) {
    return (
      <div className="space-y-5" aria-busy="true" aria-label="در حال آماده‌سازی داشبورد مالی">
        {/* Top Greeting / Period bar */}
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-6 w-52 rounded-xl apex-shimmer" />
            <div className="h-3.5 w-72 rounded-lg apex-shimmer" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-9 w-28 rounded-full apex-shimmer" />
            <div className="h-9 w-32 rounded-full apex-shimmer" />
          </div>
        </div>

        {/* 4 Executive KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              style={{ '--apex-shimmer-delay': getSkeletonRowShimmerDelayMs(i) } as React.CSSProperties}
              className="bg-white/75 dark:bg-slate-900/70 border border-white/70 dark:border-white/[0.1] rounded-3xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="h-3.5 w-24 rounded-md apex-shimmer" />
                <div className="h-5 w-5 rounded-md apex-shimmer" />
              </div>
              <div className="h-7 w-36 rounded-lg apex-shimmer" />
              <div className="h-3 w-28 rounded-md apex-shimmer" />
            </div>
          ))}
        </div>

        {/* Bento Charts & Activity Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-white/75 dark:bg-slate-900/70 border border-white/70 dark:border-white/[0.1] rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="h-4 w-44 rounded-md apex-shimmer" />
              <div className="h-7 w-32 rounded-full apex-shimmer" />
            </div>
            <div className="h-56 rounded-2xl apex-shimmer" />
          </div>
          <div className="bg-white/75 dark:bg-slate-900/70 border border-white/70 dark:border-white/[0.1] rounded-3xl p-5 space-y-3.5">
            <div className="h-4 w-36 rounded-md apex-shimmer" />
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                style={{ '--apex-shimmer-delay': getSkeletonRowShimmerDelayMs(i) } as React.CSSProperties}
                className="flex items-center justify-between gap-3 py-1.5"
              >
                <div className="space-y-1.5 flex-1">
                  <div className="h-3.5 w-3/4 rounded-md apex-shimmer" />
                  <div className="h-2.5 w-1/2 rounded-md apex-shimmer" />
                </div>
                <div className="h-4 w-16 rounded-md apex-shimmer" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4" aria-busy="true" aria-label="در حال آماده‌سازی میز کار مالی">
      {/* Module Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-2">
          <div className="h-6 w-64 rounded-xl apex-shimmer" />
          <div className="h-3.5 w-80 rounded-lg apex-shimmer" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-24 rounded-full apex-shimmer" />
          <div className="h-9 w-28 rounded-full apex-shimmer" />
          <div className="h-9 w-32 rounded-full apex-shimmer" />
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white/75 dark:bg-slate-900/70 border border-white/70 dark:border-white/[0.1] rounded-3xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="h-8 w-20 rounded-full apex-shimmer" />
          <div className="h-8 w-20 rounded-full apex-shimmer" />
          <div className="h-8 w-24 rounded-full apex-shimmer" />
        </div>
        <div className="h-9 w-64 rounded-full apex-shimmer" />
      </div>

      {/* Structured Financial Data Table Skeleton */}
      <div className="bg-white/80 dark:bg-slate-900/75 border border-white/75 dark:border-white/[0.11] rounded-3xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/[0.08] bg-slate-50/60 dark:bg-slate-950/40 grid grid-cols-3 sm:grid-cols-6 gap-3 sm:gap-4">
          <div className="h-3.5 w-14 sm:w-16 rounded-md apex-shimmer" />
          <div className="h-3.5 w-24 sm:w-28 rounded-md apex-shimmer sm:col-span-2" />
          <div className="hidden sm:block h-3.5 w-20 rounded-md apex-shimmer" />
          <div className="h-3.5 w-20 sm:w-24 rounded-md apex-shimmer mr-auto" />
          <div className="hidden sm:block h-3.5 w-16 rounded-md apex-shimmer mr-auto" />
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              style={{ '--apex-shimmer-delay': getSkeletonRowShimmerDelayMs(idx) } as React.CSSProperties}
              className="px-4 py-3.5 grid grid-cols-3 sm:grid-cols-6 items-center gap-3 sm:gap-4"
            >
              <div className="h-3.5 w-14 sm:w-16 rounded-md apex-shimmer" />
              <div className="space-y-1.5 sm:col-span-2">
                <div className="h-3.5 w-4/5 rounded-md apex-shimmer" />
                <div className="h-2.5 w-1/2 rounded-md apex-shimmer" />
              </div>
              <div className="hidden sm:block h-3.5 w-20 rounded-md apex-shimmer" />
              <div className="h-3.5 w-20 sm:w-24 rounded-md apex-shimmer mr-auto" />
              <div className="hidden sm:block h-6 w-16 rounded-full apex-shimmer mr-auto" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const DrawerSkeletonFallback: React.FC = () => (
  <div
    className="fixed inset-y-0 left-0 z-[80] w-full max-w-md bg-white/88 dark:bg-slate-900/85 border-r border-white/70 dark:border-white/[0.12] shadow-2xl p-5 space-y-4"
    aria-busy="true"
  >
    <div className="flex items-center justify-between pb-3 border-b border-slate-200/70 dark:border-white/[0.08]">
      <div className="h-5 w-40 rounded-lg apex-shimmer" />
      <div className="h-7 w-7 rounded-full apex-shimmer" />
    </div>
    <div className="h-20 rounded-2xl apex-shimmer" />
    {Array.from({ length: 5 }).map((_, i) => (
      <div
        key={i}
        style={{ '--apex-shimmer-delay': getSkeletonRowShimmerDelayMs(i) } as React.CSSProperties}
        className="h-14 rounded-2xl apex-shimmer"
      />
    ))}
  </div>
);
