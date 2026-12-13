import React, { useEffect, useMemo, useState } from 'react';
import { LayoutGroup, motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  GitCompareArrows,
  ListOrdered,
  Printer,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { Button as GlisseButton, Glass } from 'glisse';
import { useAccounting } from '../context/AccountingContext';
import { ActiveModule } from '../types/accounting';
import { formatMoney, toPersianDigits } from '../shared/format';
import { FILTER_PILL_SPRING } from '../lib/tableMotion';
import { AnimatedTabPanel } from './ui/AnimatedTabPanel';
import {
  EnterpriseControlPanels,
  EnterpriseControlTab,
} from './EnterpriseControlPanels';
import { PeerMeshSyncAuditTab } from './PeerMeshSyncAuditTab';
import { OfflineSyncHealthDashboard } from './OfflineSyncHealthDashboard';
import { UiAuditTab } from './UiAuditTab';
import type { LocalFirstMeshController } from '../hooks/useLocalFirstMeshSync';

type AuditViewTab = 'standard' | 'ui_audit' | 'offline_sync_health' | 'p2p_mesh_log' | EnterpriseControlTab;

const AUDIT_TABS: { id: AuditViewTab; label: string }[] = [
  { id: 'standard', label: 'حسابرسی و تطبیق کل/معین' },
  { id: 'ui_audit', label: 'ممیزی رابط کاربری (UI/UX)' },
  { id: 'offline_sync_health', label: 'سلامت همگام‌سازی آفلاین و IndexedDB' },
  { id: 'p2p_mesh_log', label: 'گزارش همگام‌سازی P2P (Mesh)' },
  { id: 'independent_audit', label: 'حسابرس مستقل (فقط خواندنی)' },
  { id: 'lineage', label: 'زنجیره ردیابی اسناد' },
  { id: 'sandbox', label: 'محیط آزمایشی (Sandbox)' },
  { id: 'closing_wizard', label: 'ویزارد بستن/بازگشایی دوره' },
  { id: 'migration', label: 'مهاجرت امن نسخه ۲.۰.۳' },
  { id: 'documents', label: 'بایگانی مدارک آفلاین' },
  { id: 'forecast', label: 'پیش‌بینی مالی و چندانباره' },
];

export const AuditView: React.FC<{
  onNavigate: (mod: ActiveModule, intent?: string) => void;
  onOpenSystemHealth?: () => void;
  onOpenQueueMonitor?: () => void;
  localMesh?: LocalFirstMeshController;
  initialIntent?: string;
  clearIntent?: () => void;
}> = ({
  onNavigate,
  onOpenSystemHealth,
  onOpenQueueMonitor,
  localMesh,
  initialIntent,
  clearIntent,
}) => {
  const { auditReport, profile, vouchers, invoices, renumberVouchersChronologically } = useAccounting();
  const [activeTab, setActiveTab] = useState<AuditViewTab>('standard');
  const [selectedDiffId, setSelectedDiffId] = useState<string>('all');

  // Build Before/After Visual Diff entries from vouchers, invoices, and chronological sequence audit
  const visualDiffEntries = useMemo(() => {
    const entries: Array<{
      id: string;
      kind: 'voucher' | 'invoice' | 'sequence';
      code: string;
      title: string;
      date: string;
      badge: string;
      tone: 'amber' | 'rose' | 'emerald';
      beforeLabel: string;
      afterLabel: string;
      beforeAmount: number;
      afterAmount: number;
      fieldDiffs: Array<{
        field: string;
        before: string;
        after: string;
        changeType: 'modified' | 'added' | 'removed';
      }>;
    }> = [];

    // 1. Chronological sequence before/after preview
    const sortedVouchers = [...vouchers].sort((a, b) => {
      const cmp = a.date.localeCompare(b.date);
      return cmp !== 0 ? cmp : a.voucherNumber - b.voucherNumber;
    });
    sortedVouchers.forEach((v, idx) => {
      const expectedNum = idx + 1;
      if (v.voucherNumber !== expectedNum) {
        const debitSum = v.lines.reduce((s, l) => s + l.debit, 0);
        entries.push({
          id: `seq-${v.id}`,
          kind: 'sequence',
          code: `سند #${toPersianDigits(v.voucherNumber)}`,
          title: v.description || 'سند حسابداری نیازمند مرتب‌سازی توالی زمانی',
          date: v.date,
          badge: 'تغییر شماره توالی',
          tone: 'amber',
          beforeLabel: `شماره فعلی: #${toPersianDigits(v.voucherNumber)}`,
          afterLabel: `شماره پس از مرتب‌سازی: #${toPersianDigits(expectedNum)}`,
          beforeAmount: debitSum,
          afterAmount: debitSum,
          fieldDiffs: [
            {
              field: 'شماره عطف سند روزنامه',
              before: `سند شماره ${toPersianDigits(v.voucherNumber)}`,
              after: `سند شماره ${toPersianDigits(expectedNum)} (منطبق با تاریخ ${toPersianDigits(v.date)})`,
              changeType: 'modified',
            },
            {
              field: 'وضعیت ثبت در دفتر روزنامه',
              before: v.status !== 'draft' ? 'قطعی (نیازمند هم‌ترازی شماره)' : 'موقت / پیش‌نویس',
              after: 'قطعی با توالی پیوسته قانونی',
              changeType: 'modified',
            },
          ],
        });
      }
    });

    // 2. Invoice settlement / cancellation / return Before vs After diffs
    invoices.slice(0, 8).forEach((inv) => {
      const isCancelled = inv.status === 'cancelled';
      const paidTotal = inv.paidCash + inv.paidBank + inv.paidCheque;
      if (isCancelled || paidTotal > 0 || inv.discount > 0 || inv.invoiceType === 'sale_return') {
        const grossBeforeDiscount = inv.subtotal + inv.vatAmount;
        entries.push({
          id: `inv-${inv.id}`,
          kind: 'invoice',
          code: inv.invoiceNumber,
          title: `${inv.partyName} (${inv.warehouse})`,
          date: inv.date,
          badge: isCancelled
            ? 'ابطال و برگشت اثر مالی'
            : paidTotal > 0
              ? 'تغییر مانده پس از تسویه'
              : 'اعمال تخفیف و مالیات مودیان',
          tone: isCancelled ? 'rose' : 'emerald',
          beforeLabel: isCancelled
            ? `مبلغ اولیه قبل از ابطال: ${formatMoney(inv.grandTotal, profile.currencyUnit)}`
            : `بدهی ناخالص اولیه: ${formatMoney(grossBeforeDiscount, profile.currencyUnit)}`,
          afterLabel: isCancelled
            ? `اثر نهایی در دفتر معین: ۰ (سند معکوس صادر شد)`
            : `مانده نسیه باز فعلی: ${formatMoney(inv.creditAmount, profile.currencyUnit)}`,
          beforeAmount: isCancelled ? inv.grandTotal : grossBeforeDiscount,
          afterAmount: isCancelled ? 0 : inv.creditAmount,
          fieldDiffs: [
            {
              field: 'وضعیت سند و سامانه مودیان',
              before: 'پیش‌نویس / صادرشده اولیه',
              after: isCancelled ? 'ابطال‌شده (سند برگشتی ثبت شد)' : inv.status === 'settled' ? 'تسویه‌شده کامل' : 'صادرشده قطعی',
              changeType: isCancelled ? 'removed' : 'modified',
            },
            {
              field: 'تخفیف و تعدیلات ردیف‌ها',
              before: formatMoney(inv.subtotal, profile.currencyUnit),
              after: `${formatMoney(inv.subtotal - inv.discount, profile.currencyUnit)} (کسر تخفیف: ${formatMoney(inv.discount, profile.currencyUnit)})`,
              changeType: 'modified',
            },
            {
              field: 'تسویه خزانه (نقد + بانک + چک)',
              before: '۰ (قبل از ثبت دریافت/پرداخت)',
              after: formatMoney(paidTotal, profile.currencyUnit),
              changeType: 'added',
            },
          ],
        });
      }
    });

    // Fallback if all vouchers are in sequence and no invoices matched
    if (entries.length === 0 && vouchers[0]) {
      const v = vouchers[0];
      const debit = v.lines.reduce((s, l) => s + l.debit, 0);
      const credit = v.lines.reduce((s, l) => s + l.credit, 0);
      entries.push({
        id: `v-${v.id}`,
        kind: 'voucher',
        code: `سند #${toPersianDigits(v.voucherNumber)}`,
        title: v.description,
        date: v.date,
        badge: 'تطابق پیش‌نویس و ثبت قطعی',
        tone: 'emerald',
        beforeLabel: `جمع بدهکار اولیه: ${formatMoney(debit, profile.currencyUnit)}`,
        afterLabel: `جمع بستانکار تراز: ${formatMoney(credit, profile.currencyUnit)}`,
        beforeAmount: debit,
        afterAmount: credit,
        fieldDiffs: [
          {
            field: 'وضعیت سند حسابداری',
            before: 'پیش‌نویس موقت حسابدار',
            after: 'سند قطعی تراز شده در دفتر کل',
            changeType: 'modified',
          },
        ],
      });
    }

    return entries;
  }, [vouchers, invoices, profile.currencyUnit]);

  useEffect(() => {
    if (initialIntent === 'p2p_mesh_log') {
      setActiveTab('p2p_mesh_log');
      clearIntent?.();
    } else if (initialIntent === 'offline_sync_health') {
      setActiveTab('offline_sync_health');
      clearIntent?.();
    } else if (initialIntent === 'ui_audit') {
      setActiveTab('ui_audit');
      clearIntent?.();
    }
  }, [initialIntent, clearIntent]);

  const unit = profile.currencyUnit;
  const rec = auditReport.reconciliation;

  const reconciliationRows = [
    {
      label: 'بدهکاران تجاری (معین ۱۰۴۰۱) در برابر تفصیلی مشتریان',
      bookLabel: 'مانده معین ۱۰۴۰۱',
      subLabel: 'جمع تفصیلی مشتریان',
      a: rec.glReceivables,
      b: rec.subReceivables,
    },
    {
      label: 'بستانکاران تجاری (معین ۳۰۱۰۱) در برابر تفصیلی تأمین‌کنندگان',
      bookLabel: 'مانده معین ۳۰۱۰۱',
      subLabel: 'جمع تفصیلی تأمین‌کنندگان',
      a: rec.glPayables,
      b: rec.subPayables,
    },
    {
      label: 'مالیات ارزش افزوده فروش (معین ۳۰۳۰۱) در برابر فاکتورهای مودیان',
      bookLabel: 'مانده معین ۳۰۳۰۱',
      subLabel: 'خالص مالیات فاکتور فروش',
      a: rec.glSalesVat,
      b: rec.invSalesVat,
    },
    {
      label: 'مالیات ارزش افزوده خرید (معین ۳۰۳۰۲) در برابر فاکتورهای خرید',
      bookLabel: 'مانده معین ۳۰۳۰۲',
      subLabel: 'خالص مالیات فاکتور خرید',
      a: rec.glPurchaseVat,
      b: rec.invPurchaseVat,
    },
    {
      label: 'موجودی انبار نخ (معین ۱۰۵۰۱) در برابر ارزش ریالی کالاهای انبار',
      bookLabel: 'مانده معین ۱۰۵۰۱',
      subLabel: 'جمع (کاردکس / لایه‌های بهای تمام‌شده کالاها)',
      a: rec.glInventory,
      b: rec.subInventory,
    },
    {
      label: 'چک‌های دریافتنی نزد صندوق (۱۰۳۰۱) در برابر لیست چک‌های صیادی',
      bookLabel: 'مانده معین ۱۰۳۰۱',
      subLabel: 'جمع چک‌های دریافتنی در صندوق',
      a: rec.glChequesReceivableBox,
      b: rec.subChequesReceivableBox,
    },
    {
      label: 'اسناد پرداختنی جاری (۳۰۲۰۱) در برابر لیست چک‌های صادره',
      bookLabel: 'مانده معین ۳۰۲۰۱',
      subLabel: 'جمع چک‌های پرداختنی جاری',
      a: rec.glChequesPayable,
      b: rec.subChequesPayable,
    },
    {
      label: 'بهای تمام‌شده کالای فروش‌رفته (۷۰۱۰۱) در برابر فاکتورهای فروش',
      bookLabel: 'مانده معین ۷۰۱۰۱',
      subLabel: 'جمع بهای تمام‌شده فاکتورها',
      a: rec.glCogs,
      b: rec.invCogs,
    },
  ];

  return (
    <div className="space-y-6 spatial-audit-view">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl font-bold text-[#141C27] dark:text-[#F8FAFC]">
            مرکز حسابرسی هوشمند و کنترل یکپارچگی دفاتر
          </h1>
          <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-1">
            بررسی خودکار تراز اسناد، حالت حسابرس مستقل، ردیابی اسناد، محیط آزمایشی، بستن دوره، مهاجرت نسخه ۲.۰.۳ و بایگانی مدارک
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenSystemHealth && (
            <button
              type="button"
              onClick={onOpenSystemHealth}
              className="stitch-glass-btn inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl whitespace-nowrap cursor-pointer"
            >
              <Activity className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9]" />
              <span>پایش کامل سلامت سیستم و آفلاین</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => renumberVouchersChronologically()}
            className="stitch-glass-btn inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl whitespace-nowrap cursor-pointer"
          >
            <ListOrdered className="w-4 h-4 text-[#00668A] dark:text-[#38BDF8]" />
            <span>مرتب‌سازی و شماره‌گذاری مجدد اسناد</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] cyan-glow rounded-xl whitespace-nowrap transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>چاپ گزارش حسابرسی</span>
          </button>
        </div>
      </div>

      {/* Enterprise Audit & Control Sub-Navigation (Horizontal Scrollable + Sliding Active Pill) */}
      <div className="border-b border-slate-200/70 dark:border-white/[0.10] pb-2 no-print space-y-2">
        <LayoutGroup id="audit-main-tabs">
          <div className="apex-hscroll-strip flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {AUDIT_TABS.map((t) => {
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`relative px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'text-white dark:text-[#00354A]'
                      : 'glass-pill text-slate-600 dark:text-[#94A3B8] hover:text-[#141C27] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="audit-active-tab-pill"
                      transition={FILTER_PILL_SPRING}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-xl bg-[#00668A] dark:bg-sky-400 cyan-glow"
                    />
                  )}
                  <span className="relative z-10">{t.label}</span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>
      </div>

      <AnimatedTabPanel
        tabKey={activeTab}
        tabOrder={AUDIT_TABS.map((t) => t.id)}
        className="space-y-6"
      >
      {activeTab === 'ui_audit' ? (
        <UiAuditTab />
      ) : activeTab === 'offline_sync_health' ? (
        <OfflineSyncHealthDashboard
          localMesh={localMesh}
          onOpenQueueMonitor={onOpenQueueMonitor}
          onOpenSystemHealth={onOpenSystemHealth}
          instanceId="audit"
        />
      ) : activeTab === 'p2p_mesh_log' ? (
        <PeerMeshSyncAuditTab
          localMesh={localMesh}
          onOpenQueueMonitor={onOpenQueueMonitor}
        />
      ) : activeTab !== 'standard' ? (
        <EnterpriseControlPanels activeTab={activeTab} />
      ) : (
        <>
      {/* Audit Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 print-container">
        <div className="glass-panel rounded-[22px] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600 dark:text-[#94A3B8]">امتیاز سلامت حسابداری</span>
            <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400" />
          </div>
          <div className="mt-2.5 text-2xl font-bold font-code tabular-nums text-slate-900 dark:text-white">
            {toPersianDigits(auditReport.score)}٪
          </div>
          <div className="mt-1 text-xs text-slate-500">
            بررسی‌شده روی {toPersianDigits(vouchers.length)} سند حسابداری
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">کنترل‌های تأییدشده</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2.5 text-2xl font-bold font-code tabular-nums text-emerald-700 dark:text-emerald-400">
            {toPersianDigits(auditReport.passedCount)} از {toPersianDigits(auditReport.checks.length)}
          </div>
          <div className="mt-1 text-xs text-slate-500">تطابق کامل ریاضی و قانونی</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">هشدارهای عملیاتی</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2.5 text-2xl font-bold font-code tabular-nums text-amber-700 dark:text-amber-400">
            {toPersianDigits(auditReport.warningCount)} مورد
          </div>
          <div className="mt-1 text-xs text-slate-500">نیازمند پیگیری حسابدار</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">خطاهای بحرانی تراز</span>
            <XCircle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-2.5 text-2xl font-bold font-code tabular-nums text-rose-700 dark:text-rose-400">
            {toPersianDigits(auditReport.errorCount)} خطا
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {auditReport.errorCount === 0 ? 'بدون خطای ریاضی در دفاتر' : 'نیازمند اصلاح فوری'}
          </div>
        </div>
      </div>

      {/* GL-to-Subsidiary & Tax Reconciliation Matrix */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden print-container">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            ماتریس تطبیق دفتر کل و معین با تفصیلی و سامانه مودیان
          </h2>
        </div>
        <div className="overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch]">
          <table className="w-full min-w-[760px] text-right text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-slate-500">
                <th className="py-3 px-4 font-medium">محور تطبیق حسابرسی</th>
                <th className="py-3 px-4 font-medium text-left">مانده دفتر معین</th>
                <th className="py-3 px-4 font-medium text-left">مجموع تفصیلی / فاکتورها</th>
                <th className="py-3 px-4 font-medium text-left">اختلاف</th>
                <th className="py-3 px-4 font-medium">وضعیت تطبیق</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {reconciliationRows.map((row) => {
                const diff = row.a - row.b;
                const ok = Math.abs(diff) < 1;
                return (
                  <tr key={row.label}>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                      {row.label}
                    </td>
                    <td className="py-3 px-4 text-left font-code tabular-nums">
                      {formatMoney(row.a, unit)}
                    </td>
                    <td className="py-3 px-4 text-left font-code tabular-nums">
                      {formatMoney(row.b, unit)}
                    </td>
                    <td className="py-3 px-4 text-left font-code tabular-nums font-semibold">
                      {ok ? '۰' : formatMoney(Math.abs(diff), unit)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={
                          ok
                            ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                            : 'text-amber-700 dark:text-amber-400 font-semibold'
                        }
                      >
                        {ok ? 'تطبیق ۱۰۰٪ دقیق' : 'نیازمند بررسی اختلاف'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detailed Audit Checklist */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden print-container">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            چک‌لیست کنترل‌های حسابرسی استاندارد شرکتی
          </h2>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {auditReport.checks.map((chk) => (
            <div
              key={chk.id}
              className="p-4 flex flex-col md:flex-row md:items-start justify-between gap-4"
            >
              <div className="flex items-start gap-3 min-w-0">
                {chk.status === 'pass' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : chk.status === 'warning' ? (
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {chk.title}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">· {chk.category}</span>
                    <span
                      className={`text-[11px] font-semibold ${
                        chk.status === 'pass'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : chk.status === 'warning'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      ·{' '}
                      {chk.status === 'pass'
                        ? 'تأیید‌شده'
                        : chk.status === 'warning'
                          ? 'هشدار'
                          : 'خطای بحرانی'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{chk.summary}</p>
                  {chk.status !== 'pass' && (chk.probableCause || chk.suggestedFix || (chk.discrepancyAmount && chk.discrepancyAmount > 0)) && (
                    <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/50 rounded-lg p-2.5">
                      {chk.probableCause && (
                        <div>
                          <span className="font-semibold text-slate-700 dark:text-slate-200">علت احتمالی: </span>
                          <span className="text-slate-600 dark:text-slate-300">{chk.probableCause}</span>
                        </div>
                      )}
                      {chk.suggestedFix && (
                        <div>
                          <span className="font-semibold text-teal-700 dark:text-teal-400">راهکار پیشنهادی: </span>
                          <span className="text-slate-600 dark:text-slate-300">{chk.suggestedFix}</span>
                        </div>
                      )}
                      {typeof chk.discrepancyAmount === 'number' && chk.discrepancyAmount > 0 && (
                        <div className="md:col-span-2 font-code text-rose-700 dark:text-rose-400 font-semibold">
                          مبلغ مغایرت شناسایی‌شده: {formatMoney(chk.discrepancyAmount, unit)}
                        </div>
                      )}
                    </div>
                  )}
                  {chk.details.length > 0 && (
                    <ul className="mt-2 space-y-1 text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5">
                      {chk.details.map((d, idx) => (
                        <li key={idx} className="font-code">
                          • {d}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="shrink-0 flex items-center gap-2 no-print">
                {chk.id === 'voucher-sequence' && chk.status !== 'pass' && (
                  <button
                    onClick={() => renumberVouchersChronologically()}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg whitespace-nowrap"
                  >
                    مرتب‌سازی خودکار
                  </button>
                )}
                <button
                  onClick={() => onNavigate(chk.targetModule)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-teal-700 dark:text-teal-400 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <span>بررسی در ماژول</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Feature #5: Visual Before / After Diff Inspector (مقایسه بصری تغییرات قبل و بعد اسناد) */}
      <Glass
        className="bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden print-container"
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <GitCompareArrows className="w-4 h-4 text-teal-600 shrink-0" />
              <span className="truncate">بازرس مقایسه بصری تغییرات قبل و بعد اسناد (Visual Before/After Diff Inspector)</span>
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              نمایش تفاضلی (قرمز: وضعیت قبل / اولیه — سبز: وضعیت بعد / اصلاح‌شده) برای اسناد، فاکتورهای تسویه‌شده یا ابطالی و توالی دفتر روزنامه
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 no-print">
            <GlisseButton
              type="button"
              size="sm"
              variant={selectedDiffId === 'all' ? 'filled' : 'glass'}
              onClick={() => setSelectedDiffId('all')}
            >
              <span>همه تغییرات ({toPersianDigits(visualDiffEntries.length)})</span>
            </GlisseButton>
            {visualDiffEntries.slice(0, 4).map((entry) => (
              <GlisseButton
                key={entry.id}
                type="button"
                size="sm"
                variant={selectedDiffId === entry.id ? 'filled' : 'glass'}
                onClick={() => setSelectedDiffId(entry.id)}
              >
                <span className="font-code">{entry.code}</span>
              </GlisseButton>
            ))}
          </div>
        </div>

        <div className="p-4 space-y-3">
          {(selectedDiffId === 'all'
            ? visualDiffEntries
            : visualDiffEntries.filter((e) => e.id === selectedDiffId)
          ).map((entry) => (
            <div
              key={entry.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 p-3.5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="px-2 py-0.5 rounded-md bg-slate-900 dark:bg-slate-800 text-white font-code text-xs font-bold shrink-0">
                    {entry.code}
                  </span>
                  <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {entry.title}
                  </span>
                  <span className="text-[11px] font-code text-slate-500 shrink-0">
                    ({toPersianDigits(entry.date)})
                  </span>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                    entry.tone === 'rose'
                      ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                      : entry.tone === 'amber'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  }`}
                >
                  {entry.badge}
                </span>
              </div>

              {/* Side-by-Side Red (Before) vs Green (After) Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded-lg bg-rose-50/80 dark:bg-rose-950/25 border border-rose-200/80 dark:border-rose-900/50 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10.5px] font-bold text-rose-700 dark:text-rose-400">
                      − وضعیت قبل (نسخه پایه / اولیه)
                    </div>
                    <div className="text-slate-800 dark:text-slate-200 font-medium mt-0.5 truncate">
                      {entry.beforeLabel}
                    </div>
                  </div>
                  <span className="font-code tabular-nums font-bold text-rose-700 dark:text-rose-300 shrink-0">
                    {formatMoney(entry.beforeAmount, unit)}
                  </span>
                </div>

                <div className="p-2.5 rounded-lg bg-emerald-50/80 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-900/50 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10.5px] font-bold text-emerald-700 dark:text-emerald-400">
                      + وضعیت بعد (نسخه جاری در دفاتر)
                    </div>
                    <div className="text-slate-800 dark:text-slate-200 font-medium mt-0.5 truncate">
                      {entry.afterLabel}
                    </div>
                  </div>
                  <span className="font-code tabular-nums font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                    {formatMoney(entry.afterAmount, unit)}
                  </span>
                </div>
              </div>

              {/* Field-by-Field Diff Table */}
              <div className="overflow-x-auto rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900">
                <table className="w-full min-w-[620px] text-right text-[11px] border-collapse">
                  <thead>
                    <tr className="bg-slate-100/80 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                      <th className="py-1.5 px-3 font-semibold">فیلد / سرفصل حسابرسی</th>
                      <th className="py-1.5 px-3 font-semibold text-rose-700 dark:text-rose-400">مقدار قبل (−)</th>
                      <th className="py-1.5 px-3 font-semibold text-emerald-700 dark:text-emerald-400">مقدار بعد (+)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {entry.fieldDiffs.map((fd, i) => (
                      <tr key={i}>
                        <td className="py-1.5 px-3 font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          {fd.field}
                        </td>
                        <td className="py-1.5 px-3 font-code text-rose-700 dark:text-rose-300 bg-rose-50/40 dark:bg-rose-950/15">
                          − {fd.before}
                        </td>
                        <td className="py-1.5 px-3 font-code text-emerald-700 dark:text-emerald-300 bg-emerald-50/40 dark:bg-emerald-950/15 font-semibold">
                          + {fd.after}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      </Glass>
        </>
      )}
      </AnimatedTabPanel>
    </div>
  );
};
