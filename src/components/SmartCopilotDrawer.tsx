import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpLeft,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  Copy,
  Cpu,
  Layers,
  RefreshCw,
  ScanLine,
  Send,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  TrendingUp,
  WifiOff,
  X,
} from 'lucide-react';
import { Button as GlisseButton, Spinner } from 'glisse';
import { ScrollableSegmentedStrip } from './ui/ScrollableSegmentedStrip';
import { AnimatePresence, motion } from 'framer-motion';
import {
  MODAL_BACKDROP_TRANSITION,
  MODAL_DRAWER_ANIMATE,
  MODAL_DRAWER_RIGHT_EXIT,
  MODAL_DRAWER_RIGHT_INITIAL,
  MODAL_SHEET_SPRING_TRANSITION,
} from '../lib/modalMotion';
import { shouldDismissOnFling } from '../lib/uxMotionPrinciples';
import { detectOptionalBackendServer } from '../lib/staticRuntimeGuard';
import { useAccounting } from '../context/AccountingContext';
import { useWorkspaceExtensions } from '../context/WorkspaceExtensionsContext';
import { ActiveModule } from '../types/accounting';
import { formatCompactMoney, formatMoney, toPersianDigits } from '../shared/format';
import {
  buildCopilotFinancialSnapshot,
  computeCashFlowLiquidityRadar,
  type CopilotLocalSyncMeta,
  SmartCopilotSuggestedAction,
} from '../lib/smartIntelligence';
import {
  localCopilotRespond,
  LocalSlmOptimizationResult,
  runAutonomousAiOptimization,
} from '../lib/localSmallLlm';
import {
  buildPendingApprovalItems,
  computePendingApprovalsSummary,
} from '../lib/pendingApprovalsSummary';
import {
  auditPendingApprovalItems,
  buildDebtorReminderMessages,
  type DebtorReminderItem,
} from '../lib/smartAutomationEngine';

type CopilotEngineMode = 'offline_local' | 'online_gemini';

interface CopilotExecutableAction {
  type:
    | 'finalize_clean_drafts'
    | 'generate_debtor_reminders'
    | 'open_vision_scanner'
    | 'open_whatif_simulator'
    | 'navigate';
  label: string;
  description?: string;
  module?: ActiveModule;
  intent?: string;
}

interface CopilotMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  engineLabel?: string;
  suggestedActions?: SmartCopilotSuggestedAction[];
  executableActions?: CopilotExecutableAction[];
  debtorReminders?: DebtorReminderItem[];
  isError?: boolean;
}

const VALID_MODULES: Set<string> = new Set([
  'dashboard',
  'invoices',
  'vouchers',
  'audit',
  'accounts',
  'parties',
  'inventory',
  'treasury',
  'currencies',
  'commercial',
  'corporate',
  'reports',
  'studio',
  'finance-ops',
  'warehouse-crm',
  'settings',
]);

const MODULE_FA_LABELS: Record<ActiveModule, string> = {
  dashboard: 'داشبورد اجرایی',
  invoices: 'فاکتورها و فروش',
  vouchers: 'اسناد حسابداری و کارتابل',
  audit: 'مرکز حسابرسی (۱۸ کنترل)',
  accounts: 'سرفصل حساب‌ها',
  parties: 'اشخاص و طرف‌حساب‌ها',
  inventory: 'انبارداری و کاردکس',
  treasury: 'خزانه‌داری و چک صیادی',
  currencies: 'امور ارزی و تسعیر',
  commercial: 'بازرگانی، واردات و کارمزدی',
  corporate: 'حقوق، اموال و مراکز هزینه',
  'finance-ops': 'تنخواه، وام و اسناد تکرارشونده',
  'warehouse-crm': 'لات رنگرزی، BOM و اقساط',
  reports: 'گزارش‌های مالی، سود و مودیان',
  studio: 'استودیو برند و چاپ',
  settings: 'تنظیمات و شبکه ۳ دستگاه',
};

const FULL_SYSTEM_CHECKUP_PROMPT = 'چک‌آپ و تحلیل جامع همه ۱۶ بخش سیستم (آفلاین)';

const STARTER_PROMPTS = [
  'اسناد موقت کارتابل را ممیزی کن و موارد بدون خطا را برای دائم‌سازی آماده کن',
  'برای ۳ مشتری با بیشترین بدهی متن یادآوری پرداخت رسمی آماده کن + مرور سنی مطالبات',
  'تحلیل وضعیت نقدینگی ۳۰ روز آینده، چک‌ها و پیشنهاد شبیه‌سازی ریسک',
  'گزارش حسابرسی هوشمند دفاتر، تراز کل و معین و تطبیق انبار با ۱۰۵۰۱',
  'کدام کالاها زیر نقطه سفارش هستند و وضعیت لات‌های رنگرزی و BOM چیست؟',
  'بدهی مالیات ارزش افزوده و تکالیف سامانه مودیان این دوره چیست؟',
  'گزارش حقوق پرسنل، ارزش دفتری اموال ثابت و بودجه مراکز هزینه',
  'وضعیت نرخ ارزها، پرونده‌های واردات و سفارش‌های کارمزدی چیست؟',
  'پایش تنخواه‌گردان، اقساط وام بانکی و وضعیت همگام‌سازی P2P سه دستگاه',
];

function inferLocalExecutableActions(
  prompt: string,
  safeDraftCount: number,
  debtorsCount: number
): CopilotExecutableAction[] {
  const q = prompt.trim();
  const actions: CopilotExecutableAction[] = [];

  if (/(موقت|تأیید|تایید|دائم|کارتابل|سند)/.test(q) && safeDraftCount > 0) {
    actions.push({
      type: 'finalize_clean_drafts',
      label: `تأیید و دائم‌سازی ${toPersianDigits(safeDraftCount)} سند موقت بدون خطا`,
      description: 'فقط اسناد تراز و بدون هشدار ممیزی دائم می‌شوند',
    });
  }

  if (/(بدهی|بدهکار|یادآوری|وصول|مطالبات|پیام|واتساپ|مشتری)/.test(q) && debtorsCount > 0) {
    actions.push({
      type: 'generate_debtor_reminders',
      label: 'تولید پیام یادآوری پرداخت برای ۳ بدهکار اول',
      description: 'متن رسمی آماده کپی با مانده دقیق هر مشتری',
    });
  }

  if (/(اسکن|عکس|تصویر|فیش|قبض|ocr)/i.test(q)) {
    actions.push({
      type: 'open_vision_scanner',
      label: 'باز کردن اسکنر هوشمند تصویر (OCR)',
    });
  }

  if (/(شبیه|ارز|نقدینگی|سناریو|تأخیر|تاخیر|چه می‌شود|چه میشود)/.test(q)) {
    actions.push({
      type: 'open_whatif_simulator',
      label: 'باز کردن شبیه‌ساز «چه می‌شود اگر؟»',
    });
  }

  if (/(دلار|یورو|درهم|تسعیر|ارز)/.test(q)) {
    actions.push({
      type: 'navigate',
      module: 'currencies',
      intent: 'revaluation',
      label: 'اجرای تسعیر ارز پایان دوره',
    });
  }

  if (/(حقوق|دستمزد|پرسنل|اموال|استهلاک|مرکز هزینه)/.test(q)) {
    actions.push({
      type: 'navigate',
      module: 'corporate',
      intent: /(اموال|استهلاک)/.test(q) ? 'assets' : 'payroll',
      label: 'ورود به بخش حقوق، اموال و مراکز هزینه',
    });
  }

  if (/(تنخواه|وام|تسهیلات|تکرارشونده|قسط)/.test(q)) {
    actions.push({
      type: 'navigate',
      module: 'finance-ops',
      intent: /وام|تسهیلات/.test(q) ? 'loans' : 'petty-cash',
      label: 'مدیریت تنخواه و اقساط وام',
    });
  }

  if (/(لات|رنگرزی|بافندگی|bom|فرمول|امانی|اقساطی|رزرو)/.test(q)) {
    actions.push({
      type: 'navigate',
      module: 'warehouse-crm',
      label: 'مشاهده لات‌های رنگرزی، BOM و فروش اقساطی',
    });
  }

  if (/(سینک|همگام|p2p|بکاپ|پشتیبان|دستگاه|پوشه)/i.test(q)) {
    actions.push({
      type: 'navigate',
      module: 'settings',
      intent: 'local-folder-mesh',
      label: 'مدیریت همگام‌سازی ۳ دستگاه و پشتیبان محلی',
    });
  }

  return actions;
}

export const SmartCopilotDrawer: React.FC<{
  open: boolean;
  onClose: () => void;
  onNavigate: (mod: ActiveModule, intent?: string, subKey?: string) => void;
  activeModule?: ActiveModule;
  localSyncMeta?: CopilotLocalSyncMeta;
}> = ({ open, onClose, onNavigate, activeModule, localSyncMeta }) => {
  const {
    profile,
    accounts,
    trialBalance,
    incomeStatement,
    balanceSheet,
    products,
    parties,
    partyBalances,
    cheques,
    vouchers,
    invoices,
    employees,
    assets,
    costCenters,
    currencies,
    exchangeRates,
    salesOrders,
    importDossiers,
    subcontractJobs,
    auditReport,
    activeOperator,
    finalizeVoucher,
    showToast,
  } = useAccounting();

  const {
    reservedInvoices,
    warehouseSlips,
    pettyCashItems,
    pettyCashCeilingIrr,
    bankLoans,
    recurringTemplates,
    dyeLots,
    bomFormulas,
    installmentPlans,
  } = useWorkspaceExtensions();

  const unit = profile.currencyUnit;
  const [engineMode, setEngineMode] = useState<CopilotEngineMode>('offline_local');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [executingActionKey, setExecutingActionKey] = useState<string | null>(null);
  const [copiedReminderId, setCopiedReminderId] = useState<string | null>(null);
  const [messages, setMessages] = useState<CopilotMessage[]>([]);
  const [aiOptResult, setAiOptResult] = useState<LocalSlmOptimizationResult | null>(null);
  const [showAiOptPanel, setShowAiOptPanel] = useState(false);
  const [optimizingAi, setOptimizingAi] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const executeAutonomousEvaluation = () => {
    setOptimizingAi(true);
    try {
      const res = runAutonomousAiOptimization({
        workspaceAccountTitles: accounts.map((a) => a.title),
        workspacePartyNames: parties.map((p) => p.name),
        workspaceProductNames: products.map((p) => p.name),
        persist: true,
      });
      setAiOptResult(res);
    } finally {
      setOptimizingAi(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    executeAutonomousEvaluation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, accounts.length, parties.length, products.length]);

  const liquidity = useMemo(
    () =>
      trialBalance
        .filter((r) => r.accountCode.startsWith('101') || r.accountCode.startsWith('102'))
        .reduce((s, r) => s + r.balanceDebit - r.balanceCredit, 0),
    [trialBalance]
  );

  const radar = useMemo(
    () => computeCashFlowLiquidityRadar({ currentLiquidity: liquidity, cheques }),
    [liquidity, cheques]
  );

  const pendingSummary = useMemo(
    () =>
      computePendingApprovalsSummary({
        vouchers,
        invoices,
        reservedInvoices,
        importDossiers,
        salesOrders,
        subcontractJobs,
        warehouseSlips,
        pettyCashItems,
      }),
    [
      vouchers,
      invoices,
      reservedInvoices,
      importDossiers,
      salesOrders,
      subcontractJobs,
      warehouseSlips,
      pettyCashItems,
    ]
  );

  const pendingItems = useMemo(() => buildPendingApprovalItems(pendingSummary), [pendingSummary]);

  const riskAuditMap = useMemo(
    () =>
      auditPendingApprovalItems(pendingItems, {
        vouchers,
        invoices,
        parties,
        partyBalances,
        products,
      }),
    [pendingItems, vouchers, invoices, parties, partyBalances, products]
  );

  const safeDraftVoucherIds = useMemo(
    () =>
      pendingItems
        .filter((i) => riskAuditMap.get(i.id)?.eligibleForBatchAutoApprove)
        .map((i) => i.id),
    [pendingItems, riskAuditMap]
  );

  const topDebtorReminders = useMemo(
    () =>
      buildDebtorReminderMessages({
        parties,
        partyBalances,
        companyName: profile.companyName,
        unit,
        limit: 3,
      }),
    [parties, partyBalances, profile.companyName, unit]
  );

  const draftVouchersCount = pendingSummary.draftVouchersCount;
  const lowStockCount = useMemo(
    () => products.filter((p) => p.stock <= p.reorderPoint).length,
    [products]
  );

  const snapshot = useMemo(
    () =>
      buildCopilotFinancialSnapshot({
        companyName: profile.companyName,
        fiscalYear: profile.fiscalYear,
        currencyUnit: profile.currencyUnit,
        liquidity,
        netSales: incomeStatement.netSales,
        grossProfit: incomeStatement.grossProfit,
        netProfit: incomeStatement.netProfit,
        grossMarginPct: incomeStatement.grossMarginPct,
        netMarginPct: incomeStatement.netMarginPct,
        totalAssets: balanceSheet.totalAssets,
        totalLiabilities: balanceSheet.totalLiabilities,
        totalEquity: balanceSheet.totalEquity,
        trialBalance,
        products,
        parties,
        partyBalances,
        cheques,
        vouchers,
        invoices,
        auditScore: auditReport.score,
        auditErrors: auditReport.errorCount,
        auditWarnings: auditReport.warningCount,
        auditFindings: auditReport.checks
          .filter((c) => c.status !== 'pass')
          .map((c) => ({
            id: c.id,
            title: c.title,
            severity: c.status === 'error' ? ('error' as const) : ('warning' as const),
            details: c.details.length > 0 ? c.details.join('؛ ') : c.summary,
          })),
        openSalesOrdersCount: salesOrders.filter(
          (o) => o.status !== 'invoiced' && o.status !== 'cancelled'
        ).length,
        dispatchedUninvoicedOrdersCount: salesOrders.filter((o) => o.status === 'dispatched').length,
        openImportDossiersCount: importDossiers.filter((d) => d.status !== 'cleared').length,
        activeSubcontractJobsCount: subcontractJobs.filter((j) => j.status === 'sent').length,
        accounts,
        employees,
        assets,
        costCenters,
        currencies,
        exchangeRates,
        importDossiersList: importDossiers,
        salesOrdersList: salesOrders,
        subcontractJobsList: subcontractJobs,
        reservedInvoices,
        pettyCashItems,
        pettyCashCeilingIrr,
        bankLoans,
        recurringTemplates,
        dyeLots,
        warehouseSlips,
        bomFormulas,
        installmentPlans,
        localSyncMeta,
      }),
    [
      profile,
      liquidity,
      incomeStatement,
      balanceSheet,
      trialBalance,
      products,
      parties,
      partyBalances,
      cheques,
      vouchers,
      invoices,
      accounts,
      employees,
      assets,
      costCenters,
      currencies,
      exchangeRates,
      salesOrders,
      importDossiers,
      subcontractJobs,
      reservedInvoices,
      pettyCashItems,
      pettyCashCeilingIrr,
      bankLoans,
      recurringTemplates,
      dyeLots,
      warehouseSlips,
      bomFormulas,
      installmentPlans,
      localSyncMeta,
      auditReport,
    ]
  );

  const activeModuleLabel = activeModule ? MODULE_FA_LABELS[activeModule] : undefined;
  const currentSectionPrompt = activeModuleLabel
    ? `تحلیل هوشمند همین بخش (${activeModuleLabel})`
    : undefined;

  const scrollToBottom = () => {
    setTimeout(() => {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    }, 50);
  };

  const handleCopyReminder = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedReminderId(id);
      showToast('متن یادآوری پرداخت در حافظه کپی شد.', 'success');
      setTimeout(() => setCopiedReminderId((p) => (p === id ? null : p)), 2000);
    } catch {
      showToast('دسترسی به حافظه کلیپ‌بورد مسدود است.', 'warning');
    }
  };

  const handleExecuteAction = async (action: CopilotExecutableAction, actionKey: string) => {
    if (action.type === 'navigate') {
      const targetMod =
        action.module && VALID_MODULES.has(action.module) ? action.module : 'dashboard';
      onClose();
      onNavigate(targetMod, action.intent);
      return;
    }

    if (action.type === 'open_vision_scanner') {
      onClose();
      onNavigate('dashboard', 'vision-scan', 'dashboard');
      return;
    }

    if (action.type === 'open_whatif_simulator') {
      onClose();
      onNavigate('dashboard', 'intelligence', 'dashboard');
      return;
    }

    if (action.type === 'generate_debtor_reminders') {
      if (topDebtorReminders.length === 0) {
        setMessages((prev) => [
          ...prev,
          {
            id: `act-${Date.now()}`,
            role: 'model',
            text: 'در حال حاضر مشتری با مانده بدهی فعال برای ارسال یادآوری یافت نشد.',
            engineLabel: 'اجرای مستقیم اکشن',
          },
        ]);
        scrollToBottom();
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `rem-${Date.now()}`,
          role: 'model',
          text: `متن رسمی یادآوری پرداخت برای ${toPersianDigits(topDebtorReminders.length)} مشتری با بیشترین مانده بدهی آماده شد (روی دکمه کپی کلیک کنید):`,
          engineLabel: 'اجرای مستقیم اکشن',
          debtorReminders: topDebtorReminders,
        },
      ]);
      scrollToBottom();
      return;
    }

    if (action.type === 'finalize_clean_drafts') {
      if (!activeOperator.permissions.canFinalizeVoucher) {
        showToast('کاربر فعلی مجوز دائم‌سازی اسناد حسابداری را ندارد.', 'warning');
        return;
      }
      if (safeDraftVoucherIds.length === 0) {
        setMessages((prev) => [
          ...prev,
          {
            id: `act-${Date.now()}`,
            role: 'model',
            text:
              draftVouchersCount > 0
                ? 'تمامی اسناد موقت فعلی دارای هشدار ممیزی (نامتوازن، تکراری یا ریسک اعتبار) هستند و نیاز به بررسی دستی دارند.'
                : 'هیچ سند موقتی برای دائم‌سازی در کارتابل وجود ندارد.',
            engineLabel: 'ممیزی پیش از تأیید',
          },
        ]);
        scrollToBottom();
        return;
      }

      setExecutingActionKey(actionKey);
      try {
        let finalizedCount = 0;
        for (const vid of safeDraftVoucherIds) {
          await finalizeVoucher(vid);
          finalizedCount += 1;
        }
        const remainingRisky = Math.max(0, draftVouchersCount - finalizedCount);
        const msg =
          remainingRisky > 0
            ? `${toPersianDigits(finalizedCount)} سند موقت بدون خطا با موفقیت دائم‌سازی شد. ${toPersianDigits(remainingRisky)} سند دارای هشدار ممیزی برای بررسی دستی باقی ماند.`
            : `${toPersianDigits(finalizedCount)} سند موقت بدون خطا با موفقیت دائم‌سازی شد و کارتابل اسناد موقت پاک شد.`;
        showToast(msg, 'success');
        setMessages((prev) => [
          ...prev,
          {
            id: `fin-${Date.now()}`,
            role: 'model',
            text: msg,
            engineLabel: 'اجرای مستقیم اکشن',
          },
        ]);
        scrollToBottom();
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'خطا در دائم‌سازی گروهی اسناد.',
          'warning'
        );
      } finally {
        setExecutingActionKey(null);
      }
    }
  };

  const sendQuestion = async (questionText: string, overrideMode?: CopilotEngineMode) => {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    const activeMode = overrideMode ?? engineMode;
    const userMsg: CopilotMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);
    scrollToBottom();

    try {
      const canUseServerAi =
        activeMode === 'online_gemini'
          ? await detectOptionalBackendServer()
          : false;

      if (canUseServerAi) {
        const enrichedSnapshot = {
          ...snapshot,
          activeModule,
          pendingApprovals: {
            totalPendingCount: pendingSummary.totalPendingCount,
            draftVouchersCount: pendingSummary.draftVouchersCount,
            safeDraftVouchersCount: safeDraftVoucherIds.length,
            unbalancedDraftCount: pendingSummary.unbalancedDraftCount,
            pendingInvoicesCount: pendingSummary.pendingInvoicesCount,
            pendingImportsCount: pendingSummary.pendingImportsCount,
          },
          topDebtors: topDebtorReminders.map((d) => ({
            name: d.partyName,
            balanceIrr: d.balanceIrr,
            overCreditLimit: d.overCreditLimit,
          })),
        };

        const resp = await fetch('/api/ai/copilot', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'HolooApex',
          },
          body: JSON.stringify({
            message: trimmed,
            history: messages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
            snapshot: enrichedSnapshot,
          }),
        });

        const payload = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          reply?: string;
          error?: string;
          actions?: Array<{
            type?: string;
            label?: string;
            description?: string;
            module?: string;
            intent?: string;
          }>;
        };

        if (!resp.ok || !payload.reply) {
          const localData = localCopilotRespond({
            message: trimmed,
            snapshot,
            activeModule,
          });
          const localExecActions = inferLocalExecutableActions(
            trimmed,
            safeDraftVoucherIds.length,
            topDebtorReminders.length
          );
          setMessages((prev) => [
            ...prev,
            {
              id: `m-${Date.now()}`,
              role: 'model',
              text: localData.reply || 'پاسخی تولید نشد.',
              engineLabel: 'موتور بومی Local-SLM v3.0 (جایگزین آفلاین)',
              suggestedActions: Array.isArray(localData.suggestedActions)
                ? localData.suggestedActions
                : undefined,
              executableActions: localExecActions.length > 0 ? localExecActions : undefined,
            },
          ]);
          return;
        }

        const parsedActions: CopilotExecutableAction[] = Array.isArray(payload.actions)
          ? payload.actions
              .filter(
                (a): a is Required<Pick<typeof a, 'type' | 'label'>> & typeof a =>
                  Boolean(a && typeof a.type === 'string' && typeof a.label === 'string')
              )
              .map((a) => ({
                type:
                  a.type === 'finalize_clean_drafts' ||
                  a.type === 'generate_debtor_reminders' ||
                  a.type === 'open_vision_scanner' ||
                  a.type === 'open_whatif_simulator' ||
                  a.type === 'navigate'
                    ? a.type
                    : 'navigate',
                label: a.label,
                description: a.description,
                module:
                  a.module && VALID_MODULES.has(a.module)
                    ? (a.module as ActiveModule)
                    : undefined,
                intent: a.intent,
              }))
          : [];

        const fallbackLocalActions =
          parsedActions.length === 0
            ? inferLocalExecutableActions(trimmed, safeDraftVoucherIds.length, topDebtorReminders.length)
            : [];

        setMessages((prev) => [
          ...prev,
          {
            id: `m-${Date.now()}`,
            role: 'model',
            text: payload.reply || 'پاسخی تولید نشد.',
            engineLabel: 'هوش مصنوعی آنلاین (Gemini)',
            executableActions: parsedActions.length > 0 ? parsedActions : fallbackLocalActions,
          },
        ]);
      } else {
        const data = localCopilotRespond({
          message: trimmed,
          snapshot,
          activeModule,
        });
        const localExecActions = inferLocalExecutableActions(
          trimmed,
          safeDraftVoucherIds.length,
          topDebtorReminders.length
        );
        setMessages((prev) => [
          ...prev,
          {
            id: `m-${Date.now()}`,
            role: 'model',
            text: data.reply || 'پاسخی تولید نشد.',
            engineLabel: 'موتور بومی آفلاین (Local-SLM v3.0 · ۱۶ بخش)',
            suggestedActions: Array.isArray(data.suggestedActions)
              ? data.suggestedActions
              : undefined,
            executableActions: localExecActions.length > 0 ? localExecActions : undefined,
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'model',
          text:
            activeMode === 'online_gemini'
              ? 'خطا در اتصال به سرویس هوش مصنوعی آنلاین. می‌توانید با تغییر حالت به «موتور بومی (آفلاین)» بدون نیاز به اینترنت ادامه دهید.'
              : 'خطا در تحلیل محلی دفاتر مالی.',
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
      scrollToBottom();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          dir="ltr"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={MODAL_BACKDROP_TRANSITION}
          className="fixed inset-0 z-[80] flex justify-end overflow-hidden no-print"
        >
          <div
            className="flex-1 bg-slate-950/40 backdrop-blur-[1px]"
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.aside
            dir="rtl"
            initial={MODAL_DRAWER_RIGHT_INITIAL}
            animate={MODAL_DRAWER_ANIMATE}
            exit={MODAL_DRAWER_RIGHT_EXIT}
            transition={MODAL_SHEET_SPRING_TRANSITION}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={{ left: 0.14, right: 0.5 }}
            onDragEnd={(_, info) => {
              if (shouldDismissOnFling(info, 'x', 1)) {
                onClose();
              }
            }}
            role="dialog"
            aria-modal="true"
            aria-label="دستیار هوشمند"
            className="relative z-10 w-full max-w-lg min-w-0 max-h-[100dvh] h-[100dvh] overflow-hidden bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col shadow-2xl"
          >
        {/* Header + Hybrid Mode Switcher */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    دستیار هوشمند محلی Billion.co
                  </h2>
                  {activeModuleLabel && (
                    <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold shrink-0">
                      {activeModuleLabel}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  تحلیل جامع ۱۶ ماژول روی دستگاه + اجرای مستقیم عملیات مالی
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  title="پاک کردن گفتگو و نمایش دستورات سریع"
                  aria-label="پاک کردن گفتگو"
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="بستن دستیار هوشمند"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <ScrollableSegmentedStrip
            size="sm"
            tabWidth="200px"
            aria-label="انتخاب موتور پردازش دستیار هوشمند"
            value={engineMode}
            onValueChange={(val) => setEngineMode(val as CopilotEngineMode)}
            items={[
              {
                value: 'offline_local',
                label: (
                  <span dir="rtl" className="inline-flex items-center gap-1.5">
                    <WifiOff className="w-3.5 h-3.5 shrink-0" />
                    <span>موتور بومی (آفلاین قوی)</span>
                  </span>
                ),
              },
              {
                value: 'online_gemini',
                label: (
                  <span dir="rtl" className="inline-flex items-center gap-1.5">
                    <Cloud className="w-3.5 h-3.5 shrink-0" />
                    <span>سرور اختیاری (آنلاین)</span>
                  </span>
                ),
              },
            ]}
          />
        </div>

        {/* Live Deterministic Executive Radar Strip */}
        <div className="px-4 py-3 bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 space-y-2 text-xs">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            <span>پایش لحظه‌ای ۱۶ بخش مالی و کارتابل</span>
            <span className="font-code text-teal-700 dark:text-teal-400">
              امتیاز حسابرسی {toPersianDigits(auditReport.score)}٪
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigate('dashboard', 'intelligence', 'dashboard');
              }}
              className={`p-2 rounded-lg border text-right transition-colors cursor-pointer ${
                radar.earliestDeficitDate
                  ? 'border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/40'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
              }`}
            >
              <div className="text-[10.5px] text-slate-500">نقدینگی ۳۰ روزه</div>
              <div
                className={`font-code tabular-nums font-bold mt-0.5 ${
                  radar.earliestDeficitDate
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {formatCompactMoney(radar.horizons[2].projectedBalance, unit)}
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigate('inventory', 'kardex', 'inv-kardex');
              }}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-right hover:border-teal-400 transition-colors cursor-pointer"
            >
              <div className="text-[10.5px] text-slate-500">کالای زیر نقطه سفارش</div>
              <div className="font-code tabular-nums font-bold mt-0.5 text-amber-700 dark:text-amber-400">
                {toPersianDigits(lowStockCount)} قلم
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigate('vouchers', 'cartable', 'voucher-cartable');
              }}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-right hover:border-teal-400 transition-colors cursor-pointer"
            >
              <div className="text-[10.5px] text-slate-500">سند موقت سالم</div>
              <div className="font-code tabular-nums font-bold mt-0.5 text-indigo-700 dark:text-indigo-400">
                {toPersianDigits(safeDraftVoucherIds.length)} از {toPersianDigits(draftVouchersCount)}
              </div>
            </button>
          </div>

          {radar.earliestDeficitDate && (
            <div className="flex items-center gap-2 text-[11px] text-rose-700 dark:text-rose-400 font-medium pt-0.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                هشدار شکاف نقدینگی در تاریخ {toPersianDigits(radar.earliestDeficitDate)} به مبلغ{' '}
                {formatCompactMoney(radar.earliestDeficitAmount, unit)}
              </span>
            </div>
          )}

          {/* Autonomous Offline AI Self-Evaluation Card */}
          {engineMode === 'offline_local' && aiOptResult && (
            <div className="mt-1.5 rounded-lg border border-indigo-200/80 dark:border-indigo-900/70 bg-white dark:bg-slate-900 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAiOptPanel((p) => !p)}
                className="w-full px-3 py-2 flex items-center justify-between gap-2 text-[11px] hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <Cpu className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                    خودارزیابی Local-SLM v3.0 (نسل {toPersianDigits(aiOptResult.weights.generation)})
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="inline-flex items-center gap-1 font-code font-bold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-3 h-3" />
                    دقت {toPersianDigits(aiOptResult.after.overallScorePct)}٪
                  </span>
                  {showAiOptPanel ? (
                    <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </div>
              </button>

              {showAiOptPanel && (
                <div className="px-3 pb-3 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2 text-[11px]">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px]">
                    <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-800/70">
                      <div className="text-slate-500">صدور سند</div>
                      <div className="font-code font-bold text-slate-900 dark:text-white">
                        {toPersianDigits(aiOptResult.after.voucherIntentAccuracyPct)}٪
                      </div>
                    </div>
                    <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-800/70">
                      <div className="text-slate-500">توازن دوبل</div>
                      <div className="font-code font-bold text-emerald-700 dark:text-emerald-400">
                        {toPersianDigits(aiOptResult.after.doubleEntryBalanceRatePct)}٪
                      </div>
                    </div>
                    <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-800/70">
                      <div className="text-slate-500">استخراج مبلغ</div>
                      <div className="font-code font-bold text-slate-900 dark:text-white">
                        {toPersianDigits(aiOptResult.after.amountExtractionAccuracyPct)}٪
                      </div>
                    </div>
                    <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-800/70">
                      <div className="text-slate-500">پوشش ۱۶ بخش</div>
                      <div className="font-code font-bold text-indigo-700 dark:text-indigo-400">
                        {toPersianDigits(aiOptResult.after.copilotIntentF1Pct)}٪
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-500">
                    <span>
                      {toPersianDigits(aiOptResult.after.passedCases)}/{toPersianDigits(aiOptResult.after.totalCases)} آزمون ·{' '}
                      {toPersianDigits(aiOptResult.weights.workspaceLexiconTerms.length)} واژه بومی ·{' '}
                      {toPersianDigits(aiOptResult.after.avgLatencyMs)} ms
                    </span>
                    <GlisseButton
                      type="button"
                      size="sm"
                      variant="glass"
                      tint="#4338ca"
                      loading={optimizingAi}
                      icon={<RefreshCw className="w-3 h-3" />}
                      disabled={optimizingAi}
                      onClick={executeAutonomousEvaluation}
                    >
                      بهینه‌سازی مجدد
                    </GlisseButton>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Conversation Area */}
        <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain p-4 space-y-4">
          {messages.length === 0 ? (
            <div className="space-y-3.5">
              <div className="p-3.5 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900 text-xs leading-6 text-slate-700 dark:text-slate-300">
                <div className="font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5 mb-1">
                  <Bot className="w-4 h-4" />
                  <span>دستیار اجرایی آفلاین متصل به کل ۱۶ بخش برنامه</span>
                </div>
                بدون ارسال هیچ داده‌ای به اینترنت، کل حساب‌ها، اسناد، کاردکس، لات رنگرزی، ارز، حقوق، اموال، وام، تنخواه، واردات، مودیان و سینک P2P را تحلیل می‌کند و عملیات را مستقیماً اجرا می‌کند. همچنین می‌توانید نام هر مشتری یا کالا را بپرسید.
              </div>

              {/* Contextual Active Module + Full 16-Module Sweep Quick Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {currentSectionPrompt && (
                  <button
                    type="button"
                    onClick={() => void sendQuestion(currentSectionPrompt)}
                    className="p-2.5 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-300/80 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/50 text-right text-xs font-bold text-teal-900 dark:text-teal-200 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <span className="truncate">{currentSectionPrompt}</span>
                    <Sparkles className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void sendQuestion(FULL_SYSTEM_CHECKUP_PROMPT)}
                  className={`p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-right text-xs font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    !currentSectionPrompt ? 'sm:col-span-2' : ''
                  }`}
                >
                  <span className="truncate">{FULL_SYSTEM_CHECKUP_PROMPT}</span>
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                </button>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-slate-500">
                  دستورات و سؤالات تخصصی همه بخش‌ها (کلیک کنید):
                </div>
                {STARTER_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void sendQuestion(q)}
                    className="w-full text-right p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-700 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-xs text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <span>{q}</span>
                    <ArrowUpLeft className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-start' : 'items-end'}`}
              >
                <div
                  className={`max-w-[94%] rounded-xl px-3.5 py-2.5 text-xs leading-6 whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-indigo-600 text-white'
                      : msg.isError
                        ? 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700'
                  }`}
                >
                  {msg.engineLabel && (
                    <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      {msg.engineLabel}
                    </div>
                  )}
                  {msg.text}
                </div>

                {/* Quick Switch to Offline Mode if Online Failed */}
                {msg.isError && engineMode === 'online_gemini' && (
                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEngineMode('offline_local');
                        const lastUser = [...messages].reverse().find((m) => m.role === 'user');
                        if (lastUser) void sendQuestion(lastUser.text, 'offline_local');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-semibold cursor-pointer transition-colors"
                    >
                      <WifiOff className="w-3.5 h-3.5" />
                      <span>پاسخ همین سؤال با موتور بومی (آفلاین)</span>
                    </button>
                  </div>
                )}

                {/* Executable Action Cards */}
                {msg.executableActions && msg.executableActions.length > 0 && (
                  <div className="flex flex-col gap-1.5 mt-2 w-[94%]">
                    {msg.executableActions.map((act, idx) => {
                      const actionKey = `${msg.id}-${idx}`;
                      const isBusy = executingActionKey === actionKey;
                      const ActionIcon =
                        act.type === 'finalize_clean_drafts'
                          ? ShieldCheck
                          : act.type === 'open_vision_scanner'
                            ? ScanLine
                            : act.type === 'open_whatif_simulator'
                              ? Sliders
                              : act.type === 'generate_debtor_reminders'
                                ? Copy
                                : TrendingUp;
                      return (
                        <button
                          key={actionKey}
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleExecuteAction(act, actionKey)}
                          className="w-full text-right px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/75 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-800 dark:text-indigo-200 text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              {isBusy ? (
                                <Spinner size="sm" aria-label="در حال اجرا" />
                              ) : (
                                <ActionIcon className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span className="truncate">{act.label}</span>
                            </div>
                            {act.description && (
                              <div className="text-[10.5px] font-normal text-slate-600 dark:text-slate-400 mt-0.5 truncate">
                                {act.description}
                              </div>
                            )}
                          </div>
                          <ArrowUpLeft className="w-3.5 h-3.5 shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Inline Ready-to-Copy Debtor Reminders */}
                {msg.debtorReminders && msg.debtorReminders.length > 0 && (
                  <div className="mt-2 w-[94%] space-y-2">
                    {msg.debtorReminders.map((rem) => (
                      <div
                        key={rem.partyId}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900 dark:text-white truncate">
                            {rem.partyName}
                          </span>
                          <span className="font-code tabular-nums font-bold text-rose-600 dark:text-rose-400 shrink-0">
                            {formatMoney(rem.balanceIrr, unit)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-5 whitespace-pre-wrap">
                          {rem.messageText}
                        </p>
                        <button
                          type="button"
                          onClick={() => void handleCopyReminder(rem.partyId, rem.messageText)}
                          className="min-h-8 py-1.5 px-3 max-w-full rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          {copiedReminderId === rem.partyId ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>کپی شد</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>کپی پیام برای واتساپ / پیامک</span>
                            </>
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Suggested Module Jump Actions (Local-SLM v3.0) */}
                {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {msg.suggestedActions.map((act, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          onClose();
                          onNavigate(act.module, act.intent);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border border-teal-300 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-950/70 transition-colors cursor-pointer"
                      >
                        <TrendingUp className="w-3 h-3" />
                        <span>{act.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-indigo-700 dark:text-indigo-400 py-2">
              <Spinner size="sm" aria-label="در حال پردازش" />
              <span>
                {engineMode === 'online_gemini'
                  ? 'در حال تحلیل هوشمند دفاتر و آماده‌سازی اکشن‌های اجرایی...'
                  : 'در حال تحلیل محلی کل بخش‌های سیستم...'}
              </span>
            </div>
          )}
        </div>

        {/* Prompt Input Footer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendQuestion(input);
          }}
          className="p-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="سؤال درباره هر بخش، نام مشتری/کالا یا دستور اجرایی..."
            className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:border-indigo-600"
          />
          <GlisseButton
            type="submit"
            size="sm"
            variant="filled"
            tint="#4f46e5"
            loading={loading}
            icon={<Send className="w-3.5 h-3.5" />}
            disabled={!input.trim() || loading}
          >
            ارسال
          </GlisseButton>
        </form>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
