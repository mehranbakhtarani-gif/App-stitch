import React, { useMemo } from 'react';
import { Glass } from 'glisse';
import {
  AlertTriangle,
  ChevronLeft,
  Clock,
  Landmark,
  Package,
  ShieldAlert,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type { ActiveModule, CurrencyUnit } from '../../types/accounting';
import {
  formatCompactMoney,
  getTodayShamsi,
  toPersianDigits,
} from '../../shared/format';

export type BalanceGlowLevel = 'neutral' | 'warning' | 'danger';

export function getBalanceGlowClass(level: BalanceGlowLevel): string {
  if (level === 'danger') return 'apex-bento-glow-danger';
  if (level === 'warning') return 'apex-bento-glow-warning';
  return 'apex-bento-glow-neutral';
}

// ============================================================================
// OPTION 2: SMART DAILY MORNING BRIEFING BAR (GLASSMORPHIC BENTO STRIP)
// ============================================================================

interface MorningSmartBriefingBarProps {
  balanceGlowLevel: BalanceGlowLevel;
  isBalanced: boolean;
  balanceDiffIrr: number;
  unbalancedVouchersCount: number;
  urgentChequesCount: number;
  overdueChequesCount: number;
  lowStockCount: number;
  openCreditInvoicesCount: number;
  openCreditTotalIrr: number;
  unit: CurrencyUnit;
  onNavigate: (mod: ActiveModule, intent?: string, subKey?: string) => void;
}

export const MorningSmartBriefingBar: React.FC<MorningSmartBriefingBarProps> = ({
  balanceGlowLevel,
  isBalanced,
  balanceDiffIrr,
  unbalancedVouchersCount,
  urgentChequesCount,
  overdueChequesCount,
  lowStockCount,
  openCreditInvoicesCount,
  openCreditTotalIrr,
  unit,
  onNavigate,
}) => {
  const glowClass = getBalanceGlowClass(balanceGlowLevel);
  const todayShamsi = useMemo(() => getTodayShamsi(), []);

  const balanceStatusText =
    balanceGlowLevel === 'danger'
      ? !isBalanced
        ? `اختلاف ترازنامه (${formatCompactMoney(Math.abs(balanceDiffIrr), unit)})`
        : `${toPersianDigits(unbalancedVouchersCount)} سند ناتراز`
      : balanceGlowLevel === 'warning'
        ? 'تراز متوازن · موارد نیازمند توجه'
        : 'تراز حساب‌ها کاملاً متوازن';

  return (
    <section aria-label="نوار خلاصه هوشمند صبحگاهی" className={glowClass}>
      <Glass
        variant="regular"
        style={{ borderRadius: 20 }}
        className="glisse-card-elevate px-4 py-3.5 overflow-hidden"
      >
      <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        {/* Left: Greeting + Balance-Aware Glow Status */}
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <span
            className={`w-9 h-9 rounded-xl inline-flex items-center justify-center shrink-0 ${
              balanceGlowLevel === 'danger'
                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                : balanceGlowLevel === 'warning'
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  : 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-400'
            }`}
          >
            {balanceGlowLevel === 'danger' ? (
              <ShieldAlert className="w-4.5 h-4.5" />
            ) : balanceGlowLevel === 'warning' ? (
              <AlertTriangle className="w-4.5 h-4.5" />
            ) : (
              <Sun className="w-4.5 h-4.5" />
            )}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                خلاصه هوشمند امروز
              </h2>
              <span className="text-[11px] font-code text-slate-500 dark:text-slate-400 apex-privacy-unblur">
                {toPersianDigits(todayShamsi)}
              </span>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                  balanceGlowLevel === 'danger'
                    ? 'bg-rose-100/90 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                    : balanceGlowLevel === 'warning'
                      ? 'bg-amber-100/90 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                      : 'bg-emerald-100/80 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {balanceGlowLevel === 'neutral' ? (
                  <ShieldCheck className="w-3 h-3 shrink-0" />
                ) : (
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                )}
                <span>{balanceStatusText}</span>
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              نور محیطی کارت‌های داشبورد به‌صورت زنده بر اساس تراز بودن دفاتر مالی تغییر می‌کند.
            </p>
          </div>
        </div>

        {/* Right: Compact 1-Click Actionable Priority Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('treasury', 'cheques', 'tr-cheques')}
            className="px-3 py-2 rounded-xl bg-white/70 dark:bg-slate-950/45 border border-slate-200/75 dark:border-slate-800/80 hover:border-indigo-300 dark:hover:border-indigo-700 text-right transition-colors flex items-center justify-between gap-2.5 cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Landmark
                className={`w-4 h-4 shrink-0 ${
                  overdueChequesCount > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : urgentChequesCount > 0
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                }`}
              />
              <div className="min-w-0">
                <div className="text-[10.5px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  چک‌های نزدیک/معوق
                </div>
                <div className="text-xs font-bold text-slate-900 dark:text-white tabular-nums apex-privacy-unblur whitespace-nowrap">
                  {toPersianDigits(urgentChequesCount)} فقره
                  {overdueChequesCount > 0 ? ` (${toPersianDigits(overdueChequesCount)} معوق)` : ''}
                </div>
              </div>
            </div>
            <ChevronLeft className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('inventory', 'reorder-alerts', 'inv-products')}
            className="px-3 py-2 rounded-xl bg-white/70 dark:bg-slate-950/45 border border-slate-200/75 dark:border-slate-800/80 hover:border-indigo-300 dark:hover:border-indigo-700 text-right transition-colors flex items-center justify-between gap-2.5 cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Package
                className={`w-4 h-4 shrink-0 ${
                  lowStockCount > 0
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              />
              <div className="min-w-0">
                <div className="text-[10.5px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  هشدار نقطه سفارش
                </div>
                <div className="text-xs font-bold text-slate-900 dark:text-white tabular-nums apex-privacy-unblur whitespace-nowrap">
                  {lowStockCount > 0
                    ? `${toPersianDigits(lowStockCount)} قلم نیاز به خرید`
                    : 'موجودی انبار ایمن'}
                </div>
              </div>
            </div>
            <ChevronLeft className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('invoices')}
            className="px-3 py-2 rounded-xl bg-white/70 dark:bg-slate-950/45 border border-slate-200/75 dark:border-slate-800/80 hover:border-indigo-300 dark:hover:border-indigo-700 text-right transition-colors flex items-center justify-between gap-2.5 cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Clock className="w-4 h-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
              <div className="min-w-0">
                <div className="text-[10.5px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  فاکتورهای باز / نسیه
                </div>
                <div className="text-xs font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                  {toPersianDigits(openCreditInvoicesCount)} مورد ·{' '}
                  {formatCompactMoney(openCreditTotalIrr, unit)}
                </div>
              </div>
            </div>
            <ChevronLeft className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>
        </div>
      </div>
      </Glass>
    </section>
  );
};
