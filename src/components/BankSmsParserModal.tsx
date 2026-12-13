import React, { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, MessageSquareText, Sparkles } from 'lucide-react';
import { Button as GlisseButton, Input, Modal, RadioGroup } from 'glisse';
import { useAccounting } from '../context/AccountingContext';
import {
  parseIranianBankSms,
  SAMPLE_BANK_SMS_PRESETS,
} from '../lib/bankSmsParser';
import { formatMoney, toPersianDigits } from '../shared/format';
import { MoneyInput } from './ui/MoneyInput';

interface BankSmsParserModalProps {
  open: boolean;
  onClose: () => void;
}

export const BankSmsParserModal: React.FC<BankSmsParserModalProps> = ({ open, onClose }) => {
  const { accounts, parties, profile, recordQuickTreasury, showToast } = useAccounting();
  const unit = profile.currencyUnit;

  const bankAndCashAccounts = useMemo(
    () =>
      accounts.filter(
        (a) =>
          (a.code.startsWith('101') || a.code.startsWith('102')) &&
          (a.level === 'moein' || a.level === 'tafsili')
      ),
    [accounts]
  );

  const [smsText, setSmsText] = useState('');
  const [direction, setDirection] = useState<'receive' | 'pay'>('receive');
  const [amountIrr, setAmountIrr] = useState(0);
  const [date, setDate] = useState('');
  const [accountCode, setAccountCode] = useState(bankAndCashAccounts[0]?.code || '10201');
  const [partyId, setPartyId] = useState(parties[0]?.id || '');
  const [description, setDescription] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const parsed = useMemo(() => (smsText.trim() ? parseIranianBankSms(smsText) : null), [smsText]);

  const applySmsText = (text: string) => {
    setSmsText(text);
    if (!text.trim()) return;
    const res = parseIranianBankSms(text);
    setDirection(res.direction);
    setAmountIrr(res.amountIrr);
    setDate(res.date);
    setDescription(res.suggestedDescription);

    // Try matching bank account by bank name keyword
    const bankKeyword = res.bankName.replace('بانک ', '').trim();
    const matchedAcct = bankAndCashAccounts.find((a) => a.title.includes(bankKeyword));
    if (matchedAcct) {
      setAccountCode(matchedAcct.code);
    }

    // Try matching party name if counterparty hint exists
    if (res.counterpartyHint) {
      const words = res.counterpartyHint.split(/\s+/).filter((w) => w.length >= 3);
      const matchedParty = parties.find((p) =>
        words.some((w) => p.name.includes(w))
      );
      if (matchedParty) {
        setPartyId(matchedParty.id);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (amountIrr <= 0) {
      showToast('مبلغ تراکنش بانکی باید بزرگ‌تر از صفر باشد.');
      return;
    }
    if (!accountCode || !partyId) {
      showToast('حساب بانکی و طرف‌حساب را انتخاب کنید.');
      return;
    }
    setIsSaving(true);
    try {
      await recordQuickTreasury({
        direction: direction === 'receive' ? 'receipt' : 'payment',
        accountCode,
        partyId,
        amount: amountIrr,
        date: date || parsed?.date || '',
        description: description.trim() || parsed?.suggestedDescription || 'تراکنش از پیامک بانکی',
      });
      setSmsText('');
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isSaving) onClose();
      }}
      size="sm"
      closeButton
      aria-label="تبدیل هوشمند پیامک بانکی به سند خزانه‌داری"
      className="w-[calc(100vw-1rem)] sm:w-[min(95vw,672px)] max-h-[calc(100dvh-1rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto overscroll-y-contain touch-pan-y no-print text-right"
      title={
        <div className="flex items-center gap-2 min-w-0 text-right" dir="rtl">
          <MessageSquareText className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
          <span className="truncate font-bold">
            تبدیل هوشمند پیامک بانکی به سند دریافت / پرداخت
          </span>
        </div>
      }
      footer={
        <>
          <GlisseButton
            size="sm"
            variant="glass"
            disabled={isSaving}
            onClick={onClose}
          >
            انصراف
          </GlisseButton>
          <GlisseButton
            type="submit"
            form="bank-sms-parser-form"
            size="sm"
            variant="filled"
            tint="#0f766e"
            loading={isSaving}
            disabled={isSaving || amountIrr <= 0}
            icon={<CheckCircle2 />}
          >
            {isSaving ? 'در حال ثبت...' : 'ثبت سند دریافت / پرداخت'}
          </GlisseButton>
        </>
      }
    >
        <form
          id="bank-sms-parser-form"
          dir="rtl"
          onSubmit={handleSubmit}
          className="space-y-4 text-xs text-right"
        >
          {/* Quick sample presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-500">نمونه آماده:</span>
            {SAMPLE_BANK_SMS_PRESETS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => applySmsText(sample.sms)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-teal-500 text-[11px] font-medium cursor-pointer"
              >
                {sample.label}
              </button>
            ))}
          </div>

          {/* SMS Paste Area */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              متن پیامک بانکی (Copy / Paste)
            </label>
            <textarea
              rows={4}
              value={smsText}
              onChange={(e) => applySmsText(e.target.value)}
              placeholder="متن کامل پیامک واریز یا برداشت بانکی را اینجا جای‌گذاری کنید..."
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950 text-slate-900 dark:text-white leading-6 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          {/* Live Extraction Summary */}
          {parsed && (
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-2 text-slate-700 dark:text-slate-300">
                <Sparkles className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                <span>بانک تشخیص‌داده‌شده: <strong>{parsed.bankName}</strong></span>
                <span aria-hidden="true">·</span>
                <span>
                  واحد پیامک: <strong>{parsed.detectedUnit === 'IRT' ? 'تومان (تبدیل به ریال)' : 'ریال'}</strong>
                </span>
                {parsed.trackingCode && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-code">پیگیری: {toPersianDigits(parsed.trackingCode)}</span>
                  </>
                )}
              </div>
              {parsed.remainingBalanceIrr !== undefined && (
                <span className="font-code tabular-nums text-slate-500">
                  مانده پیامک: {formatMoney(parsed.remainingBalanceIrr, unit)}
                </span>
              )}
            </div>
          )}

          {/* Editable Accounting Entry Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1.5">نوع عملیات خزانه</label>
              <RadioGroup
                orientation="horizontal"
                aria-label="نوع عملیات خزانه"
                value={direction}
                onValueChange={(nextVal) => setDirection(nextVal as 'receive' | 'pay')}
                items={[
                  {
                    value: 'receive',
                    label: (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                        <span>دریافت (واریز)</span>
                      </span>
                    ),
                  },
                  {
                    value: 'pay',
                    label: (
                      <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-400 font-semibold">
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        <span>پرداخت (برداشت)</span>
                      </span>
                    ),
                  },
                ]}
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-500 mb-1">مبلغ تراکنش (ریال)</label>
              <MoneyInput
                value={amountIrr}
                onValueChange={(n) => setAmountIrr(Math.max(0, Math.round(n)))}
                unitLabel="ریال"
                placeholder="مبلغ استخراج‌شده"
                className="py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-500 mb-1">حساب بانک / صندوق</label>
              <select
                value={accountCode}
                onChange={(e) => setAccountCode(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {bankAndCashAccounts.map((a) => (
                  <option key={a.id} value={a.code}>
                    {toPersianDigits(a.code)} — {a.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-slate-500 mb-1">طرف‌حساب مقابل</label>
              <select
                value={partyId}
                onChange={(e) => setPartyId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({toPersianDigits(p.code)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-slate-500 mb-1">تاریخ سند (شمسی)</label>
              <Input
                size="sm"
                clearable
                value={date}
                onValueChange={setDate}
                aria-label="تاریخ سند شمسی"
                placeholder="1404/11/28"
                className="w-full font-code"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-500 mb-1">شرح سند حسابداری</label>
              <Input
                size="sm"
                clearable
                value={description}
                onValueChange={setDescription}
                aria-label="شرح سند حسابداری"
                placeholder="شرح سند واریز یا برداشت..."
                className="w-full"
              />
            </div>
          </div>
        </form>
    </Modal>
  );
};
