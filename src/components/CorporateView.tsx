import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Building2,
  CheckCircle2,
  Edit3,
  FileText,
  Lock,
  Plus,
  Printer,
  Trash2,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useAccounting } from '../context/AccountingContext';
import {
  calculateEmployeePayroll,
  calculateMonthlyDepreciation,
  computeCostCenterPnL,
} from '../lib/accountingEngine';
import { getStatutoryParamsForYear, validateStatutoryParams } from '../lib/iranStatutoryParams';
import { CostCenter, Employee, FixedAsset, IranFiscalYearStatutoryParams } from '../types/accounting';
import { formatMoney, toPersianDigits } from '../shared/format';
import { MoneyInput } from './ui/MoneyInput';
import { CostCenterBudgetVarianceStrip } from './CostCenterBudgetVarianceStrip';
import {
  Button as GlisseButton,
  Modal,
  Select,
  Stepper,
} from 'glisse';
import { ScrollableSegmentedStrip } from './ui/ScrollableSegmentedStrip';
import { AnimatedTabPanel } from './ui/AnimatedTabPanel';
import { AnimatePresence, motion } from 'framer-motion';
import {
  MODAL_BACKDROP_TRANSITION,
  MODAL_DIALOG_ANIMATE,
  MODAL_DIALOG_EXIT,
  MODAL_DIALOG_INITIAL,
  MODAL_SPRING_TRANSITION,
} from '../lib/modalMotion';

interface CorporateViewProps {
  initialIntent?: string;
  clearIntent?: () => void;
}

export const CorporateView: React.FC<CorporateViewProps> = ({ initialIntent, clearIntent }) => {
  const {
    employees,
    assets,
    costCenters,
    accounts,
    vouchers,
    incomeStatement,
    profile,
    addEmployee,
    updateEmployee,
    deleteEmployee,
    postMonthlyPayrollVoucher,
    paySalariesVoucher,
    addFixedAsset,
    updateFixedAsset,
    deleteFixedAsset,
    postDepreciationVoucher,
    addCostCenter,
    updateCostCenter,
    deleteCostCenter,
    runYearEndClosing,
    updateCompanyProfile,
    showToast,
  } = useAccounting();
  const unit = profile.currencyUnit;

  const [tab, setTab] = useState<'payroll' | 'assets' | 'costcenters' | 'closing'>('payroll');
  const [payrollMonth, setPayrollMonth] = useState('آبان ۱۴۰۵');
  const [depPeriod, setDepPeriod] = useState('آبان ۱۴۰۵');

  // Bank accounts for salary payment
  const bankAccounts = useMemo(
    () =>
      accounts
        .filter((a) => a.level === 'moein' && a.code.startsWith('102'))
        .sort((a, b) => a.code.localeCompare(b.code)),
    [accounts]
  );
  const [payBankCode, setPayBankCode] = useState(bankAccounts[0]?.code ?? '10201');
  const [showPaySalaryModal, setShowPaySalaryModal] = useState(false);

  // Payslip print modal
  const [payslipEmployeeId, setPayslipEmployeeId] = useState<string | null>(null);

  // New employee form (no pre-filled defaults)
  const [empName, setEmpName] = useState('');
  const [empDept, setEmpDept] = useState('');
  const [empBase, setEmpBase] = useState(0);
  const [empCostCenter, setEmpCostCenter] = useState(costCenters[0]?.id ?? '');

  // Edit employee modal
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);

  // New asset form (no pre-filled defaults)
  const [assetTitle, setAssetTitle] = useState('');
  const [assetCost, setAssetCost] = useState(0);
  const [assetLife, setAssetLife] = useState(0);

  // Edit asset modal
  const [editingAsset, setEditingAsset] = useState<FixedAsset | null>(null);

  // New cost center form (no pre-filled defaults)
  const [ccName, setCcName] = useState('');
  const [ccBudget, setCcBudget] = useState(0);

  // Edit cost center modal
  const [editingCC, setEditingCC] = useState<CostCenter | null>(null);
  const [isCorporateSubmitting, setIsCorporateSubmitting] = useState(false);

  useEffect(() => {
    if (!initialIntent) return;
    if (
      initialIntent === 'payroll' ||
      initialIntent === 'assets' ||
      initialIntent === 'costcenters' ||
      initialIntent === 'closing'
    ) {
      setTab(initialIntent);
    }
    clearIntent?.();
  }, [initialIntent, clearIntent]);

  useEffect(() => {
    if (!payslipEmployeeId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setPayslipEmployeeId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [payslipEmployeeId]);

  const activeStatutory = useMemo(
    () => getStatutoryParamsForYear(profile.fiscalYear, profile.statutoryParamsByYear),
    [profile.fiscalYear, profile.statutoryParamsByYear]
  );
  const [showStatutoryEditor, setShowStatutoryEditor] = useState(false);
  const [statutoryDraft, setStatutoryDraft] = useState<IranFiscalYearStatutoryParams>(activeStatutory);

  useEffect(() => {
    setStatutoryDraft(activeStatutory);
  }, [activeStatutory]);

  const payrollCalcs = useMemo(
    () =>
      employees
        .filter((e) => e.active)
        .map((emp) =>
          calculateEmployeePayroll(emp, profile.fiscalYear, profile.statutoryParamsByYear)
        ),
    [employees, profile.fiscalYear, profile.statutoryParamsByYear]
  );

  const payrollTotals = useMemo(
    () => ({
      gross: payrollCalcs.reduce((s, c) => s + c.grossPay, 0),
      empIns: payrollCalcs.reduce((s, c) => s + c.employeeInsurance, 0),
      erIns: payrollCalcs.reduce((s, c) => s + c.employerInsurance, 0),
      tax: payrollCalcs.reduce((s, c) => s + c.incomeTax, 0),
      net: payrollCalcs.reduce((s, c) => s + c.netPay, 0),
    }),
    [payrollCalcs]
  );

  const costCenterPnLs = useMemo(
    () => computeCostCenterPnL(costCenters, vouchers),
    [costCenters, vouchers]
  );

  const selectedPayslip = useMemo(
    () => payrollCalcs.find((p) => p.employee.id === payslipEmployeeId) ?? null,
    [payrollCalcs, payslipEmployeeId]
  );

  return (
    <div className="space-y-6 spatial-corporate-view" dir="rtl">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl font-bold text-[#141C27] dark:text-[#F8FAFC]">
            ماژول‌های شرکتی Billion (F8)
          </h1>
          <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-1">
            حقوق و دستمزد (فیش حقوقی، بیمه ۳۰٪ و پرداخت بانکی)، اموال و استهلاک، سود و زیان مراکز هزینه و بستن حساب پایان سال
          </p>
        </div>

        <ScrollableSegmentedStrip
          size="sm"
          tabWidth="142px"
          centerWhenFits={false}
          className="flex-1 min-w-0"
          aria-label="بخش‌های ماژول شرکتی"
          value={tab}
          onValueChange={(v) => setTab(v as typeof tab)}
          items={[
            { value: 'closing', label: <span dir="rtl">عملیات پایان سال</span> },
            { value: 'costcenters', label: <span dir="rtl">مراکز هزینه و پروژه‌ها</span> },
            { value: 'assets', label: <span dir="rtl">اموال و استهلاک</span> },
            { value: 'payroll', label: <span dir="rtl">حقوق و دستمزد</span> },
          ]}
        />
      </div>

      <AnimatedTabPanel
        tabKey={tab}
        tabOrder={['payroll', 'assets', 'costcenters', 'closing']}
        className="space-y-5"
      >
      {/* Payroll Tab */}
      {tab === 'payroll' && (
        <div className="space-y-5">
          <section aria-label="خلاصه حقوق و دستمزد" className="sm:hidden glass-panel active-card-glow rounded-[24px] border border-cyan-300/30 dark:border-cyan-300/25 p-4 flex flex-col gap-3 no-print">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="block text-[10px] font-bold text-[#00668A] dark:text-[#67E8F9]">حقوق و دستمزد {payrollMonth}</span>
                <h2 className="mt-1 text-xs font-semibold text-slate-600 dark:text-[#94A3B8]">{toPersianDigits(payrollCalcs.length)} نفر پرسنل فعال</h2>
              </div>
              <span className="shrink-0 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1 text-[9px] font-bold text-emerald-700 dark:text-emerald-300">محاسبه‌شده از اطلاعات پرسنل</span>
            </div>
            <div>
              <strong className="block text-[25px] leading-tight font-black tabular-nums text-[#141C27] dark:text-[#F8FAFC]">{formatMoney(payrollTotals.net, unit, false)}</strong>
              <span className="text-[10px] text-slate-500 dark:text-[#94A3B8]">جمع خالص پرداختی این دوره</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="glass-subcard rounded-xl p-2.5"><span className="block text-[9px] text-slate-500 dark:text-[#94A3B8]">ناخالص حقوق</span><strong className="block mt-1 text-xs font-bold tabular-nums">{formatMoney(payrollTotals.gross, unit, false)}</strong></div>
              <div className="glass-subcard rounded-xl p-2.5"><span className="block text-[9px] text-slate-500 dark:text-[#94A3B8]">بیمه و مالیات</span><strong className="block mt-1 text-xs font-bold tabular-nums">{formatMoney(payrollTotals.empIns + payrollTotals.erIns + payrollTotals.tax, unit, false)}</strong></div>
            </div>
            <button type="button" onClick={() => setShowPaySalaryModal(true)} className="min-h-[44px] w-full rounded-full bg-[#38BDF8] text-[#00354A] text-xs font-extrabold inline-flex items-center justify-center gap-1.5"><Banknote className="w-4 h-4" /> پرداخت حقوق از بانک</button>
          </section>
          <div className="flex flex-wrap items-center justify-between gap-3 glass-panel rounded-[22px] p-4 no-print">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <Users className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9]" />
              <span className="font-semibold text-[#141C27] dark:text-[#F8FAFC]">
                دوره لیست حقوق ماهانه:
              </span>
              <input
                value={payrollMonth}
                onChange={(e) => setPayrollMonth(e.target.value)}
                className="w-full sm:w-36 min-w-0 min-h-[44px] px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => postMonthlyPayrollVoucher(payrollMonth)}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] cyan-glow rounded-xl whitespace-nowrap transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>صدور سند حقوق {payrollMonth}</span>
              </button>
              <button
                onClick={() => setShowStatutoryEditor((v) => !v)}
                className="min-h-[44px] glass-pill inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium text-[#141C27] dark:text-[#F8FAFC] hover:bg-slate-100/80 dark:hover:bg-white/[0.10] rounded-xl whitespace-nowrap cursor-pointer"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>تنظیم پارامترهای قانونی سال {toPersianDigits(profile.fiscalYear)}</span>
              </button>
              <button
                onClick={() => setShowPaySalaryModal(true)}
                className="min-h-[44px] glass-pill inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-[#00668A] dark:text-[#67E8F9] hover:bg-sky-50/80 dark:hover:bg-sky-400/15 rounded-xl whitespace-nowrap cursor-pointer"
              >
                <Banknote className="w-4 h-4" />
                <span>پرداخت حقوق از بانک</span>
              </button>
            </div>
          </div>

          <div className="glass-subcard border border-amber-300/60 dark:border-amber-400/30 bg-amber-50/70 dark:bg-amber-950/30 rounded-2xl p-3.5 text-xs space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[#141C27] dark:text-[#F8FAFC]">
                مبنای قانونی فعال ({toPersianDigits(activeStatutory.fiscalYear)}): {activeStatutory.sourceCitation}
              </span>
              <span className="font-code text-[11px] text-amber-800 dark:text-amber-300">
                معافیت ماهانه: {formatMoney(activeStatutory.monthlyTaxExemptionIrr, unit)} · سقف بیمه: {formatMoney(activeStatutory.insurableWageCeilingIrr, unit)}
              </span>
            </div>
            {activeStatutory.requiresUserVerification && !activeStatutory.verifiedByUser && activeStatutory.verificationNote && (
              <p className="text-[11px] text-amber-800 dark:text-amber-300">
                {activeStatutory.verificationNote}
              </p>
            )}
          </div>

          {showStatutoryEditor && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const errs = validateStatutoryParams(statutoryDraft);
                if (errs.length > 0) {
                  showToast(errs[0], 'error');
                  return;
                }
                const nextMap = {
                  ...(profile.statutoryParamsByYear || {}),
                  [statutoryDraft.fiscalYear]: {
                    ...statutoryDraft,
                    verifiedByUser: true,
                    requiresUserVerification: false,
                  },
                };
                await updateCompanyProfile({ statutoryParamsByYear: nextMap });
                setShowStatutoryEditor(false);
              }}
              className="glass-panel active-card-glow rounded-[24px] p-3 sm:p-5 space-y-3 text-xs no-print"
            >
              <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-white/[0.10] pb-2.5">
                <h3 className="font-bold text-[#141C27] dark:text-[#F8FAFC]">
                  ویرایش پارامترهای مالیات حقوق، بیمه و ارزش افزوده سال {toPersianDigits(statutoryDraft.fiscalYear)}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowStatutoryEditor(false)}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-[#94A3B8] hover:bg-slate-100/80 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-slate-600 dark:text-[#94A3B8]">سقف معافیت مالیات حقوق ماهانه</label>
                  <MoneyInput
                    value={statutoryDraft.monthlyTaxExemptionIrr}
                    onValueChange={(n) =>
                      setStatutoryDraft((s) => ({
                        ...s,
                        monthlyTaxExemptionIrr: Math.max(0, Math.round(n)),
                      }))
                    }
                    placeholder="سقف معافیت ماهانه به ریال"
                    unitLabel="ریال"
                    className="py-1.5 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-slate-600 dark:text-[#94A3B8]">سقف دستمزد مشمول بیمه ماهانه</label>
                  <MoneyInput
                    value={statutoryDraft.insurableWageCeilingIrr}
                    onValueChange={(n) =>
                      setStatutoryDraft((s) => ({
                        ...s,
                        insurableWageCeilingIrr: Math.max(1, Math.round(n)),
                      }))
                    }
                    placeholder="سقف دستمزد بیمه به ریال"
                    unitLabel="ریال"
                    className="py-1.5 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-slate-600 dark:text-[#94A3B8]">حق اولاد ماهانه هر فرزند</label>
                  <MoneyInput
                    value={statutoryDraft.childAllowancePerChildIrr}
                    onValueChange={(n) =>
                      setStatutoryDraft((s) => ({
                        ...s,
                        childAllowancePerChildIrr: Math.max(0, Math.round(n)),
                      }))
                    }
                    placeholder="مبلغ حق اولاد به ریال"
                    unitLabel="ریال"
                    className="py-1.5 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-slate-600 dark:text-[#94A3B8]">نرخ ارزش افزوده</label>
                  <MoneyInput
                    allowDecimal
                    value={Number((statutoryDraft.vatRate * 100).toFixed(2))}
                    onValueChange={(n) =>
                      setStatutoryDraft((s) => ({
                        ...s,
                        vatRate: Math.max(0, Math.min(0.5, n / 100)),
                      }))
                    }
                    placeholder="درصد مالیات ارزش افزوده"
                    unitLabel="٪"
                    className="py-1.5 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-slate-600 dark:text-[#94A3B8]">نرخ بیمه سهم کارگر</label>
                  <MoneyInput
                    allowDecimal
                    value={Number((statutoryDraft.employeeInsuranceRate * 100).toFixed(2))}
                    onValueChange={(n) =>
                      setStatutoryDraft((s) => ({
                        ...s,
                        employeeInsuranceRate: Math.max(0, Math.min(0.3, n / 100)),
                      }))
                    }
                    placeholder="درصد سهم کارگر"
                    unitLabel="٪"
                    className="py-1.5 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-slate-600 dark:text-[#94A3B8]">نرخ بیمه سهم کارفرما</label>
                  <MoneyInput
                    allowDecimal
                    value={Number((statutoryDraft.employerInsuranceRate * 100).toFixed(2))}
                    onValueChange={(n) =>
                      setStatutoryDraft((s) => ({
                        ...s,
                        employerInsuranceRate: Math.max(0, Math.min(0.5, n / 100)),
                      }))
                    }
                    placeholder="درصد سهم کارفرما"
                    unitLabel="٪"
                    className="py-1.5 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
                  />
                </div>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2">
                <button
                  type="submit"
                  className="w-full sm:w-auto min-h-[44px] px-4 py-3 sm:py-2 text-xs font-bold bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] cyan-glow rounded-xl transition-colors cursor-pointer"
                >
                  تأیید و ذخیره پارامترهای سال {toPersianDigits(statutoryDraft.fiscalYear)}
                </button>
              </div>
            </form>
          )}

          <div className="sm:hidden grid grid-cols-1 gap-3">
            {payrollCalcs.map((c) => (
              <article key={'mobile-payroll-' + c.employee.id} className="glass-panel rounded-2xl p-3.5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-[#141C27] dark:text-[#F8FAFC] truncate">{c.employee.fullName}</div>
                    <div className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-0.5">{c.employee.department} · کد {c.employee.personnelCode}</div>
                  </div>
                  <div className="text-left shrink-0">
                    <div className="text-[10px] text-slate-500 dark:text-[#94A3B8]">خالص پرداختی</div>
                    <div className="font-code tabular-nums font-bold text-emerald-700 dark:text-[#34D399]">{formatMoney(c.netPay, unit, false)}</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-xl bg-slate-50/80 dark:bg-white/[0.04] p-2"><div className="text-slate-500 dark:text-[#94A3B8]">ناخالص حقوق</div><div className="font-code tabular-nums font-semibold mt-1">{formatMoney(c.grossPay, unit, false)}</div></div>
                  <div className="rounded-xl bg-slate-50/80 dark:bg-white/[0.04] p-2"><div className="text-slate-500 dark:text-[#94A3B8]">مالیات حقوق</div><div className="font-code tabular-nums font-semibold text-rose-700 dark:text-[#FB7185] mt-1">{formatMoney(c.incomeTax, unit, false)}</div></div>
                  <div className="rounded-xl bg-slate-50/80 dark:bg-white/[0.04] p-2"><div className="text-slate-500 dark:text-[#94A3B8]">بیمه کارمند</div><div className="font-code tabular-nums mt-1">{formatMoney(c.employeeInsurance, unit, false)}</div></div>
                  <div className="rounded-xl bg-slate-50/80 dark:bg-white/[0.04] p-2"><div className="text-slate-500 dark:text-[#94A3B8]">بیمه کارفرما</div><div className="font-code tabular-nums mt-1">{formatMoney(c.employerInsurance, unit, false)}</div></div>
                </div>
                <div className="flex items-center gap-2 border-t border-slate-200/70 dark:border-white/[0.08] pt-2">
                  <button type="button" onClick={() => setPayslipEmployeeId(c.employee.id)} className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#00668A]/10 dark:bg-sky-400/10 text-[#00668A] dark:text-[#67E8F9] text-xs font-semibold"><FileText className="w-4 h-4" /> فیش حقوقی</button>
                  <button type="button" aria-label="ویرایش پرسنل" onClick={() => setEditingEmp({ ...c.employee })} className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10"><Edit3 className="w-4 h-4" /></button>
                  <button type="button" aria-label="حذف پرسنل" onClick={() => deleteEmployee(c.employee.id)} className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"><Trash2 className="w-4 h-4" /></button>
                </div>
              </article>
            ))}
            <div className="glass-subcard rounded-2xl p-3 text-xs space-y-2">
              <div className="font-bold">جمع کل لیست حقوق ({toPersianDigits(payrollCalcs.length)} نفر)</div>
              <div className="flex justify-between"><span>ناخالص</span><strong className="font-code">{formatMoney(payrollTotals.gross, unit, false)}</strong></div>
              <div className="flex justify-between"><span>بیمه کارمند</span><strong className="font-code">{formatMoney(payrollTotals.empIns, unit, false)}</strong></div>
              <div className="flex justify-between"><span>بیمه کارفرما</span><strong className="font-code">{formatMoney(payrollTotals.erIns, unit, false)}</strong></div>
              <div className="flex justify-between"><span>مالیات</span><strong className="font-code">{formatMoney(payrollTotals.tax, unit, false)}</strong></div>
              <div className="flex justify-between border-t border-slate-200/70 dark:border-white/[0.08] pt-2"><span className="font-bold">خالص پرداختی</span><strong className="font-code text-emerald-700 dark:text-[#34D399]">{formatMoney(payrollTotals.net, unit, false)}</strong></div>
            </div>
          </div>
          <div className="hidden sm:block glass-panel rounded-[24px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-right text-xs border-collapse">
                <thead className="border-b border-slate-200/70 dark:border-white/[0.10] bg-slate-100/85 dark:bg-[#0B131E]/90 backdrop-blur-md text-slate-600 dark:text-[#94A3B8]">
                  <tr>
                    <th className="py-3 px-4">کد پرسنلی</th>
                    <th className="py-3 px-4">نام و واحد</th>
                    <th className="py-3 px-4 text-left">ناخالص حقوق و مزایا</th>
                    <th className="py-3 px-4 text-left">بیمه کارمند (۷٪)</th>
                    <th className="py-3 px-4 text-left">بیمه کارفرما (۲۳٪)</th>
                    <th className="py-3 px-4 text-left">مالیات حقوق</th>
                    <th className="py-3 px-4 text-left">خالص پرداختی</th>
                    <th className="py-3 px-4 text-center no-print">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                  {payrollCalcs.map((c) => (
                    <tr key={c.employee.id} className="hover:bg-sky-50/60 dark:hover:bg-white/[0.05] transition-colors">
                      <td className="py-3 px-4 font-code font-semibold text-[#00668A] dark:text-[#67E8F9]">
                        {c.employee.personnelCode}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#141C27] dark:text-[#F8FAFC]">
                          {c.employee.fullName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                          {c.employee.department}
                          {c.employee.overtimeHours > 0
                            ? ` · اضافه‌کار ${toPersianDigits(c.employee.overtimeHours)} ساعت`
                            : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-left font-code tabular-nums">
                        {formatMoney(c.grossPay, unit, false)}
                      </td>
                      <td className="py-3 px-4 text-left font-code tabular-nums text-amber-700 dark:text-amber-400">
                        {formatMoney(c.employeeInsurance, unit, false)}
                      </td>
                      <td className="py-3 px-4 text-left font-code tabular-nums text-slate-600 dark:text-[#94A3B8]">
                        {formatMoney(c.employerInsurance, unit, false)}
                      </td>
                      <td className="py-3 px-4 text-left font-code tabular-nums text-rose-700 dark:text-[#FB7185]">
                        {formatMoney(c.incomeTax, unit, false)}
                      </td>
                      <td className="py-3 px-4 text-left font-code tabular-nums font-bold text-emerald-700 dark:text-[#34D399]">
                        {formatMoney(c.netPay, unit, false)}
                      </td>
                      <td className="py-3 px-4 text-center no-print">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => setPayslipEmployeeId(c.employee.id)}
                            title="مشاهده و چاپ فیش حقوقی"
                            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-[#00668A] dark:hover:text-[#67E8F9] hover:bg-slate-100/80 dark:hover:bg-white/10 cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setEditingEmp({ ...c.employee })}
                            title="ویرایش مشخصات و حقوق پرسنل"
                            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-[#00668A] dark:hover:text-[#67E8F9] hover:bg-slate-100/80 dark:hover:bg-white/10 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => deleteEmployee(c.employee.id)}
                            title="حذف پرسنل"
                            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-rose-600 dark:hover:text-[#FB7185] hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200/80 dark:border-white/[0.12] bg-slate-100/85 dark:bg-[#0B131E]/90 font-bold">
                    <td colSpan={2} className="py-3 px-4">
                      جمع کل لیست حقوق ({toPersianDigits(payrollCalcs.length)} نفر)
                    </td>
                    <td className="py-3 px-4 text-left font-code tabular-nums">
                      {formatMoney(payrollTotals.gross, unit, false)}
                    </td>
                    <td className="py-3 px-4 text-left font-code tabular-nums">
                      {formatMoney(payrollTotals.empIns, unit, false)}
                    </td>
                    <td className="py-3 px-4 text-left font-code tabular-nums">
                      {formatMoney(payrollTotals.erIns, unit, false)}
                    </td>
                    <td className="py-3 px-4 text-left font-code tabular-nums">
                      {formatMoney(payrollTotals.tax, unit, false)}
                    </td>
                    <td className="py-3 px-4 text-left font-code tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatMoney(payrollTotals.net, unit, false)}
                    </td>
                    <td className="no-print" />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!empName.trim()) return;
              await addEmployee({
                personnelCode: `P-${101 + employees.length}`,
                fullName: empName.trim(),
                department: empDept,
                baseSalary: empBase,
                housingAllowance: 45_000_000,
                foodAllowance: 35_000_000,
                childrenCount: 0,
                overtimeHours: 0,
                costCenterId: empCostCenter || costCenters[0]?.id,
                active: true,
              });
              setEmpName('');
            }}
            className="glass-panel rounded-[22px] p-4 flex flex-wrap items-end gap-3 text-xs no-print"
          >
            <div className="w-full sm:flex-1 sm:min-w-[180px]">
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">افزودن پرسنل جدید</label>
              <input
                value={empName}
                onChange={(e) => setEmpName(e.target.value)}
                placeholder="ورود نام و نام خانوادگی پرسنل"
                className="w-full px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
              />
            </div>
            <div className="w-full sm:w-44">
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">دپارتمان / واحد</label>
              <input
                value={empDept}
                onChange={(e) => setEmpDept(e.target.value)}
                placeholder="نام واحد سازمانی"
                className="w-full px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
              />
            </div>
            <div className="w-full sm:w-48">
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">حقوق پایه ماهانه</label>
              <MoneyInput
                value={empBase}
                onValueChange={(n) => setEmpBase(n)}
                placeholder="مبلغ حقوق پایه به ریال"
                unitLabel="ریال"
                className="py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
              />
            </div>
            <div className="w-full sm:w-44">
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">مرکز هزینه</label>
              <select
                value={empCostCenter}
                onChange={(e) => setEmpCostCenter(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
              >
                {costCenters.map((cc) => (
                  <option key={cc.id} value={cc.id}>
                    {cc.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="inline-flex min-h-[44px] w-full sm:w-auto justify-center items-center gap-1.5 px-4 py-3 sm:py-2 font-bold bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] cyan-glow rounded-xl transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>افزودن پرسنل</span>
            </button>
          </form>
        </div>
      )}

      {/* Fixed Assets Tab */}
      {tab === 'assets' && (
        <div className="space-y-5">
          <section
            aria-label="خلاصه دارایی‌های ثابت"
            className="sm:hidden glass-panel active-card-glow rounded-[22px] p-4 border border-[#00668A]/50 dark:border-[#67E8F9]/50 space-y-3"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] font-semibold text-[#00668A] dark:text-[#67E8F9]">دارایی‌های ثابت و محاسبه استهلاک</span>
              <span className="text-[10px] text-slate-500 dark:text-[#94A3B8]">{toPersianDigits(assets.length)} دارایی ثبت‌شده</span>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-[#94A3B8]">ارزش دفتری کل</div>
              <div className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums text-[#141C27] dark:text-[#F8FAFC]">
                {formatMoney(assets.reduce((total, asset) => total + Math.max(0, asset.purchaseCost - asset.accumulatedDepreciation), 0), unit, false)}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-slate-50/80 dark:bg-white/[0.04] p-2.5">
                <div className="text-[10px] text-slate-500 dark:text-[#94A3B8]">بهای تمام‌شده</div>
                <div className="mt-1 text-xs font-bold tabular-nums">{formatMoney(assets.reduce((total, asset) => total + asset.purchaseCost, 0), unit, false)}</div>
              </div>
              <div className="rounded-xl bg-slate-50/80 dark:bg-white/[0.04] p-2.5">
                <div className="text-[10px] text-slate-500 dark:text-[#94A3B8]">استهلاک ماهانه</div>
                <div className="mt-1 text-xs font-bold tabular-nums">{formatMoney(assets.reduce((total, asset) => total + calculateMonthlyDepreciation(asset), 0), unit, false)}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => postDepreciationVoucher(depPeriod)}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-full bg-sky-400 text-[#00354A] font-bold text-xs cyan-glow"
            >
              ثبت سند استهلاک ماهانه
            </button>
          </section>
          <div className="flex flex-wrap items-center justify-between gap-3 glass-panel rounded-[22px] p-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3 text-xs min-w-0">
              <Wrench className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9]" />
              <span className="font-semibold text-[#141C27] dark:text-[#F8FAFC]">
                محاسبه استهلاک خط مستقیم دوره:
              </span>
              <input
                value={depPeriod}
                onChange={(e) => setDepPeriod(e.target.value)}
                className="w-full sm:w-36 min-w-0 min-h-[44px] px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
              />
            </div>
            <button
              onClick={() => postDepreciationVoucher(depPeriod)}
              className="w-full sm:w-auto min-h-[44px] px-4 py-3 sm:py-2 text-xs font-bold bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] cyan-glow rounded-xl transition-colors cursor-pointer"
            >
              صدور سند استهلاک ماهانه
            </button>
          </div>

          <div className="sm:hidden grid grid-cols-1 gap-3">
            {assets.map((a) => {
              const monthly = calculateMonthlyDepreciation(a);
              const bookVal = Math.max(0, a.purchaseCost - a.accumulatedDepreciation);
              return (
                <article key={'mobile-asset-' + a.id} className="glass-panel rounded-2xl p-3.5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-[#141C27] dark:text-[#F8FAFC]">{a.title}</div>
                      <div className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-0.5">{a.assetCode} · خرید {toPersianDigits(a.purchaseDate)}</div>
                    </div>
                    <div className="text-left shrink-0">
                      <div className="text-[10px] text-slate-500 dark:text-[#94A3B8]">ارزش دفتری</div>
                      <div className="font-code tabular-nums font-bold">{formatMoney(bookVal, unit, false)}</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded-xl bg-slate-50/80 dark:bg-white/[0.04] p-2"><div className="text-slate-500 dark:text-[#94A3B8]">بهای تمام‌شده</div><div className="font-code tabular-nums mt-1">{formatMoney(a.purchaseCost, unit, false)}</div></div>
                    <div className="rounded-xl bg-slate-50/80 dark:bg-white/[0.04] p-2"><div className="text-slate-500 dark:text-[#94A3B8]">عمر مفید</div><div className="font-code mt-1">{toPersianDigits(a.usefulLifeYears)} سال</div></div>
                    <div className="rounded-xl bg-slate-50/80 dark:bg-white/[0.04] p-2"><div className="text-slate-500 dark:text-[#94A3B8]">استهلاک انباشته</div><div className="font-code tabular-nums text-amber-700 dark:text-amber-400 mt-1">{formatMoney(a.accumulatedDepreciation, unit, false)}</div></div>
                    <div className="rounded-xl bg-slate-50/80 dark:bg-white/[0.04] p-2"><div className="text-slate-500 dark:text-[#94A3B8]">استهلاک ماهانه</div><div className="font-code tabular-nums mt-1">{formatMoney(monthly, unit, false)}</div></div>
                  </div>
                  <div className="flex items-center justify-end gap-2 border-t border-slate-200/70 dark:border-white/[0.08] pt-2">
                    <button type="button" onClick={() => setEditingAsset({ ...a })} className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#00668A]/10 dark:bg-sky-400/10 text-[#00668A] dark:text-[#67E8F9] text-xs font-semibold"><Edit3 className="w-4 h-4" /> ویرایش دارایی</button>
                    <button type="button" aria-label="حذف دارایی" onClick={() => deleteFixedAsset(a.id)} className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </article>
              );
            })}
          </div>
          <div className="hidden sm:block glass-panel rounded-[24px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-right text-xs border-collapse">
                <thead className="border-b border-slate-200/70 dark:border-white/[0.10] bg-slate-100/85 dark:bg-[#0B131E]/90 backdrop-blur-md text-slate-600 dark:text-[#94A3B8]">
                  <tr>
                    <th className="py-3 px-4">پلاک اموال</th>
                    <th className="py-3 px-4">شرح دارایی</th>
                    <th className="py-3 px-4 text-left">بهای تمام‌شده</th>
                    <th className="py-3 px-4 text-left">عمر مفید</th>
                    <th className="py-3 px-4 text-left">استهلاک انباشته</th>
                    <th className="py-3 px-4 text-left">استهلاک ماهانه</th>
                    <th className="py-3 px-4 text-left">ارزش دفتری</th>
                    <th className="py-3 px-4 text-center">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                  {assets.map((a) => {
                    const monthly = calculateMonthlyDepreciation(a);
                    const bookVal = Math.max(0, a.purchaseCost - a.accumulatedDepreciation);
                    return (
                      <tr key={a.id} className="hover:bg-sky-50/60 dark:hover:bg-white/[0.05] transition-colors">
                        <td className="py-3 px-4 font-code font-semibold text-[#00668A] dark:text-[#67E8F9]">
                          {a.assetCode}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#141C27] dark:text-[#F8FAFC]">{a.title}</div>
                          <div className="text-[11px] text-slate-500 dark:text-[#94A3B8] font-code">
                            خرید: {toPersianDigits(a.purchaseDate)}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-left font-code tabular-nums">
                          {formatMoney(a.purchaseCost, unit, false)}
                        </td>
                        <td className="py-3 px-4 text-left font-code">
                          {toPersianDigits(a.usefulLifeYears)} سال
                        </td>
                        <td className="py-3 px-4 text-left font-code tabular-nums text-amber-700 dark:text-amber-400">
                          {formatMoney(a.accumulatedDepreciation, unit, false)}
                        </td>
                        <td className="py-3 px-4 text-left font-code tabular-nums">
                          {formatMoney(monthly, unit, false)}
                        </td>
                        <td className="py-3 px-4 text-left font-code tabular-nums font-bold text-[#141C27] dark:text-[#F8FAFC]">
                          {formatMoney(bookVal, unit, false)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => setEditingAsset({ ...a })}
                              title="ویرایش دارایی ثابت"
                              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-[#00668A] dark:hover:text-[#67E8F9] hover:bg-slate-100/80 dark:hover:bg-white/10 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => deleteFixedAsset(a.id)}
                              title="حذف دارایی"
                              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-rose-600 dark:hover:text-[#FB7185] hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!assetTitle.trim() || assetCost <= 0 || assetLife < 1) {
                showToast('لطفاً شرح دارایی، بهای خرید معتبر و عمر مفید حداقل ۱ سال را وارد کنید.');
                return;
              }
              await addFixedAsset({
                assetCode: `FA-${profile.fiscalYear}-0${assets.length + 1}`,
                title: assetTitle.trim(),
                purchaseDate: `${profile.fiscalYear}/08/01`,
                purchaseCost: assetCost,
                salvageValue: Math.round(assetCost * 0.1),
                usefulLifeYears: assetLife,
                accumulatedDepreciation: 0,
                costCenterId: costCenters[0]?.id,
              });
              setAssetTitle('');
              setAssetCost(0);
              setAssetLife(0);
            }}
            className="glass-panel rounded-[22px] p-4 flex flex-wrap items-end gap-3 text-xs"
          >
            <div className="flex-1 min-w-0 w-full sm:min-w-[200px]">
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">ثبت دارایی ثابت جدید</label>
              <input
                value={assetTitle}
                onChange={(e) => setAssetTitle(e.target.value)}
                placeholder="شرح دارایی، ماشین‌آلات یا تجهیزات"
                className="w-full px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
              />
            </div>
            <div className="w-full sm:w-52">
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">بهای خرید (ریال)</label>
              <MoneyInput
                value={assetCost}
                onValueChange={(n) => setAssetCost(n)}
                placeholder="ورود بهای تمام‌شده خرید"
                unitLabel="ریال"
                className="py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
              />
            </div>
            <div className="w-full sm:w-32">
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">عمر مفید</label>
              <MoneyInput
                value={assetLife}
                onValueChange={(n) => setAssetLife(Math.max(0, Math.min(50, Math.round(n))))}
                placeholder="تعداد سال"
                unitLabel="سال"
                className="py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
              />
            </div>
            <button
              type="submit"
              className="w-full sm:w-auto min-h-[44px] px-4 py-3 sm:py-2 font-bold bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] cyan-glow rounded-xl transition-colors cursor-pointer"
            >
              ثبت اموال
            </button>
          </form>
        </div>
      )}

      {/* Cost Centers Tab */}
      {tab === 'costcenters' && (
        <div className="space-y-5">
          <section
            aria-label="خلاصه بودجه‌بندی و مراکز هزینه"
            className="sm:hidden glass-panel active-card-glow rounded-[22px] p-4 border border-[#00668A]/50 dark:border-[#67E8F9]/50 space-y-3"
          >
            {(() => {
              const totalBudget = costCenters.reduce((total, center) => total + Math.max(0, center.budget ?? 0), 0);
              const totalActual = costCenterPnLs.reduce((total, row) => total + row.cogs + row.expenses, 0);
              const usagePct = totalBudget > 0 ? Math.round((totalActual / totalBudget) * 100) : null;
              const remaining = totalBudget - totalActual;
              return (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#00668A] dark:text-[#67E8F9]">بودجه‌بندی و کنترل مراکز هزینه</span>
                    <span className="text-[10px] text-slate-500 dark:text-[#94A3B8]">{toPersianDigits(costCenters.length)} مرکز هزینه</span>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-[#94A3B8]">مصرف بودجه در برابر بودجه مصوب</div>
                    <div className="mt-1 flex items-baseline gap-1">
                      <strong className="text-2xl font-black tabular-nums text-[#141C27] dark:text-[#F8FAFC]">
                        {usagePct === null ? '—' : toPersianDigits(usagePct) + '٪'}
                      </strong>
                      <span className="text-[10px] text-slate-500 dark:text-[#94A3B8]">از بودجه تجمیعی</span>
                    </div>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden" role="progressbar" aria-label="درصد مصرف بودجه" aria-valuemin={0} aria-valuemax={100} aria-valuenow={usagePct === null ? 0 : Math.min(100, Math.max(0, usagePct))}>
                    <div className={`h-full rounded-full transition-all ${usagePct !== null && usagePct > 100 ? 'bg-rose-500' : usagePct !== null && usagePct >= 85 ? 'bg-amber-500' : 'bg-sky-400'}`} style={{ width: `${usagePct === null ? 0 : Math.min(100, Math.max(0, usagePct))}%` }} />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl bg-slate-50/80 dark:bg-white/[0.04] p-2.5">
                      <div className="text-[10px] text-slate-500 dark:text-[#94A3B8]">بودجه مصوب</div>
                      <div className="mt-1 text-xs font-bold tabular-nums">{formatMoney(totalBudget, unit, false)}</div>
                    </div>
                    <div className="rounded-xl bg-slate-50/80 dark:bg-white/[0.04] p-2.5">
                      <div className="text-[10px] text-slate-500 dark:text-[#94A3B8]">{remaining >= 0 ? 'مانده بودجه' : 'عبور از بودجه'}</div>
                      <div className={`mt-1 text-xs font-bold tabular-nums ${remaining < 0 ? 'text-rose-600 dark:text-[#FB7185]' : ''}`}>{formatMoney(Math.abs(remaining), unit, false)}</div>
                    </div>
                  </div>
                  <button type="button" onClick={() => document.getElementById('cost-center-budget-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' })} className="w-full min-h-[44px] rounded-full bg-sky-400 text-[#00354A] text-xs font-bold cyan-glow">
                    تنظیم سقف مراکز هزینه
                  </button>
                </>
              );
            })()}
          </section>
          <CostCenterBudgetVarianceStrip />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {costCenterPnLs.map((row) => {
              const cc = row.costCenter;
              const pct = Math.min(100, row.budgetUsagePct);
              return (
                <div
                  key={cc.id}
                  className="glass-panel rounded-[22px] p-5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-code text-xs font-bold text-[#00668A] dark:text-[#67E8F9]">
                      {cc.code}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setEditingCC({ ...cc })}
                        title="ویرایش مرکز هزینه"
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-[#00668A] dark:hover:text-[#67E8F9] cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => deleteCostCenter(cc.id)}
                        title="حذف مرکز هزینه"
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-rose-600 dark:hover:text-[#FB7185] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <Building2 className="w-4 h-4 text-slate-400 mr-1" />
                    </div>
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">{cc.name}</h3>
                    <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-0.5">مسئول: {cc.manager || '—'}</p>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-[#94A3B8]">درآمد منتسب:</span>
                      <span className="font-code tabular-nums text-emerald-700 dark:text-[#34D399]">
                        {formatMoney(row.revenue, unit)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-[#94A3B8]">بهای تمام‌شده (COGS):</span>
                      <span className="font-code tabular-nums">{formatMoney(row.cogs, unit)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-[#94A3B8]">هزینه‌های عملیاتی:</span>
                      <span className="font-code tabular-nums">{formatMoney(row.expenses, unit)}</span>
                    </div>
                    <div className="flex justify-between pt-1.5 border-t border-slate-200/60 dark:border-white/[0.08] font-bold">
                      <span className="text-[#141C27] dark:text-[#F8FAFC]">نتیجه خالص پروژه:</span>
                      <span
                        className={`font-code tabular-nums ${
                          row.netResult >= 0
                            ? 'text-emerald-700 dark:text-[#34D399]'
                            : 'text-rose-700 dark:text-[#FB7185]'
                        }`}
                      >
                        {formatMoney(row.netResult, unit)}
                      </span>
                    </div>
                    <div className="flex justify-between text-[11px] pt-1">
                      <span className="text-slate-600 dark:text-[#94A3B8]">بودجه مصوب:</span>
                      <span className="font-code tabular-nums">{formatMoney(cc.budget, unit)}</span>
                    </div>
                    <div className="relative w-full h-2 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden mt-1">
                      <div
                        className={`h-full rounded-full transition-all ${
                          row.budgetUsagePct > 100
                            ? 'bg-rose-500'
                            : row.budgetUsagePct >= 85
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                      <span
                        title="آستانه هشدار ۸۵٪ بودجه"
                        className="absolute top-0 bottom-0 right-[85%] w-px bg-slate-400/70 dark:bg-white/30 pointer-events-none"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-code tabular-nums">
                      <span
                        className={
                          row.budgetUsagePct > 100
                            ? 'text-rose-700 dark:text-[#FB7185] font-semibold'
                            : row.budgetUsagePct >= 85
                              ? 'text-amber-700 dark:text-amber-400 font-semibold'
                              : 'text-slate-600 dark:text-[#94A3B8]'
                        }
                      >
                        {row.budgetUsagePct > 100
                          ? `انحراف منفی: ${formatMoney(row.cogs + row.expenses - cc.budget, unit)}`
                          : `مانده بودجه: ${formatMoney(Math.max(0, cc.budget - (row.cogs + row.expenses)), unit)}`}
                      </span>
                      <span className="text-slate-500 dark:text-[#94A3B8]">
                        {toPersianDigits(row.budgetUsagePct)}٪ مصرف
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!ccName.trim()) return;
              await addCostCenter({
                code: `CC-0${costCenters.length + 1}`,
                name: ccName.trim(),
                budget: ccBudget,
                manager: profile.displayName,
                active: true,
              });
              setCcName('');
            }}
            id="cost-center-budget-form"
            className="glass-panel rounded-[22px] p-4 flex flex-wrap items-end gap-3 text-xs"
          >
            <div className="flex-1 min-w-0 w-full sm:min-w-[200px]">
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">عنوان مرکز هزینه یا پروژه جدید</label>
              <input
                value={ccName}
                onChange={(e) => setCcName(e.target.value)}
                placeholder="ورود نام مرکز هزینه یا پروژه"
                className="w-full px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
              />
            </div>
            <div className="w-full sm:w-52">
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">بودجه مصوب سالانه</label>
              <MoneyInput
                value={ccBudget}
                onValueChange={(n) => setCcBudget(n)}
                placeholder="ورود بودجه سالانه به ریال"
                unitLabel="ریال"
                className="py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
              />
            </div>
            <button
              type="submit"
              className="w-full sm:w-auto min-h-[44px] px-4 py-3 sm:py-2 font-bold bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] cyan-glow rounded-xl transition-colors cursor-pointer"
            >
              ایجاد مرکز هزینه
            </button>
          </form>
        </div>
      )}

      {/* Year-End Closing Tab */}
      {tab === 'closing' && (
        <div className="w-full max-w-2xl glass-panel active-card-glow rounded-[24px] p-3 sm:p-6 space-y-5">
          <div className="flex items-center gap-3">
            <Lock className="w-5 h-5 text-[#00668A] dark:text-[#67E8F9]" />
            <div>
              <h2 className="text-base font-bold text-[#141C27] dark:text-[#F8FAFC]">
                عملیات پایان سال مالی {toPersianDigits(profile.fiscalYear)} — بستن حساب‌های موقت
              </h2>
              <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-0.5">
                تمامی حساب‌های درآمد، برگشت از فروش، بهای تمام‌شده و هزینه‌ها به حساب سود و زیان انباشته (۵۰۲۰۱) بسته می‌شوند.
              </p>
            </div>
          </div>

          <div className="glass-subcard rounded-2xl p-4 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-[#94A3B8]">خالص فروش دوره:</span>
              <span className="font-code tabular-nums font-semibold">
                {formatMoney(incomeStatement.netSales, unit)}
              </span>
            </div>
            {incomeStatement.otherRevenue !== 0 && (
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-[#94A3B8]">سایر درآمدها (اضافی انبار و متفرقه):</span>
                <span className="font-code tabular-nums font-semibold text-emerald-700 dark:text-[#34D399]">
                  {formatMoney(incomeStatement.otherRevenue, unit)}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-[#94A3B8]">جمع بهای تمام‌شده و هزینه‌های عملیاتی:</span>
              <span className="font-code tabular-nums font-semibold">
                {formatMoney(incomeStatement.cogs + incomeStatement.operatingExpenses, unit)}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-200/70 dark:border-white/[0.10] text-sm font-bold">
              <span>سود (زیان) خالص قابل انتقال به انباشته (۵۰۲۰۱):</span>
              <span
                className={`font-code tabular-nums ${
                  incomeStatement.netProfit >= 0
                    ? 'text-emerald-700 dark:text-[#34D399]'
                    : 'text-rose-700 dark:text-[#FB7185]'
                }`}
              >
                {formatMoney(incomeStatement.netProfit, unit)}
              </span>
            </div>
          </div>

          {profile.closedFiscalYears?.includes(profile.fiscalYear) ? (
            <div className="p-3.5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-400/30 text-xs text-emerald-800 dark:text-[#34D399] font-semibold">
              سال مالی {toPersianDigits(profile.fiscalYear)} قبلاً بسته و قفل شده است (امکان ثبت یا ویرایش سند در این سال مسدود است).
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <button
                type="button"
                onClick={() => runYearEndClosing({ createNextYearOpening: false })}
                className="w-full sm:w-auto min-h-[44px] justify-center glass-pill inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#141C27] dark:text-[#F8FAFC] hover:bg-slate-100/80 dark:hover:bg-white/[0.10] rounded-xl cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                <span>بستن حساب‌های موقت و قفل سال {toPersianDigits(profile.fiscalYear)}</span>
              </button>
              <button
                type="button"
                onClick={() => runYearEndClosing({ createNextYearOpening: true })}
                className="w-full sm:w-auto min-h-[44px] justify-center inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] cyan-glow rounded-xl transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  بستن سال {toPersianDigits(profile.fiscalYear)} + صدور سند افتتاحیه تراز سال{' '}
                  {toPersianDigits(Number(profile.fiscalYear) + 1)}
                </span>
              </button>
            </div>
          )}
        </div>
      )}
      </AnimatedTabPanel>

      {/* Pay Salary From Bank Modal */}
      <Modal
        open={showPaySalaryModal}
        onOpenChange={(next) => {
          if (!next && !isCorporateSubmitting) setShowPaySalaryModal(false);
        }}
        size="sm"
        closeButton
        dismissible={!isCorporateSubmitting}
        title={`پرداخت بانکی حقوق ${payrollMonth}`}
        className="max-w-md w-full text-xs no-print"
        footer={
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 w-full">
            <GlisseButton
              type="button"
              variant="glass"
              disabled={isCorporateSubmitting}
              onClick={() => setShowPaySalaryModal(false)}
            >
              انصراف
            </GlisseButton>
            <GlisseButton
              type="submit"
              form="corporate-pay-salary-form"
              variant="filled"
              tint="#0f766e"
              loading={isCorporateSubmitting}
            >
              ثبت سند پرداخت حقوق
            </GlisseButton>
          </div>
        }
      >
        <form
          id="corporate-pay-salary-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (isCorporateSubmitting) return;
            setIsCorporateSubmitting(true);
            try {
              await paySalariesVoucher(payrollMonth, payBankCode, payrollTotals.net);
              setShowPaySalaryModal(false);
            } finally {
              setIsCorporateSubmitting(false);
            }
          }}
          className="space-y-4 text-xs"
        >
          <p className="text-slate-500 dark:text-slate-400 leading-5">
            با تایید این عملیات، حساب <strong>حقوق پرداختنی (۳۰۴۰۱)</strong> بدهکار و حساب بانکی انتخابی بستانکار می‌گردد.
          </p>
          <div>
            <label className="block text-slate-500 mb-1">حساب بانکی پرداخت‌کننده</label>
            <Select
              aria-label="حساب بانکی پرداخت‌کننده"
              value={payBankCode}
              onValueChange={(val) => setPayBankCode(val)}
              items={bankAccounts.map((b) => ({
                value: b.code,
                label: `${b.code} — ${b.title}`,
              }))}
              className="w-full"
            />
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 flex justify-between font-bold">
            <span>مبلغ خالص قابل پرداخت:</span>
            <span className="font-code tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatMoney(payrollTotals.net, unit)}
            </span>
          </div>
        </form>
      </Modal>

      {/* Printable Official Payslip Modal */}
      <AnimatePresence>
        {selectedPayslip && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={MODAL_BACKDROP_TRANSITION}
            onClick={() => setPayslipEmployeeId(null)}
            role="dialog"
            aria-modal="true"
            aria-label="فیش حقوقی رسمی"
            className="fixed inset-0 z-[80] flex items-start sm:items-center justify-center bg-[#0B131E]/75 backdrop-blur-md p-2 sm:p-4 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-[calc(0.5rem+env(safe-area-inset-bottom))] overflow-y-auto overscroll-y-contain"
          >
            <motion.div
              initial={MODAL_DIALOG_INITIAL}
              animate={MODAL_DIALOG_ANIMATE}
              exit={MODAL_DIALOG_EXIT}
              transition={MODAL_SPRING_TRANSITION}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[calc(100dvh-1rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto overscroll-y-contain touch-pan-y glass-panel active-card-glow rounded-[20px] sm:rounded-[24px] p-4 sm:p-6 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-4 print-container text-xs"
            >
            <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-white/[0.10] pb-3">
              <div>
                <h3 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
                  فیش حقوقی رسمی — {payrollMonth}
                </h3>
                <p className="text-[11px] text-slate-600 dark:text-[#94A3B8] mt-0.5">{profile.companyName}</p>
              </div>
              <div className="flex items-center gap-1.5 no-print">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 px-3 py-2 font-bold bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] rounded-xl cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>چاپ فیش</span>
                </button>
                <button
                  type="button"
                  aria-label="بستن فیش حقوقی"
                  onClick={() => setPayslipEmployeeId(null)}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-[#94A3B8] hover:bg-slate-100/80 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 p-3 rounded-2xl glass-subcard">
              <div>نام پرسنل: <strong>{selectedPayslip.employee.fullName}</strong></div>
              <div>کد پرسنلی: <strong className="font-code">{selectedPayslip.employee.personnelCode}</strong></div>
              <div>واحد سازمانی: {selectedPayslip.employee.department}</div>
              <div>تعداد فرزندان: {toPersianDigits(selectedPayslip.employee.childrenCount)}</div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div className="space-y-2 glass-subcard rounded-2xl p-3">
                <div className="font-bold text-emerald-700 dark:text-[#34D399] border-b border-slate-200/60 dark:border-white/[0.08] pb-1.5">
                  مزایا و کارکرد
                </div>
                <div className="flex justify-between">
                  <span>حقوق پایه:</span>
                  <span className="font-code tabular-nums">
                    {formatMoney(selectedPayslip.employee.baseSalary, unit, false)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>حق مسکن:</span>
                  <span className="font-code tabular-nums">
                    {formatMoney(selectedPayslip.employee.housingAllowance, unit, false)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>بن خواربار:</span>
                  <span className="font-code tabular-nums">
                    {formatMoney(selectedPayslip.employee.foodAllowance, unit, false)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>حق اولاد و اضافه‌کار:</span>
                  <span className="font-code tabular-nums">
                    {formatMoney(
                      Math.max(
                        0,
                        selectedPayslip.grossPay -
                          selectedPayslip.employee.baseSalary -
                          selectedPayslip.employee.housingAllowance -
                          selectedPayslip.employee.foodAllowance
                      ),
                      unit,
                      false
                    )}
                  </span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-slate-200/60 dark:border-white/[0.08] font-bold">
                  <span>جمع ناخالص:</span>
                  <span className="font-code tabular-nums">
                    {formatMoney(selectedPayslip.grossPay, unit, false)}
                  </span>
                </div>
              </div>

              <div className="space-y-2 glass-subcard rounded-2xl p-3">
                <div className="font-bold text-rose-700 dark:text-[#FB7185] border-b border-slate-200/60 dark:border-white/[0.08] pb-1.5">
                  کسورات قانونی
                </div>
                <div className="flex justify-between">
                  <span>بیمه سهم کارمند (۷٪):</span>
                  <span className="font-code tabular-nums">
                    {formatMoney(selectedPayslip.employeeInsurance, unit, false)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>مالیات حقوق:</span>
                  <span className="font-code tabular-nums">
                    {formatMoney(selectedPayslip.incomeTax, unit, false)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-500 dark:text-[#94A3B8]">
                  <span>بیمه سهم کارفرما (اطلاعاتی):</span>
                  <span className="font-code tabular-nums">
                    {formatMoney(selectedPayslip.employerInsurance, unit, false)}
                  </span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-slate-200/60 dark:border-white/[0.08] font-bold">
                  <span>جمع کسورات:</span>
                  <span className="font-code tabular-nums">
                    {formatMoney(
                      selectedPayslip.employeeInsurance + selectedPayslip.incomeTax,
                      unit,
                      false
                    )}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-sky-50/80 dark:bg-sky-400/15 border border-sky-200/80 dark:border-sky-400/30 flex justify-between items-center text-sm font-extrabold">
              <span>خالص قابل پرداخت ({unit === 'IRT' ? 'تومان' : 'ریال'}):</span>
              <span className="font-code tabular-nums text-[#00668A] dark:text-[#67E8F9]">
                {formatMoney(selectedPayslip.netPay, unit)}
              </span>
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Edit Employee Modal */}
      <Modal
        open={Boolean(editingEmp)}
        onOpenChange={(next) => {
          if (!next && !isCorporateSubmitting) setEditingEmp(null);
        }}
        size="md"
        closeButton
        dismissible={!isCorporateSubmitting}
        title={editingEmp ? `ویرایش حکم کارگزینی (${editingEmp.personnelCode})` : ''}
        className="max-w-lg w-full text-xs no-print"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <GlisseButton
              type="button"
              variant="glass"
              disabled={isCorporateSubmitting}
              onClick={() => setEditingEmp(null)}
            >
              انصراف
            </GlisseButton>
            <GlisseButton
              type="submit"
              form="corporate-edit-emp-form"
              variant="filled"
              tint="#0f766e"
              loading={isCorporateSubmitting}
            >
              ذخیره تغییرات حکم
            </GlisseButton>
          </div>
        }
      >
        {editingEmp && (
          <form
            id="corporate-edit-emp-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (isCorporateSubmitting) return;
              setIsCorporateSubmitting(true);
              try {
                await updateEmployee(editingEmp.id, {
                  fullName: editingEmp.fullName,
                  department: editingEmp.department,
                  baseSalary: editingEmp.baseSalary,
                  housingAllowance: editingEmp.housingAllowance,
                  foodAllowance: editingEmp.foodAllowance,
                  childrenCount: editingEmp.childrenCount,
                  overtimeHours: editingEmp.overtimeHours,
                  costCenterId: editingEmp.costCenterId,
                  active: editingEmp.active,
                });
                setEditingEmp(null);
              } finally {
                setIsCorporateSubmitting(false);
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs"
          >
            <div>
              <label className="block text-slate-500 mb-1">نام و نام خانوادگی</label>
              <input
                value={editingEmp.fullName}
                onChange={(e) => setEditingEmp({ ...editingEmp, fullName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">واحد / دپارتمان</label>
              <input
                value={editingEmp.department}
                onChange={(e) => setEditingEmp({ ...editingEmp, department: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">حقوق پایه (ریال)</label>
              <MoneyInput
                value={editingEmp.baseSalary}
                onValueChange={(n) => setEditingEmp({ ...editingEmp, baseSalary: n })}
                placeholder="حقوق پایه ماهانه"
                unitLabel="ریال"
                className="py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">حق مسکن (ریال)</label>
              <MoneyInput
                value={editingEmp.housingAllowance}
                onValueChange={(n) => setEditingEmp({ ...editingEmp, housingAllowance: n })}
                placeholder="مبلغ حق مسکن"
                unitLabel="ریال"
                className="py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">بن خواربار (ریال)</label>
              <MoneyInput
                value={editingEmp.foodAllowance}
                onValueChange={(n) => setEditingEmp({ ...editingEmp, foodAllowance: n })}
                placeholder="مبلغ بن خواربار"
                unitLabel="ریال"
                className="py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">تعداد فرزندان</label>
              <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                <span className="font-code font-bold text-slate-800 dark:text-slate-100">
                  {toPersianDigits(editingEmp.childrenCount)} نفر
                </span>
                <Stepper
                  size="sm"
                  min={0}
                  max={10}
                  step={1}
                  value={editingEmp.childrenCount}
                  onValueChange={(val) =>
                    setEditingEmp({ ...editingEmp, childrenCount: Math.max(0, Math.round(val)) })
                  }
                />
              </div>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">ساعات اضافه‌کار</label>
              <MoneyInput
                allowDecimal
                value={editingEmp.overtimeHours}
                onValueChange={(n) => setEditingEmp({ ...editingEmp, overtimeHours: Math.max(0, n) })}
                placeholder="ساعت اضافه‌کار ماهانه"
                unitLabel="ساعت"
                className="py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">مرکز هزینه</label>
              <Select
                aria-label="مرکز هزینه"
                value={editingEmp.costCenterId ?? ''}
                onValueChange={(val) => setEditingEmp({ ...editingEmp, costCenterId: val })}
                items={costCenters.map((cc) => ({ value: cc.id, label: cc.name }))}
                className="w-full"
              />
            </div>
          </form>
        )}
      </Modal>

      {/* Edit Fixed Asset Modal */}
      <Modal
        open={Boolean(editingAsset)}
        onOpenChange={(next) => {
          if (!next && !isCorporateSubmitting) setEditingAsset(null);
        }}
        size="md"
        closeButton
        dismissible={!isCorporateSubmitting}
        title={editingAsset ? `ویرایش دارایی ثابت (${editingAsset.assetCode})` : ''}
        className="max-w-lg w-full text-xs no-print"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <GlisseButton
              type="button"
              variant="glass"
              disabled={isCorporateSubmitting}
              onClick={() => setEditingAsset(null)}
            >
              انصراف
            </GlisseButton>
            <GlisseButton
              type="submit"
              form="corporate-edit-asset-form"
              variant="filled"
              tint="#0f766e"
              loading={isCorporateSubmitting}
            >
              ذخیره تغییرات
            </GlisseButton>
          </div>
        }
      >
        {editingAsset && (
          <form
            id="corporate-edit-asset-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (isCorporateSubmitting) return;
              setIsCorporateSubmitting(true);
              try {
                await updateFixedAsset(editingAsset.id, {
                  title: editingAsset.title,
                  purchaseDate: editingAsset.purchaseDate,
                  purchaseCost: editingAsset.purchaseCost,
                  salvageValue: editingAsset.salvageValue,
                  usefulLifeYears: editingAsset.usefulLifeYears,
                  accumulatedDepreciation: editingAsset.accumulatedDepreciation,
                  costCenterId: editingAsset.costCenterId,
                });
                setEditingAsset(null);
              } finally {
                setIsCorporateSubmitting(false);
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs"
          >
            <div className="sm:col-span-2">
              <label className="block text-slate-500 mb-1">شرح دارایی</label>
              <input
                value={editingAsset.title}
                onChange={(e) => setEditingAsset({ ...editingAsset, title: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">تاریخ خرید</label>
              <input
                value={editingAsset.purchaseDate}
                onChange={(e) => setEditingAsset({ ...editingAsset, purchaseDate: e.target.value })}
                className="w-full px-3 py-2 font-code rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">عمر مفید (سال)</label>
              <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                <span className="font-code font-bold text-slate-800 dark:text-slate-100">
                  {toPersianDigits(editingAsset.usefulLifeYears)} سال
                </span>
                <Stepper
                  size="sm"
                  min={1}
                  max={50}
                  step={1}
                  value={editingAsset.usefulLifeYears}
                  onValueChange={(val) =>
                    setEditingAsset({
                      ...editingAsset,
                      usefulLifeYears: Math.max(1, Math.round(val)),
                    })
                  }
                />
              </div>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">بهای تمام‌شده (ریال)</label>
              <MoneyInput
                value={editingAsset.purchaseCost}
                onValueChange={(n) => setEditingAsset({ ...editingAsset, purchaseCost: n })}
                placeholder="مبلغ بهای تمام‌شده"
                unitLabel="ریال"
                className="py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">ارزش اسقاط (ریال)</label>
              <MoneyInput
                value={editingAsset.salvageValue}
                onValueChange={(n) => setEditingAsset({ ...editingAsset, salvageValue: n })}
                placeholder="مبلغ ارزش اسقاط"
                unitLabel="ریال"
                className="py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-slate-500 mb-1">استهلاک انباشته تاکنون (ریال)</label>
              <MoneyInput
                value={editingAsset.accumulatedDepreciation}
                onValueChange={(n) =>
                  setEditingAsset({ ...editingAsset, accumulatedDepreciation: n })
                }
                placeholder="مبلغ استهلاک انباشته تا امروز"
                unitLabel="ریال"
                className="py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </form>
        )}
      </Modal>

      {/* Edit Cost Center Modal */}
      <Modal
        open={Boolean(editingCC)}
        onOpenChange={(next) => {
          if (!next && !isCorporateSubmitting) setEditingCC(null);
        }}
        size="sm"
        closeButton
        dismissible={!isCorporateSubmitting}
        title={editingCC ? `ویرایش مرکز هزینه (${editingCC.code})` : ''}
        className="max-w-md w-full text-xs no-print"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <GlisseButton
              type="button"
              variant="glass"
              disabled={isCorporateSubmitting}
              onClick={() => setEditingCC(null)}
            >
              انصراف
            </GlisseButton>
            <GlisseButton
              type="submit"
              form="corporate-edit-cc-form"
              variant="filled"
              tint="#0f766e"
              loading={isCorporateSubmitting}
            >
              ذخیره تغییرات
            </GlisseButton>
          </div>
        }
      >
        {editingCC && (
          <form
            id="corporate-edit-cc-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (isCorporateSubmitting) return;
              setIsCorporateSubmitting(true);
              try {
                await updateCostCenter(editingCC.id, {
                  name: editingCC.name,
                  budget: editingCC.budget,
                  manager: editingCC.manager,
                  active: editingCC.active,
                });
                setEditingCC(null);
              } finally {
                setIsCorporateSubmitting(false);
              }
            }}
            className="space-y-3 text-xs"
          >
            <div>
              <label className="block text-slate-500 mb-1">عنوان مرکز هزینه / پروژه</label>
              <input
                value={editingCC.name}
                onChange={(e) => setEditingCC({ ...editingCC, name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">مسئول پروژه</label>
              <input
                value={editingCC.manager ?? ''}
                onChange={(e) => setEditingCC({ ...editingCC, manager: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">بودجه مصوب سالانه (ریال)</label>
              <MoneyInput
                value={editingCC.budget}
                onValueChange={(n) => setEditingCC({ ...editingCC, budget: n })}
                placeholder="مبلغ بودجه سالانه به ریال"
                unitLabel="ریال"
                className="py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
