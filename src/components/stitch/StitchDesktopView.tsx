import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  Briefcase,
  CalendarDays,
  Calculator,
  Camera,
  ChevronDown,
  ChevronLeft,
  Coins,
  Command,
  Eye,
  EyeOff,
  Factory,
  FileCheck2,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  HardDrive,
  Landmark,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  Maximize2,
  Minimize2,
  MessageSquareText,
  Moon,
  Network,
  Package,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Receipt,
  RotateCcw,
  Scale,
  ScanLine,
  Search,
  Settings,
  ShieldCheck,
  Ship,
  SlidersHorizontal,
  Sparkles,
  Store,
  Sun,
  TrendingUp,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { useAccounting } from '../../context/AccountingContext';
import { useWorkspaceExtensions } from '../../context/WorkspaceExtensionsContext';
import { formatCompactMoney, formatMoney, getTodayShamsi, toPersianDigits } from '../../shared/format';
import { computeChequeAlerts, useChequeAlertPreferences } from '../../lib/chequeAlerts';
import {
  loadDashboardLayout,
  reorderIds,
  saveDashboardLayout,
  type DashboardKpiCardId,
} from '../../lib/dashboardLayout';
import {
  buildPendingApprovalItems,
  computePendingApprovalsSummary,
} from '../../lib/pendingApprovalsSummary';
import {
  auditPendingApprovalItems,
  buildDebtorReminderMessages,
  evaluateSmartRules,
  loadSmartRules,
  saveSmartRules,
  type SmartAutomationRule,
  type SmartRuleTrigger,
} from '../../lib/smartAutomationEngine';
import {
  computeCashFlowLiquidityRadar,
  loadDashboardViewMode,
  saveDashboardViewMode,
  type DashboardViewMode,
} from '../../lib/smartIntelligence';
import { fuzzyFilterAndRank } from '../../lib/fuzzySearch';
import { RBAC_ROLE_LABELS } from '../../lib/enterpriseAccounting';
import { getBreadcrumbLabel } from '../../lib/holooMenuTree';
import { Z_LAYER } from '../../lib/zIndex';
import type { Account, ActiveModule, CurrencyUnit } from '../../types/accounting';
import type { LocalFirstMeshController } from '../../hooks/useLocalFirstMeshSync';
import { SmartVisionScannerModal } from '../dashboard/SmartVisionScannerModal';
import { CashflowSimulatorCard } from '../CashflowSimulatorCard';
import { ChequeCashflowCalendar } from '../ChequeCashflowCalendar';
import { BankSmsParserModal } from '../BankSmsParserModal';
import { MobileQuickEntrySheet } from '../MobileQuickEntrySheet';
import {
  getBalanceGlowClass,
  MorningSmartBriefingBar,
  type BalanceGlowLevel,
} from '../dashboard/OfflineIntelligenceBentoSection';
import { BentoSummaryCards, type BentoSummaryCardItem } from '../dashboard/BentoSummaryCards';
import { AccountWatchlistCard } from '../dashboard/AccountWatchlistCard';
import { LiveFxTickerCard } from '../LiveFxTickerCard';
import { PendingApprovalSummaryCards } from '../dashboard/PendingApprovalSummaryCards';
import { QuickActionsAndAlertsBentoCard } from '../dashboard/QuickActionsAndAlertsBentoCard';
import { RecentInvoicesBentoCard } from '../dashboard/RecentInvoicesBentoCard';
import {
  HolooOperationsPanel,
  type ClassicCategoryBlock,
  type QuickOperationTile,
} from '../dashboard/HolooOperationsPanel';
import { AnalyticsSuitePanel } from '../dashboard/AnalyticsSuitePanel';
import { SmartIntelligenceHubPanel } from '../dashboard/SmartIntelligenceHubPanel';
import {
  DashboardCardExpandModal,
  type BankBalanceDatum,
  type CashFlowDatum,
  type DashboardExpandableCardId,
  type ExpensePieDatum,
  type PnlBarDatum,
} from '../dashboard/DashboardCardExpandModal';
import financeDirectorAvatar from '../../assets/images/avatar_finance_director_1795265732394.jpg';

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
type BentoWidgetId = 'command-center' | 'monthly-bars' | 'moadian-alerts' | 'cashflow-forecast' | 'financial-overview' | 'asset-donut' | 'bank-sms-alerts' | 'financial-calendar';
type BentoColSpan = 4 | 6 | 8 | 12;

interface BentoWidgetPref {
  id: BentoWidgetId;
  label: string;
  span: BentoColSpan;
  hidden: boolean;
}

const BENTO_LAYOUT_STORAGE_KEY = 'billion_bento_layout_v1';

const DEFAULT_BENTO_LAYOUT: BentoWidgetPref[] = [
  { id: 'command-center', label: 'مرکز فرماندهی مالی و عملیات', span: 8, hidden: false },
  { id: 'monthly-bars', label: 'روند درآمد و فروش ماهانه', span: 4, hidden: false },
  { id: 'moadian-alerts', label: 'ارسال به سامانه مودیان', span: 4, hidden: false },
  { id: 'cashflow-forecast', label: 'پیش‌بینی هوشمند جریان نقدینگی', span: 4, hidden: false },
  { id: 'financial-overview', label: 'نمای کلی مالی', span: 4, hidden: false },
  { id: 'asset-donut', label: 'ترکیب دارایی و نقدینگی', span: 4, hidden: false },
  { id: 'bank-sms-alerts', label: 'اعلان‌ها و پیامک‌های بانکی', span: 4, hidden: false },
  { id: 'financial-calendar', label: 'تقویم هوشمند مالی و رویدادها', span: 4, hidden: false },
];

function loadBentoLayout(): BentoWidgetPref[] {
  if (typeof window === 'undefined') return DEFAULT_BENTO_LAYOUT;
  try {
    const raw = window.localStorage.getItem(BENTO_LAYOUT_STORAGE_KEY);
    if (!raw) return DEFAULT_BENTO_LAYOUT;
    const parsed = JSON.parse(raw) as Partial<BentoWidgetPref>[];
    if (!Array.isArray(parsed)) return DEFAULT_BENTO_LAYOUT;

    const validIds = new Set(DEFAULT_BENTO_LAYOUT.map((w) => w.id));
    const seen = new Set<string>();
    const hydrated: BentoWidgetPref[] = [];

    for (const item of parsed) {
      if (
        !item ||
        typeof item.id !== 'string' ||
        !validIds.has(item.id as BentoWidgetId) ||
        seen.has(item.id)
      ) continue;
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

    for (const fallback of DEFAULT_BENTO_LAYOUT) {
      if (!seen.has(fallback.id)) hydrated.push(fallback);
    }
    return hydrated.length ? hydrated : DEFAULT_BENTO_LAYOUT;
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

/**
 * Zero-blur solid dark translucent card surface (rgba(18, 28, 42, 0.88)) for 60fps desktop scrolling.
 * backdrop-filter: blur() is strictly reserved for the top capsule header and right-hand floating rail.
 */
const STITCH_CARD_SURFACE =
  'backdrop-blur-none bg-white/95 dark:bg-[rgba(18,28,42,0.88)] theme-paper:bg-[#fdfaf2]/95 border border-slate-200/80 dark:border-white/12 shadow-[0_14px_32px_-14px_rgba(0,0,0,0.48)]';
const STITCH_SUBCARD_SURFACE =
  'backdrop-blur-none bg-slate-50/95 dark:bg-[rgba(22,34,51,0.88)] theme-paper:bg-[#f4edde]/92 border border-slate-200/75 dark:border-white/10';
const STITCH_PILL_SURFACE =
  'backdrop-blur-none bg-white/90 dark:bg-[rgba(18,28,42,0.88)] theme-paper:bg-[#fdfaf2]/95 border border-slate-200/80 dark:border-white/12';

const FLOATING_CHROME_BLUR_STYLE: React.CSSProperties = {
  backdropFilter: 'blur(24px)',
  WebkitBackdropFilter: 'blur(24px)',
};

interface StitchRailNavItem {
  id: string;
  label: string;
  shortLabel: string;
  module: ActiveModule;
  intent?: string;
  subKey?: string;
  icon: React.ComponentType<{ className?: string }>;
  capacityPct?: number;
  capColor?: string;
  shortcut?: string;
}

const STITCH_RAIL_ITEMS: StitchRailNavItem[] = [
  { id: 'overview', label: 'داشبورد', shortLabel: 'داشبورد', module: 'dashboard', intent: 'executive', subKey: 'dash-overview', icon: LayoutDashboard, capacityPct: 92, capColor: 'bg-sky-400', shortcut: 'F10' },
  { id: 'insights', label: 'تحلیل نقدینگی', shortLabel: 'تحلیل', module: 'dashboard', intent: 'analytics', subKey: 'dash-analytics', icon: TrendingUp, capacityPct: 86, capColor: 'bg-cyan-300' },
  { id: 'invoices', label: 'فاکتورها و فروش', shortLabel: 'فاکتورها', module: 'invoices', subKey: 'inv-sale', icon: Receipt, capacityPct: 78, capColor: 'bg-emerald-400', shortcut: 'F2' },
  { id: 'vouchers', label: 'اسناد حسابداری', shortLabel: 'اسناد', module: 'vouchers', subKey: 'voucher-list', icon: BookOpen, capacityPct: 84, capColor: 'bg-sky-400', shortcut: 'F3' },
  { id: 'treasury', label: 'خزانه و چک‌ها', shortLabel: 'خزانه', module: 'treasury', subKey: 'tr-cheques', icon: Landmark, capacityPct: 68, capColor: 'bg-amber-400', shortcut: 'F7' },
  { id: 'accounts', label: 'کدینگ حساب‌ها', shortLabel: 'حساب‌ها', module: 'accounts', subKey: 'accounts-all', icon: FileText },
  { id: 'parties', label: 'طرف‌حساب‌ها', shortLabel: 'اشخاص', module: 'parties', subKey: 'parties', icon: Users, shortcut: 'F5' },
  { id: 'inventory', label: 'انبار و کالا', shortLabel: 'انبار', module: 'inventory', subKey: 'inv-products', icon: Package, capacityPct: 72, capColor: 'bg-emerald-400', shortcut: 'F6' },
  { id: 'reports', label: 'گزارش‌های مالی', shortLabel: 'گزارش‌ها', module: 'reports', subKey: 'rep-trial', icon: BarChart3, shortcut: 'F9' },
  { id: 'audit', label: 'حسابرسی و کنترل', shortLabel: 'حسابرسی', module: 'audit', subKey: 'audit-center', icon: ShieldCheck },
  { id: 'currencies', label: 'ارز و تسعیر', shortLabel: 'ارز', module: 'currencies', subKey: 'tr-fx-reval', icon: Coins },
  { id: 'finance-ops', label: 'تنخواه و وام', shortLabel: 'تنخواه', module: 'finance-ops', subKey: 'fin-petty', icon: Layers },
  { id: 'warehouse-crm', label: 'انبار تخصصی و اقساط', shortLabel: 'اقساط', module: 'warehouse-crm', subKey: 'wh-dyelots', icon: Store },
  { id: 'commercial', label: 'بازرگانی و واردات', shortLabel: 'واردات', module: 'commercial', subKey: 'comm-imports', icon: Ship },
  { id: 'corporate', label: 'حقوق و عملیات', shortLabel: 'حقوق', module: 'corporate', subKey: 'corp-payroll', icon: Briefcase, shortcut: 'F8' },
  { id: 'studio', label: 'استودیو برند', shortLabel: 'استودیو', module: 'studio', subKey: 'tool-studio', icon: Palette },
  { id: 'settings', label: 'تنظیمات سیستم', shortLabel: 'تنظیمات', module: 'settings', subKey: 'tool-settings', icon: Settings },
];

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

  const commitQuickAmount = async (numericAmount: number) => {
    if (!numericAmount || numericAmount <= 0) {
      showToast('لطفاً مبلغ معتبر وارد کنید.');
      return;
    }
    if (!defaultLiquidAccount || !defaultPartyId) {
      showToast('ابتدا حساب بانک/صندوق و یک طرف‌حساب تعریف کنید.');
      return;
    }
    const amountIrr = currencyUnit === 'IRT' ? numericAmount * 10 : numericAmount;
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(quickAmountText.replace(/[^\d]/g, ''));
    await commitQuickAmount(numeric);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`${STITCH_SUBCARD_SURFACE} rounded-2xl p-3.5 flex flex-col justify-between gap-2`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-[#141C27] dark:text-[#F8FAFC]">
          ثبت سریع خزانه
        </span>
        <div className="inline-flex p-0.5 rounded-full bg-slate-200/70 dark:bg-[#0B131E]/85 border border-white/10">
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
          className="flex-1 min-w-0 h-8 px-2.5 rounded-xl bg-white/85 dark:bg-[#0B131E]/80 border border-slate-300/60 dark:border-white/15 text-xs text-[#141C27] dark:text-[#F8FAFC] placeholder:text-slate-400 focus:outline-none focus:border-cyan-300 tabular-nums"
        />
        <button
          type="button"
          onClick={() => setQuickAmountText(currencyUnit === 'IRT' ? '50000000' : '500000000')}
          title="پرکردن سریع ۵۰ میلیون تومان"
          className={`${STITCH_PILL_SURFACE} h-8 px-2 rounded-lg text-[10px] font-bold text-[#00668A] dark:text-[#67E8F9] tabular-nums cursor-pointer shrink-0`}
        >
          +۵۰م
        </button>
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
        className="w-full h-7 px-2.5 rounded-lg bg-white/65 dark:bg-[#0B131E]/60 border border-slate-200/70 dark:border-white/10 text-[11px] text-[#141C27] dark:text-[#F8FAFC] placeholder:text-slate-400 focus:outline-none focus:border-cyan-300"
      />
    </form>
  );
});

export interface StitchDesktopViewProps {
  /** Renders full Spatial desktop shell (top capsule header + right glass rail + viewport). Set false when embedded inside DashboardView. */
  showShell?: boolean;
  activeModule?: ActiveModule;
  activeSubKey?: string | null;
  moduleIntent?: string;
  onNavigate: (module: ActiveModule, intent?: string, subKey?: string) => void;
  localMesh?: LocalFirstMeshController;
  onOpenCopilot?: () => void;
  onOpenQueueMonitor?: () => void;
  onOpenSystemHealth?: () => void;
  initialIntent?: string;
  clearIntent?: () => void;
  /** Non-dashboard module content when used as the primary Desktop shell in App.tsx */
  children?: React.ReactNode;
  /** Optional App shell integrations */
  backdropStyle?: React.CSSProperties;
  themeMode?: 'dark' | 'light' | 'paper';
  onCycleThemeMode?: () => void;
  onOpenBackdropModal?: () => void;
  onOpenCommandPalette?: () => void;
  onOpenActionPalette?: () => void;
  onToggleCalculator?: () => void;
  showCalculator?: boolean;
  onOpenAlertsDrawer?: () => void;
  onOpenOfflineGuide?: () => void;
  onOpenExcelImport?: () => void;
  onTriggerAvatarUpload?: () => void;
  zenTableMode?: boolean;
  onToggleZenTableMode?: () => void;
  railExpanded?: boolean;
  onToggleRailExpanded?: () => void;
  privacyBlur?: boolean;
  onTogglePrivacyBlur?: () => void;
  headerMeshSlot?: React.ReactNode;
  appearanceSlot?: React.ReactNode;
  tabsBarSlot?: React.ReactNode;
  renderExpandedNav?: () => React.ReactNode;
  urgentChequeBadgeCount?: number;
  auditBadgeCount?: number;
  className?: string;
}

export const StitchDesktopView: React.FC<StitchDesktopViewProps> = ({
  showShell = true,
  activeModule = 'dashboard',
  activeSubKey = null,
  moduleIntent,
  onNavigate,
  localMesh,
  onOpenCopilot,
  onOpenQueueMonitor,
  onOpenSystemHealth,
  initialIntent,
  clearIntent,
  children,
  backdropStyle,
  themeMode = 'dark',
  onCycleThemeMode,
  onOpenBackdropModal,
  onOpenCommandPalette,
  onOpenActionPalette,
  onToggleCalculator,
  showCalculator = false,
  onOpenAlertsDrawer,
  onOpenOfflineGuide,
  onOpenExcelImport,
  onTriggerAvatarUpload,
  zenTableMode = false,
  onToggleZenTableMode,
  railExpanded: controlledRailExpanded,
  onToggleRailExpanded,
  privacyBlur = false,
  onTogglePrivacyBlur,
  headerMeshSlot,
  appearanceSlot,
  tabsBarSlot,
  renderExpandedNav,
  urgentChequeBadgeCount,
  auditBadgeCount,
  className,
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

  // Internal fallback shell controls when StitchDesktopView is mounted standalone
  const [internalRailExpanded, setInternalRailExpanded] = useState(false);
  const isRailExpanded = controlledRailExpanded ?? internalRailExpanded;
  const handleToggleRail = () => {
    if (onToggleRailExpanded) onToggleRailExpanded();
    else setInternalRailExpanded((prev) => !prev);
  };

  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [avatarError, setAvatarError] = useState(false);

  // Dashboard interactive states
  const [activeLayer, setActiveLayer] = useState<SpatialLayerId>('overview');
  const [selectedPinId, setSelectedPinId] = useState<SpatialPinId>('treasury');
  const [scenarioMode, setScenarioMode] = useState<ScenarioMode>('normal');
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('all');
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number>(() =>
    typeof window !== 'undefined' ? Math.max(0, new Date().getMonth()) : 0
  );
  const [visionScannerOpen, setVisionScannerOpen] = useState(false);
  const [quickSheetOpen, setQuickSheetOpen] = useState(false);
  const [bentoEditMode, setBentoEditMode] = useState(true);
  const [bankSmsParserOpen, setBankSmsParserOpen] = useState(false);
  const [bentoLayout, setBentoLayout] = useState<BentoWidgetPref[]>(loadBentoLayout);
  const [viewMode, setViewMode] = useState<DashboardViewMode>(loadDashboardViewMode);
  const [dashboardLayout, setDashboardLayout] = useState(loadDashboardLayout);
  const [recentInvoicesSearch, setRecentInvoicesSearch] = useState('');
  const [expandModalCardId, setExpandModalCardId] = useState<DashboardExpandableCardId | null>(null);
  const [smartRules, setSmartRules] = useState<SmartAutomationRule[]>(loadSmartRules);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(BENTO_LAYOUT_STORAGE_KEY, JSON.stringify(bentoLayout));
    } catch {
      // ignore storage quota errors
    }
  }, [bentoLayout]);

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
        <span className="text-[10.5px] font-extrabold text-[#00668A] dark:text-[#67E8F9] flex items-center gap-1.5">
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
            className={`${STITCH_PILL_SURFACE} w-6 h-6 rounded-lg flex items-center justify-center text-slate-600 dark:text-[#F8FAFC] disabled:opacity-35 cursor-pointer`}
          >
            <ArrowRight className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => moveWidget(id, 1)}
            disabled={idx >= bentoLayout.length - 1}
            title="جابه‌جایی به بعد"
            aria-label="جابه‌جایی ویجت به بعد"
            className={`${STITCH_PILL_SURFACE} w-6 h-6 rounded-lg flex items-center justify-center text-slate-600 dark:text-[#F8FAFC] disabled:opacity-35 cursor-pointer`}
          >
            <ArrowLeft className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => cycleWidgetSpan(id)}
            title="تغییر عرض ویجت (۴ / ۶ / ۸ / ۱۲ ستون)"
            aria-label="تغییر عرض ویجت"
            className="stitch-glass-btn h-6 px-2 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Maximize2 className="w-3 h-3 text-[#38BDF8]" />
            <span>{toPersianDigits(meta.span)}/۱۲</span>
          </button>
          <button
            type="button"
            onClick={() => toggleWidgetHidden(id)}
            title="مخفی کردن این ویجت"
            aria-label="مخفی کردن ویجت"
            className="w-6 h-6 rounded-lg bg-rose-500/15 border border-rose-400/35 text-rose-400 flex items-center justify-center cursor-pointer"
          >
            <EyeOff className="w-3 h-3" />
          </button>
        </div>
      </div>
    );
  };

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

  // Live financial analytics derived strictly from AccountingContext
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
    // Keep cash desks/petty cash (101) separate from bank accounts (102).
    // Including 10102/10103 in bankIrr as well as cashIrr double-counted liquidity.
    const bankIrr = trialBalance
      .filter((r) => r.accountCode.startsWith('102'))
      .reduce((acc, r) => acc + Math.max(0, r.balanceDebit - r.balanceCredit), 0);

    const cashIrr = trialBalance
      .filter((r) => r.accountCode.startsWith('101'))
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
    // Never infer Moadian completion from unrelated vouchers: only invoices
    // carrying a tax serial count as confirmed submissions.
    const moadianPct =
      saleInvoices.length > 0
        ? Math.round((confirmedMoadianCount / saleInvoices.length) * 100)
        : 0;
    const moadianStep = Math.min(4, Math.ceil(moadianPct / 25));

    const lowStockProducts = products.filter((p) => p.stock <= (p.reorderPoint ?? 5));

    // With no recorded liabilities the coverage ratio is undefined; do not
    // substitute a fabricated percentage.
    const coverageRatioRaw =
      totalLiabilitiesIrr > 0
        ? Math.round(((totalLiquidityIrr + receivablesIrr) / totalLiabilitiesIrr) * 100)
        : 0;
    const liabilityCoveragePct = Math.max(0, Math.min(100, coverageRatioRaw));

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
      liabilityCoveragePct,
      netMarginPct,
    };
  }, [trialBalance, balanceSheet, products, cheques, invoices, vouchers.length, incomeStatement]);

  const periodRevenueIrr = useMemo(() => {
    const base = Math.max(financialSnapshot.totalRevenueIrr, financialSnapshot.totalSalesIrr);
    if (periodFilter === 'all') return base;
    const today = getTodayShamsi();
    const currentMonthPrefix = today.slice(0, 7);
    const monthSales = financialSnapshot.saleInvoices
      .filter((inv) => inv.date?.startsWith(currentMonthPrefix))
      .reduce((s, inv) => s + (inv.grandTotal || 0), 0);
    if (periodFilter === 'month') return monthSales > 0 ? monthSales : Math.round(base / 12);
    return Math.round((monthSales > 0 ? monthSales : base / 12) / 4);
  }, [financialSnapshot.totalRevenueIrr, financialSnapshot.totalSalesIrr, financialSnapshot.saleInvoices, periodFilter]);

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

  const monthlyRevenueBars = useMemo(() => {
    const fiscalYear = String(profile.fiscalYear);
    const totals = new Array<number>(12).fill(0);
    for (const inv of financialSnapshot.saleInvoices) {
      const [invoiceYear, mStr] = (inv.date || '').split('/');
      if (invoiceYear !== fiscalYear) continue;
      const idx = Number(mStr) - 1;
      if (idx >= 0 && idx < 12) {
        totals[idx] += inv.grandTotal || 0;
      }
    }
    if (totals.every((v) => v === 0)) {
      for (const voucher of vouchers) {
        if (
          voucher.status !== 'permanent' ||
          voucher.voucherType === 'opening' ||
          voucher.voucherType === 'closing'
        ) continue;
        const voucherYear = voucher.fiscalYear ? String(voucher.fiscalYear) : voucher.date?.split('/')[0];
        if (voucherYear !== fiscalYear) continue;
        const idx = Number(voucher.date?.split('/')[1]) - 1;
        if (idx >= 0 && idx < 12) {
          const rev = voucher.lines
            .filter((line) => line.accountCode.startsWith('4'))
            .reduce((sum, line) => sum + Math.max(0, (line.credit || 0) - (line.debit || 0)), 0);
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
  }, [financialSnapshot.saleInvoices, vouchers, profile.fiscalYear]);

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

  const assetMix = useMemo(() => {
    const bank = Math.max(0, financialSnapshot.bankIrr);
    const rec = Math.max(0, financialSnapshot.receivablesIrr);
    const cashInv = Math.max(0, financialSnapshot.cashIrr + financialSnapshot.inventoryIrr);
    const total = Math.max(1, bank + rec + cashInv);
    const bankPct = Math.round((bank / total) * 100);
    const recPct = Math.round((rec / total) * 100);
    const cashInvPct = Math.max(0, 100 - bankPct - recPct);
    const circumference = 2 * Math.PI * 46;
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
  }, [financialSnapshot, latestInvoice, parties, products.length, profile.currencyUnit, onNavigate]);

  const activePin = useMemo(
    () => spatialPins.find((p) => p.id === selectedPinId) || spatialPins[0],
    [spatialPins, selectedPinId]
  );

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
        sub: `${partyName}${inv.taxSerial ? ' · دارای شناسه مالیاتی' : ''}`,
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

  const balanceGlowClass = useMemo(() => getBalanceGlowClass(balanceGlowLevel), [balanceGlowLevel]);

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
        badgeText: `${toPersianDigits(financialSnapshot.liabilityCoveragePct)}٪ پوشش بدهی`,
        tone: 'indigo',
        amountAccent: 'indigo',
        subtext: `بانک‌ها ${formatCompactMoney(financialSnapshot.bankIrr, unit)} · صندوق ${formatCompactMoney(financialSnapshot.cashIrr, unit)}`,
        sparkline: [32, 38, 35, 44, 48, 52, 58, Math.max(20, financialSnapshot.liabilityCoveragePct)],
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

  const monthlyLedgerMovement = useMemo(() => {
    const fiscalYear = String(profile.fiscalYear);
    const months = Array.from({ length: 12 }, () => ({
      cashIn: 0,
      cashOut: 0,
      revenue: 0,
      expense: 0,
    }));

    for (const voucher of vouchers) {
      if (voucher.status !== 'permanent' || voucher.voucherType === 'opening' || voucher.voucherType === 'closing') {
        continue;
      }
      const voucherYear = voucher.fiscalYear ? String(voucher.fiscalYear) : voucher.date?.split('/')[0];
      if (voucherYear !== fiscalYear) continue;
      const monthIndex = Number(voucher.date?.split('/')[1]) - 1;
      if (!Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex >= 12) continue;

      for (const line of voucher.lines) {
        const debit = Math.max(0, Number(line.debit) || 0);
        const credit = Math.max(0, Number(line.credit) || 0);
        if (line.accountCode.startsWith('101') || line.accountCode.startsWith('102')) {
          months[monthIndex].cashIn += debit;
          months[monthIndex].cashOut += credit;
        }
        if (line.accountCode.startsWith('4')) {
          months[monthIndex].revenue += Math.max(0, credit - debit);
        } else if (line.accountCode.startsWith('5') || line.accountCode.startsWith('6')) {
          months[monthIndex].expense += Math.max(0, debit - credit);
        }
      }
    }
    return months;
  }, [vouchers, profile.fiscalYear]);

  const visibleLedgerMonths = useMemo(() => {
    const currentMonth = Math.max(0, Math.min(11, Number(getTodayShamsi().split('/')[1]) - 1));
    return SHAMSI_MONTHS.slice(Math.max(0, currentMonth - 5), currentMonth + 1);
  }, []);

  const cashFlowChartData: CashFlowDatum[] = useMemo(() => {
    const div = unit === 'IRT' ? 10 : 1;
    const currentMonthIndex = Math.max(0, Math.min(11, Number(getTodayShamsi().split('/')[1]) - 1));
    const yearNetMovement = monthlyLedgerMovement
      .slice(0, currentMonthIndex + 1)
      .reduce((sum, month) => sum + month.cashIn - month.cashOut, 0);
    let running = financialSnapshot.totalLiquidityIrr - yearNetMovement;
    return visibleLedgerMonths.map((month) => {
      const movement = monthlyLedgerMovement[Number(month.key) - 1];
      running += movement.cashIn - movement.cashOut;
      return {
        month: month.full,
        ورودی: Math.round(movement.cashIn / div),
        خروجی: Math.round(movement.cashOut / div),
        مانده: Math.round(running / div),
      };
    });
  }, [monthlyLedgerMovement, visibleLedgerMonths, financialSnapshot.totalLiquidityIrr, unit]);

  const pnlBarData: PnlBarDatum[] = useMemo(() => {
    const div = unit === 'IRT' ? 10 : 1;
    return visibleLedgerMonths.map((month) => {
      const movement = monthlyLedgerMovement[Number(month.key) - 1];
      const revenue = Math.round(movement.revenue / div);
      const expense = Math.round(movement.expense / div);
      return {
        month: month.full,
        درآمد: revenue,
        هزینه: expense,
        سود: revenue - expense,
      };
    });
  }, [monthlyLedgerMovement, visibleLedgerMonths, unit]);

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
    showToast(next === 'IRT' ? 'واحد نمایش به «تومان» تغییر یافت.' : 'واحد نمایش به «ریال» تغییر یافت.');
  };

  const activeMonthBar = monthlyRevenueBars[hoveredMonthIdx] || monthlyRevenueBars[0];

  const liabilityCoverageArcPath = useMemo(() => {
    const pctFrac = Math.max(0.05, Math.min(1, financialSnapshot.liabilityCoveragePct / 100));
    const angle = Math.PI * (1 - pctFrac);
    const endX = (60 + 46 * Math.cos(angle)).toFixed(1);
    const endY = (60 - 46 * Math.sin(angle)).toFixed(1);
    return `M 14 60 A 46 46 0 0 1 ${endX} ${endY}`;
  }, [financialSnapshot.liabilityCoveragePct]);

  const pinToneClasses = (tone: 'cyan' | 'emerald' | 'amber' | 'coral', isSelected: boolean) => {
    if (isSelected) {
      return 'bg-sky-400/25 border-cyan-300 text-[#00668A] dark:text-[#67E8F9] active-card-glow';
    }
    switch (tone) {
      case 'emerald':
        return `${STITCH_PILL_SURFACE} border-emerald-400/35 text-emerald-700 dark:text-emerald-300 hover:border-emerald-300`;
      case 'amber':
        return `${STITCH_PILL_SURFACE} border-amber-400/35 text-amber-700 dark:text-amber-300 hover:border-amber-300`;
      case 'coral':
        return `${STITCH_PILL_SURFACE} border-rose-400/40 text-rose-600 dark:text-rose-300 hover:border-rose-300`;
      default:
        return `${STITCH_PILL_SURFACE} border-cyan-300/35 text-[#00668A] dark:text-[#67E8F9] hover:border-cyan-300`;
    }
  };

  const urgentChequesAlertCount = urgentChequeBadgeCount ?? chequeAlertSummary.urgentAlerts.length;
  const totalAuditBadge = auditBadgeCount ?? auditReport.errorCount + auditReport.warningCount;
  const breadcrumbText = getBreadcrumbLabel(activeModule, activeSubKey ?? null);

  const dashboardBody = (
    <div className={className ? `${className} spatial-stitch-dashboard space-y-4 pb-2` : 'spatial-stitch-dashboard space-y-4 pb-2'} dir="rtl">
      {/* MODULAR LAYOUT CONTROL BAR & PRESERVED BILLION.CO FROSTED TOOLS */}
      <div className={`${STITCH_CARD_SURFACE} rounded-full px-4 py-2 flex flex-wrap items-center justify-between gap-2`}>
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#141C27] dark:text-[#F8FAFC] shrink-0">
            <LayoutGrid className="w-3.5 h-3.5 text-[#00668A] dark:text-[#67E8F9]" />
            <span>چیدمان ماژولار ویجت‌ها</span>
          </span>
          <span className="h-3.5 w-px bg-slate-300/60 dark:bg-white/15" aria-hidden="true" />
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setVisionScannerOpen(true)}
              className="stitch-glass-btn rounded-full px-3 py-1 text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <ScanLine className="w-3.5 h-3.5 text-[#38BDF8]" />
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
              onClick={() => {
                if (onToggleCalculator) onToggleCalculator();
                else if (typeof window !== 'undefined') window.dispatchEvent(new Event('apex:open-calculator'));
              }}
              className="stitch-glass-btn rounded-full px-3 py-1 text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Calculator className="w-3.5 h-3.5 text-[#00668A] dark:text-[#67E8F9]" />
              <span>ماشین‌حساب شناور</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (onOpenExcelImport) onOpenExcelImport();
                else if (typeof window !== 'undefined') window.dispatchEvent(new Event('apex:open-excel-import'));
              }}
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
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-700 dark:text-amber-300 text-[10.5px] font-bold cursor-pointer"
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
              className={`${STITCH_PILL_SURFACE} inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold text-slate-600 dark:text-[#94A3B8] hover:text-white cursor-pointer`}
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
                ? 'bg-[#00668A] dark:bg-sky-400 text-white dark:text-[#00354A] cyan-glow'
                : `${STITCH_PILL_SURFACE} text-[#00668A] dark:text-[#67E8F9] hover:border-cyan-300/60`
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{bentoEditMode ? 'اتمام سفارشی‌سازی' : 'سفارشی‌سازی چیدمان'}</span>
          </button>
        </div>
      </div>

      {bentoEditMode && (
        <section aria-label="پنل مدیریت پویای ویجت‌ها و نمودارها" className={`${STITCH_CARD_SURFACE} rounded-[24px] p-3 sm:p-4 flex flex-col gap-3`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <SlidersHorizontal className="w-4 h-4 text-[#38BDF8] shrink-0" />
              <h2 className="text-xs font-extrabold text-[#141C27] dark:text-[#F8FAFC] truncate">پنل مدیریت پویای ویجت‌ها و نمودارها</h2>
            </div>
            <span className="text-[10px] text-slate-500 dark:text-[#94A3B8] shrink-0 tabular-nums">{toPersianDigits(bentoLayout.filter((w) => !w.hidden).length)} از {toPersianDigits(bentoLayout.length)} ویجت فعال</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
            {bentoLayout.map((widget, idx) => (
              <div key={widget.id} className={`${STITCH_SUBCARD_SURFACE} rounded-xl px-2.5 py-2 flex items-center justify-between gap-2 min-w-0 ${widget.hidden ? 'opacity-55' : ''}`}>
                <div className="min-w-0">
                  <div className="text-[10.5px] font-bold text-slate-800 dark:text-slate-100 truncate">{widget.label}</div>
                  <div className="text-[9px] text-slate-500 dark:text-slate-400 mt-0.5">{widget.hidden ? 'مخفی' : 'نمایش'} · {toPersianDigits(widget.span)} ستون</div>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button type="button" onClick={() => toggleWidgetHidden(widget.id)} aria-label={widget.hidden ? `نمایش ${widget.label}` : `مخفی کردن ${widget.label}`} title={widget.hidden ? 'نمایش ویجت' : 'مخفی کردن ویجت'} className="w-7 h-7 rounded-lg stitch-glass-btn inline-flex items-center justify-center">
                    {widget.hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                  <button type="button" onClick={() => moveWidget(widget.id, -1)} disabled={idx === 0} aria-label={`جابجایی ${widget.label} به قبل`} className="w-7 h-7 rounded-lg stitch-glass-btn inline-flex items-center justify-center disabled:opacity-30">
                    <ArrowRight className="w-3 h-3" />
                  </button>
                  <button type="button" onClick={() => moveWidget(widget.id, 1)} disabled={idx === bentoLayout.length - 1} aria-label={`جابجایی ${widget.label} به بعد`} className="w-7 h-7 rounded-lg stitch-glass-btn inline-flex items-center justify-center disabled:opacity-30">
                    <ArrowLeft className="w-3 h-3" />
                  </button>
                  <button type="button" onClick={() => cycleWidgetSpan(widget.id)} aria-label={`تغییر عرض ${widget.label}`} title="تغییر عرض ویجت" className="min-w-7 h-7 px-1 rounded-lg stitch-glass-btn text-[9px] font-bold tabular-nums">{toPersianDigits(widget.span)}</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ASYMMETRIC TWO-ZONE BENTO GRID (Matches stitch-reference/billion.co_1.html) */}
      <div className="grid grid-cols-12 gap-4 items-stretch">
        {/* ZONE A (8 cols): INTERACTIVE SPATIAL COMMAND CENTER */}
        {!getWidgetMeta('command-center').hidden && (
          <section
            style={getWidgetOrderStyle('command-center')}
            className={`${getBentoSpanClass(getWidgetMeta('command-center').span, false, true)} spatial-command-center-card ${STITCH_CARD_SURFACE} rounded-[26px] p-5 relative overflow-hidden flex flex-col justify-between gap-4 min-h-[455px] ${
              bentoEditMode ? 'ring-1 ring-cyan-300/50' : ''
            }`}
          >
            {renderWidgetEditBar('command-center')}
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
                <div className={`${STITCH_SUBCARD_SURFACE} inline-flex items-center p-0.5 rounded-full`}>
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
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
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
                  className={`${STITCH_PILL_SURFACE} inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold text-[#00668A] dark:text-[#67E8F9] hover:border-cyan-300/60 transition-colors cursor-pointer`}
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

            {/* Interactive Spatial Status Pins */}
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
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-bold transition-colors duration-150 cursor-pointer ${pinToneClasses(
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

            {/* 3-Column Solid Translucent Telemetry & Quick-Entry Strip */}
            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-3 gap-3">
              <div className={`${STITCH_SUBCARD_SURFACE} rounded-2xl p-3.5 flex flex-col justify-between gap-2.5`}>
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
                      className="h-full rounded-full bg-gradient-to-l from-cyan-300 to-sky-400"
                      style={{ width: `${Math.max(12, Math.min(100, financialSnapshot.liabilityCoveragePct))}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className={`${STITCH_SUBCARD_SURFACE} rounded-2xl p-3.5 flex flex-col justify-between gap-2.5`}>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">
                    سناریوی نقدینگی
                  </span>
                  <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-slate-200/70 dark:bg-[#0B131E]/85 border border-white/10">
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

              <QuickTreasuryTile
                currencyUnit={profile.currencyUnit}
                defaultLiquidAccount={defaultLiquidAccount}
                defaultPartyId={parties[0]?.id}
                recordQuickTreasury={recordQuickTreasury}
                showToast={showToast}
              />
            </div>

            {/* Bottom Command Row: Active Pin Inspector + 4-Layer Switcher */}
            <div className="relative z-10 flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-3 pt-1">
              <div className={`${STITCH_SUBCARD_SURFACE} active-card-glow flex-1 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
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

              <div className={`${STITCH_SUBCARD_SURFACE} flex sm:flex-col gap-1 p-1 rounded-2xl shrink-0`}>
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

        {/* ZONE B (4 cols): FINANCIAL OVERVIEW 2x2 SUBGRID */}
        {!getWidgetMeta('financial-overview').hidden && (
          <section
            aria-label="وضعیت مالی و حساب‌ها"
            style={getWidgetOrderStyle('financial-overview')}
            className={`${getBentoSpanClass(getWidgetMeta('financial-overview').span, true, false)} ${STITCH_CARD_SURFACE} rounded-[26px] p-5 flex flex-col justify-between gap-4 ${
              bentoEditMode ? 'ring-1 ring-cyan-300/50' : ''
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
                className={`${STITCH_PILL_SURFACE} px-3 py-1 rounded-full text-[11px] font-bold text-[#00668A] dark:text-[#67E8F9] hover:border-cyan-300/50 cursor-pointer`}
              >
                واحد: {profile.currencyUnit === 'IRT' ? 'تومان' : 'ریال'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 flex-1">
              <button
                type="button"
                onClick={() => onNavigate('reports', 'pnl', 'rep-pnl')}
                className={`${STITCH_SUBCARD_SURFACE} rounded-2xl p-3.5 flex flex-col justify-between gap-2 text-right hover:border-emerald-400/45 transition-colors cursor-pointer`}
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
                    <linearGradient id="stitchDashEmeraldGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#34D399" stopOpacity="0.35" />
                      <stop offset="100%" stopColor="#34D399" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M0 28 C25 26, 35 18, 55 20 C75 22, 95 8, 140 4 L140 36 L0 36 Z"
                    fill="url(#stitchDashEmeraldGrad)"
                  />
                  <path
                    d="M0 28 C25 26, 35 18, 55 20 C75 22, 95 8, 140 4"
                    stroke="#34D399"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('treasury', 'cheques', 'tr-cheques')}
                className={`${STITCH_SUBCARD_SURFACE} rounded-2xl p-3.5 flex flex-col justify-between gap-2 text-right hover:border-amber-400/45 transition-colors cursor-pointer`}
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

              <button
                type="button"
                onClick={() => onNavigate('vouchers', '', 'voucher-list')}
                className={`${STITCH_SUBCARD_SURFACE} rounded-2xl p-3.5 flex flex-col justify-between gap-2 text-right hover:border-cyan-300/45 transition-colors cursor-pointer`}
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
                    <linearGradient id="stitchDashCyanGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.35" />
                      <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M0 30 C30 28, 50 12, 80 16 C105 19, 120 10, 140 6 L140 36 L0 36 Z"
                    fill="url(#stitchDashCyanGrad)"
                  />
                  <path
                    d="M0 30 C30 28, 50 12, 80 16 C105 19, 120 10, 140 6"
                    stroke="#38BDF8"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('reports', 'balance', 'rep-balance')}
                className={`${STITCH_SUBCARD_SURFACE} rounded-2xl p-3.5 flex flex-col justify-between gap-1 text-right hover:border-cyan-300/45 transition-colors cursor-pointer`}
              >
                <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                  نسبت نقدینگی و مطالبات به بدهی‌ها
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
                      d={liabilityCoverageArcPath}
                      fill="none"
                      stroke="#67E8F9"
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeDasharray="3 5"
                    />
                  </svg>
                  <span className="text-lg font-black text-[#00668A] dark:text-[#67E8F9] tabular-nums -mt-5">
                    {toPersianDigits(financialSnapshot.liabilityCoveragePct)}٪
                  </span>
                </div>
              </button>
            </div>
          </section>
        )}

        {/* ROW 2 — CARD 1 (4 cols): SEGMENTED RADIAL DONUT GAUGE */}
        {!getWidgetMeta('asset-donut').hidden && (
          <article
            style={getWidgetOrderStyle('asset-donut')}
            className={`${getBentoSpanClass(getWidgetMeta('asset-donut').span)} ${STITCH_CARD_SURFACE} rounded-[26px] p-5 flex flex-col justify-between gap-4 ${
              bentoEditMode ? 'ring-1 ring-cyan-300/50' : ''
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
                  <circle cx="60" cy="60" r="46" fill="none" stroke="rgba(148,163,184,0.14)" strokeWidth="13" />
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
            className={`${getBentoSpanClass(getWidgetMeta('monthly-bars').span)} ${STITCH_CARD_SURFACE} rounded-[26px] p-5 flex flex-col justify-between gap-3 ${
              bentoEditMode ? 'ring-1 ring-cyan-300/50' : ''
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
                className={`${STITCH_PILL_SURFACE} px-3 py-1 rounded-full text-[11px] font-semibold text-[#00668A] dark:text-[#67E8F9] hover:border-cyan-300/50 cursor-pointer`}
              >
                ۱۲ ماه سال {toPersianDigits(profile.fiscalYear)}
              </button>
            </div>

            <div className="relative pt-10">
              <div className={`${STITCH_PILL_SURFACE} absolute top-0 left-2 rounded-full px-3 py-1 border-cyan-300/45 cyan-glow z-10`}>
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
                        className={`w-full rounded-t-full transition-colors duration-150 ${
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

        {/* ROW 2 — CARD 3 (4 cols): 4-STEP MOADIAN PROGRESS + URGENT CHEQUES & ACTIVITY FEED */}
        {!getWidgetMeta('moadian-alerts').hidden && (
          <div
            style={getWidgetOrderStyle('moadian-alerts')}
            className={`${getBentoSpanClass(getWidgetMeta('moadian-alerts').span)} flex flex-col gap-4 ${
              bentoEditMode ? 'rounded-[26px] ring-1 ring-cyan-300/50 p-1' : ''
            }`}
          >
            {renderWidgetEditBar('moadian-alerts')}
            <section className={`${STITCH_CARD_SURFACE} rounded-[24px] p-4 flex flex-col gap-3`}>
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
                    className={`h-2.5 rounded-full transition-colors ${
                      step <= financialSnapshot.moadianStep
                        ? 'bg-[#00668A] dark:bg-sky-400 cyan-glow'
                        : 'bg-slate-200 dark:bg-white/10'
                    }`}
                  />
                ))}
              </div>
            </section>

            <section
              aria-label="پیگیری‌ها و عملیات روزانه"
              className={`${STITCH_CARD_SURFACE} rounded-[24px] p-4 flex-1 flex flex-col gap-2.5`}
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
                    className={`${STITCH_SUBCARD_SURFACE} rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2`}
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
                    className={`${STITCH_SUBCARD_SURFACE} w-full rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2 text-right hover:border-cyan-300/40 transition-colors cursor-pointer`}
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
      {!getWidgetMeta('cashflow-forecast').hidden && (
        <section style={getWidgetOrderStyle('cashflow-forecast')} className={`${getBentoSpanClass(getWidgetMeta('cashflow-forecast').span)} ${STITCH_CARD_SURFACE} rounded-[24px] p-3 sm:p-4 flex flex-col gap-3 ${bentoEditMode ? 'ring-1 ring-cyan-300/50' : ''}`}>
          {renderWidgetEditBar('cashflow-forecast')}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2"><Activity className="w-4 h-4 text-[#38BDF8]" /><h3 className="text-xs font-extrabold text-slate-900 dark:text-white">پیش‌بینی هوشمند جریان نقدینگی</h3></div>
            <span className="text-[10px] font-bold text-sky-700 dark:text-sky-300">What-If</span>
          </div>
          <div className="stitch-cashflow-simulator"><CashflowSimulatorCard /></div>
        </section>
      )}

      {!getWidgetMeta('bank-sms-alerts').hidden && (
        <section style={getWidgetOrderStyle('bank-sms-alerts')} aria-label="اعلان‌ها و پیامک‌های بانکی" className={`${getBentoSpanClass(getWidgetMeta('bank-sms-alerts').span)} ${STITCH_CARD_SURFACE} rounded-[24px] p-4 flex flex-col justify-between gap-3 ${bentoEditMode ? 'ring-1 ring-cyan-300/50' : ''}`}>
          {renderWidgetEditBar('bank-sms-alerts')}
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-sky-400/15 border border-sky-300/30 text-sky-600 dark:text-sky-300 flex items-center justify-center"><MessageSquareText className="w-4 h-4" /></div>
            <div className="min-w-0"><h3 className="text-xs font-extrabold text-slate-900 dark:text-white">اعلان‌ها و پیامک‌های بانکی</h3><p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">تبدیل پیامک واقعی بانک به گردش خزانه</p></div>
          </div>
          <p className="text-[11px] leading-5 text-slate-500 dark:text-slate-400">برای جلوگیری از نمایش تراکنش ساختگی، فقط پیامک واردشده توسط کاربر پردازش می‌شود.</p>
          <button type="button" onClick={() => setBankSmsParserOpen(true)} className="stitch-glass-btn min-h-[44px] rounded-xl px-3 text-xs font-bold text-sky-700 dark:text-sky-300 inline-flex items-center justify-center gap-2"><MessageSquareText className="w-4 h-4" /> تحلیل پیامک بانکی</button>
        </section>
      )}

      {!getWidgetMeta('financial-calendar').hidden && (
        <section style={getWidgetOrderStyle('financial-calendar')} aria-label="تقویم هوشمند مالی و رویدادها" className={`${getBentoSpanClass(getWidgetMeta('financial-calendar').span)} ${STITCH_CARD_SURFACE} rounded-[24px] p-3 sm:p-4 flex flex-col gap-3 ${bentoEditMode ? 'ring-1 ring-cyan-300/50' : ''}`}>
          {renderWidgetEditBar('financial-calendar')}
          <div className="flex items-center gap-2"><CalendarDays className="w-4 h-4 text-[#38BDF8]" /><h3 className="text-xs font-extrabold text-slate-900 dark:text-white">تقویم هوشمند مالی و رویدادها</h3></div>
          <div className="max-h-[520px] overflow-y-auto overscroll-contain"><ChequeCashflowCalendar /></div>
        </section>
      )}

      </div>

      {/* QUICK-ACCESS MODULE CAPSULE BAR */}
      <nav
        aria-label="دسترسی سریع به ماژول‌های حسابداری"
        className={`${STITCH_CARD_SURFACE} rounded-full px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar`}
      >
        <span className="text-[11px] font-bold text-slate-500 dark:text-[#94A3B8] px-2 shrink-0">
          دسترسی سریع:
        </span>
        {(
          [
            { label: 'فاکتور فروش', mod: 'invoices' as const, intent: 'new-sale', subKey: 'inv-sale' },
            { label: 'فاکتور خرید', mod: 'invoices' as const, intent: 'new-purchase', subKey: 'inv-purchase' },
            { label: 'سند جدید', mod: 'vouchers' as const, intent: 'new-voucher', subKey: 'voucher-new' },
            { label: 'اسناد موقت', mod: 'vouchers' as const, intent: 'drafts', subKey: 'voucher-drafts' },
            { label: 'چک صیادی', mod: 'treasury' as const, intent: 'cheques', subKey: 'tr-cheques' },
            { label: 'انتقال وجه', mod: 'treasury' as const, intent: 'transfer', subKey: 'tr-transfer' },
            { label: 'مغایرت بانکی', mod: 'treasury' as const, intent: 'reconciliation', subKey: 'tr-reconciliation' },
            { label: 'طرف‌حساب‌ها', mod: 'parties' as const, intent: '', subKey: 'parties' },
            { label: 'کاردکس انبار', mod: 'inventory' as const, intent: 'kardex', subKey: 'inv-kardex' },
            { label: 'تراز آزمایشی', mod: 'reports' as const, intent: 'trial', subKey: 'rep-trial' },
            { label: 'دفتر کل', mod: 'reports' as const, intent: 'ledger', subKey: 'rep-ledger' },
            { label: 'سنی مطالبات', mod: 'reports' as const, intent: 'aging', subKey: 'rep-aging' },
            { label: 'ارز و تسعیر', mod: 'currencies' as const, intent: 'revaluation', subKey: 'tr-fx-reval' },
            { label: 'حقوق و دستمزد', mod: 'corporate' as const, intent: 'payroll', subKey: 'corp-payroll' },
            { label: 'ترازنامه', mod: 'reports' as const, intent: 'balance', subKey: 'rep-balance' },
            { label: 'سود و زیان', mod: 'reports' as const, intent: 'pnl', subKey: 'rep-pnl' },
            { label: 'ورود اکسل کالا', mod: 'inventory' as const, intent: 'bulk-import', subKey: 'inv-bulk-import' },
            { label: 'مرکز حسابرسی', mod: 'audit' as const, intent: 'standard', subKey: 'audit-center' },
            { label: 'بکاپ محلی و P2P', mod: 'settings' as const, intent: 'local-backup', subKey: 'tool-local-backup' },
          ] as const
        ).map((shortcut) => (
          <button
            key={shortcut.subKey + shortcut.label}
            type="button"
            onClick={() => onNavigate(shortcut.mod, shortcut.intent, shortcut.subKey)}
            className={`${STITCH_PILL_SURFACE} px-3 py-1 rounded-full text-[11px] font-semibold text-[#141C27] dark:text-[#F8FAFC] hover:border-cyan-300/50 hover:text-[#00668A] dark:hover:text-[#67E8F9] shrink-0 cursor-pointer`}
          >
            {shortcut.label}
          </button>
        ))}
      </nav>

      {/* PRESERVED BILLION.CO CORE EXECUTIVE CARDS */}
      <div className="space-y-5 apex-deferred-section">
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
            <div className={`${STITCH_CARD_SURFACE} rounded-2xl px-3.5 py-2 flex items-center gap-2`}>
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

      {/* UNIFIED 3-DEVICE P2P SYNC & INSTANT LOCAL BACKUP HEALTH STRIP */}
      <section
        aria-label="تحلیل هوشمند و پایش — کارت واحد سلامت بکاپ و همگام‌سازی سه‌دستگاهه"
        className={`${STITCH_CARD_SURFACE} rounded-[22px] px-4 py-3 flex flex-wrap items-center justify-between gap-3`}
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
              className={`${STITCH_PILL_SURFACE} inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold text-slate-600 dark:text-[#94A3B8] hover:text-[#00668A] dark:hover:text-[#67E8F9] cursor-pointer`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>صف همگام‌سازی</span>
            </button>
          )}
          {onOpenSystemHealth && (
            <button
              type="button"
              onClick={onOpenSystemHealth}
              className={`${STITCH_PILL_SURFACE} inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold text-slate-600 dark:text-[#94A3B8] hover:text-[#00668A] dark:hover:text-[#67E8F9] cursor-pointer`}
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

      {/* ANALYTICS SUITE & SMART INTELLIGENCE HUB */}
      <div className="space-y-5 apex-deferred-section">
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

      {/* Dashboard Modals */}
      <SmartVisionScannerModal
        open={visionScannerOpen}
        onClose={() => setVisionScannerOpen(false)}
        onCommitted={(msg) => showToast(msg)}
      />
      <BankSmsParserModal open={bankSmsParserOpen} onClose={() => setBankSmsParserOpen(false)} />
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

  if (!showShell) {
    return dashboardBody;
  }

  // FULL DESKTOP SPATIAL SHELL (1:1 port of stitch-reference/billion.co_1.html)
  // backdrop-filter: blur(24px) ONLY on Floating Top Capsule Bar and Right-Hand Floating Glass Rail!
  return (
    <div
      style={backdropStyle}
      dir="rtl"
      className="h-dvh min-h-0 overflow-hidden flex flex-col gap-4 px-5 py-4 spatial-canvas-bg text-[#141C27] dark:text-[#F8FAFC]"
    >
      <a
        href="#main-accounting-viewport"
        className={`sr-only focus:not-sr-only focus:fixed focus:top-2 focus:right-2 ${Z_LAYER.skipLink} focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#00668A] dark:focus:bg-sky-400 focus:text-white dark:focus:text-[#00354A] focus:text-xs focus:font-semibold`}
      >
        پرش به محتوای اصلی
      </a>

      {/* 1. FLOATING TOP CAPSULE HEADER (backdrop-filter: blur(24px) ONLY here + rail) */}
      <header
        style={FLOATING_CHROME_BLUR_STYLE}
        className={`relative ${Z_LAYER.topChrome} rounded-full px-5 py-2.5 bg-white/82 dark:bg-[rgba(18,28,42,0.78)] theme-paper:bg-[#fdfaf2]/88 border border-slate-200/80 dark:border-white/12 shadow-[0_14px_34px_-14px_rgba(0,0,0,0.52)] flex items-center justify-between gap-4 shrink-0 no-print`}
      >
        {/* Right Side (RTL Start): Brand Lockup */}
        <div className="flex items-center gap-3 min-w-0 shrink-0">
          {zenTableMode && onToggleZenTableMode && (
            <button
              type="button"
              data-testid="sidebar-mode-toggle"
              onClick={onToggleZenTableMode}
              title="خروج از تمام‌عرض و نمایش نوار ناوبری (Alt+F)"
              aria-label="نمایش نوار ناوبری"
              className="inline-flex h-8 px-3 items-center justify-center gap-1 rounded-full border border-cyan-300/45 bg-sky-400/20 text-[#00668A] dark:text-[#67E8F9] text-[11px] font-semibold cursor-pointer shrink-0 whitespace-nowrap"
            >
              <PanelRightOpen className="w-3.5 h-3.5 shrink-0" />
              <span>نمایش منو</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('dashboard', 'executive', 'dash-overview')}
            title="بازگشت به مرکز فرماندهی Billion.co"
            className="flex items-center gap-2.5 min-w-0 text-right cursor-pointer group"
          >
            <div className="w-10 h-10 rounded-xl bg-sky-400/20 border border-[#00668A]/35 dark:border-cyan-300/45 flex items-center justify-center text-[#00668A] dark:text-[#67E8F9] font-black text-base cyan-glow shrink-0">
              B
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-[15px] font-extrabold tracking-tight text-[#141C27] dark:text-[#F8FAFC] leading-none">
                Billion.co
              </span>
              <span className="text-[10.5px] font-medium text-slate-500 dark:text-[#94A3B8] truncate mt-0.5 max-w-[190px]">
                {activeModule === 'dashboard' ? 'هسته مالی و ERP سازمانی' : breadcrumbText}
              </span>
            </div>
          </button>
        </div>

        {/* Center: Wide Pill-Shaped Global Command Search Bar (Ctrl+K) */}
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            onOpenCommandPalette?.();
          }}
          className="flex-1 max-w-xl min-w-[240px] flex items-center gap-2.5 px-4 h-10 rounded-full bg-white/75 dark:bg-[#0B131E]/70 border border-slate-300/60 dark:border-white/12 focus-within:border-cyan-300/60 transition-colors"
        >
          <Search className="w-4 h-4 shrink-0 text-[#00668A] dark:text-[#67E8F9]" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onFocus={() => onOpenCommandPalette?.()}
            onClick={() => onOpenCommandPalette?.()}
            aria-label="جستجوی سریع اسناد، فاکتورها، طرف‌حساب‌ها"
            placeholder="جستجوی سریع اسناد، فاکتورها، طرف‌حساب‌ها... Ctrl+K"
            className="w-full bg-transparent border-none text-xs text-[#141C27] dark:text-[#F8FAFC] placeholder:text-slate-500 dark:placeholder:text-[#94A3B8] focus:outline-none p-0"
          />
          <button
            type="button"
            onClick={() => (onOpenActionPalette ? onOpenActionPalette() : onOpenCommandPalette?.())}
            title="پالت دستورات فوری حسابداری (Alt+P)"
            aria-label="پالت دستورات فوری حسابداری"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#132030] border border-slate-200 dark:border-white/12 text-[10px] font-code text-slate-600 dark:text-[#67E8F9] cursor-pointer shrink-0"
          >
            <Command className="w-3 h-3" />
            <span>Ctrl+K</span>
          </button>
        </form>

        {/* Left Side (RTL End): Mesh Status, Notifications, Currency, Focus, Backdrop, Theme, Profile Pill */}
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          {headerMeshSlot ? (
            <div className="shrink-0">{headerMeshSlot}</div>
          ) : (
            <div className="hidden xl:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-400/12 border border-emerald-400/35 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold shrink-0">
              <span className="w-2 h-2 rounded-full bg-emerald-400" aria-hidden="true" />
              <span>همگام‌سازی آفلاین فعال</span>
            </div>
          )}

          {/* Currency Unit Quick Toggle */}
          <button
            type="button"
            onClick={handleToggleCurrency}
            title="تغییر سریع واحد پول نمایش (تومان / ریال)"
            aria-label="تغییر واحد پول نمایش"
            className={`${STITCH_PILL_SURFACE} hidden xl:inline-flex h-9 px-3 items-center gap-1.5 rounded-full text-[11px] font-bold text-[#00668A] dark:text-[#67E8F9] hover:border-cyan-300/50 cursor-pointer shrink-0`}
          >
            <Coins className="w-3.5 h-3.5 shrink-0" />
            <span>{profile.currencyUnit === 'IRT' ? 'تومان' : 'ریال'}</span>
          </button>

          {/* Primary Luminous Quick Create (+ جدید) */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setProfileMenuOpen(false);
                setQuickCreateOpen((p) => !p);
              }}
              title="ثبت سریع فاکتور، سند حسابداری یا چک جدید"
              aria-label="ثبت سریع سند یا فاکتور جدید"
              aria-expanded={quickCreateOpen}
              className="h-9 px-3.5 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] text-xs font-extrabold cyan-glow transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>جدید</span>
            </button>

            {quickCreateOpen && (
              <>
                <div
                  className={`fixed inset-0 ${Z_LAYER.popoverBackdrop}`}
                  onClick={() => setQuickCreateOpen(false)}
                  aria-hidden="true"
                />
                <div
                  className={`absolute left-0 top-full mt-2 w-56 ${Z_LAYER.popoverSurface} ${STITCH_CARD_SURFACE} rounded-2xl p-1.5 text-right space-y-0.5`}
                >
                  <div className="px-2.5 py-1 text-[10.5px] font-semibold text-slate-500 dark:text-[#94A3B8] border-b border-slate-200/60 dark:border-white/10 mb-1">
                    ثبت فوری عملیات مالی
                  </div>
                  {[
                    {
                      label: 'فاکتور فروش جدید',
                      icon: FileText,
                      accent: 'text-emerald-600 dark:text-emerald-400',
                      onClick: () => onNavigate('invoices', 'new-sale', 'inv-sale'),
                    },
                    {
                      label: 'فاکتور خرید جدید',
                      icon: FileSpreadsheet,
                      accent: 'text-sky-600 dark:text-sky-400',
                      onClick: () => onNavigate('invoices', 'new-purchase', 'inv-purchase'),
                    },
                    {
                      label: 'سند حسابداری جدید',
                      icon: BookOpen,
                      accent: 'text-[#00668A] dark:text-[#67E8F9]',
                      onClick: () => onNavigate('vouchers', 'new-voucher', 'voucher-new'),
                    },
                    {
                      label: 'ثبت چک و خزانه',
                      icon: Landmark,
                      accent: 'text-amber-600 dark:text-amber-400',
                      onClick: () => onNavigate('treasury', 'cheques', 'tr-cheques'),
                    },
                  ].map((action) => {
                    const Icon = action.icon;
                    return (
                      <button
                        key={action.label}
                        type="button"
                        onClick={() => {
                          setQuickCreateOpen(false);
                          action.onClick();
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-800 dark:text-[#F8FAFC] hover:bg-slate-100/80 dark:hover:bg-white/[0.08] transition-colors cursor-pointer text-right"
                      >
                        <Icon className={`w-4 h-4 shrink-0 ${action.accent}`} />
                        <span className="truncate">{action.label}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* Alerts Bell */}
          {onOpenAlertsDrawer && (
            <button
              type="button"
              onClick={onOpenAlertsDrawer}
              title="مرکز اعلان‌های هوشمند"
              aria-label="مرکز اعلان‌های مالی"
              className={`${STITCH_PILL_SURFACE} relative h-9 w-9 inline-flex items-center justify-center rounded-full text-slate-600 dark:text-slate-200 hover:border-cyan-300/45 cursor-pointer shrink-0`}
            >
              <Activity className="w-[17px] h-[17px]" />
              {urgentChequesAlertCount + auditReport.errorCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 text-white text-[9.5px] font-bold font-code tabular-nums flex items-center justify-center leading-none">
                  {toPersianDigits(urgentChequesAlertCount + auditReport.errorCount)}
                </span>
              )}
            </button>
          )}

          {/* Calculator Toggle */}
          {onToggleCalculator && (
            <button
              type="button"
              onClick={onToggleCalculator}
              title="ماشین‌حساب حسابداری شناور (Alt+C)"
              aria-label="باز کردن ماشین‌حساب حسابداری"
              className={`h-9 w-9 inline-flex items-center justify-center rounded-full cursor-pointer shrink-0 ${
                showCalculator
                  ? 'bg-sky-400 text-[#00354A] cyan-glow'
                  : `${STITCH_PILL_SURFACE} text-slate-600 dark:text-slate-300 hover:border-cyan-300/45`
              }`}
            >
              <Calculator className="w-[17px] h-[17px]" />
            </button>
          )}

          {/* Focus / Zen Mode Toggle */}
          {onToggleZenTableMode && (
            <button
              type="button"
              onClick={onToggleZenTableMode}
              title={zenTableMode ? 'خروج از حالت تمرکز (Alt+F)' : 'حالت تمرکز تمام‌عرض (Alt+F)'}
              aria-label="حالت تمرکز حسابداری"
              className={`h-9 w-9 inline-flex items-center justify-center rounded-full cursor-pointer shrink-0 ${
                zenTableMode
                  ? 'bg-sky-400/25 border border-cyan-300/60 text-[#67E8F9]'
                  : `${STITCH_PILL_SURFACE} text-slate-600 dark:text-slate-200 hover:border-cyan-300/45`
              }`}
            >
              {zenTableMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          )}

          {/* Privacy Blur Toggle */}
          {onTogglePrivacyBlur && (
            <button
              type="button"
              onClick={onTogglePrivacyBlur}
              title={privacyBlur ? 'نمایش مبالغ مالی (Alt+H)' : 'مخفی‌سازی سریع مبالغ مالی (Alt+H)'}
              aria-label="مخفی‌سازی مبالغ مالی"
              className={`h-9 w-9 inline-flex items-center justify-center rounded-full cursor-pointer shrink-0 ${
                privacyBlur
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-400/50'
                  : `${STITCH_PILL_SURFACE} text-slate-600 dark:text-slate-300 hover:border-cyan-300/45`
              }`}
            >
              {privacyBlur ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          )}

          {/* Atmospheric Backdrop Studio Trigger */}
          {onOpenBackdropModal && (
            <button
              type="button"
              onClick={onOpenBackdropModal}
              title="استودیو پس‌زمینه فضایی و اتمسفر نوری"
              aria-label="تنظیمات پس‌زمینه فضایی"
              className="stitch-glass-btn h-9 w-9 inline-flex items-center justify-center rounded-full text-[#00668A] dark:text-[#67E8F9] cursor-pointer shrink-0"
            >
              <Sparkles className="w-[16px] h-[16px]" />
            </button>
          )}

          {/* Theme Switcher */}
          {onCycleThemeMode && (
            <button
              type="button"
              onClick={onCycleThemeMode}
              title="تغییر سریع پوسته (تاریک / روشن / کاغذی)"
              aria-label="تغییر سریع پوسته نمایش"
              className={`${STITCH_PILL_SURFACE} h-9 w-9 inline-flex items-center justify-center rounded-full text-slate-600 dark:text-slate-200 hover:border-cyan-300/45 cursor-pointer shrink-0`}
            >
              {themeMode === 'dark' ? (
                <Sun className="w-[17px] h-[17px] text-[#67E8F9]" />
              ) : themeMode === 'paper' ? (
                <BookOpen className="w-[16px] h-[16px] text-amber-700" />
              ) : (
                <Moon className="w-[17px] h-[17px] text-[#00668A]" />
              )}
            </button>
          )}

          {appearanceSlot && <div className="shrink-0">{appearanceSlot}</div>}

          {/* Profile & Fiscal Year Pill Dropdown */}
          <div className="relative min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => {
                setQuickCreateOpen(false);
                setProfileMenuOpen((p) => !p);
              }}
              title={`${activeOperator.fullName} — سال مالی ${toPersianDigits(profile.fiscalYear)}`}
              aria-label="منوی حساب کاربری"
              aria-expanded={profileMenuOpen}
              className={`${STITCH_PILL_SURFACE} h-9 pl-3 pr-1 min-w-0 inline-flex items-center gap-2 rounded-full hover:border-cyan-300/45 cursor-pointer`}
            >
              <span className="block w-7 h-7 shrink-0">
                {profile.profilePhotoData && !avatarError ? (
                  <img
                    src={profile.profilePhotoData}
                    alt={activeOperator.fullName}
                    onError={() => setAvatarError(true)}
                    className="w-7 h-7 rounded-full object-cover border border-cyan-300/50"
                  />
                ) : !avatarError ? (
                  <img
                    src={financeDirectorAvatar}
                    alt={activeOperator.fullName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarError(true)}
                    className="w-7 h-7 rounded-full object-cover border border-cyan-300/50"
                  />
                ) : (
                  <span className="w-7 h-7 rounded-full bg-sky-400 text-[#00354A] flex items-center justify-center text-[11px] font-extrabold">
                    {(profile.displayName || activeOperator.fullName).slice(0, 1)}
                  </span>
                )}
              </span>
              <span className="hidden xl:flex flex-col text-right leading-tight max-w-[126px]">
                <span className="text-[11.5px] font-bold text-[#141C27] dark:text-[#F8FAFC] truncate">
                  {activeOperator.fullName}
                </span>
                <span className="text-[10px] font-medium text-[#00668A] dark:text-[#67E8F9] tabular-nums truncate">
                  سال مالی {toPersianDigits(profile.fiscalYear)}
                </span>
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>

            {profileMenuOpen && (
              <>
                <div
                  className={`fixed inset-0 ${Z_LAYER.popoverBackdrop}`}
                  onClick={() => setProfileMenuOpen(false)}
                  aria-hidden="true"
                />
                <div
                  className={`absolute left-0 top-full mt-2 w-64 ${Z_LAYER.popoverSurface} ${STITCH_CARD_SURFACE} rounded-2xl p-2 text-right space-y-1`}
                >
                  <div className="px-2.5 py-2 border-b border-slate-100 dark:border-white/10">
                    <div className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC] truncate">
                      {activeOperator.fullName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-0.5 truncate">
                      {RBAC_ROLE_LABELS[activeOperator.role].split('(')[0].trim()}
                      {localMesh?.selectedDeviceProfile
                        ? ` · ${localMesh.selectedDeviceProfile.shortLabel}`
                        : ' · حالت محلی PWA'}
                    </div>
                  </div>

                  {onTriggerAvatarUpload && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onTriggerAvatarUpload();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                    >
                      <Camera className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>تغییر عکس پروفایل</span>
                    </button>
                  )}

                  {onOpenOfflineGuide && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onOpenOfflineGuide();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>راهنمای هوشمند آفلاین (Alt+G)</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onNavigate('settings', 'rbac', 'tool-rbac');
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                  >
                    <Users className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>پروفایل و دسترسی‌ها (RBAC)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onNavigate('settings', undefined, 'tool-settings');
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                  >
                    <Settings className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>تنظیمات سیستم</span>
                  </button>

                  <div className="pt-1 border-t border-slate-100 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onNavigate('settings', 'local-folder-mesh', 'tool-settings');
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-[#00668A] dark:text-[#67E8F9] hover:bg-sky-400/15 cursor-pointer"
                    >
                      <Network className="w-4 h-4 shrink-0" />
                      <span>تنظیمات شبکه ۳ دستگاه (P2P)</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Optional Tabs & Breadcrumb Strip */}
      {tabsBarSlot}

      {/* 2. MAIN WORKSPACE: RIGHT-HAND FLOATING GLASS NAVIGATION RAIL + BENTO / MODULE VIEWPORT */}
      <div className="flex-1 flex min-w-0 min-h-0 gap-4 overflow-hidden relative">
        {/* Detached Right-Hand Floating Glass Navigation Rail (backdrop-filter: blur(24px) ONLY here + header) */}
        {!zenTableMode && (
          <aside
            style={{
              ...FLOATING_CHROME_BLUR_STYLE,
              width: isRailExpanded ? '228px' : '92px',
              minWidth: isRailExpanded ? '228px' : '92px',
            }}
            className={`relative ${Z_LAYER.sidebar} hidden md:flex flex-col shrink-0 h-full bg-white/82 dark:bg-[rgba(18,28,42,0.78)] theme-paper:bg-[#fdfaf2]/88 border border-slate-200/80 dark:border-white/12 shadow-[0_14px_34px_-14px_rgba(0,0,0,0.52)] ${
              isRailExpanded ? 'rounded-[28px]' : 'rounded-[36px]'
            } transition-[width,min-width,border-radius] duration-200 no-print overflow-hidden`}
          >
            {/* Expand / Collapse Toggle */}
            <div className="px-2.5 pt-3 pb-2 border-b border-slate-200/60 dark:border-white/10 shrink-0">
              <button
                type="button"
                data-testid="sidebar-mode-toggle"
                onClick={handleToggleRail}
                aria-label={isRailExpanded ? 'جمع کردن منوی کناری' : 'باز کردن منوی کناری'}
                title={isRailExpanded ? 'جمع کردن منو (Alt+B)' : 'گسترش منو و جزئیات ماژول‌ها (Alt+B)'}
                className={`${STITCH_PILL_SURFACE} w-full h-9 px-2.5 rounded-full text-[#00668A] dark:text-[#67E8F9] hover:border-cyan-300/60 flex items-center justify-center gap-1.5 text-[11px] font-bold cursor-pointer`}
              >
                {isRailExpanded ? (
                  <>
                    <PanelRightClose className="w-4 h-4 shrink-0" />
                    <span>نمای فشرده</span>
                  </>
                ) : (
                  <PanelRightOpen className="w-4 h-4 shrink-0" />
                )}
              </button>
            </div>

            {/* Navigation Items */}
            <nav
              data-tour="sidebar-nav"
              aria-label="ناوبری اصلی سامانه"
              className="no-scrollbar flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain px-2 py-2.5 space-y-1.5"
            >
              {isRailExpanded && renderExpandedNav ? (
                renderExpandedNav()
              ) : (
                STITCH_RAIL_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    item.id === 'insights'
                      ? activeModule === 'dashboard' && (moduleIntent === 'analytics' || activeSubKey === 'dash-analytics')
                      : item.id === 'overview'
                        ? activeModule === 'dashboard' && moduleIntent !== 'analytics' && activeSubKey !== 'dash-analytics'
                        : activeModule === item.module;
                  const badge =
                    item.id === 'treasury'
                      ? urgentChequesAlertCount
                      : item.id === 'audit'
                        ? totalAuditBadge
                        : 0;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigate(item.module, item.intent, item.subKey)}
                      title={item.label}
                      aria-label={item.label}
                      aria-current={isActive ? 'page' : undefined}
                      className={`relative w-full rounded-2xl transition-colors cursor-pointer shrink-0 ${
                        isRailExpanded
                          ? 'px-3 py-2 flex flex-col gap-1 text-right'
                          : 'px-1.5 py-2 flex flex-col items-center justify-center gap-1'
                      } ${
                        isActive
                          ? 'bg-sky-400/20 border border-[#00668A]/50 dark:border-cyan-300/70 text-[#00668A] dark:text-[#67E8F9] active-card-glow'
                          : 'border border-transparent text-slate-600 dark:text-[#94A3B8] hover:text-[#141C27] dark:hover:text-[#F8FAFC] hover:bg-slate-200/50 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      {badge > 0 && (
                        <span className="absolute top-1 left-1.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-400/25 border border-amber-400/50 text-amber-700 dark:text-amber-300 font-code text-[9.5px] font-bold flex items-center justify-center leading-none tabular-nums">
                          {toPersianDigits(badge)}
                        </span>
                      )}

                      <div className={`flex items-center ${isRailExpanded ? 'justify-between w-full gap-2' : 'flex-col gap-1'}`}>
                        <div className={`flex items-center ${isRailExpanded ? 'gap-2 min-w-0' : 'flex-col gap-1'}`}>
                          <Icon className="w-[18px] h-[18px] shrink-0" />
                          <span className={`text-[10px] font-bold leading-tight truncate ${isRailExpanded ? 'text-xs' : 'max-w-[66px]'}`}>
                            {isRailExpanded ? item.label : item.shortLabel}
                          </span>
                        </div>
                        {isRailExpanded && item.capacityPct !== undefined && (
                          <span className="font-code text-[10px] text-slate-400 tabular-nums shrink-0">
                            {toPersianDigits(item.capacityPct)}٪
                          </span>
                        )}
                      </div>

                      {item.capacityPct !== undefined && (
                        <div className="w-full h-1 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                          <div
                            style={{ width: `${item.capacityPct}%` }}
                            className={`h-full rounded-full ${item.capColor || 'bg-sky-400'}`}
                          />
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </nav>

            {/* Anchored Bottom Quick Invoice CTA (Law 7: Serial Position Effect) */}
            <div className="border-t border-slate-200/60 dark:border-white/10 shrink-0 p-2.5 flex flex-col items-center">
              {isRailExpanded ? (
                <button
                  type="button"
                  onClick={() => onNavigate('invoices', 'new-sale', 'inv-sale')}
                  className="apex-law-von-restorff w-full min-h-[42px] px-3 py-2 rounded-full flex items-center justify-between gap-2 text-xs font-extrabold cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <Plus className="w-4 h-4 shrink-0" />
                    <span className="truncate">ثبت سریع فاکتور</span>
                  </span>
                  <span className="font-code text-[10px] px-1.5 py-0.5 rounded-full bg-black/15 shrink-0">
                    F2
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('invoices', 'new-sale', 'inv-sale')}
                  title="ثبت سریع فاکتور فروش (F2)"
                  aria-label="ثبت سریع فاکتور فروش"
                  className="w-11 h-11 rounded-full bg-[#00668A] dark:bg-sky-400 text-white dark:text-[#00354A] border border-cyan-300/75 cyan-glow inline-flex items-center justify-center cursor-pointer hover:scale-105 transition-transform"
                >
                  <Plus className="w-5 h-5 stroke-[2.5]" />
                </button>
              )}
            </div>
          </aside>
        )}

        {/* Active Desktop Module Viewport */}
        <main
          id="main-accounting-viewport"
          data-tour="main-viewport"
          tabIndex={-1}
          className={`apex-autohide-scroll flex-1 min-w-0 min-h-0 overflow-y-auto overflow-x-clip overscroll-y-contain px-1 pt-0.5 scroll-pt-4 pb-6 ${
            zenTableMode ? 'max-w-none' : 'max-w-[1600px]'
          } w-full mx-auto focus:outline-none`}
        >
          {activeModule === 'dashboard' || !children ? dashboardBody : children}
        </main>
      </div>
    </div>
  );
};
