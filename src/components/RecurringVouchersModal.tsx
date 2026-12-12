import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Plus,
  Repeat,
  Trash2,
} from 'lucide-react';
import { Button as GlisseButton, Checkbox, Input, Modal } from 'glisse';
import { useAccounting } from '../context/AccountingContext';
import {
  dayIndexToShamsi,
  formatMoney,
  getTodayShamsi,
  shamsiToDayIndex,
  toPersianDigits,
} from '../shared/format';
import { MoneyInput } from './ui/MoneyInput';

export type RecurrenceFrequency = 'weekly' | 'monthly' | 'quarterly';

export interface RecurringVoucherRule {
  id: string;
  title: string;
  frequency: RecurrenceFrequency;
  debitAccountCode: string;
  creditAccountCode: string;
  amount: number; // IRR
  descriptionTemplate: string;
  nextDueDate: string; // Shamsi YYYY/MM/DD
  lastPostedDate?: string;
  postAsPermanent: boolean;
  active: boolean;
}

const STORAGE_KEY = 'holoo_recurring_vouchers_v1';

const FREQ_LABELS: Record<RecurrenceFrequency, string> = {
  weekly: 'هفتگی (۷ روزه)',
  monthly: 'ماهانه (۳۰ روزه)',
  quarterly: 'فصلی (۹۰ روزه)',
};

const FREQ_DAYS: Record<RecurrenceFrequency, number> = {
  weekly: 7,
  monthly: 30,
  quarterly: 90,
};

export function loadRecurringVoucherRules(): RecurringVoucherRule[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as RecurringVoucherRule[];
  } catch {
    return [];
  }
}

function saveRecurringVoucherRules(rules: RecurringVoucherRule[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rules));
  } catch {
    // Ignore storage quota issues
  }
}

export function countDueRecurringVouchers(): number {
  const todayIdx = shamsiToDayIndex(getTodayShamsi());
  return loadRecurringVoucherRules().filter(
    (r) => r.active && shamsiToDayIndex(r.nextDueDate) <= todayIdx
  ).length;
}

interface RecurringVouchersModalProps {
  open: boolean;
  onClose: () => void;
  onPosted?: () => void;
}

export const RecurringVouchersModal: React.FC<RecurringVouchersModalProps> = ({
  open,
  onClose,
  onPosted,
}) => {
  const { accounts, profile, createVoucher, showToast } = useAccounting();
  const [rules, setRules] = useState<RecurringVoucherRule[]>(() => loadRecurringVoucherRules());
  const [showAddForm, setShowAddForm] = useState(false);
  const [postingId, setPostingId] = useState<string | null>(null);

  const leafAccounts = useMemo(
    () =>
      accounts
        .filter((a) => (a.level === 'moein' || a.level === 'tafsili') && a.active !== false)
        .sort((a, b) => a.code.localeCompare(b.code)),
    [accounts]
  );

  const accountMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const acc of accounts) {
      map.set(acc.code, acc.title);
    }
    return map;
  }, [accounts]);

  const defaultExpenseCode = useMemo(
    () =>
      leafAccounts.find((a) => a.category === 'expense')?.code ||
      leafAccounts[0]?.code ||
      '70201',
    [leafAccounts]
  );
  const defaultBankCode = useMemo(
    () =>
      leafAccounts.find((a) => a.code.startsWith('102'))?.code ||
      leafAccounts.find((a) => a.code.startsWith('101'))?.code ||
      leafAccounts[0]?.code ||
      '10201',
    [leafAccounts]
  );

  // Add form state
  const [title, setTitle] = useState('');
  const [frequency, setFrequency] = useState<RecurrenceFrequency>('monthly');
  const [debitCode, setDebitCode] = useState(defaultExpenseCode);
  const [creditCode, setCreditCode] = useState(defaultBankCode);
  const [amount, setAmount] = useState(0);
  const [nextDueDate, setNextDueDate] = useState(getTodayShamsi());
  const [descriptionTemplate, setDescriptionTemplate] = useState('');
  const [postAsPermanent, setPostAsPermanent] = useState(false);

  const todayShamsi = getTodayShamsi();
  const todayIdx = shamsiToDayIndex(todayShamsi);

  const updateRules = (next: RecurringVoucherRule[]) => {
    setRules(next);
    saveRecurringVoucherRules(next);
  };

  const resolveAccount = (preferredCode: string, fallbackCode: string) => {
    if (accountMap.has(preferredCode)) {
      return { code: preferredCode, title: accountMap.get(preferredCode) || preferredCode };
    }
    return {
      code: fallbackCode,
      title: accountMap.get(fallbackCode) || fallbackCode,
    };
  };

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle || amount <= 0 || debitCode === creditCode) {
      showToast('عنوان، مبلغ معتبر و دو حساب متفاوت بدهکار و بستانکار الزامی است.');
      return;
    }
    const newRule: RecurringVoucherRule = {
      id: `rec-${Date.now()}`,
      title: cleanTitle,
      frequency,
      debitAccountCode: debitCode,
      creditAccountCode: creditCode,
      amount: Math.round(amount),
      descriptionTemplate: descriptionTemplate.trim() || cleanTitle,
      nextDueDate: nextDueDate.trim() || todayShamsi,
      postAsPermanent,
      active: true,
    };
    updateRules([newRule, ...rules]);
    setTitle('');
    setAmount(0);
    setDescriptionTemplate('');
    setShowAddForm(false);
    showToast(`الگوی سند تکرارشونده «${cleanTitle}» ذخیره شد.`);
  };

  const handleDeleteRule = (id: string) => {
    updateRules(rules.filter((r) => r.id !== id));
    showToast('الگوی سند تکرارشونده حذف شد.');
  };

  const handlePostRule = async (rule: RecurringVoucherRule) => {
    setPostingId(rule.id);
    try {
      const debitAcc = resolveAccount(rule.debitAccountCode, defaultExpenseCode);
      const creditAcc = resolveAccount(rule.creditAccountCode, defaultBankCode);
      const voucherDesc = `${rule.descriptionTemplate} (دوره ${rule.nextDueDate})`;

      await createVoucher({
        date: todayShamsi,
        description: voucherDesc,
        voucherType: 'general',
        status: rule.postAsPermanent ? 'permanent' : 'draft',
        allowDuplicate: true,
        lines: [
          {
            accountCode: debitAcc.code,
            accountTitle: debitAcc.title,
            description: voucherDesc,
            debit: rule.amount,
            credit: 0,
          },
          {
            accountCode: creditAcc.code,
            accountTitle: creditAcc.title,
            description: voucherDesc,
            debit: 0,
            credit: rule.amount,
          },
        ],
      });

      const currentDueIdx = shamsiToDayIndex(rule.nextDueDate);
      const baseIdx = Math.max(todayIdx, currentDueIdx);
      const nextDate = dayIndexToShamsi(baseIdx + FREQ_DAYS[rule.frequency]);

      updateRules(
        rules.map((r) =>
          r.id === rule.id
            ? { ...r, lastPostedDate: todayShamsi, nextDueDate: nextDate }
            : r
        )
      );
      showToast(`سند «${rule.title}» ثبت شد · سررسید بعدی: ${toPersianDigits(nextDate)}`);
      onPosted?.();
    } finally {
      setPostingId(null);
    }
  };

  const dueCount = useMemo(
    () => rules.filter((r) => r.active && shamsiToDayIndex(r.nextDueDate) <= todayIdx).length,
    [rules, todayIdx]
  );

  return (
    <Modal
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      size="sm"
      closeButton
      aria-label="زمان‌بندی اسناد تکرارشونده"
      className="w-[min(95vw,768px)] max-h-[88vh] no-print text-right"
      title={
        <div className="flex items-center gap-2 min-w-0 text-right" dir="rtl">
          <Repeat className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <span className="truncate font-bold">
            زمان‌بندی اسناد تکرارشونده ({toPersianDigits(dueCount)} آماده صدور ·{' '}
            {toPersianDigits(rules.length)} الگو)
          </span>
        </div>
      }
      action={
        <GlisseButton
          size="sm"
          variant="filled"
          tint="#4f46e5"
          icon={<Plus />}
          onClick={() => setShowAddForm((prev) => !prev)}
        >
          {showAddForm ? 'بستن فرم' : 'الگوی جدید'}
        </GlisseButton>
      }
    >
      <div
        dir="rtl"
        className="space-y-4 text-right max-h-[70dvh] overflow-y-auto overscroll-y-contain pr-0.5"
      >
              {showAddForm && (
                <form
                  onSubmit={handleCreateRule}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        عنوان الگوی تکرارشونده
                      </label>
                      <Input
                        size="sm"
                        required
                        clearable
                        value={title}
                        onValueChange={setTitle}
                        aria-label="عنوان الگوی تکرارشونده"
                        placeholder="مثلاً: اجاره ماهیانه انبار شماره ۲"
                        className="w-full"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        دوره تکرار
                      </label>
                      <select
                        value={frequency}
                        onChange={(e) => setFrequency(e.target.value as RecurrenceFrequency)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      >
                        <option value="weekly">هفتگی (۷ روزه)</option>
                        <option value="monthly">ماهانه (۳۰ روزه)</option>
                        <option value="quarterly">فصلی (۹۰ روزه)</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        سرفصل بدهکار (هزینه / دارایی)
                      </label>
                      <select
                        value={debitCode}
                        onChange={(e) => setDebitCode(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      >
                        {leafAccounts.map((acc) => (
                          <option key={acc.id} value={acc.code}>
                            {toPersianDigits(acc.code)} — {acc.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        سرفصل بستانکار (بانک / صندوق / پرداختنی)
                      </label>
                      <select
                        value={creditCode}
                        onChange={(e) => setCreditCode(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      >
                        {leafAccounts.map((acc) => (
                          <option key={acc.id} value={acc.code}>
                            {toPersianDigits(acc.code)} — {acc.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        مبلغ سند (ریال)
                      </label>
                      <MoneyInput
                        value={amount}
                        onValueChange={setAmount}
                        placeholder="مثلاً: 150000000"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-code tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        سررسید بعدی (شمسی)
                      </label>
                      <Input
                        size="sm"
                        clearable
                        value={nextDueDate}
                        onValueChange={setNextDueDate}
                        aria-label="سررسید بعدی شمسی"
                        placeholder="1405/01/01"
                        className="w-full font-code tabular-nums"
                      />
                    </div>
                    <div className="flex items-end pb-1">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                        <Checkbox
                          checked={postAsPermanent}
                          onCheckedChange={setPostAsPermanent}
                        />
                        <span>ثبت مستقیم به‌صورت قطعی</span>
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      شرح پیش‌فرض سند
                    </label>
                    <Input
                      size="sm"
                      clearable
                      value={descriptionTemplate}
                      onValueChange={setDescriptionTemplate}
                      aria-label="شرح پیش‌فرض سند"
                      placeholder="شرحی که در سند حسابداری درج می‌شود..."
                      className="w-full"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <GlisseButton
                      size="sm"
                      variant="glass"
                      onClick={() => setShowAddForm(false)}
                    >
                      انصراف
                    </GlisseButton>
                    <GlisseButton
                      type="submit"
                      size="sm"
                      variant="filled"
                      tint="#4f46e5"
                    >
                      ذخیره الگو
                    </GlisseButton>
                  </div>
                </form>
              )}

              {rules.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  هنوز الگوی سند تکرارشونده‌ای ثبت نشده است. با دکمه «الگوی جدید» اولین زمان‌بندی خود را بسازید.
                </div>
              ) : (
                <div className="divide-y divide-slate-200/80 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  {rules.map((rule) => {
                    const dueDiff = shamsiToDayIndex(rule.nextDueDate) - todayIdx;
                    const isDue = dueDiff <= 0;
                    const debitAcc = resolveAccount(rule.debitAccountCode, defaultExpenseCode);
                    const creditAcc = resolveAccount(rule.creditAccountCode, defaultBankCode);

                    return (
                      <div
                        key={rule.id}
                        className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                          isDue
                            ? 'bg-amber-50/45 dark:bg-amber-950/15'
                            : 'bg-white dark:bg-slate-900'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                              {rule.title}
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              · {FREQ_LABELS[rule.frequency]}
                            </span>
                            {isDue ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {dueDiff === 0
                                    ? 'سررسید امروز'
                                    : `${toPersianDigits(Math.abs(dueDiff))} روز معوق`}
                                </span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 font-code tabular-nums">
                                <Clock className="w-3 h-3 shrink-0" />
                                <span>
                                  سررسید: {toPersianDigits(rule.nextDueDate)} ({toPersianDigits(dueDiff)} روز دیگر)
                                </span>
                              </span>
                            )}
                          </div>

                          <div className="text-[11px] text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>
                              بدهکار:{' '}
                              <span className="font-code text-slate-700 dark:text-slate-300">
                                {toPersianDigits(debitAcc.code)}
                              </span>{' '}
                              {debitAcc.title}
                            </span>
                            <span>·</span>
                            <span>
                              بستانکار:{' '}
                              <span className="font-code text-slate-700 dark:text-slate-300">
                                {toPersianDigits(creditAcc.code)}
                              </span>{' '}
                              {creditAcc.title}
                            </span>
                            {rule.lastPostedDate && (
                              <>
                                <span>·</span>
                                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>آخرین ثبت: {toPersianDigits(rule.lastPostedDate)}</span>
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                          <div className="text-left font-code tabular-nums">
                            <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                              {formatMoney(rule.amount, profile.currencyUnit)}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                              {rule.postAsPermanent ? 'ثبت قطعی' : 'ثبت پیش‌نویس'}
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={postingId === rule.id}
                            onClick={() => void handlePostRule(rule)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                              isDue
                                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                                : 'bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700 text-white'
                            }`}
                          >
                            {postingId === rule.id ? 'در حال ثبت...' : 'ثبت سند دوره'}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteRule(rule.id)}
                            title="حذف الگوی تکرارشونده"
                            aria-label={`حذف ${rule.title}`}
                            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
      </div>
    </Modal>
  );
};
