import React from 'react';
import { AlertTriangle, CheckCircle2, ChevronLeft, Clock, FileText, Plus } from 'lucide-react';
import type { ActiveModule, CurrencyUnit, Invoice } from '../../types/accounting';
import { formatMoney, toPersianDigits } from '../../shared/format';
import { HighlightedText } from '../FuzzyTableSearch';

interface RecentInvoicesBentoCardProps {
  invoices: Invoice[];
  totalInvoicesCount: number;
  quickSearch: string;
  onClearSearch: () => void;
  unit: CurrencyUnit;
  currencyWord: string;
  onNavigate: (mod: ActiveModule, intent?: string, subKey?: string) => void;
  dragControls?: React.ReactNode;
  balanceGlowClass?: string;
  customTitle?: string;
}

export const RecentInvoicesBentoCard: React.FC<RecentInvoicesBentoCardProps> = React.memo(({
  invoices,
  totalInvoicesCount,
  quickSearch,
  onClearSearch,
  unit,
  currencyWord,
  onNavigate,
  dragControls,
  balanceGlowClass: _balanceGlowClass = 'apex-bento-glow-neutral',
  customTitle,
}) => {
  return (
    <div
      className="h-full glass-panel rounded-[26px] overflow-hidden flex flex-col"
    >
      <div className="p-5 border-b border-slate-200/70 dark:border-white/[0.10] flex items-center justify-between gap-3">
        <div className="flex items-start gap-2 min-w-0">
          {dragControls}
          <div className="min-w-0">
            <h2 className="font-bold text-base text-slate-900 dark:text-white leading-snug">
              {customTitle || 'آخرین اسناد و فاکتورها'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
              {quickSearch.trim()
                ? `${toPersianDigits(invoices.length)} نتیجه مطابق با «${quickSearch.trim()}»`
                : `نمایش ${toPersianDigits(invoices.length)} فاکتور اخیر از مجموع ${toPersianDigits(totalInvoicesCount)} فاکتور ثبت‌شده`}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('invoices')}
          className="stitch-glass-btn px-3 py-1.5 rounded-full text-xs font-bold text-[#00668A] dark:text-[#67E8F9] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <span>مشاهده همه</span>
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
      </div>

      {invoices.length === 0 ? (
        <div className="p-8 text-center flex-1 flex flex-col items-center justify-center gap-3">
          <div className="w-11 h-11 rounded-2xl glass-subcard text-slate-500 dark:text-slate-300 flex items-center justify-center">
            <FileText className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {quickSearch.trim() ? 'فاکتوری مطابق با جستجو یافت نشد' : 'هنوز فاکتوری ثبت نشده است'}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {quickSearch.trim()
                ? 'عبارت جستجو را تغییر دهید یا پاک کنید تا لیست کامل فاکتورها نمایش داده شود.'
                : 'اولین فاکتور فروش یا پیش‌فاکتور را صادر کنید تا در این بخش نمایش داده شود.'}
            </p>
          </div>
          {quickSearch.trim() ? (
            <button
              type="button"
              onClick={onClearSearch}
              className="stitch-glass-btn px-4 py-2 rounded-full text-xs font-bold cursor-pointer"
            >
              پاک کردن جستجو
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('invoices', 'new-sale', 'inv-sale')}
              className="px-4 py-2 rounded-full bg-[#00668A] dark:bg-sky-400 text-white dark:text-[#00354A] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>صدور اولین فاکتور</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Swiss Minimalist Table */}
          <div className="hidden sm:block overflow-x-auto flex-1">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-white/26 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 text-xs border-b border-white/35 dark:border-white/[0.08]">
                  <th className="py-3.5 px-5 font-medium whitespace-nowrap">شماره فاکتور</th>
                  <th className="py-3.5 px-5 font-medium">طرف حساب</th>
                  <th className="py-3.5 px-5 font-medium whitespace-nowrap">تاریخ</th>
                  <th className="py-3.5 px-5 font-medium whitespace-nowrap">مبلغ ({currencyWord})</th>
                  <th className="py-3.5 px-5 font-medium whitespace-nowrap">وضعیت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/30 dark:divide-white/[0.07] text-sm">
                {invoices.map((inv) => {
                  const isProforma = inv.invoiceType === 'proforma';
                  const isOfficialTax =
                    inv.invoiceType === 'sale' || inv.invoiceType === 'sale_return';
                  const isSettled = inv.status === 'settled';
                  const isCancelled = inv.status === 'cancelled';
                  return (
                    <tr
                      key={inv.id}
                      onClick={() => onNavigate('invoices')}
                      className="hover:bg-white/42 dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-5 font-code font-semibold text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                        <div>
                          <HighlightedText text={toPersianDigits(inv.invoiceNumber)} query={quickSearch} />
                        </div>
                        <div
                          className={`text-[11px] font-sans font-medium mt-0.5 ${
                            isProforma
                              ? 'text-amber-700 dark:text-amber-400'
                              : isOfficialTax
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {isProforma
                            ? 'پیش‌فاکتور'
                            : inv.invoiceType === 'purchase'
                              ? 'فاکتور خرید'
                              : inv.invoiceType === 'sale_return'
                                ? 'برگشت از فروش'
                                : inv.invoiceType === 'purchase_return'
                                  ? 'برگشت از خرید'
                                  : 'رسمی / مودیان'}
                        </div>
                      </td>
                      <td className="py-3.5 px-5 font-medium text-slate-900 dark:text-slate-100 max-w-[240px] leading-snug">
                        <HighlightedText text={inv.partyName} query={quickSearch} />
                      </td>
                      <td className="py-3.5 px-5 text-slate-500 dark:text-slate-400 text-xs font-code tabular-nums whitespace-nowrap">
                        <HighlightedText text={toPersianDigits(inv.date)} query={quickSearch} />
                      </td>
                      <td className="py-3.5 px-5 font-bold font-code text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                        {formatMoney(inv.grandTotal, unit, false)}
                      </td>
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                            isSettled
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : isCancelled
                                ? 'text-rose-700 dark:text-rose-400'
                                : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {isSettled ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          ) : isCancelled ? (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>
                            {isSettled
                              ? 'تسویه‌شده'
                              : isCancelled
                                ? 'ابطال‌شده'
                                : isProforma
                                  ? 'در انتظار تبدیل'
                                  : 'در انتظار وصول'}
                          </span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Structured Cards */}
          <div className="sm:hidden divide-y divide-slate-100 dark:divide-slate-800/80">
            {invoices.map((inv) => {
              const isProforma = inv.invoiceType === 'proforma';
              const isSettled = inv.status === 'settled';
              const isCancelled = inv.status === 'cancelled';
              return (
                <button
                  key={inv.id}
                  type="button"
                  onClick={() => onNavigate('invoices')}
                  className="w-full p-4 text-right space-y-2 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 dark:text-white leading-snug">
                        <HighlightedText text={inv.partyName} query={quickSearch} />
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5 font-code tabular-nums">
                        <span>
                          <HighlightedText text={toPersianDigits(inv.invoiceNumber)} query={quickSearch} />
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          <HighlightedText text={toPersianDigits(inv.date)} query={quickSearch} />
                        </span>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        isSettled
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : isCancelled
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {isSettled ? 'تسویه‌شده' : isCancelled ? 'ابطال‌شده' : 'در انتظار'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span
                      className={`text-xs font-medium ${
                        isProforma
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {isProforma ? 'پیش‌فاکتور' : 'فاکتور رسمی / مودیان'}
                    </span>
                    <span className="font-bold font-code text-sm text-slate-900 dark:text-white tabular-nums">
                      {formatMoney(inv.grandTotal, unit, false)}{' '}
                      <span className="text-[11px] font-sans font-normal text-slate-500">
                        {currencyWord}
                      </span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
});
