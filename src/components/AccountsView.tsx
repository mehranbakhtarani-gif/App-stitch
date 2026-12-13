import React, { useEffect, useMemo, useState } from 'react';
import { Edit3, Plus, Trash2, X } from 'lucide-react';
import { useAccounting } from '../context/AccountingContext';
import { requestFinancialConfirm } from '../context/FinancialConfirmContext';
import { Account, AccountCategory, AccountLevel, AccountNature } from '../types/accounting';
import { formatMoney, toPersianDigits, normalizeDigitsToAscii } from '../shared/format';
import { computeAccountLedger } from '../lib/accountingEngine';
import { fuzzyFilterAndRank } from '../lib/fuzzySearch';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useVirtualList } from '../hooks/useVirtualList';
import { FuzzyTableOption, FuzzyTableSearch } from './FuzzyTableSearch';
import { TableDensityToggle } from './TableDensityToggle';
import { ScrollableSegmentedStrip } from './ui/ScrollableSegmentedStrip';

const LEVEL_LABELS: Record<AccountLevel, string> = {
  group: 'گروه',
  kol: 'کل',
  moein: 'معین',
  tafsili: 'تفصیلی',
};

const CATEGORY_LABELS: Record<AccountCategory, string> = {
  asset: 'دارایی',
  liability: 'بدهی',
  equity: 'حقوق صاحبان سهام',
  revenue: 'درآمد و فروش',
  cogs: 'بهای تمام‌شده',
  expense: 'هزینه',
  memo: 'انتظامی / کنترلی',
};

const CATEGORY_STRIP: Record<
  AccountCategory,
  { border: string; dot: string; label: string }
> = {
  asset: { border: 'border-r-[3px] border-r-sky-500', dot: 'bg-sky-500', label: 'دارایی' },
  liability: { border: 'border-r-[3px] border-r-amber-500', dot: 'bg-amber-500', label: 'بدهی' },
  equity: { border: 'border-r-[3px] border-r-violet-500', dot: 'bg-violet-500', label: 'سرمایه' },
  revenue: { border: 'border-r-[3px] border-r-emerald-500', dot: 'bg-emerald-500', label: 'درآمد' },
  cogs: { border: 'border-r-[3px] border-r-orange-500', dot: 'bg-orange-500', label: 'بهای تمام‌شده' },
  expense: { border: 'border-r-[3px] border-r-rose-500', dot: 'bg-rose-500', label: 'هزینه' },
  memo: { border: 'border-r-[3px] border-r-slate-400', dot: 'bg-slate-400', label: 'انتظامی' },
};

export const AccountsView: React.FC<{ initialIntent?: string; clearIntent?: () => void }> = ({
  initialIntent,
  clearIntent,
}) => {
  const {
    accounts,
    vouchers,
    trialBalance,
    profile,
    addAccount,
    updateAccount,
    deleteAccount,
    showToast,
  } = useAccounting();
  const unit = profile.currencyUnit;

  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState<'all' | 'cash_bank' | 'ar_ap' | 'pnl'>('all');
  const [selectedCode, setSelectedCode] = useState<string>('10201');
  const [showForm, setShowForm] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);

  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [level, setLevel] = useState<AccountLevel>('moein');
  const [parentCode, setParentCode] = useState('');
  const [category, setCategory] = useState<AccountCategory>('asset');
  const [nature, setNature] = useState<AccountNature>('debit');
  const requiredParentLevel: AccountLevel | null = level === 'kol' ? 'group' : level === 'moein' ? 'kol' : level === 'tafsili' ? 'moein' : null;
  const parentOptions = requiredParentLevel ? accounts.filter((account) => account.level === requiredParentLevel) : [];
  const hierarchyPath = useMemo(() => {
    const path: Account[] = [];
    let cursor = parentCode ? accounts.find((account) => account.code === parentCode) : undefined;
    while (cursor && path.length < 4) {
      path.unshift(cursor);
      const nextParentCode = cursor.parentCode;
      cursor = nextParentCode ? accounts.find((account) => account.code === nextParentCode) : undefined;
    }
    return path;
  }, [accounts, parentCode]);

  useEffect(() => {
    if (!initialIntent) return;
    if (initialIntent === 'banks-cash') {
      setGroupFilter('cash_bank');
      setSelectedCode('10201');
    } else if (initialIntent === 'new-account') {
      setEditingAccount(null);
      setCode('');
      setTitle('');
      setShowForm(true);
    }
    clearIntent?.();
  }, [initialIntent, clearIntent]);

  const balanceMap = useMemo(() => {
    const map = new Map<string, number>();
    trialBalance.forEach((r) => map.set(r.accountCode, r.balanceDebit - r.balanceCredit));
    return map;
  }, [trialBalance]);

  const accountSearchOptions: FuzzyTableOption[] = useMemo(
    () =>
      [...accounts]
        .sort((a, b) => a.code.localeCompare(b.code))
        .map((a) => {
          const bal = balanceMap.get(a.code) ?? 0;
          return {
            id: a.code,
            code: a.code,
            label: a.title,
            sublabel: `${LEVEL_LABELS[a.level]} · ${CATEGORY_LABELS[a.category]}`,
            meta: bal === 0 ? 'مانده صفر' : `${formatMoney(Math.abs(bal), unit, false)} ${bal > 0 ? 'بد' : 'بس'}`,
            metaTone: bal < 0 ? 'positive' : 'default',
            keywords: `${a.code} ${a.title} ${LEVEL_LABELS[a.level]} ${CATEGORY_LABELS[a.category]}`,
          };
        }),
    [accounts, balanceMap, unit]
  );

  const groupScopedAccounts = useMemo(
    () =>
      [...accounts]
        .filter((a) => {
          if (groupFilter === 'cash_bank' && !(a.code.startsWith('101') || a.code.startsWith('102'))) {
            return false;
          }
          if (
            groupFilter === 'ar_ap' &&
            !(a.code.startsWith('103') || a.code.startsWith('104') || a.code.startsWith('301') || a.code.startsWith('302'))
          ) {
            return false;
          }
          if (
            groupFilter === 'pnl' &&
            !(a.category === 'revenue' || a.category === 'cogs' || a.category === 'expense')
          ) {
            return false;
          }
          return true;
        })
        .sort((a, b) => a.code.localeCompare(b.code)),
    [accounts, groupFilter]
  );

  const debouncedSearch = useDebouncedValue(search, 90);

  const filtered = useMemo(() => {
    const ranked = fuzzyFilterAndRank(groupScopedAccounts, debouncedSearch, (a) => [
      { text: a.code, weight: 1.45 },
      { text: a.title, weight: 1.25 },
      { text: LEVEL_LABELS[a.level], weight: 0.85 },
      { text: CATEGORY_LABELS[a.category], weight: 0.85 },
    ]);
    return ranked.map((r) => r.item);
  }, [groupScopedAccounts, debouncedSearch]);

  const selectedAccount = accounts.find((a) => a.code === selectedCode);
  const ledger = useMemo(
    () => (selectedCode ? computeAccountLedger(selectedCode, vouchers) : []),
    [selectedCode, vouchers]
  );

  const accountsVirtualList = useVirtualList({
    itemCount: filtered.length,
    estimateRowHeight: 42,
    overscan: 4,
    lazyBuffer: 12,
    minItemsToVirtualize: 25,
    fallbackViewportHeight: 540,
  });

  const quickLedgerVirtualList = useVirtualList({
    itemCount: ledger.length,
    estimateRowHeight: 44,
    overscan: 4,
    lazyBuffer: 12,
    minItemsToVirtualize: 25,
    fallbackViewportHeight: 480,
  });

  const openEdit = (acc: Account) => {
    setEditingAccount(acc);
    setCode(acc.code);
    setTitle(acc.title);
    setLevel(acc.level);
    setParentCode(acc.parentCode || '');
    setCategory(acc.category);
    setNature(acc.nature);
    setShowForm(true);
  };

  const openCreate = () => {
    setEditingAccount(null);
    setCode('');
    setTitle('');
    setLevel('moein');
    setParentCode('');
    setCategory('asset');
    setNature('debit');
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast('عنوان حساب الزامی است.');
      return;
    }

    const cleanParentCode = normalizeDigitsToAscii(parentCode).replace(/\D/g, '');
    if (requiredParentLevel) {
      const parent = accounts.find((account) => account.code === cleanParentCode);
      if (!parent || parent.level !== requiredParentLevel) {
        showToast(`برای سطح ${LEVEL_LABELS[level]} باید یک حساب والد از سطح ${LEVEL_LABELS[requiredParentLevel]} انتخاب کنید.`);
        return;
      }
    } else if (cleanParentCode) {
      showToast('حساب گروه نباید حساب والد داشته باشد.');
      return;
    }

    if (editingAccount) {
      if (cleanParentCode === editingAccount.code) {
        showToast('یک حساب نمی‌تواند والد خودش باشد.');
        return;
      }
      await updateAccount(editingAccount.id, {
        title: title.trim(),
        parentCode: cleanParentCode || undefined,
        category,
        nature,
      });
      setEditingAccount(null);
      setShowForm(false);
      return;
    }

    const cleanCode = normalizeDigitsToAscii(code).replace(/\D/g, '');
    if (!/^\d{1,12}$/.test(cleanCode)) {
      showToast('کد عددی حساب را وارد کنید.');
      return;
    }
    if (accounts.some((a) => a.code === cleanCode)) {
      showToast('این کد حساب قبلاً در کدینگ ثبت شده است.');
      return;
    }
    await addAccount({
      code: cleanCode,
      title: title.trim(),
      level,
      parentCode: cleanParentCode || undefined,
      category,
      nature,
      isSystem: false,
    });
    setCode('');
    setTitle('');
    setShowForm(false);
  };

  return (
    <div className="spatial-accounts-view space-y-6" dir="rtl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#141C27] dark:text-[#F8FAFC] tracking-tight">
            سرفصل‌های حسابداری، کدینگ، صندوق و بانک‌ها
          </h1>
          <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-1">
            تعریف، ویرایش و حذف حساب‌های کل، معین و تفصیلی (بانک‌ها، صندوق، تنخواه و سرفصل‌های حسابداری) با مرور آنی گردش
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex w-full sm:w-auto justify-center items-center gap-2 px-4 py-3 sm:py-2.5 text-xs font-bold text-white dark:text-[#00354A] bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 rounded-xl cyan-glow whitespace-nowrap cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>تعریف حساب / بانک جدید</span>
        </button>
      </div>

      {/* Category Quick Tabs */}
      <ScrollableSegmentedStrip
        size="sm"
        aria-label="فیلتر سرفصل‌های حسابداری"
        tabWidth="156px"
        centerWhenFits={false}
        value={groupFilter}
        onValueChange={(v) => setGroupFilter(v as 'all' | 'cash_bank' | 'ar_ap' | 'pnl')}
        items={[
          { id: 'pnl', label: 'درآمدها و هزینه‌ها' },
          { id: 'ar_ap', label: 'بدهکاران، بستانکاران و اسناد' },
          { id: 'cash_bank', label: 'صندوق، تنخواه و بانک‌ها' },
          { id: 'all', label: 'همه سرفصل‌ها' },
        ].map((t) => ({
          value: t.id,
          label: t.label,
        }))}
      />

      {showForm && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 glass-panel active-card-glow rounded-[22px] p-3 sm:p-5 space-y-4"
        >
          <div className="flex items-start sm:items-center justify-between gap-3 border-b border-slate-200/70 dark:border-white/[0.10] pb-3">
            <h2 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
              {editingAccount
                ? `ویرایش سرفصل کد ${editingAccount.code}`
                : 'افزودن حساب یا حساب بانکی جدید به کدینگ'}
            </h2>
            {!editingAccount && accounts.length > 0 && (
              <button
                type="button"
                onClick={() => setCode(accounts[0].code)}
                className="hidden sm:inline-flex min-h-[36px] items-center rounded-full border border-amber-400/30 bg-amber-400/10 px-3 text-[10px] font-semibold text-amber-700 dark:text-amber-300"
              >
                تست خطای کد تکراری
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingAccount(null);
              }}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl glass-pill text-slate-600 dark:text-slate-300 hover:text-[#00668A] dark:hover:text-[#67E8F9] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <div>
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">کد حساب (فقط عدد)</label>
              <input
                value={code}
                disabled={!!editingAccount}
                onChange={(e) => setCode(e.target.value)}
                placeholder="ورود کد عددی سرفصل"
                className="w-full min-h-[44px] px-3 py-2 font-code rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-cyan-400/35 disabled:opacity-60"
              />
              <div className="mt-1 text-[10px] text-slate-500 dark:text-[#94A3B8]">کد یکتا در درخت کدینگ</div>
            </div>
            <div className="md:col-span-2">
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">عنوان حساب</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="ورود نام حساب یا بانک"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
              />
              <div className="mt-1 text-[10px] text-slate-500 dark:text-[#94A3B8]">عنوان نمایشی در اسناد و دفاتر</div>
            </div>
            <div>
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">سطح</label>
              <select
                value={level}
                disabled={!!editingAccount}
                onChange={(e) => setLevel(e.target.value as AccountLevel)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-cyan-400/35 disabled:opacity-60"
              >
                {Object.entries(LEVEL_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">گروه مالی</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AccountCategory)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">ماهیت</label>
              <select
                value={nature}
                onChange={(e) => setNature(e.target.value as AccountNature)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
              >
                <option value="debit">بدهکار</option>
                <option value="credit">بستانکار</option>
                <option value="both">دوطرفه</option>
              </select>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-between gap-3 pt-3 border-t border-slate-200/60 dark:border-white/[0.08]">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-xs min-w-0">
              <label className="text-slate-600 dark:text-[#94A3B8]" htmlFor="account-parent-code">حساب والد:</label>
              <select
                id="account-parent-code"
                value={parentCode}
                disabled={!requiredParentLevel}
                onChange={(e) => setParentCode(e.target.value)}
                className="w-full sm:w-52 max-w-full min-h-[44px] px-2.5 py-2 font-code rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] disabled:opacity-60"
              >
                <option value="">{requiredParentLevel ? 'انتخاب حساب والد' : 'بدون والد (حساب گروه)'}</option>
                {parentOptions.map((parent) => (
                  <option key={parent.code} value={parent.code}>{parent.code} — {parent.title}</option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="w-full sm:w-auto min-h-[44px] px-5 py-3 sm:py-2 text-xs font-bold text-white dark:text-[#00354A] bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 rounded-xl cyan-glow cursor-pointer transition-colors"
            >
              {editingAccount ? 'ذخیره تغییرات' : 'ذخیره در کدینگ'}
            </button>
          </div>
        </form>

        <aside
          aria-label="پیش‌نمایش زنده درخت کدینگ"
          className="lg:col-span-4 glass-panel rounded-[22px] p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-white/[0.10] pb-3">
            <div>
              <h3 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">پیش‌نمایش درخت کدینگ حسابداری</h3>
              <p className="mt-1 text-[10px] text-slate-500 dark:text-[#94A3B8]">مسیر حساب بر اساس والد انتخاب‌شده</p>
            </div>
            <span className="rounded-full border border-cyan-400/25 bg-cyan-400/10 px-2 py-1 text-[10px] text-cyan-700 dark:text-cyan-200">
              زنده
            </span>
          </div>

          <div className="space-y-2">
            {hierarchyPath.length > 0 ? hierarchyPath.map((node) => (
              <div key={node.id} className="rounded-xl border border-white/10 bg-white/40 dark:bg-[#0B131E]/45 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-code text-xs font-bold text-[#00668A] dark:text-[#67E8F9]">{toPersianDigits(node.code)}</span>
                  <span className="text-[10px] text-slate-500 dark:text-[#94A3B8]">{LEVEL_LABELS[node.level]}</span>
                </div>
                <p className="mt-1 text-xs font-semibold text-[#141C27] dark:text-[#F8FAFC]">{node.title}</p>
              </div>
            )) : (
              <div className="rounded-xl border border-dashed border-slate-300/70 dark:border-white/15 p-3 text-[11px] text-slate-500 dark:text-[#94A3B8]">
                {requiredParentLevel
                  ? `برای نمایش مسیر سطح ${LEVEL_LABELS[level]}، حساب والد را انتخاب کنید.`
                  : 'این حساب در سطح گروه قرار می‌گیرد و والد ندارد.'}
              </div>
            )}

            <div className="rounded-xl border border-cyan-400/40 bg-cyan-400/10 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-code text-xs font-bold text-[#00668A] dark:text-[#67E8F9]">
                  {code.trim() ? toPersianDigits(normalizeDigitsToAscii(code).replace(/\D/g, '')) : '—'}
                </span>
                <span className="rounded-full bg-cyan-400/15 px-2 py-0.5 text-[10px] text-cyan-700 dark:text-cyan-200">
                  {LEVEL_LABELS[level]}
                </span>
              </div>
              <p className="mt-1 text-xs font-bold text-[#141C27] dark:text-[#F8FAFC]">
                {title.trim() || 'عنوان حساب جدید'}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] text-slate-600 dark:text-[#94A3B8]">
                <span>{CATEGORY_LABELS[category]}</span>
                <span>·</span>
                <span>{nature === 'debit' ? 'بدهکار' : nature === 'credit' ? 'بستانکار' : 'دوطرفه'}</span>
              </div>
            </div>
          </div>
          <p className="text-[10px] leading-5 text-slate-500 dark:text-[#94A3B8]">
            این پیش‌نمایش فقط ساختار حساب‌های ثبت‌شده و مقادیر فرم جاری را نشان می‌دهد؛ تا زمان ذخیره، تغییری در کدینگ ثبت نمی‌شود.
          </p>
        </aside>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Accounts Tree Table */}
        <div className="xl:col-span-7 glass-panel rounded-[22px] overflow-hidden">
          <div className="p-3.5 border-b border-slate-200/70 dark:border-white/[0.10] flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="flex-1 min-w-0">
              <FuzzyTableSearch
                options={accountSearchOptions}
                query={search}
                onQueryChange={setSearch}
                totalCount={groupScopedAccounts.length}
                matchedCount={filtered.length}
                entityLabel="حساب"
                onSelect={(opt) => setSelectedCode(opt.id)}
                placeholder="جستجوی فازی سرفصل یا بانک (کد مثل ۱۰۲ یا عنوان حساب)..."
                emptyText="سرفصلی با این کد یا عنوان یافت نشد."
              />
            </div>
            <TableDensityToggle variant="segmented" rowCount={filtered.length} />
          </div>
          {/* Subtle Category Color Strip Legend */}
          <div className="px-3.5 py-2 border-b border-slate-200/60 dark:border-white/[0.08] bg-white/40 dark:bg-[#0B131E]/45 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-slate-600 dark:text-[#94A3B8]">
            {(Object.keys(CATEGORY_STRIP) as AccountCategory[]).map((cat) => (
              <span key={cat} className="inline-flex items-center gap-1 whitespace-nowrap">
                <span className={`w-2 h-2 rounded-xs ${CATEGORY_STRIP[cat].dot}`} />
                <span>{CATEGORY_STRIP[cat].label}</span>
              </span>
            ))}
          </div>
          <div ref={accountsVirtualList.containerRef} className="max-h-[560px] overflow-auto">
            <table className="w-full min-w-[520px] text-right text-xs border-collapse">
              <thead className="sticky top-0 bg-white/90 dark:bg-[#0B131E]/90 backdrop-blur-md border-b border-slate-200/70 dark:border-white/[0.10] text-slate-600 dark:text-[#94A3B8] z-10">
                <tr>
                  <th className="py-2.5 px-4">کد</th>
                  <th className="py-2.5 px-4">عنوان حساب</th>
                  <th className="py-2.5 px-4">سطح</th>
                  <th className="py-2.5 px-4 text-left">مانده جاری</th>
                  <th className="py-2.5 px-3">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.08]">
                {accountsVirtualList.topPadding > 0 && (
                  <tr aria-hidden="true">
                    <td colSpan={5} style={{ height: `${accountsVirtualList.topPadding}px`, padding: 0, border: 0 }} />
                  </tr>
                )}
                {filtered
                  .slice(accountsVirtualList.visibleStart, accountsVirtualList.visibleEnd)
                  .map((a) => {
                  const bal = balanceMap.get(a.code) ?? 0;
                  const strip = CATEGORY_STRIP[a.category];
                  const depth =
                    a.level === 'group' ? 0 : a.level === 'kol' ? 1 : a.level === 'moein' ? 2 : 3;
                  return (
                    <tr
                      key={a.id}
                      onClick={() => setSelectedCode(a.code)}
                      className={`cursor-pointer transition-colors ${
                        selectedCode === a.code
                          ? 'bg-sky-100/75 dark:bg-sky-400/15'
                          : a.level === 'group'
                            ? 'bg-slate-50/70 dark:bg-[#0B131E]/55 hover:bg-sky-50/60 dark:hover:bg-white/[0.05]'
                            : 'hover:bg-sky-50/55 dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      <td
                        className={`py-2.5 px-4 font-code text-[#00668A] dark:text-[#67E8F9] font-semibold ${strip.border}`}
                        title={CATEGORY_LABELS[a.category]}
                      >
                        {a.code}
                      </td>
                      <td className="py-2.5 px-4 text-[#141C27] dark:text-[#F8FAFC]">
                        <div
                          className={`flex items-center gap-1.5 ${
                            a.level === 'group'
                              ? 'font-bold'
                              : a.level === 'kol'
                                ? 'font-semibold'
                                : 'font-normal'
                          }`}
                          style={{ paddingRight: `${depth * 14}px` }}
                        >
                          {depth > 0 && (
                            <span
                              aria-hidden="true"
                              className="inline-flex items-center text-slate-300 dark:text-white/20 select-none shrink-0"
                            >
                              <span className="inline-block w-2.5 h-3.5 border-r border-b border-slate-300 dark:border-white/20 rounded-br-[3px] -mt-2" />
                            </span>
                          )}
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${strip.dot}`} />
                          <span>{a.title}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-[#94A3B8]">{LEVEL_LABELS[a.level]}</td>
                      <td className="py-2.5 px-4 text-left font-code tabular-nums">
                        {bal === 0 ? (
                          <span className="text-slate-500 dark:text-[#94A3B8]">—</span>
                        ) : (
                          <span
                            className={
                              bal > 0
                                ? 'text-[#141C27] dark:text-[#F8FAFC] font-medium'
                                : 'text-emerald-700 dark:text-[#34D399] font-medium'
                            }
                          >
                            {formatMoney(Math.abs(bal), unit, false)} {bal > 0 ? 'بد' : 'بس'}
                          </span>
                        )}
                      </td>
                      <td
                        className="py-2.5 px-3 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => openEdit(a)}
                            title="ویرایش عنوان و مشخصات"
                            className="p-1.5 rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-[#00668A] dark:hover:text-[#67E8F9] hover:bg-sky-100/70 dark:hover:bg-sky-400/15 cursor-pointer transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {!a.isSystem && (
                            <button
                              onClick={() => {
                                void requestFinancialConfirm({
                                  title: 'حذف حساب از کدینگ',
                                  message: `حساب «${a.title}» حذف شود؟ سابقه گردش و حساب‌های فرزند مانع حذف خواهند شد.`,
                                  confirmLabel: 'حذف حساب',
                                  tone: 'danger',
                                  details: [
                                    { label: 'کد حساب', value: toPersianDigits(a.code) },
                                    { label: 'عنوان', value: a.title },
                                  ],
                                }).then((ok) => {
                                  if (ok) void deleteAccount(a.id);
                                });
                              }}
                              title="حذف حساب"
                              className="p-1.5 rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-rose-700 dark:hover:text-[#FB7185] hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {accountsVirtualList.bottomPadding > 0 && (
                  <tr aria-hidden="true">
                    <td colSpan={5} style={{ height: `${accountsVirtualList.bottomPadding}px`, padding: 0, border: 0 }} />
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Selected Account Quick Ledger */}
        <div className="xl:col-span-5 glass-panel active-card-glow rounded-[22px] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/[0.10] bg-white/40 dark:bg-[#0B131E]/45">
            <h2 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
              مرور گردش حساب: {selectedAccount?.title ?? selectedCode}
            </h2>
            <p className="text-xs text-[#00668A] dark:text-[#67E8F9] mt-0.5 font-code">
              کد {selectedCode} · {selectedAccount ? CATEGORY_LABELS[selectedAccount.category] : ''}
            </p>
          </div>
          <div ref={quickLedgerVirtualList.containerRef} className="max-h-[500px] overflow-auto">
            {ledger.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-600 dark:text-[#94A3B8]">
                گردشی در اسناد برای این کد حساب ثبت نشده است.
              </div>
            ) : (
              <table className="w-full min-w-[380px] text-right text-xs border-collapse">
                <thead className="sticky top-0 z-10 bg-white/90 dark:bg-[#0B131E]/90 backdrop-blur-md border-b border-slate-200/70 dark:border-white/[0.10] text-slate-600 dark:text-[#94A3B8]">
                  <tr>
                    <th className="py-2 px-3">سند</th>
                    <th className="py-2 px-3">شرح</th>
                    <th className="py-2 px-3 text-left">بدهکار</th>
                    <th className="py-2 px-3 text-left">بستانکار</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.08]">
                  {quickLedgerVirtualList.topPadding > 0 && (
                    <tr aria-hidden="true">
                      <td colSpan={4} style={{ height: `${quickLedgerVirtualList.topPadding}px`, padding: 0, border: 0 }} />
                    </tr>
                  )}
                  {ledger
                    .slice(quickLedgerVirtualList.visibleStart, quickLedgerVirtualList.visibleEnd)
                    .map((row, relIdx) => {
                      const idx = quickLedgerVirtualList.visibleStart + relIdx;
                      return (
                        <tr key={`${row.voucherNumber}-${idx}`} className="hover:bg-sky-50/50 dark:hover:bg-white/[0.04] transition-colors">
                          <td className="py-2.5 px-3 font-code text-[#00668A] dark:text-[#67E8F9] font-semibold">
                            #{toPersianDigits(row.voucherNumber)}
                            <div className="text-[10px] text-slate-500 dark:text-[#94A3B8] font-normal">
                              {toPersianDigits(row.date)}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-[#141C27] dark:text-[#F8FAFC] max-w-[160px] truncate">
                            {row.description}
                          </td>
                          <td className="py-2.5 px-3 text-left font-code tabular-nums text-[#141C27] dark:text-[#F8FAFC]">
                            {row.debit > 0 ? formatMoney(row.debit, unit, false) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-left font-code tabular-nums text-emerald-700 dark:text-[#34D399]">
                            {row.credit > 0 ? formatMoney(row.credit, unit, false) : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  {quickLedgerVirtualList.bottomPadding > 0 && (
                    <tr aria-hidden="true">
                      <td colSpan={4} style={{ height: `${quickLedgerVirtualList.bottomPadding}px`, padding: 0, border: 0 }} />
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
