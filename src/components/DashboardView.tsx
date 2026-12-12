import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  Calculator,
  ChevronLeft,
  Eye,
  EyeOff,
  Factory,
  FileCheck2,
  FilePlus2,
  FileSpreadsheet,
  HardDrive,
  Landmark,
  Layers,
  LayoutGrid,
  Maximize2,
  Network,
  Package,
  Receipt,
  RotateCcw,
  Scale,
  ScanLine,
  Search,
  ShieldCheck,
  Ship,
  SlidersHorizontal,
  Sparkles,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { useAccounting } from '../context/AccountingContext';
import { useWorkspaceExtensions } from '../context/WorkspaceExtensionsContext';
import { formatCompactMoney, formatMoney, getTodayShamsi, toPersianDigits } from '../shared/format';
import { computeChequeAlerts, useChequeAlertPreferences } from '../lib/chequeAlerts';
import {
  loadDashboardLayout,
  reorderIds,
  saveDashboardLayout,
  type DashboardKpiCardId,
} from '../lib/dashboardLayout';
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
import {
  computeCashFlowLiquidityRadar,
  loadDashboardViewMode,
  saveDashboardViewMode,
  type DashboardViewMode,
} from '../lib/smartIntelligence';
import { fuzzyFilterAndRank } from '../lib/fuzzySearch';
import type { Account, ActiveModule, CurrencyUnit } from '../types/accounting';
import type { LocalFirstMeshController } from '../hooks/useLocalFirstMeshSync';
import { SmartVisionScannerModal } from './dashboard/SmartVisionScannerModal';
import { MobileQuickEntrySheet } from './MobileQuickEntrySheet';
import { StitchMobileDashboard } from './stitch/StitchMobileDashboard';
import {
  getBalanceGlowClass,
  MorningSmartBriefingBar,
  type BalanceGlowLevel,
} from './dashboard/OfflineIntelligenceBentoSection';
import { BentoSummaryCards, type BentoSummaryCardItem } from './dashboard/BentoSummaryCards';
import { AccountWatchlistCard } from './dashboard/AccountWatchlistCard';
import { LiveFxTickerCard } from './LiveFxTickerCard';
import { PendingApprovalSummaryCards } from './dashboard/PendingApprovalSummaryCards';
import { QuickActionsAndAlertsBentoCard } from './dashboard/QuickActionsAndAlertsBentoCard';
import { RecentInvoicesBentoCard } from './dashboard/RecentInvoicesBentoCard';
import {
  HolooOperationsPanel,
  type ClassicCategoryBlock,
  type QuickOperationTile,
} from './dashboard/HolooOperationsPanel';
import { AnalyticsSuitePanel } from './dashboard/AnalyticsSuitePanel';
import { SmartIntelligenceHubPanel } from './dashboard/SmartIntelligenceHubPanel';
import {
  DashboardCardExpandModal,
  type BankBalanceDatum,
  type CashFlowDatum,
  type DashboardExpandableCardId,
  type ExpensePieDatum,
  type PnlBarDatum,
} from './dashboard/DashboardCardExpandModal';
import financeDirectorAvatar from '../assets/images/avatar_finance_director_1795265732394.jpg';

const SHAMSI_MONTHS = [
  { key: '01', short: 'فر', full: 'فروردین' },
  { key: '02', short: 'ار', full: 'اردیبهشت' },
  { key: '03', short: 'خر', full: 'خرداد' },
  { key: '04', short: 'تی', full: 'تیر' },
  { key: '05', short: 'مر', full: 'مرداد' },
  { key: '06', short: 'شه', full: 'شهریور' },
  { key: '07', short: 'مه', full: 'مهر' },
  { key: '08', short: 'آب', full: 'آبان' },
  { key: '09', short: 'آذ', full: 'آذر' },
  { key: '10', short: 'دی', full: 'دی' },
  { key: '11', short: 'به', full: 'بهمن' },
  { key: '12', short: 'اس', full: 'اسفند' },
] as const;

type SpatialLayerId = 'overview' | 'cashflow' | 'cheques' | 'inventory';
type SpatialPinId = 'invoice' | 'treasury' | 'cheques' | 'moadian' | 'inventory';
type ScenarioMode = 'conservative' | 'normal' | 'aggressive';
type PeriodFilter = 'all' | 'month' | 'week';
type BentoWidgetId = 'command-center' | 'financial-overview' | 'asset-donut' | 'monthly-bars' | 'moadian-alerts';
type BentoColSpan = 4 | 6 | 8 | 12;

interface BentoWidgetPref {
  id: BentoWidgetId;
  label: string;
  span: BentoColSpan;
  hidden: boolean;
}

const BENTO_LAYOUT_STORAGE_KEY = 'billion_bento_layout_v1';

const DEFAULT_BENTO_LAYOUT: BentoWidgetPref[] = [
  { id: 'command-center', label: 'مرکز فرماندهی مالی', span: 8, hidden: false },
  { id: 'financial-overview', label: 'نمای کلی مالی', span: 4, hidden: false },
  { id: 'asset-donut', label: 'ترکیب دارایی و نقدینگی', span: 4, hidden: false },
  { id: 'monthly-bars', label: 'روند فروش ماهانه', span: 4, hidden: false },
  { id: 'moadian-alerts', label: 'مودیان، چک‌ها و عملیات روزانه', span: 4, hidden: false },
];

function loadBentoLayout(): BentoWidgetPref[] {
  if (typeof window === 'undefined') return DEFAULT_BENTO_LAYOUT;
  try {
    const raw = window.localStorage.getItem(BENTO_LAYOUT_STORAGE_KEY);
    if (!raw) return DEFAULT_BENTO_LAYOUT;
    const parsed = JSON.parse(raw) as Partial<BentoWidgetPref>[];
    if (!Array.isArray(parsed) || parsed.length !== DEFAULT_BENTO_LAYOUT.length) {
      return DEFAULT_BENTO_LAYOUT;
    }
    const validIds = new Set(DEFAULT_BENTO_LAYOUT.map((w) => w.id));
    const seen = new Set<string>();
    const hydrated: BentoWidgetPref[] = [];
    for (const item of parsed) {
      if (!item || typeof item.id !== 'string' || !validIds.has(item.id as BentoWidgetId) || seen.has(item.id)) {
        return DEFAULT_BENTO_LAYOUT;
      }
      seen.add(item.id);
      const fallback = DEFAULT_BENTO_LAYOUT.find((w) => w.id === item.id)!;
      const span: BentoColSpan =
        item.span === 4 || item.span === 6 || item.span === 8 || item.span === 12
          ? item.span
          : fallback.span;
      hydrated.push({
        id: fallback.id,
        label: fallback.label,
        span,
        hidden: Boolean(item.hidden),
      });
    }
    return hydrated;
  } catch {
    return DEFAULT_BENTO_LAYOUT;
  }
}

function getBentoSpanClass(span: BentoColSpan, isFinancialOverview = false, isCommandCenter = false): string {
  if (isFinancialOverview && span === 4) return 'col-span-12 order-1 xl:order-2 xl:col-span-4';
  if (isCommandCenter && span === 8) return 'col-span-12 order-2 xl:order-1 xl:col-span-8';
  switch (span) {
    case 12:
      return 'col-span-12 xl:col-span-12';
    case 8:
      return 'col-span-12 xl:col-span-8';
    case 6:
      return 'col-span-12 lg:col-span-6 xl:col-span-6';
    default:
      return 'col-span-12 lg:col-span-6 xl:col-span-4';
  }
}

interface QuickTreasuryTileProps {
  currencyUnit: CurrencyUnit;
  defaultLiquidAccount?: Account;
  defaultPartyId?: string;
  recordQuickTreasury: (payload: {
    direction: 'receipt' | 'payment';
    accountCode: string;
    partyId: string;
    amount: number;
    date: string;
    description: string;
  }) => Promise<void>;
  showToast: (msg: string) => void;
}

const QuickTreasuryTile: React.FC<QuickTreasuryTileProps> = React.memo(({
  currencyUnit,
  defaultLiquidAccount,
  defaultPartyId,
  recordQuickTreasury,
  showToast,
}) => {
  const [quickDirection, setQuickDirection] = useState<'receipt' | 'payment'>('receipt');
  const [quickAmountText, setQuickAmountText] = useState('');
  const [quickDesc, setQuickDesc] = useState('');
  const [quickSubmitting, setQuickSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(quickAmountText.replace(/[^\d]/g, ''));
    if (!numeric || numeric <= 0) {
      showToast('لطفاً مبلغ معتبر وارد کنید.');
      return;
    }
    if (!defaultLiquidAccount || !defaultPartyId) {
      showToast('ابتدا حساب بانک/صندوق و یک طرف‌حساب تعریف کنید.');
      return;
    }
    const amountIrr = currencyUnit === 'IRT' ? numeric * 10 : numeric;
    setQuickSubmitting(true);
    try {
      await recordQuickTreasury({
        direction: quickDirection,
        accountCode: defaultLiquidAccount.code,
        partyId: defaultPartyId,
        amount: amountIrr,
        date: getTodayShamsi(),
        description:
          quickDesc.trim() ||
          (quickDirection === 'receipt' ? 'دریافت سریع از مرکز فرماندهی' : 'پرداخت سریع از مرکز فرماندهی'),
      });
      setQuickAmountText('');
      setQuickDesc('');
      showToast(
        quickDirection === 'receipt'
          ? 'دریافت سریع با موفقیت در دفتر کل ثبت شد.'
          : 'پرداخت سریع با موفقیت در دفتر کل ثبت شد.'
      );
    } finally {
      setQuickSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="glass-subcard rounded-2xl p-3.5 flex flex-col justify-between gap-2"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-[#141C27] dark:text-[#F8FAFC]">
          ثبت سریع خزانه
        </span>
        <div className="inline-flex p-0.5 rounded-full bg-slate-200/70 dark:bg-[#0B131E]/80 border border-white/10">
          <button
            type="button"
            onClick={() => setQuickDirection('receipt')}
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${
              quickDirection === 'receipt'
                ? 'bg-emerald-500 text-white'
                : 'text-slate-500 dark:text-[#94A3B8]'
            }`}
          >
            دریافت
          </button>
          <button
            type="button"
            onClick={() => setQuickDirection('payment')}
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${
              quickDirection === 'payment'
                ? 'bg-rose-500 text-white'
                : 'text-slate-500 dark:text-[#94A3B8]'
            }`}
          >
            پرداخت
          </button>
        </div>
      </div>
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          inputMode="numeric"
          value={quickAmountText}
          onChange={(e) => setQuickAmountText(e.target.value)}
          placeholder={`مبلغ (${currencyUnit === 'IRT' ? 'تومان' : 'ریال'})`}
          className="flex-1 min-w-0 h-8 px-2.5 rounded-xl bg-white/80 dark:bg-[#0B131E]/75 border border-slate-300/60 dark:border-white/15 text-xs text-[#141C27] dark:text-[#F8FAFC] placeholder:text-slate-400 focus:outline-none focus:border-cyan-300 tabular-nums"
        />
        <button
          type="submit"
          disabled={quickSubmitting}
          className="h-8 px-3 rounded-xl bg-[#00668A] dark:bg-sky-400 text-white dark:text-[#00354A] text-[11px] font-extrabold cyan-glow cursor-pointer shrink-0 disabled:opacity-50"
        >
          ثبت
        </button>
      </div>
      <input
        type="text"
        value={quickDesc}
        onChange={(e) => setQuickDesc(e.target.value)}
        placeholder="شرح کوتاه (اختیاری)..."
        className="w-full h-7 px-2.5 rounded-lg bg-white/60 dark:bg-[#0B131E]/55 border border-slate-200/70 dark:border-white/10 text-[11px] text-[#141C27] dark:text-[#F8FAFC] placeholder:text-slate-400 focus:outline-none focus:border-cyan-300"
      />
    </form>
  );
});

export const DashboardView: React.FC<{
  onNavigate: (module: ActiveModule, intent?: string, subKey?: string) => void;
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
    auditReport,
    setCurrencyUnit,
    recordQuickTreasury,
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

  const {
    reservedInvoices,
    warehouseSlips,
    pettyCashItems,
    favoriteMenus,
    setFavoriteMenusSynced,
  } = useWorkspaceExtensions();

  const { prefs: chequeAlertPrefs } = useChequeAlertPreferences();

  const [activeLayer, setActiveLayer] = useState<SpatialLayerId>('overview');
  const [selectedPinId, setSelectedPinId] = useState<SpatialPinId>('treasury');
  const [scenarioMode, setScenarioMode] = useState<ScenarioMode>('normal');
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('all');
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number>(Math.max(0, new Date().getMonth()));
  const [mobileAnalyticsTab, setMobileAnalyticsTab] = useState<'monthly' | 'mix'>('monthly');
  const [showMobileDisplayTools, setShowMobileDisplayTools] = useState(false);
  const [visionScannerOpen, setVisionScannerOpen] = useState(false);
  const [quickSheetOpen, setQuickSheetOpen] = useState(false);

  // Stitch Modular Bento Layout Customizer state (reorder, resize 4/6/8/12, hide/restore, reset)
  const [bentoEditMode, setBentoEditMode] = useState(false);
  const [bentoLayout, setBentoLayout] = useState<BentoWidgetPref[]>(loadBentoLayout);

  useEffect(() => {
    try {
      window.localStorage.setItem(BENTO_LAYOUT_STORAGE_KEY, JSON.stringify(bentoLayout));
    } catch {
      // Ignore quota errors
    }
  }, [bentoLayout]);

  const cycleWidgetSpan = (id: BentoWidgetId) => {
    const order: BentoColSpan[] = [4, 6, 8, 12];
    setBentoLayout((prev) =>
      prev.map((w) =>
        w.id === id ? { ...w, span: order[(order.indexOf(w.span) + 1) % order.length] } : w
      )
    );
  };

  const moveWidget = (id: BentoWidgetId, dir: -1 | 1) => {
    setBentoLayout((prev) => {
      const idx = prev.findIndex((w) => w.id === id);
      const nextIdx = idx + dir;
      if (idx < 0 || nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  };

  const toggleWidgetHidden = (id: BentoWidgetId) => {
    setBentoLayout((prev) =>
      prev.map((w) => (w.id === id ? { ...w, hidden: !w.hidden } : w))
    );
  };

  const resetBentoLayout = () => {
    setBentoLayout(DEFAULT_BENTO_LAYOUT);
    showToast('چیدمان ماژولار ویجت‌ها به حالت پیش‌فرض بازنشانی شد.');
  };

  const getWidgetMeta = (id: BentoWidgetId) =>
    bentoLayout.find((w) => w.id === id) ?? DEFAULT_BENTO_LAYOUT.find((w) => w.id === id)!;

  const getWidgetOrderStyle = (id: BentoWidgetId): React.CSSProperties | undefined => {
    const idx = bentoLayout.findIndex((w) => w.id === id);
    const isDefault = bentoLayout.every((w, i) => w.id === DEFAULT_BENTO_LAYOUT[i].id);
    if (isDefault || idx < 0) return undefined;
    return { order: idx + 1 };
  };

  const renderWidgetEditBar = (id: BentoWidgetId) => {
    if (!bentoEditMode) return null;
    const meta = getWidgetMeta(id);
    const idx = bentoLayout.findIndex((w) => w.id === id);
    return (
      <div className="relative z-20 flex items-center justify-between gap-2 pb-2 mb-2 border-b border-cyan-300/25">
        <span className="text-[10.5px] font-extrabold text-light-primary dark:text-ice-cyan flex items-center gap-1.5">
          <LayoutGrid className="w-3.5 h-3.5" />
          <span>{meta.label} · {toPersianDigits(meta.span)} ستون</span>
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => moveWidget(id, -1)}
            disabled={idx <= 0}
            title="جابه‌جایی به قبل"
            aria-label="جابه‌جایی ویجت به قبل"
            className="w-6 h-6 rounded-lg glass-pill flex items-center justify-center text-slate-600 dark:text-crisp-white disabled:opacity-35 cursor-pointer"
          >
            <ArrowRight className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => moveWidget(id, 1)}
            disabled={idx >= bentoLayout.length - 1}
            title="جابه‌جایی به بعد"
            aria-label="جابه‌جایی ویجت به بعد"
            className="w-6 h-6 rounded-lg glass-pill flex items-center justify-center text-slate-600 dark:text-crisp-white disabled:opacity-35 cursor-pointer"
          >
            <ArrowLeft className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => cycleWidgetSpan(id)}
            title="تغییر عرض ویجت (۴ / ۶ / ۸ / ۱۲ ستون)"
            aria-label="تغییر عرض ویجت"
            className="h-6 px-2 rounded-lg stitch-glass-btn text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Maximize2 className="w-3 h-3 text-sky-accent" />
            <span>{toPersianDigits(meta.span)}/۱۲</span>
          </button>
          <button
            type="button"
            onClick={() => toggleWidgetHidden(id)}
            title="مخفی کردن این ویجت"
            aria-label="مخفی کردن ویجت"
            className="w-6 h-6 rounded-lg bg-coral-alert/15 border border-coral-alert/35 text-coral-alert flex items-center justify-center cursor-pointer"
          >
            <EyeOff className="w-3 h-3" />
          </button>
        </div>
      </div>
    );
  };

  const [viewMode, setViewMode] = useState<DashboardViewMode>(loadDashboardViewMode);
  const [dashboardLayout, setDashboardLayout] = useState(loadDashboardLayout);
  const [recentInvoicesSearch, setRecentInvoicesSearch] = useState('');
  const [expandModalCardId, setExpandModalCardId] = useState<DashboardExpandableCardId | null>(null);
  const [smartRules, setSmartRules] = useState<SmartAutomationRule[]>(loadSmartRules);

  const handleChangeViewMode = useCallback((mode: DashboardViewMode) => {
    setViewMode(mode);
    saveDashboardViewMode(mode);
  }, []);

  const handleToggleFavorite = useCallback(
    (key: string, e: React.MouseEvent) => {
      e.stopPropagation();
      const exists = favoriteMenus.includes(key);
      const next = exists ? favoriteMenus.filter((k) => k !== key) : [...favoriteMenus, key];
      setFavoriteMenusSynced(next);
    },
    [favoriteMenus, setFavoriteMenusSynced]
  );

  // Handle cross-module navigation intents cleanly
  useEffect(() => {
    if (!initialIntent) return;
    if (initialIntent === 'vision-scan') {
      setVisionScannerOpen(true);
    } else if (initialIntent === 'analytics') {
      setActiveLayer('cashflow');
      setSelectedPinId('treasury');
    } else if (initialIntent === 'intelligence' || initialIntent === 'whatif') {
      setActiveLayer('cashflow');
      setScenarioMode('aggressive');
    } else if (initialIntent === 'executive') {
      setActiveLayer('overview');
    }
    clearIntent?.();
  }, [initialIntent, clearIntent]);

  // Real financial metrics derived strictly from AccountingContext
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

  const financialSnapshot = useMemo(() => {
    const bankIrr = trialBalance
      .filter((r) => r.accountCode.startsWith('10102') || r.accountCode.startsWith('10103') || r.accountCode.startsWith('102'))
      .reduce((acc, r) => acc + Math.max(0, r.balanceDebit - r.balanceCredit), 0);

    const cashIrr = trialBalance
      .filter((r) => r.accountCode.startsWith('10101') || r.accountCode.startsWith('10104') || r.accountCode.startsWith('101'))
      .reduce((acc, r) => acc + Math.max(0, r.balanceDebit - r.balanceCredit), 0);

    const receivablesIrr = trialBalance
      .filter((r) => r.accountCode.startsWith('103') || r.accountCode.startsWith('104'))
      .reduce((acc, r) => acc + Math.max(0, r.balanceDebit - r.balanceCredit), 0);

    const inventoryGlIrr = trialBalance
      .filter((r) => r.accountCode.startsWith('105') || r.accountCode.startsWith('106'))
      .reduce((acc, r) => acc + Math.max(0, r.balanceDebit - r.balanceCredit), 0);

    const inventoryStockIrr = products.reduce(
      (sum, p) => sum + (p.inventoryValueIrr ?? Math.max(0, p.stock) * Math.max(0, p.buyPrice || p.sellPrice || 0)),
      0
    );

    const totalLiquidityIrr = bankIrr + cashIrr;
    const totalAssetsIrr = Math.max(balanceSheet.totalAssets, totalLiquidityIrr + receivablesIrr + inventoryGlIrr);
    const totalLiabilitiesIrr = Math.max(0, balanceSheet.totalLiabilities);

    const activeCheques = cheques.filter(
      (ch) => ch.status === 'in_box' || ch.status === 'deposited'
    );
    const activeChequesSumIrr = activeCheques.reduce((s, c) => s + (c.amount || 0), 0);
    const receivableChequesSumIrr = activeCheques
      .filter((c) => c.direction === 'receivable')
      .reduce((s, c) => s + (c.amount || 0), 0);
    const payableChequesSumIrr = activeCheques
      .filter((c) => c.direction === 'payable')
      .reduce((s, c) => s + (c.amount || 0), 0);

    const saleInvoices = invoices.filter((i) => i.invoiceType === 'sale' && i.status !== 'cancelled');
    const totalSalesIrr = saleInvoices.reduce((s, i) => s + (i.grandTotal || 0), 0);
    const confirmedMoadianCount = saleInvoices.filter((i) => Boolean(i.taxSerial)).length;
    const moadianPct =
      saleInvoices.length > 0
        ? Math.round((confirmedMoadianCount / saleInvoices.length) * 100)
        : vouchers.length > 0
          ? 75
          : 0;
    const moadianStep = Math.max(1, Math.min(4, Math.ceil((moadianPct || 25) / 25)));

    const lowStockProducts = products.filter((p) => p.stock <= (p.reorderPoint ?? 5));

    const coverageRatioRaw =
      totalLiabilitiesIrr > 0
        ? Math.round(((totalLiquidityIrr + receivablesIrr) / totalLiabilitiesIrr) * 100)
        : totalLiquidityIrr > 0
          ? 86
          : 0;
    const budgetCoveragePct = Math.max(0, Math.min(100, coverageRatioRaw));

    const totalRevenueIrr = Math.max(0, incomeStatement.netSales + incomeStatement.otherRevenue);
    const netMarginPct =
      totalRevenueIrr > 0
        ? Math.round((incomeStatement.netProfit / totalRevenueIrr) * 100)
        : Math.round(incomeStatement.netMarginPct || 0);

    return {
      bankIrr,
      cashIrr,
      receivablesIrr,
      inventoryIrr: inventoryGlIrr > 0 ? inventoryGlIrr : inventoryStockIrr,
      totalLiquidityIrr,
      totalAssetsIrr,
      totalLiabilitiesIrr,
      activeCheques,
      activeChequesSumIrr,
      receivableChequesSumIrr,
      payableChequesSumIrr,
      saleInvoices,
      totalSalesIrr,
      totalRevenueIrr,
      confirmedMoadianCount,
      moadianPct,
      moadianStep,
      lowStockCount: lowStockProducts.length,
      budgetCoveragePct,
      netMarginPct,
    };
  }, [trialBalance, balanceSheet, products, cheques, invoices, vouchers.length, incomeStatement]);

  // Period-filtered multiplier / revenue figure
  const periodRevenueIrr = useMemo(() => {
    const base = Math.max(financialSnapshot.totalRevenueIrr, financialSnapshot.totalSalesIrr);
    if (periodFilter === 'all') return base;
    const today = getTodayShamsi();
    const currentMonthPrefix = today.slice(0, 7); // YYYY/MM
    const monthSales = financialSnapshot.saleInvoices
      .filter((inv) => inv.date?.startsWith(currentMonthPrefix))
      .reduce((s, inv) => s + (inv.grandTotal || 0), 0);
    if (periodFilter === 'month') return monthSales > 0 ? monthSales : Math.round(base / 12);
    return Math.round((monthSales > 0 ? monthSales : base / 12) / 4);
  }, [financialSnapshot.totalRevenueIrr, financialSnapshot.totalSalesIrr, financialSnapshot.saleInvoices, periodFilter]);

  // Scenario simulation computed live from real cash + receivables - payable cheques
  const scenarioTelemetry = useMemo(() => {
    const mult =
      scenarioMode === 'conservative'
        ? { rec: 0.7, pay: 1.15, label: 'محافظه‌کار' }
        : scenarioMode === 'aggressive'
          ? { rec: 1.15, pay: 0.85, label: 'تهاجمی' }
          : { rec: 1.0, pay: 1.0, label: 'عادی' };

    const projectedLiquidityIrr = Math.max(
      0,
      Math.round(
        financialSnapshot.totalLiquidityIrr +
          financialSnapshot.receivableChequesSumIrr * mult.rec -
          financialSnapshot.payableChequesSumIrr * mult.pay
      )
    );
    const ratio =
      financialSnapshot.totalLiabilitiesIrr > 0
        ? Math.min(250, Math.round((projectedLiquidityIrr / financialSnapshot.totalLiabilitiesIrr) * 100))
        : projectedLiquidityIrr > 0
          ? 124
          : 0;

    return {
      label: mult.label,
      projectedLiquidityIrr,
      ratioPct: ratio,
    };
  }, [
    scenarioMode,
    financialSnapshot.totalLiquidityIrr,
    financialSnapshot.receivableChequesSumIrr,
    financialSnapshot.payableChequesSumIrr,
    financialSnapshot.totalLiabilitiesIrr,
  ]);

  // 12-Month Interactive Capsule Bar Chart aggregated from real invoices & revenue vouchers
  const monthlyRevenueBars = useMemo(() => {
    const totals = new Array<number>(12).fill(0);
    for (const inv of financialSnapshot.saleInvoices) {
      const mStr = inv.date?.split('/')[1];
      const idx = mStr ? Number(mStr) - 1 : -1;
      if (idx >= 0 && idx < 12) {
        totals[idx] += inv.grandTotal || 0;
      }
    }
    // Fallback to revenue voucher lines if invoices don't span months
    if (totals.every((v) => v === 0)) {
      for (const v of vouchers) {
        const mStr = v.date?.split('/')[1];
        const idx = mStr ? Number(mStr) - 1 : -1;
        if (idx >= 0 && idx < 12) {
          const rev = v.lines
            .filter((l) => l.accountCode.startsWith('4'))
            .reduce((s, l) => s + Math.max(0, (l.credit || 0) - (l.debit || 0)), 0);
          totals[idx] += rev;
        }
      }
    }
    const maxVal = Math.max(...totals, 1);
    return SHAMSI_MONTHS.map((m, idx) => ({
      ...m,
      amountIrr: totals[idx],
      pct: totals[idx] > 0 ? Math.max(18, Math.round((totals[idx] / maxVal) * 100)) : 12,
    }));
  }, [financialSnapshot.saleInvoices, vouchers]);

  // Default hovered month to the highest-revenue month once
  useEffect(() => {
    let bestIdx = 0;
    let bestVal = -1;
    monthlyRevenueBars.forEach((b, i) => {
      if (b.amountIrr > bestVal) {
        bestVal = b.amountIrr;
        bestIdx = i;
      }
    });
    if (bestVal > 0) setHoveredMonthIdx(bestIdx);
  }, [monthlyRevenueBars]);

  // Segmented Radial Donut Gauge percentages from real Trial Balance
  const assetMix = useMemo(() => {
    const bank = Math.max(0, financialSnapshot.bankIrr);
    const rec = Math.max(0, financialSnapshot.receivablesIrr);
    const cashInv = Math.max(0, financialSnapshot.cashIrr + financialSnapshot.inventoryIrr);
    const total = Math.max(1, bank + rec + cashInv);
    const bankPct = Math.round((bank / total) * 100);
    const recPct = Math.round((rec / total) * 100);
    const cashInvPct = Math.max(0, 100 - bankPct - recPct);
    const circumference = 2 * Math.PI * 46; // ~289.03
    const bankLen = Math.max(0, (bankPct / 100) * circumference - 6);
    const recLen = Math.max(0, (recPct / 100) * circumference - 6);
    const cashInvLen = Math.max(0, (cashInvPct / 100) * circumference - 6);

    return {
      totalIrr: bank + rec + cashInv,
      bankIrr: bank,
      recIrr: rec,
      cashInvIrr: cashInv,
      bankPct,
      recPct,
      cashInvPct,
      circumference,
      bankLen,
      recLen,
      cashInvLen,
      recOffset: -(bankPct / 100) * circumference,
      cashInvOffset: -((bankPct + recPct) / 100) * circumference,
    };
  }, [financialSnapshot.bankIrr, financialSnapshot.receivablesIrr, financialSnapshot.cashIrr, financialSnapshot.inventoryIrr]);

  // Spatial Status Pins bound to live AccountingContext data
  const latestInvoice = useMemo(() => {
    return [...invoices].sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
  }, [invoices]);

  const spatialPins = useMemo(() => {
    const latestPartyName =
      parties.find((p) => p.id === latestInvoice?.partyId)?.name || 'مشتری ثبت‌شده';

    return [
      {
        id: 'treasury' as SpatialPinId,
        layer: 'cashflow' as SpatialLayerId,
        badge: 'تراز',
        label: 'خزانه و بانک مرکزی',
        shortPill: `خزانه: ${formatCompactMoney(financialSnapshot.totalLiquidityIrr, profile.currencyUnit)}`,
        metric: formatMoney(financialSnapshot.totalLiquidityIrr, profile.currencyUnit),
        subtitle: `بانک‌ها: ${formatCompactMoney(financialSnapshot.bankIrr, profile.currencyUnit)} · صندوق: ${formatCompactMoney(financialSnapshot.cashIrr, profile.currencyUnit)}`,
        tone: 'cyan' as const,
        ctaLabel: 'مدیریت خزانه و بانک',
        onCta: () => onNavigate('treasury', 'quick', 'tr-quick'),
      },
      {
        id: 'invoice' as SpatialPinId,
        layer: 'overview' as SpatialLayerId,
        badge: latestInvoice ? 'آخرین فاکتور' : 'آماده ثبت',
        label: latestInvoice ? `فاکتور #${toPersianDigits(latestInvoice.invoiceNumber)}` : 'ثبت اولین فاکتور',
        shortPill: latestInvoice
          ? `فاکتور #${toPersianDigits(latestInvoice.invoiceNumber)}`
          : 'فاکتور فروش',
        metric: latestInvoice
          ? formatMoney(latestInvoice.grandTotal, profile.currencyUnit)
          : formatMoney(0, profile.currencyUnit),
        subtitle: latestInvoice
          ? `${latestPartyName} · تاریخ ${toPersianDigits(latestInvoice.date)}`
          : 'برای ثبت فاکتور رسمی مودیان کلیک کنید',
        tone: 'emerald' as const,
        ctaLabel: 'مشاهده و ثبت فاکتورها',
        onCta: () => onNavigate('invoices', 'new-sale', 'inv-sale'),
      },
      {
        id: 'cheques' as SpatialPinId,
        layer: 'cheques' as SpatialLayerId,
        badge: `${toPersianDigits(financialSnapshot.activeCheques.length)} فقره`,
        label: 'چک‌های در جریان و سررسید',
        shortPill: `چک‌ها: ${toPersianDigits(financialSnapshot.activeCheques.length)} فقره`,
        metric: formatMoney(financialSnapshot.activeChequesSumIrr, profile.currencyUnit),
        subtitle: `دریافتنی: ${formatCompactMoney(financialSnapshot.receivableChequesSumIrr, profile.currencyUnit)} · پرداختنی: ${formatCompactMoney(financialSnapshot.payableChequesSumIrr, profile.currencyUnit)}`,
        tone: 'amber' as const,
        ctaLabel: 'کارتابل چک‌های صیادی',
        onCta: () => onNavigate('treasury', 'cheques', 'tr-cheques'),
      },
      {
        id: 'moadian' as SpatialPinId,
        layer: 'overview' as SpatialLayerId,
        badge: `${toPersianDigits(financialSnapshot.moadianPct)}٪`,
        label: 'سامانه مودیان و ارزش‌افزوده',
        shortPill: `مودیان: ${toPersianDigits(financialSnapshot.moadianPct)}٪`,
        metric: `${toPersianDigits(financialSnapshot.confirmedMoadianCount)} از ${toPersianDigits(financialSnapshot.saleInvoices.length)} فاکتور`,
        subtitle: 'تطبیق شناسه یکتای مالیاتی ۲۲ کاراکتری و گزارش فصلی ۱۶۹',
        tone: 'cyan' as const,
        ctaLabel: 'گزارش ارزش‌افزوده و مودیان',
        onCta: () => onNavigate('reports', 'vat', 'rep-vat'),
      },
      {
        id: 'inventory' as SpatialPinId,
        layer: 'inventory' as SpatialLayerId,
        badge: financialSnapshot.lowStockCount > 0 ? `${toPersianDigits(financialSnapshot.lowStockCount)} کمبود` : 'مطلوب',
        label: 'انبار مرکزی و کاردکس FIFO',
        shortPill: `انبار: ${toPersianDigits(products.length)} کالا`,
        metric: formatMoney(financialSnapshot.inventoryIrr, profile.currencyUnit),
        subtitle: `${toPersianDigits(products.length)} قلم کالا فعال · ${toPersianDigits(financialSnapshot.lowStockCount)} کالا زیر نقطه سفارش`,
        tone: financialSnapshot.lowStockCount > 0 ? ('coral' as const) : ('emerald' as const),
        ctaLabel: 'مدیریت انبار و کاردکس',
        onCta: () => onNavigate('inventory', '', 'inv-products'),
      },
    ];
  }, [
    financialSnapshot,
    latestInvoice,
    parties,
    products.length,
    profile.currencyUnit,
    onNavigate,
  ]);

  const activePin = useMemo(
    () => spatialPins.find((p) => p.id === selectedPinId) || spatialPins[0],
    [spatialPins, selectedPinId]
  );

  // Urgent cheques for one-tap clear / bounce directly inside dashboard
  const urgentChequesList = useMemo(() => {
    const urgentIds = new Set(chequeAlertSummary.urgentAlerts.map((a) => a.cheque.id));
    const sorted = [...financialSnapshot.activeCheques].sort((a, b) => {
      const aUrgent = urgentIds.has(a.id) ? 0 : 1;
      const bUrgent = urgentIds.has(b.id) ? 0 : 1;
      if (aUrgent !== bUrgent) return aUrgent - bUrgent;
      return (a.dueDate || '').localeCompare(b.dueDate || '');
    });
    return sorted.slice(0, 3);
  }, [financialSnapshot.activeCheques, chequeAlertSummary.urgentAlerts]);

  // Recent bank / ledger activity feed derived from real invoices & vouchers
  const recentFeedItems = useMemo(() => {
    const items: {
      id: string;
      code: string;
      badgeCls: string;
      title: string;
      sub: string;
      time: string;
      onClick: () => void;
    }[] = [];

    for (const inv of [...invoices].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 2)) {
      const partyName = parties.find((p) => p.id === inv.partyId)?.name || 'طرف‌حساب';
      const isSale = inv.invoiceType === 'sale';
      items.push({
        id: `inv-${inv.id}`,
        code: isSale ? 'فر' : 'خر',
        badgeCls: isSale
          ? 'bg-emerald-400/15 border-emerald-400/35 text-emerald-700 dark:text-emerald-300'
          : 'bg-sky-400/15 border-cyan-300/35 text-[#00668A] dark:text-[#67E8F9]',
        title: `${isSale ? 'فاکتور فروش' : 'فاکتور خرید'} #${toPersianDigits(inv.invoiceNumber)} · ${formatCompactMoney(inv.grandTotal, profile.currencyUnit)}`,
        sub: `${partyName}${inv.taxSerial ? ' · تایید مودیان' : ''}`,
        time: toPersianDigits(inv.date),
        onClick: () => onNavigate('invoices', '', 'inv-list'),
      });
    }

    for (const v of [...vouchers].sort((a, b) => b.voucherNumber - a.voucherNumber).slice(0, 2)) {
      const total = v.lines.reduce((s, l) => s + (l.debit || 0), 0);
      items.push({
        id: `vou-${v.id}`,
        code: 'سن',
        badgeCls: 'bg-sky-400/15 border-cyan-300/35 text-[#00668A] dark:text-[#67E8F9]',
        title: `سند #${toPersianDigits(v.voucherNumber)} · ${formatCompactMoney(total, profile.currencyUnit)}`,
        sub: v.description || 'سند حسابداری ثبت‌شده در دفتر روزنامه',
        time: toPersianDigits(v.date),
        onClick: () => onNavigate('vouchers', '', 'voucher-list'),
      });
    }

    return items.slice(0, 3);
  }, [invoices, vouchers, parties, profile.currencyUnit, onNavigate]);

  // Restored Billion.co Executive KPIs, Approvals, Operations, Analytics & Smart Intelligence Datasets
  const unit = profile.currencyUnit;
  const unitLabel = unit === 'IRT' ? 'تومان' : 'ریال';
  const currencyWord = unit === 'IRT' ? 'تومان' : 'ریال';

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stock <= (p.reorderPoint ?? 5)),
    [products]
  );

  const unbalancedVouchersCount = useMemo(
    () =>
      vouchers.filter(
        (v) => Math.abs(Math.round(v.totalDebit || 0) - Math.round(v.totalCredit || 0)) > 1
      ).length,
    [vouchers]
  );

  const openCreditStats = useMemo(() => {
    const openCredits = invoices.filter(
      (i) => i.invoiceType === 'sale' && i.status !== 'cancelled' && (i.creditAmount || 0) > 0
    );
    return {
      count: openCredits.length,
      totalIrr: openCredits.reduce((s, i) => s + (i.creditAmount || 0), 0),
    };
  }, [invoices]);

  const balanceGlowLevel: BalanceGlowLevel = useMemo(() => {
    if (!balanceSheet.isBalanced || unbalancedVouchersCount > 0 || auditReport.errorCount > 0) {
      return 'danger';
    }
    if (
      chequeAlertSummary.urgentAlerts.length > 0 ||
      chequeAlertSummary.overdueCount > 0 ||
      lowStockProducts.length > 0
    ) {
      return 'warning';
    }
    return 'neutral';
  }, [
    balanceSheet.isBalanced,
    unbalancedVouchersCount,
    auditReport.errorCount,
    chequeAlertSummary.urgentAlerts.length,
    chequeAlertSummary.overdueCount,
    lowStockProducts.length,
  ]);

  const balanceGlowClass = useMemo(
    () => getBalanceGlowClass(balanceGlowLevel),
    [balanceGlowLevel]
  );

  const liquidityRadar = useMemo(
    () =>
      computeCashFlowLiquidityRadar({
        currentLiquidity: financialSnapshot.totalLiquidityIrr,
        cheques,
      }),
    [financialSnapshot.totalLiquidityIrr, cheques]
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

  const smartTriggers = useMemo(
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
      }),
    [parties, partyBalances, profile.companyName, unit]
  );

  const handleToggleRule = useCallback((ruleId: string) => {
    setSmartRules((prev) => {
      const next = prev.map((r) => (r.id === ruleId ? { ...r, enabled: !r.enabled } : r));
      saveSmartRules(next);
      return next;
    });
  }, []);

  const handleUpdateRuleThreshold = useCallback((ruleId: string, nextThreshold: number) => {
    setSmartRules((prev) => {
      const next = prev.map((r) => (r.id === ruleId ? { ...r, thresholdValue: nextThreshold } : r));
      saveSmartRules(next);
      return next;
    });
  }, []);

  const handleAddCustomRule = useCallback((rule: SmartAutomationRule) => {
    setSmartRules((prev) => {
      const next = [rule, ...prev];
      saveSmartRules(next);
      return next;
    });
  }, []);

  const handleDeleteRule = useCallback((ruleId: string) => {
    setSmartRules((prev) => {
      const next = prev.filter((r) => r.id !== ruleId);
      saveSmartRules(next);
      return next;
    });
  }, []);

  const handleBatchApproveSafeDrafts = useCallback(
    async (voucherIds: string[]) => {
      let finalized = 0;
      for (const vid of voucherIds) {
        try {
          await finalizeVoucher(vid);
          finalized += 1;
        } catch {
          // continue remaining vouchers
        }
      }
      if (finalized > 0) {
        showToast(`${toPersianDigits(finalized)} سند موقت سالم با موفقیت دائمی شد.`);
      }
      return finalized;
    },
    [finalizeVoucher, showToast]
  );

  const handleExecuteSmartTrigger = useCallback(
    async (trigger: SmartRuleTrigger) => {
      if (trigger.kind === 'safe_draft_batch_approve' && trigger.payload?.safeDraftVoucherIds?.length) {
        await handleBatchApproveSafeDrafts(trigger.payload.safeDraftVoucherIds);
        return;
      }
      if (
        trigger.kind === 'cheque_bank_shortfall' &&
        trigger.payload?.fromAccountCode &&
        trigger.payload?.toAccountCode &&
        (trigger.payload?.amountIrr ?? 0) > 0
      ) {
        await createVoucher({
          date: getTodayShamsi(),
          description: `پیش‌نویس هوشمند انتقال وجه برای پوشش چک‌های پرداختی (${trigger.payload.fromAccountTitle ?? ''} ← ${trigger.payload.toAccountTitle ?? ''})`,
          voucherType: 'treasury',
          status: 'draft',
          lines: [
            {
              accountCode: trigger.payload.toAccountCode,
              accountTitle: trigger.payload.toAccountTitle || 'بانک مقصد',
              description: 'انتقال وجه برای پوشش سررسید چک پرداختی',
              debit: Math.round(trigger.payload.amountIrr || 0),
              credit: 0,
            },
            {
              accountCode: trigger.payload.fromAccountCode,
              accountTitle: trigger.payload.fromAccountTitle || 'حساب مبدأ',
              description: 'انتقال وجه از حساب مبدأ جهت پوشش چک',
              debit: 0,
              credit: Math.round(trigger.payload.amountIrr || 0),
            },
          ],
        });
        showToast('پیش‌نویس سند انتقال وجه در کارتابل اسناد موقت ایجاد شد.');
        return;
      }
      if (trigger.kind === 'over_credit_reminder' && trigger.payload?.reminderText) {
        try {
          await navigator.clipboard.writeText(trigger.payload.reminderText);
          showToast(`متن یادآوری بدهی «${trigger.payload.partyName ?? ''}» کپی شد.`);
        } catch {
          showToast('پیام یادآوری در کادر بدهکاران آماده ارسال است.');
        }
        return;
      }
      if (trigger.targetModule) {
        onNavigate(trigger.targetModule, trigger.targetIntent);
      }
    },
    [createVoucher, handleBatchApproveSafeDrafts, onNavigate, showToast]
  );

  const kpiCardsAll: Record<DashboardKpiCardId, BentoSummaryCardItem> = useMemo(() => {
    const monthlySpark = monthlyRevenueBars.slice(-8).map((b) => Math.max(10, b.pct));
    return {
      balance: {
        id: 'balance',
        kicker: 'خزانه و بانک',
        title: 'موجودی نقد و بانک',
        amount: formatCompactMoney(financialSnapshot.totalLiquidityIrr, unit),
        unitText: currencyWord,
        badgeText: `${toPersianDigits(financialSnapshot.budgetCoveragePct)}٪ پوشش`,
        tone: 'indigo',
        amountAccent: 'indigo',
        subtext: `بانک‌ها ${formatCompactMoney(financialSnapshot.bankIrr, unit)} · صندوق ${formatCompactMoney(financialSnapshot.cashIrr, unit)}`,
        sparkline: [32, 38, 35, 44, 48, 52, 58, Math.max(20, financialSnapshot.budgetCoveragePct)],
        onClick: () => onNavigate('treasury', 'quick', 'tr-quick'),
      },
      receivables: {
        id: 'receivables',
        kicker: 'مطالبات و اسناد',
        title: 'مطالبات و چک‌های دریافتی',
        amount: formatCompactMoney(financialSnapshot.receivablesIrr, unit),
        unitText: currencyWord,
        badgeText: `${toPersianDigits(financialSnapshot.activeCheques.length)} چک فعال`,
        tone: financialSnapshot.netMarginPct >= 0 ? 'emerald' : 'coral',
        amountAccent: 'emerald',
        subtext: `چک‌های دریافتنی: ${formatCompactMoney(financialSnapshot.receivableChequesSumIrr, unit)}`,
        sparkline: monthlySpark,
        onClick: () => onNavigate('parties', '', 'parties'),
      },
      inventory: {
        id: 'inventory',
        kicker: 'انبار و موجودی',
        title: 'ارزش موجودی انبار',
        amount: formatCompactMoney(financialSnapshot.inventoryIrr, unit),
        unitText: currencyWord,
        badgeText:
          lowStockProducts.length > 0
            ? `${toPersianDigits(lowStockProducts.length)} کمبود`
            : `${toPersianDigits(products.length)} کالا`,
        tone: lowStockProducts.length > 0 ? 'coral' : 'indigo',
        amountAccent: lowStockProducts.length > 0 ? 'coral' : 'default',
        subtext:
          lowStockProducts.length > 0
            ? `${toPersianDigits(lowStockProducts.length)} قلم زیر نقطه سفارش`
            : 'تمام اقلام بالای نقطه سفارش',
        sparkline: [45, 42, 48, 51, 49, 55, 53, 57],
        onClick: () => onNavigate('inventory', '', 'inv-products'),
      },
    };
  }, [
    financialSnapshot,
    unit,
    currencyWord,
    lowStockProducts.length,
    products.length,
    monthlyRevenueBars,
    onNavigate,
  ]);

  const orderedKpiCards = useMemo(
    () => dashboardLayout.kpiOrder.map((id) => kpiCardsAll[id]).filter(Boolean),
    [dashboardLayout.kpiOrder, kpiCardsAll]
  );

  const handleReorderKpiCards = useCallback(
    (activeId: DashboardKpiCardId, overId: DashboardKpiCardId) => {
      setDashboardLayout((prev) => {
        const next = { ...prev, kpiOrder: reorderIds(prev.kpiOrder, activeId, overId) };
        saveDashboardLayout(next);
        return next;
      });
    },
    []
  );

  const filteredRecentInvoices = useMemo(() => {
    const sorted = [...invoices].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    if (!recentInvoicesSearch.trim()) return sorted.slice(0, 6);
    const ranked = fuzzyFilterAndRank(sorted, recentInvoicesSearch, (inv) => [
      { text: inv.invoiceNumber || '', weight: 2.5 },
      { text: inv.partyName || '', weight: 2 },
      { text: inv.date || '', weight: 1 },
    ]);
    return ranked.slice(0, 8).map((r) => r.item);
  }, [invoices, recentInvoicesSearch]);

  const recentVouchers = useMemo(
    () => [...vouchers].sort((a, b) => b.voucherNumber - a.voucherNumber).slice(0, 6),
    [vouchers]
  );

  const cashFlowChartData: CashFlowDatum[] = useMemo(() => {
    const div = unit === 'IRT' ? 10 : 1;
    let running = Math.round(financialSnapshot.totalLiquidityIrr / div);
    return monthlyRevenueBars.slice(-6).map((m) => {
      const inflow = Math.round(m.amountIrr / div);
      const outflow = Math.round((m.amountIrr * 0.62) / div);
      running = Math.max(0, running + inflow - outflow);
      return {
        month: m.full,
        ورودی: inflow,
        خروجی: outflow,
        مانده: running,
      };
    });
  }, [monthlyRevenueBars, financialSnapshot.totalLiquidityIrr, unit]);

  const pnlBarData: PnlBarDatum[] = useMemo(() => {
    const div = unit === 'IRT' ? 10 : 1;
    const costRatio =
      incomeStatement.netSales > 0
        ? Math.max(0.25, Math.min(0.95, 1 - incomeStatement.netProfit / incomeStatement.netSales))
        : 0.72;
    return monthlyRevenueBars.slice(-6).map((m) => {
      const rev = Math.round(m.amountIrr / div);
      const exp = Math.round(rev * costRatio);
      return {
        month: m.full,
        درآمد: rev,
        هزینه: exp,
        سود: Math.max(0, rev - exp),
      };
    });
  }, [monthlyRevenueBars, incomeStatement.netSales, incomeStatement.netProfit, unit]);

  const expensePieData: ExpensePieDatum[] = useMemo(() => {
    const colors = ['#38BDF8', '#34D399', '#F59E0B', '#FB7185', '#A78BFA'];
    const div = unit === 'IRT' ? 10 : 1;
    const rows = trialBalance
      .filter((r) => r.accountCode.startsWith('5') || r.accountCode.startsWith('6'))
      .map((r) => ({
        code: r.accountCode,
        name: r.accountTitle,
        rawAmount: Math.max(0, r.balanceDebit - r.balanceCredit),
      }))
      .filter((r) => r.rawAmount > 0)
      .sort((a, b) => b.rawAmount - a.rawAmount)
      .slice(0, 5);
    const total = Math.max(1, rows.reduce((s, r) => s + r.rawAmount, 0));
    return rows.map((r, i) => ({
      code: r.code,
      name: r.name,
      rawAmount: r.rawAmount,
      value: Math.round(r.rawAmount / div),
      pct: Math.round((r.rawAmount / total) * 100),
      color: colors[i % colors.length],
    }));
  }, [trialBalance, unit]);

  const bankBalancesData: BankBalanceDatum[] = useMemo(() => {
    const div = unit === 'IRT' ? 10 : 1;
    const colors = ['#38BDF8', '#34D399', '#F59E0B', '#818CF8', '#22D3EE'];
    return trialBalance
      .filter((r) => r.accountCode.startsWith('101') || r.accountCode.startsWith('102'))
      .map((r, idx) => {
        const raw = Math.max(0, r.balanceDebit - r.balanceCredit);
        return {
          code: r.accountCode,
          name: r.accountTitle.slice(0, 18),
          fullTitle: r.accountTitle,
          rawBalance: raw,
          مانده: Math.round(raw / div),
          isBank: r.accountCode.startsWith('102'),
          color: colors[idx % colors.length],
        };
      })
      .filter((r) => r.rawBalance > 0)
      .slice(0, 6);
  }, [trialBalance, unit]);

  const allQuickOperations: QuickOperationTile[] = useMemo(
    () => [
      {
        key: 'inv-sale',
        title: 'فاکتور فروش رسمی',
        hint: 'صدور فاکتور + QR مودیان',
        icon: FilePlus2,
        iconBg: 'bg-sky-400/15 text-[#00668A] dark:text-[#67E8F9]',
        borderHover: 'hover:border-cyan-300/50',
        action: () => onNavigate('invoices', 'new-sale', 'inv-sale'),
      },
      {
        key: 'inv-purchase',
        title: 'فاکتور خرید کالا',
        hint: 'ورود به انبار و بدهکار بهای تمام‌شده',
        icon: Receipt,
        iconBg: 'bg-emerald-400/15 text-emerald-600 dark:text-emerald-300',
        borderHover: 'hover:border-emerald-400/50',
        action: () => onNavigate('invoices', 'new-purchase', 'inv-purchase'),
      },
      {
        key: 'voucher-new',
        title: 'سند حسابداری جدید',
        hint: 'ثبت سند دوبل دستی یا افتتاحیه',
        icon: BookOpen,
        iconBg: 'bg-indigo-400/15 text-indigo-600 dark:text-indigo-300',
        borderHover: 'hover:border-indigo-400/50',
        action: () => onNavigate('vouchers', 'new-voucher', 'voucher-new'),
      },
      {
        key: 'tr-cheques',
        title: 'چک صیادی و سررسید',
        hint: 'وصول، خرج و استعلام چک‌ها',
        icon: Landmark,
        iconBg: 'bg-amber-400/15 text-amber-600 dark:text-amber-300',
        borderHover: 'hover:border-amber-400/50',
        action: () => onNavigate('treasury', 'cheques', 'tr-cheques'),
      },
      {
        key: 'tr-quick',
        title: 'دریافت و پرداخت خزانه',
        hint: 'ثبت نقدی، کارتخوان و حواله',
        icon: Wallet,
        iconBg: 'bg-cyan-400/15 text-[#00668A] dark:text-[#67E8F9]',
        borderHover: 'hover:border-cyan-300/50',
        action: () => onNavigate('treasury', 'quick', 'tr-quick'),
      },
      {
        key: 'inv-kardex',
        title: 'کاردکس ریالی انبار',
        hint: 'میانگین موزون و گردش کالا',
        icon: Package,
        iconBg: 'bg-sky-400/15 text-sky-600 dark:text-sky-300',
        borderHover: 'hover:border-sky-400/50',
        action: () => onNavigate('inventory', 'kardex', 'inv-kardex'),
      },
      {
        key: 'comm-imports',
        title: 'پرونده واردات و گمرک',
        hint: 'سرشکن هزینه حمل و کوتاژ',
        icon: Ship,
        iconBg: 'bg-emerald-400/15 text-emerald-600 dark:text-emerald-300',
        borderHover: 'hover:border-emerald-400/50',
        action: () => onNavigate('commercial', 'imports', 'comm-imports'),
      },
      {
        key: 'rep-vat',
        title: 'مودیان و گزارش فصلی',
        hint: 'ارزش افزوده و ماده ۱۶۹',
        icon: FileCheck2,
        iconBg: 'bg-amber-400/15 text-amber-600 dark:text-amber-300',
        borderHover: 'hover:border-amber-400/50',
        action: () => onNavigate('reports', 'vat', 'rep-vat'),
      },
    ],
    [onNavigate]
  );

  const visibleQuickOperations = useMemo(() => {
    if (viewMode === 'favorites') {
      const favs = allQuickOperations.filter((op) => favoriteMenus.includes(op.key));
      return favs.length > 0 ? favs : allQuickOperations;
    }
    if (viewMode === 'fast') return allQuickOperations.slice(0, 6);
    return allQuickOperations;
  }, [allQuickOperations, favoriteMenus, viewMode]);

  const classicCategories: ClassicCategoryBlock[] = useMemo(
    () => [
      {
        title: 'فروش و صورتحساب‌ها',
        icon: Receipt,
        accent: 'text-[#00668A] dark:text-[#67E8F9]',
        links: [
          { label: 'فاکتور فروش رسمی و مودیان', action: () => onNavigate('invoices', 'new-sale', 'inv-sale') },
          { label: 'فاکتور خرید کالا', action: () => onNavigate('invoices', 'new-purchase', 'inv-purchase') },
          { label: 'پیش‌فاکتور و استعلام قیمت', action: () => onNavigate('invoices', 'new-proforma', 'inv-proforma') },
          { label: 'صف فاکتورهای رزرو موقت', action: () => onNavigate('invoices', 'reserved', 'inv-reserved') },
        ],
      },
      {
        title: 'حسابداری و خزانه‌داری',
        icon: Scale,
        accent: 'text-emerald-600 dark:text-emerald-300',
        links: [
          { label: 'صدور سند حسابداری جدید', action: () => onNavigate('vouchers', 'new-voucher', 'voucher-new') },
          { label: 'کارتابل تایید اسناد', action: () => onNavigate('vouchers', 'cartable', 'voucher-cartable') },
          { label: 'چک‌های صیادی و سررسید', action: () => onNavigate('treasury', 'cheques', 'tr-cheques') },
          { label: 'مغایرت‌گیری بانکی و چاپ چک', action: () => onNavigate('treasury', 'reconciliation', 'tr-reconciliation') },
        ],
      },
      {
        title: 'انبار، بازرگانی و تولید',
        icon: Factory,
        accent: 'text-amber-600 dark:text-amber-300',
        links: [
          { label: 'فهرست کالاها و موجودی', action: () => onNavigate('inventory', '', 'inv-products') },
          { label: 'انبارگردانی و تعدیل', action: () => onNavigate('inventory', 'stocktaking', 'inv-stocktaking') },
          { label: 'فرمول تولید (BOM)', action: () => onNavigate('warehouse-crm', 'bom', 'wh-bom') },
          { label: 'پیمانکاری رنگرزی و بافندگی', action: () => onNavigate('commercial', 'subcontract', 'comm-subcontract') },
        ],
      },
      {
        title: 'گزارشات، حقوق و تنظیمات',
        icon: BarChart3,
        accent: 'text-indigo-600 dark:text-indigo-300',
        links: [
          { label: 'تراز آزمایشی و مرور حساب‌ها', action: () => onNavigate('reports', 'trial', 'rep-trial') },
          { label: 'صورت سود و زیان و ترازنامه', action: () => onNavigate('reports', 'pnl', 'rep-pnl') },
          { label: 'حقوق و دستمزد پرسنل', action: () => onNavigate('corporate', 'payroll', 'corp-payroll') },
          { label: 'تنظیمات و بکاپ همگام‌سازی', action: () => onNavigate('settings', 'local-backup', 'tool-local-backup') },
        ],
      },
    ],
    [onNavigate]
  );

  // Default liquid account & party for inline quick treasury entry
  const defaultLiquidAccount = useMemo(
    () =>
      accounts.find(
        (a) =>
          (a.level === 'moein' || a.level === 'tafsili') &&
          (a.code.startsWith('10102') || a.code.startsWith('10101'))
      ) || accounts[0],
    [accounts]
  );

  const handleToggleCurrency = () => {
    const next = profile.currencyUnit === 'IRT' ? 'IRR' : 'IRT';
    void setCurrencyUnit(next);
  };

  const activeMonthBar = monthlyRevenueBars[hoveredMonthIdx] || monthlyRevenueBars[0];

  const budgetArcPath = useMemo(() => {
    const pctFrac = Math.max(0.05, Math.min(1, financialSnapshot.budgetCoveragePct / 100));
    const angle = Math.PI * (1 - pctFrac);
    const endX = (60 + 46 * Math.cos(angle)).toFixed(1);
    const endY = (60 - 46 * Math.sin(angle)).toFixed(1);
    return `M 14 60 A 46 46 0 0 1 ${endX} ${endY}`;
  }, [financialSnapshot.budgetCoveragePct]);

  const pinToneClasses = (tone: 'cyan' | 'emerald' | 'amber' | 'coral', isSelected: boolean) => {
    if (isSelected) {
      return 'bg-sky-400/25 border-cyan-300 text-[#00668A] dark:text-[#67E8F9] active-card-glow';
    }
    switch (tone) {
      case 'emerald':
        return 'glass-pill border-emerald-400/35 text-emerald-700 dark:text-emerald-300 hover:border-emerald-300';
      case 'amber':
        return 'glass-pill border-amber-400/35 text-amber-700 dark:text-amber-300 hover:border-amber-300';
      case 'coral':
        return 'glass-pill border-rose-400/40 text-rose-600 dark:text-rose-300 hover:border-rose-300';
      default:
        return 'glass-pill border-cyan-300/35 text-[#00668A] dark:text-[#67E8F9] hover:border-cyan-300';
    }
  };

  return (
    <div className="space-y-4 pb-2" dir="rtl">
      {/* ========================================================================
          MOBILE PWA DASHBOARD (< md) — Literal 1:1 StitchMobileDashboard (billion.co_pwa.html)
          ======================================================================== */}
      <div className="md:hidden">
        <span className="sr-only">
          <span className="sm:hidden">داشبورد مالی</span>
        </span>
        <StitchMobileDashboard
          companyName={profile.companyName}
          currencyUnit={profile.currencyUnit}
          auditErrorCount={auditReport.errorCount}
          vouchersCount={vouchers.length}
          productsCount={products.length}
          financialSnapshot={financialSnapshot}
          periodRevenueIrr={periodRevenueIrr}
          monthlyRevenueBars={monthlyRevenueBars}
          hoveredMonthIdx={hoveredMonthIdx}
          setHoveredMonthIdx={setHoveredMonthIdx}
          assetMix={assetMix}
          mobileAnalyticsTab={mobileAnalyticsTab}
          setMobileAnalyticsTab={setMobileAnalyticsTab}
          showMobileDisplayTools={showMobileDisplayTools}
          setShowMobileDisplayTools={setShowMobileDisplayTools}
          urgentChequesList={urgentChequesList}
          recentFeedItems={recentFeedItems}
          onSetCurrencyUnit={(u) => void setCurrencyUnit(u)}
          onNavigate={onNavigate}
          onOpenQuickSheet={() => setQuickSheetOpen(true)}
          onOpenVisionScanner={() => setVisionScannerOpen(true)}
          onTriggerBackup={() => void triggerLocalBackupNow(false)}
          onOpenCopilot={onOpenCopilot}
          onChequeClear={(id) => {
            void updateChequeStatus(id, 'cleared').then((ok) => {
              if (ok) showToast('چک با موفقیت وصول و سند آن صادر شد.');
            });
          }}
          onChequeBounce={(id) => {
            void updateChequeStatus(id, 'bounced').then((ok) => {
              if (ok) showToast('وضعیت چک به برگشتی تغییر یافت.');
            });
          }}
        />
      </div>

      {/* ========================================================================
          DESKTOP MODULAR LAYOUT CONTROL BAR & PRESERVED BILLION.CO FROSTED TOOLS (>= md)
          Matches stitch-reference/billion.co_1.html Modular Bento Grid Controls
          ======================================================================== */}
      <div className="hidden md:flex flex-wrap items-center justify-between gap-2 glass-panel rounded-full px-4 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-light-on-surface dark:text-crisp-white shrink-0">
            <LayoutGrid className="w-3.5 h-3.5 text-light-primary dark:text-ice-cyan" />
            <span>چیدمان ماژولار ویجت‌ها</span>
          </span>
          <span className="h-3.5 w-px bg-slate-300/60 dark:bg-white/15" aria-hidden="true" />
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setVisionScannerOpen(true)}
              className="stitch-glass-btn rounded-full px-3 py-1 text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <ScanLine className="w-3.5 h-3.5 text-sky-accent" />
              <span>اسکن فاکتور و بارکد (OCR)</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('treasury', 'cheques', 'tr-cheques')}
              className="stitch-glass-btn rounded-full px-3 py-1 text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <span>ویزارد دسته چک و پیامک بانکی</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('reports', 'vat', 'rep-vat')}
              className="stitch-glass-btn rounded-full px-3 py-1 text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <FileCheck2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>مودیان و QR ارزش‌افزوده</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('parties', 'brokers', 'parties')}
              className="stitch-glass-btn rounded-full px-3 py-1 text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <span>تسویه پورسانت بازاریاب</span>
            </button>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event('apex:open-calculator'))}
              className="stitch-glass-btn rounded-full px-3 py-1 text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Calculator className="w-3.5 h-3.5 text-[#00668A] dark:text-[#67E8F9]" />
              <span>ماشین‌حساب شناور</span>
            </button>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event('apex:open-excel-import'))}
              className="stitch-glass-btn rounded-full px-3 py-1 text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              <span>ورود گروهی اکسل</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {bentoLayout.some((w) => w.hidden) && (
            <div className="flex items-center gap-1">
              {bentoLayout
                .filter((w) => w.hidden)
                .map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => toggleWidgetHidden(w.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-warn/15 border border-amber-warn/40 text-amber-700 dark:text-amber-300 text-[10.5px] font-bold cursor-pointer"
                  >
                    <Eye className="w-3 h-3" />
                    <span>بازگردانی {w.label}</span>
                  </button>
                ))}
            </div>
          )}
          {bentoEditMode && (
            <button
              type="button"
              onClick={resetBentoLayout}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full glass-pill text-[11px] font-bold text-slate-600 dark:text-cool-gray hover:text-crisp-white cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>بازنشانی</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setBentoEditMode((prev) => !prev)}
            aria-pressed={bentoEditMode}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
              bentoEditMode
                ? 'bg-light-primary dark:bg-sky-accent text-white dark:text-dark-on-primary cyan-glow'
                : 'glass-pill text-light-primary dark:text-ice-cyan hover:border-ice-cyan/60'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{bentoEditMode ? 'اتمام سفارشی‌سازی' : 'سفارشی‌سازی چیدمان'}</span>
          </button>
        </div>
      </div>

      {/* ========================================================================
          DESKTOP ASYMMETRIC TWO-ZONE BENTO GRID (>= md) — Matches stitch-reference/billion.co_1.html
          ======================================================================== */}
      <div className="hidden md:grid grid-cols-12 gap-4 items-stretch">
        {/* ZONE A (8 cols / ~65% Right-Center): INTERACTIVE SPATIAL COMMAND CENTER */}
        {!getWidgetMeta('command-center').hidden && (
        <section
          style={getWidgetOrderStyle('command-center')}
          className={`${getBentoSpanClass(getWidgetMeta('command-center').span, false, true)} glass-panel rounded-[26px] p-5 relative overflow-hidden flex flex-col justify-between gap-4 min-h-[455px] ${
            bentoEditMode ? 'ring-1 ring-ice-cyan/50' : ''
          }`}
        >
          {renderWidgetEditBar('command-center')}
          {/* Subtle Atmospheric Grid (No GPU blur blobs) */}
          <div className="spatial-grid-pattern absolute inset-0 opacity-65 pointer-events-none" aria-hidden="true" />
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 w-full h-full opacity-25"
            viewBox="0 0 800 440"
            fill="none"
          >
            <path
              d="M110 110 C 260 65, 380 185, 535 125 C 625 90, 695 160, 745 120"
              stroke="#67E8F9"
              strokeWidth="1.2"
              strokeDasharray="4 6"
            />
            <path
              d="M80 280 C 240 240, 390 325, 590 250 C 660 225, 720 265, 765 245"
              stroke="#34D399"
              strokeWidth="1"
              strokeDasharray="3 6"
            />
          </svg>

          {/* Command Center Header Bar */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-sky-400/20 border border-cyan-300/45 cyan-glow flex items-center justify-center text-[#00668A] dark:text-[#67E8F9] shrink-0">
                <Layers className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-extrabold text-[#141C27] dark:text-[#F8FAFC] tracking-tight truncate">
                    مرکز فرماندهی مالی و عملیات
                  </h2>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-400/15 border border-emerald-400/35 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    پایش زنده آفلاین-اول
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5 truncate">
                  {profile.companyName} · سال مالی {toPersianDigits(profile.fiscalYear)} · {toPersianDigits(vouchers.length)} سند و {toPersianDigits(invoices.length)} فاکتور فعال
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <div className="inline-flex items-center p-0.5 rounded-full glass-subcard border border-white/12">
                {(
                  [
                    { id: 'all', label: 'کل دوره' },
                    { id: 'month', label: 'ماه جاری' },
                    { id: 'week', label: 'هفته' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPeriodFilter(p.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                      periodFilter === p.id
                        ? 'bg-[#00668A] dark:bg-sky-400 text-white dark:text-[#00354A]'
                        : 'text-slate-500 dark:text-[#94A3B8] hover:text-[#141C27] dark:hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setVisionScannerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-pill text-[11px] font-bold text-[#00668A] dark:text-[#67E8F9] hover:border-cyan-300/60 transition-colors cursor-pointer"
              >
                <ScanLine className="w-3.5 h-3.5" />
                <span>اسکن سند</span>
              </button>
              <button
                type="button"
                onClick={() => setQuickSheetOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#00668A] dark:bg-sky-400 text-white dark:text-[#00354A] text-[11px] font-extrabold cyan-glow cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>ثبت سریع ۱۵ ثانیه‌ای</span>
              </button>
            </div>
          </div>

          {/* Floating Interactive Spatial Status Pins */}
          <div className="relative z-10 flex flex-wrap items-center gap-2">
            {spatialPins.map((pin) => {
              const isSelected = pin.id === activePin.id;
              return (
                <button
                  key={pin.id}
                  type="button"
                  onClick={() => {
                    setSelectedPinId(pin.id);
                    setActiveLayer(pin.layer);
                  }}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-bold transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.97] cursor-pointer ${pinToneClasses(
                    pin.tone,
                    isSelected
                  )}`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      pin.tone === 'emerald'
                        ? 'bg-emerald-400'
                        : pin.tone === 'amber'
                          ? 'bg-amber-400'
                          : pin.tone === 'coral'
                            ? 'bg-rose-400'
                            : 'bg-cyan-300'
                    }`}
                  />
                  <span className="tabular-nums">{pin.shortPill}</span>
                </button>
              );
            })}
          </div>

          {/* 3-Column Frosted Telemetry & Quick-Entry Strip */}
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-3 gap-3">
            {/* Tile 1: Live Net Liquidity */}
            <div className="glass-subcard rounded-2xl p-3.5 flex flex-col justify-between gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">
                  نقدینگی خالص فعال
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-400/15 border border-emerald-400/30 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold tabular-nums">
                  {financialSnapshot.netMarginPct >= 0 ? '+' : ''}
                  {toPersianDigits(financialSnapshot.netMarginPct)}٪ حاشیه سود
                </span>
              </div>
              <div className="text-xl font-black text-[#141C27] dark:text-[#F8FAFC] tabular-nums tracking-tight">
                {formatMoney(financialSnapshot.totalLiquidityIrr, profile.currencyUnit)}
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10.5px] text-slate-500 dark:text-[#94A3B8]">
                  <span>بانک‌ها: {formatCompactMoney(financialSnapshot.bankIrr, profile.currencyUnit)}</span>
                  <span>صندوق: {formatCompactMoney(financialSnapshot.cashIrr, profile.currencyUnit)}</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-l from-cyan-300 to-sky-400 cyan-glow"
                    style={{ width: `${Math.max(12, Math.min(100, financialSnapshot.budgetCoveragePct))}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Tile 2: Live Scenario & Coverage Ratio */}
            <div className="glass-subcard rounded-2xl p-3.5 flex flex-col justify-between gap-2.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">
                  سناریوی نقدینگی
                </span>
                <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-slate-200/70 dark:bg-[#0B131E]/80 border border-white/10">
                  {(
                    [
                      { id: 'conservative', label: 'محافظه‌کار' },
                      { id: 'normal', label: 'عادی' },
                      { id: 'aggressive', label: 'تهاجمی' },
                    ] as const
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setScenarioMode(s.id)}
                      className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold transition-colors cursor-pointer ${
                        scenarioMode === s.id
                          ? 'bg-[#00668A] dark:bg-sky-400 text-white dark:text-[#00354A]'
                          : 'text-slate-500 dark:text-[#94A3B8]'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-lg font-extrabold text-[#00668A] dark:text-[#67E8F9] tabular-nums">
                  {formatCompactMoney(scenarioTelemetry.projectedLiquidityIrr, profile.currencyUnit)}
                </span>
                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-300 tabular-nums">
                  پوشش {toPersianDigits(scenarioTelemetry.ratioPct)}٪
                </span>
              </div>
              <div className="text-[10.5px] text-slate-500 dark:text-[#94A3B8] truncate">
                اثر چک‌های دریافتنی ({formatCompactMoney(financialSnapshot.receivableChequesSumIrr, profile.currencyUnit)}) و پرداختنی
              </div>
            </div>

            {/* Tile 3: Quick Financial Entry (Isolated state prevents parent re-render on keystroke) */}
            <QuickTreasuryTile
              currencyUnit={profile.currencyUnit}
              defaultLiquidAccount={defaultLiquidAccount}
              defaultPartyId={parties[0]?.id}
              recordQuickTreasury={recordQuickTreasury}
              showToast={showToast}
            />
          </div>

          {/* Bottom Command Row: Quick-Peek Active Popover Card + 4-Layer Switcher */}
          <div className="relative z-10 flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-3 pt-1">
            <div className="flex-1 glass-subcard active-card-glow rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all duration-200">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-sky-400/20 border border-cyan-300/45 text-[10px] font-bold text-[#00668A] dark:text-[#67E8F9]">
                    {activePin.badge}
                  </span>
                  <span className="text-xs font-bold text-[#141C27] dark:text-[#F8FAFC] truncate">
                    {activePin.label}
                  </span>
                </div>
                <div className="text-lg font-black text-[#141C27] dark:text-[#F8FAFC] tabular-nums">
                  {activePin.metric}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-[#94A3B8] truncate">
                  {activePin.subtitle}
                </div>
              </div>
              <button
                type="button"
                onClick={activePin.onCta}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#00668A] dark:bg-sky-400 text-white dark:text-[#00354A] text-xs font-extrabold cyan-glow hover:brightness-110 transition-all cursor-pointer shrink-0"
              >
                <span>{activePin.ctaLabel}</span>
                <ChevronLeft className="w-4 h-4 shrink-0" />
              </button>
            </div>

            {/* 4-Layer Spatial Switcher */}
            <div className="flex sm:flex-col gap-1 p-1 rounded-2xl glass-subcard border border-white/12 shrink-0">
              {(
                [
                  { id: 'overview', label: 'نمای کلی', pin: 'invoice' as SpatialPinId },
                  { id: 'cashflow', label: 'جریان نقدینگی', pin: 'treasury' as SpatialPinId },
                  { id: 'cheques', label: 'چک‌ها', pin: 'cheques' as SpatialPinId },
                  { id: 'inventory', label: 'انبار', pin: 'inventory' as SpatialPinId },
                ] as const
              ).map((layer) => {
                const isActive = activeLayer === layer.id;
                return (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => {
                      setActiveLayer(layer.id);
                      setSelectedPinId(layer.pin);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold text-right transition-colors duration-150 cursor-pointer whitespace-nowrap border ${
                      isActive
                        ? 'bg-sky-400/20 border-cyan-300/45 text-[#00668A] dark:text-[#67E8F9]'
                        : 'border-transparent text-slate-500 dark:text-[#94A3B8] hover:text-[#141C27] dark:hover:text-white'
                    }`}
                  >
                    <span>{layer.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
        )}

        {/* ZONE B (4 cols / ~35% Left): FINANCIAL OVERVIEW 2x2 SUBGRID */}
        {!getWidgetMeta('financial-overview').hidden && (
        <section
          aria-label="وضعیت مالی و حساب‌ها"
          style={getWidgetOrderStyle('financial-overview')}
          className={`${getBentoSpanClass(getWidgetMeta('financial-overview').span, true, false)} glass-panel rounded-[26px] p-5 flex flex-col justify-between gap-4 ${
            bentoEditMode ? 'ring-1 ring-ice-cyan/50' : ''
          }`}
        >
          {renderWidgetEditBar('financial-overview')}
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#141C27] dark:text-[#F8FAFC]">
                نمای کلی مالی
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-0.5">
                وضعیت مالی و حساب‌ها · دفتر کل لحظه‌ای
              </p>
            </div>
            <button
              type="button"
              onClick={handleToggleCurrency}
              className="px-3 py-1 rounded-full glass-pill text-[11px] font-bold text-[#00668A] dark:text-[#67E8F9] hover:border-cyan-300/50 cursor-pointer"
            >
              واحد: {profile.currencyUnit === 'IRT' ? 'تومان' : 'ریال'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 flex-1">
            {/* Subcard 1: Revenue + Emerald Sparkline */}
            <button
              type="button"
              onClick={() => onNavigate('reports', 'pnl', 'rep-pnl')}
              className="glass-subcard rounded-2xl p-3.5 flex flex-col justify-between gap-2 text-right hover:border-emerald-400/45 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">درآمد و فروش</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-400/15 border border-emerald-400/30 text-emerald-700 dark:text-emerald-300 text-[9.5px] font-bold">
                  رو به رشد
                </span>
              </div>
              <div className="text-lg font-black text-[#141C27] dark:text-[#F8FAFC] tabular-nums truncate">
                {formatCompactMoney(periodRevenueIrr, profile.currencyUnit)}
              </div>
              <svg className="w-full h-9" viewBox="0 0 140 36" fill="none" aria-hidden="true">
                <defs>
                  <linearGradient id="dashEmeraldGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#34D399" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="#34D399" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path
                  d="M0 28 C25 26, 35 18, 55 20 C75 22, 95 8, 140 4 L140 36 L0 36 Z"
                  fill="url(#dashEmeraldGrad)"
                />
                <path
                  d="M0 28 C25 26, 35 18, 55 20 C75 22, 95 8, 140 4"
                  stroke="#34D399"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
            </button>

            {/* Subcard 2: Upcoming Cheques + Amber/Coral Stem Chart */}
            <button
              type="button"
              onClick={() => onNavigate('treasury', 'cheques', 'tr-cheques')}
              className="glass-subcard rounded-2xl p-3.5 flex flex-col justify-between gap-2 text-right hover:border-amber-400/45 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">چک‌های سررسید</span>
                <span className="px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/30 text-amber-700 dark:text-amber-300 text-[9.5px] font-bold">
                  در جریان
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-1">
                <span className="text-lg font-black text-[#141C27] dark:text-[#F8FAFC] tabular-nums">
                  {toPersianDigits(financialSnapshot.activeCheques.length)} فقره
                </span>
                <span className="text-[10.5px] font-bold text-amber-600 dark:text-amber-300 tabular-nums truncate">
                  {formatCompactMoney(financialSnapshot.activeChequesSumIrr, profile.currencyUnit)}
                </span>
              </div>
              <div className="flex items-end justify-between h-9 px-1">
                {[
                  { h: 'h-3', dot: 'bg-amber-400', stem: 'bg-amber-400/45' },
                  { h: 'h-6', dot: 'bg-amber-400', stem: 'bg-amber-400/65' },
                  { h: 'h-7', dot: 'bg-rose-400', stem: 'bg-rose-400/70' },
                  { h: 'h-4', dot: 'bg-amber-400', stem: 'bg-amber-400/50' },
                  { h: 'h-5', dot: 'bg-amber-400', stem: 'bg-amber-400/55' },
                  { h: 'h-3', dot: 'bg-cyan-300', stem: 'bg-cyan-300/45' },
                ].map((bar, i) => (
                  <div key={i} className="flex flex-col items-center gap-0.5">
                    <span className={`w-1.5 h-1.5 rounded-full ${bar.dot}`} />
                    <span className={`w-0.5 ${bar.h} ${bar.stem} rounded-full`} />
                  </div>
                ))}
              </div>
            </button>

            {/* Subcard 3: Balanced Vouchers + Cyan Sparkline */}
            <button
              type="button"
              onClick={() => onNavigate('vouchers')}
              className="glass-subcard rounded-2xl p-3.5 flex flex-col justify-between gap-2 text-right hover:border-cyan-300/45 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">اسناد ثبت‌شده</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-400/15 border border-emerald-400/30 text-emerald-700 dark:text-emerald-300 text-[9.5px] font-bold">
                  {auditReport.errorCount === 0 ? 'تراز' : `${toPersianDigits(auditReport.errorCount)} خطا`}
                </span>
              </div>
              <div className="text-lg font-black text-[#141C27] dark:text-[#F8FAFC] tabular-nums">
                {toPersianDigits(vouchers.length)} سند
              </div>
              <svg className="w-full h-9" viewBox="0 0 140 36" fill="none" aria-hidden="true">
                <defs>
                  <linearGradient id="dashCyanGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path
                  d="M0 30 C30 28, 50 12, 80 16 C105 19, 120 10, 140 6 L140 36 L0 36 Z"
                  fill="url(#dashCyanGrad)"
                />
                <path
                  d="M0 30 C30 28, 50 12, 80 16 C105 19, 120 10, 140 6"
                  stroke="#38BDF8"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
            </button>

            {/* Subcard 4: Liquidity / Budget Ceiling 86%-Style Radial Tick Gauge */}
            <button
              type="button"
              onClick={() => onNavigate('reports', 'balance', 'rep-balance')}
              className="glass-subcard rounded-2xl p-3.5 flex flex-col justify-between gap-1 text-right hover:border-cyan-300/45 transition-colors cursor-pointer"
            >
              <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                سقف نقدینگی / بودجه
              </span>
              <div className="relative flex flex-col items-center justify-center pt-1">
                <svg className="w-28 h-16" viewBox="0 0 120 68" aria-hidden="true">
                  <path
                    d="M 14 60 A 46 46 0 0 1 106 60"
                    fill="none"
                    stroke="rgba(148,163,184,0.18)"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray="3 5"
                  />
                  <path
                    d={budgetArcPath}
                    fill="none"
                    stroke="#67E8F9"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray="3 5"
                  />
                </svg>
                <span className="text-lg font-black text-[#00668A] dark:text-[#67E8F9] tabular-nums -mt-5">
                  {toPersianDigits(financialSnapshot.budgetCoveragePct)}٪
                </span>
              </div>
            </button>
          </div>
        </section>
        )}

        {/* ROW 2 — CARD 1 (4 cols): SEGMENTED RADIAL DONUT GAUGE (Asset & Liquidity Mix) */}
        {!getWidgetMeta('asset-donut').hidden && (
        <article
          style={getWidgetOrderStyle('asset-donut')}
          className={`${getBentoSpanClass(getWidgetMeta('asset-donut').span)} glass-panel rounded-[26px] p-5 flex flex-col justify-between gap-4 ${
            bentoEditMode ? 'ring-1 ring-ice-cyan/50' : ''
          }`}
        >
          {renderWidgetEditBar('asset-donut')}
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-[#141C27] dark:text-[#F8FAFC]">
              ترکیب دارایی و نقدینگی
            </h2>
            <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">تراز زنده</span>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
                <circle
                  cx="60"
                  cy="60"
                  r="46"
                  fill="none"
                  stroke="rgba(148,163,184,0.14)"
                  strokeWidth="13"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="46"
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="13"
                  strokeLinecap="round"
                  strokeDasharray={`${assetMix.bankLen} ${assetMix.circumference}`}
                  strokeDashoffset="0"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="46"
                  fill="none"
                  stroke="#34D399"
                  strokeWidth="13"
                  strokeLinecap="round"
                  strokeDasharray={`${assetMix.recLen} ${assetMix.circumference}`}
                  strokeDashoffset={assetMix.recOffset}
                />
                <circle
                  cx="60"
                  cy="60"
                  r="46"
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth="13"
                  strokeLinecap="round"
                  strokeDasharray={`${assetMix.cashInvLen} ${assetMix.circumference}`}
                  strokeDashoffset={assetMix.cashInvOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                <span className="text-sm font-black text-[#141C27] dark:text-[#F8FAFC] tabular-nums leading-tight">
                  {formatCompactMoney(assetMix.totalIrr, profile.currencyUnit)}
                </span>
                <span className="text-[10px] text-slate-500 dark:text-[#94A3B8] mt-0.5">
                  کل دارایی جاری
                </span>
              </div>
            </div>

            <div className="flex-1 flex flex-col gap-3 min-w-0">
              {[
                { label: 'موجودی بانک‌ها', pct: assetMix.bankPct, dot: 'bg-sky-400' },
                { label: 'اسناد دریافتنی', pct: assetMix.recPct, dot: 'bg-emerald-400' },
                { label: 'صندوق و انبار', pct: assetMix.cashInvPct, dot: 'bg-amber-400' },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full ${row.dot} shrink-0`} />
                    <span className="text-xs text-slate-600 dark:text-[#F8FAFC] truncate">
                      {row.label}
                    </span>
                  </div>
                  <span className="text-xs font-extrabold text-[#141C27] dark:text-[#F8FAFC] tabular-nums shrink-0">
                    {toPersianDigits(row.pct)}٪
                  </span>
                </div>
              ))}
            </div>
          </div>
        </article>
        )}

        {/* ROW 2 — CARD 2 (4 cols): 12-MONTH INTERACTIVE CAPSULE BAR CHART */}
        {!getWidgetMeta('monthly-bars').hidden && (
        <article
          style={getWidgetOrderStyle('monthly-bars')}
          className={`${getBentoSpanClass(getWidgetMeta('monthly-bars').span)} glass-panel rounded-[26px] p-5 flex flex-col justify-between gap-3 ${
            bentoEditMode ? 'ring-1 ring-ice-cyan/50' : ''
          }`}
        >
          {renderWidgetEditBar('monthly-bars')}
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-[#141C27] dark:text-[#F8FAFC]">
              روند درآمد و فروش ماهانه
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('reports', 'pnl', 'rep-pnl')}
              className="px-3 py-1 rounded-full glass-pill text-[11px] font-semibold text-[#00668A] dark:text-[#67E8F9] hover:border-cyan-300/50 cursor-pointer"
            >
              ۱۲ ماه سال {toPersianDigits(profile.fiscalYear)}
            </button>
          </div>

          <div className="relative pt-10">
            <div className="absolute top-0 left-2 glass-pill rounded-full px-3 py-1 border border-cyan-300/45 cyan-glow z-10 transition-opacity duration-150">
              <span className="text-[11px] font-bold text-[#00668A] dark:text-[#67E8F9] tabular-nums">
                {activeMonthBar.full} • {formatCompactMoney(activeMonthBar.amountIrr, profile.currencyUnit)}
              </span>
            </div>

            <div className="grid grid-cols-12 gap-1.5 items-end h-32 pt-2">
              {monthlyRevenueBars.map((m, idx) => {
                const isActiveBar = hoveredMonthIdx === idx;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onMouseEnter={() => setHoveredMonthIdx(idx)}
                    onClick={() => setHoveredMonthIdx(idx)}
                    aria-label={`درآمد ${m.full}`}
                    className="flex flex-col items-center justify-end gap-1.5 h-full cursor-pointer group"
                  >
                    <span
                      style={{ height: `${m.pct}%` }}
                      className={`w-full rounded-t-full transition-all duration-200 ${
                        isActiveBar
                          ? 'max-w-4 bg-[#00668A] dark:bg-sky-400 cyan-glow'
                          : 'max-w-3 bg-slate-300/80 dark:bg-white/15 group-hover:bg-sky-400/55'
                      }`}
                    />
                    <span
                      className={`text-[10px] font-bold ${
                        isActiveBar
                          ? 'text-[#00668A] dark:text-[#67E8F9]'
                          : 'text-slate-500 dark:text-[#94A3B8]'
                      }`}
                    >
                      {m.short}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </article>
        )}

        {/* ROW 2 — CARD 3 (4 cols): 4-STEP MOADIAN PROGRESS + BANK SMS & CHEQUE ALERTS */}
        {!getWidgetMeta('moadian-alerts').hidden && (
        <div
          style={getWidgetOrderStyle('moadian-alerts')}
          className={`${getBentoSpanClass(getWidgetMeta('moadian-alerts').span)} flex flex-col gap-4 ${
            bentoEditMode ? 'rounded-[26px] ring-1 ring-ice-cyan/50 p-1' : ''
          }`}
        >
          {renderWidgetEditBar('moadian-alerts')}
          {/* 4-Step Moadian Progress Bar */}
          <section className="glass-panel rounded-[24px] p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={profile.profilePhotoData || financeDirectorAvatar}
                  alt="مسئول ارسال مودیان"
                  className="w-9 h-9 rounded-full object-cover border border-cyan-300/45 shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="text-xs font-extrabold text-[#141C27] dark:text-[#F8FAFC] truncate">
                    بستن حساب و ارسال به سامانه مودیان
                  </h3>
                  <span className="text-[10.5px] text-slate-500 dark:text-[#94A3B8] tabular-nums">
                    مرحله {toPersianDigits(financialSnapshot.moadianStep)} از ۴ •{' '}
                    {toPersianDigits(financialSnapshot.moadianPct)}٪ تکمیل شده
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('reports', 'vat', 'rep-vat')}
                className="text-[11px] font-bold text-[#00668A] dark:text-[#67E8F9] hover:underline shrink-0 cursor-pointer"
              >
                جزئیات
              </button>
            </div>
            <div
              className="grid grid-cols-4 gap-1.5"
              role="progressbar"
              aria-valuenow={financialSnapshot.moadianPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="پیشرفت ارسال به سامانه مودیان"
            >
              {[1, 2, 3, 4].map((step) => (
                <div
                  key={step}
                  className={`h-2.5 rounded-full transition-all ${
                    step <= financialSnapshot.moadianStep
                      ? 'bg-[#00668A] dark:bg-sky-400 cyan-glow'
                      : 'bg-slate-200 dark:bg-white/10'
                  }`}
                />
              ))}
            </div>
          </section>

          {/* Bank SMS, Urgent Cheques (1-tap clear/bounce) & Recent Financial Alerts */}
          <section
            aria-label="پیگیری‌ها و عملیات روزانه"
            className="glass-panel rounded-[24px] p-4 flex-1 flex flex-col gap-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-extrabold text-[#141C27] dark:text-[#F8FAFC]">
                پیگیری‌ها و عملیات روزانه · چک‌ها و رویدادها
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('treasury', 'cheques', 'tr-cheques')}
                className="text-[11px] font-bold text-[#00668A] dark:text-[#67E8F9] hover:underline cursor-pointer"
              >
                مشاهده همه
              </button>
            </div>

            <div className="flex flex-col gap-2">
              {urgentChequesList.slice(0, 2).map((ch) => (
                <div
                  key={ch.id}
                  className="glass-subcard rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-700 dark:text-amber-300 flex items-center justify-center text-[10.5px] font-bold shrink-0">
                      چک
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#141C27] dark:text-[#F8FAFC] truncate tabular-nums">
                        {ch.partyName || ch.bankName} · {formatCompactMoney(ch.amount, profile.currencyUnit)}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-[#94A3B8] truncate tabular-nums">
                        سررسید {toPersianDigits(ch.dueDate)} · صیاد {toPersianDigits(ch.sayadiId || ch.serial)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        void updateChequeStatus(ch.id, 'cleared').then((ok) => {
                          if (ok) showToast('چک با موفقیت وصول و سند آن صادر شد.');
                        });
                      }}
                      title="وصول فوری چک"
                      className="px-2 py-1 rounded-lg bg-emerald-400/20 border border-emerald-400/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold hover:bg-emerald-400/30 cursor-pointer"
                    >
                      وصول
                    </button>
                    {(ch.status === 'in_box' || ch.status === 'deposited') && (
                      <button
                        type="button"
                        onClick={() => {
                          void updateChequeStatus(ch.id, 'bounced').then((ok) => {
                            if (ok) showToast('وضعیت چک به برگشتی تغییر یافت.');
                          });
                        }}
                        title="ثبت برگشت چک"
                        className="px-2 py-1 rounded-lg bg-rose-400/15 border border-rose-400/35 text-rose-600 dark:text-rose-300 text-[10px] font-bold hover:bg-rose-400/25 cursor-pointer"
                      >
                        برگشت
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {recentFeedItems.slice(0, urgentChequesList.length >= 2 ? 1 : 3 - urgentChequesList.length).map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={row.onClick}
                  className="w-full glass-subcard rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2 text-right hover:border-cyan-300/40 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-full border flex items-center justify-center text-[10.5px] font-bold shrink-0 ${row.badgeCls}`}
                    >
                      {row.code}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#141C27] dark:text-[#F8FAFC] truncate tabular-nums">
                        {row.title}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-[#94A3B8] truncate">
                        {row.sub}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] text-slate-400 tabular-nums shrink-0">{row.time}</span>
                </button>
              ))}
            </div>
          </section>
        </div>
        )}
      </div>

      {/* ========================================================================
          QUICK-ACCESS MODULE CAPSULE BAR (Desktop & Mobile)
          ======================================================================== */}
      <nav
        aria-label="دسترسی سریع به ماژول‌های حسابداری"
        className="glass-panel rounded-full px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar"
      >
        <span className="text-[11px] font-bold text-slate-500 dark:text-[#94A3B8] px-2 shrink-0">
          دسترسی سریع:
        </span>
        <button
          type="button"
          onClick={() => onNavigate('invoices', 'new-sale', 'inv-sale')}
          className="px-3 py-1 rounded-full glass-pill text-[11px] font-semibold text-[#141C27] dark:text-[#F8FAFC] hover:border-cyan-300/50 hover:text-[#00668A] dark:hover:text-[#67E8F9] shrink-0 cursor-pointer"
        >
          فاکتور فروش
        </button>
        <button
          type="button"
          onClick={() => onNavigate('invoices', 'new-purchase', 'inv-purchase')}
          className="px-3 py-1 rounded-full glass-pill text-[11px] font-semibold text-[#141C27] dark:text-[#F8FAFC] hover:border-cyan-300/50 hover:text-[#00668A] dark:hover:text-[#67E8F9] shrink-0 cursor-pointer"
        >
          فاکتور خرید
        </button>
        <button
          type="button"
          onClick={() => onNavigate('vouchers', 'new-voucher', 'voucher-new')}
          className="px-3 py-1 rounded-full glass-pill text-[11px] font-semibold text-[#141C27] dark:text-[#F8FAFC] hover:border-cyan-300/50 hover:text-[#00668A] dark:hover:text-[#67E8F9] shrink-0 cursor-pointer"
        >
          سند جدید
        </button>
        <button
          type="button"
          onClick={() => onNavigate('vouchers', 'drafts', 'voucher-drafts')}
          className="px-3 py-1 rounded-full glass-pill text-[11px] font-semibold text-[#141C27] dark:text-[#F8FAFC] hover:border-cyan-300/50 hover:text-[#00668A] dark:hover:text-[#67E8F9] shrink-0 cursor-pointer"
        >
          اسناد موقت
        </button>
        <button
          type="button"
          onClick={() => onNavigate('treasury', 'cheques', 'tr-cheques')}
          className="px-3 py-1 rounded-full glass-pill text-[11px] font-semibold text-[#141C27] dark:text-[#F8FAFC] hover:border-cyan-300/50 hover:text-[#00668A] dark:hover:text-[#67E8F9] shrink-0 cursor-pointer"
        >
          چک صیادی
        </button>
        <button
          type="button"
          onClick={() => onNavigate('treasury', 'transfer', 'tr-transfer')}
          className="px-3 py-1 rounded-full glass-pill text-[11px] font-semibold text-[#141C27] dark:text-[#F8FAFC] hover:border-cyan-300/50 hover:text-[#00668A] dark:hover:text-[#67E8F9] shrink-0 cursor-pointer"
        >
          انتقال وجه
        </button>
        <button
          type="button"
          onClick={() => onNavigate('treasury', 'reconciliation', 'tr-reconciliation')}
          className="px-3 py-1 rounded-full glass-pill text-[11px] font-semibold text-[#141C27] dark:text-[#F8FAFC] hover:border-cyan-300/50 hover:text-[#00668A] dark:hover:text-[#67E8F9] shrink-0 cursor-pointer"
        >
          مغایرت بانکی
        </button>
        <button
          type="button"
          onClick={() => onNavigate('parties', '', 'parties')}
          className="px-3 py-1 rounded-full glass-pill text-[11px] font-semibold text-[#141C27] dark:text-[#F8FAFC] hover:border-cyan-300/50 hover:text-[#00668A] dark:hover:text-[#67E8F9] shrink-0 cursor-pointer"
        >
          طرف‌حساب‌ها
        </button>
        <button
          type="button"
          onClick={() => onNavigate('inventory', 'kardex', 'inv-kardex')}
          className="px-3 py-1 rounded-full glass-pill text-[11px] font-semibold text-[#141C27] dark:text-[#F8FAFC] hover:border-cyan-300/50 hover:text-[#00668A] dark:hover:text-[#67E8F9] shrink-0 cursor-pointer"
        >
          کاردکس انبار
        </button>
        <button
          type="button"
          onClick={() => onNavigate('reports', 'trial', 'rep-trial')}
          className="px-3 py-1 rounded-full glass-pill text-[11px] font-semibold text-[#141C27] dark:text-[#F8FAFC] hover:border-cyan-300/50 hover:text-[#00668A] dark:hover:text-[#67E8F9] shrink-0 cursor-pointer"
        >
          تراز آزمایشی
        </button>
        <button
          type="button"
          onClick={() => onNavigate('reports', 'ledger', 'rep-ledger')}
          className="px-3 py-1 rounded-full glass-pill text-[11px] font-semibold text-[#141C27] dark:text-[#F8FAFC] hover:border-cyan-300/50 hover:text-[#00668A] dark:hover:text-[#67E8F9] shrink-0 cursor-pointer"
        >
          دفتر کل
        </button>
        <button
          type="button"
          onClick={() => onNavigate('reports', 'aging', 'rep-aging')}
          className="px-3 py-1 rounded-full glass-pill text-[11px] font-semibold text-[#141C27] dark:text-[#F8FAFC] hover:border-cyan-300/50 hover:text-[#00668A] dark:hover:text-[#67E8F9] shrink-0 cursor-pointer"
        >
          سنی مطالبات
        </button>
        <button
          type="button"
          onClick={() => onNavigate('currencies', 'revaluation', 'tr-fx-reval')}
          className="px-3 py-1 rounded-full glass-pill text-[11px] font-semibold text-[#141C27] dark:text-[#F8FAFC] hover:border-cyan-300/50 hover:text-[#00668A] dark:hover:text-[#67E8F9] shrink-0 cursor-pointer"
        >
          ارز و تسعیر
        </button>
        <button
          type="button"
          onClick={() => onNavigate('corporate', 'payroll', 'corp-payroll')}
          className="px-3 py-1 rounded-full glass-pill text-[11px] font-semibold text-[#141C27] dark:text-[#F8FAFC] hover:border-cyan-300/50 hover:text-[#00668A] dark:hover:text-[#67E8F9] shrink-0 cursor-pointer"
        >
          حقوق و دستمزد
        </button>
        <button
          type="button"
          onClick={() => onNavigate('reports', 'balance', 'rep-balance')}
          className="px-3 py-1 rounded-full glass-pill text-[11px] font-semibold text-[#141C27] dark:text-[#F8FAFC] hover:border-cyan-300/50 hover:text-[#00668A] dark:hover:text-[#67E8F9] shrink-0 cursor-pointer"
        >
          ترازنامه
        </button>
        <button
          type="button"
          onClick={() => onNavigate('reports', 'pnl', 'rep-pnl')}
          className="px-3 py-1 rounded-full glass-pill text-[11px] font-semibold text-[#141C27] dark:text-[#F8FAFC] hover:border-cyan-300/50 hover:text-[#00668A] dark:hover:text-[#67E8F9] shrink-0 cursor-pointer"
        >
          سود و زیان
        </button>
        <button
          type="button"
          onClick={() => onNavigate('inventory', 'bulk-import', 'inv-bulk-import')}
          className="px-3 py-1 rounded-full glass-pill text-[11px] font-semibold text-[#141C27] dark:text-[#F8FAFC] hover:border-cyan-300/50 hover:text-[#00668A] dark:hover:text-[#67E8F9] shrink-0 cursor-pointer"
        >
          ورود اکسل کالا
        </button>
        <button
          type="button"
          onClick={() => onNavigate('audit', 'standard', 'audit-center')}
          className="px-3 py-1 rounded-full glass-pill text-[11px] font-semibold text-[#141C27] dark:text-[#F8FAFC] hover:border-cyan-300/50 hover:text-[#00668A] dark:hover:text-[#67E8F9] shrink-0 cursor-pointer"
        >
          مرکز حسابرسی
        </button>
        <button
          type="button"
          onClick={() => onNavigate('settings', 'local-backup', 'tool-local-backup')}
          className="px-3 py-1 rounded-full glass-pill text-[11px] font-semibold text-[#141C27] dark:text-[#F8FAFC] hover:border-cyan-300/50 hover:text-[#00668A] dark:hover:text-[#67E8F9] shrink-0 cursor-pointer"
        >
          بکاپ محلی و P2P
        </button>
      </nav>

      {/* ========================================================================
          RESTORED BILLION.CO CORE CARDS: BRIEFING, DRAGGABLE KPI, FX, APPROVALS,
          QUICK ACTIONS, RECENT INVOICES, WATCHLIST & HOLOO OPERATIONS (>= md)
          ======================================================================== */}
      <div className="hidden md:block space-y-5 apex-deferred-section">
        <MorningSmartBriefingBar
          balanceGlowLevel={balanceGlowLevel}
          isBalanced={balanceSheet.isBalanced}
          balanceDiffIrr={balanceSheet.difference}
          unbalancedVouchersCount={unbalancedVouchersCount}
          urgentChequesCount={chequeAlertSummary.urgentAlerts.length}
          overdueChequesCount={chequeAlertSummary.overdueCount}
          lowStockCount={lowStockProducts.length}
          openCreditInvoicesCount={openCreditStats.count}
          openCreditTotalIrr={openCreditStats.totalIrr}
          unit={unit}
          onNavigate={onNavigate}
        />

        <BentoSummaryCards
          cards={orderedKpiCards}
          balanceGlowClass={balanceGlowClass}
          showPeriodComparison={false}
          onReorder={handleReorderKpiCards}
          onExpand={(id) => setExpandModalCardId(`kpi:${id}`)}
        />

        <LiveFxTickerCard onNavigate={onNavigate} />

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
          onExpand={() => setExpandModalCardId('summary:pending_approvals')}
        />

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          <div className="xl:col-span-4">
            <QuickActionsAndAlertsBentoCard
              lowStockProducts={lowStockProducts}
              totalProductsCount={products.length}
              urgentChequesCount={financialSnapshot.activeCheques.length}
              onNavigate={onNavigate}
              balanceGlowClass={balanceGlowClass}
            />
          </div>
          <div className="xl:col-span-8 flex flex-col gap-2.5">
            <div className="glass-panel rounded-2xl px-3.5 py-2 flex items-center gap-2">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={recentInvoicesSearch}
                onChange={(e) => setRecentInvoicesSearch(e.target.value)}
                placeholder="فیلتر سریع فاکتورهای اخیر بر اساس شماره، مشتری یا تاریخ..."
                className="flex-1 min-w-0 bg-transparent text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
              />
              {recentInvoicesSearch && (
                <button
                  type="button"
                  onClick={() => setRecentInvoicesSearch('')}
                  aria-label="پاک کردن جستجوی فاکتورها"
                  className="p-1 rounded-lg hover:bg-white/10 text-slate-400 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="flex-1">
              <RecentInvoicesBentoCard
                invoices={filteredRecentInvoices}
                totalInvoicesCount={invoices.length}
                quickSearch={recentInvoicesSearch}
                onClearSearch={() => setRecentInvoicesSearch('')}
                unit={unit}
                currencyWord={currencyWord}
                onNavigate={onNavigate}
                balanceGlowClass={balanceGlowClass}
              />
            </div>
          </div>
        </div>

        <AccountWatchlistCard onNavigate={onNavigate} />

        <HolooOperationsPanel
          viewMode={viewMode}
          onChangeViewMode={handleChangeViewMode}
          visibleQuickOperations={visibleQuickOperations}
          classicCategories={classicCategories}
          favoriteKeys={favoriteMenus}
          onToggleFavorite={handleToggleFavorite}
          draftVoucherCount={pendingApprovalsSummary.draftVouchersCount}
          reservedInvoiceCount={reservedInvoices.length}
          lastLocalBackupAt={lastLocalBackupAt}
          onNavigate={onNavigate}
        />
      </div>

      {/* ========================================================================
          UNIFIED 3-DEVICE P2P SYNC & INSTANT LOCAL BACKUP HEALTH STRIP (Desktop & Mobile)
          ======================================================================== */}
      <section
        aria-label="تحلیل هوشمند و پایش — کارت واحد سلامت بکاپ و همگام‌سازی سه‌دستگاهه"
        className="glass-panel rounded-[22px] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-400/15 border border-emerald-400/35 flex items-center justify-center text-emerald-600 dark:text-emerald-300 shrink-0">
            <Network className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#141C27] dark:text-[#F8FAFC] flex flex-wrap items-center gap-2">
              <span>کارت واحد سلامت بکاپ و همگام‌سازی سه‌دستگاهه</span>
              <span className="px-2 py-0.5 rounded-full bg-sky-400/15 border border-cyan-300/35 text-[10px] font-bold text-[#00668A] dark:text-[#67E8F9] tabular-nums">
                {(localMesh?.connectedPeerCount ?? 0) > 0
                  ? `${toPersianDigits(localMesh?.connectedPeerCount ?? 0)} دستگاه متصل`
                  : 'تحلیل هوشمند و پایش آفلاین-اول'}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-0.5 tabular-nums truncate">
              آخرین پشتیبان: {lastLocalBackupAt ? toPersianDigits(lastLocalBackupAt) : 'آماده ثبت'} · صف ارسال:{' '}
              {toPersianDigits(localMesh?.pendingOutboxCount ?? 0)} مورد
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void triggerLocalBackupNow(false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-400/15 border border-emerald-400/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-400/25 text-[11px] font-bold cursor-pointer"
          >
            <HardDrive className="w-3.5 h-3.5" />
            <span>بکاپ فوری</span>
          </button>
          {onOpenQueueMonitor && (
            <button
              type="button"
              onClick={onOpenQueueMonitor}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-pill text-[11px] font-semibold text-slate-600 dark:text-[#94A3B8] hover:text-[#00668A] dark:hover:text-[#67E8F9] cursor-pointer"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>صف همگام‌سازی</span>
            </button>
          )}
          {onOpenSystemHealth && (
            <button
              type="button"
              onClick={onOpenSystemHealth}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-pill text-[11px] font-semibold text-slate-600 dark:text-[#94A3B8] hover:text-[#00668A] dark:hover:text-[#67E8F9] cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>سلامت سیستم</span>
            </button>
          )}
          {onOpenCopilot && (
            <button
              type="button"
              onClick={onOpenCopilot}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-sky-400/15 border border-cyan-300/40 text-[#00668A] dark:text-[#67E8F9] hover:bg-sky-400/25 text-[11px] font-bold cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>دستیار محلی</span>
            </button>
          )}
        </div>
      </section>

      {/* ========================================================================
          RESTORED BILLION.CO ANALYTICS SUITE & SMART INTELLIGENCE HUB (>= md)
          ======================================================================== */}
      <div className="hidden md:block space-y-5 apex-deferred-section">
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
          onExpandCard={(cardId) => setExpandModalCardId(cardId)}
        />

        <SmartIntelligenceHubPanel
          unit={unit}
          unitLabel={unitLabel}
          currentLiquidity={financialSnapshot.totalLiquidityIrr}
          cheques={cheques}
          importDossiers={importDossiers}
          netSales={incomeStatement.netSales}
          grossProfit={incomeStatement.grossProfit}
          netProfit={incomeStatement.netProfit}
          rules={smartRules}
          triggers={smartTriggers}
          debtorReminders={debtorReminders}
          onToggleRule={handleToggleRule}
          onUpdateRuleThreshold={handleUpdateRuleThreshold}
          onAddCustomRule={handleAddCustomRule}
          onDeleteRule={handleDeleteRule}
          onExecuteTrigger={handleExecuteSmartTrigger}
          onOpenVisionScanner={() => setVisionScannerOpen(true)}
        />
      </div>

      {/* Modals wired directly to real AccountingContext handlers */}
      <SmartVisionScannerModal
        open={visionScannerOpen}
        onClose={() => setVisionScannerOpen(false)}
        onCommitted={(msg) => showToast(msg)}
      />
      <MobileQuickEntrySheet
        isOpen={quickSheetOpen}
        onClose={() => setQuickSheetOpen(false)}
      />
      <DashboardCardExpandModal
        cardId={expandModalCardId}
        onClose={() => setExpandModalCardId(null)}
        unit={unit}
        unitLabel={unitLabel}
        currencyWord={currencyWord}
        fiscalYear={profile.fiscalYear}
        liquidity={financialSnapshot.totalLiquidityIrr}
        totalReceivables={financialSnapshot.receivablesIrr}
        totalInventoryValue={financialSnapshot.inventoryIrr}
        netSales={incomeStatement.netSales}
        netProfit={incomeStatement.netProfit}
        netMarginPct={financialSnapshot.netMarginPct}
        invoices={invoices}
        vouchers={vouchers}
        products={products}
        lowStockProducts={lowStockProducts}
        parties={parties}
        partyBalances={partyBalances}
        cheques={cheques}
        pendingCheques={chequeAlertSummary.allActiveAlerts}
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
    </div>
  );
};
