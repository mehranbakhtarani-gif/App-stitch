import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Factory,
  FileCheck2,
  FilePlus2,
  Landmark,
  Package,
  Receipt,
  Scale,
  Ship,
  Wallet,
} from 'lucide-react';
import { useAccounting } from '../context/AccountingContext';
import { computeChequeAlerts, useChequeAlertPreferences } from '../lib/chequeAlerts';
import { getTodayShamsi, toPersianDigits } from '../shared/format';
import type { ActiveModule } from '../types/accounting';
import type { LocalFirstMeshController } from '../hooks/useLocalFirstMeshSync';
import { SmartVisionScannerModal } from './dashboard/SmartVisionScannerModal';
import { MobileQuickEntrySheet } from './MobileQuickEntrySheet';
import { StitchMobileDashboard } from './stitch/StitchMobileDashboard';
import { StitchDesktopView } from './stitch/StitchDesktopView';
import type {
  ClassicCategoryBlock,
  QuickOperationTile,
} from './dashboard/HolooOperationsPanel';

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

export const DESKTOP_BENTO_LAYOUT_CLASSES = {
  financialOverview: 'col-span-12 order-1 xl:order-2 xl:col-span-4',
  commandCenter: 'col-span-12 order-2 xl:order-1 xl:col-span-8',
} as const;

export const DASHBOARD_EXEC_GROUPS = [
  { id: 'financial-accounts', title: 'وضعیت مالی و حساب‌ها' },
  { id: 'daily-operations', title: 'پیگیری‌ها و عملیات روزانه' },
  { id: 'smart-intelligence', title: 'تحلیل هوشمند و پایش' },
] as const;

export const DASHBOARD_SYNC_HEALTH_META = {
  title: 'کارت واحد سلامت بکاپ و همگام‌سازی سه‌دستگاهه',
  instantBackupLabel: 'بکاپ فوری',
  quickEntryLabel: 'ثبت سریع ۱۵ ثانیه‌ای',
} as const;

export function buildDashboardRouteCatalog(
  onNavigate: (module: ActiveModule, intent?: string, subKey?: string) => void
): {
  quickOperations: QuickOperationTile[];
  classicCategories: ClassicCategoryBlock[];
  spatialShortcuts: Array<{ id: string; label: string; action: () => void }>;
} {
  const quickOperations: QuickOperationTile[] = [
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
    {
      key: 'tr-fx-reval',
      title: 'نرخ ارز و تسعیر',
      hint: 'به‌روزرسانی نرخ و سود تسعیر',
      icon: BarChart3,
      iconBg: 'bg-cyan-400/15 text-[#00668A] dark:text-[#67E8F9]',
      borderHover: 'hover:border-cyan-300/50',
      action: () => onNavigate('currencies', 'rates', 'tr-fx-reval'),
    },
    {
      key: 'corp-payroll',
      title: 'حقوق و دستمزد',
      hint: 'فیش حقوقی، بیمه و مالیات',
      icon: Factory,
      iconBg: 'bg-indigo-400/15 text-indigo-600 dark:text-indigo-300',
      borderHover: 'hover:border-indigo-400/50',
      action: () => onNavigate('corporate', 'payroll', 'corp-payroll'),
    },
    {
      key: 'audit-center',
      title: 'حسابرسی و تراز سیستم',
      hint: 'کنترل تراز دفاتر و رفع مغایرت',
      icon: Scale,
      iconBg: 'bg-emerald-400/15 text-emerald-600 dark:text-emerald-300',
      borderHover: 'hover:border-emerald-400/50',
      action: () => onNavigate('audit', '', 'audit-center'),
    },
  ];

  const classicCategories: ClassicCategoryBlock[] = [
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
  ];

  const spatialShortcuts = [
    { id: 'treasury', label: 'خزانه و بانک مرکزی', action: () => onNavigate('treasury', 'quick', 'tr-quick') },
    { id: 'invoice', label: 'مشاهده و ثبت فاکتورها', action: () => onNavigate('invoices', 'new-sale', 'inv-sale') },
    { id: 'cheques', label: 'کارتابل چک‌های صیادی', action: () => onNavigate('treasury', 'cheques', 'tr-cheques') },
    { id: 'moadian', label: 'گزارش ارزش‌افزوده و مودیان', action: () => onNavigate('reports', 'vat', 'rep-vat') },
    { id: 'inventory', label: 'مدیریت انبار و کاردکس', action: () => onNavigate('inventory', '', 'inv-products') },
    { id: 'fx', label: 'نرخ ارز و تسعیر', action: () => onNavigate('currencies', 'rates', 'tr-fx-reval') },
  ];

  return { quickOperations, classicCategories, spatialShortcuts };
}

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
    auditReport,
    setCurrencyUnit,
    updateChequeStatus,
    triggerLocalBackupNow,
    showToast,
  } = useAccounting();

  const { prefs: chequeAlertPrefs } = useChequeAlertPreferences();

  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number>(() =>
    typeof window !== 'undefined' ? Math.max(0, new Date().getMonth()) : 0
  );
  const [mobileAnalyticsTab, setMobileAnalyticsTab] = useState<'monthly' | 'mix'>('monthly');
  const [showMobileDisplayTools, setShowMobileDisplayTools] = useState(false);
  const [visionScannerOpen, setVisionScannerOpen] = useState(false);
  const [quickSheetOpen, setQuickSheetOpen] = useState(false);

  useEffect(() => {
    if (!initialIntent) return;
    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 768;
    if (!isMobileViewport) return;
    if (initialIntent === 'vision-scan') {
      setVisionScannerOpen(true);
    } else if (initialIntent === 'analytics' || initialIntent === 'intelligence' || initialIntent === 'whatif') {
      setMobileAnalyticsTab('monthly');
    } else if (initialIntent === 'executive') {
      setMobileAnalyticsTab('mix');
    }
    clearIntent?.();
  }, [initialIntent, clearIntent]);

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
    // Keep bank accounts and cash accounts mutually exclusive.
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
    const totalLiabilitiesIrr = Math.max(0, balanceSheet.totalLiabilities);

    const activeCheques = cheques.filter(
      (ch) => ch.nature !== 'guarantee' && (ch.status === 'in_box' || ch.status === 'deposited')
    );
    const activeChequesSumIrr = activeCheques.reduce((s, c) => s + (c.amount || 0), 0);

    const saleInvoices = invoices.filter((i) => i.invoiceType === 'sale' && i.status !== 'cancelled');
    const totalSalesIrr = saleInvoices.reduce((s, i) => s + (i.grandTotal || 0), 0);
    const confirmedMoadianCount = saleInvoices.filter((i) => Boolean(i.taxSerial)).length;
    // Only invoices with a tax serial count as confirmed Moadian submissions.
    const moadianPct =
      saleInvoices.length > 0
        ? Math.round((confirmedMoadianCount / saleInvoices.length) * 100)
        : 0;
    const moadianStep = Math.min(4, Math.ceil(moadianPct / 25));
    const lowStockProducts = products.filter((p) => p.stock <= (p.reorderPoint ?? 5));

    // Coverage is undefined when no liabilities have been recorded.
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
      activeCheques,
      activeChequesSumIrr,
      saleInvoices,
      totalSalesIrr,
      totalRevenueIrr,
      moadianPct,
      moadianStep,
      lowStockCount: lowStockProducts.length,
      liabilityCoveragePct,
      netMarginPct,
    };
  }, [trialBalance, balanceSheet.totalLiabilities, products, cheques, invoices, vouchers.length, incomeStatement]);

  const periodRevenueIrr = useMemo(
    () => Math.max(financialSnapshot.totalRevenueIrr, financialSnapshot.totalSalesIrr),
    [financialSnapshot.totalRevenueIrr, financialSnapshot.totalSalesIrr]
  );

  const monthlyRevenueBars = useMemo(() => {
    const fiscalYear = String(profile.fiscalYear);
    const totals = new Array<number>(12).fill(0);
    for (const inv of financialSnapshot.saleInvoices) {
      const [invoiceYear, month] = (inv.date || '').split('/');
      if (invoiceYear !== fiscalYear) continue;
      const idx = Number(month) - 1;
      if (idx >= 0 && idx < 12) totals[idx] += inv.grandTotal || 0;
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
          const revenue = voucher.lines
            .filter((line) => line.accountCode.startsWith('4'))
            .reduce((sum, line) => sum + Math.max(0, (line.credit || 0) - (line.debit || 0)), 0);
          totals[idx] += revenue;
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

    return {
      bankIrr: bank,
      recIrr: rec,
      cashInvIrr: cashInv,
      bankPct,
      recPct,
      cashInvPct,
    };
  }, [financialSnapshot.bankIrr, financialSnapshot.receivablesIrr, financialSnapshot.cashIrr, financialSnapshot.inventoryIrr]);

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
        title: `${isSale ? 'فاکتور فروش' : 'فاکتور خرید'} #${toPersianDigits(inv.invoiceNumber)}`,
        sub: `${partyName}${inv.taxSerial ? ' · تایید مودیان' : ''}`,
        time: toPersianDigits(inv.date || getTodayShamsi()),
        onClick: () => onNavigate('invoices', '', 'inv-list'),
      });
    }

    for (const v of [...vouchers].sort((a, b) => b.voucherNumber - a.voucherNumber).slice(0, 2)) {
      items.push({
        id: `vou-${v.id}`,
        code: 'سن',
        badgeCls: 'bg-sky-400/15 border-cyan-300/35 text-[#00668A] dark:text-[#67E8F9]',
        title: `سند #${toPersianDigits(v.voucherNumber)}`,
        sub: v.description || 'سند حسابداری ثبت‌شده در دفتر روزنامه',
        time: toPersianDigits(v.date || getTodayShamsi()),
        onClick: () => onNavigate('vouchers', '', 'voucher-list'),
      });
    }

    return items.slice(0, 3);
  }, [invoices, vouchers, parties, onNavigate]);

  const handleMobileChequeClear = useCallback(
    (id: string) => {
      const ch = { id };
      void updateChequeStatus(ch.id, 'cleared').then((ok) => {
        if (ok) showToast('چک با موفقیت وصول و سند آن صادر شد.');
      });
    },
    [updateChequeStatus, showToast]
  );

  const handleMobileChequeBounce = useCallback(
    (id: string) => {
      const ch = cheques.find((item) => item.id === id);
      if (!ch || !(ch.status === 'in_box' || ch.status === 'deposited')) return;
      void updateChequeStatus(ch.id, 'bounced').then((ok) => {
        if (ok) showToast('وضعیت چک به برگشتی تغییر یافت.');
      });
    },
    [cheques, updateChequeStatus, showToast]
  );

  return (
    <div className="spatial-dashboard-view space-y-4 pb-2" dir="rtl">
      {/* MOBILE PWA DASHBOARD (< lg) — StitchMobileDashboard (billion.co_pwa.html) */}
      <div className="spatial-dashboard-mobile lg:hidden">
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
          onChequeClear={handleMobileChequeClear}
          onChequeBounce={handleMobileChequeBounce}
          localMesh={localMesh}
          onOpenQueueMonitor={onOpenQueueMonitor}
          onOpenSystemHealth={onOpenSystemHealth}
        />

        <SmartVisionScannerModal
          open={visionScannerOpen}
          onClose={() => setVisionScannerOpen(false)}
          onCommitted={(msg) => showToast(msg)}
        />
        <MobileQuickEntrySheet
          isOpen={quickSheetOpen}
          onClose={() => setQuickSheetOpen(false)}
        />
      </div>

      {/* DESKTOP DASHBOARD (>= lg / 1024px) — Renders StitchDesktopView directly instead of legacy desktop layout */}
      <div className="spatial-dashboard-desktop hidden lg:block">
        <StitchDesktopView
          showShell={false}
          onNavigate={onNavigate}
          onOpenCopilot={onOpenCopilot}
          localMesh={localMesh}
          onOpenQueueMonitor={onOpenQueueMonitor}
          onOpenSystemHealth={onOpenSystemHealth}
          initialIntent={initialIntent}
          clearIntent={clearIntent}
        />
      </div>
    </div>
  );
};
