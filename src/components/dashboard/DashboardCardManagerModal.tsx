import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  LayoutGrid,
  Palette,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  CARD_SPAN_OPTIONS,
  CARD_TONE_OPTIONS,
  CORE_SECTION_DEFAULT_TITLES,
  getSuggestedCardMeta,
  KPI_CARD_DEFAULT_TITLES,
  SUGGESTED_DASHBOARD_CARDS,
  TOP_SECTION_LABELS,
  type CoreSectionOverride,
  type DashboardCanvasCardEntry,
  type DashboardCardSpan,
  type DashboardCardTone,
  type DashboardCoreSectionId,
  type DashboardKpiCardId,
  type DashboardSuggestedCardId,
  type DashboardTopSectionId,
  type DashboardWorkspaceConfig,
  type KpiCardOverride,
} from '../../lib/dashboardLayout';
import { toPersianDigits } from '../../shared/format';
import { AnimatePresence, motion } from 'framer-motion';
import {
  MODAL_BACKDROP_TRANSITION,
  MODAL_DIALOG_ANIMATE,
  MODAL_DIALOG_EXIT,
  MODAL_DIALOG_INITIAL,
  MODAL_SPRING_TRANSITION,
} from '../../lib/modalMotion';

export type CardInspectTarget =
  | { kind: 'canvas'; cardId: string }
  | { kind: 'core'; coreId: DashboardCoreSectionId }
  | { kind: 'kpi'; kpiId: DashboardKpiCardId }
  | null;

interface DashboardCardManagerModalProps {
  open: boolean;
  initialMode: 'gallery' | 'inspect';
  inspectTarget: CardInspectTarget;
  workspace: DashboardWorkspaceConfig;
  kpiOrder: DashboardKpiCardId[];
  onClose: () => void;
  onInspectTargetChange?: (target: CardInspectTarget) => void;
  onAddSuggestedCard: (cardId: DashboardSuggestedCardId) => void;
  onRemoveCanvasCard: (cardId: string) => void;
  onUpdateCanvasCard: (
    cardId: string,
    patch: Partial<Pick<DashboardCanvasCardEntry, 'customTitle' | 'span' | 'tone'>>
  ) => void;
  onMoveCanvasCard: (cardId: string, direction: 'up' | 'down') => void;
  onUpdateCoreSection: (
    coreId: DashboardCoreSectionId,
    patch: Partial<CoreSectionOverride>
  ) => void;
  onMoveSection: (sectionId: DashboardTopSectionId, direction: 'up' | 'down') => void;
  onUpdateKpiCard: (kpiId: DashboardKpiCardId, patch: Partial<KpiCardOverride>) => void;
  onMoveKpiCard: (kpiId: DashboardKpiCardId, direction: 'up' | 'down') => void;
  onResetAll: () => void;
}

const KPI_TONE_CHOICES: Array<{
  value: 'auto' | 'indigo' | 'emerald' | 'coral';
  label: string;
  dotClass: string;
}> = [
  { value: 'auto', label: 'خودکار هوشمند', dotClass: 'bg-slate-400' },
  { value: 'indigo', label: 'نیلی', dotClass: 'bg-[#3B66F5]' },
  { value: 'emerald', label: 'زمردی', dotClass: 'bg-emerald-500' },
  { value: 'coral', label: 'سرخ', dotClass: 'bg-rose-500' },
];

export const DashboardCardManagerModal: React.FC<DashboardCardManagerModalProps> = ({
  open,
  initialMode,
  inspectTarget,
  workspace,
  kpiOrder,
  onClose,
  onInspectTargetChange,
  onAddSuggestedCard,
  onRemoveCanvasCard,
  onUpdateCanvasCard,
  onMoveCanvasCard,
  onUpdateCoreSection,
  onMoveSection,
  onUpdateKpiCard,
  onMoveKpiCard,
  onResetAll,
}) => {
  const [mode, setMode] = useState<'gallery' | 'inspect'>(initialMode);
  const [draftTitle, setDraftTitle] = useState('');

  const inspectKey = inspectTarget
    ? inspectTarget.kind === 'canvas'
      ? `canvas:${inspectTarget.cardId}`
      : inspectTarget.kind === 'core'
        ? `core:${inspectTarget.coreId}`
        : `kpi:${inspectTarget.kpiId}`
    : '';

  useEffect(() => {
    if (!open) return;
    setMode(inspectTarget && initialMode === 'inspect' ? 'inspect' : 'gallery');
  }, [open, initialMode, inspectKey, inspectTarget]);

  // Sync title draft ONLY when modal opens or the inspected target identity changes
  useEffect(() => {
    if (!open || !inspectTarget) {
      setDraftTitle('');
      return;
    }
    if (inspectTarget.kind === 'canvas') {
      const entry = workspace.canvasCards.find((c) => c.id === inspectTarget.cardId);
      setDraftTitle(entry?.customTitle || '');
    } else if (inspectTarget.kind === 'core') {
      setDraftTitle(workspace.coreCards[inspectTarget.coreId]?.customTitle || '');
    } else {
      setDraftTitle(workspace.kpiCards[inspectTarget.kpiId]?.customTitle || '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, inspectKey]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  const activeCanvasEntry =
    inspectTarget?.kind === 'canvas'
      ? workspace.canvasCards.find((c) => c.id === inspectTarget.cardId) ?? null
      : null;

  const activeCoreEntry =
    inspectTarget?.kind === 'core' ? workspace.coreCards[inspectTarget.coreId] : null;

  const activeKpiEntry =
    inspectTarget?.kind === 'kpi' ? workspace.kpiCards[inspectTarget.kpiId] : null;

  const inspectedDefaultTitle =
    inspectTarget?.kind === 'canvas'
      ? getSuggestedCardMeta(inspectTarget.cardId)?.title || 'کارت داشبورد'
      : inspectTarget?.kind === 'core'
        ? CORE_SECTION_DEFAULT_TITLES[inspectTarget.coreId]
        : inspectTarget?.kind === 'kpi'
          ? KPI_CARD_DEFAULT_TITLES[inspectTarget.kpiId]
          : 'کارت داشبورد';

  const handleTitleChange = (val: string) => {
    setDraftTitle(val);
    if (!inspectTarget) return;
    const clean = val.trim().slice(0, 80);
    if (inspectTarget.kind === 'canvas') {
      onUpdateCanvasCard(inspectTarget.cardId, { customTitle: clean || undefined });
    } else if (inspectTarget.kind === 'core') {
      onUpdateCoreSection(inspectTarget.coreId, { customTitle: clean || undefined });
    } else {
      onUpdateKpiCard(inspectTarget.kpiId, { customTitle: clean || undefined });
    }
  };

  const handleResetTitle = () => {
    setDraftTitle('');
    if (!inspectTarget) return;
    if (inspectTarget.kind === 'canvas') {
      onUpdateCanvasCard(inspectTarget.cardId, { customTitle: undefined });
    } else if (inspectTarget.kind === 'core') {
      onUpdateCoreSection(inspectTarget.coreId, { customTitle: undefined });
    } else {
      onUpdateKpiCard(inspectTarget.kpiId, { customTitle: undefined });
    }
  };

  const getCoreMappedTopSection = (
    coreId: DashboardCoreSectionId
  ): DashboardTopSectionId | null => {
    if (coreId === 'hero_liquidity') return 'hero_grid';
    if (coreId === 'morning_briefing') return 'morning_briefing';
    if (coreId === 'pending_approvals') return 'pending_approvals';
    return null;
  };

  const canvasIdx = activeCanvasEntry
    ? workspace.canvasCards.findIndex((c) => c.id === activeCanvasEntry.id)
    : -1;
  const kpiIdx =
    inspectTarget?.kind === 'kpi' ? kpiOrder.indexOf(inspectTarget.kpiId) : -1;
  const mappedSection =
    inspectTarget?.kind === 'core' ? getCoreMappedTopSection(inspectTarget.coreId) : null;
  const sectionIdx = mappedSection ? workspace.sectionOrder.indexOf(mappedSection) : -1;

  const coreIds: DashboardCoreSectionId[] = [
    'sync_health_bar',
    'hero_liquidity',
    'morning_briefing',
    'pending_approvals',
  ];

  const modalContent = (
    <AnimatePresence>
      {open && (
        <motion.div
          dir="rtl"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={MODAL_BACKDROP_TRANSITION}
          onClick={onClose}
          className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-5 bg-slate-950/60 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="تنظیمات کارت‌ها و چیدمان داشبورد"
        >
          <motion.div
            initial={MODAL_DIALOG_INITIAL}
            animate={MODAL_DIALOG_ANIMATE}
            exit={MODAL_DIALOG_EXIT}
            transition={MODAL_SPRING_TRANSITION}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 inline-flex items-center justify-center shrink-0">
              {mode === 'inspect' ? (
                <SlidersHorizontal className="w-4 h-4" />
              ) : (
                <LayoutGrid className="w-4 h-4" />
              )}
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                {mode === 'inspect'
                  ? `تنظیمات «${draftTitle.trim() || inspectedDefaultTitle}»`
                  : 'شخصی‌سازی کارت‌ها و چیدمان داشبورد'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                تغییرات فوراً روی داشبورد اعمال و در مرورگر ذخیره می‌شوند.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {inspectTarget && (
              <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100/70 dark:bg-slate-800/70">
                <button
                  type="button"
                  onClick={() => setMode('inspect')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    mode === 'inspect'
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  تنظیم همین کارت
                </button>
                <button
                  type="button"
                  onClick={() => setMode('gallery')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    mode === 'gallery'
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  همه کارت‌ها و بخش‌ها
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="بستن پنجره تنظیمات داشبورد"
              className="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {mode === 'inspect' && inspectTarget ? (
            <div className="space-y-5">
              {/* Custom Title Input */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    عنوان دلخواه کارت
                  </label>
                  {draftTitle.trim() && (
                    <button
                      type="button"
                      onClick={handleResetTitle}
                      className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      بازگردانی عنوان پیش‌فرض
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder={inspectedDefaultTitle}
                  maxLength={80}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
              </div>

              {/* Position Up/Down Controls */}
              {(activeCanvasEntry || inspectTarget.kind === 'kpi' || mappedSection) && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      ترتیب و جایگاه در داشبورد
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                      {activeCanvasEntry && canvasIdx >= 0
                        ? `جایگاه ${toPersianDigits(canvasIdx + 1)} از ${toPersianDigits(workspace.canvasCards.length)} در شبکه کارت‌ها`
                        : inspectTarget.kind === 'kpi' && kpiIdx >= 0
                          ? `جایگاه ${toPersianDigits(kpiIdx + 1)} از ${toPersianDigits(kpiOrder.length)} در ستون KPI`
                          : mappedSection && sectionIdx >= 0
                            ? `جایگاه ${toPersianDigits(sectionIdx + 1)} از ${toPersianDigits(workspace.sectionOrder.length)} در بخش‌های اصلی داشبورد`
                            : ''}
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      disabled={
                        activeCanvasEntry
                          ? canvasIdx <= 0
                          : inspectTarget.kind === 'kpi'
                            ? kpiIdx <= 0
                            : sectionIdx <= 0
                      }
                      onClick={() => {
                        if (activeCanvasEntry) {
                          onMoveCanvasCard(activeCanvasEntry.id, 'up');
                        } else if (inspectTarget.kind === 'kpi') {
                          onMoveKpiCard(inspectTarget.kpiId, 'up');
                        } else if (mappedSection) {
                          onMoveSection(mappedSection, 'up');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-400 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                      <span>انتقال به بالا</span>
                    </button>
                    <button
                      type="button"
                      disabled={
                        activeCanvasEntry
                          ? canvasIdx === -1 || canvasIdx >= workspace.canvasCards.length - 1
                          : inspectTarget.kind === 'kpi'
                            ? kpiIdx === -1 || kpiIdx >= kpiOrder.length - 1
                            : sectionIdx === -1 || sectionIdx >= workspace.sectionOrder.length - 1
                      }
                      onClick={() => {
                        if (activeCanvasEntry) {
                          onMoveCanvasCard(activeCanvasEntry.id, 'down');
                        } else if (inspectTarget.kind === 'kpi') {
                          onMoveKpiCard(inspectTarget.kpiId, 'down');
                        } else if (mappedSection) {
                          onMoveSection(mappedSection, 'down');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-400 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                      <span>انتقال به پایین</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Column Span Selector (Canvas Cards) */}
              {activeCanvasEntry && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    عرض کارت در گرید دسکتاپ (۱۲ ستونه)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {CARD_SPAN_OPTIONS.map((opt) => {
                      const active = activeCanvasEntry.span === opt.span;
                      return (
                        <button
                          key={opt.span}
                          type="button"
                          onClick={() =>
                            onUpdateCanvasCard(activeCanvasEntry.id, {
                              span: opt.span as DashboardCardSpan,
                            })
                          }
                          className={`h-10 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Tone / Color Swatch Selector */}
              {(activeCanvasEntry || activeCoreEntry || activeKpiEntry) && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                    <Palette className="w-3.5 h-3.5 text-indigo-500" />
                    <span>رنگ‌بندی و تم کارت</span>
                  </div>
                  {inspectTarget.kind === 'kpi' ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {KPI_TONE_CHOICES.map((opt) => {
                        const current = activeKpiEntry?.tone || 'auto';
                        const selected = current === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              onUpdateKpiCard(inspectTarget.kpiId, {
                                tone: opt.value === 'auto' ? undefined : opt.value,
                              })
                            }
                            className={`h-10 px-3 rounded-xl border inline-flex items-center gap-2 text-xs font-semibold transition-colors cursor-pointer ${
                              selected
                                ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-500 text-indigo-900 dark:text-indigo-200'
                                : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                            }`}
                          >
                            <span className={`w-3 h-3 rounded-full shrink-0 ${opt.dotClass}`} />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {CARD_TONE_OPTIONS.map((opt) => {
                        const currentTone: DashboardCardTone = activeCanvasEntry
                          ? activeCanvasEntry.tone
                          : activeCoreEntry?.tone || 'default';
                        const selected = currentTone === opt.tone;
                        return (
                          <button
                            key={opt.tone}
                            type="button"
                            onClick={() => {
                              if (activeCanvasEntry) {
                                onUpdateCanvasCard(activeCanvasEntry.id, { tone: opt.tone });
                              } else if (inspectTarget.kind === 'core') {
                                onUpdateCoreSection(inspectTarget.coreId, { tone: opt.tone });
                              }
                            }}
                            className={`h-10 px-3 rounded-xl border inline-flex items-center gap-2 text-xs font-semibold transition-colors cursor-pointer ${
                              selected
                                ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-500 text-indigo-900 dark:text-indigo-200'
                                : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                            }`}
                          >
                            <span className={`w-3 h-3 rounded-full shrink-0 ${opt.swatchClass}`} />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Remove / Hide Action */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                {activeCanvasEntry ? (
                  <button
                    type="button"
                    onClick={() => {
                      onRemoveCanvasCard(activeCanvasEntry.id);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-bold hover:bg-rose-100 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف این کارت از داشبورد</span>
                  </button>
                ) : inspectTarget.kind === 'core' ? (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateCoreSection(inspectTarget.coreId, {
                        hidden: !workspace.coreCards[inspectTarget.coreId]?.hidden,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-rose-400 cursor-pointer"
                  >
                    {workspace.coreCards[inspectTarget.coreId]?.hidden ? (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>نمایش مجدد این بخش</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>مخفی کردن از داشبورد</span>
                      </>
                    )}
                  </button>
                ) : inspectTarget.kind === 'kpi' ? (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateKpiCard(inspectTarget.kpiId, {
                        hidden: !workspace.kpiCards[inspectTarget.kpiId]?.hidden,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-rose-400 cursor-pointer"
                  >
                    {workspace.kpiCards[inspectTarget.kpiId]?.hidden ? (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>نمایش مجدد شاخص</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>مخفی کردن شاخص</span>
                      </>
                    )}
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                >
                  تایید و بستن
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Section 1: Top-level Dashboard Zones Order */}
              <section className="space-y-2.5">
                <div>
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                    ترتیب بخش‌های اصلی داشبورد
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    می‌توانید جایگاه بخش کارت نرخ ارز و کارت‌های عملیاتی را حتی به بالای صفحه منتقل کنید.
                  </p>
                </div>
                <div className="space-y-1.5">
                  {workspace.sectionOrder.map((secId, idx) => (
                    <div
                      key={secId}
                      className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-md bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[11px] font-code font-bold inline-flex items-center justify-center shrink-0">
                          {toPersianDigits(idx + 1)}
                        </span>
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {TOP_SECTION_LABELS[secId]}
                        </span>
                      </div>
                      <div className="inline-flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => onMoveSection(secId, 'up')}
                          aria-label={`انتقال ${TOP_SECTION_LABELS[secId]} به بالا`}
                          className="h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === workspace.sectionOrder.length - 1}
                          onClick={() => onMoveSection(secId, 'down')}
                          aria-label={`انتقال ${TOP_SECTION_LABELS[secId]} به پایین`}
                          className="h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Section 2: Suggested Cards Library (Live FX + Analytical & Operational Cards) */}
              <section className="space-y-2.5">
                <div>
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                    کارت‌های داشبورد (نرخ ارز، اسناد، خزانه و گزارش‌های هوشمند)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    کارت‌های فعال را جابه‌جا یا تنظیم کنید و کارت‌های مخفی‌شده یا پیشنهادی را با یک کلیک اضافه کنید.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {SUGGESTED_DASHBOARD_CARDS.map((card) => {
                    const activeEntry = workspace.canvasCards.find((c) => c.id === card.id);
                    const activeIdx = activeEntry
                      ? workspace.canvasCards.findIndex((c) => c.id === card.id)
                      : -1;
                    return (
                      <div
                        key={card.id}
                        className={`p-3 rounded-xl border flex flex-col justify-between gap-2.5 ${
                          activeEntry
                            ? 'border-indigo-300/80 dark:border-indigo-700/80 bg-indigo-50/40 dark:bg-indigo-950/25'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                              {activeEntry?.customTitle || card.title}
                            </span>
                            <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                              {card.category}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                            {card.description}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/80">
                          {activeEntry ? (
                            <>
                              <div className="inline-flex items-center gap-1">
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                                  <Check className="w-3.5 h-3.5" />
                                  <span>فعال ({toPersianDigits(activeIdx + 1)})</span>
                                </span>
                                <button
                                  type="button"
                                  disabled={activeIdx <= 0}
                                  onClick={() => onMoveCanvasCard(card.id, 'up')}
                                  aria-label={`انتقال ${card.title} به بالا`}
                                  className="h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={activeIdx >= workspace.canvasCards.length - 1}
                                  onClick={() => onMoveCanvasCard(card.id, 'down')}
                                  aria-label={`انتقال ${card.title} به پایین`}
                                  className="h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                              </div>
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onInspectTargetChange?.({ kind: 'canvas', cardId: card.id });
                                    setMode('inspect');
                                  }}
                                  className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 cursor-pointer"
                                >
                                  تنظیمات
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onRemoveCanvasCard(card.id)}
                                  className="px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-800/70 text-[11px] font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
                                >
                                  حذف
                                </button>
                              </div>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onAddSuggestedCard(card.id)}
                              className="w-full h-8 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>افزودن به داشبورد</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Section 3: Core Dashboard Cards & KPI Cards */}
              <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                    بخش‌های ثابت داشبورد
                  </h3>
                  <div className="space-y-1.5">
                    {coreIds.map((coreId) => {
                      const cfg = workspace.coreCards[coreId];
                      return (
                        <div
                          key={coreId}
                          className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                              {cfg?.customTitle || CORE_SECTION_DEFAULT_TITLES[coreId]}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                              {cfg?.hidden ? 'مخفی‌شده' : 'قابل مشاهده'}
                            </div>
                          </div>
                          <div className="inline-flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                onInspectTargetChange?.({ kind: 'core', coreId });
                                setMode('inspect');
                              }}
                              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 cursor-pointer"
                            >
                              تنظیم
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateCoreSection(coreId, { hidden: !cfg?.hidden })
                              }
                              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              {cfg?.hidden ? 'نمایش' : 'مخفی'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                    کارت‌های شاخص کلیدی (KPI)
                  </h3>
                  <div className="space-y-1.5">
                    {kpiOrder.map((kpiId, idx) => {
                      const cfg = workspace.kpiCards[kpiId];
                      return (
                        <div
                          key={kpiId}
                          className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                              {cfg?.customTitle || KPI_CARD_DEFAULT_TITLES[kpiId]}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                              رتبه {toPersianDigits(idx + 1)} · {cfg?.hidden ? 'مخفی‌شده' : 'فعال'}
                            </div>
                          </div>
                          <div className="inline-flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => onMoveKpiCard(kpiId, 'up')}
                              aria-label={`انتقال شاخص ${KPI_CARD_DEFAULT_TITLES[kpiId]} به بالا`}
                              className="h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === kpiOrder.length - 1}
                              onClick={() => onMoveKpiCard(kpiId, 'down')}
                              aria-label={`انتقال شاخص ${KPI_CARD_DEFAULT_TITLES[kpiId]} به پایین`}
                              className="h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onInspectTargetChange?.({ kind: 'kpi', kpiId });
                                setMode('inspect');
                              }}
                              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 cursor-pointer"
                            >
                              تنظیم
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateKpiCard(kpiId, { hidden: !cfg?.hidden })
                              }
                              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              {cfg?.hidden ? 'نمایش' : 'مخفی'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/75 dark:bg-slate-950/60">
          <button
            type="button"
            onClick={onResetAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-rose-400 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>بازنشانی کامل به پیش‌فرض</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white text-xs font-bold cursor-pointer"
          >
            بستن
          </button>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return createPortal(modalContent, document.body);
};
