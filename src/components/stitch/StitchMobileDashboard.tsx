import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Clock,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Eye,
  EyeOff,
  HardDrive,
  Landmark,
  Layers,
  Loader2,
  MessageSquare,
  Network,
  Package,
  Plus,
  QrCode,
  Receipt,
  Scale,
  ScanLine,
  Search,
  ShieldAlert,
  ShieldCheck,
  Ship,
  SlidersHorizontal,
  Sparkles,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { useAccounting } from '../../context/AccountingContext';
import { useWorkspaceExtensions } from '../../context/WorkspaceExtensionsContext';
import { useChequeAlertPreferences, computeChequeAlerts } from '../../lib/chequeAlerts';
import {
  buildPendingApprovalItems,
  computePendingApprovalsSummary,
} from '../../lib/pendingApprovalsSummary';
import { auditPendingApprovalItems } from '../../lib/smartAutomationEngine';
import { fuzzyFilterAndRank } from '../../lib/fuzzySearch';
import {
  formatCompactMoney,
  formatMoney,
  getTodayShamsi,
  toPersianDigits,
} from '../../shared/format';
import type { LocalFirstMeshController } from '../../hooks/useLocalFirstMeshSync';
import type { ActiveModule, Cheque, CurrencyUnit } from '../../types/accounting';
import { AccountWatchlistCard } from '../dashboard/AccountWatchlistCard';
import { CashflowSimulatorCard } from '../CashflowSimulatorCard';
import { BankSmsParserModal } from '../BankSmsParserModal';
import { computeFinancialForecast } from '../../lib/financialForecastEngine';
import { addIrr } from '../../shared/moneyMath';
import { Z_LAYER } from '../../lib/zIndex';

export interface StitchMobileDashboardProps {
  companyName: string;
  currencyUnit: CurrencyUnit;
  auditErrorCount: number;
  vouchersCount: number;
  productsCount: number;
  financialSnapshot: {
    bankIrr: number;
    cashIrr: number;
    receivablesIrr?: number;
    totalLiquidityIrr: number;
    inventoryIrr: number;
    activeCheques: Cheque[];
    activeChequesSumIrr: number;
    moadianPct: number;
    moadianStep: number;
    lowStockCount: number;
    liabilityCoveragePct: number;
    netMarginPct: number;
  };
  periodRevenueIrr: number;
  monthlyRevenueBars: Array<{ key: string; short: string; full: string; amountIrr: number; pct: number }>;
  hoveredMonthIdx: number;
  setHoveredMonthIdx: (idx: number) => void;
  assetMix: {
    bankPct: number;
    recPct: number;
    cashInvPct: number;
    bankIrr: number;
    recIrr: number;
    cashInvIrr: number;
  };
  mobileAnalyticsTab: 'monthly' | 'mix';
  setMobileAnalyticsTab: (tab: 'monthly' | 'mix') => void;
  showMobileDisplayTools: boolean;
  setShowMobileDisplayTools: React.Dispatch<React.SetStateAction<boolean>>;
  urgentChequesList: Cheque[];
  recentFeedItems: Array<{
    id: string;
    code: string;
    badgeCls: string;
    title: string;
    sub: string;
    time: string;
    onClick: () => void;
  }>;
  onSetCurrencyUnit: (unit: CurrencyUnit) => void;
  onNavigate: (module: ActiveModule, intent?: string, subKey?: string) => void;
  onOpenQuickSheet: () => void;
  onOpenVisionScanner: () => void;
  onTriggerBackup: () => void;
  onOpenCopilot?: () => void;
  onChequeClear: (chequeId: string) => void;
  onChequeBounce: (chequeId: string) => void;
  localMesh?: LocalFirstMeshController;
  onOpenQueueMonitor?: () => void;
  onOpenSystemHealth?: () => void;
}

/**
 * Spatial Dark Glassmorphism surface tokens with ZERO backdrop-filter on stacked mobile cards
 * for smooth 60fps scrolling, reserving blur strictly for fixed header & bottom dock.
 */
const MOBILE_CARD_SURFACE =
  'backdrop-blur-none bg-white/95 dark:bg-[rgba(18,28,42,0.88)] theme-paper:bg-[#fdfaf2]/95 border border-slate-200/80 dark:border-white/12 shadow-[0_14px_28px_-16px_rgba(0,0,0,0.45)]';

const MOBILE_SUBCARD_SURFACE =
  'backdrop-blur-none bg-slate-50/90 dark:bg-[rgba(22,34,51,0.88)] theme-paper:bg-[#f4edde]/90 border border-slate-200/75 dark:border-white/10';

type MobileDashboardWidgetId =
  | 'hero-liquidity'
  | 'cashflow-forecast'
  | 'kpi-grid'
  | 'moadian-progress'
  | 'analytics-chart'
  | 'bank-sms';

interface MobileDashboardWidgetPreference {
  id: MobileDashboardWidgetId;
  title: string;
  visible: boolean;
}

const MOBILE_DASHBOARD_WIDGETS_STORAGE_KEY = 'billion_stitch_mobile_widgets_v1';

const DEFAULT_MOBILE_DASHBOARD_WIDGETS: MobileDashboardWidgetPreference[] = [
  { id: 'hero-liquidity', title: 'وضعیت نقدینگی و فرماندهی', visible: true },
  { id: 'cashflow-forecast', title: 'پیش‌بینی جریان نقدینگی', visible: true },
  { id: 'kpi-grid', title: 'شاخص‌های کلیدی (۲×۲)', visible: true },
  { id: 'moadian-progress', title: 'ارسال دوره‌ای مودیان', visible: true },
  { id: 'analytics-chart', title: 'روند فروش و ترکیب دارایی', visible: true },
  { id: 'bank-sms', title: 'پیامک‌های بانکی و هشدارها', visible: true },
];

const loadMobileDashboardWidgets = (): MobileDashboardWidgetPreference[] => {
  if (typeof window === 'undefined') return DEFAULT_MOBILE_DASHBOARD_WIDGETS;
  try {
    const raw = window.localStorage.getItem(MOBILE_DASHBOARD_WIDGETS_STORAGE_KEY);
    if (!raw) return DEFAULT_MOBILE_DASHBOARD_WIDGETS;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_MOBILE_DASHBOARD_WIDGETS;
    const savedById = new Map<string, unknown>();
    parsed.forEach((item) => {
      if (item && typeof item === 'object' && 'id' in item && typeof item.id === 'string') savedById.set(item.id, item);
    });
    const orderedIds = [
      ...parsed.map((item) => (item && typeof item === 'object' && 'id' in item ? item.id : null)).filter((id): id is string => typeof id === 'string'),
      ...DEFAULT_MOBILE_DASHBOARD_WIDGETS.map((item) => item.id),
    ];
    const seen = new Set<string>();
    const normalized: MobileDashboardWidgetPreference[] = [];
    orderedIds.forEach((id) => {
      if (seen.has(id)) return;
      const defaultItem = DEFAULT_MOBILE_DASHBOARD_WIDGETS.find((item) => item.id === id);
      if (!defaultItem) return;
      seen.add(id);
      const saved = savedById.get(id);
      const visible = saved && typeof saved === 'object' && 'visible' in saved && typeof saved.visible === 'boolean' ? saved.visible : defaultItem.visible;
      normalized.push({ ...defaultItem, visible });
    });
    return normalized.length === DEFAULT_MOBILE_DASHBOARD_WIDGETS.length ? normalized : DEFAULT_MOBILE_DASHBOARD_WIDGETS;
  } catch {
    return DEFAULT_MOBILE_DASHBOARD_WIDGETS;
  }
};
export const StitchMobileDashboard: React.FC<StitchMobileDashboardProps> = ({
  companyName,
  currencyUnit,
  auditErrorCount,
  vouchersCount,
  productsCount,
  financialSnapshot,
  periodRevenueIrr,
  monthlyRevenueBars,
  hoveredMonthIdx,
  setHoveredMonthIdx,
  assetMix,
  mobileAnalyticsTab,
  setMobileAnalyticsTab,
  showMobileDisplayTools,
  setShowMobileDisplayTools,
  urgentChequesList,
  recentFeedItems,
  onSetCurrencyUnit,
  onNavigate,
  onOpenQuickSheet,
  onOpenVisionScanner,
  onTriggerBackup,
  onOpenCopilot,
  onChequeClear,
  onChequeBounce,
  localMesh,
  onOpenQueueMonitor,
  onOpenSystemHealth,
}) => {
  const {
    profile,
    trialBalance,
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
    lastLocalBackupAt,
    finalizeVoucher,
    finalizeAllDraftVouchers,
    convertProformaToSale,
    recordQuickTreasury,
    showToast,
  } = useAccounting();

  const { reservedInvoices, warehouseSlips, pettyCashItems } = useWorkspaceExtensions();
  const { prefs: chequeAlertPrefs } = useChequeAlertPreferences();

  // Interactive local mobile controls
  const [recentSearch, setRecentSearch] = useState('');
  const [bankSmsParserOpen, setBankSmsParserOpen] = useState(false);
  const [feedTab, setFeedTab] = useState<'invoices' | 'vouchers'>('invoices');
  const [treasuryQuickKind, setTreasuryQuickKind] = useState<'receive' | 'pay'>('receive');
  const [treasuryQuickAmount, setTreasuryQuickAmount] = useState('');
  const [treasuryQuickAccount, setTreasuryQuickAccount] = useState('10201');
  const [treasuryQuickPartyId, setTreasuryQuickPartyId] = useState('');
  const [treasuryQuickNote, setTreasuryQuickNote] = useState('');
  const [treasuryQuickBusy, setTreasuryQuickBusy] = useState(false);
  const [approvalsBusy, setApprovalsBusy] = useState(false);
  const [mobileDashboardWidgets, setMobileDashboardWidgets] = useState(loadMobileDashboardWidgets);
  const [widgetCustomizationOpen, setWidgetCustomizationOpen] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(MOBILE_DASHBOARD_WIDGETS_STORAGE_KEY, JSON.stringify(mobileDashboardWidgets));
    } catch {
      // The dashboard remains usable when browser storage is unavailable or full.
    }
  }, [mobileDashboardWidgets]);

  const getMobileWidgetPreference = (id: MobileDashboardWidgetId) =>
    mobileDashboardWidgets.find((widget) => widget.id === id) ??
    DEFAULT_MOBILE_DASHBOARD_WIDGETS.find((widget) => widget.id === id)!;

  const moveMobileDashboardWidget = (id: MobileDashboardWidgetId, direction: -1 | 1) => {
    setMobileDashboardWidgets((current) => {
      const index = current.findIndex((widget) => widget.id === id);
      const targetIndex = index + direction;
      if (index < 0 || targetIndex < 0 || targetIndex >= current.length) return current;
      const next = [...current];
      [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
      return next;
    });
  };

  const unit = currencyUnit || profile.currencyUnit;
  const currencyLabel = unit === 'IRT' ? 'تومان' : 'ریال';
  const todayShamsi = useMemo(() => getTodayShamsi(), []);
  const cashflowForecast = useMemo(
    () => computeFinancialForecast({ trialBalance, vouchers, invoices, cheques, products }),
    [trialBalance, vouchers, invoices, cheques, products]
  );
  const forecast30 = cashflowForecast.horizons[0];
  const forecast30Inflow = addIrr(
    forecast30.scheduledChequeInflowIrr,
    forecast30.expectedArCollectionIrr,
    Math.round(forecast30.projectedSalesIrr * 0.35)
  );
  const forecast30Outflow = addIrr(
    forecast30.scheduledChequeOutflowIrr,
    forecast30.expectedApPaymentIrr,
    Math.round(forecast30.projectedPurchasesIrr * 0.35)
  );

  // 1) Budget Coverage Semi-Circular Arc
  const activeMonthBar = monthlyRevenueBars[hoveredMonthIdx] || monthlyRevenueBars[0];
  const pctFrac = Math.max(0.05, Math.min(1, financialSnapshot.liabilityCoveragePct / 100));
  const arcAngle = Math.PI * (1 - pctFrac);
  const arcEndX = (60 + 46 * Math.cos(arcAngle)).toFixed(1);
  const arcEndY = (60 - 46 * Math.sin(arcAngle)).toFixed(1);
  const liabilityCoverageArcPath = `M 14 60 A 46 46 0 0 1 ${arcEndX} ${arcEndY}`;

  // 2) Sayad Cheque Alerts & Urgency Summary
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

  // 3) GL Health, Open Credit Invoices & Low Stock Products
  const unbalancedVouchersCount = useMemo(
    () =>
      vouchers.filter(
        (v) => Math.abs(Math.round(v.totalDebit || 0) - Math.round(v.totalCredit || 0)) > 1
      ).length,
    [vouchers]
  );

  const lowStockProducts = useMemo(
    () =>
      products
        .filter((p) => p.stock <= (p.reorderPoint ?? 5))
        .sort((a, b) => a.stock - b.stock),
    [products]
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

  // 4) Cash & Bank Accounts Breakdown (101xx & 102xx)
  const cashAndBankAccounts = useMemo(() => {
    const tbMap = new Map(trialBalance.map((r) => [r.accountCode, r]));
    const rows = accounts
      .filter(
        (a) =>
          a.level === 'moein' &&
          a.active !== false &&
          (a.code.startsWith('101') || a.code.startsWith('102'))
      )
      .map((a) => {
        const tb = tbMap.get(a.code);
        const balanceIrr = (tb?.balanceDebit ?? 0) - (tb?.balanceCredit ?? 0);
        const isBank =
          a.code.startsWith('102') || a.code.startsWith('10102') || a.code.startsWith('10103');
        return {
          code: a.code,
          title: a.title,
          balanceIrr,
          isBank,
        };
      })
      .sort((a, b) => Math.abs(b.balanceIrr) - Math.abs(a.balanceIrr));

    const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(r.balanceIrr)));
    return { rows, maxAbs };
  }, [accounts, trialBalance]);

  // 5) Receivables, Payables & Net Position
  const receivablesPayablesSummary = useMemo(() => {
    const receivablesGlIrr =
      financialSnapshot.receivablesIrr ??
      trialBalance
        .filter((r) => r.accountCode.startsWith('103') || r.accountCode.startsWith('104'))
        .reduce((acc, r) => acc + Math.max(0, r.balanceDebit - r.balanceCredit), 0);

    const payablesGlIrr = trialBalance
      .filter((r) => r.accountCode.startsWith('201') || r.accountCode.startsWith('202'))
      .reduce((acc, r) => acc + Math.max(0, r.balanceCredit - r.balanceDebit), 0);

    const activeCheques = cheques.filter(
      (c) => c.nature !== 'guarantee' && (c.status === 'in_box' || c.status === 'deposited')
    );
    const receivableChequesIrr = activeCheques
      .filter((c) => c.direction === 'receivable')
      .reduce((s, c) => s + (c.amount || 0), 0);
    const payableChequesIrr = activeCheques
      .filter((c) => c.direction === 'payable')
      .reduce((s, c) => s + (c.amount || 0), 0);

    const netWorkingLiquidityIrr =
      financialSnapshot.totalLiquidityIrr +
      receivablesGlIrr +
      receivableChequesIrr -
      payablesGlIrr -
      payableChequesIrr;

    return {
      receivablesGlIrr,
      payablesGlIrr,
      receivableChequesIrr,
      payableChequesIrr,
      netWorkingLiquidityIrr,
    };
  }, [
    financialSnapshot.receivablesIrr,
    financialSnapshot.totalLiquidityIrr,
    trialBalance,
    cheques,
  ]);

  // 6) Moadian & VAT Stats
  const moadianStats = useMemo(() => {
    const saleInvoices = invoices.filter(
      (i) => i.invoiceType === 'sale' && i.status !== 'cancelled'
    );
    const confirmedCount = saleInvoices.filter((i) => Boolean(i.taxSerial)).length;
    const pendingSendCount = Math.max(0, saleInvoices.length - confirmedCount);
    const totalVatIrr = saleInvoices.reduce((s, i) => s + (i.vatAmount || 0), 0);
    return {
      totalSaleInvoices: saleInvoices.length,
      confirmedCount,
      pendingSendCount,
      totalVatIrr,
    };
  }, [invoices]);

  // 7) Pending Approvals & Risk Summary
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

  const safeDraftVoucherIds = useMemo(() => {
    return pendingApprovalItems
      .filter((item) => riskAuditMap.get(item.id)?.eligibleForBatchAutoApprove)
      .map((item) => item.id);
  }, [pendingApprovalItems, riskAuditMap]);

  // 8) Recent Invoices & Vouchers Searchable Feed
  const partyNameMap = useMemo(
    () => new Map(parties.map((p) => [p.id, p.name])),
    [parties]
  );

  const recentInvoicesList = useMemo(() => {
    const sorted = [...invoices].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    if (!recentSearch.trim()) return sorted.slice(0, 5);
    return fuzzyFilterAndRank(sorted, recentSearch, (inv) => [
      { text: inv.invoiceNumber, weight: 1.5 },
      { text: partyNameMap.get(inv.partyId) || '', weight: 1.3 },
      { text: inv.date, weight: 1.0 },
    ])
      .slice(0, 6)
      .map((r) => r.item);
  }, [invoices, recentSearch, partyNameMap]);

  const recentVouchersList = useMemo(() => {
    const sorted = [...vouchers].sort((a, b) => b.voucherNumber - a.voucherNumber);
    if (!recentSearch.trim()) return sorted.slice(0, 5);
    return fuzzyFilterAndRank(sorted, recentSearch, (v) => [
      { text: String(v.voucherNumber), weight: 1.5 },
      { text: v.description, weight: 1.2 },
      { text: v.date, weight: 1.0 },
    ])
      .slice(0, 6)
      .map((r) => r.item);
  }, [vouchers, recentSearch]);

  // Handlers
  const handleBatchFinalizeSafeDrafts = async () => {
    if (safeDraftVoucherIds.length === 0) return;
    setApprovalsBusy(true);
    try {
      let okCount = 0;
      for (const vid of safeDraftVoucherIds) {
        try {
          await finalizeVoucher(vid);
          okCount += 1;
        } catch {
          // continue remaining vouchers
        }
      }
      if (okCount > 0) {
        showToast(`${toPersianDigits(okCount)} سند موقت سالم دائمی شد.`);
      }
    } finally {
      setApprovalsBusy(false);
    }
  };

  const handleFinalizeAllDrafts = async () => {
    if (pendingApprovalsSummary.draftVouchersCount === 0) return;
    setApprovalsBusy(true);
    try {
      const count = await finalizeAllDraftVouchers();
      if (count > 0) {
        showToast(`${toPersianDigits(count)} سند موقت به وضعیت قطعی تغییر یافت.`);
      }
    } finally {
      setApprovalsBusy(false);
    }
  };

  const handleQuickTreasurySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericRaw = Number(treasuryQuickAmount.replace(/[^0-9]/g, ''));
    if (!Number.isFinite(numericRaw) || numericRaw <= 0) {
      showToast('لطفاً مبلغ معتبر وارد کنید.', 'warning');
      return;
    }
    const resolvedPartyId = treasuryQuickPartyId || parties[0]?.id || '';
    if (!resolvedPartyId) {
      showToast('ابتدا یک طرف‌حساب انتخاب کنید.', 'warning');
      return;
    }
    const amount = unit === 'IRT' ? Math.round(numericRaw * 10) : Math.round(numericRaw);
    setTreasuryQuickBusy(true);
    try {
      await recordQuickTreasury({
        direction: treasuryQuickKind === 'receive' ? 'receipt' : 'payment',
        amount,
        accountCode: treasuryQuickAccount || '10201',
        partyId: resolvedPartyId,
        description:
          treasuryQuickNote.trim() ||
          `${treasuryQuickKind === 'receive' ? 'دریافت سریع' : 'پرداخت سریع'} از داشبورد موبایل`,
        date: todayShamsi,
      });
      setTreasuryQuickAmount('');
      setTreasuryQuickNote('');
      showToast(
        treasuryQuickKind === 'receive'
          ? 'دریافت وجه با موفقیت ثبت و سند صادر شد.'
          : 'پرداخت وجه با موفقیت ثبت و سند صادر شد.'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ثبت تراکنش خزانه.', 'error');
    } finally {
      setTreasuryQuickBusy(false);
    }
  };

  const balanceStatusDanger =
    !balanceSheet.isBalanced || unbalancedVouchersCount > 0 || auditErrorCount > 0;
  const balanceStatusWarning =
    !balanceStatusDanger &&
    (chequeAlertSummary.urgentAlerts.length > 0 ||
      chequeAlertSummary.overdueCount > 0 ||
      lowStockProducts.length > 0);

  return (
    <div dir="rtl" className="lg:hidden flex flex-col gap-3.5 min-w-0 overflow-x-hidden pb-[calc(6rem+env(safe-area-inset-bottom))]">
      <div className="flex flex-col gap-3.5 min-w-0" aria-label="ویجت‌های اصلی داشبورد">
      {/* 2. Mobile Hero Card: Net Liquidity & Quick Command (from billion.co_pwa.html) */}
      <section aria-label="وضعیت نقدینگی و فرماندهی سریع" hidden={!getMobileWidgetPreference('hero-liquidity').visible} style={{ order: mobileDashboardWidgets.findIndex((widget) => widget.id === 'hero-liquidity'), display: getMobileWidgetPreference('hero-liquidity').visible ? undefined : 'none' }} className={`${MOBILE_CARD_SURFACE} active-card-glow rounded-[24px] p-4 relative overflow-hidden flex flex-col gap-3.5`}>
        <div className="spatial-grid-pattern absolute inset-0 opacity-60 pointer-events-none" aria-hidden="true" />
        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="flex flex-col min-w-0">
            <span className="text-[11px] font-medium text-slate-500 dark:text-cool-gray">
              وضعیت نقدینگی و فرماندهی سریع
            </span>
            <span className="text-xs font-bold text-light-primary dark:text-ice-cyan mt-0.5 truncate">
              {companyName}
            </span>
            <span className="mt-1 inline-flex w-fit px-2 py-0.5 rounded-full bg-emerald-400/15 border border-emerald-400/35 text-[9px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {auditErrorCount === 0 ? 'تراز' : `${toPersianDigits(auditErrorCount)} خطا`}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
          <div className={`inline-flex items-center p-0.5 rounded-full ${MOBILE_SUBCARD_SURFACE} shrink-0`}>
            <button
              type="button"
              onClick={() => onSetCurrencyUnit('IRT')}
              className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold transition-colors cursor-pointer ${
                currencyUnit === 'IRT'
                  ? 'bg-light-primary dark:bg-sky-accent text-white dark:text-dark-on-primary'
                  : 'text-slate-500 dark:text-cool-gray'
              }`}
            >
              تومان
            </button>
            <button
              type="button"
              onClick={() => onSetCurrencyUnit('IRR')}
              className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold transition-colors cursor-pointer ${
                currencyUnit === 'IRR'
                  ? 'bg-light-primary dark:bg-sky-accent text-white dark:text-dark-on-primary'
                  : 'text-slate-500 dark:text-cool-gray'
              }`}
            >
              ریال
            </button>
          </div>
            <button type="button" onClick={() => setShowMobileDisplayTools((prev) => !prev)} aria-label="نمایش ابزارهای داشبورد" aria-expanded={showMobileDisplayTools} className={`w-9 h-9 rounded-xl ${MOBILE_SUBCARD_SURFACE} text-light-primary dark:text-ice-cyan inline-flex items-center justify-center`}>
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="relative z-10 flex items-baseline justify-between gap-2">
          <div className="text-2xl font-black text-light-on-surface dark:text-crisp-white tabular-nums tracking-tight">
            {formatMoney(financialSnapshot.totalLiquidityIrr, currencyUnit)}
          </div>
          <span className="px-2.5 py-1 rounded-full bg-emerald-400/15 border border-emerald-400/35 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold tabular-nums shrink-0">
            {financialSnapshot.netMarginPct >= 0 ? '+' : ''}
            {toPersianDigits(financialSnapshot.netMarginPct)}٪ حاشیه
          </span>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-1.5 text-[10.5px]">
          <span className={`px-2.5 py-1 rounded-full ${MOBILE_SUBCARD_SURFACE} text-slate-600 dark:text-cool-gray tabular-nums`}>
            بانک:{' '}
            <strong className="text-light-on-surface dark:text-crisp-white">
              {formatCompactMoney(financialSnapshot.bankIrr, currencyUnit)}
            </strong>
          </span>
          <span className={`px-2.5 py-1 rounded-full ${MOBILE_SUBCARD_SURFACE} text-slate-600 dark:text-cool-gray tabular-nums`}>
            اسناد:{' '}
            <strong className="text-light-primary dark:text-ice-cyan">
              {toPersianDigits(vouchersCount)}
            </strong>
          </span>
          <span className={`px-2.5 py-1 rounded-full ${MOBILE_SUBCARD_SURFACE} text-slate-600 dark:text-cool-gray tabular-nums`}>
            چک فعال:{' '}
            <strong className="text-amber-600 dark:text-amber-300">
              {toPersianDigits(financialSnapshot.activeCheques.length)}
            </strong>
          </span>
        </div>

        <div className="relative z-10 grid grid-cols-2 gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => onNavigate('invoices', 'new-sale', 'inv-sale')}
            className="min-h-[44px] px-3 py-2 rounded-full bg-light-primary dark:bg-sky-accent text-white dark:text-dark-on-primary text-xs font-extrabold cyan-glow inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98]"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>فاکتور سریع</span>
          </button>
          <button
            type="button"
            onClick={onOpenQuickSheet}
            className="stitch-glass-btn min-h-[44px] px-3 py-2 rounded-full text-light-primary dark:text-ice-cyan text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98]"
          >
            <Zap className="w-4 h-4 shrink-0" />
            <span>ثبت سریع ۱۵ ثانیه‌ای</span>
          </button>
        </div>
      </section>

      {showMobileDisplayTools && (
        <div className={`${MOBILE_CARD_SURFACE} rounded-2xl p-2.5 grid grid-cols-2 gap-2`}>
          <button
            type="button"
            onClick={onOpenVisionScanner}
            className="stitch-glass-btn min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-light-primary dark:text-ice-cyan cursor-pointer"
          >
            <ScanLine className="w-3.5 h-3.5 shrink-0" />
            <span>اسکن سند / OCR</span>
          </button>
          <button
            type="button"
            onClick={onTriggerBackup}
            className="stitch-glass-btn min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer"
          >
            <HardDrive className="w-3.5 h-3.5 shrink-0" />
            <span>بکاپ فوری</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('treasury', 'cheques', 'tr-cheques')}
            className="stitch-glass-btn min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-amber-700 dark:text-amber-300 cursor-pointer"
          >
            <span>چک و پیامک بانکی</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('reports', 'vat', 'rep-vat')}
            className="stitch-glass-btn min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer"
          >
            <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
            <span>مودیان و QR</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new Event('apex:open-calculator'));
              }
            }}
            className="stitch-glass-btn min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-light-primary dark:text-ice-cyan cursor-pointer"
          >
            <Calculator className="w-3.5 h-3.5 shrink-0" />
            <span>ماشین‌حساب شناور</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new Event('apex:open-excel-import'));
              }
            }}
            className="stitch-glass-btn min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-sky-700 dark:text-sky-300 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
            <span>ورود گروهی اکسل</span>
          </button>
          {onOpenCopilot && (
            <button
              type="button"
              onClick={onOpenCopilot}
              className="stitch-glass-btn col-span-2 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-sky-600 dark:text-ice-cyan cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>دستیار محلی هوشمند</span>
            </button>
          )}
        </div>
      )}

      {/* Stitch PWA widget 2: read-only 30-day cashflow forecast from the financial forecast engine. */}
      <section aria-label="پیش‌بینی جریان نقدینگی" hidden={!getMobileWidgetPreference('cashflow-forecast').visible} style={{ order: mobileDashboardWidgets.findIndex((widget) => widget.id === 'cashflow-forecast'), display: getMobileWidgetPreference('cashflow-forecast').visible ? undefined : 'none' }} className={`${MOBILE_CARD_SURFACE} stitch-forecast-card rounded-[22px] p-3.5 flex flex-col gap-3`}>
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-xs font-extrabold text-light-on-surface dark:text-crisp-white">پیش‌بینی جریان نقدینگی</h2>
            <p className="text-[10px] text-slate-500 dark:text-cool-gray mt-0.5">بر پایه روند فاکتورها، مانده دفتر و سررسید چک‌ها</p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-sky-400/15 border border-sky-300/30 text-[10px] font-bold text-light-primary dark:text-ice-cyan shrink-0">۳۰ روز</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className={`${MOBILE_SUBCARD_SURFACE} rounded-xl p-2 min-w-0`}>
            <span className="block text-[9px] text-slate-500 dark:text-cool-gray">ورودی برآوردی</span>
            <strong className="block mt-1 text-[11px] font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300 truncate">{formatCompactMoney(forecast30Inflow, unit)}</strong>
          </div>
          <div className={`${MOBILE_SUBCARD_SURFACE} rounded-xl p-2 min-w-0`}>
            <span className="block text-[9px] text-slate-500 dark:text-cool-gray">خروجی برآوردی</span>
            <strong className="block mt-1 text-[11px] font-extrabold tabular-nums text-amber-700 dark:text-amber-300 truncate">{formatCompactMoney(forecast30Outflow, unit)}</strong>
          </div>
          <div className={`${MOBILE_SUBCARD_SURFACE} rounded-xl p-2 min-w-0`}>
            <span className="block text-[9px] text-slate-500 dark:text-cool-gray">مانده پیش‌بینی</span>
            <strong className={`block mt-1 text-[11px] font-extrabold tabular-nums truncate ${forecast30.liquidityWarning ? 'text-rose-600 dark:text-rose-300' : 'text-light-primary dark:text-ice-cyan'}`}>{formatCompactMoney(forecast30.projectedEndingCashIrr, unit)}</strong>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 text-[9px] text-slate-500 dark:text-cool-gray">
          <span>برآورد تحلیلی و غیرقطعی؛ بدون ثبت سند یا تغییر مانده حساب‌ها</span>
          {forecast30.liquidityWarning && <span className="font-bold text-rose-600 dark:text-rose-300 shrink-0">هشدار نقدینگی</span>}
        </div>
      </section>

      {/* 3. Mobile 2x2 Compact KPI Glass Grid */}
      <section aria-label="شاخص‌های کلیدی داشبورد" hidden={!getMobileWidgetPreference('kpi-grid').visible} style={{ order: mobileDashboardWidgets.findIndex((widget) => widget.id === 'kpi-grid'), display: getMobileWidgetPreference('kpi-grid').visible ? undefined : 'none' }} className="grid grid-cols-2 gap-3 min-w-0">
        <button
          type="button"
          onClick={() => onNavigate('reports', 'pnl', 'rep-pnl')}
          className={`${MOBILE_CARD_SURFACE} rounded-[20px] p-3.5 min-w-0 overflow-hidden flex flex-col justify-between gap-2 text-right cursor-pointer`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] text-slate-600 dark:text-cool-gray truncate">فروش و درآمد</span>
            <span className="px-1.5 py-0.5 rounded-full bg-emerald-400/15 text-emerald-700 dark:text-emerald-300 text-[9.5px] font-bold shrink-0">
              فعال
            </span>
          </div>
          <div className="text-base font-extrabold text-light-on-surface dark:text-crisp-white tabular-nums truncate">
            {formatCompactMoney(periodRevenueIrr, currencyUnit)}
          </div>
          <svg className="w-full h-7" viewBox="0 0 120 28" fill="none" aria-hidden="true">
            <path
              d="M0 22 C24 20, 38 12, 60 15 C82 18, 96 6, 120 3"
              stroke="#34D399"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('treasury', 'cheques', 'tr-cheques')}
          className={`${MOBILE_CARD_SURFACE} rounded-[20px] p-3.5 min-w-0 overflow-hidden flex flex-col justify-between gap-2 text-right cursor-pointer`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] text-slate-600 dark:text-cool-gray truncate">چک‌های سررسید</span>
            <span className="px-1.5 py-0.5 rounded-full bg-amber-400/15 text-amber-700 dark:text-amber-300 text-[9.5px] font-bold shrink-0">
              در جریان
            </span>
          </div>
          <div className="text-base font-extrabold text-light-on-surface dark:text-crisp-white tabular-nums truncate">
            {toPersianDigits(financialSnapshot.activeCheques.length)} فقره
          </div>
          <div className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums truncate">
            {formatCompactMoney(financialSnapshot.activeChequesSumIrr, currencyUnit)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('reports', 'balance', 'rep-balance')}
          className={`${MOBILE_CARD_SURFACE} rounded-[20px] p-3.5 min-w-0 overflow-hidden flex flex-col justify-between gap-1.5 text-right cursor-pointer`}
        >
          <span className="text-[11px] text-slate-600 dark:text-cool-gray truncate">پوشش بدهی‌ها</span>
          <div className="flex items-center justify-between gap-2">
            <span className="text-lg font-black text-light-primary dark:text-ice-cyan tabular-nums">
              {toPersianDigits(financialSnapshot.liabilityCoveragePct)}٪
            </span>
            <svg className="w-16 h-9 shrink-0" viewBox="0 0 120 68" aria-hidden="true">
              <path
                d="M 14 60 A 46 46 0 0 1 106 60"
                fill="none"
                stroke="rgba(148,163,184,0.22)"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray="3 5"
              />
              <path
                d={liabilityCoverageArcPath}
                fill="none"
                stroke="#67E8F9"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray="3 5"
              />
            </svg>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('inventory', '', 'inv-products')}
          className={`${MOBILE_CARD_SURFACE} rounded-[20px] p-3.5 min-w-0 overflow-hidden flex flex-col justify-between gap-2 text-right cursor-pointer`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] text-slate-600 dark:text-cool-gray truncate">ارزش انبار</span>
            <span className="px-1.5 py-0.5 rounded-full bg-sky-accent/15 text-light-primary dark:text-ice-cyan text-[9.5px] font-bold shrink-0 tabular-nums">
              {toPersianDigits(productsCount)} کالا
            </span>
          </div>
          <div className="text-base font-extrabold text-light-on-surface dark:text-crisp-white tabular-nums truncate">
            {formatCompactMoney(financialSnapshot.inventoryIrr, currencyUnit)}
          </div>
          <div className="text-[10.5px] text-slate-600 dark:text-cool-gray truncate tabular-nums">
            {financialSnapshot.lowStockCount > 0
              ? `${toPersianDigits(financialSnapshot.lowStockCount)} قلم زیر حداقل`
              : 'موجودی انبار کامل'}
          </div>
        </button>
      </section>

      {/* 6. Mobile 4-Step Moadian Progress Strip + Expanded VAT & Tax Readiness Tracker */}
      <section aria-label="سامانه مودیان و آمادگی ارزش افزوده" hidden={!getMobileWidgetPreference('moadian-progress').visible} style={{ order: mobileDashboardWidgets.findIndex((widget) => widget.id === 'moadian-progress'), display: getMobileWidgetPreference('moadian-progress').visible ? undefined : 'none' }} className={`${MOBILE_CARD_SURFACE} rounded-[22px] p-4 flex flex-col gap-3`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileCheck2 className="w-4 h-4 text-light-primary dark:text-ice-cyan shrink-0" />
            <h2 className="text-xs font-extrabold text-light-on-surface dark:text-crisp-white truncate">
              سامانه مودیان و آمادگی ارزش‌افزوده
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('reports', 'vat', 'rep-vat')}
            className="text-[11px] font-bold text-light-primary dark:text-ice-cyan tabular-nums cursor-pointer shrink-0"
          >
            مرحله {toPersianDigits(financialSnapshot.moadianStep)} از ۴ ·{' '}
            {toPersianDigits(financialSnapshot.moadianPct)}٪
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {[1, 2, 3, 4].map((step) => (
            <div
              key={step}
              className={`h-2 rounded-full ${
                step <= financialSnapshot.moadianStep
                  ? 'bg-light-primary dark:bg-sky-accent cyan-glow'
                  : 'bg-slate-200 dark:bg-white/10'
              }`}
            />
          ))}
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className={`${MOBILE_SUBCARD_SURFACE} rounded-xl p-2.5 text-center`}>
            <div className="text-[10px] text-slate-500 dark:text-cool-gray">دارای شناسه مالیاتی</div>
            <div className="text-xs font-extrabold text-emerald-600 dark:text-emerald-300 tabular-nums mt-0.5">
              {toPersianDigits(moadianStats.confirmedCount)} از{' '}
              {toPersianDigits(moadianStats.totalSaleInvoices)}
            </div>
          </div>
          <div className={`${MOBILE_SUBCARD_SURFACE} rounded-xl p-2.5 text-center`}>
            <div className="text-[10px] text-slate-500 dark:text-cool-gray">در انتظار ارسال</div>
            <div className="text-xs font-extrabold text-amber-600 dark:text-amber-300 tabular-nums mt-0.5">
              {toPersianDigits(moadianStats.pendingSendCount)} فاکتور
            </div>
          </div>
          <div className={`${MOBILE_SUBCARD_SURFACE} rounded-xl p-2.5 text-center`}>
            <div className="text-[10px] text-slate-500 dark:text-cool-gray">جمع مالیات</div>
            <div className="text-xs font-extrabold text-light-on-surface dark:text-crisp-white tabular-nums mt-0.5 truncate">
              {formatCompactMoney(moadianStats.totalVatIrr, unit)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onNavigate('reports', 'vat', 'rep-vat')}
            className="stitch-glass-btn min-h-[44px] rounded-xl px-3 py-2 text-[11px] font-bold text-light-primary dark:text-ice-cyan cursor-pointer"
          >
            کارتابل ارزش‌افزوده و QR
          </button>
          <button
            type="button"
            onClick={() => onNavigate('reports', 'seasonal-169', 'rep-169')}
            className="stitch-glass-btn min-h-[44px] rounded-xl px-3 py-2 text-[11px] font-bold text-light-on-surface dark:text-crisp-white cursor-pointer"
          >
            گزارش فصلی ماده ۱۶۹
          </button>
        </div>
      </section>

      {/* 7. Mobile Analytics Switcher Card (Monthly Revenue vs Asset Mix) */}
      <section aria-label="روند فروش و ترکیب دارایی" hidden={!getMobileWidgetPreference('analytics-chart').visible} style={{ order: mobileDashboardWidgets.findIndex((widget) => widget.id === 'analytics-chart'), display: getMobileWidgetPreference('analytics-chart').visible ? undefined : 'none' }} className={`${MOBILE_CARD_SURFACE} rounded-[22px] p-4 flex flex-col gap-3`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-extrabold text-light-on-surface dark:text-crisp-white">
            روند فروش و ترکیب دارایی
          </h2>
          <div className={`inline-flex p-0.5 rounded-full ${MOBILE_SUBCARD_SURFACE}`}>
            <button
              type="button"
              onClick={() => setMobileAnalyticsTab('monthly')}
              className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold cursor-pointer ${
                mobileAnalyticsTab === 'monthly'
                  ? 'bg-light-primary dark:bg-sky-accent text-white dark:text-dark-on-primary'
                  : 'text-slate-500 dark:text-cool-gray'
              }`}
            >
              روند ماهانه
            </button>
            <button
              type="button"
              onClick={() => setMobileAnalyticsTab('mix')}
              className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold cursor-pointer ${
                mobileAnalyticsTab === 'mix'
                  ? 'bg-light-primary dark:bg-sky-accent text-white dark:text-dark-on-primary'
                  : 'text-slate-500 dark:text-cool-gray'
              }`}
            >
              ترکیب دارایی
            </button>
          </div>
        </div>

        {mobileAnalyticsTab === 'monthly' ? (
          <div className="space-y-2.5">
            <div className={`flex items-center justify-between text-[11px] ${MOBILE_SUBCARD_SURFACE} rounded-full px-3 py-1.5`}>
              <span className="font-bold text-light-primary dark:text-ice-cyan">
                {activeMonthBar.full}
              </span>
              <span className="font-bold text-light-on-surface dark:text-crisp-white tabular-nums">
                {formatMoney(activeMonthBar.amountIrr, currencyUnit)}
              </span>
            </div>
            <div className="grid grid-cols-12 gap-1 items-end h-28 pt-2">
              {monthlyRevenueBars.map((bar, idx) => {
                const isActive = idx === hoveredMonthIdx;
                return (
                  <button
                    key={bar.key}
                    type="button"
                    onClick={() => setHoveredMonthIdx(idx)}
                    aria-label={`فروش ${bar.full}`}
                    className="flex flex-col items-center justify-end gap-1 h-full cursor-pointer"
                  >
                    <span
                      style={{ height: `${bar.pct}%` }}
                      className={`w-full max-w-[10px] rounded-t-full transition-all ${
                        isActive
                          ? 'bg-light-primary dark:bg-sky-accent cyan-glow'
                          : 'bg-slate-300/80 dark:bg-white/15'
                      }`}
                    />
                    <span
                      className={`text-[9px] font-bold ${
                        isActive
                          ? 'text-light-primary dark:text-ice-cyan'
                          : 'text-slate-500 dark:text-cool-gray'
                      }`}
                    >
                      {bar.short}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {[
              { label: 'موجودی بانک‌ها', pct: assetMix.bankPct, val: assetMix.bankIrr, color: 'bg-sky-accent' },
              { label: 'حساب‌ها و اسناد دریافتنی', pct: assetMix.recPct, val: assetMix.recIrr, color: 'bg-emerald-400' },
              { label: 'صندوق و موجودی کالا', pct: assetMix.cashInvPct, val: assetMix.cashInvIrr, color: 'bg-amber-warn' },
            ].map((seg) => (
              <div key={seg.label} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-600 dark:text-cool-gray">{seg.label}</span>
                  <span className="font-bold text-light-on-surface dark:text-crisp-white tabular-nums">
                    {toPersianDigits(seg.pct)}٪ · {formatCompactMoney(seg.val, currencyUnit)}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                  <div className={`h-full rounded-full ${seg.color}`} style={{ width: `${seg.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Stitch PWA widget 6: bank SMS and alerts. No fabricated SMS records are shown. */}
      <section aria-label="پیامک‌های بانکی و هشدارها" hidden={!getMobileWidgetPreference('bank-sms').visible} style={{ order: mobileDashboardWidgets.findIndex((widget) => widget.id === 'bank-sms'), display: getMobileWidgetPreference('bank-sms').visible ? undefined : 'none' }} className={`${MOBILE_CARD_SURFACE} rounded-[22px] p-4 flex flex-col gap-3`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-400/15 border border-sky-300/30 flex items-center justify-center text-light-primary dark:text-ice-cyan shrink-0"><MessageSquare className="w-4 h-4" /></div>
            <div className="min-w-0">
              <h2 className="text-xs font-extrabold text-light-on-surface dark:text-crisp-white">پیامک‌های بانکی و هشدارها</h2>
              <p className="text-[10.5px] text-slate-500 dark:text-cool-gray mt-0.5">استخراج مبلغ، تاریخ و شرح تراکنش از متن پیامک بانکی</p>
            </div>
          </div>
          <span className="px-2 py-1 rounded-full bg-sky-400/15 border border-sky-300/30 text-[10px] font-bold text-light-primary dark:text-ice-cyan shrink-0">پردازش محلی</span>
        </div>
        <div className={`${MOBILE_SUBCARD_SURFACE} rounded-xl px-3 py-3 flex items-center justify-between gap-3`}>
          <span className="text-[11px] leading-5 text-slate-600 dark:text-cool-gray">برای مشاهده و تبدیل پیامک واقعی بانک به سند خزانه، متن پیامک را وارد کنید.</span>
          <button type="button" onClick={() => setBankSmsParserOpen(true)} className="min-h-[44px] px-3 rounded-xl bg-sky-accent text-[#00354A] text-[11px] font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer">
            <MessageSquare className="w-3.5 h-3.5" /> تحلیل پیامک
          </button>
        </div>
      </section>

      </div>

      {/* 4. RESTORED: Morning Smart Briefing & GL Health Bar */}
      <section aria-label="خلاصه هوشمند صبحگاهی" className={`${MOBILE_CARD_SURFACE} rounded-[22px] p-4 flex flex-col gap-3`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-8 h-8 rounded-xl inline-flex items-center justify-center shrink-0 ${
                balanceStatusDanger
                  ? 'bg-rose-500/15 text-rose-500 dark:text-rose-400'
                  : balanceStatusWarning
                    ? 'bg-amber-500/15 text-amber-500 dark:text-amber-400'
                    : 'bg-sky-400/15 text-[#00668A] dark:text-[#38BDF8]'
              }`}
            >
              {balanceStatusDanger ? (
                <ShieldAlert className="w-4 h-4" />
              ) : balanceStatusWarning ? (
                <AlertTriangle className="w-4 h-4" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
            </span>
            <div className="min-w-0">
              <h2 className="text-xs font-extrabold text-light-on-surface dark:text-crisp-white truncate">
                خلاصه هوشمند امروز
              </h2>
              <p className="text-[10.5px] text-slate-500 dark:text-cool-gray tabular-nums">
                {toPersianDigits(todayShamsi)} ·{' '}
                {balanceStatusDanger
                  ? !balanceSheet.isBalanced
                    ? `اختلاف تراز (${formatCompactMoney(Math.abs(balanceSheet.difference), unit)})`
                    : `${toPersianDigits(unbalancedVouchersCount)} سند ناتراز`
                  : balanceStatusWarning
                    ? 'تراز متوازن · موارد نیازمند پیگیری'
                    : 'تراز دفاتر کاملاً متوازن'}
              </p>
            </div>
          </div>

          {unbalancedVouchersCount > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('vouchers', 'filter-unbalanced', 'voucher-list')}
              className="px-2.5 py-1 rounded-full bg-rose-500/15 border border-rose-400/35 text-rose-600 dark:text-rose-300 text-[10px] font-bold cursor-pointer shrink-0"
            >
              رفع ناترازی
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2">
          <button
            type="button"
            onClick={() => onNavigate('treasury', 'cheques', 'tr-cheques')}
            className={`${MOBILE_SUBCARD_SURFACE} min-h-[44px] rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-right cursor-pointer`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Landmark className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate">
                چک‌های نزدیک و معوق
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs font-extrabold text-light-on-surface dark:text-crisp-white tabular-nums">
                {toPersianDigits(chequeAlertSummary.urgentAlerts.length)} فقره
                {chequeAlertSummary.overdueCount > 0
                  ? ` (${toPersianDigits(chequeAlertSummary.overdueCount)} معوق)`
                  : ''}
              </span>
              <ChevronLeft className="w-3.5 h-3.5 text-slate-400" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('inventory', 'reorder-alerts', 'inv-products')}
            className={`${MOBILE_SUBCARD_SURFACE} min-h-[44px] rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-right cursor-pointer`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Package className="w-4 h-4 text-[#00668A] dark:text-[#38BDF8] shrink-0" />
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate">
                هشدار نقطه سفارش انبار
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs font-extrabold text-light-on-surface dark:text-crisp-white tabular-nums">
                {lowStockProducts.length > 0
                  ? `${toPersianDigits(lowStockProducts.length)} قلم نیاز به خرید`
                  : 'موجودی ایمن'}
              </span>
              <ChevronLeft className="w-3.5 h-3.5 text-slate-400" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('invoices', 'filter-sale', 'inv-list')}
            className={`${MOBILE_SUBCARD_SURFACE} min-h-[44px] rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-right cursor-pointer`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate">
                فاکتورهای باز / نسیه
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs font-extrabold text-light-on-surface dark:text-crisp-white tabular-nums">
                {toPersianDigits(openCreditStats.count)} مورد ·{' '}
                {formatCompactMoney(openCreditStats.totalIrr, unit)}
              </span>
              <ChevronLeft className="w-3.5 h-3.5 text-slate-400" />
            </div>
          </button>
        </div>
      </section>

      {/* 5. RESTORED: Always-Visible Operational Quick Triggers & Module Shortcuts */}
      <section aria-label="ابزارهای عملیاتی و میانبر ماژول‌ها" className={`${MOBILE_CARD_SURFACE} rounded-[22px] p-4 flex flex-col gap-3`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-extrabold text-light-on-surface dark:text-crisp-white">
            ابزارهای عملیاتی و دسترسی سریع
          </h2>
          <span className="text-[10.5px] font-bold text-[#00668A] dark:text-[#67E8F9]">
            عملیات یک‌لمسی
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setWidgetCustomizationOpen(true)} className={`${MOBILE_SUBCARD_SURFACE} min-h-[44px] rounded-xl px-3 py-2.5 flex items-center gap-2 text-right hover:border-cyan-300/45 cursor-pointer col-span-2`}>
            <SlidersHorizontal className="w-4 h-4 text-[#00668A] dark:text-[#38BDF8] shrink-0" />
            <div className="min-w-0">
              <div className="text-[11.5px] font-bold text-light-on-surface dark:text-crisp-white truncate">مدیریت و چیدمان ویجت‌ها</div>
              <div className="text-[10px] text-slate-500 dark:text-cool-gray truncate">نمایش، پنهان‌سازی و مرتب‌سازی کارت‌های اصلی</div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('invoices', 'new-sale', 'inv-sale')}
            className={`${MOBILE_SUBCARD_SURFACE} min-h-[44px] rounded-xl px-3 py-2.5 flex items-center gap-2 text-right hover:border-cyan-300/45 cursor-pointer`}
          >
            <QrCode className="w-4 h-4 text-[#00668A] dark:text-[#38BDF8] shrink-0" />
            <div className="min-w-0">
              <div className="text-[11.5px] font-bold text-light-on-surface dark:text-crisp-white truncate">
                بارکدخوان فاکتور
              </div>
              <div className="text-[10px] text-slate-500 dark:text-cool-gray truncate">
                فروش سریع با اسکن
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('treasury', 'quick', 'tr-quick')}
            className={`${MOBILE_SUBCARD_SURFACE} min-h-[44px] rounded-xl px-3 py-2.5 flex items-center gap-2 text-right hover:border-cyan-300/45 cursor-pointer`}
          >
            <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-[11.5px] font-bold text-light-on-surface dark:text-crisp-white truncate">
                تحلیل پیامک بانکی
              </div>
              <div className="text-[10px] text-slate-500 dark:text-cool-gray truncate">
                تبدیل خودکار به سند
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('treasury', 'cheques', 'tr-cheques')}
            className={`${MOBILE_SUBCARD_SURFACE} min-h-[44px] rounded-xl px-3 py-2.5 flex items-center gap-2 text-right hover:border-cyan-300/45 cursor-pointer`}
          >
            <Landmark className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-[11.5px] font-bold text-light-on-surface dark:text-crisp-white truncate">
                ویزارد دسته چک
              </div>
              <div className="text-[10px] text-slate-500 dark:text-cool-gray truncate">
                ثبت سریال صیادی
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenVisionScanner}
            className={`${MOBILE_SUBCARD_SURFACE} min-h-[44px] rounded-xl px-3 py-2.5 flex items-center gap-2 text-right hover:border-cyan-300/45 cursor-pointer`}
          >
            <ScanLine className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9] shrink-0" />
            <div className="min-w-0">
              <div className="text-[11.5px] font-bold text-light-on-surface dark:text-crisp-white truncate">
                اسکن هوشمند OCR
              </div>
              <div className="text-[10px] text-slate-500 dark:text-cool-gray truncate">
                قرائت تصویر فاکتور
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new Event('apex:open-calculator'));
              }
            }}
            className={`${MOBILE_SUBCARD_SURFACE} min-h-[44px] rounded-xl px-3 py-2.5 flex items-center gap-2 text-right hover:border-cyan-300/45 cursor-pointer`}
          >
            <Calculator className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-[11.5px] font-bold text-light-on-surface dark:text-crisp-white truncate">
                ماشین‌حساب نواردار
              </div>
              <div className="text-[10px] text-slate-500 dark:text-cool-gray truncate">
                جمع و درج مستقیم
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new Event('apex:open-excel-import'));
              }
            }}
            className={`${MOBILE_SUBCARD_SURFACE} min-h-[44px] rounded-xl px-3 py-2.5 flex items-center gap-2 text-right hover:border-cyan-300/45 cursor-pointer`}
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-[11.5px] font-bold text-light-on-surface dark:text-crisp-white truncate">
                ورود گروهی اکسل
              </div>
              <div className="text-[10px] text-slate-500 dark:text-cool-gray truncate">
                کالا، حساب و طرف‌حساب
              </div>
            </div>
          </button>
        </div>

        {/* Scrollable Horizontal Quick Module Capsules */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
          {(
            [
              { label: 'سند جدید', mod: 'vouchers' as const, intent: 'new-voucher', subKey: 'voucher-new' },
              { label: 'فاکتور خرید', mod: 'invoices' as const, intent: 'new-purchase', subKey: 'inv-purchase' },
              { label: 'مغایرت بانکی', mod: 'treasury' as const, intent: 'reconciliation', subKey: 'tr-reconciliation' },
              { label: 'طرف‌حساب‌ها', mod: 'parties' as const, intent: '', subKey: 'parties' },
              { label: 'پورسانت بازاریاب', mod: 'parties' as const, intent: 'brokers', subKey: 'parties' },
              { label: 'کاردکس انبار', mod: 'inventory' as const, intent: 'kardex', subKey: 'inv-kardex' },
              { label: 'تراز آزمایشی', mod: 'reports' as const, intent: 'trial', subKey: 'rep-trial' },
              { label: 'سود و زیان', mod: 'reports' as const, intent: 'pnl', subKey: 'rep-pnl' },
              { label: 'سنی مطالبات', mod: 'reports' as const, intent: 'aging', subKey: 'rep-aging' },
              { label: 'ارز و تسعیر', mod: 'currencies' as const, intent: 'rates', subKey: 'tr-fx-reval' },
              { label: 'واردات و گمرک', mod: 'commercial' as const, intent: 'imports', subKey: 'comm-imports' },
              { label: 'حقوق و دستمزد', mod: 'corporate' as const, intent: 'payroll', subKey: 'corp-payroll' },
              { label: 'مرکز حسابرسی', mod: 'audit' as const, intent: '', subKey: 'audit-center' },
            ] as const
          ).map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigate(item.mod, item.intent, item.subKey)}
              className={`${MOBILE_SUBCARD_SURFACE} px-3 py-1.5 rounded-full text-[11px] font-semibold text-light-on-surface dark:text-crisp-white hover:border-cyan-300/45 shrink-0 cursor-pointer`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      {/* Existing What-If cashflow simulator retained as an operational tool beyond the six reference widgets. */}
      <section className={`${MOBILE_CARD_SURFACE} stitch-cashflow-simulator rounded-[22px] p-3`}>
        <CashflowSimulatorCard />
      </section>

      {/* 8. RESTORED: Cash & Bank Accounts Breakdown + Quick 1-Tap Treasury */}
      <section aria-label="تفکیک موجودی صندوق و بانک‌ها" className={`${MOBILE_CARD_SURFACE} rounded-[22px] p-4 flex flex-col gap-3`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Wallet className="w-4 h-4 text-[#00668A] dark:text-[#38BDF8] shrink-0" />
            <h2 className="text-xs font-extrabold text-light-on-surface dark:text-crisp-white truncate">
              تفکیک نقدینگی صندوق و بانک‌ها
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('treasury', 'quick', 'tr-quick')}
            className="text-[11px] font-bold text-[#00668A] dark:text-[#67E8F9] cursor-pointer shrink-0"
          >
            خزانه کامل
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className={`${MOBILE_SUBCARD_SURFACE} rounded-xl p-2.5`}>
            <div className="text-[10px] text-slate-500 dark:text-cool-gray">کل بانک‌ها</div>
            <div className="text-sm font-black text-[#00668A] dark:text-[#67E8F9] tabular-nums mt-0.5 truncate">
              {formatCompactMoney(financialSnapshot.bankIrr, unit)}
            </div>
          </div>
          <div className={`${MOBILE_SUBCARD_SURFACE} rounded-xl p-2.5`}>
            <div className="text-[10px] text-slate-500 dark:text-cool-gray">کل صندوق و تنخواه</div>
            <div className="text-sm font-black text-emerald-600 dark:text-emerald-300 tabular-nums mt-0.5 truncate">
              {formatCompactMoney(financialSnapshot.cashIrr, unit)}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          {cashAndBankAccounts.rows.slice(0, 4).map((acc) => {
            const pct = Math.max(
              6,
              Math.min(100, Math.round((Math.abs(acc.balanceIrr) / cashAndBankAccounts.maxAbs) * 100))
            );
            return (
              <button
                key={acc.code}
                type="button"
                onClick={() => onNavigate('reports', `ledger:${acc.code}`)}
                className={`${MOBILE_SUBCARD_SURFACE} w-full rounded-xl px-3 py-2 text-right space-y-1.5 cursor-pointer`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-light-on-surface dark:text-crisp-white truncate">
                    {acc.title}{' '}
                    <span className="font-code text-[10px] text-slate-400">
                      ({toPersianDigits(acc.code)})
                    </span>
                  </span>
                  <span className="font-extrabold tabular-nums text-[#00668A] dark:text-[#67E8F9] shrink-0">
                    {formatCompactMoney(acc.balanceIrr, unit)}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${acc.isBank ? 'bg-[#38BDF8]' : 'bg-emerald-400'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* Compact 1-Tap Quick Treasury Receive / Pay Form */}
        <form onSubmit={handleQuickTreasurySubmit} className={`${MOBILE_SUBCARD_SURFACE} rounded-2xl p-3 space-y-2`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-light-on-surface dark:text-crisp-white">
              ثبت سریع دریافت / پرداخت خزانه
            </span>
            <div className="inline-flex rounded-full p-0.5 bg-slate-200/70 dark:bg-white/10">
              <button
                type="button"
                onClick={() => setTreasuryQuickKind('receive')}
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${
                  treasuryQuickKind === 'receive'
                    ? 'bg-emerald-500 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                دریافت
              </button>
              <button
                type="button"
                onClick={() => setTreasuryQuickKind('pay')}
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${
                  treasuryQuickKind === 'pay'
                    ? 'bg-rose-500 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                پرداخت
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              inputMode="numeric"
              value={treasuryQuickAmount}
              onChange={(e) => setTreasuryQuickAmount(e.target.value)}
              placeholder={`مبلغ (${currencyLabel})`}
              aria-label="مبلغ دریافت یا پرداخت سریع"
              className="h-10 px-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0B131E] text-xs font-code tabular-nums text-light-on-surface dark:text-crisp-white"
            />
            <select
              value={treasuryQuickAccount}
              onChange={(e) => setTreasuryQuickAccount(e.target.value)}
              aria-label="انتخاب صندوق یا بانک"
              className="h-10 px-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0B131E] text-[11px] text-light-on-surface dark:text-crisp-white"
            >
              {cashAndBankAccounts.rows.map((acc) => (
                <option key={acc.code} value={acc.code}>
                  {acc.title}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={treasuryQuickPartyId}
              onChange={(e) => setTreasuryQuickPartyId(e.target.value)}
              aria-label="انتخاب طرف حساب"
              className="h-10 px-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0B131E] text-[11px] text-light-on-surface dark:text-crisp-white"
            >
              <option value="">انتخاب طرف‌حساب...</option>
              {parties.slice(0, 30).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={treasuryQuickNote}
              onChange={(e) => setTreasuryQuickNote(e.target.value)}
              placeholder="شرح مختصر تراکنش..."
              aria-label="شرح تراکنش خزانه"
              className="h-10 px-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0B131E] text-[11px] text-light-on-surface dark:text-crisp-white"
            />
          </div>

          <button
            type="submit"
            disabled={treasuryQuickBusy}
            className="w-full min-h-[44px] rounded-xl bg-light-primary dark:bg-sky-accent text-white dark:text-dark-on-primary text-xs font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            {treasuryQuickBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            <span>{treasuryQuickKind === 'receive' ? 'ثبت سند دریافت وجه' : 'ثبت سند پرداخت وجه'}</span>
          </button>
        </form>
      </section>

      {/* 9. RESTORED: Receivables, Payables & Net Working Position */}
      <section aria-label="خلاصه مطالبات و بدهی‌ها" className={`${MOBILE_CARD_SURFACE} rounded-[22px] p-4 flex flex-col gap-3`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Users className="w-4 h-4 text-[#00668A] dark:text-[#38BDF8] shrink-0" />
            <h2 className="text-xs font-extrabold text-light-on-surface dark:text-crisp-white truncate">
              مطالبات، بدهی‌ها و چک‌های تعهدی
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('reports', 'aging', 'rep-aging')}
            className="text-[11px] font-bold text-[#00668A] dark:text-[#67E8F9] cursor-pointer shrink-0"
          >
            سنی مطالبات
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onNavigate('parties', '', 'parties')}
            className={`${MOBILE_SUBCARD_SURFACE} rounded-xl p-2.5 text-right cursor-pointer`}
          >
            <div className="flex items-center gap-1 text-[10.5px] text-emerald-600 dark:text-emerald-300 font-bold">
              <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" />
              <span>مطالبات مشتریان</span>
            </div>
            <div className="text-sm font-black text-light-on-surface dark:text-crisp-white tabular-nums mt-1 truncate">
              {formatCompactMoney(receivablesPayablesSummary.receivablesGlIrr, unit)}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-cool-gray tabular-nums mt-0.5 truncate">
              چک دریافتنی: {formatCompactMoney(receivablesPayablesSummary.receivableChequesIrr, unit)}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('parties', '', 'parties')}
            className={`${MOBILE_SUBCARD_SURFACE} rounded-xl p-2.5 text-right cursor-pointer`}
          >
            <div className="flex items-center gap-1 text-[10.5px] text-rose-600 dark:text-rose-300 font-bold">
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
              <span>بدهی به تأمین‌کنندگان</span>
            </div>
            <div className="text-sm font-black text-light-on-surface dark:text-crisp-white tabular-nums mt-1 truncate">
              {formatCompactMoney(receivablesPayablesSummary.payablesGlIrr, unit)}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-cool-gray tabular-nums mt-0.5 truncate">
              چک پرداختنی: {formatCompactMoney(receivablesPayablesSummary.payableChequesIrr, unit)}
            </div>
          </button>
        </div>

        <div className={`${MOBILE_SUBCARD_SURFACE} rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[11px]`}>
          <span className="text-slate-600 dark:text-cool-gray font-semibold">
            خالص موقعیت نقد و مطالبات منهای تعهدات
          </span>
          <span
            className={`font-black tabular-nums ${
              receivablesPayablesSummary.netWorkingLiquidityIrr >= 0
                ? 'text-emerald-600 dark:text-emerald-300'
                : 'text-rose-600 dark:text-rose-300'
            }`}
          >
            {formatCompactMoney(receivablesPayablesSummary.netWorkingLiquidityIrr, unit)}
          </span>
        </div>
      </section>

      {/* 10. RESTORED & FIXED: Sayad Cheques Alerts & Urgent Cheques (Always Separate from Feed!) */}
      <section aria-label="هشدارهای چک صیادی" className={`${MOBILE_CARD_SURFACE} rounded-[22px] p-4 flex flex-col gap-3`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Landmark className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
            <h2 className="text-xs font-extrabold text-light-on-surface dark:text-crisp-white truncate">
              هشدار سررسید چک‌های صیادی
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('treasury', 'cheques', 'tr-cheques')}
            className="text-[11px] font-bold text-light-primary dark:text-ice-cyan cursor-pointer shrink-0"
          >
            مدیریت چک‌ها
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className={`${MOBILE_SUBCARD_SURFACE} rounded-xl p-2`}>
            <div className="text-[10px] text-slate-500 dark:text-cool-gray">معوق / برگشتی</div>
            <div className="text-xs font-black text-rose-600 dark:text-rose-300 tabular-nums mt-0.5">
              {toPersianDigits(chequeAlertSummary.overdueCount + chequeAlertSummary.bouncedCount)}
            </div>
          </div>
          <div className={`${MOBILE_SUBCARD_SURFACE} rounded-xl p-2`}>
            <div className="text-[10px] text-slate-500 dark:text-cool-gray">سررسید امروز</div>
            <div className="text-xs font-black text-amber-600 dark:text-amber-300 tabular-nums mt-0.5">
              {toPersianDigits(chequeAlertSummary.dueTodayCount)}
            </div>
          </div>
          <div className={`${MOBILE_SUBCARD_SURFACE} rounded-xl p-2`}>
            <div className="text-[10px] text-slate-500 dark:text-cool-gray">نزدیک سررسید</div>
            <div className="text-xs font-black text-[#00668A] dark:text-[#67E8F9] tabular-nums mt-0.5">
              {toPersianDigits(
                chequeAlertSummary.allActiveAlerts.filter(
                  (a) => a.severity === 'urgent' || a.severity === 'upcoming'
                ).length
              )}
            </div>
          </div>
        </div>

        {chequeAlertSummary.bankShortfallForPayables > 0 && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-400/35 px-3 py-2 flex items-center justify-between gap-2 text-[11px] text-rose-700 dark:text-rose-200">
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <AlertOctagon className="w-4 h-4 shrink-0" />
              <span className="truncate">
                کسری موجودی بانک برای چک‌های پرداختی:{' '}
                <strong className="tabular-nums">
                  {formatCompactMoney(chequeAlertSummary.bankShortfallForPayables, unit)}
                </strong>
              </span>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('treasury', 'transfer', 'tr-transfer')}
              className="px-2 py-1 rounded-lg bg-rose-500/20 border border-rose-400/40 text-[10px] font-bold shrink-0 cursor-pointer"
            >
              انتقال وجه
            </button>
          </div>
        )}

        {urgentChequesList.length > 0 ? (
          <div className="space-y-2">
            {urgentChequesList.map((ch) => (
              <div
                key={ch.id}
                className={`${MOBILE_SUBCARD_SURFACE} rounded-2xl p-3 flex items-center justify-between gap-2`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-light-on-surface dark:text-crisp-white truncate tabular-nums">
                    {ch.partyName || ch.bankName} · {formatCompactMoney(ch.amount, currencyUnit)}
                  </div>
                  <div className="text-[10.5px] text-slate-500 dark:text-cool-gray tabular-nums mt-0.5">
                    سررسید {toPersianDigits(ch.dueDate)} · صیاد {toPersianDigits(ch.sayadiId || ch.serial)}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onChequeClear(ch.id)}
                    title="وصول فوری چک"
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-emerald-400/20 border border-emerald-400/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold cursor-pointer"
                  >
                    وصول
                  </button>
                  {(ch.status === 'in_box' || ch.status === 'deposited') && (
                    <button
                      type="button"
                      onClick={() => onChequeBounce(ch.id)}
                      title="ثبت برگشت چک"
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-coral-alert/15 border border-coral-alert/35 text-coral-alert text-[11px] font-bold cursor-pointer"
                    >
                      برگشت
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className={`${MOBILE_SUBCARD_SURFACE} rounded-2xl px-3 py-2.5 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300`}>
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>چک سررسید فوری در بازه {toPersianDigits(chequeAlertSummary.leadDays)} روزه وجود ندارد.</span>
          </div>
        )}
      </section>

      {/* 11. RESTORED: Pending Approvals & Operational Queue */}
      <section aria-label="کارتابل اسناد موقت و صف تأییدها" className={`${MOBILE_CARD_SURFACE} rounded-[22px] p-4 flex flex-col gap-3`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Layers className="w-4 h-4 text-[#00668A] dark:text-[#38BDF8] shrink-0" />
            <h2 className="text-xs font-extrabold text-light-on-surface dark:text-crisp-white truncate">
              صف تأییدها و اسناد در انتظار
            </h2>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-sky-400/15 border border-cyan-300/35 text-[10px] font-bold text-[#00668A] dark:text-[#67E8F9] tabular-nums shrink-0">
            {toPersianDigits(pendingApprovalsSummary.totalPendingCount)} مورد باز
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onNavigate('vouchers', 'drafts', 'voucher-drafts')}
            className={`${MOBILE_SUBCARD_SURFACE} min-h-[44px] rounded-xl p-2.5 text-right cursor-pointer`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10.5px] text-slate-500 dark:text-cool-gray">اسناد موقت</span>
              <BookOpen className="w-3.5 h-3.5 text-amber-500" />
            </div>
            <div className="text-sm font-black text-light-on-surface dark:text-crisp-white tabular-nums mt-0.5">
              {toPersianDigits(pendingApprovalsSummary.draftVouchersCount)} سند
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('invoices', 'filter-proforma', 'inv-proforma')}
            className={`${MOBILE_SUBCARD_SURFACE} min-h-[44px] rounded-xl p-2.5 text-right cursor-pointer`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10.5px] text-slate-500 dark:text-cool-gray">پیش‌فاکتور و رزرو</span>
              <FileText className="w-3.5 h-3.5 text-[#38BDF8]" />
            </div>
            <div className="text-sm font-black text-light-on-surface dark:text-crisp-white tabular-nums mt-0.5">
              {toPersianDigits(pendingApprovalsSummary.pendingInvoicesCount)} مورد
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('commercial', 'imports', 'comm-imports')}
            className={`${MOBILE_SUBCARD_SURFACE} min-h-[44px] rounded-xl p-2.5 text-right cursor-pointer`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10.5px] text-slate-500 dark:text-cool-gray">پرونده وارداتی</span>
              <Ship className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div className="text-sm font-black text-light-on-surface dark:text-crisp-white tabular-nums mt-0.5">
              {toPersianDigits(pendingApprovalsSummary.pendingImportsCount)} پرونده
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('invoices', 'reserved', 'inv-reserved')}
            className={`${MOBILE_SUBCARD_SURFACE} min-h-[44px] rounded-xl p-2.5 text-right cursor-pointer`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10.5px] text-slate-500 dark:text-cool-gray">عملیات و حواله</span>
              <Scale className="w-3.5 h-3.5 text-indigo-400" />
            </div>
            <div className="text-sm font-black text-light-on-surface dark:text-crisp-white tabular-nums mt-0.5">
              {toPersianDigits(pendingApprovalsSummary.pendingOperationsCount)} مورد
            </div>
          </button>
        </div>

        {/* One-tap batch actions for draft vouchers & open proformas */}
        {activeOperator.permissions.canFinalizeVoucher &&
          (safeDraftVoucherIds.length > 0 || pendingApprovalsSummary.draftVouchersCount > 0) && (
            <div className="grid grid-cols-2 gap-2">
              {safeDraftVoucherIds.length > 0 && (
                <button
                  type="button"
                  disabled={approvalsBusy}
                  onClick={() => void handleBatchFinalizeSafeDrafts()}
                  className="min-h-[44px] rounded-xl px-3 py-2 bg-emerald-500/20 border border-emerald-400/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                >
                  دائمی‌سازی {toPersianDigits(safeDraftVoucherIds.length)} سند سالم
                </button>
              )}
              {pendingApprovalsSummary.draftVouchersCount > 0 && (
                <button
                  type="button"
                  disabled={approvalsBusy}
                  onClick={() => void handleFinalizeAllDrafts()}
                  className="stitch-glass-btn min-h-[44px] rounded-xl px-3 py-2 text-[11px] font-bold text-[#00668A] dark:text-[#67E8F9] disabled:opacity-50 cursor-pointer"
                >
                  تایید همه پیش‌نویس‌ها
                </button>
              )}
            </div>
          )}

        {pendingApprovalsSummary.pendingProformas.length > 0 &&
          activeOperator.permissions.canIssueInvoice && (
            <div className="space-y-1.5">
              {pendingApprovalsSummary.pendingProformas.slice(0, 2).map((pf) => (
                <div
                  key={pf.id}
                  className={`${MOBILE_SUBCARD_SURFACE} rounded-xl px-3 py-2 flex items-center justify-between gap-2`}
                >
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-bold text-light-on-surface dark:text-crisp-white truncate tabular-nums">
                      پیش‌فاکتور #{toPersianDigits(pf.invoiceNumber)} ·{' '}
                      {formatCompactMoney(pf.grandTotal, unit)}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-cool-gray truncate">
                      {partyNameMap.get(pf.partyId) || 'مشتری'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void convertProformaToSale(pf.id)}
                    className="min-h-[44px] px-3 py-1.5 rounded-xl bg-sky-400/20 border border-cyan-300/40 text-[#00668A] dark:text-[#67E8F9] text-[10.5px] font-bold shrink-0 cursor-pointer"
                  >
                    تبدیل به فروش
                  </button>
                </div>
              ))}
            </div>
          )}
      </section>

      {/* 12. RESTORED & FIXED: Recent Invoices & Vouchers Feed (Always Visible!) */}
      <section aria-label="آخرین فاکتورها و اسناد حسابداری" className={`${MOBILE_CARD_SURFACE} rounded-[22px] p-4 flex flex-col gap-3`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Receipt className="w-4 h-4 text-[#00668A] dark:text-[#38BDF8] shrink-0" />
            <h2 className="text-xs font-extrabold text-light-on-surface dark:text-crisp-white truncate">
              آخرین فاکتورها و اسناد
            </h2>
          </div>
          <div className={`inline-flex p-0.5 rounded-full ${MOBILE_SUBCARD_SURFACE} shrink-0`}>
            <button
              type="button"
              onClick={() => setFeedTab('invoices')}
              className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                feedTab === 'invoices'
                  ? 'bg-light-primary dark:bg-sky-accent text-white dark:text-dark-on-primary'
                  : 'text-slate-500 dark:text-cool-gray'
              }`}
            >
              فاکتورها ({toPersianDigits(invoices.length)})
            </button>
            <button
              type="button"
              onClick={() => setFeedTab('vouchers')}
              className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                feedTab === 'vouchers'
                  ? 'bg-light-primary dark:bg-sky-accent text-white dark:text-dark-on-primary'
                  : 'text-slate-500 dark:text-cool-gray'
              }`}
            >
              اسناد ({toPersianDigits(vouchers.length)})
            </button>
          </div>
        </div>

        <div className={`${MOBILE_SUBCARD_SURFACE} rounded-xl px-3 py-1.5 flex items-center gap-2`}>
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <input
            type="text"
            value={recentSearch}
            onChange={(e) => setRecentSearch(e.target.value)}
            placeholder="جستجو بر اساس شماره، طرف‌حساب یا شرح..."
            aria-label="جستجوی سریع فاکتورها و اسناد"
            className="flex-1 min-w-0 bg-transparent text-xs text-light-on-surface dark:text-crisp-white placeholder:text-slate-400 focus:outline-none"
          />
          {recentSearch && (
            <button
              type="button"
              onClick={() => setRecentSearch('')}
              aria-label="پاک کردن جستجو"
              className="p-1 text-slate-400 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {feedTab === 'invoices' ? (
          recentInvoicesList.length > 0 ? (
            <div className="space-y-2">
              {recentInvoicesList.map((inv) => {
                const isSale = inv.invoiceType === 'sale';
                const partyName = partyNameMap.get(inv.partyId) || 'طرف‌حساب';
                return (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => onNavigate('invoices', '', 'inv-list')}
                    className={`w-full ${MOBILE_SUBCARD_SURFACE} min-h-[44px] rounded-2xl p-3 flex items-center justify-between gap-2 text-right cursor-pointer`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-full border flex items-center justify-center text-[10.5px] font-bold shrink-0 ${
                          isSale
                            ? 'bg-emerald-400/15 border-emerald-400/35 text-emerald-700 dark:text-emerald-300'
                            : 'bg-sky-400/15 border-cyan-300/35 text-[#00668A] dark:text-[#67E8F9]'
                        }`}
                      >
                        {isSale ? 'فر' : 'خر'}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-light-on-surface dark:text-crisp-white truncate tabular-nums">
                          {inv.invoiceType === 'proforma'
                            ? 'پیش‌فاکتور'
                            : isSale
                              ? 'فاکتور فروش'
                              : 'فاکتور خرید'}{' '}
                          #{toPersianDigits(inv.invoiceNumber)}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-cool-gray truncate">
                          {partyName}
                          {inv.taxSerial ? ' · مودیان ✓' : ''}
                        </div>
                      </div>
                    </div>
                    <div className="text-left shrink-0">
                      <div className="text-xs font-extrabold text-light-on-surface dark:text-crisp-white tabular-nums">
                        {formatCompactMoney(inv.grandTotal, unit)}
                      </div>
                      <div className="text-[10px] text-slate-400 tabular-nums">
                        {toPersianDigits(inv.date)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className={`${MOBILE_SUBCARD_SURFACE} rounded-2xl p-3 text-center text-xs text-slate-500 dark:text-cool-gray`}>
              فاکتوری برای نمایش یافت نشد.
            </div>
          )
        ) : recentVouchersList.length > 0 ? (
          <div className="space-y-2">
            {recentVouchersList.map((v) => {
              const total = v.lines.reduce((s, l) => s + (l.debit || 0), 0);
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onNavigate('vouchers', '', 'voucher-list')}
                  className={`w-full ${MOBILE_SUBCARD_SURFACE} min-h-[44px] rounded-2xl p-3 flex items-center justify-between gap-2 text-right cursor-pointer`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-full border bg-sky-400/15 border-cyan-300/35 text-[#00668A] dark:text-[#67E8F9] flex items-center justify-center text-[10.5px] font-bold shrink-0">
                      سن
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-light-on-surface dark:text-crisp-white truncate tabular-nums">
                        سند #{toPersianDigits(v.voucherNumber)} ·{' '}
                        {v.status === 'draft' ? 'موقت' : 'قطعی'}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-cool-gray truncate">
                        {v.description || 'سند حسابداری'}
                      </div>
                    </div>
                  </div>
                  <div className="text-left shrink-0">
                    <div className="text-xs font-extrabold text-light-on-surface dark:text-crisp-white tabular-nums">
                      {formatCompactMoney(total, unit)}
                    </div>
                    <div className="text-[10px] text-slate-400 tabular-nums">
                      {toPersianDigits(v.date)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          recentFeedItems.length > 0 && (
            <div className="space-y-2">
              {recentFeedItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className={`w-full ${MOBILE_SUBCARD_SURFACE} min-h-[44px] rounded-2xl p-3 flex items-center justify-between gap-2 text-right cursor-pointer`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-full border flex items-center justify-center text-[10.5px] font-bold shrink-0 ${item.badgeCls}`}
                    >
                      {item.code}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-light-on-surface dark:text-crisp-white truncate">
                        {item.title}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-cool-gray truncate">
                        {item.sub}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] text-slate-400 tabular-nums shrink-0">{item.time}</span>
                </button>
              ))}
            </div>
          )
        )}
      </section>

      {/* 13. RESTORED: Low-Stock Reorder Point Alert Card */}
      <section aria-label="هشدار کالاهای رو به اتمام" className={`${MOBILE_CARD_SURFACE} rounded-[22px] p-4 flex flex-col gap-3`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Package className="w-4 h-4 text-[#00668A] dark:text-[#38BDF8] shrink-0" />
            <h2 className="text-xs font-extrabold text-light-on-surface dark:text-crisp-white truncate">
              پایش نقطه سفارش و انبار
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('inventory', 'kardex', 'inv-kardex')}
              className="text-[11px] font-bold text-[#00668A] dark:text-[#67E8F9] cursor-pointer"
            >
              کاردکس
            </button>
            <button
              type="button"
              onClick={() => onNavigate('inventory', 'stocktaking', 'inv-stocktaking')}
              className="text-[11px] font-bold text-slate-500 dark:text-cool-gray cursor-pointer"
            >
              انبارگردانی
            </button>
          </div>
        </div>

        {lowStockProducts.length > 0 ? (
          <div className="space-y-2">
            {lowStockProducts.slice(0, 4).map((prod) => (
              <button
                key={prod.id}
                type="button"
                onClick={() => onNavigate('inventory', 'reorder-alerts', 'inv-products')}
                className={`w-full ${MOBILE_SUBCARD_SURFACE} min-h-[44px] rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-right cursor-pointer`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-light-on-surface dark:text-crisp-white truncate">
                    {prod.name}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-cool-gray tabular-nums">
                    کد {toPersianDigits(prod.sku)} · حداقل: {toPersianDigits(prod.reorderPoint ?? 5)}{' '}
                    {prod.unit}
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/35 text-rose-600 dark:text-rose-300 text-[10.5px] font-bold tabular-nums shrink-0">
                  موجودی: {toPersianDigits(prod.stock)}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className={`${MOBILE_SUBCARD_SURFACE} rounded-2xl px-3 py-2.5 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300`}>
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="tabular-nums">
              موجودی تمامی {toPersianDigits(productsCount)} قلم کالای انبار بالاتر از نقطه سفارش است.
            </span>
          </div>
        )}
      </section>

      {/* 15. RESTORED: Key Account Watchlist Card */}
      <AccountWatchlistCard onNavigate={onNavigate} />

      {/* 16. RESTORED: Unified 3-Device P2P Sync & Instant Local Backup Health Card */}
      <section
        aria-label="کارت واحد سلامت بکاپ و همگام‌سازی سه‌دستگاهه"
        className={`${MOBILE_CARD_SURFACE} rounded-[22px] p-4 flex flex-col gap-3`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-400/15 border border-emerald-400/35 flex items-center justify-center text-emerald-600 dark:text-emerald-300 shrink-0">
              <Network className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs font-extrabold text-light-on-surface dark:text-crisp-white leading-snug">
                کارت واحد سلامت بکاپ و همگام‌سازی سه‌دستگاهه
              </h2>
              <p className="text-[10.5px] text-slate-500 dark:text-cool-gray mt-0.5 tabular-nums truncate">
                آخرین بکاپ: {lastLocalBackupAt ? toPersianDigits(lastLocalBackupAt) : 'آماده ثبت'} · صف ارسال:{' '}
                {toPersianDigits(localMesh?.pendingOutboxCount ?? 0)}
              </p>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-sky-400/15 border border-cyan-300/35 text-[10px] font-bold text-[#00668A] dark:text-[#67E8F9] tabular-nums shrink-0">
            {(localMesh?.connectedPeerCount ?? 0) > 0
              ? `${toPersianDigits(localMesh?.connectedPeerCount ?? 0)} متصل`
              : 'آفلاین-اول'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onTriggerBackup}
            className="min-h-[44px] rounded-xl px-3 py-2 bg-emerald-500/20 border border-emerald-400/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <HardDrive className="w-3.5 h-3.5 shrink-0" />
            <span>بکاپ فوری</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenQueueMonitor
                ? onOpenQueueMonitor()
                : onNavigate('settings', 'local-backup', 'tool-local-backup')
            }
            className="stitch-glass-btn min-h-[44px] rounded-xl px-3 py-2 text-[11px] font-bold text-light-on-surface dark:text-crisp-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Activity className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
            <span>صف همگام‌سازی</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenSystemHealth
                ? onOpenSystemHealth()
                : onNavigate('audit', '', 'audit-center')
            }
            className="stitch-glass-btn min-h-[44px] rounded-xl px-3 py-2 text-[11px] font-bold text-light-on-surface dark:text-crisp-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>سلامت سیستم</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (onOpenCopilot) onOpenCopilot();
              else onNavigate('settings', 'local-backup', 'tool-local-backup');
            }}
            className="stitch-glass-btn min-h-[44px] rounded-xl px-3 py-2 text-[11px] font-bold text-[#00668A] dark:text-[#67E8F9] inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{onOpenCopilot ? 'دستیار محلی' : 'تنظیمات بکاپ'}</span>
          </button>
        </div>
      </section>
      {widgetCustomizationOpen && (
        <div
          className={`fixed inset-0 ${Z_LAYER.modalOverlay} bg-[#0B131E]/75 backdrop-blur-sm flex items-end justify-center`}
          role="presentation"
          onClick={() => setWidgetCustomizationOpen(false)}
        >
          <section role="dialog" aria-modal="true" aria-label="مدیریت ویجت‌های موبایل" onClick={(event) => event.stopPropagation()} className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-t-[24px] border border-cyan-300/25 border-b-0 bg-[#121C2A] text-[#F8FAFC] shadow-2xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold">سفارشی‌سازی ویجت‌های موبایل</h2>
                <p className="mt-1 text-[10px] text-slate-400">نمایش و ترتیب شش کارت اصلی داشبورد را تنظیم کنید.</p>
              </div>
              <button type="button" onClick={() => setWidgetCustomizationOpen(false)} aria-label="بستن مدیریت ویجت‌ها" className="min-h-[44px] min-w-[44px] rounded-xl border border-white/10 inline-flex items-center justify-center text-slate-300">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-400">همهٔ کارت‌ها قابل بازگردانی هستند.</span>
              <button type="button" onClick={() => setMobileDashboardWidgets(DEFAULT_MOBILE_DASHBOARD_WIDGETS)} className="min-h-[44px] px-3 rounded-xl border border-cyan-300/25 text-cyan-200 text-[11px] font-bold">بازنشانی چیدمان</button>
            </div>
            <div className="flex flex-col gap-2">
              {mobileDashboardWidgets.map((widget, index) => (
                <div key={widget.id} className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5 flex items-center gap-2">
                  <button type="button" aria-pressed={widget.visible} aria-label={(widget.visible ? 'پنهان کردن ' : 'نمایش ') + widget.title} onClick={() => setMobileDashboardWidgets((current) => current.map((item) => item.id === widget.id ? { ...item, visible: !item.visible } : item))} className="min-h-[44px] min-w-[44px] rounded-lg inline-flex items-center justify-center border border-white/10 text-cyan-200">
                    {widget.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold truncate">{widget.title}</div>
                    <div className="mt-0.5 text-[10px] text-slate-400">{widget.visible ? 'نمایش داده می‌شود' : 'در داشبورد پنهان است'}</div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <button type="button" disabled={index === 0} aria-label={'انتقال ' + widget.title + ' به بالا'} onClick={() => moveMobileDashboardWidget(widget.id, -1)} className="min-h-[44px] min-w-[44px] rounded-lg border border-white/10 inline-flex items-center justify-center disabled:opacity-30"><ChevronUp className="w-4 h-4" /></button>
                    <button type="button" disabled={index === mobileDashboardWidgets.length - 1} aria-label={'انتقال ' + widget.title + ' به پایین'} onClick={() => moveMobileDashboardWidget(widget.id, 1)} className="min-h-[44px] min-w-[44px] rounded-lg border border-white/10 inline-flex items-center justify-center disabled:opacity-30"><ChevronDown className="w-4 h-4" /></button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
      <BankSmsParserModal open={bankSmsParserOpen} onClose={() => setBankSmsParserOpen(false)} />
    </div>
  );
};
