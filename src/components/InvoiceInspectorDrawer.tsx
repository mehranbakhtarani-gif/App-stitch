import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRightLeft,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileEdit,
  FileText,
  Layers,
  Printer,
  Wallet,
  X,
} from 'lucide-react';
import {
  Account,
  Cheque,
  CurrencyDefinition,
  CurrencyUnit,
  Invoice,
  InvoiceType,
  Product,
  Voucher,
} from '../types/accounting';
import { formatMoney, formatWeight, getTodayShamsi, toPersianDigits } from '../shared/format';
import { formatForeignMoney, isForeignCurrency } from '../lib/currency';
import { getInvoiceAttentionInfo } from '../lib/accountingUx';
import { MoneyInput } from './ui/MoneyInput';
import { InvoiceLifecycleTimeline } from './DocumentLifecycleTimeline';
import { useIsMobileViewport } from '../hooks/useIsMobileViewport';
import { Button as GlisseButton, Select, Sheet } from 'glisse';
import { ScrollableSegmentedStrip } from './ui/ScrollableSegmentedStrip';

const TYPE_LABELS: Record<InvoiceType, string> = {
  sale: 'فاکتور فروش رسمی',
  purchase: 'فاکتور خرید / واردات',
  proforma: 'پیش‌فاکتور فروش',
  sale_return: 'برگشت از فروش',
  purchase_return: 'برگشت از خرید',
  waste: 'فاکتور ضایعات انبار',
};

const STATUS_LABELS: Record<Invoice['status'], string> = {
  issued: 'صادرشده',
  settled: 'تسویه‌شده',
  cancelled: 'ابطال‌شده',
};

const CHEQUE_STATUS_LABELS: Record<Cheque['status'], string> = {
  in_box: 'نزد صندوق',
  deposited: 'واگذار به بانک',
  endorsed: 'خرج‌شده',
  cleared: 'وصول‌شده',
  bounced: 'برگشتی',
  cancelled: 'ابطال‌شده',
};

interface InvoiceInspectorDrawerProps {
  invoice: Invoice | null;
  initialFocusSettle?: boolean;
  currentIndex?: number;
  totalCount?: number;
  onPrev?: () => void;
  onNext?: () => void;
  onOpenPrintPreview?: (inv: Invoice) => void;
  onClose: () => void;
  vouchers: Voucher[];
  products: Product[];
  cheques: Cheque[];
  accounts: Account[];
  currencies: CurrencyDefinition[];
  unit: CurrencyUnit;
  moadianLinks: Record<string, { submissionStatus?: string; taxId22?: string } | undefined>;
  onPrint: (inv: Invoice) => void;
  onConvertProforma: (invoiceId: string) => void;
  onCorrective: (inv: Invoice) => void;
  onCancelInvoice: (inv: Invoice) => void;
  onQuickSettle: (payload: {
    invoiceId: string;
    method: 'cash' | 'bank' | 'cheque';
    accountCode: string;
    amount: number;
    date: string;
    description?: string;
    chequeDetails?: {
      sayadiId?: string;
      bankName?: string;
      dueDate?: string;
    };
  }) => Promise<boolean>;
}

export const InvoiceInspectorDrawer: React.FC<InvoiceInspectorDrawerProps> = ({
  invoice,
  initialFocusSettle = false,
  currentIndex,
  totalCount,
  onPrev,
  onNext,
  onOpenPrintPreview,
  onClose,
  vouchers,
  products,
  cheques,
  accounts,
  currencies,
  unit,
  moadianLinks,
  onPrint,
  onConvertProforma,
  onCorrective,
  onCancelInvoice,
  onQuickSettle,
}) => {
  const [showSettleForm, setShowSettleForm] = useState(initialFocusSettle);
  const [settleMethod, setSettleMethod] = useState<'cash' | 'bank' | 'cheque'>('bank');
  const [settleAccountCode, setSettleAccountCode] = useState('10201');
  const [settleAmount, setSettleAmount] = useState(0);
  const [settleDate, setSettleDate] = useState(getTodayShamsi());
  const [settleNote, setSettleNote] = useState('');
  const [chequeSayadiId, setChequeSayadiId] = useState('');
  const [chequeBankName, setChequeBankName] = useState('');
  const [chequeDueDate, setChequeDueDate] = useState('');
  const [settling, setSettling] = useState(false);
  const isMobile = useIsMobileViewport(639);

  // Option 5: Persisted drag-resizable inspector drawer width (420px - 840px, double-click resets to 576px)
  const [drawerWidth, setDrawerWidth] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem('apex_invoice_drawer_w_v1'));
      if (Number.isFinite(saved) && saved >= 420 && saved <= 840) return saved;
    } catch {
      // ignore storage errors
    }
    return 576;
  });
  const [isResizingDrawer, setIsResizingDrawer] = useState(false);

  const handleDrawerResizeStart = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = drawerWidth;
    setIsResizingDrawer(true);
    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    let latestWidth = startWidth;

    const onMouseMove = (moveEv: MouseEvent) => {
      // In RTL flex justify-end, the drawer sits on the left edge; dragging right widens it
      const delta = moveEv.clientX - startX;
      const maxAllowed = Math.min(840, Math.max(460, window.innerWidth - 48));
      latestWidth = Math.max(420, Math.min(maxAllowed, startWidth + delta));
      setDrawerWidth(latestWidth);
    };

    const onMouseUp = () => {
      setIsResizingDrawer(false);
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      try {
        window.localStorage.setItem('apex_invoice_drawer_w_v1', String(Math.round(latestWidth)));
      } catch {
        // ignore storage errors
      }
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const handleResetDrawerWidth = () => {
    setDrawerWidth(576);
    try {
      window.localStorage.setItem('apex_invoice_drawer_w_v1', '576');
    } catch {
      // ignore storage errors
    }
  };

  const cashAccounts = useMemo(
    () => accounts.filter((a) => a.level === 'moein' && a.code.startsWith('101')),
    [accounts]
  );
  const bankAccounts = useMemo(
    () => accounts.filter((a) => a.level === 'moein' && a.code.startsWith('102')),
    [accounts]
  );

  useEffect(() => {
    if (!invoice) return;
    setShowSettleForm(initialFocusSettle && invoice.creditAmount > 0 && invoice.status !== 'cancelled');
    setSettleAmount(invoice.creditAmount);
    setSettleDate(getTodayShamsi());
    setSettleNote('');
    setChequeSayadiId('');
    setChequeBankName('');
    setChequeDueDate('');
    setSettleMethod('bank');
    setSettleAccountCode(bankAccounts[0]?.code || '10201');
  }, [invoice?.id, invoice?.creditAmount, initialFocusSettle, bankAccounts]);

  useEffect(() => {
    if (!invoice) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      const activeEl = document.activeElement as HTMLElement | null;
      const isTyping =
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT' ||
          activeEl.isContentEditable);
      if (isTyping || e.ctrlKey || e.metaKey || e.altKey) return;

      const lower = e.key.toLowerCase();
      if ((lower === 'j' || e.key === 'ArrowLeft') && onNext) {
        e.preventDefault();
        onNext();
      } else if ((lower === 'k' || e.key === 'ArrowRight') && onPrev) {
        e.preventDefault();
        onPrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [invoice, onClose, onNext, onPrev]);

  const handleMethodChange = (next: 'cash' | 'bank' | 'cheque') => {
    setSettleMethod(next);
    if (next === 'cash') {
      setSettleAccountCode(cashAccounts[0]?.code || '10101');
    } else if (next === 'bank') {
      setSettleAccountCode(bankAccounts[0]?.code || '10201');
    } else {
      const isReceipt = invoice?.invoiceType === 'sale' || invoice?.invoiceType === 'purchase_return';
      setSettleAccountCode(isReceipt ? '10301' : '30201');
    }
  };

  const linkedVouchers = useMemo(() => {
    if (!invoice) return [];
    const seen = new Set<string>();
    const list: Voucher[] = [];
    for (const v of vouchers) {
      if (v.id === invoice.voucherId || v.referenceId === invoice.id) {
        if (!seen.has(v.id)) {
          seen.add(v.id);
          list.push(v);
        }
      }
    }
    return list.sort((a, b) => a.voucherNumber - b.voucherNumber);
  }, [invoice, vouchers]);

  const partyCheques = useMemo(() => {
    if (!invoice) return [];
    return cheques
      .filter((c) => c.partyId === invoice.partyId && c.status !== 'cancelled')
      .slice(0, 6);
  }, [invoice, cheques]);

  const attention = useMemo(
    () => (invoice ? getInvoiceAttentionInfo(invoice, moadianLinks) : null),
    [invoice, moadianLinks]
  );

  const canSettle =
    Boolean(invoice) &&
    invoice!.status !== 'cancelled' &&
    invoice!.invoiceType !== 'proforma' &&
    invoice!.invoiceType !== 'waste' &&
    invoice!.creditAmount > 0;

  const isReceiptDirection =
    invoice?.invoiceType === 'sale' || invoice?.invoiceType === 'purchase_return';

  const handleSubmitSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoice || !canSettle || settleAmount <= 0) return;
    setSettling(true);
    try {
      const ok = await onQuickSettle({
        invoiceId: invoice.id,
        method: settleMethod,
        accountCode: settleAccountCode,
        amount: Math.min(settleAmount, invoice.creditAmount),
        date: settleDate,
        description: settleNote.trim() || undefined,
        ...(settleMethod === 'cheque'
          ? {
              chequeDetails: {
                sayadiId: chequeSayadiId.trim() || undefined,
                bankName: chequeBankName.trim() || undefined,
                dueDate: chequeDueDate.trim() || undefined,
              },
            }
          : {}),
      });
      if (ok) {
        setShowSettleForm(false);
        setSettleNote('');
        setChequeSayadiId('');
        setChequeBankName('');
        setChequeDueDate('');
      }
    } finally {
      setSettling(false);
    }
  };

  const renderNavigationControls = () =>
    invoice ? (
      <div className="flex items-center gap-1.5 shrink-0">
        {typeof currentIndex === 'number' && typeof totalCount === 'number' && totalCount > 1 && (
          <div
            className="inline-flex items-center gap-0.5 p-0.5 rounded-xl glass-subcard text-[11px]"
            title="مرور سریع فاکتورها (کلیدهای K قبلی · J بعدی)"
          >
            <button
              type="button"
              disabled={!onPrev || currentIndex <= 0}
              onClick={onPrev}
              aria-label="فاکتور قبلی (K)"
              title="فاکتور قبلی (کلید K)"
              className="p-2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-slate-600 dark:text-[#94A3B8] hover:bg-white/70 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 font-code tabular-nums text-[10.5px] font-semibold text-[#141C27] dark:text-[#F8FAFC] whitespace-nowrap">
              {toPersianDigits(currentIndex + 1)} / {toPersianDigits(totalCount)}
            </span>
            <button
              type="button"
              disabled={!onNext || currentIndex >= totalCount - 1}
              onClick={onNext}
              aria-label="فاکتور بعدی (J)"
              title="فاکتور بعدی (کلید J)"
              className="p-1.5 rounded-lg text-slate-600 dark:text-[#94A3B8] hover:bg-white/70 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {onOpenPrintPreview && (
          <button
            type="button"
            onClick={() => onOpenPrintPreview(invoice)}
            title="پیش‌نمایش کاغذی A4/A5 با مهر وضعیت"
            aria-label="پیش‌نمایش کاغذی فاکتور"
            className="p-2 rounded-xl glass-pill text-[#00668A] dark:text-[#67E8F9] cursor-pointer"
          >
            <Printer className="w-4 h-4" />
          </button>
        )}
        {!isMobile && (
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنل بازرسی"
            className="p-2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl glass-pill text-slate-600 dark:text-[#94A3B8] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    ) : null;

  const renderDrawerBody = () =>
    invoice ? (
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain touch-pan-y p-3 sm:p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-5 text-xs">
        {/* Visual Audit Lifecycle Timeline */}
        <InvoiceLifecycleTimeline
          invoice={invoice}
          linkedVouchers={linkedVouchers}
          moadianStatus={moadianLinks[invoice.id]?.submissionStatus}
          unit={unit}
        />

        {/* Attention / Aging Warnings */}
        {attention?.needsAction && (
          <div className="p-3 rounded-lg bg-amber-50/85 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900/70 text-amber-900 dark:text-amber-200 space-y-1">
            <div className="flex items-center gap-1.5 font-bold">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>موارد نیازمند بررسی مالی</span>
            </div>
            <div className="text-[11px] text-amber-800 dark:text-amber-300">
              {attention.reasons.join(' · ')}
            </div>
          </div>
        )}

        {/* Financial Breakdown */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="glass-subcard rounded-2xl p-3">
            <div className="text-[11px] text-slate-500 dark:text-[#94A3B8]">جمع کل فاکتور</div>
            <div className="font-code tabular-nums font-bold text-sm text-[#141C27] dark:text-[#F8FAFC] mt-0.5">
              {formatMoney(invoice.grandTotal, unit)}
            </div>
            {isForeignCurrency(invoice.currencyCode) && invoice.foreignGrandTotal !== undefined && (
              <div className="text-[10.5px] font-code text-[#00668A] dark:text-[#67E8F9] mt-0.5">
                {formatForeignMoney(invoice.foreignGrandTotal, invoice.currencyCode!, currencies)}
              </div>
            )}
          </div>
          <div className="glass-subcard rounded-2xl p-3">
            <div className="text-[11px] text-slate-500 dark:text-[#94A3B8]">مالیات و تخفیف</div>
            <div className="font-code tabular-nums font-semibold text-[#141C27] dark:text-[#F8FAFC] mt-0.5">
              {formatMoney(invoice.vatAmount, unit, false)}
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-[#94A3B8]">
              تخفیف: {formatMoney(invoice.discount, unit, false)}
            </div>
          </div>
          <div className="glass-subcard rounded-2xl p-3">
            <div className="text-[11px] text-slate-500 dark:text-[#94A3B8]">تسویه‌شده</div>
            <div className="font-code tabular-nums font-semibold text-emerald-700 dark:text-[#34D399] mt-0.5">
              {formatMoney(invoice.paidCash + invoice.paidBank + invoice.paidCheque, unit)}
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-[#94A3B8]">
              نقد {formatMoney(invoice.paidCash, unit, false)} · بانک {formatMoney(invoice.paidBank, unit, false)}
            </div>
          </div>
          <div className="glass-subcard rounded-2xl p-3">
            <div className="text-[11px] text-slate-500 dark:text-[#94A3B8]">مانده نسیه باز</div>
            <div
              className={`font-code tabular-nums font-bold text-sm mt-0.5 ${
                invoice.creditAmount > 0
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-[#34D399]'
              }`}
            >
              {formatMoney(invoice.creditAmount, unit)}
            </div>
            {attention?.aging.bucket !== 'none' && attention?.aging.label && (
              <div
                className={`text-[10.5px] mt-0.5 font-medium ${
                  attention.aging.isOverdue
                    ? 'text-rose-700 dark:text-[#FB7185]'
                    : 'text-slate-500 dark:text-[#94A3B8]'
                }`}
              >
                سن مانده: {attention.aging.label}
              </div>
            )}
          </div>
        </div>

        {/* Inline One-Click Partial / Full Settlement */}
        {canSettle && (
          <div className="glass-subcard border border-[#00668A]/35 dark:border-cyan-300/35 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-[#00668A] dark:text-[#67E8F9]">
                <Wallet className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9]" />
                <span>
                  {isReceiptDirection
                    ? 'ثبت دریافت سریع و تسویه فاکتور'
                    : 'ثبت پرداخت سریع و تسویه فاکتور'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowSettleForm((v) => !v)}
                className="text-[11px] font-semibold text-[#00668A] dark:text-[#67E8F9] hover:underline cursor-pointer"
              >
                {showSettleForm ? 'بستن فرم' : 'باز کردن فرم تسویه'}
              </button>
            </div>

            {showSettleForm && (
              <form onSubmit={handleSubmitSettle} className="space-y-3 pt-1">
                <ScrollableSegmentedStrip
                  size="sm"
                  tabWidth="116px"
                  aria-label="روش تسویه فاکتور"
                  value={settleMethod}
                  onValueChange={(val) =>
                    handleMethodChange(val as 'cash' | 'bank' | 'cheque')
                  }
                  items={[
                    { value: 'cheque', label: <span dir="rtl">اسناد چک</span> },
                    { value: 'cash', label: <span dir="rtl">صندوق نقد</span> },
                    { value: 'bank', label: <span dir="rtl">بانک / کارتخوان</span> },
                  ]}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                      مبلغ تسویه (ریال)
                    </label>
                    <MoneyInput
                      value={settleAmount}
                      onValueChange={(v) => setSettleAmount(Math.min(invoice.creditAmount, Math.max(0, v)))}
                      placeholder="مبلغ به ریال"
                      unitLabel="ریال"
                      className="py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <div className="flex items-center gap-2 mt-1 text-[10.5px]">
                      <button
                        type="button"
                        onClick={() => setSettleAmount(invoice.creditAmount)}
                        className="text-teal-700 dark:text-teal-400 hover:underline font-medium cursor-pointer"
                      >
                        تسویه کامل
                      </button>
                      <span className="text-slate-300">·</span>
                      <button
                        type="button"
                        onClick={() => setSettleAmount(Math.round(invoice.creditAmount / 2))}
                        className="text-slate-600 dark:text-slate-400 hover:underline cursor-pointer"
                      >
                        ۵۰٪
                      </button>
                      <span className="text-slate-300">·</span>
                      <button
                        type="button"
                        onClick={() => setSettleAmount(Math.round(invoice.creditAmount / 4))}
                        className="text-slate-600 dark:text-slate-400 hover:underline cursor-pointer"
                      >
                        ۲۵٪
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                      {settleMethod === 'cheque' ? 'حساب اسناد چک' : 'حساب خزانه (معین)'}
                    </label>
                    {settleMethod === 'cheque' ? (
                      <input
                        readOnly
                        value={
                          isReceiptDirection
                            ? '10301 — اسناد دریافتنی (چک‌های نزد صندوق)'
                            : '30201 — اسناد پرداختنی (چک‌های صادره)'
                        }
                        className="w-full px-2.5 py-2 text-[11px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                      />
                    ) : (
                      <Select
                        size="sm"
                        value={settleAccountCode}
                        onValueChange={setSettleAccountCode}
                        items={(settleMethod === 'cash' ? cashAccounts : bankAccounts).map((acc) => ({
                          value: acc.code,
                          label: `${acc.code} — ${acc.title}`,
                        }))}
                        className="w-full"
                      />
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                      تاریخ سند تسویه
                    </label>
                    <input
                      value={settleDate}
                      onChange={(e) => setSettleDate(e.target.value)}
                      className="w-full px-2.5 py-1.5 font-code rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                      شرح دلخواه سند خزانه
                    </label>
                    <input
                      value={settleNote}
                      onChange={(e) => setSettleNote(e.target.value)}
                      placeholder={`تسویه بابت فاکتور ${invoice.invoiceNumber}`}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>

                {settleMethod === 'cheque' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    <div>
                      <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                        شناسه صیادی ۱۶ رقمی (اختیاری)
                      </label>
                      <input
                        dir="ltr"
                        maxLength={16}
                        value={chequeSayadiId}
                        onChange={(e) => setChequeSayadiId(e.target.value)}
                        placeholder="تولید خودکار ۱۶ رقمی"
                        className="w-full px-2.5 py-1.5 font-code text-left rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                        بانک صادرکننده چک
                      </label>
                      <input
                        value={chequeBankName}
                        onChange={(e) => setChequeBankName(e.target.value)}
                        placeholder="مثلاً بانک ملت"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                        تاریخ سررسید چک
                      </label>
                      <input
                        dir="ltr"
                        value={chequeDueDate}
                        onChange={(e) => setChequeDueDate(e.target.value)}
                        placeholder={settleDate}
                        className="w-full px-2.5 py-1.5 font-code text-left rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <GlisseButton
                    type="submit"
                    size="sm"
                    variant="filled"
                    tint="#0284c7"
                    loading={settling}
                    disabled={settling || settleAmount <= 0}
                    icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                  >
                    {settling
                      ? 'در حال صدور سند...'
                      : settleAmount >= invoice.creditAmount
                        ? 'تسویه کامل و صدور سند خزانه'
                        : 'ثبت تسویه جزئی و صدور سند'}
                  </GlisseButton>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Linked Double-Entry Vouchers Drill-down */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-[#141C27] dark:text-[#F8FAFC] flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9]" />
              <span>اسناد حسابداری متصل ({toPersianDigits(linkedVouchers.length)})</span>
            </h3>
          </div>
          {linkedVouchers.length === 0 ? (
            <div className="text-slate-500 dark:text-[#94A3B8] py-3 border-t border-slate-200/70 dark:border-white/[0.08]">
              {invoice.invoiceType === 'proforma'
                ? 'پیش‌فاکتور تا پیش از تبدیل به فروش قطعی، سند حسابداری ندارد.'
                : 'سند حسابداری متناظر یافت نشد.'}
            </div>
          ) : (
            <div className="space-y-3">
              {linkedVouchers.map((v) => (
                <div
                  key={v.id}
                  className="glass-subcard rounded-2xl overflow-hidden"
                >
                  <div className="px-3.5 py-2.5 bg-white/60 dark:bg-[#0B131E]/60 border-b border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-2">
                    <div className="font-semibold text-[#141C27] dark:text-[#F8FAFC]">
                      سند #{toPersianDigits(v.voucherNumber)}{' '}
                      <span className="font-normal text-slate-500 dark:text-[#94A3B8]">
                        · {toPersianDigits(v.date)}
                      </span>
                    </div>
                    <span className="font-code tabular-nums text-[11px] font-semibold text-[#00668A] dark:text-[#67E8F9]">
                      {formatMoney(v.totalDebit, unit)}
                    </span>
                  </div>
                  <div className="divide-y divide-slate-200/60 dark:divide-white/[0.08]">
                    {v.lines.map((line, i) => (
                      <div
                        key={i}
                        className="px-3.5 py-2 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <span className="font-code font-semibold text-[#00668A] dark:text-[#67E8F9] ml-1.5">
                            {line.accountCode}
                          </span>
                          <span className="text-[#141C27] dark:text-[#F8FAFC] font-medium">
                            {line.accountTitle}
                          </span>
                          {line.partyName && (
                            <span className="text-slate-500 dark:text-[#94A3B8]"> ({line.partyName})</span>
                          )}
                        </div>
                        <div className="font-code tabular-nums shrink-0 text-left">
                          {line.debit > 0 ? (
                            <span className="text-[#141C27] dark:text-[#F8FAFC]">
                              بد: {formatMoney(line.debit, unit, false)}
                            </span>
                          ) : (
                            <span className="text-emerald-700 dark:text-[#34D399]">
                              بس: {formatMoney(line.credit, unit, false)}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Line Items + Active FIFO Cost Layers */}
        <div className="space-y-2.5">
          <h3 className="font-bold text-[#141C27] dark:text-[#F8FAFC] flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9]" />
            <span>اقلام کالا و لایه‌های بهای تمام‌شده FIFO ({toPersianDigits(invoice.items.length)})</span>
          </h3>
          <div className="glass-subcard rounded-2xl divide-y divide-slate-200/60 dark:divide-white/[0.08]">
            {invoice.items.map((item, idx) => {
              const prod = products.find((p) => p.id === item.productId);
              const activeLayers = (prod?.costLayers || []).filter((l) => l.remainingQty > 0);
              return (
                <div key={`${item.productId}-${idx}`} className="p-3.5 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#141C27] dark:text-[#F8FAFC]">
                        {item.productName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-[#94A3B8] font-code">
                        {item.sku} · {formatWeight(item.quantity)} {item.unit}
                        {item.cartonCount ? ` (${formatWeight(item.cartonCount)} کارتن)` : ''}
                        {item.lotNumber ? ` · لات ${item.lotNumber}` : ''}
                      </div>
                    </div>
                    <div className="text-left font-code tabular-nums shrink-0">
                      <div className="font-semibold text-[#141C27] dark:text-[#F8FAFC]">
                        {formatMoney(item.lineTotal, unit, false)}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-[#94A3B8]">
                        فی {formatMoney(item.unitPrice, unit, false)}
                      </div>
                    </div>
                  </div>
                  {prod && (
                    <div className="text-[10.5px] text-slate-500 dark:text-[#94A3B8] flex flex-wrap items-center gap-2 pt-1.5 border-t border-slate-200/60 dark:border-white/[0.08]">
                      <span>
                        موجودی فعلی: <strong className="font-code text-[#141C27] dark:text-[#F8FAFC]">{formatWeight(prod.stock)} کیلو</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        بهای خرید پایه: <strong className="font-code text-[#141C27] dark:text-[#F8FAFC]">{formatMoney(prod.buyPrice, unit, false)}</strong>
                      </span>
                      {activeLayers.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {toPersianDigits(activeLayers.length)} لایه فعال FIFO (اولین لایه:{' '}
                            <strong className="font-code text-[#00668A] dark:text-[#67E8F9]">
                              {formatMoney(activeLayers[0].unitCostIrr, unit, false)}
                            </strong>
                            )
                          </span>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Related Party Cheques */}
        {partyCheques.length > 0 && (
          <div className="space-y-2">
            <h3 className="font-bold text-[#141C27] dark:text-[#F8FAFC] flex items-center gap-1.5">
              <CreditCard className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9]" />
              <span>چک‌های ثبت‌شده این طرف‌حساب ({toPersianDigits(partyCheques.length)})</span>
            </h3>
            <div className="glass-subcard rounded-2xl divide-y divide-slate-200/60 dark:divide-white/[0.08]">
              {partyCheques.map((ch) => (
                <div key={ch.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11px]">
                  <div>
                    <span className="font-code font-semibold text-[#141C27] dark:text-[#F8FAFC]">
                      صیادی {toPersianDigits(ch.sayadiId)}
                    </span>
                    <span className="text-slate-400 dark:text-[#94A3B8] mx-1.5">·</span>
                    <span className="text-slate-500 dark:text-[#94A3B8]">سررسید {toPersianDigits(ch.dueDate)}</span>
                    <span className="text-slate-400 dark:text-[#94A3B8] mx-1.5">·</span>
                    <span
                      className={
                        ch.status === 'bounced'
                          ? 'text-rose-600 dark:text-[#FB7185] font-semibold'
                          : ch.status === 'cleared'
                            ? 'text-emerald-700 dark:text-[#34D399]'
                            : 'text-amber-700 dark:text-amber-400'
                      }
                    >
                      {ch.nature === 'guarantee' ? ({ held: 'ضمانت نزد ذینفع', returned: 'ضمانت عودت‌شده', called: 'ضمانت مطالبه‌شده', expired: 'ضمانت منقضی‌شده' }[ch.guaranteeStatus ?? 'held']) : CHEQUE_STATUS_LABELS[ch.status]}
                    </span>
                  </div>
                  <span className="font-code tabular-nums font-semibold text-[#141C27] dark:text-[#F8FAFC]">
                    {formatMoney(ch.amount, unit, false)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    ) : null;

  const renderFooterBar = () =>
    invoice ? (
      <div className="px-3 sm:px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:py-3.5 border-t border-slate-200/70 dark:border-white/[0.10] bg-white/55 dark:bg-[#0B131E]/65 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <GlisseButton
            type="button"
            size="sm"
            variant="filled"
            tint="#0284c7"
            icon={<Printer className="w-3.5 h-3.5" />}
            onClick={() => {
              onClose();
              onPrint(invoice);
            }}
          >
            چاپ / طراحی
          </GlisseButton>
          {invoice.invoiceType === 'proforma' && invoice.status !== 'cancelled' && (
            <GlisseButton
              type="button"
              size="sm"
              variant="glass"
              tint="#059669"
              icon={<ArrowRightLeft className="w-3.5 h-3.5" />}
              onClick={() => {
                onConvertProforma(invoice.id);
                onClose();
              }}
            >
              تبدیل به فروش
            </GlisseButton>
          )}
          {invoice.invoiceType === 'sale' && invoice.status !== 'cancelled' && (
            <GlisseButton
              type="button"
              size="sm"
              variant="glass"
              tint="#4f46e5"
              icon={<FileEdit className="w-3.5 h-3.5" />}
              onClick={() => {
                onClose();
                onCorrective(invoice);
              }}
            >
              اصلاحی مودیان
            </GlisseButton>
          )}
        </div>
        {invoice.status !== 'cancelled' && (
          <GlisseButton
            type="button"
            size="sm"
            destructive
            icon={<Ban className="w-3.5 h-3.5" />}
            onClick={() => {
              onCancelInvoice(invoice);
              onClose();
            }}
          >
            ابطال فاکتور
          </GlisseButton>
        )}
      </div>
    ) : null;

  if (isMobile) {
    return (
      <Sheet
        open={Boolean(invoice)}
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
        snapPoints={[0.62, 0.94]}
        closeButton
        fullWidth
        title={invoice ? `${TYPE_LABELS[invoice.invoiceType]} · ${invoice.invoiceNumber}` : 'بازرسی فاکتور'}
        className="spatial-invoice-inspector no-print"
      >
        {invoice && (
          <div dir="rtl" className="flex flex-col h-full min-h-0 text-right">
            <div className="px-4 py-2.5 border-b border-slate-200/70 dark:border-white/[0.10] flex items-center justify-between gap-2 bg-white/50 dark:bg-[#0B131E]/60">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#141C27] dark:text-[#F8FAFC] truncate">
                  {invoice.partyName}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-[#94A3B8]">
                  <span
                    className={
                      invoice.status === 'cancelled'
                        ? 'text-rose-600 dark:text-[#FB7185] font-semibold'
                        : invoice.status === 'settled'
                          ? 'text-emerald-700 dark:text-[#34D399] font-semibold'
                          : 'text-amber-700 dark:text-amber-400 font-semibold'
                    }
                  >
                    {STATUS_LABELS[invoice.status]}
                  </span>
                  <span>·</span>
                  <span className="font-code">{toPersianDigits(invoice.date)}</span>
                </div>
              </div>
              {renderNavigationControls()}
            </div>
            {renderDrawerBody()}
            {renderFooterBar()}
          </div>
        )}
      </Sheet>
    );
  }

  return (
    <AnimatePresence>
      {invoice && (
        <motion.div
          key="invoice-inspector-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-[80] bg-[#0B131E]/70 backdrop-blur-md flex justify-end no-print"
        >
          <motion.aside
            role="dialog"
            aria-modal="true"
            key={`invoice-inspector-panel-${invoice.id}`}
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', stiffness: 420, damping: 38, mass: 0.9 }}
            onClick={(e) => e.stopPropagation()}
            aria-label="پنل بازرسی سریع فاکتور"
            style={{ width: `min(100vw, ${drawerWidth}px)` }}
            className="spatial-invoice-inspector-panel relative h-full glass-panel rounded-none border-y-0 border-l-0 border-r border-slate-300/70 dark:border-cyan-300/30 shadow-[0_24px_64px_rgba(0,0,0,0.55)] flex flex-col overflow-hidden"
          >
            {/* Drag-to-resize inner edge handle (double-click resets to default 576px) */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="تغییر عرض پنل بازرسی فاکتور"
              title="بکشید برای تغییر عرض پنل جزئیات · دوبار کلیک برای بازنشانی"
              data-resizing={isResizingDrawer ? 'true' : undefined}
              onMouseDown={handleDrawerResizeStart}
              onDoubleClick={handleResetDrawerWidth}
              className="hidden sm:block apex-pane-resizer absolute top-0 bottom-0 right-0 z-30"
            />
            {/* Header */}
            <div className="px-3 sm:px-5 pt-[calc(0.75rem+env(safe-area-inset-top))] sm:pt-4 pb-3 sm:pb-4 border-b border-slate-200/70 dark:border-white/[0.10] flex items-start justify-between gap-3 bg-white/55 dark:bg-[#0B131E]/65">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-[#94A3B8]">
                  <span>{TYPE_LABELS[invoice.invoiceType]}</span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      invoice.status === 'cancelled'
                        ? 'text-rose-600 dark:text-[#FB7185] font-semibold'
                        : invoice.status === 'settled'
                          ? 'text-emerald-700 dark:text-[#34D399] font-semibold'
                          : 'text-amber-700 dark:text-amber-400 font-semibold'
                    }
                  >
                    {STATUS_LABELS[invoice.status]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-code">{toPersianDigits(invoice.date)}</span>
                </div>
                <h2 className="text-base font-bold text-[#141C27] dark:text-[#F8FAFC] mt-1 flex items-center gap-2">
                  <span className="font-code text-[#00668A] dark:text-[#67E8F9]">{invoice.invoiceNumber}</span>
                  <span className="text-slate-400 dark:text-[#94A3B8] font-normal">—</span>
                  <span className="truncate">{invoice.partyName}</span>
                </h2>
                {invoice.taxSerial && (
                  <div className="text-[11px] font-code text-slate-500 dark:text-[#94A3B8] mt-0.5">
                    شناسه مالیاتی مودیان: {invoice.taxSerial}
                  </div>
                )}
              </div>
              {renderNavigationControls()}
            </div>

            {renderDrawerBody()}
            {renderFooterBar()}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
