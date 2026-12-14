import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  CreditCard,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Phone,
  Receipt,
  Scale,
  Tag,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { useAccounting } from '../context/AccountingContext';
import { computePartyLedger } from '../lib/accountingEngine';
import {
  exportToCsv,
  formatMoney,
  formatWeight,
  toPersianDigits,
} from '../shared/format';
import { Party } from '../types/accounting';
import { useIsMobileViewport } from '../hooks/useIsMobileViewport';
import { Checkbox, Progress, Sheet } from 'glisse';
import { ScrollableSegmentedStrip } from './ui/ScrollableSegmentedStrip';
import { AnimatedTabPanel } from './ui/AnimatedTabPanel';

const PARTY_DRAWER_TABS = ['ledger', 'prices', 'cheques'] as const;

interface PartyLedgerDrawerProps {
  party: Party | null;
  onClose: () => void;
  onOpenFullReport?: (partyId: string) => void;
}

type DrawerTab = 'ledger' | 'prices' | 'cheques';

const PARTY_TYPE_LABELS: Record<Party['partyType'], string> = {
  customer: 'مشتری',
  vendor: 'تأمین‌کننده',
  both: 'مشتری و تأمین‌کننده',
  intermediary: 'واسطه / بازاریاب',
};

const CHEQUE_STATUS_LABELS: Record<string, string> = {
  in_box: 'نزد صندوق / جاری',
  deposited: 'واگذار به بانک',
  endorsed: 'خرج شده',
  cleared: 'پاس شده',
  bounced: 'برگشتی',
  cancelled: 'ابطال شده',
};

interface ProductLastPriceRow {
  key: string;
  productId: string;
  sku: string;
  productName: string;
  unit: string;
  invoiceType: 'sale' | 'purchase';
  lastDate: string;
  lastInvoiceNumber: string;
  lastUnitPrice: number;
  lastQuantity: number;
  prevUnitPrice?: number;
  occurrences: number;
}

export const PartyLedgerDrawer: React.FC<PartyLedgerDrawerProps> = ({
  party,
  onClose,
  onOpenFullReport,
}) => {
  const { vouchers, invoices, cheques, partyBalances, profile } = useAccounting();
  const unit = profile.currencyUnit;
  const [activeTab, setActiveTab] = useState<DrawerTab>('ledger');
  const [includeCheques, setIncludeCheques] = useState(false);
  const isMobile = useIsMobileViewport(639);

  useEffect(() => {
    if (!party) return;
    setActiveTab('ledger');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [party, onClose]);

  const currentBalance = useMemo(() => {
    if (!party) return 0;
    return partyBalances.get(party.id) ?? 0;
  }, [party, partyBalances]);

  const ledgerEntries = useMemo(() => {
    if (!party) return [];
    return computePartyLedger(party.id, vouchers, includeCheques, undefined, undefined, {
      fiscalYear: profile?.fiscalYear,
    });
  }, [party, vouchers, includeCheques, profile?.fiscalYear]);

  const ledgerTotals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    for (const e of ledgerEntries) {
      debit += e.debit;
      credit += e.credit;
    }
    return { debit, credit };
  }, [ledgerEntries]);

  const partyCheques = useMemo(() => {
    if (!party) return [];
    return cheques
      .filter((c) => c.partyId === party.id)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [party, cheques]);

  const openCheques = useMemo(
    () =>
      partyCheques.filter(
        (c) => c.nature !== 'guarantee' && (c.status === 'in_box' || c.status === 'deposited' || c.status === 'bounced')
      ),
    [partyCheques]
  );

  const openChequesTotal = useMemo(
    () => openCheques.reduce((s, c) => s + (Number(c.amount) || 0), 0),
    [openCheques]
  );

  const lastProductPrices = useMemo<ProductLastPriceRow[]>(() => {
    if (!party) return [];
    const partyInvoices = invoices
      .filter(
        (inv) =>
          inv.partyId === party.id &&
          inv.status !== 'cancelled' &&
          (inv.invoiceType === 'sale' || inv.invoiceType === 'purchase')
      )
      .sort((a, b) => {
        const dCmp = b.date.localeCompare(a.date);
        if (dCmp !== 0) return dCmp;
        return b.invoiceNumber.localeCompare(a.invoiceNumber);
      });

    const map = new Map<string, ProductLastPriceRow>();
    for (const inv of partyInvoices) {
      const invType = inv.invoiceType as 'sale' | 'purchase';
      for (const item of inv.items) {
        const key = `${invType}:${item.productId}`;
        const existing = map.get(key);
        if (!existing) {
          map.set(key, {
            key,
            productId: item.productId,
            sku: item.sku,
            productName: item.productName,
            unit: item.unit,
            invoiceType: invType,
            lastDate: inv.date,
            lastInvoiceNumber: inv.invoiceNumber,
            lastUnitPrice: item.unitPrice,
            lastQuantity: item.quantity,
            occurrences: 1,
          });
        } else {
          if (existing.prevUnitPrice === undefined) {
            existing.prevUnitPrice = item.unitPrice;
          }
          existing.occurrences += 1;
        }
      }
    }
    return Array.from(map.values());
  }, [party, invoices]);

  const creditMetrics = useMemo(() => {
    if (!party || !party.creditLimit || party.creditLimit <= 0) {
      return { hasLimit: false, remaining: 0, usedPct: 0, exceeded: false };
    }
    const used = Math.max(0, currentBalance);
    const remaining = party.creditLimit - used;
    const usedPct = Math.min(100, Math.round((used / party.creditLimit) * 100));
    return {
      hasLimit: true,
      remaining,
      usedPct,
      exceeded: remaining < 0,
    };
  }, [party, currentBalance]);

  const handleExportLedger = () => {
    if (!party) return;
    exportToCsv(
      `party-ledger-${party.code}.csv`,
      ['تاریخ', 'شماره سند', 'کد حساب', 'شرح', 'بدهکار', 'بستانکار', 'مانده'],
      ledgerEntries.map((e) => [
        e.date,
        e.voucherNumber,
        e.accountCode,
        e.description,
        e.debit,
        e.credit,
        e.runningBalance,
      ])
    );
  };

  const renderKpiAndTabs = () =>
    party ? (
      <>
        {/* Financial KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-200 dark:divide-slate-800 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {/* Current Balance */}
          <div className="px-4 py-3">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Scale className="w-3.5 h-3.5 text-slate-400" />
              <span>مانده فعلی حساب</span>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span
                className={`text-base font-extrabold font-code tabular-nums ${
                  currentBalance > 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : currentBalance < 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-700 dark:text-slate-200'
                }`}
              >
                {formatMoney(Math.abs(currentBalance), unit)}
              </span>
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                {currentBalance === 0
                  ? '(تسویه)'
                  : currentBalance > 0
                    ? 'بدهکار'
                    : 'بستانکار'}
              </span>
            </div>
          </div>

          {/* Remaining Credit Limit */}
          <div className="px-4 py-3">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-slate-400" />
              <span>سقف اعتبار باقیمانده</span>
            </div>
            {creditMetrics.hasLimit ? (
              <>
                <div className="mt-1 flex items-center gap-1.5">
                  {creditMetrics.exceeded && (
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                  )}
                  <span
                    className={`text-base font-extrabold font-code tabular-nums ${
                      creditMetrics.exceeded
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {creditMetrics.exceeded
                      ? `-${formatMoney(Math.abs(creditMetrics.remaining), unit)}`
                      : formatMoney(creditMetrics.remaining, unit)}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <Progress
                    value={creditMetrics.usedPct}
                    max={100}
                    aria-label="درصد مصرف سقف اعتبار"
                    className="flex-1"
                  />
                  <span className="text-[10px] font-code tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                    {toPersianDigits(creditMetrics.usedPct)}٪ از {formatMoney(party.creditLimit, unit, false)}
                  </span>
                </div>
              </>
            ) : (
              <div className="mt-1 text-sm font-semibold text-slate-500 dark:text-slate-400">
                سقف اعتبار تعریف نشده (نامحدود)
              </div>
            )}
          </div>

          {/* Open Cheques */}
          <div className="px-4 py-3">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Receipt className="w-3.5 h-3.5 text-slate-400" />
              <span>چک‌های باز در جریان</span>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-base font-extrabold font-code tabular-nums text-slate-900 dark:text-slate-100">
                {formatMoney(openChequesTotal, unit)}
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                ({toPersianDigits(openCheques.length)} فقره)
              </span>
            </div>
          </div>
        </div>

        {/* Sub-tabs Bar */}
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 min-w-0 max-w-full bg-slate-50/40 dark:bg-slate-950/30">
          <ScrollableSegmentedStrip
            size="sm"
            tabWidth="165px"
            centerWhenFits={false}
            aria-label="بخش‌های پرونده طرف‌حساب"
            value={activeTab}
            onValueChange={(val) => setActiveTab(val as DrawerTab)}
            className="min-w-0 max-w-full"
            items={[
              {
                value: 'cheques',
                label: (
                  <span dir="rtl" className="inline-flex items-center gap-1.5">
                    <Receipt className="w-3.5 h-3.5 shrink-0" />
                    <span>چک‌ها ({toPersianDigits(partyCheques.length)})</span>
                  </span>
                ),
              },
              {
                value: 'prices',
                label: (
                  <span dir="rtl" className="inline-flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 shrink-0" />
                    <span>نرخ کالا ({toPersianDigits(lastProductPrices.length)})</span>
                  </span>
                ),
              },
              {
                value: 'ledger',
                label: (
                  <span dir="rtl" className="inline-flex items-center gap-1.5">
                    <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                    <span>گردش حساب ({toPersianDigits(ledgerEntries.length)})</span>
                  </span>
                ),
              },
            ]}
          />

          {activeTab === 'ledger' && (
            <div className="flex items-center gap-2.5">
              <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none whitespace-nowrap">
                <Checkbox
                  checked={includeCheques}
                  onCheckedChange={setIncludeCheques}
                  aria-label="شامل اسناد چک"
                />
                <span>با اسناد چک</span>
              </label>
              {ledgerEntries.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportLedger}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Download className="w-3 h-3" />
                  <span>اکسل</span>
                </button>
              )}
            </div>
          )}
        </div>
      </>
    ) : null;

  const renderContentScrollArea = () =>
    party ? (
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain p-4">
        <AnimatedTabPanel tabKey={activeTab} tabOrder={PARTY_DRAWER_TABS}>
        {activeTab === 'ledger' && (
          <>
            {ledgerEntries.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                هنوز گردش مالی قطعی برای این طرف‌حساب در سال مالی جاری ثبت نشده است.
              </div>
            ) : (
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-right">
                    <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                      <tr>
                        <th className="py-2 px-2.5 font-bold whitespace-nowrap">تاریخ</th>
                        <th className="py-2 px-2 font-bold whitespace-nowrap">سند</th>
                        <th className="py-2 px-2.5 font-bold">شرح آرتیکل</th>
                        <th className="py-2 px-2.5 font-bold text-left whitespace-nowrap">بدهکار</th>
                        <th className="py-2 px-2.5 font-bold text-left whitespace-nowrap">بستانکار</th>
                        <th className="py-2 px-2.5 font-bold text-left whitespace-nowrap">مانده</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {ledgerEntries.map((row, idx) => (
                        <tr
                          key={`${row.voucherId}-${idx}`}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-2 px-2.5 font-code tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {toPersianDigits(row.date)}
                          </td>
                          <td className="py-2 px-2 font-code tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            #{toPersianDigits(row.voucherNumber)}
                          </td>
                          <td className="py-2 px-2.5 text-slate-800 dark:text-slate-200 max-w-[210px] truncate" title={row.description}>
                            {row.description}
                          </td>
                          <td className="py-2 px-2.5 text-left font-code tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {row.debit > 0 ? formatMoney(row.debit, unit, false) : '—'}
                          </td>
                          <td className="py-2 px-2.5 text-left font-code tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {row.credit > 0 ? formatMoney(row.credit, unit, false) : '—'}
                          </td>
                          <td className="py-2 px-2.5 text-left font-code tabular-nums font-bold whitespace-nowrap">
                            <span
                              className={
                                row.runningBalance > 0
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : row.runningBalance < 0
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-slate-500'
                              }
                            >
                              {formatMoney(Math.abs(row.runningBalance), unit, false)}
                            </span>
                            <span className="mr-1 text-[10px] text-slate-500 dark:text-slate-400">
                              {row.runningBalance === 0
                                ? ''
                                : row.runningBalance > 0
                                  ? 'بد'
                                  : 'بس'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-slate-50 dark:bg-slate-800/90 border-t border-slate-200 dark:border-slate-700 font-bold">
                      <tr>
                        <td colSpan={3} className="py-2 px-2.5 text-slate-700 dark:text-slate-200">
                          جمع گردش ({toPersianDigits(ledgerEntries.length)} ردیف)
                        </td>
                        <td className="py-2 px-2.5 text-left font-code tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {formatMoney(ledgerTotals.debit, unit, false)}
                        </td>
                        <td className="py-2 px-2.5 text-left font-code tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {formatMoney(ledgerTotals.credit, unit, false)}
                        </td>
                        <td className="py-2 px-2.5 text-left font-code tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          {formatMoney(
                            Math.abs(ledgerTotals.debit - ledgerTotals.credit),
                            unit,
                            false
                          )}{' '}
                          <span className="text-[10px]">
                            {ledgerTotals.debit - ledgerTotals.credit > 0
                              ? 'بد'
                              : ledgerTotals.debit - ledgerTotals.credit < 0
                                ? 'بس'
                                : 'تسویه'}
                          </span>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}
          </>
        )}

        {activeTab === 'prices' && (
          <>
            {lastProductPrices.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                سابقه خرید یا فروشی با این طرف‌حساب ثبت نشده است.
              </div>
            ) : (
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
                <table className="w-full text-xs text-right">
                  <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-2 px-3 font-bold">کالا / کد</th>
                      <th className="py-2 px-2.5 font-bold whitespace-nowrap">نوع</th>
                      <th className="py-2 px-2.5 font-bold whitespace-nowrap">آخرین فاکتور</th>
                      <th className="py-2 px-2.5 font-bold text-left whitespace-nowrap">مقدار</th>
                      <th className="py-2 px-3 font-bold text-left whitespace-nowrap">آخرین نرخ واحد</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {lastProductPrices.map((row) => {
                      const delta =
                        row.prevUnitPrice && row.prevUnitPrice > 0
                          ? ((row.lastUnitPrice - row.prevUnitPrice) / row.prevUnitPrice) * 100
                          : null;
                      return (
                        <tr
                          key={row.key}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {row.productName}
                            </div>
                            <div className="text-[11px] font-code text-slate-500 dark:text-slate-400">
                              {toPersianDigits(row.sku)} · {toPersianDigits(row.occurrences)} مرتبه معامله
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 font-semibold ${
                                row.invoiceType === 'sale'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-sky-700 dark:text-sky-400'
                              }`}
                            >
                              {row.invoiceType === 'sale' ? (
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              ) : (
                                <ArrowDownLeft className="w-3.5 h-3.5" />
                              )}
                              {row.invoiceType === 'sale' ? 'فروش' : 'خرید'}
                            </span>
                          </td>
                          <td className="py-2.5 px-2.5 font-code tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            <div>{toPersianDigits(row.lastDate)}</div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">
                              {toPersianDigits(row.lastInvoiceNumber)}
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 text-left font-code tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {formatWeight(row.lastQuantity)} {row.unit}
                          </td>
                          <td className="py-2.5 px-3 text-left font-code tabular-nums whitespace-nowrap">
                            <div className="font-bold text-slate-900 dark:text-slate-100">
                              {formatMoney(row.lastUnitPrice, unit)}
                            </div>
                            {delta !== null && Math.abs(delta) >= 0.1 && (
                              <div
                                className={`inline-flex items-center gap-0.5 text-[10px] font-semibold ${
                                  delta > 0
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {delta > 0 ? (
                                  <TrendingUp className="w-3 h-3" />
                                ) : (
                                  <TrendingDown className="w-3 h-3" />
                                )}
                                {delta > 0 ? '+' : ''}
                                {toPersianDigits(delta.toFixed(1))}٪ نسبت به قبل
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {activeTab === 'cheques' && (
          <>
            {partyCheques.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                چک صیادی ثبت‌شده‌ای برای این طرف‌حساب وجود ندارد.
              </div>
            ) : (
              <div className="space-y-2">
                {partyCheques.map((ch) => (
                  <div
                    key={ch.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                        <span
                          className={
                            ch.direction === 'receivable'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }
                        >
                          {ch.nature === 'guarantee' ? (ch.direction === 'receivable' ? 'ضمانت دریافتی' : 'ضمانت صادرشده') : ch.direction === 'receivable' ? 'دریافتی' : 'پرداختی'}
                        </span>
                        <span className="text-slate-300 dark:text-slate-700">|</span>
                        <span>{ch.bankName}</span>
                        <span className="text-slate-300 dark:text-slate-700">|</span>
                        <span className="font-code tabular-nums text-slate-500 dark:text-slate-400">
                          سررسید {toPersianDigits(ch.dueDate)}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] font-code tabular-nums text-slate-500 dark:text-slate-400">
                        صیادی: {toPersianDigits(ch.sayadiId)} · سریال: {toPersianDigits(ch.serial)}
                      </div>
                    </div>
                    <div className="text-left shrink-0">
                      <div className="text-sm font-extrabold font-code tabular-nums text-slate-900 dark:text-slate-100">
                        {formatMoney(ch.amount, unit)}
                      </div>
                      <div
                        className={`text-[11px] font-semibold ${
                          ch.status === 'bounced'
                            ? 'text-rose-600 dark:text-rose-400'
                            : ch.status === 'cleared'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {ch.nature === 'guarantee' ? ({ held: 'نزد شرکت / ذینفع', returned: 'عودت‌شده', called: 'مطالبه‌شده', expired: 'منقضی‌شده' }[ch.guaranteeStatus ?? 'held']) : CHEQUE_STATUS_LABELS[ch.status] || ch.status}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
        </AnimatedTabPanel>
      </div>
    ) : null;

  if (isMobile) {
    return (
      <Sheet
        open={Boolean(party)}
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
        snapPoints={[0.62, 0.94]}
        closeButton
        fullWidth
        title={party ? `کارت حساب: ${party.name}` : 'کارت حساب تفصیلی'}
        className="no-print"
      >
        {party && (
          <div dir="rtl" className="flex flex-col h-full min-h-0 text-right">
            <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-950/50 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-slate-500 dark:text-slate-400 min-w-0">
                <span className="font-code tabular-nums">کد {toPersianDigits(party.code)}</span>
                <span>·</span>
                <span>{PARTY_TYPE_LABELS[party.partyType]}</span>
                {party.phone && (
                  <>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 font-code tabular-nums">
                      <Phone className="w-3 h-3" />
                      {toPersianDigits(party.phone)}
                    </span>
                  </>
                )}
              </div>
              {onOpenFullReport && (
                <button
                  type="button"
                  onClick={() => {
                    const id = party.id;
                    onClose();
                    onOpenFullReport(id);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>گزارش کامل</span>
                </button>
              )}
            </div>
            {renderKpiAndTabs()}
            {renderContentScrollArea()}
          </div>
        )}
      </Sheet>
    );
  }

  return (
    <AnimatePresence>
      {party && (
        <motion.div
          key="party-ledger-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[80] flex justify-end bg-slate-950/45 backdrop-blur-[2px]"
          onClick={onClose}
        >
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="کارت حساب طرف‌حساب"
            key={`party-drawer-${party.id}`}
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', stiffness: 420, damping: 38, mass: 0.8 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
            dir="rtl"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <BookOpen className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>کارت حساب تفصیلی</span>
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <span className="font-code tabular-nums">کد {toPersianDigits(party.code)}</span>
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <span>{PARTY_TYPE_LABELS[party.partyType]}</span>
                </div>
                <h2 className="mt-1 text-lg font-extrabold text-slate-900 dark:text-slate-50 truncate">
                  {party.name}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                  {party.phone && (
                    <span className="inline-flex items-center gap-1 font-code tabular-nums">
                      <Phone className="w-3 h-3" />
                      {toPersianDigits(party.phone)}
                    </span>
                  )}
                  {party.nationalId && (
                    <span className="font-code tabular-nums">
                      شناسه/کدملی: {toPersianDigits(party.nationalId)}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {onOpenFullReport && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = party.id;
                      onClose();
                      onOpenFullReport(id);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>گزارش کامل</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="بستن کارت حساب"
                  className="p-2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {renderKpiAndTabs()}
            {renderContentScrollArea()}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
