import React from 'react';
import {
  Activity,
  AlertTriangle,
  ChevronLeft,
  Landmark,
  Package,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  getCardToneSurfaceClass,
  type DashboardCardTone,
} from '../../lib/dashboardLayout';
import { formatCompactMoney, toPersianDigits } from '../../shared/format';
import type { CashFlowRadarReport } from '../../lib/smartIntelligence';
import type { ActiveModule, CurrencyUnit, Party, Product } from '../../types/accounting';
import { LiveFxTickerCard } from '../LiveFxTickerCard';
import { AccountWatchlistCard } from './AccountWatchlistCard';
import { QuickActionsAndAlertsBentoCard } from './QuickActionsAndAlertsBentoCard';

export interface BankBalanceSummaryItem {
  code: string;
  name: string;
  fullTitle: string;
  rawBalance: number;
  مانده: number;
  isBank: boolean;
  color: string;
}

export interface CashFlowMonthPoint {
  month: string;
  ورودی: number;
  خروجی: number;
  مانده: number;
}

interface SuggestedOrCustomCardContentProps {
  cardId: string;
  customTitle?: string;
  tone?: DashboardCardTone;
  unit: CurrencyUnit;
  unitLabel: string;
  balanceGlowClass: string;
  dragControls: React.ReactNode;
  products: Product[];
  lowStockProducts: Product[];
  pendingChequesCount: number;
  parties: Party[];
  partyBalances: Map<string, number>;
  bankBalancesData: BankBalanceSummaryItem[];
  cashFlowChartData: CashFlowMonthPoint[];
  liquidityRadar: CashFlowRadarReport;
  netSales: number;
  grossProfit: number;
  netProfit: number;
  netMarginPct: number;
  grossMarginPct: number;
  onNavigate: (mod: ActiveModule, intent?: string, subKey?: string) => void;
  onCustomizeCard?: (cardId: string) => void;
}

export const SuggestedOrCustomCardContent: React.FC<SuggestedOrCustomCardContentProps> = ({
  cardId,
  customTitle,
  tone = 'default',
  unit,
  unitLabel,
  balanceGlowClass,
  dragControls,
  products,
  lowStockProducts,
  pendingChequesCount,
  parties,
  partyBalances,
  bankBalancesData,
  cashFlowChartData,
  liquidityRadar,
  netSales,
  grossProfit,
  netProfit,
  netMarginPct,
  grossMarginPct,
  onNavigate,
  onCustomizeCard,
}) => {
  const toneClass = getCardToneSurfaceClass(tone);

  if (cardId === 'live_fx') {
    return (
      <LiveFxTickerCard
        onNavigate={onNavigate}
        dragControls={dragControls}
        customTitle={customTitle}
        toneClassName={toneClass}
        onCustomizeCard={onCustomizeCard ? () => onCustomizeCard(cardId) : undefined}
      />
    );
  }

  if (cardId === 'quick_actions') {
    return (
      <div className={`h-full rounded-[26px] ${toneClass}`}>
        <QuickActionsAndAlertsBentoCard
          lowStockProducts={lowStockProducts}
          totalProductsCount={products.length}
          urgentChequesCount={pendingChequesCount}
          onNavigate={onNavigate}
          dragControls={dragControls}
          balanceGlowClass={balanceGlowClass}
          customTitle={customTitle}
        />
      </div>
    );
  }

  if (cardId === 'account_watchlist') {
    return (
      <div
        className={`h-full glisse-card-elevate rounded-[26px] p-4 flex flex-col gap-3 ${toneClass}`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {dragControls}
            <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {customTitle || 'دیده‌بان حساب‌های کلیدی'}
            </h2>
          </div>
        </div>
        <AccountWatchlistCard onNavigate={(mod, intent) => onNavigate(mod, intent)} />
      </div>
    );
  }

  if (cardId === 'cash_bank_breakdown') {
    const totalLiquidity = bankBalancesData.reduce((s, b) => s + Math.max(0, b.rawBalance), 0);
    return (
      <div
        className={`h-full glisse-card-elevate rounded-[26px] p-5 flex flex-col justify-between gap-4 border border-slate-200/80 dark:border-slate-800 ${toneClass}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            {dragControls}
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                {customTitle || 'تفکیک موجودی بانک‌ها و صندوق'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                جمع کل نقدینگی حساب‌ها: {formatCompactMoney(totalLiquidity, unit)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('treasury')}
            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <span>خزانه</span>
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="space-y-2.5">
          {bankBalancesData.slice(0, 5).map((acc) => {
            const pct =
              totalLiquidity > 0
                ? Math.max(4, Math.min(100, Math.round((Math.max(0, acc.rawBalance) / totalLiquidity) * 100)))
                : 0;
            return (
              <div key={acc.code} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                  <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {acc.name}
                  </span>
                  <span className="font-code font-bold text-slate-900 dark:text-white shrink-0">
                    {formatCompactMoney(acc.rawBalance, unit)}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${pct}%`, backgroundColor: acc.color }}
                  />
                </div>
              </div>
            );
          })}
          {bankBalancesData.length === 0 && (
            <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              حساب بانکی یا صندوق فعالی ثبت نشده است.
            </div>
          )}
        </div>
      </div>
    );
  }

  if (cardId === 'profit_margin_summary') {
    return (
      <div
        className={`h-full glisse-card-elevate rounded-[26px] p-5 flex flex-col justify-between gap-4 border border-slate-200/80 dark:border-slate-800 ${toneClass}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            {dragControls}
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                {customTitle || 'خلاصه سود ناخالص و خالص دوره'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                حاشیه سود ناخالص: {toPersianDigits(grossMarginPct.toFixed(1))}٪ · خالص: {toPersianDigits(netMarginPct.toFixed(1))}٪
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('reports', 'pnl', 'rep-pnl')}
            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <span>سود و زیان</span>
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 tabular-nums">
          <div className="rounded-xl border border-slate-200/75 dark:border-slate-800 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">فروش خالص</div>
            <div className="text-sm font-extrabold font-code text-slate-900 dark:text-white mt-1">
              {formatCompactMoney(netSales, unit)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200/75 dark:border-slate-800 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">سود ناخالص</div>
            <div className="text-sm font-extrabold font-code text-indigo-600 dark:text-indigo-400 mt-1">
              {formatCompactMoney(grossProfit, unit)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200/75 dark:border-slate-800 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">سود خالص</div>
            <div
              className={`text-sm font-extrabold font-code mt-1 ${
                netProfit >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {formatCompactMoney(netProfit, unit)}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (cardId === 'top_debtors') {
    const debtors = parties
      .map((p) => ({
        party: p,
        balance: partyBalances.get(p.id) ?? 0,
      }))
      .filter((x) => x.balance > 0)
      .sort((a, b) => b.balance - a.balance)
      .slice(0, 5);

    return (
      <div
        className={`h-full glisse-card-elevate rounded-[26px] p-5 flex flex-col justify-between gap-4 border border-slate-200/80 dark:border-slate-800 ${toneClass}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            {dragControls}
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                {customTitle || 'بدهکاران عمده و پیگیری وصول'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {toPersianDigits(debtors.length)} مشتری با مانده بدهی فعال
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('parties')}
            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Users className="w-3.5 h-3.5" />
            <span>طرف‌حساب‌ها</span>
          </button>
        </div>

        {debtors.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            مشتری دارای مانده بدهی باز ثبت نشده است.
          </div>
        ) : (
          <div className="divide-y divide-slate-200/60 dark:divide-slate-800">
            {debtors.map(({ party, balance }) => (
              <div
                key={party.id}
                className="py-2 flex items-center justify-between gap-2 text-xs tabular-nums"
              >
                <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                  {party.name}
                </span>
                <span className="font-code font-bold text-amber-700 dark:text-amber-400 shrink-0">
                  {formatCompactMoney(balance, unit)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (cardId === 'inventory_alerts') {
    return (
      <div
        className={`h-full glisse-card-elevate rounded-[26px] p-5 flex flex-col justify-between gap-4 border border-slate-200/80 dark:border-slate-800 ${toneClass}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            {dragControls}
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                {customTitle || 'کالاهای بحرانی و کمبود انبار'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {lowStockProducts.length > 0
                  ? `${toPersianDigits(lowStockProducts.length)} کالا زیر نقطه سفارش`
                  : 'تمامی کالاها بالای حد نصاب سفارش هستند'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Package className="w-3.5 h-3.5" />
            <span>انبار</span>
          </button>
        </div>

        {lowStockProducts.length === 0 ? (
          <div className="py-6 text-center text-xs text-emerald-700 dark:text-emerald-400">
            موجودی تمام کالاها در وضعیت پایدار است.
          </div>
        ) : (
          <div className="divide-y divide-slate-200/60 dark:divide-slate-800">
            {lowStockProducts.slice(0, 5).map((item) => (
              <div
                key={item.id}
                className="py-2 flex items-center justify-between gap-2 text-xs tabular-nums"
              >
                <div className="min-w-0 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {item.name}
                  </span>
                </div>
                <span className="font-code text-rose-600 dark:text-rose-400 font-bold shrink-0">
                  {toPersianDigits(item.stock)} از {toPersianDigits(item.reorderPoint)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (cardId === 'cheque_liquidity_radar') {
    const horizon30 =
      liquidityRadar.horizons.find((h) => h.horizonDays === 30) ||
      liquidityRadar.horizons[liquidityRadar.horizons.length - 1];
    const inflow30 = horizon30?.receivableInflow ?? 0;
    const outflow30 = horizon30?.payableOutflow ?? 0;
    const netHorizon = horizon30?.projectedBalance ?? liquidityRadar.currentLiquidity;
    return (
      <div
        className={`h-full glisse-card-elevate rounded-[26px] p-5 flex flex-col justify-between gap-4 border border-slate-200/80 dark:border-slate-800 ${toneClass}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            {dragControls}
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                {customTitle || 'رادار نقدینگی ۳۰ روزه چک‌ها'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                وضعیت ریسک:{' '}
                <span
                  className={
                    liquidityRadar.riskLevel === 'critical'
                      ? 'text-rose-600 dark:text-rose-400 font-bold'
                      : liquidityRadar.riskLevel === 'watch'
                        ? 'text-amber-600 dark:text-amber-400 font-bold'
                        : 'text-emerald-600 dark:text-emerald-400 font-bold'
                  }
                >
                  {liquidityRadar.riskLevel === 'critical'
                    ? 'هشدار کسری'
                    : liquidityRadar.riskLevel === 'watch'
                      ? 'نیاز به پایش'
                      : 'پایدار'}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('treasury', 'cheques', 'tr-cheques')}
            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Landmark className="w-3.5 h-3.5" />
            <span>چک‌ها</span>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 tabular-nums">
          <div className="rounded-xl border border-slate-200/75 dark:border-slate-800 p-2.5">
            <div className="text-[10.5px] text-slate-500 dark:text-slate-400">ورودی چک</div>
            <div className="text-xs sm:text-sm font-bold font-code text-emerald-600 dark:text-emerald-400 mt-1">
              +{formatCompactMoney(inflow30, unit)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200/75 dark:border-slate-800 p-2.5">
            <div className="text-[10.5px] text-slate-500 dark:text-slate-400">خروجی چک</div>
            <div className="text-xs sm:text-sm font-bold font-code text-rose-600 dark:text-rose-400 mt-1">
              -{formatCompactMoney(outflow30, unit)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200/75 dark:border-slate-800 p-2.5">
            <div className="text-[10.5px] text-slate-500 dark:text-slate-400">تراز پایان ۳۰ روز</div>
            <div className="text-xs sm:text-sm font-bold font-code text-slate-900 dark:text-white mt-1">
              {formatCompactMoney(netHorizon, unit)}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Fallback / liquidity_pulse summary card
  const latestPoints = cashFlowChartData.slice(-4);
  return (
    <div
      className={`h-full glisse-card-elevate rounded-[26px] p-5 flex flex-col justify-between gap-4 border border-slate-200/80 dark:border-slate-800 ${toneClass}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          {dragControls}
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
              {customTitle || 'نبض نقدینگی ماهانه'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              واحد: {unitLabel}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('treasury')}
          className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <TrendingUp className="w-3.5 h-3.5" />
          <span>تحلیل خزانه</span>
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 tabular-nums">
        {latestPoints.map((pt) => (
          <div
            key={pt.month}
            className="rounded-xl border border-slate-200/75 dark:border-slate-800 p-2.5"
          >
            <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1">
              <Activity className="w-3 h-3 text-indigo-500 shrink-0" />
              <span>{pt.month}</span>
            </div>
            <div className="text-xs font-extrabold font-code text-slate-900 dark:text-white mt-1">
              {toPersianDigits(pt.مانده.toLocaleString('en-US'))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
