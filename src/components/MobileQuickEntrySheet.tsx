import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Package,
  Receipt,
  UserCheck,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { useAccounting } from '../context/AccountingContext';
import {
  formatMoney,
  getTodayShamsi,
  normalizeDigitsToAscii,
  toPersianDigits,
} from '../shared/format';
import {
  MODAL_BACKDROP_TRANSITION,
  MODAL_BOTTOM_SHEET_ANIMATE,
  MODAL_BOTTOM_SHEET_EXIT,
  MODAL_BOTTOM_SHEET_INITIAL,
  MODAL_SHEET_SPRING_TRANSITION,
} from '../lib/modalMotion';
import { addIrr, mulQtyByIrr, percentOfIrr, toExactIrr } from '../shared/moneyMath';
import {
  ACCOUNTING_LABOUR_STEPS,
  shouldDismissOnFling,
} from '../lib/uxMotionPrinciples';
import { AnimatedMetricValue } from './ui/AnimatedMetricValue';
import { MoneyInput } from './ui/MoneyInput';
import { SearchableSelectModal } from './ui/SearchableSelectModal';
import { MorphActionButton } from './ui/UxPhysicsPrimitives';
import {
  PeakEndCompletionCard,
  ProgressiveDisclosurePanel,
  TeslerAutoDefaultsStrip,
} from './ui/DesignLawsPrimitives';

interface MobileQuickEntrySheetProps {
  isOpen: boolean;
  onClose: () => void;
  defaultMode?: 'sale_invoice' | 'treasury';
}

export const MobileQuickEntrySheet: React.FC<MobileQuickEntrySheetProps> = ({
  isOpen,
  onClose,
  defaultMode = 'sale_invoice',
}) => {
  const {
    profile,
    parties,
    products,
    accounts,
    invoices,
    createInvoice,
    recordQuickTreasury,
    showToast,
  } = useAccounting();

  const unit = profile.currencyUnit;
  const [mode, setMode] = useState<'sale_invoice' | 'treasury'>(defaultMode);

  // Shared Step 1: Party
  const [selectedPartyId, setSelectedPartyId] = useState<string>('');

  // Sale Invoice Mode (Step 2 & Step 3)
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [quantityKg, setQuantityKg] = useState<string>('100');
  const [customUnitPrice, setCustomUnitPrice] = useState<number>(0);
  const [settlementType, setSettlementType] = useState<'credit' | 'bank' | 'cash'>('credit');

  // Treasury Quick Mode (Step 2 & Step 3)
  const [treasuryDirection, setTreasuryDirection] = useState<'receipt' | 'payment'>('receipt');
  const [treasuryAccountCode, setTreasuryAccountCode] = useState<string>('10201');
  const [treasuryAmount, setTreasuryAmount] = useState<number>(0);
  const [treasuryNote, setTreasuryNote] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [isPartyModalOpen, setIsPartyModalOpen] = useState(false);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  // Law 20 (Peak-End Rule): Hold the completion summary to render the celebratory completion card
  const [completedSummary, setCompletedSummary] = useState<{
    title: string;
    amountIrr: number;
    counterpartyLabel: string;
    referenceText: string;
  } | null>(null);

  const activeParty = useMemo(
    () => parties.find((p) => p.id === selectedPartyId) || parties[0] || null,
    [parties, selectedPartyId]
  );

  const activeProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || products[0] || null,
    [products, selectedProductId]
  );

  const liquidAccounts = useMemo(
    () =>
      accounts.filter(
        (a) =>
          (a.level === 'moein' || a.level === 'tafsili') &&
          (a.code.startsWith('101') || a.code.startsWith('102')) &&
          a.active !== false
      ),
    [accounts]
  );

  const effectiveUnitPrice =
    customUnitPrice > 0 ? customUnitPrice : activeProduct?.sellPrice || 0;
  const parsedQty = Math.max(0, Number(normalizeDigitsToAscii(quantityKg)) || 0);
  const subtotal =
    parsedQty > 0 && effectiveUnitPrice > 0
      ? mulQtyByIrr(parsedQty, toExactIrr(effectiveUnitPrice))
      : 0;
  const vatRate =
    profile.statutoryParamsByYear?.[profile.fiscalYear]?.vatRate ?? 0.1;
  const vatAmount =
    activeProduct?.vatExempt || subtotal <= 0
      ? 0
      : percentOfIrr(subtotal, vatRate, true);
  const grandTotal = addIrr(subtotal, vatAmount);

  useEffect(() => {
    if (!isOpen) {
      setCompletedSummary(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isPartyModalOpen && !isProductModalOpen && !isAccountModalOpen) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isPartyModalOpen, isProductModalOpen, isAccountModalOpen, onClose]);

  const handleQuickInvoiceSubmit = async () => {
    if (!activeParty) {
      showToast('لطفاً ابتدا یک طرف‌حساب ثبت یا انتخاب کنید.', 'warning');
      return;
    }
    if (!activeProduct) {
      showToast('لطفاً ابتدا یک کالا انتخاب کنید.', 'warning');
      return;
    }
    if (parsedQty <= 0 || effectiveUnitPrice <= 0) {
      showToast('مقدار و قیمت واحد کالا باید بزرگ‌تر از صفر باشد.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      const nextNum = `QF-${140500 + invoices.length + 1}`;
      await createInvoice({
        invoiceNumber: nextNum,
        invoiceType: 'sale',
        date: getTodayShamsi(),
        partyId: activeParty.id,
        partyName: activeParty.name,
        warehouse: activeProduct.warehouse || 'انبار مرکزی نخ',
        subtotal,
        discount: 0,
        vatAmount,
        grandTotal,
        paidCash: settlementType === 'cash' ? grandTotal : 0,
        paidBank: settlementType === 'bank' ? grandTotal : 0,
        paidCheque: 0,
        creditAmount: settlementType === 'credit' ? grandTotal : 0,
        status: settlementType === 'credit' ? 'issued' : 'settled',
        items: [
          {
            productId: activeProduct.id,
            sku: activeProduct.sku,
            productName: activeProduct.name,
            unit: activeProduct.unit || 'کیلوگرم',
            quantity: parsedQty,
            unitPrice: effectiveUnitPrice,
            discount: 0,
            vatAmount,
            lineTotal: grandTotal,
          },
        ],
      });
      setCompletedSummary({
        title: 'فاکتور فروش و سند حسابداری با موفقیت ثبت شد',
        amountIrr: grandTotal,
        counterpartyLabel: `به نام ${activeParty.name}`,
        referenceText: `شماره فاکتور: ${toPersianDigits(nextNum)} · تاریخ: ${toPersianDigits(getTodayShamsi())}`,
      });
    } catch {
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickTreasurySubmit = async () => {
    if (!activeParty) {
      showToast('لطفاً طرف‌حساب را انتخاب کنید.', 'warning');
      return;
    }
    if (treasuryAmount <= 0) {
      showToast('لطفاً مبلغ دریافت یا پرداخت را وارد کنید.', 'warning');
      return;
    }
    const targetAccCode = treasuryAccountCode || liquidAccounts[0]?.code || '10201';
    const savedAmount = treasuryAmount;
    const savedDirection = treasuryDirection;
    setSubmitting(true);
    try {
      await recordQuickTreasury({
        direction: savedDirection,
        accountCode: targetAccCode,
        partyId: activeParty.id,
        amount: savedAmount,
        date: getTodayShamsi(),
        description:
          treasuryNote.trim() ||
          `${savedDirection === 'receipt' ? 'دریافت سریع موبایلی از' : 'پرداخت سریع موبایلی به'} ${activeParty.name}`,
      });
      setTreasuryAmount(0);
      setTreasuryNote('');
      setCompletedSummary({
        title:
          savedDirection === 'receipt'
            ? 'دریافت وجه با موفقیت ثبت شد'
            : 'پرداخت وجه با موفقیت ثبت شد',
        amountIrr: savedAmount,
        counterpartyLabel:
          savedDirection === 'receipt'
            ? `دریافت از ${activeParty.name}`
            : `پرداخت به ${activeParty.name}`,
        referenceText: `حساب معین: ${toPersianDigits(targetAccCode)} · تاریخ: ${toPersianDigits(getTodayShamsi())}`,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ثبت تراکنش خزانه.', 'error');
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="mobile-quick-entry-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={MODAL_BACKDROP_TRANSITION}
          onClick={onClose}
          className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="کشوی ثبت سریع موبایلی زیر ۱۵ ثانیه"
        >
          <motion.div
            key="mobile-quick-entry-sheet"
            initial={MODAL_BOTTOM_SHEET_INITIAL}
            animate={MODAL_BOTTOM_SHEET_ANIMATE}
            exit={MODAL_BOTTOM_SHEET_EXIT}
            transition={MODAL_SHEET_SPRING_TRANSITION}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.14, bottom: 0.55 }}
            onDragEnd={(_, info) => {
              if (shouldDismissOnFling(info, 'y', 1)) {
                onClose();
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className="apex-origin-aware w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col"
          >
            {/* Fling & Rubber-banding grab handle */}
            <div
              className="pt-2 pb-0.5 flex justify-center cursor-grab active:cursor-grabbing select-none bg-slate-50/80 dark:bg-slate-900/70"
              title="با یک حرکت سریع به پایین (Fling) بسته می‌شود"
            >
              <span className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>
            {/* Top bar */}
        <div className="px-4 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/80 dark:bg-slate-900/70">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white inline-flex items-center justify-center shrink-0">
              <Zap className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                ثبت سریع موبایلی (زیر ۱۵ ثانیه)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                ۳ گام تا صدور خودکار سند حسابداری دوبل
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن کشوی ثبت سریع"
            className="w-8 h-8 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {completedSummary ? (
          <div className="p-4 overflow-y-auto">
            <PeakEndCompletionCard
              title={completedSummary.title}
              amountIrr={completedSummary.amountIrr}
              unit={unit}
              counterpartyLabel={completedSummary.counterpartyLabel}
              referenceText={completedSummary.referenceText}
              onDone={() => {
                setCompletedSummary(null);
                onClose();
              }}
              onCreateAnother={() => setCompletedSummary(null)}
            />
          </div>
        ) : (
          <>
        {/* Mode Switcher with Principle 4: Shared Element Transition layoutId */}
        <div className="px-4 pt-3">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setMode('sale_invoice')}
              className={`relative z-10 min-h-[42px] inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                mode === 'sale_invoice'
                  ? 'text-[#2563EB] dark:text-blue-400'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {mode === 'sale_invoice' && (
                <motion.span
                  layoutId="quick-entry-mode-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 30 }}
                  className="absolute inset-0 rounded-xl bg-white dark:bg-slate-800 shadow-sm -z-10"
                />
              )}
              <Receipt className="w-3.5 h-3.5 shrink-0" />
              <span>فاکتور فروش سریع</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('treasury')}
              className={`relative z-10 min-h-[42px] inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                mode === 'treasury'
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {mode === 'treasury' && (
                <motion.span
                  layoutId="quick-entry-mode-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 30 }}
                  className="absolute inset-0 rounded-xl bg-white dark:bg-slate-800 shadow-sm -z-10"
                />
              )}
              <Wallet className="w-3.5 h-3.5 shrink-0" />
              <span>دریافت / پرداخت خزانه</span>
            </button>
          </div>
        </div>

        {/* Body Steps (Law 2: Law of Proximity — clear grouped regions with breathing space) */}
        <div className="p-4 space-y-4 overflow-y-auto text-xs">
          {/* Law 5: Tesler's Law — Auto-detected defaults shown calmly with emerald checkmarks */}
          <TeslerAutoDefaultsStrip
            items={[
              { label: 'تاریخ شمسی', value: toPersianDigits(getTodayShamsi()) },
              { label: 'واحد نمایش', value: unit === 'IRT' ? 'تومان' : 'ریال' },
              {
                label: mode === 'sale_invoice' ? 'انبار پیش‌فرض' : 'حساب خزانه',
                value:
                  mode === 'sale_invoice'
                    ? activeProduct?.warehouse || 'انبار مرکزی'
                    : liquidAccounts.find((a) => a.code === treasuryAccountCode)?.title || 'بانک مرکزی',
              },
            ]}
          />

          {/* Group 1 (Law of Proximity): Counterparty + Law 15 Parkinson One-Tap Frequent Parties */}
          <div className="apex-law-common-region p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                <UserCheck className="w-3.5 h-3.5 text-[#2563EB] dark:text-blue-400" />
                <span>گام ۱: طرف‌حساب</span>
              </span>
              {activeParty && (
                <span className="text-[10.5px] font-code text-slate-500">
                  کد {toPersianDigits(activeParty.code)}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsPartyModalOpen(true)}
              className="w-full min-h-[42px] flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-900 dark:text-white hover:border-[#2563EB] transition-colors cursor-pointer"
            >
              <span className="truncate">
                {activeParty
                  ? `${activeParty.name} (${activeParty.partyType === 'customer' ? 'مشتری' : activeParty.partyType === 'vendor' ? 'تأمین‌کننده' : 'دوطرفه'})`
                  : 'انتخاب طرف‌حساب...'}
              </span>
              <span className="text-[11px] text-[#2563EB] dark:text-blue-400 font-bold shrink-0">تغییر</span>
            </button>

            {parties.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {parties.slice(0, 3).map((p) => {
                  const selected = activeParty?.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedPartyId(p.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-blue-50 dark:bg-blue-950/60 border-[#2563EB] text-[#1D4ED8] dark:text-blue-300'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-300'
                      }`}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
            )}

            <SearchableSelectModal
              open={isPartyModalOpen}
              title="انتخاب طرف‌حساب"
              searchPlaceholder="جستجوی نام یا کد طرف‌حساب..."
              options={parties.map((p) => ({
                value: p.id,
                label: p.name,
                subtitle: `کد: ${toPersianDigits(p.code)} · ${p.partyType === 'customer' ? 'مشتری' : p.partyType === 'vendor' ? 'تأمین‌کننده' : 'سایر'}`,
              }))}
              selectedValue={activeParty?.id || ''}
              onSelect={(val) => setSelectedPartyId(val)}
              onClose={() => setIsPartyModalOpen(false)}
            />
          </div>

          {mode === 'sale_invoice' ? (
            <>
              {/* Group 2: Product & Quantity + Parkinson Quick Qty Chips */}
              <div className="apex-law-common-region p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                    <Package className="w-3.5 h-3.5 text-[#2563EB] dark:text-blue-400" />
                    <span>گام ۲: کالا و مقدار فروش</span>
                  </span>
                  {activeProduct && (
                    <span className="text-[10.5px] text-emerald-700 dark:text-emerald-400 font-semibold">
                      موجودی: {toPersianDigits(activeProduct.stock)} {activeProduct.unit}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setIsProductModalOpen(true)}
                  className="w-full min-h-[42px] flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-900 dark:text-white hover:border-[#2563EB] transition-colors cursor-pointer"
                >
                  <span className="truncate">
                    {activeProduct
                      ? `${activeProduct.name} — فی: ${formatMoney(activeProduct.sellPrice, unit)}`
                      : 'انتخاب کالا...'}
                  </span>
                  <span className="text-[11px] text-[#2563EB] dark:text-blue-400 font-bold shrink-0">تغییر</span>
                </button>

                <SearchableSelectModal
                  open={isProductModalOpen}
                  title="انتخاب کالا و خدمات"
                  searchPlaceholder="جستجوی نام کالا یا بارکد..."
                  options={products.map((pr) => ({
                    value: pr.id,
                    label: pr.name,
                    subtitle: `موجودی: ${toPersianDigits(pr.stock)} ${pr.unit} · فی: ${formatMoney(pr.sellPrice, unit)}`,
                  }))}
                  selectedValue={activeProduct?.id || ''}
                  onSelect={(val) => {
                    setSelectedProductId(val);
                    const prod = products.find((p) => p.id === val);
                    if (prod) setCustomUnitPrice(prod.sellPrice);
                  }}
                  onClose={() => setIsProductModalOpen(false)}
                />

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      مقدار ({activeProduct?.unit || 'کیلوگرم'})
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      dir="ltr"
                      value={quantityKg}
                      onChange={(e) => setQuantityKg(normalizeDigitsToAscii(e.target.value))}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-code font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      فی واحد (ریال)
                    </label>
                    <MoneyInput
                      value={effectiveUnitPrice}
                      onValueChange={(val) => setCustomUnitPrice(val)}
                      unitLabel="ریال"
                      className="py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>

                {/* Law 15: Parkinson's Law — One-tap quick quantity presets */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10.5px] text-slate-500">مقدار سریع:</span>
                  {['10', '50', '100', '250'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setQuantityKg(preset)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                        quantityKg === preset
                          ? 'bg-[#2563EB] border-[#2563EB] text-white'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-400'
                      }`}
                    >
                      {toPersianDigits(preset)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Group 3: Law 19 (Default Effect) — Highlighted pre-selected default settlement option */}
              <div className="apex-law-common-region p-3.5 space-y-2.5">
                <div className="font-bold text-slate-900 dark:text-white">
                  گام ۳: نحوه تسویه فاکتور
                </div>
                <div className="space-y-2">
                  {[
                    {
                      id: 'credit' as const,
                      label: 'نسیه (حساب مشتری)',
                      hint: 'پیش‌فرض · ثبت خودکار در دفتر معین مشتری',
                      isDefault: true,
                    },
                    {
                      id: 'bank' as const,
                      label: 'واریز بانکی / کارتخوان',
                      hint: 'تسویه آنی به حساب بانکی',
                      isDefault: false,
                    },
                    {
                      id: 'cash' as const,
                      label: 'نقدی صندوق',
                      hint: 'واریز مستقیم به صندوق نقدی',
                      isDefault: false,
                    },
                  ].map((opt) => {
                    const active = settlementType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSettlementType(opt.id)}
                        className={`w-full min-h-[44px] px-3 py-2.5 rounded-xl border flex items-center justify-between gap-2 text-right transition-all cursor-pointer ${
                          active
                            ? 'bg-blue-50/80 dark:bg-blue-950/40 border-[#2563EB] ring-1 ring-[#2563EB]/30'
                            : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                              active ? 'border-[#2563EB]' : 'border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {active && <span className="w-2 h-2 rounded-full bg-[#2563EB]" />}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-xs font-bold text-slate-900 dark:text-white">
                              {opt.label}
                            </span>
                            <span className="block text-[10.5px] text-slate-500 dark:text-slate-400">
                              {opt.hint}
                            </span>
                          </span>
                        </span>
                        {opt.isDefault && (
                          <span className="text-[10px] font-bold text-[#2563EB] dark:text-blue-400 shrink-0">
                            پیش‌فرض
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-slate-500">جمع کل قابل پرداخت (با مالیات):</span>
                  <span className="text-sm font-extrabold font-code tabular-nums text-[#2563EB] dark:text-blue-400">
                    <AnimatedMetricValue value={formatMoney(grandTotal, unit)} />
                  </span>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Treasury Step 2: Direction & Account & Amount + Parkinson Quick Amount Chips */}
              <div className="apex-law-common-region p-3.5 space-y-2.5">
                <div className="font-bold text-slate-900 dark:text-white">
                  گام ۲: نوع تراکنش و مبلغ
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTreasuryDirection('receipt')}
                    className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl font-bold border cursor-pointer ${
                      treasuryDirection === 'receipt'
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <ArrowDownLeft className="w-3.5 h-3.5" />
                    <span>دریافت وجه</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTreasuryDirection('payment')}
                    className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl font-bold border cursor-pointer ${
                      treasuryDirection === 'payment'
                        ? 'bg-rose-600 border-rose-600 text-white'
                        : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    <span>پرداخت وجه</span>
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    حساب بانک یا صندوق
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsAccountModalOpen(true)}
                    className="w-full min-h-[42px] flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-900 dark:text-white hover:border-[#2563EB] transition-colors cursor-pointer"
                  >
                    <span className="truncate">
                      {liquidAccounts.find((a) => a.code === treasuryAccountCode)?.title || treasuryAccountCode}
                    </span>
                    <span className="text-[11px] text-[#2563EB] dark:text-blue-400 font-bold shrink-0">تغییر</span>
                  </button>

                  <SearchableSelectModal
                    open={isAccountModalOpen}
                    title="انتخاب حساب بانک یا صندوق"
                    searchPlaceholder="جستجوی نام حساب یا کد معین..."
                    options={liquidAccounts.map((acc) => ({
                      value: acc.code,
                      label: acc.title,
                      subtitle: `کد معین: ${toPersianDigits(acc.code)}`,
                    }))}
                    selectedValue={treasuryAccountCode}
                    onSelect={(val) => setTreasuryAccountCode(val)}
                    onClose={() => setIsAccountModalOpen(false)}
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    مبلغ تراکنش (ریال)
                  </label>
                  <MoneyInput
                    value={treasuryAmount}
                    onValueChange={(n) => setTreasuryAmount(n)}
                    placeholder="مبلغ دریافت یا پرداخت..."
                    unitLabel="ریال"
                    className="py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>

                {/* Law 15: Parkinson's Law — One-tap quick amount chips */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10.5px] text-slate-500">مبلغ آماده:</span>
                  {[
                    { label: '۱ میلیون ت', irr: 10_000_000 },
                    { label: '۵ میلیون ت', irr: 50_000_000 },
                    { label: '۱۰ میلیون ت', irr: 100_000_000 },
                    { label: '۵۰ میلیون ت', irr: 500_000_000 },
                  ].map((chip) => (
                    <button
                      key={chip.irr}
                      type="button"
                      onClick={() => setTreasuryAmount(chip.irr)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                        treasuryAmount === chip.irr
                          ? 'bg-[#2563EB] border-[#2563EB] text-white'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-400'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>

                {/* Law 8: Progressive Disclosure — Hide optional notes behind "گزینه‌های بیشتر" */}
                <ProgressiveDisclosurePanel
                  label="گزینه‌های بیشتر (افزودن شرح دلخواه سند)"
                  openLabel="بستن شرح دلخواه"
                >
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      شرح کوتاه (اختیاری)
                    </label>
                    <input
                      value={treasuryNote}
                      onChange={(e) => setTreasuryNote(e.target.value)}
                      placeholder="بابت تسویه فاکتور / علی‌الحساب..."
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </ProgressiveDisclosurePanel>
              </div>
            </>
          )}
        </div>

        {/* Footer Submit with Morph, Labour Illusion, Interruptible Motion, Von Restorff & Fly-to-Target */}
        <div className="px-4 py-3 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            انصراف
          </button>
          <MorphActionButton
            disabled={submitting}
            loading={submitting}
            vonRestorff
            tone={mode === 'sale_invoice' ? 'indigo' : 'emerald'}
            label={
              mode === 'sale_invoice'
                ? 'ثبت فوری فاکتور و سند'
                : 'ثبت فوری دریافت / پرداخت'
            }
            loadingSteps={
              mode === 'sale_invoice'
                ? ACCOUNTING_LABOUR_STEPS.quick_invoice
                : ACCOUNTING_LABOUR_STEPS.quick_treasury
            }
            successLabel={
              mode === 'sale_invoice'
                ? 'فاکتور و سند دوبل ثبت شد ✓'
                : 'تراکنش خزانه ثبت شد ✓'
            }
            flyPayload={{
              label: mode === 'sale_invoice' ? 'فاکتور فروش جدید ثبت شد' : 'سند خزانه ثبت شد',
              sublabel: formatMoney(mode === 'sale_invoice' ? grandTotal : treasuryAmount, unit),
              tone: mode === 'sale_invoice' ? 'indigo' : 'emerald',
            }}
            onClick={
              mode === 'sale_invoice'
                ? handleQuickInvoiceSubmit
                : handleQuickTreasurySubmit
            }
          />
        </div>
          </>
        )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
