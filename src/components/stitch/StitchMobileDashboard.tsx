import React from 'react';
import {
  Calculator,
  FileCheck2,
  FileSpreadsheet,
  HardDrive,
  Plus,
  ScanLine,
  SlidersHorizontal,
  Sparkles,
  Zap,
} from 'lucide-react';
import { formatCompactMoney, formatMoney, toPersianDigits } from '../../shared/format';
import type { ActiveModule, Cheque, CurrencyUnit } from '../../types/accounting';

export interface StitchMobileDashboardProps {
  companyName: string;
  currencyUnit: CurrencyUnit;
  auditErrorCount: number;
  vouchersCount: number;
  productsCount: number;
  financialSnapshot: {
    bankIrr: number;
    cashIrr: number;
    totalLiquidityIrr: number;
    inventoryIrr: number;
    activeCheques: Cheque[];
    activeChequesSumIrr: number;
    moadianPct: number;
    moadianStep: number;
    lowStockCount: number;
    budgetCoveragePct: number;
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
}

/**
 * Literal 1:1 Mobile PWA Dashboard ported from stitch-reference/billion.co_pwa.html,
 * bound 100% to live AccountingContext & Dexie offline storage.
 */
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
}) => {
  const activeMonthBar = monthlyRevenueBars[hoveredMonthIdx] || monthlyRevenueBars[0];
  const pctFrac = Math.max(0.05, Math.min(1, financialSnapshot.budgetCoveragePct / 100));
  const arcAngle = Math.PI * (1 - pctFrac);
  const arcEndX = (60 + 46 * Math.cos(arcAngle)).toFixed(1);
  const arcEndY = (60 - 46 * Math.sin(arcAngle)).toFixed(1);
  const budgetArcPath = `M 14 60 A 46 46 0 0 1 ${arcEndX} ${arcEndY}`;

  return (
    <div className="md:hidden flex flex-col gap-3.5 min-w-0 overflow-x-hidden">
      {/* Compact Mobile Title & Preserved Tools Drawer Toggle */}
      <div className="flex items-center justify-between gap-2 px-1 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-sm font-extrabold text-light-on-surface dark:text-crisp-white truncate">
            <span className="sm:hidden">داشبورد مالی</span>
            <span className="hidden sm:inline">مرکز فرماندهی مالی Billion.co</span>
          </h1>
          <span className="px-2 py-0.5 rounded-full bg-emerald-400/15 border border-emerald-400/35 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
            {auditErrorCount === 0 ? 'تراز' : `${toPersianDigits(auditErrorCount)} خطا`}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setShowMobileDisplayTools((prev) => !prev)}
          aria-expanded={showMobileDisplayTools}
          className="stitch-glass-btn min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[11px] font-bold text-light-primary dark:text-ice-cyan cursor-pointer shrink-0"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>ابزارها</span>
        </button>
      </div>

      {showMobileDisplayTools && (
        <div className="glass-panel rounded-2xl p-2.5 grid grid-cols-2 gap-2">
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
            onClick={() => window.dispatchEvent(new Event('apex:open-calculator'))}
            className="stitch-glass-btn min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-light-primary dark:text-ice-cyan cursor-pointer"
          >
            <Calculator className="w-3.5 h-3.5 shrink-0" />
            <span>ماشین‌حساب شناور</span>
          </button>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event('apex:open-excel-import'))}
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

      {/* Mobile Hero Card: Net Liquidity & Quick Command (from billion.co_pwa.html) */}
      <section className="glass-panel active-card-glow rounded-[24px] p-4 relative overflow-hidden flex flex-col gap-3.5">
        <div className="spatial-grid-pattern absolute inset-0 opacity-60 pointer-events-none" aria-hidden="true" />
        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="flex flex-col min-w-0">
            <span className="text-[11px] font-medium text-slate-500 dark:text-cool-gray">
              وضعیت نقدینگی و فرماندهی سریع
            </span>
            <span className="text-xs font-bold text-light-primary dark:text-ice-cyan mt-0.5 truncate">
              {companyName}
            </span>
          </div>
          <div className="inline-flex items-center p-0.5 rounded-full glass-subcard border border-white/15 shrink-0">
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
          <span className="px-2.5 py-1 rounded-full glass-subcard text-slate-600 dark:text-cool-gray tabular-nums">
            بانک:{' '}
            <strong className="text-light-on-surface dark:text-crisp-white">
              {formatCompactMoney(financialSnapshot.bankIrr, currencyUnit)}
            </strong>
          </span>
          <span className="px-2.5 py-1 rounded-full glass-subcard text-slate-600 dark:text-cool-gray tabular-nums">
            اسناد:{' '}
            <strong className="text-light-primary dark:text-ice-cyan">
              {toPersianDigits(vouchersCount)}
            </strong>
          </span>
          <span className="px-2.5 py-1 rounded-full glass-subcard text-slate-600 dark:text-cool-gray tabular-nums">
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

      {/* Mobile 2x2 Compact KPI Glass Grid */}
      <section className="grid grid-cols-2 gap-3 min-w-0">
        <button
          type="button"
          onClick={() => onNavigate('reports', 'pnl', 'rep-pnl')}
          className="glass-panel rounded-[20px] p-3.5 min-w-0 overflow-hidden flex flex-col justify-between gap-2 text-right cursor-pointer"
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
          className="glass-panel rounded-[20px] p-3.5 min-w-0 overflow-hidden flex flex-col justify-between gap-2 text-right cursor-pointer"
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
          className="glass-panel rounded-[20px] p-3.5 min-w-0 overflow-hidden flex flex-col justify-between gap-1.5 text-right cursor-pointer"
        >
          <span className="text-[11px] text-slate-600 dark:text-cool-gray truncate">پوشش نقدینگی</span>
          <div className="flex items-center justify-between gap-2">
            <span className="text-lg font-black text-light-primary dark:text-ice-cyan tabular-nums">
              {toPersianDigits(financialSnapshot.budgetCoveragePct)}٪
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
                d={budgetArcPath}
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
          className="glass-panel rounded-[20px] p-3.5 min-w-0 overflow-hidden flex flex-col justify-between gap-2 text-right cursor-pointer"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] text-slate-600 dark:text-cool-gray truncate">ارزش انبار</span>
            <span className="px-1.5 py-0.5 rounded-full bg-sky-accent/15 text-light-primary dark:text-ice-cyan text-[9.5px] font-bold shrink-0">
              {toPersianDigits(productsCount)} کالا
            </span>
          </div>
          <div className="text-base font-extrabold text-light-on-surface dark:text-crisp-white tabular-nums truncate">
            {formatCompactMoney(financialSnapshot.inventoryIrr, currencyUnit)}
          </div>
          <div className="text-[10.5px] text-slate-600 dark:text-cool-gray truncate">
            {financialSnapshot.lowStockCount > 0
              ? `${toPersianDigits(financialSnapshot.lowStockCount)} قلم زیر حداقل`
              : 'موجودی انبار کامل'}
          </div>
        </button>
      </section>

      {/* Mobile 4-Step Moadian Progress Strip */}
      <section className="glass-panel rounded-[22px] p-4 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileCheck2 className="w-4 h-4 text-light-primary dark:text-ice-cyan shrink-0" />
            <h2 className="text-xs font-bold text-light-on-surface dark:text-crisp-white truncate">
              ارسال به سامانه مودیان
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
      </section>

      {/* Mobile Analytics Switcher Card (Monthly Revenue vs Asset Mix) */}
      <section className="glass-panel rounded-[22px] p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold text-light-on-surface dark:text-crisp-white">
            روند فروش و ترکیب دارایی
          </h2>
          <div className="inline-flex p-0.5 rounded-full glass-subcard border border-white/12">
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
            <div className="flex items-center justify-between text-[11px] glass-subcard rounded-full px-3 py-1.5">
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

      {/* Mobile Urgent Cheques & Recent Feed */}
      <section className="glass-panel rounded-[22px] p-4 flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-light-on-surface dark:text-crisp-white">
            چک‌های نزدیک و رویدادهای بانکی
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('treasury', 'cheques', 'tr-cheques')}
            className="text-[11px] font-bold text-light-primary dark:text-ice-cyan cursor-pointer"
          >
            همه
          </button>
        </div>

        {urgentChequesList.length > 0 ? (
          <div className="space-y-2">
            {urgentChequesList.map((ch) => (
              <div
                key={ch.id}
                className="glass-subcard rounded-2xl p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-light-on-surface dark:text-crisp-white truncate">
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
          <div className="space-y-2">
            {recentFeedItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className="w-full glass-subcard rounded-2xl p-3 flex items-center justify-between gap-2 text-right cursor-pointer"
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
        )}
      </section>
    </div>
  );
};
