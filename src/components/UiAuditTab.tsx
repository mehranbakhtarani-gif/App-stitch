import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import {
  Accessibility,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Copy,
  Crosshair,
  Download,
  Gauge,
  Languages,
  LayoutPanelTop,
  Palette,
  RefreshCw,
  Smartphone,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useAccounting } from '../context/AccountingContext';
import { toPersianDigits } from '../shared/format';
import {
  FILTER_CHIP_ANIMATE,
  FILTER_CHIP_EXIT,
  FILTER_CHIP_INITIAL,
  FILTER_CHIP_TRANSITION,
  FILTER_PILL_SPRING,
  SEARCH_DROPDOWN_SPRING,
} from '../lib/tableMotion';
import { AnimatedFilterPanel } from './ui/AnimatedFilterPanel';
import {
  formatUiAuditSummaryText,
  highlightAuditElement,
  runLiveUiAudit,
  UI_AUDIT_CATEGORY_LABELS,
  UiAuditCategory,
  UiAuditCheckItem,
  UiAuditReport,
  UiAuditStatus,
} from '../lib/uiAuditEngine';

const CATEGORY_META: Record<
  UiAuditCategory,
  {
    icon: React.FC<{ className?: string }>;
    accentClass: string;
  }
> = {
  layout: {
    icon: LayoutPanelTop,
    accentClass: 'text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/50',
  },
  accessibility: {
    icon: Accessibility,
    accentClass: 'text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/50',
  },
  rtl_typography: {
    icon: Languages,
    accentClass: 'text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/50',
  },
  contrast_theme: {
    icon: Palette,
    accentClass: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50',
  },
  performance: {
    icon: Gauge,
    accentClass: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50',
  },
  pwa: {
    icon: Smartphone,
    accentClass: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50',
  },
};

const STATUS_BADGE: Record<
  UiAuditStatus,
  { label: string; badgeClass: string; icon: React.FC<{ className?: string }> }
> = {
  pass: {
    label: 'تاییدشده',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70',
    icon: CheckCircle2,
  },
  warn: {
    label: 'هشدار',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70',
    icon: AlertTriangle,
  },
  fail: {
    label: 'خطا',
    badgeClass:
      'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/70',
    icon: XCircle,
  },
};

export const UiAuditTab: React.FC = () => {
  const { showToast } = useAccounting();
  const prefersReducedMotion = Boolean(useReducedMotion());

  const [report, setReport] = useState<UiAuditReport | null>(null);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [categoryFilter, setCategoryFilter] = useState<'all' | UiAuditCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | UiAuditStatus>('all');
  const [expandedCheckId, setExpandedCheckId] = useState<string | null>(null);

  const executeScan = useCallback(async (withToast = false) => {
    setIsScanning(true);
    try {
      const next = await runLiveUiAudit({ sampleFps: true });
      setReport(next);
      // Auto-expand the first issue if any exists so the user sees actionable details immediately
      const firstIssue = next.checks.find((c) => c.status !== 'pass');
      setExpandedCheckId(firstIssue ? firstIssue.id : null);
      if (withToast) {
        showToast(
          `ممیزی زنده رابط کاربری کامل شد — امتیاز ${toPersianDigits(next.overallScore)} از ۱۰۰`
        );
      }
    } finally {
      setIsScanning(false);
    }
  }, [showToast]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void executeScan(false);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [executeScan]);

  const filteredChecks = useMemo<UiAuditCheckItem[]>(() => {
    if (!report) return [];
    return report.checks.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      return true;
    });
  }, [report, categoryFilter, statusFilter]);

  const handleCopySummary = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(formatUiAuditSummaryText(report));
      showToast('خلاصه گزارش ممیزی رابط کاربری در کلیپ‌بورد کپی شد.');
    } catch {
      showToast('امکان دسترسی به کلیپ‌بورد وجود نداشت.', 'error');
    }
  };

  const handleDownloadJson = () => {
    if (!report) return;
    const serializable = {
      ...report,
      checks: report.checks.map((c) => ({
        ...c,
        samples: c.samples.map((s) => ({ label: s.label, detail: s.detail })),
      })),
    };
    const blob = new Blob([JSON.stringify(serializable, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `billion-ui-audit-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('فایل JSON گزارش ممیزی رابط کاربری دانلود شد.');
  };

  const score = report?.overallScore ?? 0;
  const ringCircumference = 2 * Math.PI * 38;
  const ringOffset = ringCircumference * (1 - score / 100);
  const scoreStrokeColor =
    score >= 88 ? '#0d9488' : score >= 70 ? '#d97706' : '#e11d48';

  return (
    <div data-ui-audit-ignore="true" className="space-y-5">
      {/* Executive Header & Score Ring */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            {/* Radial Score Gauge */}
            <div className="relative w-22 h-22 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 92 92" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle
                  cx="46"
                  cy="46"
                  r="38"
                  fill="none"
                  strokeWidth="7"
                  className="stroke-slate-100 dark:stroke-slate-800"
                />
                <motion.circle
                  cx="46"
                  cy="46"
                  r="38"
                  fill="none"
                  strokeWidth="7"
                  strokeLinecap="round"
                  stroke={scoreStrokeColor}
                  strokeDasharray={ringCircumference}
                  initial={false}
                  animate={{ strokeDashoffset: ringOffset }}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0.01 }
                      : { type: 'spring', stiffness: 180, damping: 24 }
                  }
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-black font-code tabular-nums text-slate-900 dark:text-white leading-none">
                  {report ? toPersianDigits(report.overallScore) : '—'}
                </span>
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                  {report ? `رتبه ${report.grade}` : 'در حال اسکن'}
                </span>
              </div>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  ممیزی زنده رابط کاربری (UI/UX Audit)
                </h2>
                {report && (
                  <span className="text-[11px] font-code tabular-nums px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    آخرین اسکن: {report.generatedAtTime}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-5">
                ارزیابی زنده چیدمان، سرریز افقی، ابعاد لمسی، کنتراست رنگ‌ها (WCAG 2.1)، دسترس‌پذیری ARIA، فونت فارسی، نرخ فریم و آمادگی PWA
              </p>

              {report && (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-code tabular-nums">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{toPersianDigits(report.passCount)} تاییدشده</span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/60">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>{toPersianDigits(report.warnCount)} هشدار</span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800/60">
                    <XCircle className="w-3.5 h-3.5" />
                    <span>{toPersianDigits(report.failCount)} خطا</span>
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Audit Actions */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isScanning}
              onClick={() => void executeScan(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
              <span>{isScanning ? 'در حال ممیزی زنده...' : 'اجرای مجدد ممیزی'}</span>
            </button>
            <button
              type="button"
              disabled={!report}
              onClick={() => void handleCopySummary()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>کپی خلاصه</span>
            </button>
            <button
              type="button"
              disabled={!report}
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>خروجی JSON</span>
            </button>
          </div>
        </div>

        {/* Live Environment Telemetry Strip */}
        {report && (
          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-[11px]">
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">ابعاد نمایشگر</div>
              <div className="mt-0.5 font-bold font-code tabular-nums text-slate-900 dark:text-white">
                {toPersianDigits(report.environment.viewportWidth)}×{toPersianDigits(report.environment.viewportHeight)}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">تراکم پیکسل (DPR)</div>
              <div className="mt-0.5 font-bold font-code tabular-nums text-slate-900 dark:text-white">
                {toPersianDigits(report.environment.devicePixelRatio)}x ·{' '}
                {report.environment.deviceClass === 'mobile'
                  ? 'موبایل'
                  : report.environment.deviceClass === 'tablet'
                    ? 'تبلت'
                    : 'دسکتاپ'}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">نرخ فریم زنده</div>
              <div className="mt-0.5 font-bold font-code tabular-nums text-slate-900 dark:text-white">
                {report.environment.measuredFps !== null
                  ? `${toPersianDigits(report.environment.measuredFps)} FPS`
                  : '—'}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">گره‌های DOM</div>
              <div className="mt-0.5 font-bold font-code tabular-nums text-slate-900 dark:text-white">
                {toPersianDigits(report.environment.domNodeCount)} (عمق {toPersianDigits(report.environment.maxDomDepth)})
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">تم و فونت</div>
              <div className="mt-0.5 font-bold text-slate-900 dark:text-white truncate">
                {report.environment.colorScheme === 'dark' ? 'تیره' : 'روشن'} ·{' '}
                {toPersianDigits(report.environment.loadedPersianFonts)} وزن فونت
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">حالت نمایش PWA</div>
              <div className="mt-0.5 font-bold text-slate-900 dark:text-white">
                {report.environment.displayMode === 'standalone' ? 'اپلیکیشن مستقل' : 'تب مرورگر'}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 6 Category Scorecards */}
      {report && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {report.categories.map((cat) => {
            const meta = CATEGORY_META[cat.category];
            const Icon = meta.icon;
            const isSelected = categoryFilter === cat.category;
            return (
              <button
                key={cat.category}
                type="button"
                onClick={() =>
                  setCategoryFilter((prev) => (prev === cat.category ? 'all' : cat.category))
                }
                className={`text-right p-4 rounded-xl border transition-all cursor-pointer ${
                  isSelected
                    ? 'border-teal-600 dark:border-teal-500 bg-teal-50/40 dark:bg-teal-950/25 ring-1 ring-teal-500/30'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${meta.accentClass}`}>
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {cat.label}
                    </span>
                  </div>
                  <span
                    className={`text-sm font-black font-code tabular-nums ${
                      cat.score >= 88
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : cat.score >= 70
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {toPersianDigits(cat.score)}٪
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      cat.score >= 88
                        ? 'bg-emerald-600'
                        : cat.score >= 70
                          ? 'bg-amber-500'
                          : 'bg-rose-600'
                    }`}
                    style={{ width: `${cat.score}%` }}
                  />
                </div>

                <div className="mt-2 flex items-center justify-between text-[11px] font-code tabular-nums text-slate-500 dark:text-slate-400">
                  <span>{toPersianDigits(cat.passCount)} تایید</span>
                  <span>
                    {cat.failCount > 0
                      ? `${toPersianDigits(cat.failCount)} خطا`
                      : cat.warnCount > 0
                        ? `${toPersianDigits(cat.warnCount)} هشدار`
                        : 'بدون مغایرت'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Filter Bar + Detailed Checks List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <LayoutGroup id="ui-audit-status-filter">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(
                [
                  { id: 'all', label: `همه کنترل‌ها (${toPersianDigits(report?.checks.length ?? 0)})` },
                  { id: 'fail', label: `خطاها (${toPersianDigits(report?.failCount ?? 0)})` },
                  { id: 'warn', label: `هشدارها (${toPersianDigits(report?.warnCount ?? 0)})` },
                  { id: 'pass', label: `تاییدشده (${toPersianDigits(report?.passCount ?? 0)})` },
                ] as const
              ).map((item) => {
                const isActive = statusFilter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setStatusFilter(item.id)}
                    className={`relative px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                      isActive
                        ? 'text-teal-800 dark:text-teal-200 font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="ui-audit-status-pill"
                        transition={FILTER_PILL_SPRING}
                        className="absolute inset-0 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/70"
                      />
                    )}
                    <span className="relative z-10">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </LayoutGroup>

          <AnimatePresence initial={false}>
            {categoryFilter !== 'all' && (
              <motion.button
                key="clear-category-chip"
                type="button"
                initial={prefersReducedMotion ? { opacity: 1 } : FILTER_CHIP_INITIAL}
                animate={FILTER_CHIP_ANIMATE}
                exit={prefersReducedMotion ? { opacity: 0 } : FILTER_CHIP_EXIT}
                transition={prefersReducedMotion ? { duration: 0.01 } : FILTER_CHIP_TRANSITION}
                onClick={() => setCategoryFilter('all')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800 cursor-pointer self-start md:self-auto"
              >
                <Sparkles className="w-3 h-3" />
                <span>فیلتر فعال: {UI_AUDIT_CATEGORY_LABELS[categoryFilter]} (نمایش همه)</span>
              </motion.button>
            )}
          </AnimatePresence>
        </div>

        {/* Checks Accordion Rows */}
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {filteredChecks.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {isScanning
                ? 'در حال بررسی ساختار زنده صفحه...'
                : 'موردی با فیلتر انتخاب‌شده یافت نشد.'}
            </div>
          ) : (
            filteredChecks.map((check) => {
              const badge = STATUS_BADGE[check.status];
              const StatusIcon = badge.icon;
              const isExpanded = expandedCheckId === check.id;
              return (
                <div key={check.id} className="transition-colors hover:bg-slate-50/60 dark:hover:bg-slate-800/20">
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => setExpandedCheckId((prev) => (prev === check.id ? null : check.id))}
                    className="w-full px-4 py-3.5 text-right flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`mt-0.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border shrink-0 ${badge.badgeClass}`}
                      >
                        <StatusIcon className="w-3.5 h-3.5" />
                        <span>{badge.label}</span>
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {check.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {check.summary}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="hidden sm:inline-block text-[11px] font-code tabular-nums px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {check.metricValue}
                      </span>
                      <motion.span
                        animate={{ rotate: isExpanded ? 180 : 0 }}
                        transition={prefersReducedMotion ? { duration: 0.01 } : SEARCH_DROPDOWN_SPRING}
                        className="inline-flex text-slate-400"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </motion.span>
                    </div>
                  </button>

                  <AnimatedFilterPanel open={isExpanded} alwaysOpenAbove={false}>
                    <div className="px-4 pb-4 pt-1 pr-10 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                          دسته: {UI_AUDIT_CATEGORY_LABELS[check.category]}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-code tabular-nums">
                          نتیجه: {check.metricValue}
                        </span>
                      </div>

                      {check.recommendation && (
                        <div className="p-2.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/60 text-[11px] text-amber-900 dark:text-amber-200">
                          <strong>پیشنهاد اصلاح:</strong> {check.recommendation}
                        </div>
                      )}

                      {check.samples.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                            نمونه عناصر شناسایی‌شده ({toPersianDigits(check.samples.length)} مورد):
                          </div>
                          <div className="space-y-1">
                            {check.samples.map((sample, idx) => (
                              <div
                                key={`${check.id}-sample-${idx}`}
                                className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 text-[11px]"
                              >
                                <div className="min-w-0">
                                  <span className="font-bold text-slate-800 dark:text-slate-100">
                                    {sample.label}
                                  </span>
                                  <span className="text-slate-500 dark:text-slate-400 mr-2">
                                    — {sample.detail}
                                  </span>
                                </div>
                                {sample.element && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const ok = highlightAuditElement(sample.element);
                                      if (!ok) {
                                        showToast('این عنصر دیگر در صفحه فعال نیست؛ ممیزی را مجدد اجرا کنید.');
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70 hover:bg-rose-100 dark:hover:bg-rose-950/70 font-semibold cursor-pointer shrink-0"
                                  >
                                    <Crosshair className="w-3 h-3" />
                                    <span>نمایش روی صفحه</span>
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </AnimatedFilterPanel>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
