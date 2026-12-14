import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Circle,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { useAccounting } from '../context/AccountingContext';
import { useWorkspaceExtensions } from '../context/WorkspaceExtensionsContext';
import { diffShamsiDays } from '../lib/chequeAlerts';
import { getTodayShamsi, toPersianDigits } from '../shared/format';
import { ActiveModule } from '../types/accounting';
import { PrintPreviewModal } from './PrintPreviewModal';
import { Button as GlisseButton, Modal, Progress } from 'glisse';

interface MonthEndCloseModalProps {
  open: boolean;
  onClose: () => void;
  onNavigate?: (mod: ActiveModule, intent?: string) => void;
}

interface CloseCheckpoint {
  id: string;
  title: string;
  description: string;
  passed: boolean;
  issueCount: number;
  statusText: string;
  actionLabel: string;
  targetModule: ActiveModule;
  targetIntent?: string;
}

interface ManualReviewStep {
  id: string;
  label: string;
  hint: string;
}

const MANUAL_STEPS: ManualReviewStep[] = [
  {
    id: 'bank-reconcile',
    label: 'تطبیق صورتحساب بانکی (مغایرت‌گیری ماهانه)',
    hint: 'مانده بانک‌های سیستم با گردش واقعی حساب بانکی کنترل شده است.',
  },
  {
    id: 'depreciation-accrual',
    label: 'ثبت اسناد هزینه استهلاک، حقوق و هزینه‌های معوق ماه',
    hint: 'اسناد حقوق، بیمه، اجاره و استهلاک دوره در دفتر روزنامه ثبت شده‌اند.',
  },
  {
    id: 'backup-snapshot',
    label: 'تهیه نسخه پشتیبان کامل از اطلاعات پایان دوره',
    hint: 'پیش از قفل دوره مالی، یک نسخه پشتیبان محلی یا ابری ذخیره شده است.',
  },
];

export const MonthEndCloseModal: React.FC<MonthEndCloseModalProps> = ({
  open,
  onClose,
  onNavigate,
}) => {
  const { vouchers, invoices, products, cheques, balanceSheet, profile } = useAccounting();
  const { moadianLinks } = useWorkspaceExtensions();
  const [showAuditPack, setShowAuditPack] = useState(false);

  const storageKey = `holoo_month_end_signoff_${profile.fiscalYear}`;
  const [manualChecked, setManualChecked] = useState<Record<string, boolean>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const toggleManualStep = (stepId: string) => {
    const next = { ...manualChecked, [stepId]: !manualChecked[stepId] };
    setManualChecked(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const checkpoints = useMemo<CloseCheckpoint[]>(() => {
    const fyPrefix = profile.fiscalYear ? `${profile.fiscalYear}/` : '';
    const today = getTodayShamsi();

    let unbalanced = 0;
    let drafts = 0;
    for (const v of vouchers) {
      if (fyPrefix && v.date && !v.date.startsWith(fyPrefix)) continue;
      if (v.status === 'draft') drafts += 1;
      const sumD = v.lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
      const sumC = v.lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
      if (Math.abs(sumD - sumC) > 0 || v.lines.length < 2 || sumD <= 0) {
        unbalanced += 1;
      }
    }

    const negStock = products.filter((p) => Number(p.stock) < 0).length;

    let dueCheques = 0;
    for (const c of cheques) {
      if (c.status === 'cleared' || c.status === 'cancelled') continue;
      if (c.status === 'bounced') {
        dueCheques += 1;
        continue;
      }
      const diff = diffShamsiDays(c.dueDate, today);
      if (diff !== null && diff <= 0) {
        dueCheques += 1;
      }
    }

    let unsubmittedMoadian = 0;
    for (const inv of invoices) {
      if (inv.status === 'cancelled' || inv.invoiceType !== 'sale') continue;
      if (fyPrefix && inv.date && !inv.date.startsWith(fyPrefix)) continue;
      const link = moadianLinks[inv.id];
      if (!link || link.submissionStatus === 'not_submitted' || link.submissionStatus === 'ready') {
        unsubmittedMoadian += 1;
      }
    }

    return [
      {
        id: 'balanced-vouchers',
        title: 'کنترل تراز دوطرفه تمام اسناد حسابداری',
        description: 'تمام اسناد دوره مالی باید بدهکار و بستانکار مساوی و حداقل دو آرتیکل معتبر داشته باشند.',
        passed: unbalanced === 0,
        issueCount: unbalanced,
        statusText: unbalanced === 0 ? 'همه اسناد متوازن هستند' : `${toPersianDigits(unbalanced)} سند نامتوازن`,
        actionLabel: 'بررسی اسناد نامتوازن',
        targetModule: 'vouchers',
        targetIntent: 'filter-unbalanced',
      },
      {
        id: 'draft-vouchers',
        title: 'دائم‌سازی اسناد موقت کارتابل',
        description: 'پیش از بستن ماه یا تهیه گزارش رسمی، اسناد موقت باید کنترل و دائم‌سازی شوند.',
        passed: drafts === 0,
        issueCount: drafts,
        statusText: drafts === 0 ? 'سند موقتی باقی نمانده' : `${toPersianDigits(drafts)} سند موقت در انتظار`,
        actionLabel: 'باز کردن اسناد موقت',
        targetModule: 'vouchers',
        targetIntent: 'filter-draft',
      },
      {
        id: 'due-cheques',
        title: 'تعیین تکلیف چک‌های سررسیدگذشته و برگشتی',
        description: 'چک‌هایی که سررسید آن‌ها رسیده یا برگشت خورده‌اند باید پاس، واگذار یا اصلاح شوند.',
        passed: dueCheques === 0,
        issueCount: dueCheques,
        statusText: dueCheques === 0 ? 'چک معوقی وجود ندارد' : `${toPersianDigits(dueCheques)} چک نیازمند اقدام`,
        actionLabel: 'ورود به چک‌های نیازمند اقدام',
        targetModule: 'treasury',
        targetIntent: 'needs-action',
      },
      {
        id: 'negative-stock',
        title: 'رفع موجودی منفی انبار پیش از محاسبه بهای تمام‌شده',
        description: 'موجودی منفی کالاها باعث خطا در بهای تمام‌شده FIFO و سود ناخالص دوره می‌شود.',
        passed: negStock === 0,
        issueCount: negStock,
        statusText: negStock === 0 ? 'موجودی تمام کالاها سالم است' : `${toPersianDigits(negStock)} کالا با موجودی منفی`,
        actionLabel: 'اصلاح در انبارداری',
        targetModule: 'inventory',
      },
      {
        id: 'moadian-sales',
        title: 'ارسال فاکتورهای فروش رسمی به سامانه مودیان',
        description: 'فاکتورهای فروش ثبت‌شده دوره باید جهت تطابق مالیات ارزش افزوده به مودیان ارسال شوند.',
        passed: unsubmittedMoadian === 0,
        issueCount: unsubmittedMoadian,
        statusText:
          unsubmittedMoadian === 0
            ? 'همه فاکتورهای فروش ارسال شده‌اند'
            : `${toPersianDigits(unsubmittedMoadian)} فاکتور ارسال‌نشده`,
        actionLabel: 'مشاهده فاکتورها',
        targetModule: 'invoices',
        targetIntent: 'filter-needs-action',
      },
      {
        id: 'balance-sheet-eq',
        title: 'کنترل معادله اساسی ترازنامه (دارایی = بدهی + سرمایه)',
        description: 'اطمینان از تطابق کامل ترازنامه و عدم وجود اختلاف در مانده حساب‌های کل.',
        passed: balanceSheet.isBalanced,
        issueCount: balanceSheet.isBalanced ? 0 : 1,
        statusText: balanceSheet.isBalanced ? 'ترازنامه کاملاً متوازن است' : 'اختلاف در ترازنامه',
        actionLabel: 'مشاهده ترازنامه',
        targetModule: 'reports',
        targetIntent: 'balance',
      },
    ];
  }, [vouchers, invoices, products, cheques, balanceSheet.isBalanced, profile.fiscalYear, moadianLinks]);

  const totalItems = checkpoints.length + MANUAL_STEPS.length;
  const completedAuto = checkpoints.filter((c) => c.passed).length;
  const completedManual = MANUAL_STEPS.filter((s) => Boolean(manualChecked[s.id])).length;
  const completedTotal = completedAuto + completedManual;
  const progressPct = Math.round((completedTotal / totalItems) * 100);

  const handleGo = (mod: ActiveModule, intent?: string) => {
    onClose();
    onNavigate?.(mod, intent);
  };

  return (
    <>
      <Modal
        open={open}
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
        title={
          <div dir="rtl" className="flex items-center gap-2 text-right">
            <ClipboardCheck className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0" />
            <span className="truncate">
              چک‌لیست هوشمند بستن ماه و پایان دوره مالی {toPersianDigits(profile.fiscalYear)}
            </span>
          </div>
        }
        className="w-full max-w-2xl no-print"
        footer={
          <div
            dir="rtl"
            className="w-full flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <span className="text-slate-500 dark:text-slate-400">
              {completedAuto === checkpoints.length
                ? 'تمام کنترل‌های سیستمی با موفقیت پاس شدند.'
                : `${toPersianDigits(checkpoints.length - completedAuto)} مورد سیستمی پیش از بستن دوره نیاز به بررسی دارد.`}
            </span>
            <div className="flex items-center gap-2">
              <GlisseButton
                type="button"
                size="sm"
                variant="glass"
                tint="#4338ca"
                icon={<Printer className="w-3.5 h-3.5" />}
                onClick={() => {
                  onClose();
                  setShowAuditPack(true);
                }}
              >
                چاپ بسته حسابرسی
              </GlisseButton>
              <GlisseButton
                type="button"
                size="sm"
                variant="filled"
                tint="#0f172a"
                onClick={onClose}
              >
                بستن
              </GlisseButton>
            </div>
          </div>
        }
      >
        <div dir="rtl" className="space-y-5 text-right">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            پایش خودکار وضعیت دفاتر، اسناد، خزانه‌داری، انبار و مودیان پیش از قفل دوره مالی
          </p>

          {/* Readiness Progress Strip */}
          <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span>آمادگی بستن دوره مالی</span>
              </span>
              <span className="font-code tabular-nums font-bold text-slate-900 dark:text-white">
                {toPersianDigits(completedTotal)} از {toPersianDigits(totalItems)} ({toPersianDigits(progressPct)}٪)
              </span>
            </div>
            <Progress
              value={progressPct}
              max={100}
              aria-label="آمادگی بستن دوره مالی"
            />
          </div>

          {/* Auto Audited Checkpoints */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold text-slate-600 dark:text-slate-400">
              کنترل‌های سیستمی خودکار (زنده)
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {checkpoints.map((cp) => (
                <div
                  key={cp.id}
                  className="p-3.5 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    {cp.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        {cp.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {cp.description}
                      </div>
                      <div
                        className={`text-[11px] font-semibold mt-1 ${
                          cp.passed
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {cp.statusText}
                      </div>
                    </div>
                  </div>
                  {onNavigate && (
                    <GlisseButton
                      type="button"
                      size="sm"
                      variant={cp.passed ? 'glass' : 'filled'}
                      tint="#0f766e"
                      onClick={() => handleGo(cp.targetModule, cp.targetIntent)}
                    >
                      <span>{cp.actionLabel}</span>
                      <ArrowLeft className="w-3 h-3 mr-1" />
                    </GlisseButton>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Manual Accountant Sign-Off Steps */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold text-slate-600 dark:text-slate-400">
              تأییدیه‌های کنترل داخلی حسابدار (قابل تیک‌زدن)
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {MANUAL_STEPS.map((step) => {
                const checked = Boolean(manualChecked[step.id]);
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => toggleManualStep(step.id)}
                    className="w-full p-3.5 text-right bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/40 flex items-start gap-2.5 transition-colors cursor-pointer"
                  >
                    {checked ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div
                        className={`text-xs font-semibold ${
                          checked
                            ? 'line-through text-slate-500 dark:text-slate-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {step.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {step.hint}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </Modal>
      <PrintPreviewModal
        open={showAuditPack}
        onClose={() => setShowAuditPack(false)}
        initialMode="audit-pack"
      />
    </>
  );
};
