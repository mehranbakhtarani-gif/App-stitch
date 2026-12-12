import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Button as GlisseButton, Glass } from 'glisse';
import {
  closestCenter,
  defaultDropAnimationSideEffects,
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  DropAnimation,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  BarChart3,
  Barcode,
  BookOpen,
  Briefcase,
  Check,
  ChevronLeft,
  Clock,
  Coins,
  Eye,
  FileSpreadsheet,
  FileText,
  GripVertical,
  HardDrive,
  Inbox,
  Landmark,
  LayoutDashboard,
  LayoutGrid,
  Package,
  Plus,
  RotateCcw,
  Scale,
  ShieldAlert,
  Ship,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Users,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useAccounting } from '../context/AccountingContext';
import { useWorkspaceExtensions } from '../context/WorkspaceExtensionsContext';
import { formatCompactMoney, formatMoney, toPersianDigits } from '../shared/format';
import { computeChequeAlerts, useChequeAlertPreferences } from '../lib/chequeAlerts';
import {
  computeCashFlowLiquidityRadar,
  DashboardViewMode,
  loadDashboardViewMode,
  saveDashboardViewMode,
} from '../lib/smartIntelligence';
import { ActiveModule } from '../types/accounting';
import { OfflineSyncHealthDashboard } from './OfflineSyncHealthDashboard';
import { BentoSummaryCards, type BentoSummaryCardItem } from './dashboard/BentoSummaryCards';
import { PendingApprovalSummaryCards } from './dashboard/PendingApprovalSummaryCards';
import { RecentInvoicesBentoCard } from './dashboard/RecentInvoicesBentoCard';
import { SortableDashboardCard } from './dashboard/SortableDashboardCard';
import {
  BentoWidgetCardSkeleton,
  DashboardCompactStripSkeleton,
  FinancialRatiosStripSkeleton,
  MorningBriefingSkeleton,
} from './dashboard/DashboardCardSkeletons';
import {
  BalanceGlowLevel,
  getBalanceGlowClass,
  MorningSmartBriefingBar,
} from './dashboard/OfflineIntelligenceBentoSection';
import { useAppearancePreferences } from './AppearanceStudioPopover';
import {
  CleanPragnanzAndDirectCharts,
  DailyAccountingProgressCard,
  ParetoQuickLaunchStrip,
} from './ui/DesignLawsPrimitives';
import { buildBentoEntranceVariants, useAdaptivePerformance } from '../lib/smartMotion';
import { pushUndoAction } from '../lib/undoHistory';
import { ScrollableSegmentedStrip } from './ui/ScrollableSegmentedStrip';
import { AnimatedTabPanel } from './ui/AnimatedTabPanel';
import { AnimatedMetricValue } from './ui/AnimatedMetricValue';
import { SmartDashboardSearchBox } from './SmartGlobalSearch';
import { FinancialHeatmapCalendar } from './FinancialHeatmapCalendar';
import { FinancialRatioTooltip } from './FinancialRatioTooltip';
import {
  buildPendingApprovalItems,
  computePendingApprovalsSummary,
} from '../lib/pendingApprovalsSummary';
import {
  auditPendingApprovalItems,
  buildDebtorReminderMessages,
  evaluateSmartRules,
  loadSmartRules,
  saveSmartRules,
  type SmartAutomationRule,
  type SmartRuleTrigger,
} from '../lib/smartAutomationEngine';
import { SmartVisionScannerModal } from './dashboard/SmartVisionScannerModal';
import { MobileQuickEntrySheet } from './MobileQuickEntrySheet';
import { MessengerShareActions } from './MessengerShareActions';
import { formatChequeReminderShareMessage } from '../lib/apexExtensions';
import { SmartIntelligenceHubPanel } from './dashboard/SmartIntelligenceHubPanel';
import {
  DashboardCardExpandModal,
  type DashboardExpandableCardId,
} from './dashboard/DashboardCardExpandModal';
import { AnalyticsSuitePanel } from './dashboard/AnalyticsSuitePanel';
import {
  HolooOperationsPanel,
  type ClassicCategoryBlock,
  type QuickOperationTile,
} from './dashboard/HolooOperationsPanel';
import type { LocalFirstMeshController } from '../hooks/useLocalFirstMeshSync';
import { fuzzyFilterAndRank, normalizeFuzzyText } from '../lib/fuzzySearch';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import {
  DashboardCardManagerModal,
  type CardInspectTarget,
} from './dashboard/DashboardCardManagerModal';
import { SuggestedOrCustomCardContent } from './dashboard/SuggestedAndCustomCardsRenderer';
import {
  addSuggestedCardToWorkspace,
  CORE_SECTION_DEFAULT_TITLES,
  type CoreSectionOverride,
  type DashboardCanvasCardEntry,
  type DashboardCoreSectionId,
  type DashboardKpiCardId,
  type DashboardLayoutConfig,
  type DashboardSuggestedCardId,
  type DashboardTopSectionId,
  type DashboardWorkspaceConfig,
  getCardToneSurfaceClass,
  getEffectiveCanvasSpan,
  getSuggestedCardMeta,
  isDefaultDashboardLayout,
  isDefaultDashboardWorkspace,
  KPI_CARD_DEFAULT_TITLES,
  type KpiCardOverride,
  loadDashboardLayout,
  loadDashboardWorkspaceConfig,
  moveCanvasCardStepInWorkspace,
  moveItemStep,
  moveSectionStepInWorkspace,
  removeCanvasCardFromWorkspace,
  reorderCanvasCardsInWorkspace,
  reorderIds,
  resetDashboardLayoutStorage,
  resetDashboardWorkspaceStorage,
  saveDashboardLayout,
  saveDashboardWorkspaceConfig,
  TOP_SECTION_LABELS,
  updateCanvasCardInWorkspace,
} from '../lib/dashboardLayout';

const INVOICE_TYPE_SEARCH_LABELS: Record<string, string> = {
  sale: 'فاکتور فروش رسمی مودیان',
  purchase: 'فاکتور خرید واردات',
  proforma: 'پیش‌فاکتور پیشفاکتور استعلام قیمت',
  sale_return: 'برگشت از فروش مرجوعی',
  purchase_return: 'برگشت از خرید مرجوعی',
  waste: 'ضایعات کسری انبار',
};

type DashboardWorkspaceTab = 'executive' | 'intelligence' | 'analytics' | 'operations' | 'sync_health';

const WORKSPACE_TABS: {
  id: DashboardWorkspaceTab;
  label: string;
  sublabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'executive', label: 'نمای اجرایی', sublabel: 'اولویت‌های امروز', icon: LayoutDashboard },
  { id: 'intelligence', label: 'هوشمندی و شبیه‌ساز', sublabel: 'What-If و قوانین خودکار', icon: Sparkles },
  { id: 'analytics', label: 'تحلیل و نمودارها', sublabel: 'نقدینگی و سود و زیان', icon: BarChart3 },
  { id: 'operations', label: 'عملیات سریع', sublabel: 'فست‌مد و ثبت فوری', icon: Zap },
  { id: 'sync_health', label: 'سلامت آفلاین و سینک', sublabel: 'IndexedDB و P2P ۳ دستگاه', icon: Activity },
];

const SHAMSI_MONTHS = [
  { key: '01', name: 'فروردین' },
  { key: '02', name: 'اردیبهشت' },
  { key: '03', name: 'خرداد' },
  { key: '04', name: 'تیر' },
  { key: '05', name: 'مرداد' },
  { key: '06', name: 'شهریور' },
  { key: '07', name: 'مهر' },
  { key: '08', name: 'آبان' },
  { key: '09', name: 'آذر' },
  { key: '10', name: 'دی' },
  { key: '11', name: 'بهمن' },
  { key: '12', name: 'اسفند' },
];

const EXPENSE_COLORS = ['#38bdf8', '#67e8f9', '#34d399', '#f59e0b', '#fb7185', '#94a3b8'];
const BANK_COLORS = ['#38bdf8', '#67e8f9', '#34d399', '#0284c7', '#14b8a6'];

const snappySpring = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.8,
};

const widgetDropAnimation: DropAnimation = {
  duration: 180,
  easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
  sideEffects: defaultDropAnimationSideEffects({
    styles: {
      active: {
        opacity: '0.35',
      },
    },
  }),
};

export const DashboardView: React.FC<{
  onNavigate: (mod: ActiveModule, intent?: string, subKey?: string) => void;
  onOpenCopilot?: () => void;
  localMesh?: LocalFirstMeshController;
  onOpenQueueMonitor?: () => void;
  onOpenSystemHealth?: () => void;
  initialIntent?: string;
  clearIntent?: () => void;
}> = ({
  onNavigate,
  onOpenCopilot,
  localMesh,
  onOpenQueueMonitor,
  onOpenSystemHealth,
  initialIntent,
  clearIntent,
}) => {
  const {
    profile,
    isWorkspaceLoading,
    trialBalance,
    incomeStatement,
    balanceSheet,
    invoices,
    vouchers,
    products,
    cheques,
    accounts,
    parties,
    partyBalances,
    importDossiers,
    salesOrders,
    subcontractJobs,
    activeOperator,
    createVoucher,
    finalizeVoucher,
    finalizeAllDraftVouchers,
    convertProformaToSale,
    clearImportDossier,
    invoiceSalesOrder,
    updateChequeStatus,
    triggerLocalBackupNow,
    lastLocalBackupAt,
    showToast,
  } = useAccounting();

  const { prefs: chequeAlertPrefs } = useChequeAlertPreferences();
  const {
    favoriteMenus: favoriteKeys,
    setFavoriteMenusSynced,
    reservedInvoices,
    warehouseSlips,
    pettyCashItems,
  } = useWorkspaceExtensions();

  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<DashboardWorkspaceTab>('executive');
  const [viewMode, setViewMode] = useState<DashboardViewMode>(() => loadDashboardViewMode());
  const [showMobileDisplayTools, setShowMobileDisplayTools] = useState(false);
  const [showPeriodComparison, setShowPeriodComparison] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('apex_dash_period_cmp_v1') === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      window.localStorage.setItem('apex_dash_period_cmp_v1', showPeriodComparison ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [showPeriodComparison]);
  const [quickSearch, setQuickSearch] = useState('');
  const debouncedQuickSearch = useDebouncedValue(quickSearch, 90);
  const adaptivePerf = useAdaptivePerformance();
  const pointerRafRef = useRef<number | null>(null);
  const [appearancePrefs] = useAppearancePreferences();
  const bentoMotionVariants = useMemo(
    () =>
      buildBentoEntranceVariants(
        adaptivePerf.effectiveTier === '120' ? 120 : 60,
        appearancePrefs.reducedMotion,
        adaptivePerf.effectiveTier
      ),
    [adaptivePerf.effectiveTier, appearancePrefs.reducedMotion]
  );
  useEffect(() => {
    return () => {
      if (pointerRafRef.current !== null) {
        window.cancelAnimationFrame(pointerRafRef.current);
      }
    };
  }, []);
  const [isBrowserOnline, setIsBrowserOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Vision OCR Scanner Modal, 15-Second Mobile Quick Entry Sheet & Smart Automation Rules State
  const [visionScannerOpen, setVisionScannerOpen] = useState(false);
  const [quickEntrySheetOpen, setQuickEntrySheetOpen] = useState(false);
  const [showDesignLawsHub, setShowDesignLawsHub] = useState<boolean>(true);
  const [smartRules, setSmartRules] = useState<SmartAutomationRule[]>(() => loadSmartRules());

  useEffect(() => {
    if (!initialIntent) return;
    if (initialIntent === 'vision-scan') {
      setVisionScannerOpen(true);
      clearIntent?.();
    } else if (initialIntent === 'intelligence' || initialIntent === 'whatif') {
      setActiveWorkspaceTab('intelligence');
      clearIntent?.();
    } else if (initialIntent === 'analytics') {
      setActiveWorkspaceTab('analytics');
      clearIntent?.();
    } else if (initialIntent === 'executive') {
      setActiveWorkspaceTab('executive');
      clearIntent?.();
    }
  }, [initialIntent, clearIntent]);

  // Persistent Drag-and-Drop & Universal Dashboard Workspace State
  const [dashboardLayout, setDashboardLayout] = useState<DashboardLayoutConfig>(() =>
    loadDashboardLayout()
  );
  const [workspaceConfig, setWorkspaceConfig] = useState<DashboardWorkspaceConfig>(() =>
    loadDashboardWorkspaceConfig()
  );
  const [isCustomizingLayout, setIsCustomizingLayout] = useState(false);
  const [activeDragWidgetId, setActiveDragWidgetId] = useState<string | null>(null);
  const [cardManagerOpen, setCardManagerOpen] = useState(false);
  const [cardManagerMode, setCardManagerMode] = useState<'gallery' | 'inspect'>('gallery');
  const [inspectTarget, setInspectTarget] = useState<CardInspectTarget>(null);

  // Full-Size / Fullscreen Expanded Card Modal State
  const [expandedCardId, setExpandedCardId] = useState<DashboardExpandableCardId | null>(null);

  const widgetSensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 4 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 120, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const updateDashboardLayout = useCallback(
    (updater: (prev: DashboardLayoutConfig) => DashboardLayoutConfig) => {
      setDashboardLayout((prev) => {
        const next = updater(prev);
        saveDashboardLayout(next);
        return next;
      });
    },
    []
  );

  const updateWorkspace = useCallback(
    (updater: (prev: DashboardWorkspaceConfig) => DashboardWorkspaceConfig) => {
      setWorkspaceConfig((prev) => {
        const next = updater(prev);
        saveDashboardWorkspaceConfig(next);
        return next;
      });
    },
    []
  );

  const handleReorderKpiCards = useCallback(
    (activeId: DashboardKpiCardId, overId: DashboardKpiCardId) => {
      updateDashboardLayout((prev) => ({
        ...prev,
        kpiOrder: reorderIds(prev.kpiOrder, activeId, overId),
      }));
    },
    [updateDashboardLayout]
  );

  const handleMoveKpiCardStep = useCallback(
    (id: DashboardKpiCardId, direction: 'up' | 'down') => {
      updateDashboardLayout((prev) => ({
        ...prev,
        kpiOrder: moveItemStep(prev.kpiOrder, id, direction),
      }));
    },
    [updateDashboardLayout]
  );

  const handleWidgetDragStart = useCallback((event: DragStartEvent) => {
    setActiveDragWidgetId(String(event.active.id));
  }, []);

  const handleWidgetDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      setActiveDragWidgetId(null);
      if (!over || active.id === over.id) return;
      updateWorkspace((prev) =>
        reorderCanvasCardsInWorkspace(prev, String(active.id), String(over.id))
      );
    },
    [updateWorkspace]
  );

  const handleMoveCanvasCard = useCallback(
    (cardId: string, direction: 'up' | 'down') => {
      updateWorkspace((prev) => moveCanvasCardStepInWorkspace(prev, cardId, direction));
    },
    [updateWorkspace]
  );

  const handleMoveSectionStep = useCallback(
    (sectionId: DashboardTopSectionId, direction: 'up' | 'down') => {
      updateWorkspace((prev) => moveSectionStepInWorkspace(prev, sectionId, direction));
    },
    [updateWorkspace]
  );

  const handleAddSuggestedCard = useCallback(
    (cardId: DashboardSuggestedCardId) => {
      updateWorkspace((prev) => addSuggestedCardToWorkspace(prev, cardId));
      const meta = getSuggestedCardMeta(cardId);
      showToast(`کارت «${meta?.title || cardId}» به داشبورد اضافه شد.`, 'success');
    },
    [updateWorkspace, showToast]
  );

  const handleRemoveCanvasCard = useCallback(
    (cardId: string) => {
      const entry = workspaceConfig.canvasCards.find((c) => c.id === cardId);
      const label = entry?.customTitle || getSuggestedCardMeta(cardId)?.title || 'کارت داشبورد';
      updateWorkspace((prev) => removeCanvasCardFromWorkspace(prev, cardId));
      showToast(`کارت «${label}» از داشبورد حذف شد. از بخش کارت‌های پیشنهادی قابل بازگردانی است.`);
    },
    [workspaceConfig.canvasCards, updateWorkspace, showToast]
  );

  const handleUpdateCanvasCard = useCallback(
    (
      cardId: string,
      patch: Partial<Pick<DashboardCanvasCardEntry, 'customTitle' | 'span' | 'tone'>>
    ) => {
      updateWorkspace((prev) => updateCanvasCardInWorkspace(prev, cardId, patch));
    },
    [updateWorkspace]
  );

  const handleUpdateCoreSection = useCallback(
    (coreId: DashboardCoreSectionId, patch: Partial<CoreSectionOverride>) => {
      updateWorkspace((prev) => ({
        ...prev,
        coreCards: {
          ...prev.coreCards,
          [coreId]: {
            ...prev.coreCards[coreId],
            ...patch,
          },
        },
      }));
    },
    [updateWorkspace]
  );

  const handleUpdateKpiCard = useCallback(
    (kpiId: DashboardKpiCardId, patch: Partial<KpiCardOverride>) => {
      updateWorkspace((prev) => ({
        ...prev,
        kpiCards: {
          ...prev.kpiCards,
          [kpiId]: {
            ...prev.kpiCards[kpiId],
            ...patch,
          },
        },
      }));
    },
    [updateWorkspace]
  );

  const openSuggestedGallery = useCallback(() => {
    setInspectTarget(null);
    setCardManagerMode('gallery');
    setCardManagerOpen(true);
  }, []);

  const openInspectCanvasCard = useCallback((cardId: string) => {
    setInspectTarget({ kind: 'canvas', cardId });
    setCardManagerMode('inspect');
    setCardManagerOpen(true);
  }, []);

  const openInspectCoreSection = useCallback((coreId: DashboardCoreSectionId) => {
    setInspectTarget({ kind: 'core', coreId });
    setCardManagerMode('inspect');
    setCardManagerOpen(true);
  }, []);

  const openInspectKpiCard = useCallback((kpiId: DashboardKpiCardId) => {
    setInspectTarget({ kind: 'kpi', kpiId });
    setCardManagerMode('inspect');
    setCardManagerOpen(true);
  }, []);

  const handleResetDashboardLayout = useCallback(() => {
    const previousLayout: DashboardLayoutConfig = {
      kpiOrder: [...dashboardLayout.kpiOrder],
      widgetOrder: [...dashboardLayout.widgetOrder],
      hiddenWidgets: [...dashboardLayout.hiddenWidgets],
    };
    const previousWorkspace: DashboardWorkspaceConfig = JSON.parse(
      JSON.stringify(workspaceConfig)
    );
    const resetLayout = resetDashboardLayoutStorage();
    const resetWorkspace = resetDashboardWorkspaceStorage();
    setDashboardLayout(resetLayout);
    setWorkspaceConfig(resetWorkspace);
    pushUndoAction({
      label: 'بازنشانی چیدمان داشبورد',
      detail: 'کارت‌ها و بخش‌های داشبورد به حالت پیش‌فرض بازگردانی شدند',
      undo: () => {
        saveDashboardLayout(previousLayout);
        saveDashboardWorkspaceConfig(previousWorkspace);
        setDashboardLayout(previousLayout);
        setWorkspaceConfig(previousWorkspace);
      },
    });
    showToast('چیدمان و تنظیمات تمام کارت‌های داشبورد به حالت پیش‌فرض بازنشانی شد.');
  }, [dashboardLayout, workspaceConfig, showToast]);

  const layoutIsDefault = useMemo(
    () => isDefaultDashboardLayout(dashboardLayout) && isDefaultDashboardWorkspace(workspaceConfig),
    [dashboardLayout, workspaceConfig]
  );

  const [liquidityMetric, setLiquidityMetric] = useState<'balance' | 'inflow' | 'outflow'>('balance');

  const activeCanvasCards = workspaceConfig.canvasCards;
  const visibleCanvasIds = useMemo(
    () => activeCanvasCards.map((c) => c.id),
    [activeCanvasCards]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOnline = () => setIsBrowserOnline(true);
    const onOffline = () => setIsBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const handleChangeViewMode = (mode: DashboardViewMode) => {
    setViewMode(mode);
    saveDashboardViewMode(mode);
  };

  const toggleFavoriteKey = (key: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const next = favoriteKeys.includes(key)
      ? favoriteKeys.filter((k) => k !== key)
      : [...favoriteKeys, key];
    setFavoriteMenusSynced(next);
  };

  const unit = profile.currencyUnit;
  const currencyWord = unit === 'IRT' ? 'تومان' : 'ریال';
  const unitLabel = unit === 'IRT' ? 'میلیون تومان' : 'میلیون ریال';
  const millionDivisor = unit === 'IRT' ? 10_000_000 : 1_000_000;

  // Live Cash & Bank Liquidity (101xx + 102xx)
  const cashBalanceIrr = useMemo(
    () =>
      trialBalance
        .filter((r) => r.accountCode.startsWith('101'))
        .reduce((s, r) => s + r.balanceDebit - r.balanceCredit, 0),
    [trialBalance]
  );

  const bankBalanceIrr = useMemo(
    () =>
      trialBalance
        .filter((r) => r.accountCode.startsWith('102'))
        .reduce((s, r) => s + r.balanceDebit - r.balanceCredit, 0),
    [trialBalance]
  );

  const liquidity = cashBalanceIrr + bankBalanceIrr;

  const unbalancedVouchersCount = useMemo(
    () => vouchers.filter((v) => Math.abs(v.totalDebit - v.totalCredit) > 1).length,
    [vouchers]
  );

  const balanceDiffIrr =
    balanceSheet.totalAssets - (balanceSheet.totalLiabilities + balanceSheet.totalEquity);

  const openCreditInvoicesStats = useMemo(() => {
    const open = invoices.filter(
      (i) => i.status !== 'cancelled' && i.invoiceType === 'sale' && i.creditAmount > 0
    );
    return {
      count: open.length,
      totalIrr: open.reduce((s, i) => s + i.creditAmount, 0),
    };
  }, [invoices]);

  // Smart 30-Day Cash-Flow & Cheque Liquidity Radar
  const liquidityRadar = useMemo(
    () =>
      computeCashFlowLiquidityRadar({
        currentLiquidity: liquidity,
        cheques,
      }),
    [liquidity, cheques]
  );

  const pendingApprovalsSummary = useMemo(
    () =>
      computePendingApprovalsSummary({
        vouchers,
        invoices,
        reservedInvoices,
        importDossiers,
        salesOrders,
        subcontractJobs,
        warehouseSlips,
        pettyCashItems,
      }),
    [
      vouchers,
      invoices,
      reservedInvoices,
      importDossiers,
      salesOrders,
      subcontractJobs,
      warehouseSlips,
      pettyCashItems,
    ]
  );

  const pendingApprovalItems = useMemo(
    () => buildPendingApprovalItems(pendingApprovalsSummary),
    [pendingApprovalsSummary]
  );

  const riskAuditMap = useMemo(
    () =>
      auditPendingApprovalItems(pendingApprovalItems, {
        vouchers,
        invoices,
        parties,
        partyBalances,
        products,
      }),
    [pendingApprovalItems, vouchers, invoices, parties, partyBalances, products]
  );

  const smartRuleTriggers = useMemo(
    () =>
      evaluateSmartRules({
        rules: smartRules,
        companyName: profile.companyName,
        unit,
        pendingItems: pendingApprovalItems,
        riskAuditMap,
        trialBalance,
        cheques,
        products,
        parties,
        partyBalances,
      }),
    [
      smartRules,
      profile.companyName,
      unit,
      pendingApprovalItems,
      riskAuditMap,
      trialBalance,
      cheques,
      products,
      parties,
      partyBalances,
    ]
  );

  const debtorReminders = useMemo(
    () =>
      buildDebtorReminderMessages({
        parties,
        partyBalances,
        companyName: profile.companyName,
        unit,
        limit: 3,
      }),
    [parties, partyBalances, profile.companyName, unit]
  );

  const handleBatchApproveSafeDrafts = useCallback(
    async (voucherIds: string[]) => {
      if (!activeOperator.permissions.canFinalizeVoucher) {
        showToast('کاربر فعلی مجوز دائم‌سازی سند حسابداری ندارد.', 'warning');
        return 0;
      }
      let approved = 0;
      for (const vid of voucherIds) {
        await finalizeVoucher(vid);
        approved += 1;
      }
      if (approved > 0) {
        showToast(`${toPersianDigits(approved)} سند موقت بدون خطا با موفقیت دائم‌سازی شد.`, 'success');
      }
      return approved;
    },
    [activeOperator.permissions.canFinalizeVoucher, finalizeVoucher, showToast]
  );

  const updateSmartRules = useCallback((updater: (prev: SmartAutomationRule[]) => SmartAutomationRule[]) => {
    setSmartRules((prev) => {
      const next = updater(prev);
      saveSmartRules(next);
      return next;
    });
  }, []);

  const handleExecuteSmartTrigger = useCallback(
    async (trigger: SmartRuleTrigger) => {
      if (trigger.kind === 'safe_draft_batch_approve' && trigger.payload?.safeDraftVoucherIds) {
        await handleBatchApproveSafeDrafts(trigger.payload.safeDraftVoucherIds);
        return;
      }
      if (
        trigger.kind === 'cheque_bank_shortfall' &&
        trigger.payload?.amountIrr &&
        trigger.payload.fromAccountCode &&
        trigger.payload.toAccountCode
      ) {
        const today = new Date().toLocaleDateString('fa-IR-u-nu-latn', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        });
        const created = await createVoucher({
          date: today,
          description: `پیش‌نویس هوشمند انتقال وجه جهت پوشش چک‌های پرداختی (${trigger.payload.fromAccountTitle} به ${trigger.payload.toAccountTitle})`,
          voucherType: 'treasury',
          status: 'draft',
          lines: [
            {
              accountCode: trigger.payload.toAccountCode,
              accountTitle: trigger.payload.toAccountTitle || 'حساب بانکی مقصد',
              description: 'تأمین موجودی بانکی پوشش چک‌های پرداختی نزدیک',
              debit: Math.round(trigger.payload.amountIrr),
              credit: 0,
            },
            {
              accountCode: trigger.payload.fromAccountCode,
              accountTitle: trigger.payload.fromAccountTitle || 'حساب مبدأ دارای مازاد',
              description: 'انتقال وجه جهت پوشش سررسید چک',
              debit: 0,
              credit: Math.round(trigger.payload.amountIrr),
            },
          ],
        });
        showToast(
          `پیش‌نویس سند انتقال وجه #${toPersianDigits(created.voucherNumber)} در کارتابل تأیید ثبت شد.`,
          'success'
        );
        setActiveWorkspaceTab('executive');
        return;
      }
      if (trigger.kind === 'over_credit_reminder' && trigger.payload?.reminderText) {
        try {
          await navigator.clipboard.writeText(trigger.payload.reminderText);
          showToast(`پیام یادآوری پرداخت «${trigger.payload.partyName}» کپی شد.`, 'success');
        } catch {
          showToast('پیام یادآوری در بخش زیر آماده کپی است.');
        }
        return;
      }
      if (trigger.targetModule) {
        onNavigate(trigger.targetModule, trigger.targetIntent);
      }
    },
    [createVoucher, handleBatchApproveSafeDrafts, onNavigate, showToast]
  );

  const draftVoucherCount = pendingApprovalsSummary.draftVouchersCount;
  const reservedInvoiceCount = reservedInvoices.length;

  // Receivables + Pending Receivable Cheques (103xx + 104xx)
  const totalReceivables = useMemo(
    () =>
      trialBalance
        .filter((r) => r.accountCode.startsWith('103') || r.accountCode.startsWith('104'))
        .reduce((s, r) => s + r.balanceDebit - r.balanceCredit, 0),
    [trialBalance]
  );

  // Live Inventory Valuation
  const totalInventoryValue = useMemo(() => {
    const ledgerInventory = trialBalance
      .filter((r) => r.accountCode.startsWith('105'))
      .reduce((s, r) => s + r.balanceDebit - r.balanceCredit, 0);
    if (ledgerInventory > 0) return ledgerInventory;
    return products.reduce(
      (sum, p) => sum + (p.inventoryValueIrr ?? Math.round(p.stock * p.buyPrice)),
      0
    );
  }, [trialBalance, products]);

  const activeProductsCount = useMemo(
    () => products.filter((p) => p.stock > 0).length,
    [products]
  );

  const activeMonths = useMemo(() => {
    let maxMonth = 8;
    vouchers.forEach((v) => {
      const m = parseInt(v.date.split('/')[1] || '1', 10);
      if (!Number.isNaN(m) && m > maxMonth) maxMonth = Math.min(12, m);
    });
    return SHAMSI_MONTHS.slice(0, maxMonth);
  }, [vouchers]);

  const cashFlowChartData = useMemo(() => {
    let runningBalance = 0;
    return activeMonths.map((m) => {
      let inflow = 0;
      let outflow = 0;
      vouchers.forEach((v) => {
        const parts = v.date.split('/');
        if (parts[1] === m.key) {
          v.lines.forEach((l) => {
            if (l.accountCode.startsWith('101') || l.accountCode.startsWith('102')) {
              if (v.voucherType === 'opening') {
                runningBalance += (l.debit || 0) - (l.credit || 0);
              } else {
                inflow += l.debit || 0;
                outflow += l.credit || 0;
              }
            }
          });
        }
      });
      runningBalance += inflow - outflow;
      return {
        month: m.name,
        ورودی: Math.round(inflow / millionDivisor),
        خروجی: Math.round(outflow / millionDivisor),
        مانده: Math.round(runningBalance / millionDivisor),
      };
    });
  }, [activeMonths, vouchers, millionDivisor]);

  const liquidityMetricSummary = useMemo(() => {
    const totalInflow = cashFlowChartData.reduce((sum, item) => sum + item.ورودی, 0);
    const totalOutflow = cashFlowChartData.reduce((sum, item) => sum + item.خروجی, 0);
    const latestBalance =
      cashFlowChartData.length > 0 ? cashFlowChartData[cashFlowChartData.length - 1].مانده : 0;
    const activeDataKey =
      liquidityMetric === 'inflow' ? 'ورودی' : liquidityMetric === 'outflow' ? 'خروجی' : 'مانده';
    const headlineValue =
      liquidityMetric === 'inflow'
        ? totalInflow
        : liquidityMetric === 'outflow'
          ? totalOutflow
          : latestBalance;
    const strokeColor =
      liquidityMetric === 'inflow'
        ? '#34d399'
        : liquidityMetric === 'outflow'
          ? '#fb7185'
          : '#38bdf8';
    const caption =
      liquidityMetric === 'inflow'
        ? 'مجموع جریان ورودی دوره'
        : liquidityMetric === 'outflow'
          ? 'مجموع جریان خروجی دوره'
          : 'مانده تجمعی نقد و بانک';
    return {
      activeDataKey,
      headlineValue,
      strokeColor,
      caption,
      totalInflow,
      totalOutflow,
      latestBalance,
    };
  }, [cashFlowChartData, liquidityMetric]);

  const expensePieData = useMemo(() => {
    const items = trialBalance
      .filter((r) => r.category === 'cogs' || r.category === 'expense')
      .map((r) => ({
        code: r.accountCode,
        name: r.accountTitle,
        rawAmount: Math.max(0, r.balanceDebit - r.balanceCredit),
        value: Math.round(Math.max(0, r.balanceDebit - r.balanceCredit) / millionDivisor),
      }))
      .filter((x) => x.rawAmount > 0)
      .sort((a, b) => b.rawAmount - a.rawAmount);

    const total = items.reduce((s, i) => s + i.rawAmount, 0);
    return items.map((item, idx) => ({
      ...item,
      pct: total > 0 ? Math.round((item.rawAmount / total) * 1000) / 10 : 0,
      color: EXPENSE_COLORS[idx % EXPENSE_COLORS.length],
    }));
  }, [trialBalance, millionDivisor]);

  const pnlBarData = useMemo(() => {
    return activeMonths.map((m) => {
      let revenue = 0;
      let totalCost = 0;
      vouchers.forEach((v) => {
        const parts = v.date.split('/');
        if (parts[1] === m.key && v.voucherType !== 'closing') {
          v.lines.forEach((l) => {
            if (l.accountCode.startsWith('601')) revenue += l.credit || 0;
            if (l.accountCode.startsWith('602')) revenue -= l.debit || 0;
            if (l.accountCode.startsWith('7') || l.accountCode.startsWith('8')) {
              totalCost += l.debit || 0;
            }
          });
        }
      });
      const profit = revenue - totalCost;
      return {
        month: m.name,
        درآمد: Math.round(revenue / millionDivisor),
        هزینه: Math.round(totalCost / millionDivisor),
        سود: Math.round(profit / millionDivisor),
      };
    });
  }, [activeMonths, vouchers, millionDivisor]);

  const bankBalancesData = useMemo(() => {
    const balanceMap = new Map<string, number>();
    trialBalance.forEach((r) => {
      balanceMap.set(r.accountCode, r.balanceDebit - r.balanceCredit);
    });
    const cashBankAccounts = accounts
      .filter(
        (a) =>
          (a.level === 'moein' || a.level === 'tafsili') &&
          (a.code.startsWith('101') || a.code.startsWith('102'))
      )
      .sort((a, b) => a.code.localeCompare(b.code));

    return cashBankAccounts.map((acc, idx) => {
      const rawBalance = balanceMap.get(acc.code) ?? 0;
      const shortName = acc.title.split('—')[0].trim();
      return {
        code: acc.code,
        name: shortName,
        fullTitle: acc.title,
        rawBalance,
        مانده: Math.round(rawBalance / millionDivisor),
        isBank: acc.code.startsWith('102'),
        color: BANK_COLORS[idx % BANK_COLORS.length],
      };
    });
  }, [accounts, trialBalance, millionDivisor]);

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stock < p.reorderPoint),
    [products]
  );

  const chequeAlertSummary = useMemo(
    () =>
      computeChequeAlerts({
        cheques,
        accounts,
        trialBalance,
        parties,
        leadDays: chequeAlertPrefs.leadDays,
        snoozedMap: chequeAlertPrefs.snoozedMap,
      }),
    [cheques, accounts, trialBalance, parties, chequeAlertPrefs.leadDays, chequeAlertPrefs.snoozedMap]
  );

  const pendingCheques = chequeAlertSummary.allActiveAlerts;
  const upcomingReceivableChequesCount = useMemo(
    () => pendingCheques.filter((a) => a.cheque.direction === 'receivable').length,
    [pendingCheques]
  );

  const recentVouchers = useMemo(
    () => [...vouchers].sort((a, b) => b.voucherNumber - a.voucherNumber).slice(0, 6),
    [vouchers]
  );

  const filteredRecentInvoices = useMemo(() => {
    const sorted = [...invoices].sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return b.invoiceNumber.localeCompare(a.invoiceNumber);
    });
    if (!normalizeFuzzyText(debouncedQuickSearch)) return sorted.slice(0, 6);
    const ranked = fuzzyFilterAndRank(sorted, debouncedQuickSearch, (inv) => [
      { text: inv.invoiceNumber, weight: 1.45 },
      { text: inv.partyName, weight: 1.3 },
      { text: inv.date, weight: 1.05 },
      { text: inv.taxSerial, weight: 1.1 },
      { text: INVOICE_TYPE_SEARCH_LABELS[inv.invoiceType] || inv.invoiceType, weight: 1.0 },
      { text: String(inv.grandTotal), weight: 0.85 },
      {
        text: inv.items.map((it) => `${it.sku} ${it.productName} ${it.lotNumber || ''}`).join(' '),
        weight: 1.0,
      },
    ]);
    return ranked.slice(0, 8).map((r) => r.item);
  }, [invoices, debouncedQuickSearch]);

  const bentoSummaryCards = useMemo<BentoSummaryCardItem[]>(() => {
    const liquiditySeries = cashFlowChartData.map((d) => d.مانده);
    const revenueSeries = pnlBarData.map((d) => d.درآمد);
    const inventorySeries = products
      .slice(0, 8)
      .map((p) => Math.max(1, Math.round((p.inventoryValueIrr ?? p.stock * p.buyPrice) / millionDivisor)));

    const computeShiftComparison = (
      series: number[],
      fallbackPrev: number[]
    ): { prevSeries: number[]; deltaPct: number } => {
      if (series.length < 3) {
        const curLast = series[series.length - 1] || 1;
        const prevLast = fallbackPrev[fallbackPrev.length - 1] || 1;
        return {
          prevSeries: fallbackPrev,
          deltaPct: prevLast !== 0 ? ((curLast - prevLast) / Math.abs(prevLast)) * 100 : 0,
        };
      }
      const prevSeries = [series[0] * 0.92, ...series.slice(0, -1)];
      const curLast = series[series.length - 1];
      const prevLast = series[series.length - 2];
      const deltaPct =
        prevLast !== 0 ? ((curLast - prevLast) / Math.abs(prevLast)) * 100 : curLast > 0 ? 100 : 0;
      return { prevSeries, deltaPct };
    };

    const activeLiquiditySeries =
      liquiditySeries.length >= 2 ? liquiditySeries : [18, 22, 20, 29, 27, 35];
    const activeRevenueSeries =
      revenueSeries.length >= 2 ? revenueSeries : [14, 19, 17, 25, 28, 32];
    const activeInventorySeries =
      inventorySeries.length >= 2 ? inventorySeries : [24, 21, 26, 23, 29, 27];

    const liqCmp = computeShiftComparison(activeLiquiditySeries, [16, 19, 18, 24, 25, 30]);
    const revCmp = computeShiftComparison(activeRevenueSeries, [12, 16, 15, 21, 24, 27]);
    const invCmp = computeShiftComparison(activeInventorySeries, [22, 20, 24, 22, 26, 25]);

    const cardsById: Record<DashboardKpiCardId, BentoSummaryCardItem> = {
      balance: {
        id: 'balance',
        kicker: 'نقدینگی در دسترس',
        title: workspaceConfig.kpiCards.balance?.customTitle || KPI_CARD_DEFAULT_TITLES.balance,
        amount: formatMoney(liquidity, unit, false),
        unitText: currencyWord,
        badgeText: `${toPersianDigits(bankBalancesData.length)} حساب فعال`,
        tone:
          workspaceConfig.kpiCards.balance?.tone || (liquidity >= 0 ? 'indigo' : 'coral'),
        amountAccent:
          workspaceConfig.kpiCards.balance?.tone || (liquidity >= 0 ? 'indigo' : 'coral'),
        subtext: `فروش خالص دوره: ${formatCompactMoney(incomeStatement.netSales, unit)}`,
        sparkline: activeLiquiditySeries,
        previousSparkline: liqCmp.prevSeries,
        periodDeltaPct: liqCmp.deltaPct,
        previousPeriodText: 'مقایسه روند با ماه قبل (خط‌چین)',
        onClick: () => onNavigate('treasury'),
      },
      receivables: {
        id: 'receivables',
        kicker: 'اسناد و مطالبات مشتریان',
        title:
          workspaceConfig.kpiCards.receivables?.customTitle ||
          KPI_CARD_DEFAULT_TITLES.receivables,
        amount: formatMoney(totalReceivables, unit, false),
        unitText: currencyWord,
        badgeText:
          upcomingReceivableChequesCount > 0
            ? `${toPersianDigits(upcomingReceivableChequesCount)} چک سررسید نزدیک`
            : 'بدون چک معوق',
        tone: workspaceConfig.kpiCards.receivables?.tone || 'emerald',
        amountAccent: workspaceConfig.kpiCards.receivables?.tone || 'emerald',
        subtext: `سود خالص دوره: ${formatCompactMoney(incomeStatement.netProfit, unit)} (${toPersianDigits(incomeStatement.netMarginPct.toFixed(1))}٪)`,
        sparkline: activeRevenueSeries,
        previousSparkline: revCmp.prevSeries,
        periodDeltaPct: revCmp.deltaPct,
        previousPeriodText: 'مقایسه فروش با دوره قبل (خط‌چین)',
        onClick: () => onNavigate('treasury', 'cheques', 'tr-cheques'),
      },
      inventory: {
        id: 'inventory',
        kicker: 'موجودی انبارها',
        title:
          workspaceConfig.kpiCards.inventory?.customTitle ||
          KPI_CARD_DEFAULT_TITLES.inventory,
        amount: formatMoney(totalInventoryValue, unit, false),
        unitText: currencyWord,
        badgeText:
          lowStockProducts.length > 0
            ? `${toPersianDigits(lowStockProducts.length)} کالا زیر حد نصاب`
            : 'موجودی نرمال',
        tone:
          workspaceConfig.kpiCards.inventory?.tone ||
          (lowStockProducts.length > 0 ? 'coral' : 'emerald'),
        amountAccent:
          workspaceConfig.kpiCards.inventory?.tone ||
          (lowStockProducts.length > 0 ? 'coral' : 'default'),
        subtext: `${toPersianDigits(activeProductsCount)} ردیف کالای فعال از ${toPersianDigits(products.length)} کالا`,
        sparkline: activeInventorySeries,
        previousSparkline: invCmp.prevSeries,
        periodDeltaPct: invCmp.deltaPct,
        previousPeriodText: 'مقایسه گردش انبار با دوره قبل',
        onClick: () => onNavigate('inventory'),
      },
    };

    return dashboardLayout.kpiOrder
      .filter((id) => !workspaceConfig.kpiCards[id]?.hidden)
      .map((id) => cardsById[id]);
  }, [
    cashFlowChartData,
    pnlBarData,
    products,
    millionDivisor,
    liquidity,
    unit,
    currencyWord,
    bankBalancesData.length,
    incomeStatement.netSales,
    incomeStatement.netProfit,
    incomeStatement.netMarginPct,
    totalReceivables,
    upcomingReceivableChequesCount,
    totalInventoryValue,
    lowStockProducts.length,
    activeProductsCount,
    dashboardLayout.kpiOrder,
    workspaceConfig.kpiCards,
    onNavigate,
  ]);

  const quickOperations = useMemo<QuickOperationTile[]>(
    () => [
      {
        key: 'inv-sale',
        title: 'فاکتور فروش',
        hint: 'صدور رسمی · F2',
        icon: FileText,
        iconBg: 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300',
        borderHover: 'hover:border-teal-300 dark:hover:border-teal-700',
        action: () => onNavigate('invoices', 'new-sale', 'inv-sale'),
      },
      {
        key: 'inv-purchase',
        title: 'فاکتور خرید',
        hint: 'خرید داخلی · F4',
        icon: ShoppingCart,
        iconBg: 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300',
        borderHover: 'hover:border-sky-300 dark:hover:border-sky-700',
        action: () => onNavigate('invoices', 'new-purchase', 'inv-purchase'),
      },
      {
        key: 'voucher-new',
        title: 'ثبت سند جدید',
        hint: 'میز کار سریع + AI · F3',
        icon: BookOpen,
        iconBg: 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300',
        borderHover: 'hover:border-indigo-300 dark:hover:border-indigo-700',
        action: () => onNavigate('vouchers', 'new-voucher', 'voucher-new'),
      },
      {
        key: 'voucher-cartable',
        title: 'کارتابل اسناد',
        hint:
          draftVoucherCount > 0
            ? `${toPersianDigits(draftVoucherCount)} سند در انتظار`
            : 'اسناد و حواله‌ها',
        icon: Inbox,
        iconBg: 'bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300',
        borderHover: 'hover:border-violet-300 dark:hover:border-violet-700',
        action: () => onNavigate('vouchers', 'cartable', 'voucher-cartable'),
      },
      {
        key: 'inv-reserved',
        title: 'رزرو موقت فاکتور',
        hint:
          reservedInvoiceCount > 0
            ? `${toPersianDigits(reservedInvoiceCount)} فاکتور در صف`
            : 'صف رزرو موقت',
        icon: Clock,
        iconBg: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300',
        borderHover: 'hover:border-amber-300 dark:hover:border-amber-700',
        action: () => onNavigate('invoices', 'reserved', 'inv-reserved'),
      },
      {
        key: 'tr-quick',
        title: 'دریافت و پرداخت',
        hint: 'سریع صندوق/بانک',
        icon: ArrowLeftRight,
        iconBg: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300',
        borderHover: 'hover:border-emerald-300 dark:hover:border-emerald-700',
        action: () => onNavigate('treasury', 'quick', 'tr-quick'),
      },
      {
        key: 'tr-cheques',
        title: 'چک صیادی',
        hint: 'وصول و سررسید · F7',
        icon: Landmark,
        iconBg: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300',
        borderHover: 'hover:border-amber-300 dark:hover:border-amber-700',
        action: () => onNavigate('treasury', 'cheques', 'tr-cheques'),
      },
      {
        key: 'comm-imports',
        title: 'واردات و سرشکن',
        hint: 'بهای تمام‌شده نخ',
        icon: Ship,
        iconBg: 'bg-cyan-50 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300',
        borderHover: 'hover:border-cyan-300 dark:hover:border-cyan-700',
        action: () => onNavigate('commercial', 'imports', 'comm-imports'),
      },
      {
        key: 'comm-orders',
        title: 'حواله باسکول',
        hint: 'سفارش و بارکد لات',
        icon: Scale,
        iconBg: 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300',
        borderHover: 'hover:border-purple-300 dark:hover:border-purple-700',
        action: () => onNavigate('commercial', 'orders', 'comm-orders'),
      },
      {
        key: 'inv-kardex',
        title: 'انبار و کاردکس',
        hint: 'موجودی وزنی · F6',
        icon: Package,
        iconBg: 'bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300',
        borderHover: 'hover:border-orange-300 dark:hover:border-orange-700',
        action: () => onNavigate('inventory', 'kardex', 'inv-kardex'),
      },
      {
        key: 'inv-bulk-import',
        title: 'ورود اکسل کالا',
        hint: 'ثبت گروهی CSV',
        icon: FileSpreadsheet,
        iconBg: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300',
        borderHover: 'hover:border-emerald-300 dark:hover:border-emerald-700',
        action: () => onNavigate('inventory', 'bulk-import', 'inv-bulk-import'),
      },
      {
        key: 'inv-barcode-print',
        title: 'چاپ لیبل بارکد',
        hint: 'کارتن و بوبین',
        icon: Barcode,
        iconBg: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200',
        borderHover: 'hover:border-slate-400 dark:hover:border-slate-600',
        action: () => onNavigate('inventory', 'barcode-print', 'inv-barcode-print'),
      },
      {
        key: 'parties',
        title: 'طرف‌حساب‌ها',
        hint: 'مشتری و تأمین‌کننده · F5',
        icon: Users,
        iconBg: 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300',
        borderHover: 'hover:border-blue-300 dark:hover:border-blue-700',
        action: () => onNavigate('parties', undefined, 'parties'),
      },
      {
        key: 'rep-moroor',
        title: 'مرور و تراز مالی',
        hint: 'گزارش‌های F9',
        icon: BarChart3,
        iconBg: 'bg-fuchsia-50 dark:bg-fuchsia-950/60 text-fuchsia-700 dark:text-fuchsia-300',
        borderHover: 'hover:border-fuchsia-300 dark:hover:border-fuchsia-700',
        action: () => onNavigate('reports', 'moroor', 'rep-moroor'),
      },
      {
        key: 'tr-fx-reval',
        title: 'نرخ و تسعیر ارز',
        hint: 'دلار، یوان و درهم',
        icon: Coins,
        iconBg: 'bg-lime-50 dark:bg-lime-950/60 text-lime-700 dark:text-lime-300',
        borderHover: 'hover:border-lime-300 dark:hover:border-lime-700',
        action: () => onNavigate('currencies', 'revaluation', 'tr-fx-reval'),
      },
      {
        key: 'local-backup-now',
        title: 'پشتیبان فوری',
        hint: 'ذخیره روی حافظه دستگاه',
        icon: HardDrive,
        iconBg: 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300',
        borderHover: 'hover:border-rose-300 dark:hover:border-rose-700',
        action: () => {
          void triggerLocalBackupNow(false);
        },
      },
    ],
    [draftVoucherCount, reservedInvoiceCount, onNavigate, triggerLocalBackupNow]
  );

  const visibleQuickOperations = useMemo(() => {
    if (viewMode === 'favorites') {
      const pinned = quickOperations.filter((op) => favoriteKeys.includes(op.key));
      return pinned.length > 0 ? pinned : quickOperations.slice(0, 6);
    }
    return quickOperations;
  }, [quickOperations, viewMode, favoriteKeys]);

  const classicCategories = useMemo<ClassicCategoryBlock[]>(
    () => [
      {
        title: 'خرید، فروش و سامانه مودیان',
        icon: FileText,
        accent: 'text-teal-700 dark:text-teal-400',
        links: [
          { label: 'فاکتور فروش رسمی و مودیان (F2)', action: () => onNavigate('invoices', 'new-sale', 'inv-sale') },
          { label: 'فاکتور خرید کالا (F4)', action: () => onNavigate('invoices', 'new-purchase', 'inv-purchase') },
          { label: 'صف فاکتورهای رزرو موقت', action: () => onNavigate('invoices', 'reserved', 'inv-reserved') },
          { label: 'فروش اقساطی (دفترچه قسط) و تخفیف پلکانی', action: () => onNavigate('warehouse-crm', 'installments', 'crm-installments') },
          { label: 'صدور و تبدیل پیش‌فاکتور', action: () => onNavigate('invoices', 'new-proforma', 'inv-proforma') },
        ],
      },
      {
        title: 'حسابداری، اسناد و کارتابل',
        icon: BookOpen,
        accent: 'text-indigo-700 dark:text-indigo-400',
        links: [
          { label: 'ورود اطلاعات سند جدید + AI صوتی (F3)', action: () => onNavigate('vouchers', 'new-voucher', 'voucher-new') },
          { label: 'کارتابل اسناد و حواله‌ها', action: () => onNavigate('vouchers', 'cartable', 'voucher-cartable') },
          { label: 'اسناد تکرارشونده دوره‌ای ماهانه', action: () => onNavigate('finance-ops', 'recurring', 'fin-recurring') },
          { label: 'مرکز حسابرسی و کنترل خطا', action: () => onNavigate('audit', undefined, 'audit-center') },
          { label: 'انتقال دوره و افتتاح سال مالی جدید', action: () => onNavigate('finance-ops', 'fiscal-rollover', 'fin-rollover') },
        ],
      },
      {
        title: 'انبارداری، لات رنگرزی، امانی و BOM',
        icon: Package,
        accent: 'text-orange-700 dark:text-orange-400',
        links: [
          { label: 'معرفی کالا و قیمت‌گذاری ۴ سطحی (F6)', action: () => onNavigate('inventory', undefined, 'inv-products') },
          { label: 'ردیابی شماره لات و شید رنگرزی نخ', action: () => onNavigate('warehouse-crm', 'dye-lots', 'wh-dyelots') },
          { label: 'رسید/حواله مستقل و کالای امانی', action: () => onNavigate('warehouse-crm', 'slips', 'wh-slips') },
          { label: 'فرمول تولید (BOM) و بهای تمام‌شده', action: () => onNavigate('warehouse-crm', 'bom', 'wh-bom') },
          { label: 'کاردکس ریالی و انبارگردانی گروهی', action: () => onNavigate('inventory', 'kardex', 'inv-kardex') },
        ],
      },
      {
        title: 'خزانه‌داری، تنخواه، وام و چک صیادی',
        icon: Landmark,
        accent: 'text-amber-700 dark:text-amber-400',
        links: [
          { label: 'مدیریت چک صیادی + اسکن هوشمند AI (F7)', action: () => onNavigate('treasury', 'cheques', 'tr-cheques') },
          { label: 'مدیریت تنخواه‌گردان و اسکن قبض', action: () => onNavigate('finance-ops', 'petty-cash', 'fin-petty') },
          { label: 'تسهیلات و وام‌های بانکی (جدول اقساط)', action: () => onNavigate('finance-ops', 'loans', 'fin-loans') },
          { label: 'مغایرت‌گیری خودکار بانکی (CSV)', action: () => onNavigate('treasury', 'reconciliation', 'tr-reconciliation') },
          { label: 'تابلوی ارز و تسعیر پایان دوره', action: () => onNavigate('currencies', 'revaluation', 'tr-fx-reval') },
        ],
      },
      {
        title: 'بازرگانی واردات، باسکول و رنگرزی',
        icon: Ship,
        accent: 'text-cyan-700 dark:text-cyan-400',
        links: [
          { label: 'پرونده واردات نخ و قیمت تمام‌شده', action: () => onNavigate('commercial', 'imports', 'comm-imports') },
          { label: 'سفارش فروش، باسکول و بارکد لات', action: () => onNavigate('commercial', 'orders', 'comm-orders') },
          { label: 'پیمانکاری رنگرزی و بافندگی', action: () => onNavigate('commercial', 'subcontract', 'comm-subcontract') },
          { label: 'طرف‌حساب‌ها و سقف اعتبار (F5)', action: () => onNavigate('parties', undefined, 'parties') },
          { label: 'کدینگ حساب‌ها (کل و معین)', action: () => onNavigate('accounts', undefined, 'accounts-all') },
        ],
      },
      {
        title: 'گزارش‌های هوشمند، امور شرکتی و تنظیمات',
        icon: Briefcase,
        accent: 'text-fuchsia-700 dark:text-fuchsia-400',
        links: [
          { label: 'تراز آزمایشی و مرور حساب‌ها (F9)', action: () => onNavigate('reports', 'trial', 'rep-trial') },
          { label: 'تحلیل هوشمند ABC کالا و مشتری', action: () => onNavigate('reports', 'abc', 'rep-abc') },
          { label: 'صورت سود و زیان و ترازنامه', action: () => onNavigate('reports', 'pnl', 'rep-pnl') },
          { label: 'حقوق و دستمزد، اموال و مراکز هزینه (F8)', action: () => onNavigate('corporate', 'payroll', 'corp-payroll') },
          { label: 'تنظیمات شرکتی، RBAC و بازنشانی', action: () => onNavigate('settings', undefined, 'tool-settings') },
        ],
      },
    ],
    [onNavigate]
  );

  const isDashboardLoading = isWorkspaceLoading;
  const showOfflineIndicator = !isBrowserOnline;
  const hasSyncAttentionNeeded = Boolean(
    localMesh && (localMesh.pendingOutboxCount > 0 || localMesh.pendingMeshConflict)
  );

  const overdueChequesCount = useMemo(
    () =>
      pendingCheques.filter(
        (a) => a.severity === 'overdue' || a.severity === 'bounced' || a.severity === 'today'
      ).length,
    [pendingCheques]
  );

  // Balance-Aware Smart Glow Level driving all Glassmorphic Bento cards
  const balanceGlowLevel: BalanceGlowLevel = useMemo(() => {
    if (!balanceSheet.isBalanced || unbalancedVouchersCount > 0) return 'danger';
    if (
      overdueChequesCount > 0 ||
      lowStockProducts.length > 0 ||
      liquidityRadar.riskLevel === 'critical'
    ) {
      return 'warning';
    }
    return 'neutral';
  }, [
    balanceSheet.isBalanced,
    unbalancedVouchersCount,
    overdueChequesCount,
    lowStockProducts.length,
    liquidityRadar.riskLevel,
  ]);
  const balanceGlowClass = getBalanceGlowClass(balanceGlowLevel);

  return (
    <div className="space-y-4">
      {/* Clean Executive Header Row */}
      <header className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-lg sm:text-2xl font-bold text-[#141C27] dark:text-[#F8FAFC] tracking-tight">
              <span className="sm:hidden">داشبورد مالی</span>
              <span className="hidden sm:inline">داشبورد مدیریت مالی Billion</span>
            </h1>
            {showOfflineIndicator && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 glass-pill border-amber-400/40 px-2.5 py-1 rounded-xl">
                <WifiOff className="w-3.5 h-3.5 shrink-0" />
                <span>آفلاین (ذخیره محلی PWA)</span>
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-600 dark:text-[#94A3B8] mt-1">
            <span className="hidden sm:inline">{profile.companyName}</span>
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span className="tabular-nums">سال مالی {toPersianDigits(profile.fiscalYear)}</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onNavigate('reports', 'balance', 'rep-balance')}
              className={`inline-flex items-center gap-1.5 rounded-xl glass-pill px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                balanceSheet.isBalanced
                  ? 'border-emerald-400/45 text-emerald-700 dark:text-[#34D399] hover:border-emerald-400/70'
                  : 'border-rose-400/45 text-rose-700 dark:text-[#FB7185] hover:border-rose-400/70'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  balanceSheet.isBalanced
                    ? 'bg-emerald-500 dark:bg-[#34D399] shadow-[0_0_8px_rgba(52,211,153,0.75)]'
                    : 'bg-rose-500 dark:bg-[#FB7185] shadow-[0_0_8px_rgba(251,113,133,0.75)]'
                }`}
              />
              <span>ترازنامه: {balanceSheet.isBalanced ? 'متوازن' : 'نیاز به بررسی'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-2.5 min-w-0 w-full xl:max-w-[760px]">
          <div className="col-span-2 sm:col-span-1 min-w-0">
          <SmartDashboardSearchBox
            value={quickSearch}
            onChange={(next) => {
              setQuickSearch(next);
              if (activeWorkspaceTab !== 'executive') setActiveWorkspaceTab('executive');
            }}
            onNavigate={onNavigate}
          />
          </div>

          <GlisseButton
            size="md"
            variant="filled"
            onClick={() => setQuickEntrySheetOpen(true)}
            icon={<Zap />}
          >
            ثبت سریع ۱۵ ثانیه‌ای
          </GlisseButton>

          <GlisseButton
            size="md"
            variant="glass"
            onClick={() => onNavigate('invoices', 'new-sale', 'inv-sale')}
            icon={<Plus />}
          >
            فاکتور جدید
          </GlisseButton>

          <div className="hidden sm:inline-flex shrink-0">
            <GlisseButton
              size="md"
              variant="glass"
              onClick={() => onNavigate('vouchers', 'new-voucher', 'voucher-new')}
              icon={<BookOpen />}
            >
              ثبت سند
            </GlisseButton>
          </div>

          {onOpenCopilot && (
            <div className="hidden sm:inline-flex shrink-0">
              <GlisseButton
                size="md"
                variant="glass"
                tint="var(--lg-fill)"
                onClick={onOpenCopilot}
                icon={<Sparkles />}
              >
                دستیار هوشمند
              </GlisseButton>
            </div>
          )}
        </div>
      </header>

      {/* Priority Workspace Tab Switcher (Unified Rounded Strip + Minimalist Toggle Chips) */}
      <nav
        aria-label="بخش‌های اولویت‌بندی‌شده داشبورد"
        className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 min-w-0 max-w-full"
      >
        <ScrollableSegmentedStrip
          size="md"
          centerWhenFits={false}
          className="flex-1 min-w-0"
          aria-label="تب‌های داشبورد"
          value={activeWorkspaceTab}
          onValueChange={(v) => setActiveWorkspaceTab(v as DashboardWorkspaceTab)}
          items={[...WORKSPACE_TABS].reverse().map((tab) => {
            const Icon = tab.icon;
            const showDot = tab.id === 'sync_health' && hasSyncAttentionNeeded;
            return {
              value: tab.id,
              label: (
                <span dir="rtl" className="inline-flex items-center gap-1.5 text-xs">
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="leading-snug">{tab.label}</span>
                  {showDot && (
                    <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                  )}
                </span>
              ),
            };
          })}
        />

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 shrink-0">
          {/* Compact Status Jump Indicator */}
          {hasSyncAttentionNeeded && activeWorkspaceTab !== 'sync_health' && (
            <button
              type="button"
              onClick={() => setActiveWorkspaceTab('sync_health')}
              className="h-9 px-3 rounded-xl border border-rose-200/85 dark:border-rose-800/70 bg-rose-50/90 dark:bg-rose-950/45 text-rose-700 dark:text-rose-300 hover:bg-rose-100/90 dark:hover:bg-rose-950/70 inline-flex items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>بررسی صف و همگام‌سازی</span>
            </button>
          )}

          {/* Period-over-Period Comparison Overlay Toggle + Drag-and-Drop Personalization Toggle (Executive Tab) */}
          {activeWorkspaceTab === 'executive' && (
            <>
              <button
                type="button"
                onClick={() => setShowMobileDisplayTools((prev) => !prev)}
                aria-expanded={showMobileDisplayTools}
                className={`sm:hidden h-9 px-3 rounded-xl border inline-flex items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  showMobileDisplayTools || showPeriodComparison || isCustomizingLayout
                    ? 'bg-sky-100/85 dark:bg-sky-400/20 border-[#00668A]/35 dark:border-cyan-300/50 text-[#00668A] dark:text-[#67E8F9]'
                    : 'glass-pill text-slate-700 dark:text-slate-200'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>نما</span>
                {(showPeriodComparison || isCustomizingLayout) && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#00668A] dark:bg-[#67E8F9] shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !showPeriodComparison;
                  setShowPeriodComparison(next);
                  try {
                    window.localStorage.setItem('apex_dash_period_cmp_v1', next ? '1' : '0');
                  } catch {
                    // ignore
                  }
                }}
                aria-pressed={showPeriodComparison}
                title="نمایش درصد رشد و نمودار خط‌چین دوره قبل روی کارت‌های داشبورد"
                className={`${
                  showMobileDisplayTools ? 'inline-flex' : 'hidden sm:inline-flex'
                } h-9 px-3 rounded-xl border items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  showPeriodComparison
                    ? 'bg-emerald-600 dark:bg-emerald-400/20 border-emerald-500/70 dark:border-emerald-300/50 text-white dark:text-[#34D399] shadow-xs'
                    : 'glass-pill text-slate-700 dark:text-slate-200 hover:border-[#00668A]/45 dark:hover:border-cyan-300/45'
                }`}
              >
                <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                <span>مقایسه دوره قبل</span>
              </button>

              <button
                type="button"
                onClick={openSuggestedGallery}
                className={`${
                  showMobileDisplayTools ? 'inline-flex' : 'hidden sm:inline-flex'
                } h-9 px-3 rounded-xl glass-pill text-slate-700 dark:text-slate-200 hover:border-[#00668A]/45 dark:hover:border-cyan-300/45 items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer`}
              >
                <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                <span>کارت‌های پیشنهادی و مخفی</span>
              </button>

              <button
                type="button"
                onClick={() => setShowDesignLawsHub((prev) => !prev)}
                aria-pressed={showDesignLawsHub}
                title="نمایش یا جمع کردن نمای استاندارد ۲۰ قانون طراحی"
                className={`${
                  showMobileDisplayTools ? 'inline-flex' : 'hidden sm:inline-flex'
                } h-9 px-3 rounded-xl border items-center gap-1.5 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  showDesignLawsHub
                    ? 'bg-sky-100/85 dark:bg-sky-400/20 border-[#00668A]/40 dark:border-cyan-300/50 text-[#00668A] dark:text-[#67E8F9] shadow-xs'
                    : 'glass-pill text-slate-700 dark:text-slate-200 hover:border-[#00668A]/45 dark:hover:border-cyan-300/45'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>نمای استاندارد طراحی</span>
              </button>

              <button
                type="button"
                onClick={() => setIsCustomizingLayout((prev) => !prev)}
                aria-pressed={isCustomizingLayout}
                className={`${
                  showMobileDisplayTools ? 'inline-flex' : 'hidden sm:inline-flex'
                } h-9 px-3 rounded-xl border items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  isCustomizingLayout
                    ? 'bg-[#00668A] dark:bg-sky-400 border-cyan-300/70 text-white dark:text-[#00354A] cyan-glow'
                    : 'glass-pill text-slate-700 dark:text-slate-200 hover:border-[#00668A]/45 dark:hover:border-cyan-300/45'
                }`}
              >
                {isCustomizingLayout ? (
                  <Check className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{isCustomizingLayout ? 'ذخیره و پایان چیدمان' : 'شخصی‌سازی چیدمان'}</span>
              </button>
            </>
          )}
        </div>
      </nav>

      {/* 20 Design Laws Executive Hub (Pareto 80/20, Von Restorff, Zeigarnik, Goal-Gradient, Prägnanz & Direct-Labeled Charts) */}
      {activeWorkspaceTab === 'executive' && showDesignLawsHub && (() => {
        const dailyChecklist = [
          {
            id: 'daily-invoices',
            label: 'ثبت فاکتورهای فروش و خرید روزانه',
            completed: invoices.length > 0,
            targetModule: 'invoices' as ActiveModule,
            intent: 'new-sale',
          },
          {
            id: 'daily-vouchers',
            label: 'کنترل تراز و ثبت اسناد حسابداری',
            completed: vouchers.length > 0,
            targetModule: 'vouchers' as ActiveModule,
          },
          {
            id: 'daily-cheques',
            label:
              pendingCheques.length > 0
                ? `پیگیری و وصول ${toPersianDigits(pendingCheques.length)} فقره چک صیادی در جریان`
                : 'تمام چک‌های صیادی سررسیدشده تسویه شدند',
            completed: pendingCheques.length === 0,
            targetModule: 'treasury' as ActiveModule,
            intent: 'cheques',
          },
          {
            id: 'daily-approvals',
            label:
              pendingApprovalsSummary.totalPendingCount > 0
                ? `بررسی ${toPersianDigits(pendingApprovalsSummary.totalPendingCount)} مورد در انتظار تأیید کارتابل`
                : 'کارتابل تأییدیه‌های مالی پاک‌سازی شد',
            completed: pendingApprovalsSummary.totalPendingCount === 0,
            targetModule: 'vouchers' as ActiveModule,
          },
          {
            id: 'daily-backup',
            label: lastLocalBackupAt
              ? `بکاپ امن محلی انجام شد (${toPersianDigits(lastLocalBackupAt)})`
              : 'تهیه نسخه پشتیبان امن از پایگاه داده',
            completed: Boolean(lastLocalBackupAt),
            targetModule: 'settings' as ActiveModule,
          },
        ];

        const doneSteps = dailyChecklist.filter((i) => i.completed).length;
        const connectedPeerBonus =
          (localMesh?.peerStates.filter((p) => p.status === 'connected').length ?? 0) > 0 ? 1 : 0;
        const goalDoneCount = Math.min(10, doneSteps * 2 + (doneSteps < 5 ? connectedPeerBonus : 0));

        const pragnanzPalette = ['#38BDF8', '#67E8F9', '#34D399', '#94A3B8'];
        const donutSegments =
          expensePieData.length > 0
            ? expensePieData.slice(0, 4).map((item, idx) => ({
                label: item.name,
                value: item.rawAmount,
                color: pragnanzPalette[idx % pragnanzPalette.length],
              }))
            : [
                { label: 'فروش خالص', value: Math.max(1, incomeStatement.netSales), color: '#38BDF8' },
                { label: 'نقدینگی در دسترس', value: Math.max(1, liquidity), color: '#67E8F9' },
                { label: 'دارایی‌های کل', value: Math.max(1, balanceSheet.totalAssets), color: '#34D399' },
              ];

        const directTrendSeries = cashFlowChartData.map((d) => ({
          month: d.month,
          inflow: d.ورودی * millionDivisor,
          outflow: d.خروجی * millionDivisor,
          balance: d.مانده * millionDivisor,
        }));

        return (
          <div className="space-y-4">
            <ParetoQuickLaunchStrip
              onNewInvoice={() => onNavigate('invoices', 'new-sale')}
              onQuickEntry={() => setQuickEntrySheetOpen(true)}
              onOpenTreasury={() => onNavigate('treasury', 'cheques')}
              onOpenInventory={() => onNavigate('inventory')}
              pendingChequesCount={pendingCheques.length}
              invoicesCount={invoices.length}
            />
            <DailyAccountingProgressCard
              items={dailyChecklist}
              goalDoneCount={goalDoneCount}
              goalTotalCount={10}
              onNavigate={onNavigate}
            />
            <CleanPragnanzAndDirectCharts
              donutSegments={donutSegments}
              trendSeries={directTrendSeries}
              unit={unit}
            />
          </div>
        );
      })()}

      {/* Unified Compact Backup & 3-Device Sync Health Status Bar */}
      {!workspaceConfig.coreCards.sync_health_bar.hidden && (
        <section
          aria-label="کارت واحد سلامت بکاپ و همگام‌سازی سه‌دستگاهه"
          className={`glass-panel glisse-card-elevate rounded-[20px] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${getCardToneSurfaceClass(
            workspaceConfig.coreCards.sync_health_bar.tone
          )}`}
        >
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0">
            {workspaceConfig.coreCards.sync_health_bar.customTitle && (
              <>
                <span className="font-bold text-[#141C27] dark:text-[#F8FAFC]">
                  {workspaceConfig.coreCards.sync_health_bar.customTitle}
                </span>
                <span className="text-slate-300 dark:text-white/20" aria-hidden="true">
                  |
                </span>
              </>
            )}
            <span
              className={`inline-flex items-center gap-1.5 font-semibold whitespace-nowrap ${
                isBrowserOnline
                  ? 'text-emerald-700 dark:text-[#34D399]'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isBrowserOnline
                    ? 'bg-emerald-500 dark:bg-[#34D399] shadow-[0_0_8px_rgba(52,211,153,0.7)]'
                    : 'bg-amber-500'
                }`}
              />
              <span>{isBrowserOnline ? 'آنلاین (ذخیره محلی فعال)' : 'آفلاین (ذخیره امن محلی)'}</span>
            </span>

            <span className="text-slate-300 dark:text-white/20" aria-hidden="true">
              |
            </span>

            <button
              type="button"
              onClick={() => {
                if (onOpenQueueMonitor) {
                  onOpenQueueMonitor();
                } else {
                  setActiveWorkspaceTab('sync_health');
                }
              }}
              className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 hover:text-[#00668A] dark:hover:text-[#67E8F9] font-medium whitespace-nowrap cursor-pointer transition-colors"
            >
              <span>
                همگام‌سازی سه‌دستگاهه:{' '}
                <strong className="font-code text-[#00668A] dark:text-[#67E8F9]">
                  {toPersianDigits(localMesh?.peerStates.filter((p) => p.status === 'connected').length ?? 0)}
                </strong>{' '}
                دستگاه متصل
              </span>
              {(localMesh?.pendingOutboxCount ?? 0) > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-400/20 text-amber-800 dark:text-amber-300 text-[10.5px] font-bold">
                  {toPersianDigits(localMesh?.pendingOutboxCount ?? 0)} در صف
                </span>
              )}
            </button>

            <span className="hidden md:inline text-slate-300 dark:text-white/20" aria-hidden="true">
              |
            </span>

            <span className="text-[11px] text-slate-600 dark:text-[#94A3B8] truncate">
              آخرین بکاپ:{' '}
              <strong className="font-code text-slate-800 dark:text-slate-200">
                {lastLocalBackupAt ? toPersianDigits(lastLocalBackupAt) : 'ثبت‌نشده'}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => openInspectCoreSection('sync_health_bar')}
              title={`تنظیمات کارت ${CORE_SECTION_DEFAULT_TITLES.sync_health_bar}`}
              aria-label={`تنظیمات کارت ${CORE_SECTION_DEFAULT_TITLES.sync_health_bar}`}
              className="h-7 w-7 rounded-lg glass-pill text-slate-600 dark:text-slate-300 hover:text-[#00668A] dark:hover:text-[#67E8F9] inline-flex items-center justify-center cursor-pointer transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
            {isCustomizingLayout && (
              <button
                type="button"
                onClick={() => handleUpdateCoreSection('sync_health_bar', { hidden: true })}
                title="مخفی کردن نوار وضعیت همگام‌سازی"
                aria-label="مخفی کردن نوار وضعیت همگام‌سازی"
                className="h-7 w-7 rounded-lg glass-pill text-slate-500 hover:text-rose-600 dark:hover:text-[#FB7185] inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                void triggerLocalBackupNow(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] text-[11px] font-bold cyan-glow transition-colors whitespace-nowrap cursor-pointer"
            >
              <HardDrive className="w-3.5 h-3.5 shrink-0" />
              <span>بکاپ فوری</span>
            </button>
          </div>
        </section>
      )}

      <AnimatedTabPanel
        tabKey={activeWorkspaceTab}
        tabOrder={['executive', 'intelligence', 'analytics', 'operations', 'sync_health']}
        className="space-y-4"
      >
      {/* TAB 1: EXECUTIVE FOCUS VIEW (Glassmorphic Bento Grid with Smart 120fps Staggered Entrance & Balance Glow) */}
      {activeWorkspaceTab === 'executive' && (
        <motion.div
          key="dashboard-executive-bento-root"
          variants={bentoMotionVariants.container}
          initial="hidden"
          animate="visible"
          onPointerMove={(e) => {
            if (adaptivePerf.effectiveTier === 'eco' || adaptivePerf.hardwareHint.coarsePointer) return;
            const card = (e.target as HTMLElement | null)?.closest<HTMLElement>('.apex-bento-glass, .lg-glass');
            if (!card) return;
            const clientX = e.clientX;
            const clientY = e.clientY;
            if (pointerRafRef.current !== null) return;
            pointerRafRef.current = window.requestAnimationFrame(() => {
              pointerRafRef.current = null;
              const rect = card.getBoundingClientRect();
              card.style.setProperty('--apex-mx', `${Math.round(clientX - rect.left)}px`);
              card.style.setProperty('--apex-my', `${Math.round(clientY - rect.top)}px`);
            });
          }}
          className="space-y-4"
        >
          {/* Calm Personalization Toolbar when Customizing Mode is Active */}
          <AnimatePresence initial={false}>
            {isCustomizingLayout && (
              <motion.div
                key="dashboard-customize-toolbar"
                initial={{ opacity: 0, y: -8, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.99 }}
                transition={snappySpring}
                className="rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/35 border border-indigo-200/80 dark:border-indigo-800/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 text-xs text-indigo-950 dark:text-indigo-100 min-w-0">
                  <GripVertical className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span className="font-medium leading-relaxed">
                    همه کارت‌ها و بخش‌های داشبورد را می‌توانید با کشیدن یا دکمه‌های ↑↓ جابه‌جا، تغییر رنگ، تغییر نام، مخفی یا بازیابی کنید.
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={openSuggestedGallery}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                    <span>مدیریت و کارت‌های پیشنهادی</span>
                  </button>

                  {(
                    Object.keys(workspaceConfig.coreCards) as DashboardCoreSectionId[]
                  )
                    .filter((cid) => workspaceConfig.coreCards[cid].hidden)
                    .map((hiddenCoreId) => (
                      <button
                        key={hiddenCoreId}
                        type="button"
                        onClick={() => handleUpdateCoreSection(hiddenCoreId, { hidden: false })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 shrink-0" />
                        <span>نمایش {CORE_SECTION_DEFAULT_TITLES[hiddenCoreId]}</span>
                      </button>
                    ))}

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    transition={snappySpring}
                    disabled={layoutIsDefault}
                    onClick={handleResetDashboardLayout}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-300 dark:hover:border-indigo-600 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    <span>بازنشانی پیش‌فرض</span>
                  </motion.button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Ordered Executive Dashboard Sections (All Cards & Sections Universally Customizable) */}
          {(() => {
            const metricOptions: Array<{
              id: 'balance' | 'inflow' | 'outflow';
              label: string;
            }> = [
              { id: 'balance', label: 'مانده نقد' },
              { id: 'inflow', label: 'ورودی' },
              { id: 'outflow', label: 'خروجی' },
            ];
            const chartAnimEnabled =
              adaptivePerf.effectiveTier !== 'eco' &&
              !adaptivePerf.hardwareHint.prefersReducedMotion;

            const heroIdx = workspaceConfig.sectionOrder.indexOf('hero_grid');
            const morningIdx = workspaceConfig.sectionOrder.indexOf('morning_briefing');
            const pendingIdx = workspaceConfig.sectionOrder.indexOf('pending_approvals');
            const bentoIdx = workspaceConfig.sectionOrder.indexOf('bento_canvas');

            const renderSectionStepControls = (
              sectionId: DashboardTopSectionId,
              idx: number
            ) => {
              if (!isCustomizingLayout) return null;
              return (
                <div className="inline-flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx <= 0}
                    onClick={() => handleMoveSectionStep(sectionId, 'up')}
                    title={`انتقال «${TOP_SECTION_LABELS[sectionId]}» به بالا`}
                    aria-label={`انتقال بخش ${TOP_SECTION_LABELS[sectionId]} به بالا`}
                    className="h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === -1 || idx >= workspaceConfig.sectionOrder.length - 1}
                    onClick={() => handleMoveSectionStep(sectionId, 'down')}
                    title={`انتقال «${TOP_SECTION_LABELS[sectionId]}» به پایین`}
                    aria-label={`انتقال بخش ${TOP_SECTION_LABELS[sectionId]} به پایین`}
                    className="h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            };

            const heroCfg = workspaceConfig.coreCards.hero_liquidity;
            const kpisVisible = bentoSummaryCards.length > 0;
            const heroSectionBlock = (
              <section
                aria-label="نمای اصلی جریان نقدینگی و شاخص‌های کلیدی"
                className="space-y-2"
              >
                {isCustomizingLayout && (
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold">{TOP_SECTION_LABELS.hero_grid}</span>
                    {renderSectionStepControls('hero_grid', heroIdx)}
                  </div>
                )}
                {(!heroCfg.hidden || kpisVisible) && (
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
                    {/* 8 Columns: Interactive Liquidity AreaChart */}
                    {!heroCfg.hidden && (
                      <motion.div
                        variants={bentoMotionVariants.item}
                        className={
                          kpisVisible
                            ? 'order-2 xl:order-1 xl:col-span-8 min-w-0 apex-bento-motion-item'
                            : 'order-2 xl:order-1 xl:col-span-12 min-w-0 apex-bento-motion-item'
                        }
                      >
                        {isDashboardLoading ? (
                          <BentoWidgetCardSkeleton
                            widgetId="liquidity_pulse"
                            colSpanClass="h-full min-h-[390px]"
                          />
                        ) : (
                          <div
                            className={`relative h-full glass-panel active-card-glow spatial-grid-pattern apex-hero-chart-surface rounded-[24px] p-4 sm:p-6 flex flex-col justify-between overflow-hidden ${getCardToneSurfaceClass(
                              heroCfg.tone
                            )}`}
                          >
                            <div className="relative z-10 flex flex-wrap items-start justify-between gap-3 mb-3.5 sm:mb-4">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-[#67E8F9]/85">
                                  <span>
                                    {heroCfg.customTitle ||
                                      CORE_SECTION_DEFAULT_TITLES.hero_liquidity}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>{unitLabel}</span>
                                </div>
                                <div className="mt-1.5 flex items-baseline gap-2.5 flex-wrap">
                                  <AnimatedMetricValue
                                    value={toPersianDigits(
                                      liquidityMetricSummary.headlineValue.toLocaleString('en-US')
                                    )}
                                    className="text-3xl sm:text-[34px] font-extrabold tracking-tight text-[#141C27] dark:text-[#F8FAFC] font-code"
                                  />
                                  <span className="text-xs font-medium text-slate-600 dark:text-[#94A3B8]">
                                    {liquidityMetricSummary.caption}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                                <div
                                  role="tablist"
                                  aria-label="فیلتر سری نمودار اصلی نقدینگی"
                                  className="inline-flex items-center p-0.5 rounded-xl glass-subcard"
                                >
                                  {metricOptions.map((opt) => {
                                    const active = liquidityMetric === opt.id;
                                    return (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={active}
                                        onClick={() => setLiquidityMetric(opt.id)}
                                        className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                          active
                                            ? 'text-[#00668A] dark:text-[#00354A] font-bold'
                                            : 'text-slate-600 dark:text-[#94A3B8] hover:text-[#141C27] dark:hover:text-white'
                                        }`}
                                      >
                                        {active && (
                                          <motion.span
                                            layoutId="heroLiquidityMetricTab"
                                            transition={
                                              chartAnimEnabled
                                                ? { type: 'spring', stiffness: 460, damping: 34 }
                                                : { duration: 0 }
                                            }
                                            className="absolute inset-0 rounded-lg bg-white dark:bg-sky-400 shadow-xs"
                                          />
                                        )}
                                        <span className="relative z-10">{opt.label}</span>
                                      </button>
                                    );
                                  })}
                                </div>

                                <button
                                  type="button"
                                  onClick={() => setActiveWorkspaceTab('analytics')}
                                  className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl glass-pill text-xs font-semibold text-[#00668A] dark:text-[#67E8F9] hover:border-[#00668A]/45 dark:hover:border-cyan-300/55 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <span>رادار ۳۰ روزه</span>
                                  <ChevronLeft className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => openInspectCoreSection('hero_liquidity')}
                                  title="تنظیمات کارت نبض نقدینگی"
                                  aria-label="تنظیمات کارت نبض نقدینگی"
                                  className="h-8 w-8 rounded-xl glass-pill text-slate-600 dark:text-[#94A3B8] hover:text-[#00668A] dark:hover:text-[#67E8F9] inline-flex items-center justify-center cursor-pointer transition-colors"
                                >
                                  <SlidersHorizontal className="w-3.5 h-3.5" />
                                </button>

                                {isCustomizingLayout && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateCoreSection('hero_liquidity', { hidden: true })
                                    }
                                    title="مخفی کردن نمودار نبض نقدینگی"
                                    aria-label="مخفی کردن نمودار نبض نقدینگی"
                                    className="h-8 w-8 rounded-xl glass-pill text-slate-500 hover:text-rose-600 dark:hover:text-[#FB7185] inline-flex items-center justify-center cursor-pointer transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="relative z-10 h-[215px] sm:h-[275px] w-full" dir="ltr">
                              <ResponsiveContainer width="100%" height="100%">
                                <AreaChart
                                  data={cashFlowChartData}
                                  margin={{ top: 8, right: 8, left: 0, bottom: 2 }}
                                >
                                  <defs>
                                    <linearGradient
                                      id="heroLiquidityGrad"
                                      x1="0"
                                      y1="0"
                                      x2="0"
                                      y2="1"
                                    >
                                      <stop
                                        offset="5%"
                                        stopColor={liquidityMetricSummary.strokeColor}
                                        stopOpacity={0.42}
                                      />
                                      <stop
                                        offset="95%"
                                        stopColor={liquidityMetricSummary.strokeColor}
                                        stopOpacity={0.02}
                                      />
                                    </linearGradient>
                                  </defs>
                                  <CartesianGrid
                                    strokeDasharray="3 3"
                                    stroke="rgba(148,163,184,0.14)"
                                    vertical={false}
                                  />
                                  <XAxis
                                    dataKey="month"
                                    axisLine={false}
                                    tickLine={false}
                                    interval="preserveStartEnd"
                                    tick={{ fontSize: 11, fill: '#94a3b8' }}
                                  />
                                  <YAxis
                                    width={36}
                                    axisLine={false}
                                    tickLine={false}
                                    tick={{ fontSize: 11, fill: '#94a3b8' }}
                                  />
                                  <Tooltip
                                    contentStyle={{
                                      borderRadius: '14px',
                                      border: '1px solid rgba(103,232,249,0.28)',
                                      backgroundColor: 'rgba(11,19,30,0.94)',
                                      backdropFilter: 'blur(14px)',
                                      color: '#f8fafc',
                                      fontSize: '12px',
                                      direction: 'rtl',
                                      textAlign: 'right',
                                      boxShadow: '0 20px 40px -12px rgba(0, 0, 0, 0.58)',
                                    }}
                                    itemStyle={{ color: '#f8fafc' }}
                                    labelStyle={{ color: '#94a3b8', marginBottom: 4 }}
                                    formatter={(value: unknown) => [
                                      `${toPersianDigits(Number(value).toLocaleString('en-US'))} ${unitLabel}`,
                                      liquidityMetricSummary.caption,
                                    ]}
                                  />
                                  <Area
                                    type="monotone"
                                    dataKey={liquidityMetricSummary.activeDataKey}
                                    stroke={liquidityMetricSummary.strokeColor}
                                    strokeWidth={2.75}
                                    fill="url(#heroLiquidityGrad)"
                                    activeDot={{ r: 5, strokeWidth: 2, stroke: '#ffffff' }}
                                    isAnimationActive={chartAnimEnabled}
                                    animationDuration={460}
                                    animationEasing="ease-out"
                                  />
                                </AreaChart>
                              </ResponsiveContainer>
                            </div>

                            <div className="relative z-10 mt-3 pt-3 border-t border-slate-200/70 dark:border-white/[0.09] flex flex-wrap items-center justify-between gap-3 text-xs">
                              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 tabular-nums">
                                <button
                                  type="button"
                                  onClick={() => setLiquidityMetric('balance')}
                                  className={`inline-flex items-center gap-1.5 cursor-pointer transition-opacity ${
                                    liquidityMetric === 'balance'
                                      ? 'opacity-100 font-bold text-[#141C27] dark:text-[#F8FAFC]'
                                      : 'opacity-75 hover:opacity-100 text-slate-600 dark:text-[#94A3B8]'
                                  }`}
                                >
                                  <span className="w-2.5 h-2.5 rounded-sm bg-sky-400" />
                                  <span>مانده نقد:</span>
                                  <span className="font-code">
                                    {toPersianDigits(
                                      liquidityMetricSummary.latestBalance.toLocaleString('en-US')
                                    )}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setLiquidityMetric('inflow')}
                                  className={`inline-flex items-center gap-1.5 cursor-pointer transition-opacity ${
                                    liquidityMetric === 'inflow'
                                      ? 'opacity-100 font-bold text-[#141C27] dark:text-[#F8FAFC]'
                                      : 'opacity-75 hover:opacity-100 text-slate-600 dark:text-[#94A3B8]'
                                  }`}
                                >
                                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400" />
                                  <span>ورودی دوره:</span>
                                  <span className="font-code">
                                    {toPersianDigits(
                                      liquidityMetricSummary.totalInflow.toLocaleString('en-US')
                                    )}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setLiquidityMetric('outflow')}
                                  className={`inline-flex items-center gap-1.5 cursor-pointer transition-opacity ${
                                    liquidityMetric === 'outflow'
                                      ? 'opacity-100 font-bold text-[#141C27] dark:text-[#F8FAFC]'
                                      : 'opacity-75 hover:opacity-100 text-slate-600 dark:text-[#94A3B8]'
                                  }`}
                                >
                                  <span className="w-2.5 h-2.5 rounded-sm bg-rose-400" />
                                  <span>خروجی دوره:</span>
                                  <span className="font-code">
                                    {toPersianDigits(
                                      liquidityMetricSummary.totalOutflow.toLocaleString('en-US')
                                    )}
                                  </span>
                                </button>
                              </div>
                              <span className="text-[11px] text-slate-600 dark:text-[#94A3B8]">
                                واحد اعداد: {unitLabel}
                              </span>
                            </div>
                          </div>
                        )}
                      </motion.div>
                    )}

                    {/* 4 Columns: Stacked KPI Sparkline Cards */}
                    <div
                      className={
                        heroCfg.hidden
                          ? 'order-1 xl:order-2 xl:col-span-12 min-w-0'
                          : 'order-1 xl:order-2 xl:col-span-4 min-w-0'
                      }
                    >
                      {kpisVisible ? (
                        <BentoSummaryCards
                          cards={bentoSummaryCards}
                          layout={heroCfg.hidden ? 'grid' : 'stacked'}
                          isLoading={isDashboardLoading}
                          isCustomizing={isCustomizingLayout}
                          balanceGlowClass={balanceGlowClass}
                          showPeriodComparison={showPeriodComparison}
                          itemVariants={bentoMotionVariants.item}
                          onReorder={handleReorderKpiCards}
                          onMoveStep={handleMoveKpiCardStep}
                          onCustomize={openInspectKpiCard}
                          onRemove={(kpiId) => handleUpdateKpiCard(kpiId, { hidden: true })}
                          onExpand={(kpiId) => setExpandedCardId(`kpi:${kpiId}`)}
                        />
                      ) : (
                        <div className="h-full rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-6 flex flex-col items-center justify-center gap-2 text-center text-xs text-slate-500 dark:text-slate-400">
                          <span>همه کارت‌های KPI موقتاً مخفی شده‌اند.</span>
                          <button
                            type="button"
                            onClick={openSuggestedGallery}
                            className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer"
                          >
                            نمایش مجدد کارت‌های KPI
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </section>
            );

            const morningCfg = workspaceConfig.coreCards.morning_briefing;
            const morningSectionBlock = morningCfg.hidden ? null : (
              <div className="space-y-3">
                <div
                  className="flex items-center justify-between gap-3 pt-1"
                  aria-label="گروه شاخص‌های مالی و حساب‌ها"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                      {morningCfg.customTitle || 'وضعیت مالی و حساب‌ها'}
                    </h2>
                    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {renderSectionStepControls('morning_briefing', morningIdx)}
                    <button
                      type="button"
                      onClick={() => openInspectCoreSection('morning_briefing')}
                      title="تنظیمات کارت خلاصه وضعیت مالی"
                      aria-label="تنظیمات کارت خلاصه وضعیت مالی"
                      className="h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 hover:text-indigo-600 inline-flex items-center justify-center cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                    </button>
                    {isCustomizingLayout && (
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateCoreSection('morning_briefing', { hidden: true })
                        }
                        title="مخفی کردن بخش خلاصه وضعیت مالی"
                        aria-label="مخفی کردن بخش خلاصه وضعیت مالی"
                        className="h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <motion.div
                  variants={bentoMotionVariants.item}
                  className={`apex-bento-motion-item rounded-[26px] ${getCardToneSurfaceClass(
                    morningCfg.tone
                  )}`}
                >
                  {isDashboardLoading ? (
                    <MorningBriefingSkeleton />
                  ) : (
                    <MorningSmartBriefingBar
                      balanceGlowLevel={balanceGlowLevel}
                      isBalanced={balanceSheet.isBalanced}
                      balanceDiffIrr={balanceDiffIrr}
                      unbalancedVouchersCount={unbalancedVouchersCount}
                      urgentChequesCount={pendingCheques.length}
                      overdueChequesCount={overdueChequesCount}
                      lowStockCount={lowStockProducts.length}
                      openCreditInvoicesCount={openCreditInvoicesStats.count}
                      openCreditTotalIrr={openCreditInvoicesStats.totalIrr}
                      unit={unit}
                      onNavigate={onNavigate}
                    />
                  )}
                </motion.div>
              </div>
            );

            const pendingCfg = workspaceConfig.coreCards.pending_approvals;
            const pendingApprovalsBlock = pendingCfg.hidden ? null : (
              <div className="space-y-3">
                <div
                  className="flex items-center justify-between gap-3 pt-2"
                  aria-label="گروه پیگیری‌ها و عملیات روزانه"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                      {pendingCfg.customTitle || 'پیگیری‌ها و عملیات روزانه'}
                    </h2>
                    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {renderSectionStepControls('pending_approvals', pendingIdx)}
                    <button
                      type="button"
                      onClick={() => openInspectCoreSection('pending_approvals')}
                      title="تنظیمات کارت کارتابل و عملیات روزانه"
                      aria-label="تنظیمات کارت کارتابل و عملیات روزانه"
                      className="h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 hover:text-indigo-600 inline-flex items-center justify-center cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                    </button>
                    {isCustomizingLayout && (
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateCoreSection('pending_approvals', { hidden: true })
                        }
                        title="مخفی کردن بخش کارتابل و عملیات روزانه"
                        aria-label="مخفی کردن بخش کارتابل و عملیات روزانه"
                        className="h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <motion.div
                  variants={bentoMotionVariants.item}
                  className={`apex-bento-motion-item rounded-[26px] ${getCardToneSurfaceClass(
                    pendingCfg.tone
                  )}`}
                >
                  {isDashboardLoading ? (
                    <DashboardCompactStripSkeleton rows={1} />
                  ) : (
                    <PendingApprovalSummaryCards
                      summary={pendingApprovalsSummary}
                      riskAuditMap={riskAuditMap}
                      unit={unit}
                      canFinalizeVoucher={activeOperator.permissions.canFinalizeVoucher}
                      canIssueInvoice={activeOperator.permissions.canIssueInvoice}
                      canEditInventory={activeOperator.permissions.canEditInventory}
                      onFinalizeVoucher={finalizeVoucher}
                      onFinalizeAllDraftVouchers={finalizeAllDraftVouchers}
                      onBatchApproveSafeDrafts={handleBatchApproveSafeDrafts}
                      onOpenVisionScanner={() => setVisionScannerOpen(true)}
                      onConvertProforma={convertProformaToSale}
                      onClearImportDossier={clearImportDossier}
                      onInvoiceSalesOrder={invoiceSalesOrder}
                      onNavigate={onNavigate}
                      onExpand={() => setExpandedCardId('summary:pending_approvals')}
                    />
                  )}
                </motion.div>
              </div>
            );

            const activeDragEntry = activeDragWidgetId
              ? activeCanvasCards.find((c) => c.id === activeDragWidgetId) ?? null
              : null;
            const activeDragTitle =
              activeDragEntry?.customTitle ||
              (activeDragWidgetId ? getSuggestedCardMeta(activeDragWidgetId)?.title : '') ||
              'کارت داشبورد';

            const bentoCanvasBlock = (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                      تابلوی نرخ ارز و کارت‌های عملیاتی
                    </h2>
                    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {renderSectionStepControls('bento_canvas', bentoIdx)}
                    <button
                      type="button"
                      onClick={openSuggestedGallery}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:border-indigo-400 cursor-pointer"
                    >
                      <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                      <span>افزودن / مدیریت کارت‌ها</span>
                    </button>
                  </div>
                </div>

                {isDashboardLoading ? (
                  <section
                    aria-label="در حال بارگذاری کارت‌های داشبورد"
                    aria-busy="true"
                    className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
                  >
                    {activeCanvasCards.map((entry) => (
                      <BentoWidgetCardSkeleton
                        key={entry.id}
                        widgetId={
                          entry.id === 'recent_invoices' || entry.id === 'urgent_cheques'
                            ? entry.id
                            : 'quick_actions'
                        }
                        colSpanClass={getEffectiveCanvasSpan(entry, activeCanvasCards.length)}
                      />
                    ))}
                  </section>
                ) : activeCanvasCards.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-3">
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      تمام کارت‌های این بخش حذف یا مخفی شده‌اند. می‌توانید دوباره کارت نرخ ارز، فاکتورها، چک‌ها یا کارت‌های پیشنهادی را اضافه کنید.
                    </p>
                    <button
                      type="button"
                      onClick={openSuggestedGallery}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>انتخاب از کارت‌های پیشنهادی</span>
                    </button>
                  </div>
                ) : (
                  <DndContext
                    sensors={widgetSensors}
                    collisionDetection={closestCenter}
                    onDragStart={handleWidgetDragStart}
                    onDragEnd={handleWidgetDragEnd}
                    onDragCancel={() => setActiveDragWidgetId(null)}
                  >
                    <SortableContext items={visibleCanvasIds} strategy={rectSortingStrategy}>
                      <section
                        aria-label="کارت‌های قابل جابه‌جایی داشبورد"
                        className="apex-spatial-bento-stage grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
                      >
                        {activeCanvasCards.map((entry, idx) => {
                          const meta = getSuggestedCardMeta(entry.id);
                          const displayTitle = entry.customTitle || meta?.title || 'کارت داشبورد';
                          const colSpan = getEffectiveCanvasSpan(entry, activeCanvasCards.length);
                          const canExpand =
                            entry.id === 'recent_invoices' || entry.id === 'urgent_cheques';

                          return (
                            <SortableDashboardCard
                              key={entry.id}
                              id={entry.id}
                              title={displayTitle}
                              colSpanClass={colSpan}
                              isCustomizing={isCustomizingLayout}
                              isAnyDragging={activeDragWidgetId !== null}
                              canHide
                              canMoveUp={idx > 0}
                              canMoveDown={idx < activeCanvasCards.length - 1}
                              onMoveStep={handleMoveCanvasCard}
                              onHide={handleRemoveCanvasCard}
                              onCustomize={openInspectCanvasCard}
                              onExpand={
                                canExpand
                                  ? (id) => setExpandedCardId(`widget:${id}` as DashboardExpandableCardId)
                                  : undefined
                              }
                            >
                              {(dragControls) => {
                                if (entry.id === 'recent_invoices') {
                                  return (
                                    <div
                                      className={`h-full rounded-[26px] ${getCardToneSurfaceClass(
                                        entry.tone
                                      )}`}
                                    >
                                      <RecentInvoicesBentoCard
                                        invoices={filteredRecentInvoices}
                                        totalInvoicesCount={invoices.length}
                                        quickSearch={quickSearch}
                                        onClearSearch={() => setQuickSearch('')}
                                        unit={unit}
                                        currencyWord={currencyWord}
                                        onNavigate={onNavigate}
                                        dragControls={dragControls}
                                        balanceGlowClass={balanceGlowClass}
                                        customTitle={entry.customTitle}
                                      />
                                    </div>
                                  );
                                }

                                if (entry.id === 'urgent_cheques') {
                                  return (
                                    <Glass
                                      variant="regular"
                                      style={{ borderRadius: 24 }}
                                      className={`h-full glass-panel glisse-card-elevate p-5 flex flex-col justify-between gap-4 overflow-hidden ${getCardToneSurfaceClass(
                                        entry.tone
                                      )}`}
                                    >
                                      <div>
                                        <div className="flex items-start justify-between gap-2 mb-3">
                                          <div className="flex items-start gap-2 min-w-0">
                                            {dragControls}
                                            <div className="min-w-0">
                                              <h2 className="text-sm sm:text-base font-bold text-[#141C27] dark:text-[#F8FAFC] leading-snug">
                                                {entry.customTitle || 'سررسید چک‌های اولویت‌دار'}
                                              </h2>
                                              <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-0.5 tabular-nums">
                                                وضعیت نقدینگی ۳۰ روزه:{' '}
                                                <span
                                                  className={`font-semibold ${
                                                    liquidityRadar.riskLevel === 'critical'
                                                      ? 'text-rose-600 dark:text-[#FB7185]'
                                                      : liquidityRadar.riskLevel === 'watch'
                                                        ? 'text-amber-600 dark:text-amber-400'
                                                        : 'text-emerald-600 dark:text-[#34D399]'
                                                  }`}
                                                >
                                                  {liquidityRadar.riskLevel === 'critical'
                                                    ? 'هشدار کسری'
                                                    : liquidityRadar.riskLevel === 'watch'
                                                      ? 'نیاز به پایش'
                                                      : 'ایمن'}
                                                </span>
                                              </p>
                                            </div>
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() => onNavigate('treasury', 'cheques', 'tr-cheques')}
                                            className="text-xs font-semibold text-[#00668A] dark:text-[#67E8F9] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                                          >
                                            مدیریت چک‌ها
                                          </button>
                                        </div>

                                        {pendingCheques.length === 0 ? (
                                          <div className="py-8 text-center text-xs text-slate-600 dark:text-[#94A3B8] rounded-2xl glass-subcard">
                                            چک در جریان وصول یا سررسید نزدیک ثبت نشده است.
                                          </div>
                                        ) : (
                                          <div className="space-y-2">
                                            {pendingCheques.slice(0, 4).map((alert) => {
                                              const ch = alert.cheque;
                                              const isCritical =
                                                alert.severity === 'bounced' ||
                                                alert.severity === 'overdue' ||
                                                alert.severity === 'today';
                                              const partyPhone = parties.find((p) => p.id === ch.partyId)?.phone;
                                              const reminderMsg = formatChequeReminderShareMessage({
                                                cheque: ch,
                                                companyName: profile.companyName,
                                                unit,
                                              });
                                              return (
                                                <div
                                                  key={ch.id}
                                                  className="glass-subcard p-3 rounded-2xl flex flex-col gap-2 text-xs text-right hover:border-[#00668A]/35 dark:hover:border-cyan-300/35 transition-colors"
                                                >
                                                  <div className="flex items-center justify-between gap-2">
                                                    <button
                                                      type="button"
                                                      onClick={() =>
                                                        onNavigate('treasury', `cheque:${ch.id}`, 'tr-cheques')
                                                      }
                                                      className="min-w-0 text-right flex-1 cursor-pointer"
                                                    >
                                                      <div className="font-semibold text-[#141C27] dark:text-[#F8FAFC] leading-snug">
                                                        {ch.partyName}
                                                      </div>
                                                      <div className="text-[11px] text-slate-600 dark:text-[#94A3B8] mt-0.5 flex items-center gap-1.5 tabular-nums flex-wrap">
                                                        <span className="font-code">
                                                          {toPersianDigits(ch.dueDate)}
                                                        </span>
                                                        <span aria-hidden="true">·</span>
                                                        <span
                                                          className={
                                                            ch.direction === 'receivable'
                                                              ? 'text-emerald-700 dark:text-[#34D399] font-medium'
                                                              : 'text-rose-600 dark:text-[#FB7185] font-medium'
                                                          }
                                                        >
                                                          {ch.direction === 'receivable'
                                                            ? 'دریافتی'
                                                            : 'پرداختی'}
                                                        </span>
                                                        <span aria-hidden="true">·</span>
                                                        <span
                                                          className={
                                                            isCritical
                                                              ? 'text-rose-600 dark:text-[#FB7185] font-semibold'
                                                              : 'text-amber-600 dark:text-amber-400 font-medium'
                                                          }
                                                        >
                                                          {alert.urgencyLabel}
                                                        </span>
                                                      </div>
                                                    </button>
                                                    <div className="font-code tabular-nums font-bold text-[#141C27] dark:text-[#F8FAFC] shrink-0">
                                                      {formatCompactMoney(ch.amount, unit)}
                                                    </div>
                                                  </div>

                                                  {ch.status !== 'cleared' && ch.status !== 'cancelled' && (
                                                    <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-slate-200/60 dark:border-white/[0.08]">
                                                      <div className="inline-flex items-center gap-1.5">
                                                        <button
                                                          type="button"
                                                          onClick={() => {
                                                            void updateChequeStatus(ch.id, 'cleared', {
                                                              bankAccountCode: '10201',
                                                            });
                                                          }}
                                                          className="px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-[10.5px] font-bold text-emerald-700 dark:text-[#34D399] hover:bg-emerald-500/25 cursor-pointer transition-colors"
                                                        >
                                                          وصول شد
                                                        </button>
                                                        {(ch.status === 'in_box' || ch.status === 'deposited') && (
                                                          <button
                                                            type="button"
                                                            onClick={() => {
                                                              void updateChequeStatus(ch.id, 'bounced');
                                                            }}
                                                            className="px-2.5 py-1 rounded-xl bg-rose-500/15 border border-rose-500/35 text-[10.5px] font-bold text-rose-700 dark:text-[#FB7185] hover:bg-rose-500/25 cursor-pointer transition-colors"
                                                          >
                                                            برگشتی
                                                          </button>
                                                        )}
                                                      </div>
                                                      <MessengerShareActions
                                                        text={reminderMsg}
                                                        phone={partyPhone}
                                                        compact
                                                        labelPrefix="یادآور سررسید چک در"
                                                      />
                                                    </div>
                                                  )}
                                                </div>
                                              );
                                            })}
                                          </div>
                                        )}
                                      </div>

                                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/60 dark:border-white/[0.08] text-xs">
                                        <button
                                          type="button"
                                          onClick={() => setActiveWorkspaceTab('operations')}
                                          className="text-slate-600 dark:text-[#94A3B8] hover:text-[#00668A] dark:hover:text-[#67E8F9] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                                        >
                                          <Zap className="w-3.5 h-3.5" />
                                          <span>میز کار سریع</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setActiveWorkspaceTab('sync_health')}
                                          className="text-slate-600 dark:text-[#94A3B8] hover:text-[#00668A] dark:hover:text-[#67E8F9] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                                        >
                                          <Activity className="w-3.5 h-3.5" />
                                          <span>سلامت آفلاین و سینک</span>
                                        </button>
                                      </div>
                                    </Glass>
                                  );
                                }

                                return (
                                  <SuggestedOrCustomCardContent
                                    cardId={entry.id}
                                    customTitle={entry.customTitle}
                                    tone={entry.tone}
                                    unit={unit}
                                    unitLabel={unitLabel}
                                    balanceGlowClass={balanceGlowClass}
                                    dragControls={dragControls}
                                    products={products}
                                    lowStockProducts={lowStockProducts}
                                    pendingChequesCount={pendingCheques.length}
                                    parties={parties}
                                    partyBalances={partyBalances}
                                    bankBalancesData={bankBalancesData}
                                    cashFlowChartData={cashFlowChartData}
                                    liquidityRadar={liquidityRadar}
                                    netSales={incomeStatement.netSales}
                                    grossProfit={incomeStatement.grossProfit}
                                    netProfit={incomeStatement.netProfit}
                                    netMarginPct={incomeStatement.netMarginPct}
                                    grossMarginPct={incomeStatement.grossMarginPct}
                                    onNavigate={onNavigate}
                                    onCustomizeCard={openInspectCanvasCard}
                                  />
                                );
                              }}
                            </SortableDashboardCard>
                          );
                        })}
                      </section>
                    </SortableContext>

                    {typeof document !== 'undefined' &&
                      createPortal(
                        <DragOverlay dropAnimation={widgetDropAnimation}>
                          {activeDragWidgetId ? (
                            <div
                              dir="rtl"
                              className="w-[300px] sm:w-[360px] rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-2 border-indigo-500 shadow-2xl p-5 flex items-center justify-between gap-3 cursor-grabbing"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="h-8 w-8 rounded-lg bg-indigo-600 text-white inline-flex items-center justify-center shrink-0">
                                  <GripVertical className="w-4 h-4" />
                                </span>
                                <div className="min-w-0">
                                  <div className="text-sm font-bold text-slate-900 dark:text-white leading-snug truncate">
                                    {activeDragTitle}
                                  </div>
                                  <div className="text-xs text-slate-500 dark:text-slate-400">
                                    کارت را در موقعیت دلخواه رها کنید
                                  </div>
                                </div>
                              </div>
                            </div>
                          ) : null}
                        </DragOverlay>,
                        document.body
                      )}
                  </DndContext>
                )}
              </div>
            );

            const sectionBlockMap: Record<DashboardTopSectionId, React.ReactNode> = {
              hero_grid: heroSectionBlock,
              bento_canvas: bentoCanvasBlock,
              morning_briefing: morningSectionBlock,
              pending_approvals: pendingApprovalsBlock,
            };

            return workspaceConfig.sectionOrder.map((secId) => (
              <React.Fragment key={secId}>{sectionBlockMap[secId]}</React.Fragment>
            ));
          })()}

        </motion.div>
      )}

      {/* TAB 1.5: SMART INTELLIGENCE HUB (WHAT-IF SIMULATOR + SMART AUTOMATION RULES ENGINE) */}
      {activeWorkspaceTab === 'intelligence' && (
        <SmartIntelligenceHubPanel
          unit={unit}
          unitLabel={unitLabel}
          currentLiquidity={liquidity}
          cheques={cheques}
          importDossiers={importDossiers}
          netSales={incomeStatement.netSales}
          grossProfit={incomeStatement.grossProfit}
          netProfit={incomeStatement.netProfit}
          rules={smartRules}
          triggers={smartRuleTriggers}
          debtorReminders={debtorReminders}
          onToggleRule={(ruleId) =>
            updateSmartRules((prev) =>
              prev.map((r) => (r.id === ruleId ? { ...r, enabled: !r.enabled } : r))
            )
          }
          onUpdateRuleThreshold={(ruleId, nextThreshold) =>
            updateSmartRules((prev) =>
              prev.map((r) => (r.id === ruleId ? { ...r, thresholdValue: nextThreshold } : r))
            )
          }
          onAddCustomRule={(rule) => updateSmartRules((prev) => [...prev, rule])}
          onDeleteRule={(ruleId) =>
            updateSmartRules((prev) => prev.filter((r) => r.id !== ruleId))
          }
          onExecuteTrigger={handleExecuteSmartTrigger}
          onOpenVisionScanner={() => setVisionScannerOpen(true)}
        />
      )}

      {/* TAB 2: FULL ANALYTICS, FINANCIAL RATIOS, 30-DAY RADAR, HEATMAP & RECHARTS SUITE */}
      {activeWorkspaceTab === 'analytics' && (
        <div className="space-y-4">
          <AnalyticsSuitePanel
            unit={unit}
            unitLabel={unitLabel}
            currencyWord={currencyWord}
            liquidityRadar={liquidityRadar}
            cashFlowChartData={cashFlowChartData}
            expensePieData={expensePieData}
            pnlBarData={pnlBarData}
            bankBalancesData={bankBalancesData}
            recentVouchers={recentVouchers}
            totalVouchersCount={vouchers.length}
            onNavigate={onNavigate}
            onOpenCopilot={onOpenCopilot}
            onExpandCard={(analyticsCardId) => setExpandedCardId(analyticsCardId)}
          />

          <div className="flex items-center gap-3 pt-2" aria-label="گروه تحلیل هوشمند و پایش">
            <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">تحلیل هوشمند و پایش</h2>
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          </div>

          {/* Financial Ratios Strip (relocated from Executive Home to keep main screen light) */}
          {isDashboardLoading ? (
            <FinancialRatiosStripSkeleton />
          ) : (() => {
            const currentRatio =
              balanceSheet.totalLiabilities > 0
                ? balanceSheet.totalAssets / balanceSheet.totalLiabilities
                : 0;
            const totalCreditReceivables = invoices
              .filter((i) => i.status !== 'cancelled' && i.invoiceType === 'sale')
              .reduce((s, i) => s + Math.max(0, i.creditAmount), 0);
            const dsoDays =
              incomeStatement.netSales > 0
                ? Math.round((totalCreditReceivables / incomeStatement.netSales) * 365)
                : 0;
            const grossPct = incomeStatement.grossMarginPct;
            const netPct = incomeStatement.netMarginPct;

            return (
              <Glass
                variant="regular"
                style={{ borderRadius: 24 }}
                className="glass-panel glisse-card-elevate p-3.5 grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs overflow-hidden"
              >
                <div className="glass-subcard rounded-2xl p-3 flex flex-col gap-1">
                  <div className="text-[11px] text-slate-600 dark:text-[#94A3B8]">
                    <FinancialRatioTooltip
                      title="حاشیه سود ناخالص"
                      valueLabel={`${toPersianDigits(grossPct.toFixed(1))}٪`}
                      formula="(فروش خالص − بهای تمام‌شده کالا) ÷ فروش خالص × ۱۰۰"
                      benchmark="معمولاً ۱۵٪ تا ۳۵٪ بسته به صنعت"
                      interpretation="نشان می‌دهد پس از کسر بهای تمام‌شده کالا، چه درصدی از فروش برای پوشش هزینه‌های عملیاتی و سود باقی می‌ماند."
                      tone={grossPct >= 15 ? 'healthy' : grossPct > 0 ? 'warning' : 'critical'}
                    >
                      <span>حاشیه سود ناخالص</span>
                    </FinancialRatioTooltip>
                  </div>
                  <div className="font-code tabular-nums text-sm font-extrabold text-[#141C27] dark:text-[#F8FAFC]">
                    {toPersianDigits(grossPct.toFixed(1))}٪
                  </div>
                </div>

                <div className="glass-subcard rounded-2xl p-3 flex flex-col gap-1">
                  <div className="text-[11px] text-slate-600 dark:text-[#94A3B8]">
                    <FinancialRatioTooltip
                      title="حاشیه سود خالص"
                      valueLabel={`${toPersianDigits(netPct.toFixed(1))}٪`}
                      formula="سود خالص دوره ÷ فروش خالص × ۱۰۰"
                      benchmark="بالاتر از ۱۰٪ نشانه سودآوری پایدار است"
                      interpretation="سهم واقعی سود نهایی کسب‌وکار از هر ۱۰۰ واحد فروش پس از کسر تمامی هزینه‌ها."
                      tone={netPct >= 10 ? 'healthy' : netPct > 0 ? 'warning' : 'critical'}
                    >
                      <span>حاشیه سود خالص</span>
                    </FinancialRatioTooltip>
                  </div>
                  <div
                    className={`font-code tabular-nums text-sm font-extrabold ${
                      netPct >= 0
                        ? 'text-emerald-700 dark:text-[#34D399]'
                        : 'text-rose-700 dark:text-[#FB7185]'
                    }`}
                  >
                    {toPersianDigits(netPct.toFixed(1))}٪
                  </div>
                </div>

                <div className="glass-subcard rounded-2xl p-3 flex flex-col gap-1">
                  <div className="text-[11px] text-slate-600 dark:text-[#94A3B8]">
                    <FinancialRatioTooltip
                      title="نسبت پوشش دارایی به بدهی"
                      valueLabel={currentRatio > 0 ? `${toPersianDigits(currentRatio.toFixed(2))} برابر` : '—'}
                      formula="جمع کل دارایی‌ها ÷ جمع کل بدهی‌ها"
                      benchmark="بالای ۱.۵ برابر نشانه توان بازپرداخت قوی"
                      interpretation="میزان توانایی شرکت در پوشش تعهدات مالی و بدهی‌ها از محل دارایی‌های موجود را می‌سنجد."
                      tone={currentRatio >= 1.5 ? 'healthy' : currentRatio >= 1 ? 'warning' : 'critical'}
                    >
                      <span>نسبت پوشش دارایی/بدهی</span>
                    </FinancialRatioTooltip>
                  </div>
                  <div className="font-code tabular-nums text-sm font-extrabold text-[#00668A] dark:text-[#67E8F9]">
                    {currentRatio > 0 ? `${toPersianDigits(currentRatio.toFixed(2))}×` : '—'}
                  </div>
                </div>

                <div className="glass-subcard rounded-2xl p-3 flex flex-col gap-1">
                  <div className="text-[11px] text-slate-600 dark:text-[#94A3B8]">
                    <FinancialRatioTooltip
                      title="دوره وصول مطالبات (DSO)"
                      valueLabel={`${toPersianDigits(dsoDays)} روز`}
                      formula="(مانده مطالبات فروش نسیه ÷ فروش خالص) × ۳۶۵"
                      benchmark="کمتر از ۴۵ روز مطلوب است"
                      interpretation="میانگین تعداد روزهایی که طول می‌کشد فاکتورهای فروش نسیه به وجه نقد تبدیل شوند."
                      tone={dsoDays <= 45 ? 'healthy' : dsoDays <= 75 ? 'warning' : 'critical'}
                    >
                      <span>دوره وصول مطالبات (DSO)</span>
                    </FinancialRatioTooltip>
                  </div>
                  <div className="font-code tabular-nums text-sm font-extrabold text-[#141C27] dark:text-[#F8FAFC]">
                    {toPersianDigits(dsoDays)} روز
                  </div>
                </div>
              </Glass>
            );
          })()}

          {/* Shamsi Sales & Cheque Maturity Heatmap Calendar */}
          {isDashboardLoading ? (
            <DashboardCompactStripSkeleton rows={1} />
          ) : (
            <FinancialHeatmapCalendar />
          )}
        </div>
      )}

      {/* TAB 3: QUICK OPERATIONS (FAST MOD / CLASSIC / FAVORITES) */}
      {activeWorkspaceTab === 'operations' && (
        <HolooOperationsPanel
          viewMode={viewMode}
          onChangeViewMode={handleChangeViewMode}
          visibleQuickOperations={visibleQuickOperations}
          classicCategories={classicCategories}
          favoriteKeys={favoriteKeys}
          onToggleFavorite={toggleFavoriteKey}
          draftVoucherCount={draftVoucherCount}
          reservedInvoiceCount={reservedInvoiceCount}
          lastLocalBackupAt={lastLocalBackupAt}
          onNavigate={onNavigate}
        />
      )}

      {/* TAB 4: OFFLINE SYNC HEALTH & 3-DEVICE P2P STATUS */}
      {activeWorkspaceTab === 'sync_health' && (
        <div className="space-y-6">
          <OfflineSyncHealthDashboard
            localMesh={localMesh}
            onOpenQueueMonitor={onOpenQueueMonitor}
            onOpenSystemHealth={onOpenSystemHealth}
            onOpenAuditSyncTab={() => onNavigate('audit', 'offline_sync_health', 'audit-center')}
            instanceId="dashboard"
          />
        </div>
      )}
      </AnimatedTabPanel>
      {/* Full-Size / Fullscreen Dashboard Card Expand Modal */}
      <DashboardCardExpandModal
        cardId={expandedCardId}
        onClose={() => setExpandedCardId(null)}
        unit={unit}
        unitLabel={unitLabel}
        currencyWord={currencyWord}
        fiscalYear={profile.fiscalYear}
        liquidity={liquidity}
        totalReceivables={totalReceivables}
        totalInventoryValue={totalInventoryValue}
        netSales={incomeStatement.netSales}
        netProfit={incomeStatement.netProfit}
        netMarginPct={incomeStatement.netMarginPct}
        invoices={invoices}
        vouchers={vouchers}
        products={products}
        lowStockProducts={lowStockProducts}
        parties={parties}
        partyBalances={partyBalances}
        cheques={cheques}
        pendingCheques={pendingCheques}
        liquidityRadar={liquidityRadar}
        cashFlowChartData={cashFlowChartData}
        expensePieData={expensePieData}
        pnlBarData={pnlBarData}
        bankBalancesData={bankBalancesData}
        pendingApprovalsSummary={pendingApprovalsSummary}
        canFinalizeVoucher={activeOperator.permissions.canFinalizeVoucher}
        canIssueInvoice={activeOperator.permissions.canIssueInvoice}
        canEditInventory={activeOperator.permissions.canEditInventory}
        onFinalizeVoucher={finalizeVoucher}
        onFinalizeAllDraftVouchers={finalizeAllDraftVouchers}
        onConvertProforma={convertProformaToSale}
        onClearImportDossier={clearImportDossier}
        onInvoiceSalesOrder={invoiceSalesOrder}
        onNavigate={onNavigate}
      />
      {/* Multimodal Vision OCR Scanner Modal */}
      <SmartVisionScannerModal
        open={visionScannerOpen}
        onClose={() => setVisionScannerOpen(false)}
      />
      {/* 15-Second Mobile Quick Entry Drawer */}
      <MobileQuickEntrySheet
        isOpen={quickEntrySheetOpen}
        onClose={() => setQuickEntrySheetOpen(false)}
      />
      {/* Universal Dashboard Card Customization & Suggested Cards Manager */}
      <DashboardCardManagerModal
        open={cardManagerOpen}
        initialMode={cardManagerMode}
        inspectTarget={inspectTarget}
        workspace={workspaceConfig}
        kpiOrder={dashboardLayout.kpiOrder}
        onClose={() => setCardManagerOpen(false)}
        onInspectTargetChange={setInspectTarget}
        onAddSuggestedCard={handleAddSuggestedCard}
        onRemoveCanvasCard={handleRemoveCanvasCard}
        onUpdateCanvasCard={handleUpdateCanvasCard}
        onMoveCanvasCard={handleMoveCanvasCard}
        onUpdateCoreSection={handleUpdateCoreSection}
        onMoveSection={handleMoveSectionStep}
        onUpdateKpiCard={handleUpdateKpiCard}
        onMoveKpiCard={handleMoveKpiCardStep}
        onResetAll={handleResetDashboardLayout}
      />
    </div>
  );
};
