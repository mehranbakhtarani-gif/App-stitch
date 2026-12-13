import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatedTabPanel } from './ui/AnimatedTabPanel';
import {
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  Columns2,
  Columns3,
  Download,
  FileCode2,
  FileText,
  Printer,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { useAccounting } from '../context/AccountingContext';
import {
  computeAccountLedger,
  computeAccountReview,
  computeCashFlowStatement,
  computeInvoiceProfitability,
  computePartyLedger,
  computeProductProfitability,
  computeSeasonal169Report,
} from '../lib/accountingEngine';
import {
  buildMoadianInvoiceJson,
  buildTaminDskFiles,
  buildTtmsSalaryCsv,
  computeBrokerCommissions,
  computeReceivablesAging,
} from '../lib/enterpriseAccounting';
import { computeAbcIntelligence } from '../lib/apexExtensions';
import { exportToCsv, formatAccountingMoney, formatMoney, formatWeight, getTodayShamsi, toPersianDigits } from '../shared/format';
import { buildStandardReportSpec } from '../lib/accountingReportBuilders';
import {
  loadSavedReportColumnState,
  printStandardAccountingReport,
  resolveVisibleColumns,
} from '../lib/accountingReportExport';
import { ReportPrintPdfModal } from './ReportPrintPdfModal';
import { MessengerShareActions } from './MessengerShareActions';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import { SmartSearchCombobox, SmartSearchOption } from './SmartSearchCombobox';
import { ResourcePressureBanner } from './ResourcePressureBanner';
import { useMemoryLeakGuard } from '../hooks/useMemoryLeakGuard';
import { useVirtualList } from '../hooks/useVirtualList';
import { AnimatedFilterPanel } from './ui/AnimatedFilterPanel';
import {
  ROW_LAYOUT_TRANSITION,
  SEARCH_DROPDOWN_SPRING,
  shouldAnimateTableLayout,
  TABLE_ROW_ANIMATE,
  TABLE_ROW_EXIT,
  TABLE_ROW_INITIAL,
} from '../lib/tableMotion';
import { ActiveModule, Voucher } from '../types/accounting';
import { AccountingHealthStrip, HealthIssueKey } from './AccountingHealthStrip';
import { PeriodComparisonCard } from './PeriodComparisonCard';
import { TableDensityToggle } from './TableDensityToggle';
import { MonthEndCloseModal } from './MonthEndCloseModal';
import { AccountQuickPeek } from './QuickPeekPopover';
import { PrintPreviewModal } from './PrintPreviewModal';
import { VatReadinessTracker } from './VatReadinessTracker';
import { CostCenterBudgetVarianceStrip } from './CostCenterBudgetVarianceStrip';
import { FinancialRatioTooltip } from './FinancialRatioTooltip';
import { BrokerCommissionSettlementPanel } from './BrokerCommissionSettlementPanel';
import { TableFocusWrapper } from './TableFocusWrapper';
import { SplitCompareWorkspaceModal } from './SplitCompareWorkspaceModal';
import { Button as GlisseButton, Modal } from 'glisse';
import { useAdaptivePerformance } from '../lib/smartMotion';
import { ScrollableSegmentedStrip } from './ui/ScrollableSegmentedStrip';

interface ReportsViewProps {
  initialIntent?: string;
  clearIntent?: () => void;
  onNavigate?: (mod: ActiveModule, intent?: string) => void;
}

type ReportTab =
  | 'trial'
  | 'moroor'
  | 'abc'
  | 'pnl'
  | 'balance'
  | 'cashflow'
  | 'ledger'
  | 'party-ledger'
  | 'vat'
  | 'seasonal-169'
  | 'product-profit'
  | 'aging'
  | 'commissions'
  | 'statutory';

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const ReportsView: React.FC<ReportsViewProps> = ({ initialIntent, clearIntent, onNavigate }) => {
  const {
    trialBalance,
    incomeStatement,
    balanceSheet,
    auditReport,
    partyBalances,
    accounts,
    parties,
    products,
    employees,
    vouchers,
    invoices,
    cheques,
    profile,
    activeOperator,
    includeDraftsInReports,
    setIncludeDraftsInReports,
    showToast,
  } = useAccounting();
  const unit = profile.currencyUnit;

  const [tab, setTab] = useState<ReportTab>('trial');
  const [showMobileReportTools, setShowMobileReportTools] = useState(false);
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [drillVoucher, setDrillVoucher] = useState<Voucher | null>(null);
  const [statutoryMonth, setStatutoryMonth] = useState('آبان ۱۴۰۵');
  const [selectedMoadianInvId, setSelectedMoadianInvId] = useState('');
  const [trialCols, setTrialCols] = useState<2 | 4 | 6 | 8>(8);
  const [ledgerCode, setLedgerCode] = useState('10201');
  const [splitVoucherNum, setSplitVoucherNum] = useState<number | null>(null);
  const [selectedPartyId, setSelectedPartyId] = useState(parties[0]?.id ?? '');
  const [includeChequesInPartyLedger, setIncludeChequesInPartyLedger] = useState(false);

  // Date range filter (Shamsi YYYY/MM/DD)
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Holoo Moroor-e Hesabha (Multi-level Drill-Down) state
  const [moroorLevel, setMoroorLevel] = useState<'group' | 'kol' | 'moein'>('group');
  const [moroorParent, setMoroorParent] = useState<string | undefined>(undefined);
  const [moroorBreadcrumb, setMoroorBreadcrumb] = useState<{ code: string; title: string; level: 'group' | 'kol' }[]>([]);

  // Profitability sub-mode & Month-over-Month Period Comparison toggle & Close Assistant
  const [profitMode, setProfitMode] = useState<'product' | 'invoice'>('product');
  const [showPeriodComparison, setShowPeriodComparison] = useState(false);
  const [showCloseChecklist, setShowCloseChecklist] = useState(false);
  const [showAuditPrintPreview, setShowAuditPrintPreview] = useState(false);
  const [showSplitCompare, setShowSplitCompare] = useState(false);

  const handleHealthIssue = (issue: HealthIssueKey) => {
    if (issue === 'unbalanced') {
      onNavigate?.('vouchers', 'filter-unbalanced');
    } else if (issue === 'drafts') {
      onNavigate?.('vouchers', 'filter-draft');
    } else if (issue === 'negative-stock') {
      onNavigate?.('inventory');
    } else if (issue === 'due-cheques') {
      onNavigate?.('treasury', 'needs-action');
    }
  };

  useEffect(() => {
    if (!initialIntent) return;
    if (initialIntent.startsWith('ledger:')) {
      const code = initialIntent.slice('ledger:'.length).trim();
      setTab('ledger');
      if (code) setLedgerCode(code);
    } else if (initialIntent.startsWith('party-ledger:')) {
      const pid = initialIntent.slice('party-ledger:'.length).trim();
      setTab('party-ledger');
      if (pid) setSelectedPartyId(pid);
    } else if (initialIntent === 'pnl-compare') {
      setTab('pnl');
      setShowPeriodComparison(true);
    } else if (
      initialIntent === 'trial' ||
      initialIntent === 'moroor' ||
      initialIntent === 'abc' ||
      initialIntent === 'pnl' ||
      initialIntent === 'balance' ||
      initialIntent === 'cashflow' ||
      initialIntent === 'ledger' ||
      initialIntent === 'party-ledger' ||
      initialIntent === 'vat' ||
      initialIntent === 'seasonal-169' ||
      initialIntent === 'product-profit' ||
      initialIntent === 'aging' ||
      initialIntent === 'commissions' ||
      initialIntent === 'statutory'
    ) {
      setTab(initialIntent);
    }
    clearIntent?.();
  }, [initialIntent, clearIntent]);

  const cashFlowSummary = useMemo(
    () =>
      computeCashFlowStatement(accounts, vouchers, {
        includeDrafts: includeDraftsInReports,
        fiscalYear: profile.fiscalYear,
      }),
    [accounts, vouchers, includeDraftsInReports, profile.fiscalYear]
  );

  useEffect(() => {
    if (!selectedPartyId && parties.length > 0) {
      setSelectedPartyId(parties[0].id);
    }
  }, [parties, selectedPartyId]);

  const accountPickerOptions: SmartSearchOption[] = useMemo(
    () =>
      accounts
        .filter((a) => a.level !== 'group')
        .sort((a, b) => a.code.localeCompare(b.code))
        .map((a) => ({
          id: a.code,
          code: a.code,
          label: a.title,
          sublabel: a.level === 'kol' ? 'سطح کل' : 'سطح معین',
          keywords: `${a.code} ${a.title}`,
        })),
    [accounts]
  );

  const partyPickerOptions: SmartSearchOption[] = useMemo(
    () =>
      parties.map((p) => ({
        id: p.id,
        code: p.code,
        label: p.name,
        sublabel: p.nationalId ? `شناسه: ${p.nationalId}` : p.phone || '',
        keywords: `${p.code} ${p.name} ${p.nationalId || ''} ${p.phone || ''}`,
      })),
    [parties]
  );

  const ledgerFilterOpts = useMemo(
    () => ({
      includeDrafts: includeDraftsInReports,
      fiscalYear: profile.fiscalYear,
    }),
    [includeDraftsInReports, profile.fiscalYear]
  );

  const ledgerEntries = useMemo(
    () =>
      computeAccountLedger(
        ledgerCode,
        vouchers,
        fromDate.trim() || undefined,
        toDate.trim() || undefined,
        ledgerFilterOpts
      ),
    [ledgerCode, vouchers, fromDate, toDate, ledgerFilterOpts]
  );

  const partyLedgerEntries = useMemo(
    () =>
      selectedPartyId
        ? computePartyLedger(
            selectedPartyId,
            vouchers,
            includeChequesInPartyLedger,
            fromDate.trim() || undefined,
            toDate.trim() || undefined,
            ledgerFilterOpts
          )
        : [],
    [selectedPartyId, vouchers, includeChequesInPartyLedger, fromDate, toDate, ledgerFilterOpts]
  );

  const moroorRows = useMemo(
    () =>
      computeAccountReview(
        accounts,
        vouchers,
        moroorLevel,
        moroorParent,
        fromDate.trim() || undefined,
        toDate.trim() || undefined,
        ledgerFilterOpts
      ),
    [accounts, vouchers, moroorLevel, moroorParent, fromDate, toDate, ledgerFilterOpts]
  );

  const productProfitability = useMemo(
    () => computeProductProfitability(invoices, products),
    [invoices, products]
  );

  const invoiceProfitability = useMemo(
    () => computeInvoiceProfitability(invoices, products),
    [invoices, products]
  );

  const seasonal169Rows = useMemo(
    () => computeSeasonal169Report(invoices, parties),
    [invoices, parties]
  );

  const agingRows = useMemo(
    () => computeReceivablesAging(parties, invoices, partyBalances, getTodayShamsi()),
    [parties, invoices, partyBalances]
  );


  const moroorTotals = useMemo(
    () => {
      if (tab !== 'moroor') {
        return { totalDebit: 0, totalCredit: 0, balanceDebit: 0, balanceCredit: 0 };
      }
      return moroorRows.reduce(
        (totals, row) => ({
          totalDebit: totals.totalDebit + row.totalDebit,
          totalCredit: totals.totalCredit + row.totalCredit,
          balanceDebit: totals.balanceDebit + row.balanceDebit,
          balanceCredit: totals.balanceCredit + row.balanceCredit,
        }),
        { totalDebit: 0, totalCredit: 0, balanceDebit: 0, balanceCredit: 0 }
      );
    },
    [tab, moroorRows]
  );

  const ledgerTotals = useMemo(
    () => {
      if (tab !== 'ledger') return { debit: 0, credit: 0 };
      return ledgerEntries.reduce(
        (totals, row) => ({
          debit: totals.debit + row.debit,
          credit: totals.credit + row.credit,
        }),
        { debit: 0, credit: 0 }
      );
    },
    [tab, ledgerEntries]
  );

  const partyLedgerTotals = useMemo(
    () => {
      if (tab !== 'party-ledger') return { debit: 0, credit: 0 };
      return partyLedgerEntries.reduce(
        (totals, row) => ({
          debit: totals.debit + row.debit,
          credit: totals.credit + row.credit,
        }),
        { debit: 0, credit: 0 }
      );
    },
    [tab, partyLedgerEntries]
  );

  const seasonal169Totals = useMemo(
    () => {
      if (tab !== 'seasonal-169') {
        return { salesNet: 0, salesVat: 0, purchasesNet: 0, purchasesVat: 0 };
      }
      return seasonal169Rows.reduce(
        (totals, row) => ({
          salesNet: totals.salesNet + row.salesNet,
          salesVat: totals.salesVat + row.salesVat,
          purchasesNet: totals.purchasesNet + row.purchasesNet,
          purchasesVat: totals.purchasesVat + row.purchasesVat,
        }),
        { salesNet: 0, salesVat: 0, purchasesNet: 0, purchasesVat: 0 }
      );
    },
    [tab, seasonal169Rows]
  );

  const productProfitabilityTotals = useMemo(
    () => {
      if (tab !== 'product-profit' || profitMode !== 'product') {
        return { netSalesRevenue: 0, estimatedCogs: 0, grossProfit: 0 };
      }
      return productProfitability.reduce(
        (totals, row) => ({
          netSalesRevenue: totals.netSalesRevenue + row.netSalesRevenue,
          estimatedCogs: totals.estimatedCogs + row.estimatedCogs,
          grossProfit: totals.grossProfit + row.grossProfit,
        }),
        { netSalesRevenue: 0, estimatedCogs: 0, grossProfit: 0 }
      );
    },
    [tab, profitMode, productProfitability]
  );

  const invoiceProfitabilityTotals = useMemo(
    () => {
      if (tab !== 'product-profit' || profitMode !== 'invoice') {
        return { netSales: 0, cogs: 0, grossProfit: 0 };
      }
      return invoiceProfitability.reduce(
        (totals, row) => ({
          netSales: totals.netSales + row.netSales,
          cogs: totals.cogs + row.cogs,
          grossProfit: totals.grossProfit + row.grossProfit,
        }),
        { netSales: 0, cogs: 0, grossProfit: 0 }
      );
    },
    [tab, profitMode, invoiceProfitability]
  );

  const agingTotals = useMemo(
    () => {
      if (tab !== 'aging') {
        return {
          bucket0to30: 0,
          bucket31to60: 0,
          bucket61to90: 0,
          bucketOver90: 0,
          totalReceivable: 0,
        };
      }
      return agingRows.reduce(
        (totals, row) => ({
          bucket0to30: totals.bucket0to30 + row.bucket0to30,
          bucket31to60: totals.bucket31to60 + row.bucket31to60,
          bucket61to90: totals.bucket61to90 + row.bucket61to90,
          bucketOver90: totals.bucketOver90 + row.bucketOver90,
          totalReceivable: totals.totalReceivable + row.totalReceivable,
        }),
        {
          bucket0to30: 0,
          bucket31to60: 0,
          bucket61to90: 0,
          bucketOver90: 0,
          totalReceivable: 0,
        }
      );
    },
    [tab, agingRows]
  );

  const commissionRows = useMemo(
    () => computeBrokerCommissions(parties, invoices),
    [parties, invoices]
  );

  const abcReport = useMemo(
    () =>
      computeAbcIntelligence({
        products,
        parties,
        invoices,
        cheques,
        partyBalances,
      }),
    [products, parties, invoices, cheques, partyBalances]
  );

  const openVoucherByNumber = (vNum: number) => {
    const found = vouchers.find((v) => v.voucherNumber === vNum);
    if (found) setDrillVoucher(found);
  };

  const trialTotals = useMemo(
    () =>
      trialBalance.reduce(
        (acc, r) => ({
          openD: acc.openD + r.openingDebit,
          openC: acc.openC + r.openingCredit,
          perD: acc.perD + r.periodDebit,
          perC: acc.perC + r.periodCredit,
          totD: acc.totD + r.totalDebit,
          totC: acc.totC + r.totalCredit,
          balD: acc.balD + r.balanceDebit,
          balC: acc.balC + r.balanceCredit,
        }),
        { openD: 0, openC: 0, perD: 0, perC: 0, totD: 0, totC: 0, balD: 0, balC: 0 }
      ),
    [trialBalance]
  );

  // Exact VAT calculation reconciled with GL 30301 & 30302 (excludes cancelled, nets returns)
  const vatSummary = useMemo(() => {
    const activeInvoices = invoices.filter((i) => i.status !== 'cancelled');
    const sales = activeInvoices.filter((i) => i.invoiceType === 'sale');
    const saleReturns = activeInvoices.filter((i) => i.invoiceType === 'sale_return');
    const purchases = activeInvoices.filter((i) => i.invoiceType === 'purchase');
    const purchaseReturns = activeInvoices.filter((i) => i.invoiceType === 'purchase_return');

    const grossSalesNet = sales.reduce((s, i) => s + (i.subtotal - i.discount), 0);
    const saleReturnNet = saleReturns.reduce((s, i) => s + (i.subtotal - i.discount), 0);
    const grossSalesTax = sales.reduce((s, i) => s + i.vatAmount, 0);
    const saleReturnTax = saleReturns.reduce((s, i) => s + i.vatAmount, 0);
    const netSalesTax = grossSalesTax - saleReturnTax;

    const grossPurchaseNet = purchases.reduce((s, i) => s + (i.subtotal - i.discount), 0);
    const purchaseReturnNet = purchaseReturns.reduce((s, i) => s + (i.subtotal - i.discount), 0);
    const grossPurchaseTax = purchases.reduce((s, i) => s + i.vatAmount, 0);
    const purchaseReturnTax = purchaseReturns.reduce((s, i) => s + i.vatAmount, 0);
    const netPurchaseTax = grossPurchaseTax - purchaseReturnTax;

    return {
      grossSalesNet,
      saleReturnNet,
      netSalesBase: grossSalesNet - saleReturnNet,
      grossSalesTax,
      saleReturnTax,
      netSalesTax,
      grossPurchaseNet,
      purchaseReturnNet,
      netPurchaseBase: grossPurchaseNet - purchaseReturnNet,
      grossPurchaseTax,
      purchaseReturnTax,
      netPurchaseTax,
      netPayableVat: netSalesTax - netPurchaseTax,
    };
  }, [invoices]);

  const handleExportCurrentReport = () => {
    if (tab === 'trial') {
      exportToCsv(
        `billion-trial-balance-8col-${profile.fiscalYear}.csv`,
        [
          'کد حساب',
          'عنوان حساب',
          'اول دوره بد',
          'اول دوره بس',
          'گردش دوره بد',
          'گردش دوره بس',
          'جمع گردش بد',
          'جمع گردش بس',
          'مانده بدهکار',
          'مانده بستانکار',
        ],
        trialBalance.map((r) => [
          r.accountCode,
          r.accountTitle,
          r.openingDebit,
          r.openingCredit,
          r.periodDebit,
          r.periodCredit,
          r.totalDebit,
          r.totalCredit,
          r.balanceDebit,
          r.balanceCredit,
        ])
      );
    } else if (tab === 'ledger') {
      exportToCsv(
        `billion-ledger-${ledgerCode}-${profile.fiscalYear}.csv`,
        ['شماره سند', 'تاریخ', 'کد حساب', 'شرح', 'بدهکار', 'بستانکار', 'مانده'],
        ledgerEntries.map((r) => [
          r.voucherNumber,
          r.date,
          r.accountCode,
          r.description,
          r.debit,
          r.credit,
          r.runningBalance,
        ])
      );
    } else if (tab === 'party-ledger') {
      const pName = parties.find((p) => p.id === selectedPartyId)?.code ?? 'party';
      exportToCsv(
        `billion-party-ledger-${pName}-${profile.fiscalYear}.csv`,
        ['شماره سند', 'تاریخ', 'حساب', 'شرح', 'بدهکار', 'بستانکار', 'مانده'],
        partyLedgerEntries.map((r) => [
          r.voucherNumber,
          r.date,
          `${r.accountCode} ${r.accountTitle}`,
          r.description,
          r.debit,
          r.credit,
          r.runningBalance,
        ])
      );
    } else if (tab === 'moroor') {
      exportToCsv(
        `billion-moroor-${moroorLevel}-${profile.fiscalYear}.csv`,
        ['کد', 'عنوان حساب', 'تعداد آرتیکل', 'گردش بدهکار', 'گردش بستانکار', 'مانده بدهکار', 'مانده بستانکار'],
        moroorRows.map((r) => [
          r.code,
          r.title,
          r.txCount,
          r.totalDebit,
          r.totalCredit,
          r.balanceDebit,
          r.balanceCredit,
        ])
      );
    } else if (tab === 'seasonal-169') {
      exportToCsv(
        `billion-seasonal-169-${profile.fiscalYear}.csv`,
        ['کد طرف‌حساب', 'نام شخص/شرکت', 'شناسه ملی', 'کد اقتصادی', 'تعداد فاکتور', 'فروش خالص', 'مالیات فروش', 'خرید خالص', 'مالیات خرید'],
        seasonal169Rows.map((r) => [
          r.partyCode,
          r.partyName,
          r.nationalId,
          r.economicCode,
          r.invoiceCount,
          r.salesNet,
          r.salesVat,
          r.purchasesNet,
          r.purchasesVat,
        ])
      );
    } else if (tab === 'product-profit') {
      if (profitMode === 'invoice') {
        exportToCsv(
          `billion-invoice-profit-${profile.fiscalYear}.csv`,
          ['شماره فاکتور', 'تاریخ', 'مشتری', 'فروش خالص', 'بهای تمام‌شده', 'سود ناخالص', 'حاشیه سود %'],
          invoiceProfitability.map((r) => [
            r.invoiceNumber,
            r.date,
            r.partyName,
            r.netSales,
            r.cogs,
            r.grossProfit,
            r.marginPct.toFixed(1),
          ])
        );
      } else {
        exportToCsv(
          `billion-product-profit-${profile.fiscalYear}.csv`,
          ['کد کالا', 'نام کالا', 'تعداد فروش', 'برگشت از فروش', 'خالص تعداد', 'فروش خالص', 'بهای تمام‌شده', 'سود ناخالص', 'حاشیه سود %'],
          productProfitability.map((r) => [
            r.sku,
            r.productName,
            r.soldQty,
            r.returnedQty,
            r.netQty,
            r.netSalesRevenue,
            r.estimatedCogs,
            r.grossProfit,
            r.marginPct.toFixed(1),
          ])
        );
      }
    } else if (tab === 'abc') {
      exportToCsv(
        `billion-abc-products-${profile.fiscalYear}.csv`,
        ['کد کالا', 'نام کالا', 'وزن فروش (کیلو)', 'فروش خالص', 'سود ناخالص', 'حاشیه سود %', 'سهم فروش %', 'رده ABC', 'وضعیت راکد'],
        abcReport.products.map((r) => [
          r.sku,
          r.name,
          r.soldKg,
          r.revenueIrr,
          r.grossProfitIrr,
          r.marginPct,
          r.revenueSharePct,
          r.grade,
          r.isStagnant ? 'راکد' : 'پویا',
        ])
      );
    } else {
      exportToCsv(
        `billion-trial-balance-${profile.fiscalYear}.csv`,
        ['کد حساب', 'عنوان حساب', 'مانده بدهکار', 'مانده بستانکار'],
        trialBalance.map((r) => [r.accountCode, r.accountTitle, r.balanceDebit, r.balanceCredit])
      );
    }
  };

  const selectedPartyObj = parties.find((p) => p.id === selectedPartyId);
  const vatSalesMatchesGl =
    Math.abs(auditReport.reconciliation.glSalesVat - auditReport.reconciliation.invSalesVat) < 1;
  const vatPurchaseMatchesGl =
    Math.abs(auditReport.reconciliation.glPurchaseVat - auditReport.reconciliation.invPurchaseVat) < 1;

  const currentReportSpec = useMemo(
    () =>
      buildStandardReportSpec({
        tab,
        profile,
        includeDraftsInReports,
        fromDate,
        toDate,
        trialCols,
        trialBalance,
        trialTotals,
        moroorLevel,
        moroorRows,
        abcReport,
        incomeStatement,
        balanceSheet,
        cashFlowSummary,
        ledgerCode,
        accounts,
        ledgerEntries,
        selectedPartyObj,
        partyLedgerEntries,
        includeChequesInPartyLedger,
        vatSummary,
        vatSalesMatchesGl,
        vatPurchaseMatchesGl,
        seasonal169Rows,
        profitMode,
        productProfitability,
        invoiceProfitability,
        agingRows,
        commissionRows,
        employees,
        statutoryMonth,
      }),
    [
      tab,
      profile,
      includeDraftsInReports,
      fromDate,
      toDate,
      trialCols,
      trialBalance,
      trialTotals,
      moroorLevel,
      moroorRows,
      abcReport,
      incomeStatement,
      balanceSheet,
      cashFlowSummary,
      ledgerCode,
      accounts,
      ledgerEntries,
      selectedPartyObj,
      partyLedgerEntries,
      includeChequesInPartyLedger,
      vatSummary,
      vatSalesMatchesGl,
      vatPurchaseMatchesGl,
      seasonal169Rows,
      profitMode,
      productProfitability,
      invoiceProfitability,
      agingRows,
      commissionRows,
      employees,
      statutoryMonth,
    ]
  );

  const handleQuickStandardPrint = async () => {
    try {
      const savedCols = loadSavedReportColumnState(
        currentReportSpec.reportId,
        currentReportSpec.columns
      );
      const visibleCols = resolveVisibleColumns(currentReportSpec.columns, savedCols);
      await printStandardAccountingReport(currentReportSpec, visibleCols, profile, {
        orientation: currentReportSpec.recommendedOrientation,
        showRowNumbers: true,
        showSignatures: true,
        showKpis: Boolean(currentReportSpec.kpis && currentReportSpec.kpis.length > 0),
        compactDensity: visibleCols.length >= 8,
        preparedBy: activeOperator?.fullName || profile.displayName,
      });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'خطا در آماده‌سازی چاپ استاندارد گزارش.',
        'error'
      );
    }
  };

  const ledgerVirtualList = useVirtualList({
    itemCount: ledgerEntries.length,
    estimateRowHeight: 40,
    overscan: 5,
    lazyBuffer: 14,
    minItemsToVirtualize: 25,
    fallbackViewportHeight: 560,
  });

  const partyLedgerVirtualList = useVirtualList({
    itemCount: partyLedgerEntries.length,
    estimateRowHeight: 40,
    overscan: 5,
    lazyBuffer: 14,
    minItemsToVirtualize: 25,
    fallbackViewportHeight: 560,
  });

  const invoiceProfitVirtualList = useVirtualList({
    itemCount: invoiceProfitability.length,
    estimateRowHeight: 40,
    overscan: 5,
    lazyBuffer: 14,
    minItemsToVirtualize: 25,
    fallbackViewportHeight: 560,
  });

  const moroorVirtualList = useVirtualList({
    itemCount: moroorRows.length,
    estimateRowHeight: 42,
    overscan: 5,
    lazyBuffer: 12,
    minItemsToVirtualize: 25,
    fallbackViewportHeight: 560,
  });

  const trialVirtualList = useVirtualList({
    itemCount: trialBalance.length,
    estimateRowHeight: 42,
    overscan: 5,
    lazyBuffer: 12,
    minItemsToVirtualize: 25,
    fallbackViewportHeight: 580,
  });

  const viewContainerRef = useRef<HTMLDivElement | null>(null);
  const {
    assessment: memoryAssessment,
    isAlertVisible: showMemoryAlert,
    dismissAlert: dismissMemoryAlert,
    resetMonitor: resetMemoryMonitor,
  } = useMemoryLeakGuard({
    componentLabel: 'گزارش‌های مالی و دفاتر قانونی',
    renderedRowCount:
      tab === 'trial'
        ? trialBalance.length
        : tab === 'party-ledger'
          ? Math.max(0, partyLedgerVirtualList.visibleEnd - partyLedgerVirtualList.visibleStart)
          : tab === 'ledger'
            ? Math.max(0, ledgerVirtualList.visibleEnd - ledgerVirtualList.visibleStart)
            : tab === 'product-profit' && profitMode === 'invoice'
              ? Math.max(0, invoiceProfitVirtualList.visibleEnd - invoiceProfitVirtualList.visibleStart)
              : trialBalance.length,
    containerRef: viewContainerRef,
  });
  const { effectiveTier: perfTier } = useAdaptivePerformance();

  const handleOptimizeReportsMemory = () => {
    setPrintModalOpen(false);
    setDrillVoucher(null);
    if (tab !== 'trial') setTab('trial');
    resetMemoryMonitor();
    showToast('گزارش به نمای خلاصه تراز آزمایشی تغییر یافت تا مصرف حافظه کاهش یابد.');
  };

  return (
    <div ref={viewContainerRef} className="space-y-6 spatial-reports-view" dir="rtl">
      <ResourcePressureBanner
        assessment={memoryAssessment}
        visible={showMemoryAlert}
        onOptimize={handleOptimizeReportsMemory}
        optimizeLabel="بازگشت به نمای خلاصه تراز"
        onDismiss={dismissMemoryAlert}
      />
      <section aria-label="خلاصه گزارشات جامع مدیریتی و مالی" className="md:hidden glass-panel rounded-[24px] border border-cyan-300/30 dark:border-cyan-300/25 p-3 flex flex-col gap-2 no-print">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold text-[#141C27] dark:text-[#F8FAFC]">گزارشات جامع مدیریتی و مالی</h1>
            <p className="text-[10px] text-slate-500 dark:text-[#94A3B8] mt-1">حاشیه سود خالص دوره مالی {toPersianDigits(profile.fiscalYear)}</p>
          </div>
          <span className="shrink-0 px-2 py-1 rounded-full border border-cyan-300/30 bg-cyan-500/10 text-[9px] font-bold text-[#00668A] dark:text-[#67E8F9]">{includeDraftsInReports ? 'شامل اسناد موقت' : 'فقط اسناد قطعی'}</span>
        </div>
        <div className="text-center py-1">
          <strong className="block text-[27px] leading-tight font-black tabular-nums text-[#141C27] dark:text-[#F8FAFC]">
            {toPersianDigits(incomeStatement.netMarginPct.toFixed(1))}٪
          </strong>
          <span className="text-[9px] text-slate-500 dark:text-[#94A3B8]">سود خالص ÷ فروش خالص</span>
        </div>
        <button type="button" onClick={() => setTab('balance')} className="min-h-[44px] rounded-xl bg-[#38BDF8] text-[#00354A] text-xs font-extrabold inline-flex items-center justify-center gap-1.5">مشاهده جداول کامل ترازنامه</button>
      </section>
      <div className="md:hidden flex flex-col gap-2 no-print">
        <button type="button" onClick={() => setTab('pnl')} className="glass-panel rounded-[18px] border border-white/10 p-3 flex items-center justify-between gap-3 text-right">
          <div className="flex items-center gap-3 min-w-0"><span className="w-9 h-9 rounded-xl bg-sky-400/15 text-sky-600 dark:text-sky-300 flex items-center justify-center shrink-0"><BarChart3 className="w-4 h-4" /></span><span className="min-w-0"><strong className="block text-xs font-extrabold text-[#141C27] dark:text-[#F8FAFC]">صورت سود و زیان دوره</strong><small className="block text-[9px] text-slate-500 dark:text-[#94A3B8] mt-0.5">سود خالص: {formatMoney(incomeStatement.netProfit, unit)} · حاشیه: {toPersianDigits(incomeStatement.netMarginPct.toFixed(1))}٪</small></span></div>
          <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
        <button type="button" onClick={() => setTab('balance')} className="glass-panel rounded-[18px] border border-white/10 p-3 flex items-center justify-between gap-3 text-right">
          <div className="flex items-center gap-3 min-w-0"><span className="w-9 h-9 rounded-xl bg-cyan-400/15 text-cyan-600 dark:text-cyan-300 flex items-center justify-center shrink-0"><CheckCircle2 className="w-4 h-4" /></span><span className="min-w-0"><strong className="block text-xs font-extrabold text-[#141C27] dark:text-[#F8FAFC]">ترازنامه کل</strong><small className="block text-[9px] text-slate-500 dark:text-[#94A3B8] mt-0.5">دارایی: {formatMoney(balanceSheet.totalAssets, unit)} · بدهی: {formatMoney(balanceSheet.totalLiabilities, unit)}</small></span></div>
          <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
        <button type="button" onClick={() => setTab('vat')} className="glass-panel rounded-[18px] border border-white/10 p-3 flex items-center justify-between gap-3 text-right">
          <div className="flex items-center gap-3 min-w-0"><span className="w-9 h-9 rounded-xl bg-amber-400/15 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0"><FileText className="w-4 h-4" /></span><span className="min-w-0"><strong className="block text-xs font-extrabold text-[#141C27] dark:text-[#F8FAFC]">گزارش ارزش افزوده</strong><small className="block text-[9px] text-slate-500 dark:text-[#94A3B8] mt-0.5">مانده محاسباتی: {formatMoney(vatSummary.netPayableVat, unit)} · بر اساس صورتحساب‌های ثبت‌شده</small></span></div>
          <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
      </div>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div className="hidden md:block">
          <h1 className="text-xl font-bold text-[#141C27] dark:text-[#F8FAFC]">
            گزارش‌گیری مالی پیشرفته و دفاتر قانونی (F9)
          </h1>
          <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-1">
            تراز آزمایشی ۲/۴/۶/۸ ستونی، سود و زیان، ترازنامه، دفتر کل و معین، صورتحساب طرف‌حساب، ارزش افزوده مودیان و سود ناخالص کالا
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="glass-pill inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs">
            <span className="font-code font-semibold text-[#00668A] dark:text-[#67E8F9]">
              سال مالی {toPersianDigits(profile.fiscalYear)}
            </span>
            <span className="h-3.5 w-px bg-slate-300/70 dark:bg-white/[0.14]" aria-hidden="true" />
            <button
              type="button"
              onClick={() => setIncludeDraftsInReports(!includeDraftsInReports)}
              title="بر اساس استاندارد حسابداری، گزارش‌های رسمی فقط شامل اسناد قطعی هستند."
              className={`font-semibold transition-colors cursor-pointer ${
                includeDraftsInReports
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-[#34D399]'
              }`}
            >
              {includeDraftsInReports ? 'شامل اسناد موقت' : 'فقط اسناد قطعی (رسمی)'}
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowMobileReportTools((prev) => !prev)}
            aria-expanded={showMobileReportTools}
            className={`sm:hidden inline-flex min-h-[44px] items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
              showMobileReportTools || showPeriodComparison
                ? 'bg-sky-500/15 border border-cyan-500/35 text-[#00668A] dark:text-[#67E8F9]'
                : 'glass-pill text-[#141C27] dark:text-[#F8FAFC]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span>ابزارها و فیلترهای گزارش</span>
            <motion.span
              animate={{ rotate: showMobileReportTools ? 180 : 0 }}
              transition={prefersReducedMotion ? { duration: 0.01 } : SEARCH_DROPDOWN_SPRING}
              className="inline-flex"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </motion.span>
          </button>

          <AnimatedFilterPanel
            open={showMobileReportTools}
            alwaysOpenAbove="sm"
            innerClassName="flex flex-wrap items-center gap-2"
          >
            <TableDensityToggle variant="segmented" showVolumeAdaptiveToggle />
            <button
              type="button"
              onClick={() => setShowCloseChecklist(true)}
              className="glass-pill inline-flex min-h-[44px] items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border-indigo-400/30 text-indigo-700 dark:text-indigo-300 transition-colors whitespace-nowrap cursor-pointer"
            >
              <ClipboardCheck className="w-4 h-4" />
              <span>چک‌لیست بستن دوره</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSplitCompare(true)}
              className="glass-pill inline-flex min-h-[44px] items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border-cyan-500/30 dark:border-cyan-400/30 text-[#00668A] dark:text-[#67E8F9] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Columns2 className="w-4 h-4" />
              <span>مقایسه دوتایی (Split)</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAuditPrintPreview(true)}
              className="glass-pill inline-flex min-h-[44px] items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl text-[#141C27] dark:text-[#F8FAFC] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>پیش‌نمایش چاپ / بسته حسابرسی</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPeriodComparison((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                showPeriodComparison
                  ? 'bg-[#00668A] dark:bg-sky-400 text-white dark:text-[#00354A] font-bold cyan-glow'
                  : 'glass-pill text-[#141C27] dark:text-[#F8FAFC]'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>مقایسه ماه‌به‌ماه</span>
            </button>
            <button
              type="button"
              onClick={handleExportCurrentReport}
              className="glass-pill inline-flex min-h-[44px] items-center gap-2 px-3 py-2 text-xs font-medium rounded-xl text-[#141C27] dark:text-[#F8FAFC] whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>خروجی اکسل (CSV)</span>
            </button>
          </AnimatedFilterPanel>
          <button
            type="button"
            onClick={() => setPrintModalOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-2 px-3.5 py-2 text-xs font-bold bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] rounded-xl cyan-glow whitespace-nowrap transition-colors cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            <span>PDF و چاپ استاندارد</span>
            <span className="inline-flex items-center gap-1 pr-1.5 mr-0.5 border-r border-white/30 dark:border-[#00354A]/30 text-[10.5px] font-semibold">
              <Columns3 className="w-3.5 h-3.5" />
              <span>انتخاب ستون</span>
            </span>
          </button>
          <button
            type="button"
            onClick={handleQuickStandardPrint}
            title="چاپ فوری همین گزارش با ستون‌های ذخیره‌شده و سربرگ رسمی حسابداری"
            className="glass-pill inline-flex min-h-[44px] items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border-cyan-500/35 dark:border-cyan-400/35 text-[#00668A] dark:text-[#67E8F9] whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>چاپ فوری</span>
          </button>
        </div>
      </div>

      {/* Live Accounting Health Strip */}
      <AccountingHealthStrip className="no-print" onSelectIssue={handleHealthIssue} />

      {/* Collapsible Month-over-Month Period Comparison */}
      <AnimatePresence initial={false}>
        {showPeriodComparison && (
          <motion.div
            key="period-comparison-panel"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="no-print"
          >
            <PeriodComparisonCard
              fiscalYear={profile.fiscalYear}
              includeDrafts={includeDraftsInReports}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Report Tabs */}
      <div className="no-print">
        <ScrollableSegmentedStrip
          size="sm"
          tabWidth="166px"
          centerWhenFits={false}
          aria-label="گزارش‌های مالی و مدیریتی"
          value={tab}
          onValueChange={(v) => setTab(v as ReportTab)}
          items={[
            { value: 'statutory', label: <span dir="rtl">خروجی بیمه / مالیات / مودیان</span> },
            { value: 'seasonal-169', label: <span dir="rtl">معاملات فصلی ماده ۱۶۹</span> },
            { value: 'vat', label: <span dir="rtl">ارزش افزوده مودیان</span> },
            { value: 'abc', label: <span dir="rtl">تحلیل هوشمند ABC</span> },
            { value: 'commissions', label: <span dir="rtl">پورسانت بازاریابان</span> },
            { value: 'product-profit', label: <span dir="rtl">سود کالا و فاکتور</span> },
            { value: 'aging', label: <span dir="rtl">سنی مطالبات (Aging)</span> },
            { value: 'party-ledger', label: <span dir="rtl">صورتحساب طرف‌حساب</span> },
            { value: 'cashflow', label: <span dir="rtl">صورت جریان وجوه نقد</span> },
            { value: 'balance', label: <span dir="rtl">ترازنامه</span> },
            { value: 'pnl', label: <span dir="rtl">صورت سود و زیان</span> },
            { value: 'ledger', label: <span dir="rtl">دفتر کل و معین</span> },
            { value: 'moroor', label: <span dir="rtl">مرور حساب‌ها (دریل‌داون)</span> },
            { value: 'trial', label: <span dir="rtl">تراز آزمایشی (۲/۴/۶/۸ ستونی)</span> },
          ]}
        />
      </div>

      <AnimatedTabPanel
        tabKey={tab}
        tabOrder={[
          'trial',
          'moroor',
          'ledger',
          'pnl',
          'balance',
          'cashflow',
          'party-ledger',
          'aging',
          'product-profit',
          'commissions',
          'abc',
          'vat',
          'seasonal-169',
          'statutory',
        ]}
        className="space-y-5"
      >
      {/* Holoo Signature Report: Moroor-e Hesabha (Multi-Level Drill-Down) */}
      {tab === 'moroor' && (
        <div className="glass-panel rounded-[24px] overflow-hidden print-container">
          <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
                مرور حساب‌ها (گروه → کل → معین → ریز گردش دفتر)
              </h2>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600 dark:text-[#94A3B8] mt-1.5">
                <button
                  onClick={() => {
                    setMoroorLevel('group');
                    setMoroorParent(undefined);
                    setMoroorBreadcrumb([]);
                  }}
                  className={`hover:text-[#00668A] dark:hover:text-[#67E8F9] cursor-pointer ${
                    moroorLevel === 'group' ? 'font-bold text-[#00668A] dark:text-[#67E8F9]' : ''
                  }`}
                >
                  همه گروه‌های حساب
                </button>
                {moroorBreadcrumb.map((bc, idx) => (
                  <React.Fragment key={bc.code}>
                    <ChevronLeft className="w-3.5 h-3.5 text-slate-400" />
                    <button
                      onClick={() => {
                        if (bc.level === 'group') {
                          setMoroorLevel('kol');
                          setMoroorParent(bc.code);
                          setMoroorBreadcrumb(moroorBreadcrumb.slice(0, idx + 1));
                        } else {
                          setMoroorLevel('moein');
                          setMoroorParent(bc.code);
                          setMoroorBreadcrumb(moroorBreadcrumb.slice(0, idx + 1));
                        }
                      }}
                      className="hover:text-[#00668A] dark:hover:text-[#67E8F9] font-semibold text-[#141C27] dark:text-[#F8FAFC] cursor-pointer"
                    >
                      {bc.code} — {bc.title}
                    </button>
                  </React.Fragment>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs no-print">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-600 dark:text-[#94A3B8]">از تاریخ:</span>
                <input
                  dir="ltr"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  placeholder="1404/01/01"
                  className="w-full sm:w-28 min-w-0 min-h-[44px] px-2.5 py-2 font-code text-left rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-600 dark:text-[#94A3B8]">تا تاریخ:</span>
                <input
                  dir="ltr"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  placeholder="1404/12/29"
                  className="w-full sm:w-28 min-w-0 min-h-[44px] px-2.5 py-2 font-code text-left rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
                />
              </div>
              {(fromDate || toDate) && (
                <button
                  onClick={() => {
                    setFromDate('');
                    setToDate('');
                  }}
                  className="text-rose-600 dark:text-[#FB7185] hover:underline cursor-pointer"
                >
                  حذف بازه
                </button>
              )}
            </div>
          </div>

          <div
            ref={moroorVirtualList.containerRef}
            className="overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch] max-h-[600px] overflow-y-auto"
          >
            <table className="w-full min-w-[760px] text-right text-xs border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-slate-200/70 dark:border-white/[0.10] bg-slate-100/85 dark:bg-[#0B131E]/90 backdrop-blur-md text-slate-600 dark:text-[#94A3B8]">
                  <th className="py-3 px-4">کد</th>
                  <th className="py-3 px-4">عنوان سرفصل (کلیک برای دریل‌داون)</th>
                  <th className="py-3 px-3 text-left">تعداد گردش</th>
                  <th className="py-3 px-4 text-left">گردش بدهکار</th>
                  <th className="py-3 px-4 text-left">گردش بستانکار</th>
                  <th className="py-3 px-4 text-left">مانده بدهکار</th>
                  <th className="py-3 px-4 text-left">مانده بستانکار</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                {moroorRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      در این سطح و بازه تاریخی گردشی ثبت نشده است.
                    </td>
                  </tr>
                ) : (
                  <>
                    {moroorVirtualList.topPadding > 0 && (
                      <tr aria-hidden="true">
                        <td colSpan={7} style={{ height: `${moroorVirtualList.topPadding}px`, padding: 0, border: 0 }} />
                      </tr>
                    )}
                    {moroorRows
                      .slice(moroorVirtualList.visibleStart, moroorVirtualList.visibleEnd)
                      .map((row) => (
                    <tr
                      key={row.code}
                      onClick={() => {
                        if (moroorLevel === 'group') {
                          setMoroorBreadcrumb([{ code: row.code, title: row.title, level: 'group' }]);
                          setMoroorParent(row.code);
                          setMoroorLevel('kol');
                        } else if (moroorLevel === 'kol') {
                          setMoroorBreadcrumb((prev) => [
                            ...prev.filter((b) => b.level === 'group'),
                            { code: row.code, title: row.title, level: 'kol' },
                          ]);
                          setMoroorParent(row.code);
                          setMoroorLevel('moein');
                        } else {
                          setLedgerCode(row.code);
                          setTab('ledger');
                        }
                      }}
                      className="cursor-pointer hover:bg-sky-50/60 dark:hover:bg-white/[0.05] transition-colors"
                    >
                      <td className="py-2.5 px-4 font-code font-bold text-[#00668A] dark:text-[#67E8F9]">
                        {row.code}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-[#141C27] dark:text-[#F8FAFC]">
                        {row.title}
                      </td>
                      <td className="py-2.5 px-3 text-left font-code tabular-nums text-slate-600 dark:text-[#94A3B8]">
                        {toPersianDigits(row.txCount)}
                      </td>
                      <td className="py-2.5 px-4 text-left font-code tabular-nums">
                        {formatMoney(row.totalDebit, unit, false)}
                      </td>
                      <td className="py-2.5 px-4 text-left font-code tabular-nums">
                        {formatMoney(row.totalCredit, unit, false)}
                      </td>
                      <td className="py-2.5 px-4 text-left font-code tabular-nums font-semibold">
                        {row.balanceDebit > 0 ? formatMoney(row.balanceDebit, unit, false) : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-left font-code tabular-nums font-semibold text-emerald-700 dark:text-[#34D399]">
                        {row.balanceCredit > 0 ? formatMoney(row.balanceCredit, unit, false) : '—'}
                      </td>
                    </tr>
                  ))}
                    {moroorVirtualList.bottomPadding > 0 && (
                      <tr aria-hidden="true">
                        <td colSpan={7} style={{ height: `${moroorVirtualList.bottomPadding}px`, padding: 0, border: 0 }} />
                      </tr>
                    )}
                  </>
                )}
              </tbody>
              {moroorRows.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-slate-300/70 dark:border-white/[0.14] bg-slate-100/85 dark:bg-[#0B131E]/90 font-bold text-[#141C27] dark:text-[#F8FAFC]">
                    <td colSpan={3} className="py-3 px-4">
                      جمع کل این سطح ({toPersianDigits(moroorRows.length)} سرفصل)
                    </td>
                    <td className="py-3 px-4 text-left font-code tabular-nums">
                      {formatMoney(moroorTotals.totalDebit, unit, false)}
                    </td>
                    <td className="py-3 px-4 text-left font-code tabular-nums">
                      {formatMoney(moroorTotals.totalCredit, unit, false)}
                    </td>
                    <td className="py-3 px-4 text-left font-code tabular-nums">
                      {formatMoney(moroorTotals.balanceDebit, unit, false)}
                    </td>
                    <td className="py-3 px-4 text-left font-code tabular-nums">
                      {formatMoney(moroorTotals.balanceCredit, unit, false)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {/* Trial Balance 2/4/6/8 Columns */}
      {tab === 'trial' && (
        <TableFocusWrapper
          tableKey="reports-trial"
          title={`تراز آزمایشی ${toPersianDigits(trialCols)} ستونی`}
          subtitle={profile.companyName}
          className="glass-panel rounded-[24px] overflow-hidden print-container"
        >
          <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
                تراز آزمایشی {toPersianDigits(trialCols)} ستونی — {profile.companyName}
              </h2>
              <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-0.5">
                سال مالی {toPersianDigits(profile.fiscalYear)} · واحد پول:{' '}
                {unit === 'IRT' ? 'تومان' : 'ریال'}
              </p>
            </div>
            <div className="no-print max-w-full">
              <ScrollableSegmentedStrip
                size="sm"
                tabWidth="76px"
                centerWhenFits={false}
                aria-label="تعداد ستون‌های تراز آزمایشی"
                value={String(trialCols)}
                onValueChange={(v) => setTrialCols(Number(v) as 2 | 4 | 6 | 8)}
                items={[8, 6, 4, 2].map((cols) => ({
                  value: String(cols),
                  label: <span dir="rtl">{toPersianDigits(cols)} ستونی</span>,
                }))}
              />
            </div>
          </div>

          <div
            ref={trialVirtualList.containerRef}
            className="overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch] max-h-[620px] overflow-y-auto"
          >
            <table className="w-full min-w-[760px] text-right text-xs border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-slate-200/70 dark:border-white/[0.10] bg-slate-100/85 dark:bg-[#0B131E]/90 backdrop-blur-md text-slate-600 dark:text-[#94A3B8]">
                  <th className="py-3 px-3 apex-sticky-col">کد</th>
                  <th className="py-3 px-3">عنوان حساب</th>
                  {trialCols === 8 && (
                    <>
                      <th className="py-3 px-3 text-left">اول دوره بد</th>
                      <th className="py-3 px-3 text-left">اول دوره بس</th>
                    </>
                  )}
                  {trialCols >= 6 && (
                    <>
                      <th className="py-3 px-3 text-left">گردش دوره بد</th>
                      <th className="py-3 px-3 text-left">گردش دوره بس</th>
                    </>
                  )}
                  {trialCols >= 4 && (
                    <>
                      <th className="py-3 px-3 text-left">جمع گردش بد</th>
                      <th className="py-3 px-3 text-left">جمع گردش بس</th>
                    </>
                  )}
                  <th className="py-3 px-3 text-left">مانده بدهکار</th>
                  <th className="py-3 px-3 text-left">مانده بستانکار</th>
                </tr>
              </thead>
              <LayoutGroup id="trial-balance-rows">
                <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                  {trialVirtualList.topPadding > 0 && (
                    <tr aria-hidden="true">
                      <td
                        colSpan={trialCols + 2}
                        style={{ height: `${trialVirtualList.topPadding}px`, padding: 0, border: 0 }}
                      />
                    </tr>
                  )}
                  <AnimatePresence initial={false}>
                    {(() => {
                      const visibleTrialRows = trialBalance.slice(
                        trialVirtualList.visibleStart,
                        trialVirtualList.visibleEnd
                      );
                      const animateTrialRows =
                        !trialVirtualList.isVirtualized &&
                        shouldAnimateTableLayout(visibleTrialRows.length, perfTier);
                      return visibleTrialRows.map((r) => (
                        <motion.tr
                          key={r.accountCode}
                          layout={animateTrialRows ? 'position' : false}
                          layoutId={animateTrialRows ? `trial-row-${r.accountCode}` : undefined}
                          initial={animateTrialRows ? TABLE_ROW_INITIAL : false}
                          animate={TABLE_ROW_ANIMATE}
                          exit={animateTrialRows ? TABLE_ROW_EXIT : undefined}
                          transition={ROW_LAYOUT_TRANSITION}
                          className="hover:bg-sky-50/60 dark:hover:bg-white/[0.05] will-change-transform transition-colors"
                        >
                          <td className="py-2.5 px-3 font-code font-semibold text-[#00668A] dark:text-[#67E8F9] apex-sticky-col">
                            <AccountQuickPeek
                              accountCode={r.accountCode}
                              onOpenLedger={(code) => {
                                setLedgerCode(code);
                                setTab('ledger');
                              }}
                            >
                              {r.accountCode}
                            </AccountQuickPeek>
                          </td>
                          <td className="py-2.5 px-3 font-medium text-[#141C27] dark:text-[#F8FAFC]">
                            {r.accountTitle}
                          </td>
                          {trialCols === 8 && (
                            <>
                              <td className="py-2.5 px-3 text-left font-code tabular-nums text-slate-600 dark:text-[#94A3B8]">
                                {r.openingDebit > 0 ? formatMoney(r.openingDebit, unit, false) : '—'}
                              </td>
                              <td className="py-2.5 px-3 text-left font-code tabular-nums text-slate-600 dark:text-[#94A3B8]">
                                {r.openingCredit > 0 ? formatMoney(r.openingCredit, unit, false) : '—'}
                              </td>
                            </>
                          )}
                          {trialCols >= 6 && (
                            <>
                              <td className="py-2.5 px-3 text-left font-code tabular-nums text-slate-700 dark:text-slate-300">
                                {r.periodDebit > 0 ? formatMoney(r.periodDebit, unit, false) : '—'}
                              </td>
                              <td className="py-2.5 px-3 text-left font-code tabular-nums text-slate-700 dark:text-slate-300">
                                {r.periodCredit > 0 ? formatMoney(r.periodCredit, unit, false) : '—'}
                              </td>
                            </>
                          )}
                          {trialCols >= 4 && (
                            <>
                              <td className="py-2.5 px-3 text-left font-code tabular-nums">
                                {formatMoney(r.totalDebit, unit, false)}
                              </td>
                              <td className="py-2.5 px-3 text-left font-code tabular-nums">
                                {formatMoney(r.totalCredit, unit, false)}
                              </td>
                            </>
                          )}
                          <td className="py-2.5 px-3 text-left font-code tabular-nums font-semibold text-[#141C27] dark:text-[#F8FAFC]">
                            {r.balanceDebit > 0 ? formatMoney(r.balanceDebit, unit, false) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-left font-code tabular-nums font-semibold text-emerald-700 dark:text-[#34D399]">
                            {r.balanceCredit > 0 ? formatMoney(r.balanceCredit, unit, false) : '—'}
                          </td>
                        </motion.tr>
                      ));
                    })()}
                  </AnimatePresence>
                  {trialVirtualList.bottomPadding > 0 && (
                    <tr aria-hidden="true">
                      <td
                        colSpan={trialCols + 2}
                        style={{ height: `${trialVirtualList.bottomPadding}px`, padding: 0, border: 0 }}
                      />
                    </tr>
                  )}
                </tbody>
              </LayoutGroup>
              <tfoot className="sticky bottom-0 z-10">
                <tr className="border-t-2 border-slate-300/70 dark:border-white/[0.14] bg-slate-100/90 dark:bg-[#0B131E]/95 backdrop-blur-md font-bold text-[#141C27] dark:text-[#F8FAFC]">
                  <td colSpan={2} className="py-3 px-3">
                    جمع کل تراز آزمایشی
                  </td>
                  {trialCols === 8 && (
                    <>
                      <td className="py-3 px-3 text-left font-code tabular-nums">
                        {formatMoney(trialTotals.openD, unit, false)}
                      </td>
                      <td className="py-3 px-3 text-left font-code tabular-nums">
                        {formatMoney(trialTotals.openC, unit, false)}
                      </td>
                    </>
                  )}
                  {trialCols >= 6 && (
                    <>
                      <td className="py-3 px-3 text-left font-code tabular-nums">
                        {formatMoney(trialTotals.perD, unit, false)}
                      </td>
                      <td className="py-3 px-3 text-left font-code tabular-nums">
                        {formatMoney(trialTotals.perC, unit, false)}
                      </td>
                    </>
                  )}
                  {trialCols >= 4 && (
                    <>
                      <td className="py-3 px-3 text-left font-code tabular-nums">
                        {formatMoney(trialTotals.totD, unit, false)}
                      </td>
                      <td className="py-3 px-3 text-left font-code tabular-nums">
                        {formatMoney(trialTotals.totC, unit, false)}
                      </td>
                    </>
                  )}
                  <td className="py-3 px-3 text-left font-code tabular-nums">
                    {formatMoney(trialTotals.balD, unit, false)}
                  </td>
                  <td className="py-3 px-3 text-left font-code tabular-nums">
                    {formatMoney(trialTotals.balC, unit, false)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </TableFocusWrapper>
      )}

      {/* Income Statement (P&L) */}
      {tab === 'pnl' && (
        <div className="space-y-5">
        <div className="max-w-3xl glass-panel rounded-[24px] p-6 space-y-4 print-container">
          <div className="border-b border-slate-200/70 dark:border-white/[0.08] pb-3">
            <h2 className="text-base font-bold text-[#141C27] dark:text-[#F8FAFC]">
              صورت سود و زیان جامع — سال مالی {toPersianDigits(profile.fiscalYear)}
            </h2>
            <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-0.5">{profile.companyName}</p>
          </div>

          <div className="divide-y divide-slate-200/60 dark:divide-white/[0.06] text-sm">
            <div className="py-3 flex justify-between">
              <span className="text-slate-700 dark:text-slate-300">درآمد ناخالص فروش کالا و خدمات</span>
              <span className="font-code tabular-nums font-semibold text-[#141C27] dark:text-[#F8FAFC]">
                {formatMoney(incomeStatement.grossSales, unit)}
              </span>
            </div>
            <div className="py-3 flex justify-between text-rose-700 dark:text-[#FB7185]">
              <span>کسر می‌شود: برگشت از فروش و تخفیفات</span>
              <span className="font-code tabular-nums">
                ({formatMoney(incomeStatement.salesReturns, unit)})
              </span>
            </div>
            <div className="py-3 flex justify-between font-bold glass-subcard px-3.5 rounded-xl my-1 text-[#141C27] dark:text-[#F8FAFC]">
              <span>فروش خالص دوره</span>
              <span className="font-code tabular-nums">{formatMoney(incomeStatement.netSales, unit)}</span>
            </div>
            <div className="py-3 flex justify-between text-slate-700 dark:text-slate-300">
              <span>کسر می‌شود: بهای تمام‌شده کالای فروش‌رفته (COGS)</span>
              <span className="font-code tabular-nums">
                ({formatMoney(incomeStatement.cogs, unit)})
              </span>
            </div>
            <div className="py-3 flex justify-between font-bold text-[#00668A] dark:text-[#67E8F9] bg-sky-500/10 border border-cyan-500/20 px-3.5 rounded-xl my-1">
              <FinancialRatioTooltip
                title="حاشیه سود ناخالص"
                valueLabel={`${toPersianDigits(incomeStatement.grossMarginPct.toFixed(1))}٪`}
                formula="(فروش خالص − بهای تمام‌شده کالای فروش‌رفته) ÷ فروش خالص × ۱۰۰"
                benchmark="معمولاً ۱۵٪ تا ۳۵٪ بسته به صنعت"
                interpretation="کیفیت قیمت‌گذاری و کنترل بهای تمام‌شده خرید/تولید را پیش از هزینه‌های اداری نشان می‌دهد."
                tone={incomeStatement.grossMarginPct >= 15 ? 'healthy' : incomeStatement.grossMarginPct > 0 ? 'warning' : 'critical'}
              >
                <span>
                  سود ناخالص ({toPersianDigits(incomeStatement.grossMarginPct.toFixed(1))}٪)
                </span>
              </FinancialRatioTooltip>
              <span className="font-code tabular-nums">
                {formatMoney(incomeStatement.grossProfit, unit)}
              </span>
            </div>

            {incomeStatement.expenseRows
              .filter((exp) => !exp.code.startsWith('809'))
              .map((exp) => (
                <div
                  key={exp.code}
                  className="py-2.5 flex justify-between text-xs text-slate-600 dark:text-[#94A3B8] pr-4"
                >
                  <span>
                    {exp.code} — {exp.title}
                  </span>
                  <span className="font-code tabular-nums">({formatMoney(exp.amount, unit)})</span>
                </div>
              ))}

            <div className="py-3 flex justify-between font-bold text-indigo-800 dark:text-indigo-300 bg-indigo-500/10 border border-indigo-400/20 px-3.5 rounded-xl my-1">
              <span>سود (زیان) عملیاتی دوره</span>
              <span className="font-code tabular-nums">
                {formatMoney(incomeStatement.operatingProfit, unit)}
              </span>
            </div>

            {incomeStatement.otherRevenue !== 0 && (
              <div className="py-3 flex justify-between text-emerald-700 dark:text-[#34D399]">
                <span>
                  اضافه می‌شود: سایر درآمدها و اضافی انبارگردانی
                  {incomeStatement.fxGain !== 0
                    ? ` (شامل ${formatMoney(incomeStatement.fxGain, unit)} سود تسعیر ارز)`
                    : ''}
                </span>
                <span className="font-code tabular-nums font-semibold">
                  {formatMoney(incomeStatement.otherRevenue, unit)}
                </span>
              </div>
            )}

            {incomeStatement.expenseRows
              .filter((exp) => exp.code.startsWith('809'))
              .map((exp) => (
                <div
                  key={exp.code}
                  className="py-2.5 flex justify-between text-xs text-rose-700 dark:text-[#FB7185] pr-4"
                >
                  <span>
                    {exp.code} — {exp.title} (غیرعملیاتی / مالی)
                  </span>
                  <span className="font-code tabular-nums">({formatMoney(exp.amount, unit)})</span>
                </div>
              ))}

            <div className="py-4 flex justify-between text-base font-extrabold border-t-2 border-slate-300/70 dark:border-white/[0.14] text-[#141C27] dark:text-[#F8FAFC]">
              <FinancialRatioTooltip
                title="حاشیه سود خالص دوره"
                valueLabel={`${toPersianDigits(incomeStatement.netMarginPct.toFixed(1))}٪`}
                formula="سود خالص دوره ÷ فروش خالص × ۱۰۰"
                benchmark="بالاتر از ۱۰٪ نشانه بازدهی مطلوب است"
                interpretation="بازده نهایی کسب‌وکار از کل فروش خالص پس از کسر تمامی هزینه‌های عملیاتی و غیرعملیاتی."
                tone={incomeStatement.netMarginPct >= 10 ? 'healthy' : incomeStatement.netMarginPct > 0 ? 'warning' : 'critical'}
              >
                <span>
                  سود (زیان) خالص دوره ({toPersianDigits(incomeStatement.netMarginPct.toFixed(1))}٪)
                </span>
              </FinancialRatioTooltip>
              <span
                className={`font-code tabular-nums ${
                  incomeStatement.netProfit >= 0
                    ? 'text-emerald-700 dark:text-[#34D399]'
                    : 'text-rose-700 dark:text-[#FB7185]'
                }`}
              >
                {formatAccountingMoney(incomeStatement.netProfit, unit)}
              </span>
            </div>
          </div>
        </div>
        <div className="max-w-3xl no-print">
          <CostCenterBudgetVarianceStrip compact />
        </div>
        </div>
      )}

      {/* Balance Sheet — Standard Iranian Financial Reporting Classification (Current vs Non-Current) */}
      {tab === 'balance' && (() => {
        const isCurrentAsset = (code: string) => {
          const prefix = Number(code.slice(0, 3));
          return Number.isFinite(prefix) ? prefix < 150 : true;
        };
        const isCurrentLiability = (code: string) => {
          const prefix = Number(code.slice(0, 3));
          return Number.isFinite(prefix) ? prefix < 350 : true;
        };

        const currentAssets = balanceSheet.assets.filter((a) => isCurrentAsset(a.code));
        const nonCurrentAssets = balanceSheet.assets.filter((a) => !isCurrentAsset(a.code));
        const totalCurrentAssets = currentAssets.reduce((sum, a) => sum + a.amount, 0);
        const totalNonCurrentAssets = nonCurrentAssets.reduce((sum, a) => sum + a.amount, 0);

        const currentLiabilities = balanceSheet.liabilities.filter((l) => isCurrentLiability(l.code));
        const nonCurrentLiabilities = balanceSheet.liabilities.filter((l) => !isCurrentLiability(l.code));
        const totalCurrentLiabilities = currentLiabilities.reduce((sum, l) => sum + l.amount, 0);
        const totalNonCurrentLiabilities = nonCurrentLiabilities.reduce((sum, l) => sum + l.amount, 0);

        const workingCapital = totalCurrentAssets - totalCurrentLiabilities;
        const currentRatio =
          totalCurrentLiabilities > 0 ? totalCurrentAssets / totalCurrentLiabilities : null;
        const debtToAssetPct =
          balanceSheet.totalAssets > 0
            ? (balanceSheet.totalLiabilities / balanceSheet.totalAssets) * 100
            : 0;

        return (
        <div className="space-y-4 print-container">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="glass-panel rounded-[20px] p-4">
              <div className="text-slate-600 dark:text-[#94A3B8]">سرمایه در گردش (دارایی جاری − بدهی جاری)</div>
              <div
                className={`mt-1.5 font-code tabular-nums font-bold text-sm ${
                  workingCapital >= 0
                    ? 'text-emerald-700 dark:text-[#34D399]'
                    : 'text-rose-700 dark:text-[#FB7185]'
                }`}
              >
                {formatAccountingMoney(workingCapital, unit)}
              </div>
            </div>
            <div className="glass-panel rounded-[20px] p-4">
              <div className="text-slate-600 dark:text-[#94A3B8]">نسبت جاری (توان ایفای تعهدات کوتاه‌مدت)</div>
              <div
                className={`mt-1.5 font-code tabular-nums font-bold text-sm ${
                  currentRatio === null || currentRatio >= 1.5
                    ? 'text-emerald-700 dark:text-[#34D399]'
                    : currentRatio >= 1
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-rose-700 dark:text-[#FB7185]'
                }`}
              >
                {currentRatio === null ? 'بدون بدهی جاری' : `${toPersianDigits(currentRatio.toFixed(2))} برابر`}
              </div>
            </div>
            <div className="glass-panel rounded-[20px] p-4">
              <div className="text-slate-600 dark:text-[#94A3B8]">نسبت بدهی به کل دارایی‌ها</div>
              <div className="mt-1.5 font-code tabular-nums font-bold text-sm text-[#141C27] dark:text-[#F8FAFC]">
                {toPersianDigits(debtToAssetPct.toFixed(1))}٪
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass-panel rounded-[24px] p-5 space-y-4">
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC] border-b border-slate-200/70 dark:border-white/[0.08] pb-2">
                  دارایی‌های جاری
                </h3>
                <div className="divide-y divide-slate-200/60 dark:divide-white/[0.06] text-xs">
                  {currentAssets.map((a) => (
                    <div key={a.code} className="py-2 flex justify-between gap-2">
                      <span className="text-slate-700 dark:text-slate-300">
                        <span className="font-code text-[#00668A] dark:text-[#67E8F9] ml-2">{a.code}</span>
                        {a.title}
                      </span>
                      <span className="font-code tabular-nums font-medium text-[#141C27] dark:text-[#F8FAFC]">
                        {formatAccountingMoney(a.amount, unit)}
                      </span>
                    </div>
                  ))}
                  {currentAssets.length === 0 && (
                    <div className="py-2 text-slate-500 dark:text-[#94A3B8]">مانده دارایی جاری ثبت نشده است.</div>
                  )}
                </div>
                <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] flex justify-between text-xs font-bold text-[#141C27] dark:text-[#F8FAFC]">
                  <span>جمع دارایی‌های جاری</span>
                  <span className="font-code tabular-nums">{formatAccountingMoney(totalCurrentAssets, unit)}</span>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <h3 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC] border-b border-slate-200/70 dark:border-white/[0.08] pb-2">
                  دارایی‌های غیرجاری
                </h3>
                <div className="divide-y divide-slate-200/60 dark:divide-white/[0.06] text-xs">
                  {nonCurrentAssets.map((a) => (
                    <div key={a.code} className="py-2 flex justify-between gap-2">
                      <span className="text-slate-700 dark:text-slate-300">
                        <span className="font-code text-[#00668A] dark:text-[#67E8F9] ml-2">{a.code}</span>
                        {a.title}
                      </span>
                      <span className="font-code tabular-nums font-medium text-[#141C27] dark:text-[#F8FAFC]">
                        {formatAccountingMoney(a.amount, unit)}
                      </span>
                    </div>
                  ))}
                  {nonCurrentAssets.length === 0 && (
                    <div className="py-2 text-slate-500 dark:text-[#94A3B8]">مانده دارایی غیرجاری (ثابت/بلندمدت) ثبت نشده است.</div>
                  )}
                </div>
                <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] flex justify-between text-xs font-bold text-[#141C27] dark:text-[#F8FAFC]">
                  <span>جمع دارایی‌های غیرجاری</span>
                  <span className="font-code tabular-nums">{formatAccountingMoney(totalNonCurrentAssets, unit)}</span>
                </div>
              </div>

              <div className="pt-3 border-t-2 border-slate-300/70 dark:border-white/[0.14] flex justify-between text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
                <span>جمع کل دارایی‌ها</span>
                <span className="font-code tabular-nums text-[#00668A] dark:text-[#67E8F9]">
                  {formatAccountingMoney(balanceSheet.totalAssets, unit)}
                </span>
              </div>
            </div>

            <div className="glass-panel rounded-[24px] p-5 space-y-4">
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC] border-b border-slate-200/70 dark:border-white/[0.08] pb-2">
                  بدهی‌های جاری
                </h3>
                <div className="divide-y divide-slate-200/60 dark:divide-white/[0.06] text-xs">
                  {currentLiabilities.map((l) => (
                    <div key={l.code} className="py-2 flex justify-between gap-2">
                      <span className="text-slate-700 dark:text-slate-300">
                        <span className="font-code text-[#00668A] dark:text-[#67E8F9] ml-2">{l.code}</span>
                        {l.title}
                      </span>
                      <span className="font-code tabular-nums font-medium text-[#141C27] dark:text-[#F8FAFC]">
                        {formatAccountingMoney(l.amount, unit)}
                      </span>
                    </div>
                  ))}
                  {currentLiabilities.length === 0 && (
                    <div className="py-2 text-slate-500 dark:text-[#94A3B8]">مانده بدهی جاری ثبت نشده است.</div>
                  )}
                </div>
                <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] flex justify-between text-xs font-bold text-[#141C27] dark:text-[#F8FAFC]">
                  <span>جمع بدهی‌های جاری</span>
                  <span className="font-code tabular-nums">{formatAccountingMoney(totalCurrentLiabilities, unit)}</span>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <h3 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC] border-b border-slate-200/70 dark:border-white/[0.08] pb-2">
                  بدهی‌های غیرجاری
                </h3>
                <div className="divide-y divide-slate-200/60 dark:divide-white/[0.06] text-xs">
                  {nonCurrentLiabilities.map((l) => (
                    <div key={l.code} className="py-2 flex justify-between gap-2">
                      <span className="text-slate-700 dark:text-slate-300">
                        <span className="font-code text-[#00668A] dark:text-[#67E8F9] ml-2">{l.code}</span>
                        {l.title}
                      </span>
                      <span className="font-code tabular-nums font-medium text-[#141C27] dark:text-[#F8FAFC]">
                        {formatAccountingMoney(l.amount, unit)}
                      </span>
                    </div>
                  ))}
                  {nonCurrentLiabilities.length === 0 && (
                    <div className="py-2 text-slate-500 dark:text-[#94A3B8]">مانده بدهی غیرجاری (تسهیلات بلندمدت) ثبت نشده است.</div>
                  )}
                </div>
                <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] flex justify-between text-xs font-bold text-[#141C27] dark:text-[#F8FAFC]">
                  <span>جمع کل بدهی‌ها</span>
                  <span className="font-code tabular-nums">{formatAccountingMoney(totalCurrentLiabilities + totalNonCurrentLiabilities, unit)}</span>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <h3 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC] border-b border-slate-200/70 dark:border-white/[0.08] pb-2">
                  حقوق صاحبان سهام
                </h3>
                <div className="divide-y divide-slate-200/60 dark:divide-white/[0.06] text-xs">
                  {balanceSheet.equity.map((e) => (
                    <div key={e.code} className="py-2 flex justify-between gap-2">
                      <span className="text-slate-700 dark:text-slate-300">
                        <span className="font-code text-[#00668A] dark:text-[#67E8F9] ml-2">{e.code}</span>
                        {e.title}
                      </span>
                      <span className="font-code tabular-nums font-medium text-[#141C27] dark:text-[#F8FAFC]">
                        {formatAccountingMoney(e.amount, unit)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] flex justify-between text-xs font-bold text-[#141C27] dark:text-[#F8FAFC]">
                  <span>جمع حقوق صاحبان سهام</span>
                  <span className="font-code tabular-nums">{formatAccountingMoney(balanceSheet.totalEquity, unit)}</span>
                </div>
              </div>

              <div className="pt-3 border-t-2 border-slate-300/70 dark:border-white/[0.14] flex justify-between text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
                <span>جمع بدهی‌ها و حقوق صاحبان سهام</span>
                <span className="font-code tabular-nums text-emerald-700 dark:text-[#34D399]">
                  {formatAccountingMoney(balanceSheet.totalLiabilities + balanceSheet.totalEquity, unit)}
                </span>
              </div>
            </div>
          </div>
          <div className="text-xs text-slate-500">
            وضعیت معادله حسابداری ترازنامه:{' '}
            <strong
              className={
                balanceSheet.isBalanced
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-700 dark:text-rose-400'
              }
            >
              {balanceSheet.isBalanced
                ? 'دارایی‌ها دقیقاً برابر با بدهی‌ها + حقوق صاحبان سهام است.'
                : 'عدم توازن ترازنامه — لطفاً مرکز حسابرسی را بررسی کنید.'}
            </strong>
          </div>
        </div>
        );
      })()}

      {/* Direct-Method Cash Flow Statement (استاندارد حسابداری شماره ۲) */}
      {tab === 'cashflow' && (
        <div className="space-y-4 print-container">
          <div className="glass-panel rounded-[24px] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 dark:border-white/[0.08] pb-3">
              <div>
                <h2 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
                  صورت جریان وجوه نقد (روش مستقیم) — سال مالی {toPersianDigits(profile.fiscalYear)}
                </h2>
                <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-0.5">
                  تفکیک فعالیت‌های عملیاتی، سرمایه‌گذاری و تأمین مالی (انتقالات داخلی صندوق↔بانک خنثی شده‌اند)
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                  cashFlowSummary.isReconciled
                    ? 'text-emerald-700 dark:text-[#34D399]'
                    : 'text-rose-700 dark:text-[#FB7185]'
                }`}
              >
                {cashFlowSummary.isReconciled ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <AlertTriangle className="w-4 h-4" />
                )}
                <span>
                  {cashFlowSummary.isReconciled
                    ? 'تطابق ۱۰۰٪ با مانده صندوق و بانک (۱۰۱/۱۰۲)'
                    : 'مغایرت جریان نقدی با دفاتر'}
                </span>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <div className="glass-subcard p-3.5 rounded-2xl">
                <div className="text-slate-600 dark:text-[#94A3B8]">موجودی نقد ابتدای دوره</div>
                <div className="mt-1.5 font-code tabular-nums font-bold text-sm text-[#141C27] dark:text-[#F8FAFC]">
                  {formatAccountingMoney(cashFlowSummary.openingCash, unit)}
                </div>
              </div>
              <div className="glass-subcard p-3.5 rounded-2xl">
                <div className="text-slate-600 dark:text-[#94A3B8]">خالص فعالیت‌های عملیاتی</div>
                <div
                  className={`mt-1.5 font-code tabular-nums font-bold text-sm ${
                    cashFlowSummary.netOperating >= 0
                      ? 'text-emerald-700 dark:text-[#34D399]'
                      : 'text-rose-700 dark:text-[#FB7185]'
                  }`}
                >
                  {formatAccountingMoney(cashFlowSummary.netOperating, unit)}
                </div>
              </div>
              <div className="glass-subcard p-3.5 rounded-2xl">
                <div className="text-slate-600 dark:text-[#94A3B8]">خالص فعالیت‌های سرمایه‌گذاری</div>
                <div
                  className={`mt-1.5 font-code tabular-nums font-bold text-sm ${
                    cashFlowSummary.netInvesting >= 0
                      ? 'text-[#141C27] dark:text-[#F8FAFC]'
                      : 'text-rose-700 dark:text-[#FB7185]'
                  }`}
                >
                  {formatAccountingMoney(cashFlowSummary.netInvesting, unit)}
                </div>
              </div>
              <div className="glass-subcard p-3.5 rounded-2xl">
                <div className="text-slate-600 dark:text-[#94A3B8]">خالص فعالیت‌های تأمین مالی</div>
                <div
                  className={`mt-1.5 font-code tabular-nums font-bold text-sm ${
                    cashFlowSummary.netFinancing >= 0
                      ? 'text-[#141C27] dark:text-[#F8FAFC]'
                      : 'text-rose-700 dark:text-[#FB7185]'
                  }`}
                >
                  {formatAccountingMoney(cashFlowSummary.netFinancing, unit)}
                </div>
              </div>
              <div className="glass-subcard active-card-glow p-3.5 rounded-2xl">
                <div className="text-[#00668A] dark:text-[#67E8F9] font-semibold">موجودی نقد پایان دوره</div>
                <div className="mt-1.5 font-code tabular-nums font-bold text-sm text-[#00668A] dark:text-[#67E8F9]">
                  {formatAccountingMoney(cashFlowSummary.closingCash, unit)}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch]">
              <table className="w-full min-w-[760px] text-right text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/70 dark:border-white/[0.10] bg-slate-100/85 dark:bg-[#0B131E]/90 text-slate-600 dark:text-[#94A3B8]">
                    <th className="py-2.5 px-3">شماره سند</th>
                    <th className="py-2.5 px-3">تاریخ</th>
                    <th className="py-2.5 px-3">طبقه‌بندی فعالیت</th>
                    <th className="py-2.5 px-3">حساب متقابل</th>
                    <th className="py-2.5 px-3">شرح جریان نقدی</th>
                    <th className="py-2.5 px-3 text-left">ورود / خروج نقدی</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                  {cashFlowSummary.lines.map((line, idx) => (
                    <tr key={`${line.voucherId}_${idx}`} className="hover:bg-sky-50/60 dark:hover:bg-white/[0.05] transition-colors">
                      <td className="py-2.5 px-3 font-code font-semibold text-[#00668A] dark:text-[#67E8F9]">
                        #{toPersianDigits(line.voucherNumber)}
                      </td>
                      <td className="py-2.5 px-3 font-code">{line.date}</td>
                      <td className="py-2.5 px-3">
                        {line.activity === 'operating'
                          ? 'عملیاتی'
                          : line.activity === 'investing'
                            ? 'سرمایه‌گذاری'
                            : 'تأمین مالی'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-code text-slate-500 dark:text-[#94A3B8] ml-1">{line.counterpartCode}</span>
                        {line.counterpartTitle}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">{line.description}</td>
                      <td
                        className={`py-2.5 px-3 text-left font-code tabular-nums font-semibold ${
                          line.amount >= 0
                            ? 'text-emerald-700 dark:text-[#34D399]'
                            : 'text-rose-700 dark:text-[#FB7185]'
                        }`}
                      >
                        {formatAccountingMoney(line.amount, unit)}
                      </td>
                    </tr>
                  ))}
                  {cashFlowSummary.lines.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500 dark:text-slate-400">
                        گردش نقدی عملیاتی پس از سند افتتاحیه در این سال مالی ثبت نشده است.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Account Ledger — Interactive Split-Pane Ledger + Side Voucher Preview */}
      {tab === 'ledger' && (() => {
        const splitVoucher =
          splitVoucherNum !== null
            ? vouchers.find((v) => v.voucherNumber === splitVoucherNum) || null
            : null;

        return (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className={`${splitVoucher ? 'xl:col-span-7' : 'xl:col-span-12'} glass-panel rounded-[24px] overflow-hidden print-container transition-all`}>
          <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
                دفتر کل و معین (گردش با مانده در خط)
              </h2>
              <p className="text-[11px] text-slate-600 dark:text-[#94A3B8] mt-0.5 no-print">
                روی هر ردیف کلیک کنید تا کل سند مربوطه در پنل کناری بدون خروج از دفتر نمایش داده شود
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs no-print">
              <div className="w-full sm:w-64 min-w-0">
                <SmartSearchCombobox
                  mode="picker"
                  compact
                  options={accountPickerOptions}
                  value={ledgerCode}
                  onSelect={(opt) => {
                    setLedgerCode(opt.id);
                    setSplitVoucherNum(null);
                  }}
                  placeholder="جستجوی کد یا عنوان حساب..."
                />
              </div>
              <input
                dir="ltr"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                placeholder="از تاریخ 1404/01/01"
                className="w-full sm:w-32 min-w-0 min-h-[44px] px-2.5 py-2 font-code text-left rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
              />
              <input
                dir="ltr"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                placeholder="تا تاریخ 1404/12/29"
                className="w-full sm:w-32 min-w-0 min-h-[44px] px-2.5 py-2 font-code text-left rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
              />
            </div>
          </div>
          <div
            ref={ledgerVirtualList.containerRef}
            className="overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch] max-h-[620px] overflow-y-auto"
          >
            <table className="w-full min-w-[760px] text-right text-xs border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-slate-200/70 dark:border-white/[0.10] bg-slate-100/85 dark:bg-[#0B131E]/90 backdrop-blur-md text-slate-600 dark:text-[#94A3B8]">
                  <th className="py-3 px-4">شماره سند</th>
                  <th className="py-3 px-4">تاریخ</th>
                  <th className="py-3 px-4">شرح آرتیکل</th>
                  <th className="py-3 px-4 text-left">بدهکار</th>
                  <th className="py-3 px-4 text-left">بستانکار</th>
                  <th className="py-3 px-4 text-left">مانده در خط</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                {ledgerEntries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500 dark:text-[#94A3B8]">
                      گردشی برای این حساب ثبت نشده است.
                    </td>
                  </tr>
                ) : (
                  <>
                    {ledgerVirtualList.topPadding > 0 && (
                      <tr aria-hidden="true" style={{ height: ledgerVirtualList.topPadding }}>
                        <td colSpan={6} className="p-0 border-0" />
                      </tr>
                    )}
                    {ledgerEntries
                      .slice(ledgerVirtualList.visibleStart, ledgerVirtualList.visibleEnd)
                      .map((row, sliceIdx) => {
                        const idx = ledgerVirtualList.visibleStart + sliceIdx;
                        const isSplitActive = splitVoucherNum === row.voucherNumber;
                        return (
                          <tr
                            key={`${row.voucherNumber}-${row.date}-${idx}`}
                            onClick={() => setSplitVoucherNum(isSplitActive ? null : row.voucherNumber)}
                            className={`cursor-pointer transition-colors ${
                              isSplitActive
                                ? 'bg-sky-100/75 dark:bg-sky-400/15'
                                : 'hover:bg-sky-50/60 dark:hover:bg-white/[0.05]'
                            }`}
                          >
                            <td className="py-2.5 px-4 font-code font-semibold">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSplitVoucherNum(row.voucherNumber);
                                }}
                                className="text-[#00668A] dark:text-[#67E8F9] hover:underline cursor-pointer"
                                title="پیش‌نمایش سند در پنل کناری"
                              >
                                #{toPersianDigits(row.voucherNumber)}
                              </button>
                            </td>
                            <td className="py-2.5 px-4 font-code text-slate-600 dark:text-[#94A3B8]">
                              {toPersianDigits(row.date)}
                            </td>
                            <td className="py-2.5 px-4 text-[#141C27] dark:text-[#F8FAFC]">
                              {row.description}
                              {row.partyName ? ` (${row.partyName})` : ''}
                            </td>
                            <td className="py-2.5 px-4 text-left font-code tabular-nums">
                              {row.debit > 0 ? formatMoney(row.debit, unit, false) : '—'}
                            </td>
                            <td className="py-2.5 px-4 text-left font-code tabular-nums">
                              {row.credit > 0 ? formatMoney(row.credit, unit, false) : '—'}
                            </td>
                            <td className="py-2.5 px-4 text-left font-code tabular-nums font-bold">
                              {formatMoney(Math.abs(row.runningBalance), unit, false)}{' '}
                              {row.runningBalance >= 0 ? 'بد' : 'بس'}
                            </td>
                          </tr>
                        );
                      })}
                    {ledgerVirtualList.bottomPadding > 0 && (
                      <tr aria-hidden="true" style={{ height: ledgerVirtualList.bottomPadding }}>
                        <td colSpan={6} className="p-0 border-0" />
                      </tr>
                    )}
                  </>
                )}
              </tbody>
              {ledgerEntries.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-slate-300/70 dark:border-white/[0.14] bg-slate-100/85 dark:bg-[#0B131E]/90 font-bold text-[#141C27] dark:text-[#F8FAFC]">
                    <td colSpan={3} className="py-3 px-4">
                      جمع گردش حساب {ledgerCode}
                    </td>
                    <td className="py-3 px-4 text-left font-code tabular-nums">
                      {formatMoney(
                        ledgerTotals.debit,
                        unit,
                        false
                      )}
                    </td>
                    <td className="py-3 px-4 text-left font-code tabular-nums">
                      {formatMoney(
                        ledgerTotals.credit,
                        unit,
                        false
                      )}
                    </td>
                    <td className="py-3 px-4 text-left font-code tabular-nums">
                      {formatMoney(
                        Math.abs(ledgerEntries[ledgerEntries.length - 1].runningBalance),
                        unit,
                        false
                      )}{' '}
                      {ledgerEntries[ledgerEntries.length - 1].runningBalance >= 0 ? 'بد' : 'بس'}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>

        {/* Instant Split-Pane Side Voucher Preview */}
        {splitVoucher && (
          <aside className="xl:col-span-5 glass-panel active-card-glow rounded-[24px] overflow-hidden sticky top-4 no-print">
            <div className="px-4 py-3 bg-sky-500/10 border-b border-slate-200/70 dark:border-white/[0.10] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-code font-extrabold text-[#00668A] dark:text-[#67E8F9]">
                    سند #{toPersianDigits(splitVoucher.voucherNumber)}
                  </span>
                  <span className="text-slate-500 dark:text-[#94A3B8]">·</span>
                  <span className="font-code text-slate-600 dark:text-slate-300">
                    {toPersianDigits(splitVoucher.date)}
                  </span>
                  <span className="text-slate-500 dark:text-[#94A3B8]">·</span>
                  <span
                    className={
                      splitVoucher.status === 'permanent'
                        ? 'text-emerald-700 dark:text-[#34D399] font-semibold'
                        : 'text-amber-700 dark:text-amber-400 font-semibold'
                    }
                  >
                    {splitVoucher.status === 'permanent' ? 'دائم' : 'موقت'}
                  </span>
                </div>
                <p className="text-[11.5px] text-[#141C27] dark:text-[#F8FAFC] truncate mt-0.5">
                  {splitVoucher.description}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => openVoucherByNumber(splitVoucher.voucherNumber)}
                  className="glass-pill px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#00668A] dark:text-[#67E8F9] cursor-pointer whitespace-nowrap"
                >
                  نمای کامل
                </button>
                <button
                  type="button"
                  onClick={() => setSplitVoucherNum(null)}
                  aria-label="بستن پیش‌نمایش سند"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-[#141C27] dark:hover:text-[#F8FAFC] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch] max-h-[460px] overflow-y-auto">
              <table className="w-full min-w-[760px] text-right text-[11.5px] border-collapse">
                <thead className="bg-slate-100/85 dark:bg-[#0B131E]/90 text-slate-600 dark:text-[#94A3B8] border-b border-slate-200/70 dark:border-white/[0.10] sticky top-0">
                  <tr>
                    <th className="py-2 px-3 font-semibold">سرفصل</th>
                    <th className="py-2 px-3 text-left font-semibold">بدهکار</th>
                    <th className="py-2 px-3 text-left font-semibold">بستانکار</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                  {splitVoucher.lines.map((line, lIdx) => {
                    const isMatchedAcc = line.accountCode.startsWith(ledgerCode);
                    return (
                      <tr
                        key={lIdx}
                        className={
                          isMatchedAcc
                            ? 'bg-sky-100/70 dark:bg-sky-400/15'
                            : 'hover:bg-sky-50/40 dark:hover:bg-white/[0.04]'
                        }
                      >
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-1.5">
                            <span className="font-code font-bold text-[#00668A] dark:text-[#67E8F9]">
                              {toPersianDigits(line.accountCode)}
                            </span>
                            <span className="font-medium text-[#141C27] dark:text-[#F8FAFC]">
                              {line.accountTitle}
                            </span>
                          </div>
                          {(line.description || line.partyName) && (
                            <div className="text-[10.5px] text-slate-500 dark:text-[#94A3B8] mt-0.5 truncate max-w-[230px]">
                              {line.partyName ? `${line.partyName} · ` : ''}
                              {line.description}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 text-left font-code tabular-nums text-[#141C27] dark:text-[#F8FAFC]">
                          {line.debit > 0 ? formatMoney(line.debit, unit, false) : '—'}
                        </td>
                        <td className="py-2 px-3 text-left font-code tabular-nums text-[#141C27] dark:text-[#F8FAFC]">
                          {line.credit > 0 ? formatMoney(line.credit, unit, false) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-300/70 dark:border-white/[0.14] bg-slate-100/85 dark:bg-[#0B131E]/90 font-bold text-[11.5px] text-[#141C27] dark:text-[#F8FAFC]">
                    <td className="py-2 px-3">جمع سند ({toPersianDigits(splitVoucher.lines.length)} آرتیکل)</td>
                    <td className="py-2 px-3 text-left font-code tabular-nums">
                      {formatMoney(splitVoucher.totalDebit, unit, false)}
                    </td>
                    <td className="py-2 px-3 text-left font-code tabular-nums">
                      {formatMoney(splitVoucher.totalCredit, unit, false)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </aside>
        )}
        </div>
        );
      })()}

      {/* Party Subsidiary Ledger */}
      {tab === 'party-ledger' && (
        <div className="glass-panel rounded-[24px] overflow-hidden print-container">
          <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
                صورتحساب تفصیلی طرف‌حساب {selectedPartyObj ? `— ${selectedPartyObj.name}` : ''}
              </h2>
              <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-0.5">
                {profile.companyName} · سال مالی {toPersianDigits(profile.fiscalYear)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 text-xs no-print">
              <div className="w-64">
                <SmartSearchCombobox
                  mode="picker"
                  compact
                  options={partyPickerOptions}
                  value={selectedPartyId}
                  onSelect={(opt) => setSelectedPartyId(opt.id)}
                  placeholder="جستجوی طرف‌حساب با نام یا کد..."
                />
              </div>
              <input
                dir="ltr"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                placeholder="از تاریخ"
                className="w-full sm:w-28 min-w-0 min-h-[44px] px-2.5 py-2 font-code text-left rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
              />
              <input
                dir="ltr"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                placeholder="تا تاریخ"
                className="w-full sm:w-28 min-w-0 min-h-[44px] px-2.5 py-2 font-code text-left rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
              />
              <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeChequesInPartyLedger}
                  onChange={(e) => setIncludeChequesInPartyLedger(e.target.checked)}
                />
                <span>اسناد چک (۱۰۳/۳۰۲)</span>
              </label>
            </div>
          </div>
          <div
            ref={partyLedgerVirtualList.containerRef}
            className="overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch] max-h-[620px] overflow-y-auto"
          >
            <table className="w-full min-w-[760px] text-right text-xs border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-slate-200/70 dark:border-white/[0.10] bg-slate-100/85 dark:bg-[#0B131E]/90 backdrop-blur-md text-slate-600 dark:text-[#94A3B8]">
                  <th className="py-3 px-4">شماره سند</th>
                  <th className="py-3 px-4">تاریخ</th>
                  <th className="py-3 px-4">حساب معین</th>
                  <th className="py-3 px-4">شرح آرتیکل</th>
                  <th className="py-3 px-4 text-left">بدهکار</th>
                  <th className="py-3 px-4 text-left">بستانکار</th>
                  <th className="py-3 px-4 text-left">مانده در خط</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                {partyLedgerEntries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-[#94A3B8]">
                      گردش مالی برای این طرف‌حساب ثبت نشده است.
                    </td>
                  </tr>
                ) : (
                  <>
                    {partyLedgerVirtualList.topPadding > 0 && (
                      <tr aria-hidden="true" style={{ height: partyLedgerVirtualList.topPadding }}>
                        <td colSpan={7} className="p-0 border-0" />
                      </tr>
                    )}
                    {partyLedgerEntries
                      .slice(partyLedgerVirtualList.visibleStart, partyLedgerVirtualList.visibleEnd)
                      .map((row, sliceIdx) => {
                        const idx = partyLedgerVirtualList.visibleStart + sliceIdx;
                        return (
                          <tr key={`${row.voucherNumber}-${row.accountCode}-${idx}`} className="hover:bg-sky-50/60 dark:hover:bg-white/[0.05] transition-colors">
                            <td className="py-2.5 px-4 font-code font-semibold">
                              <button
                                type="button"
                                onClick={() => openVoucherByNumber(row.voucherNumber)}
                                className="text-[#00668A] dark:text-[#67E8F9] hover:underline cursor-pointer"
                                title="مشاهده جزئیات سند حسابداری (نمایش جزئیات سند)"
                              >
                                #{toPersianDigits(row.voucherNumber)}
                              </button>
                            </td>
                            <td className="py-2.5 px-4 font-code text-slate-600 dark:text-[#94A3B8]">
                              {toPersianDigits(row.date)}
                            </td>
                            <td className="py-2.5 px-4 font-code text-[#00668A] dark:text-[#67E8F9]">
                              {row.accountCode}
                            </td>
                            <td className="py-2.5 px-4 text-[#141C27] dark:text-[#F8FAFC]">
                              {row.description}
                            </td>
                            <td className="py-2.5 px-4 text-left font-code tabular-nums">
                              {row.debit > 0 ? formatMoney(row.debit, unit, false) : '—'}
                            </td>
                            <td className="py-2.5 px-4 text-left font-code tabular-nums">
                              {row.credit > 0 ? formatMoney(row.credit, unit, false) : '—'}
                            </td>
                            <td className="py-2.5 px-4 text-left font-code tabular-nums font-bold">
                              {formatMoney(Math.abs(row.runningBalance), unit, false)}{' '}
                              {row.runningBalance >= 0 ? 'بد' : 'بس'}
                            </td>
                          </tr>
                        );
                      })}
                    {partyLedgerVirtualList.bottomPadding > 0 && (
                      <tr aria-hidden="true" style={{ height: partyLedgerVirtualList.bottomPadding }}>
                        <td colSpan={7} className="p-0 border-0" />
                      </tr>
                    )}
                  </>
                )}
              </tbody>
              {partyLedgerEntries.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-slate-300/70 dark:border-white/[0.14] bg-slate-100/85 dark:bg-[#0B131E]/90 font-bold text-[#141C27] dark:text-[#F8FAFC]">
                    <td colSpan={4} className="py-3 px-4">
                      جمع صورتحساب {selectedPartyObj?.name}
                    </td>
                    <td className="py-3 px-4 text-left font-code tabular-nums">
                      {formatMoney(
                        partyLedgerTotals.debit,
                        unit,
                        false
                      )}
                    </td>
                    <td className="py-3 px-4 text-left font-code tabular-nums">
                      {formatMoney(
                        partyLedgerTotals.credit,
                        unit,
                        false
                      )}
                    </td>
                    <td className="py-3 px-4 text-left font-code tabular-nums">
                      {formatMoney(
                        Math.abs(partyLedgerEntries[partyLedgerEntries.length - 1].runningBalance),
                        unit,
                        false
                      )}{' '}
                      {partyLedgerEntries[partyLedgerEntries.length - 1].runningBalance >= 0
                        ? 'بد'
                        : 'بس'}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {/* VAT Quarterly Tax Report (Reconciled with GL 30301 & 30302) */}
      {tab === 'vat' && (
        <div className="space-y-5">
        <div className="max-w-3xl glass-panel rounded-[24px] p-6 space-y-5 print-container">
          <div className="border-b border-slate-200/70 dark:border-white/[0.08] pb-3">
            <h2 className="text-base font-bold text-[#141C27] dark:text-[#F8FAFC]">
              خلاصه اظهارنامه مالیات بر ارزش افزوده و سامانه مودیان
            </h2>
            <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-0.5">
              محاسبه خالص پس از کسر برگشت از فروش/خرید و حذف فاکتورهای ابطالی · مطابق دفتر کل ۳۰۳۰۱ و ۳۰۳۰۲
            </p>
          </div>
          <div className="divide-y divide-slate-200/60 dark:divide-white/[0.06] text-sm">
            <div className="py-3 flex justify-between">
              <span className="text-slate-600 dark:text-[#94A3B8]">
                فروش خالص مشمول مالیات (پس از برگشت از فروش)
              </span>
              <span className="font-code tabular-nums font-semibold text-[#141C27] dark:text-[#F8FAFC]">
                {formatMoney(vatSummary.netSalesBase, unit)}
              </span>
            </div>
            <div className="py-3 flex justify-between">
              <span className="text-slate-600 dark:text-[#94A3B8]">
                مالیات بر ارزش افزوده فروش (۱۰٪ خالص)
              </span>
              <span className="font-code tabular-nums font-semibold text-rose-700 dark:text-[#FB7185]">
                {formatMoney(vatSummary.netSalesTax, unit)}
              </span>
            </div>
            <div className="py-3 flex justify-between">
              <span className="text-slate-600 dark:text-[#94A3B8]">
                خرید خالص مشمول اعتبار مالیاتی (پس از برگشت از خرید)
              </span>
              <span className="font-code tabular-nums font-semibold text-[#141C27] dark:text-[#F8FAFC]">
                {formatMoney(vatSummary.netPurchaseBase, unit)}
              </span>
            </div>
            <div className="py-3 flex justify-between">
              <span className="text-slate-600 dark:text-[#94A3B8]">
                مالیات بر ارزش افزوده خرید (اعتبار خالص)
              </span>
              <span className="font-code tabular-nums font-semibold text-emerald-700 dark:text-[#34D399]">
                ({formatMoney(vatSummary.netPurchaseTax, unit)})
              </span>
            </div>
            <div className="py-4 flex justify-between text-base font-extrabold border-t-2 border-slate-300/70 dark:border-white/[0.14] text-[#141C27] dark:text-[#F8FAFC]">
              <span>مالیات بر ارزش افزوده قابل پرداخت (یا بستانکاری مالیاتی)</span>
              <span className="font-code tabular-nums text-[#00668A] dark:text-[#67E8F9]">
                {formatMoney(vatSummary.netPayableVat, unit)}
              </span>
            </div>
          </div>

          {/* Live Audit Reconciliation Status */}
          <div className="glass-subcard p-4 rounded-2xl text-xs space-y-2">
            <div className="font-bold text-[#141C27] dark:text-[#F8FAFC]">
              تطبیق کنترلی با مانده دفاتر کل (۳۰۳۰۱ / ۳۰۳۰۲)
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-[#94A3B8]">
                {vatSalesMatchesGl ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-[#34D399]" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                )}
                <span>مانده حساب کل ۳۰۳۰۱ (مالیات فروش):</span>
              </span>
              <span className="font-code tabular-nums font-semibold text-[#141C27] dark:text-[#F8FAFC]">
                {formatMoney(auditReport.reconciliation.glSalesVat, unit)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-[#94A3B8]">
                {vatPurchaseMatchesGl ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-[#34D399]" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                )}
                <span>مانده حساب کل ۳۰۳۰۲ (اعتبار خرید):</span>
              </span>
              <span className="font-code tabular-nums font-semibold text-[#141C27] dark:text-[#F8FAFC]">
                {formatMoney(auditReport.reconciliation.glPurchaseVat, unit)}
              </span>
            </div>
          </div>
        </div>
        <div className="max-w-3xl no-print">
          <VatReadinessTracker onNavigate={onNavigate} />
        </div>
        </div>
      )}

      {/* Seasonal 169 Tax Report (معاملات فصلی ماده ۱۶۹) */}
      {tab === 'seasonal-169' && (
        <div className="glass-panel rounded-[24px] overflow-hidden print-container">
          <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/[0.08]">
            <h2 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
              گزارش معاملات فصلی (ماده ۱۶۹ قانون مالیات‌های مستقیم) — {profile.companyName}
            </h2>
            <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-0.5">
              تجمیع خالص خرید و فروش و مالیات ارزش افزوده به تفکیک هر طرف‌حساب همراه با شناسه ملی و کد اقتصادی (پس از کسر برگشتی‌ها و حذف فاکتورهای ابطالی)
            </p>
          </div>
          <div className="overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch]">
            <table className="w-full min-w-[760px] text-right text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200/70 dark:border-white/[0.10] bg-slate-100/85 dark:bg-[#0B131E]/90 text-slate-600 dark:text-[#94A3B8]">
                  <th className="py-3 px-4">کد</th>
                  <th className="py-3 px-4">نام طرف‌حساب</th>
                  <th className="py-3 px-3">شناسه / کد ملی</th>
                  <th className="py-3 px-3">کد اقتصادی</th>
                  <th className="py-3 px-3 text-left">تعداد فاکتور</th>
                  <th className="py-3 px-4 text-left">فروش خالص</th>
                  <th className="py-3 px-4 text-left">مالیات فروش</th>
                  <th className="py-3 px-4 text-left">خرید خالص</th>
                  <th className="py-3 px-4 text-left">مالیات خرید</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                {seasonal169Rows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-500 dark:text-[#94A3B8]">
                      معامله مشمول ماده ۱۶۹ ثبت نشده است.
                    </td>
                  </tr>
                ) : (
                  seasonal169Rows.map((r) => (
                    <tr key={r.partyId} className="hover:bg-sky-50/60 dark:hover:bg-white/[0.05] transition-colors">
                      <td className="py-2.5 px-4 font-code text-[#00668A] dark:text-[#67E8F9] font-semibold">
                        {toPersianDigits(r.partyCode)}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-[#141C27] dark:text-[#F8FAFC]">
                        {r.partyName}
                      </td>
                      <td className="py-2.5 px-3 font-code text-slate-600 dark:text-[#94A3B8]">
                        {r.nationalId}
                      </td>
                      <td className="py-2.5 px-3 font-code text-slate-600 dark:text-[#94A3B8]">
                        {r.economicCode}
                      </td>
                      <td className="py-2.5 px-3 text-left font-code tabular-nums">
                        {toPersianDigits(r.invoiceCount)}
                      </td>
                      <td className="py-2.5 px-4 text-left font-code tabular-nums font-semibold">
                        {r.salesNet !== 0 ? formatMoney(r.salesNet, unit, false) : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-left font-code tabular-nums text-rose-700 dark:text-[#FB7185]">
                        {r.salesVat !== 0 ? formatMoney(r.salesVat, unit, false) : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-left font-code tabular-nums font-semibold">
                        {r.purchasesNet !== 0 ? formatMoney(r.purchasesNet, unit, false) : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-left font-code tabular-nums text-emerald-700 dark:text-[#34D399]">
                        {r.purchasesVat !== 0 ? formatMoney(r.purchasesVat, unit, false) : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {seasonal169Rows.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-slate-300/70 dark:border-white/[0.14] bg-slate-100/85 dark:bg-[#0B131E]/90 font-bold text-[#141C27] dark:text-[#F8FAFC]">
                    <td colSpan={5} className="py-3 px-4">
                      جمع کل معاملات فصلی ماده ۱۶۹ ({toPersianDigits(seasonal169Rows.length)} طرف‌حساب)
                    </td>
                    <td className="py-3 px-4 text-left font-code tabular-nums">
                      {formatMoney(seasonal169Totals.salesNet, unit, false)}
                    </td>
                    <td className="py-3 px-4 text-left font-code tabular-nums">
                      {formatMoney(seasonal169Totals.salesVat, unit, false)}
                    </td>
                    <td className="py-3 px-4 text-left font-code tabular-nums">
                      {formatMoney(seasonal169Totals.purchasesNet, unit, false)}
                    </td>
                    <td className="py-3 px-4 text-left font-code tabular-nums">
                      {formatMoney(seasonal169Totals.purchasesVat, unit, false)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {/* Product & Invoice Profitability Report */}
      {tab === 'product-profit' && (
        <div className="glass-panel rounded-[24px] overflow-hidden print-container">
          <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
                {profitMode === 'product'
                  ? 'گزارش سود و زیان ناخالص فروش به تفکیک کالا'
                  : 'گزارش سود و زیان ناخالص به تفکیک هر فاکتور فروش'}
              </h2>
              <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-0.5">
                محاسبه بر اساس فاکتورهای فروش قطعی و بهای تمام‌شده خرید کالاها
              </p>
            </div>
            <div className="glass-subcard flex items-center gap-1 p-1 rounded-xl no-print">
              <button
                onClick={() => setProfitMode('product')}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  profitMode === 'product'
                    ? 'bg-white dark:bg-sky-400 text-[#00668A] dark:text-[#00354A] shadow-sm'
                    : 'text-slate-600 dark:text-[#94A3B8]'
                }`}
              >
                به تفکیک کالا
              </button>
              <button
                onClick={() => setProfitMode('invoice')}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  profitMode === 'invoice'
                    ? 'bg-white dark:bg-sky-400 text-[#00668A] dark:text-[#00354A] shadow-sm'
                    : 'text-slate-600 dark:text-[#94A3B8]'
                }`}
              >
                به تفکیک هر فاکتور
              </button>
            </div>
          </div>

          {profitMode === 'product' ? (
            <div className="overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch]">
              <table className="w-full min-w-[760px] text-right text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/70 dark:border-white/[0.10] bg-slate-100/85 dark:bg-[#0B131E]/90 text-slate-600 dark:text-[#94A3B8]">
                    <th className="py-3 px-4">کد کالا</th>
                    <th className="py-3 px-4">شرح کالا</th>
                    <th className="py-3 px-3 text-left">تعداد فروش</th>
                    <th className="py-3 px-3 text-left">برگشتی</th>
                    <th className="py-3 px-3 text-left">خالص تعداد</th>
                    <th className="py-3 px-4 text-left">فروش خالص</th>
                    <th className="py-3 px-4 text-left">بهای تمام‌شده</th>
                    <th className="py-3 px-4 text-left">سود ناخالص</th>
                    <th className="py-3 px-3 text-left">حاشیه سود</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                  {productProfitability.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-500 dark:text-[#94A3B8]">
                        هنوز فاکتور فروش قطعی ثبت نشده است.
                      </td>
                    </tr>
                  ) : (
                    productProfitability.map((r) => (
                      <tr key={r.productId} className="hover:bg-sky-50/60 dark:hover:bg-white/[0.05] transition-colors">
                        <td className="py-2.5 px-4 font-code font-semibold text-[#00668A] dark:text-[#67E8F9]">
                          {r.sku}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-[#141C27] dark:text-[#F8FAFC]">
                          {r.productName}
                        </td>
                        <td className="py-2.5 px-3 text-left font-code tabular-nums">
                          {toPersianDigits(r.soldQty)}
                        </td>
                        <td className="py-2.5 px-3 text-left font-code tabular-nums text-rose-700 dark:text-[#FB7185]">
                          {r.returnedQty > 0 ? toPersianDigits(r.returnedQty) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-left font-code tabular-nums font-semibold">
                          {toPersianDigits(r.netQty)}
                        </td>
                        <td className="py-2.5 px-4 text-left font-code tabular-nums">
                          {formatMoney(r.netSalesRevenue, unit, false)}
                        </td>
                        <td className="py-2.5 px-4 text-left font-code tabular-nums text-slate-600 dark:text-slate-300">
                          {formatMoney(r.estimatedCogs, unit, false)}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-left font-code tabular-nums font-bold ${
                            r.grossProfit >= 0
                              ? 'text-emerald-700 dark:text-[#34D399]'
                              : 'text-rose-700 dark:text-[#FB7185]'
                          }`}
                        >
                          {formatMoney(r.grossProfit, unit, false)}
                        </td>
                        <td className="py-2.5 px-3 text-left font-code tabular-nums">
                          {toPersianDigits(r.marginPct.toFixed(1))}٪
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {productProfitability.length > 0 && (
                  <tfoot>
                    <tr className="border-t-2 border-slate-300/70 dark:border-white/[0.14] bg-slate-100/85 dark:bg-[#0B131E]/90 font-bold text-[#141C27] dark:text-[#F8FAFC]">
                      <td colSpan={5} className="py-3 px-4">
                        جمع کل سود ناخالص کالاها
                      </td>
                      <td className="py-3 px-4 text-left font-code tabular-nums">
                        {formatMoney(
                          productProfitabilityTotals.netSalesRevenue,
                          unit,
                          false
                        )}
                      </td>
                      <td className="py-3 px-4 text-left font-code tabular-nums">
                        {formatMoney(
                          productProfitabilityTotals.estimatedCogs,
                          unit,
                          false
                        )}
                      </td>
                      <td className="py-3 px-4 text-left font-code tabular-nums text-emerald-700 dark:text-[#34D399]">
                        {formatMoney(
                          productProfitabilityTotals.grossProfit,
                          unit,
                          false
                        )}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          ) : (
            <div
              ref={invoiceProfitVirtualList.containerRef}
              className="overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch] max-h-[620px] overflow-y-auto"
            >
              <table className="w-full min-w-[760px] text-right text-xs border-collapse">
                <thead className="sticky top-0 z-10">
                  <tr className="border-b border-slate-200/70 dark:border-white/[0.10] bg-slate-100/85 dark:bg-[#0B131E]/90 backdrop-blur-md text-slate-600 dark:text-[#94A3B8]">
                    <th className="py-3 px-4">شماره فاکتور</th>
                    <th className="py-3 px-4">تاریخ</th>
                    <th className="py-3 px-4">مشتری / خریدار</th>
                    <th className="py-3 px-4 text-left">فروش خالص</th>
                    <th className="py-3 px-4 text-left">بهای تمام‌شده</th>
                    <th className="py-3 px-4 text-left">سود ناخالص فاکتور</th>
                    <th className="py-3 px-3 text-left">حاشیه سود</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                  {invoiceProfitability.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-[#94A3B8]">
                        هنوز فاکتور فروش قطعی ثبت نشده است.
                      </td>
                    </tr>
                  ) : (
                    <>
                      {invoiceProfitVirtualList.topPadding > 0 && (
                        <tr aria-hidden="true" style={{ height: invoiceProfitVirtualList.topPadding }}>
                          <td colSpan={7} className="p-0 border-0" />
                        </tr>
                      )}
                      {invoiceProfitability
                        .slice(invoiceProfitVirtualList.visibleStart, invoiceProfitVirtualList.visibleEnd)
                        .map((r) => (
                          <tr key={r.invoiceId} className="hover:bg-sky-50/60 dark:hover:bg-white/[0.05] transition-colors">
                            <td className="py-2.5 px-4 font-code font-semibold text-[#00668A] dark:text-[#67E8F9]">
                              {r.invoiceNumber}
                            </td>
                            <td className="py-2.5 px-4 font-code text-slate-600 dark:text-[#94A3B8]">
                              {toPersianDigits(r.date)}
                            </td>
                            <td className="py-2.5 px-4 font-medium text-[#141C27] dark:text-[#F8FAFC]">
                              {r.partyName}
                            </td>
                            <td className="py-2.5 px-4 text-left font-code tabular-nums">
                              {formatMoney(r.netSales, unit, false)}
                            </td>
                            <td className="py-2.5 px-4 text-left font-code tabular-nums text-slate-600 dark:text-slate-300">
                              {formatMoney(r.cogs, unit, false)}
                            </td>
                            <td
                              className={`py-2.5 px-4 text-left font-code tabular-nums font-bold ${
                                r.grossProfit >= 0
                                  ? 'text-emerald-700 dark:text-[#34D399]'
                                  : 'text-rose-700 dark:text-[#FB7185]'
                              }`}
                            >
                              {formatMoney(r.grossProfit, unit, false)}
                            </td>
                            <td className="py-2.5 px-3 text-left font-code tabular-nums">
                              {toPersianDigits(r.marginPct.toFixed(1))}٪
                            </td>
                          </tr>
                        ))}
                      {invoiceProfitVirtualList.bottomPadding > 0 && (
                        <tr aria-hidden="true" style={{ height: invoiceProfitVirtualList.bottomPadding }}>
                          <td colSpan={7} className="p-0 border-0" />
                        </tr>
                      )}
                    </>
                  )}
                </tbody>
                {invoiceProfitability.length > 0 && (
                  <tfoot>
                    <tr className="border-t-2 border-slate-300/70 dark:border-white/[0.14] bg-slate-100/85 dark:bg-[#0B131E]/90 font-bold text-[#141C27] dark:text-[#F8FAFC]">
                      <td colSpan={3} className="py-3 px-4">
                        جمع کل ({toPersianDigits(invoiceProfitability.length)} فاکتور فروش)
                      </td>
                      <td className="py-3 px-4 text-left font-code tabular-nums">
                        {formatMoney(
                          invoiceProfitabilityTotals.netSales,
                          unit,
                          false
                        )}
                      </td>
                      <td className="py-3 px-4 text-left font-code tabular-nums">
                        {formatMoney(
                          invoiceProfitabilityTotals.cogs,
                          unit,
                          false
                        )}
                      </td>
                      <td className="py-3 px-4 text-left font-code tabular-nums text-emerald-700 dark:text-[#34D399]">
                        {formatMoney(
                          invoiceProfitabilityTotals.grossProfit,
                          unit,
                          false
                        )}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </div>
      )}

      {/* Receivables Aging Report (گزارش سنی مطالبات) */}
      {tab === 'aging' && (
        <div className="glass-panel rounded-[24px] overflow-hidden print-container">
          <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/[0.08]">
            <h2 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
              گزارش سنی مطالبات مشتریان (Aging Report) — مبنای تاریخ {toPersianDigits(getTodayShamsi())}
            </h2>
            <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-0.5">
              تفکیک مانده بدهی مشتریان به بازه‌های ۰ تا ۳۰ روز، ۳۱ تا ۶۰ روز، ۶۱ تا ۹۰ روز و معوقات بالای ۹۰ روز همراه با یادآوری مستقیم واتس‌اپ و تلگرام
            </p>
          </div>
          <div className="overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch]">
            <table className="w-full min-w-[760px] text-right text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200/70 dark:border-white/[0.10] bg-slate-100/85 dark:bg-[#0B131E]/90 text-slate-600 dark:text-[#94A3B8]">
                  <th className="py-3 px-4">مشتری</th>
                  <th className="py-3 px-3 text-left">۰ تا ۳۰ روز</th>
                  <th className="py-3 px-3 text-left">۳۱ تا ۶۰ روز</th>
                  <th className="py-3 px-3 text-left">۶۱ تا ۹۰ روز</th>
                  <th className="py-3 px-3 text-left">بالای ۹۰ روز</th>
                  <th className="py-3 px-4 text-left">جمع بدهی باز</th>
                  <th className="py-3 px-3 text-left no-print">پیگیری وصول</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                {agingRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-[#94A3B8]">
                      مطلب باز یا معوقه‌ای از مشتریان ثبت نشده است.
                    </td>
                  </tr>
                ) : (
                  agingRows.map((r) => {
                    const reminderRawText = `با سلام و احترام، ${r.partyName} گرامی؛ مانده حساب باز شما نزد ${profile.companyName} مبلغ ${formatMoney(r.totalReceivable, unit)} می‌باشد. لطفاً جهت تسویه هماهنگ فرمایید.`;
                    return (
                      <tr key={r.partyId} className="hover:bg-sky-50/60 dark:hover:bg-white/[0.05] transition-colors">
                        <td className="py-2.5 px-4">
                          <div className="font-semibold text-[#141C27] dark:text-[#F8FAFC]">{r.partyName}</div>
                          <div className="text-[11px] text-slate-500 dark:text-[#94A3B8] font-code">
                            کد {toPersianDigits(r.partyCode)} · قدیمی‌ترین فاکتور: {r.oldestInvoiceDate ? toPersianDigits(r.oldestInvoiceDate) : 'مانده اول دوره'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-left font-code tabular-nums">
                          {r.bucket0to30 > 0 ? formatMoney(r.bucket0to30, unit, false) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-left font-code tabular-nums text-amber-700 dark:text-amber-400">
                          {r.bucket31to60 > 0 ? formatMoney(r.bucket31to60, unit, false) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-left font-code tabular-nums text-orange-700 dark:text-orange-400">
                          {r.bucket61to90 > 0 ? formatMoney(r.bucket61to90, unit, false) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-left font-code tabular-nums font-bold text-rose-700 dark:text-[#FB7185]">
                          {r.bucketOver90 > 0 ? formatMoney(r.bucketOver90, unit, false) : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-left font-code tabular-nums font-bold text-[#141C27] dark:text-[#F8FAFC]">
                          {formatMoney(r.totalReceivable, unit, false)}
                        </td>
                        <td className="py-2.5 px-3 text-left no-print">
                          <MessengerShareActions
                            text={reminderRawText}
                            phone={r.phone}
                            compact
                            labelPrefix="ارسال یادآوری وصول در"
                            onShared={(p) => showToast(`متن یادآوری وصول کپی و آماده ارسال در ${p} شد.`)}
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {agingRows.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-slate-300/70 dark:border-white/[0.14] bg-slate-100/85 dark:bg-[#0B131E]/90 font-bold text-[#141C27] dark:text-[#F8FAFC]">
                    <td className="py-3 px-4">جمع کل مطالبات</td>
                    <td className="py-3 px-3 text-left font-code tabular-nums">
                      {formatMoney(agingTotals.bucket0to30, unit, false)}
                    </td>
                    <td className="py-3 px-3 text-left font-code tabular-nums">
                      {formatMoney(agingTotals.bucket31to60, unit, false)}
                    </td>
                    <td className="py-3 px-3 text-left font-code tabular-nums">
                      {formatMoney(agingTotals.bucket61to90, unit, false)}
                    </td>
                    <td className="py-3 px-3 text-left font-code tabular-nums text-rose-700 dark:text-rose-400">
                      {formatMoney(agingTotals.bucketOver90, unit, false)}
                    </td>
                    <td className="py-3 px-4 text-left font-code tabular-nums">
                      {formatMoney(agingTotals.totalReceivable, unit, false)}
                    </td>
                    <td className="no-print" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {/* Broker / Intermediary Commissions Report (Collection-Based Settlement Engine) */}
      {tab === 'commissions' && <BrokerCommissionSettlementPanel />}

      {/* Official Statutory Exporters: Tamin DSK, Salary Tax TTMS, Moadian JSON */}
      {tab === 'statutory' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs">
          {/* Tamin Social Security Diskette */}
          <div className="glass-panel rounded-[24px] p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
                <FileCode2 className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9]" />
                <span>دیسکت لیست بیمه تأمین اجتماعی (DSK)</span>
              </div>
              <p className="text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                تولید همزمان فایل‌های کارگاهی <span className="font-code text-[#00668A] dark:text-[#67E8F9]">DSKKAR00.TXT</span> و ریز کارکنان <span className="font-code text-[#00668A] dark:text-[#67E8F9]">DSKWOR00.TXT</span> بر اساس حقوق مشمول بیمه {toPersianDigits(employees.filter((e) => e.active).length)} پرسنل فعال.
              </p>
              <div>
                <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">ماه / دوره عملکرد</label>
                <input
                  value={statutoryMonth}
                  onChange={(e) => setStatutoryMonth(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  const { karFile } = buildTaminDskFiles(employees, profile, statutoryMonth);
                  downloadTextFile('DSKKAR00.TXT', karFile);
                  showToast('فایل کارگاهی DSKKAR00.TXT با موفقیت دریافت شد.');
                }}
                className="flex-1 py-2 px-3 rounded-xl bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] font-bold cyan-glow transition-colors cursor-pointer"
              >
                دانلود DSKKAR00
              </button>
              <button
                type="button"
                onClick={() => {
                  const { worFile } = buildTaminDskFiles(employees, profile, statutoryMonth);
                  downloadTextFile('DSKWOR00.TXT', worFile);
                  showToast('فایل ریز کارکنان DSKWOR00.TXT با موفقیت دریافت شد.');
                }}
                className="glass-pill flex-1 py-2 px-3 rounded-xl border-cyan-500/35 dark:border-cyan-400/35 text-[#00668A] dark:text-[#67E8F9] font-semibold cursor-pointer"
              >
                دانلود DSKWOR00
              </button>
            </div>
          </div>

          {/* Salary Tax TTMS */}
          <div className="glass-panel rounded-[24px] p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
                <Download className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9]" />
                <span>فایل مالیات حقوق اداره دارایی (TTMS)</span>
              </div>
              <p className="text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                خروجی استاندارد لیست حقوق و دستمزد، معافیت بیمه سهم کارگر، درآمد مشمول و مالیات پلکانی حقوق جهت بارگذاری در سامانه مالیات حقوق.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const csv = buildTtmsSalaryCsv(employees, profile, statutoryMonth);
                downloadTextFile(`TTMS-Salary-${profile.fiscalYear}.csv`, csv, 'text/csv;charset=utf-8');
                showToast('فایل مالیات حقوق TTMS با موفقیت دریافت شد.');
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] font-bold cyan-glow transition-colors cursor-pointer"
            >
              دریافت فایل مالیات حقوق (CSV / TTMS)
            </button>
          </div>

          {/* Moadian Tax Portal JSON */}
          <div className="glass-panel rounded-[24px] p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
                <FileCode2 className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9]" />
                <span>خروجی صورتحساب الکترونیکی سامانه مودیان (JSON)</span>
              </div>
              <p className="text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                تولید بسته استاندارد TPIS (نوع اول B2B شامل شماره منحصر‌به‌فرد مالیاتی، کد اقتصادی خریدار/فروشنده، اقلام وزنی و ارزش افزوده) آماده ارسال به شرکت معتمد.
              </p>
              <div>
                <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">انتخاب فاکتور فروش</label>
                <select
                  value={selectedMoadianInvId || invoices.find((i) => i.invoiceType === 'sale')?.id || ''}
                  onChange={(e) => setSelectedMoadianInvId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
                >
                  {invoices
                    .filter((i) => i.invoiceType === 'sale' || i.invoiceType === 'sale_return')
                    .map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNumber} — {inv.partyName} ({formatMoney(inv.grandTotal, unit)})
                      </option>
                    ))}
                </select>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const inv =
                  invoices.find((i) => i.id === selectedMoadianInvId) ||
                  invoices.find((i) => i.invoiceType === 'sale');
                if (!inv) {
                  showToast('فاکتور فروشی جهت خروجی مودیان یافت نشد.');
                  return;
                }
                const party = parties.find((p) => p.id === inv.partyId);
                const json = buildMoadianInvoiceJson(inv, profile, party);
                downloadTextFile(`Moadian-${inv.invoiceNumber}.json`, json, 'application/json;charset=utf-8');
                showToast(`فایل JSON سامانه مودیان فاکتور ${inv.invoiceNumber} دریافت شد.`);
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] font-bold cyan-glow transition-colors cursor-pointer"
            >
              دانلود JSON استاندارد سامانه مودیان
            </button>
          </div>
        </div>
      )}

      {/* Smart ABC Intelligence (Products, Stagnant Stock & Customer Tier Ranking) */}
      {tab === 'abc' && (
        <div className="space-y-6 text-xs print-container">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="glass-panel rounded-[20px] p-4">
              <div className="text-[11px] text-slate-600 dark:text-[#94A3B8]">مشتریان طلایی (رده A — ۷۰٪ فروش)</div>
              <div className="text-xl font-extrabold font-code text-amber-700 dark:text-amber-400 mt-1">
                {toPersianDigits(abcReport.goldCustomersCount)} مشتری
              </div>
            </div>
            <div className="glass-panel rounded-[20px] p-4">
              <div className="text-[11px] text-slate-600 dark:text-[#94A3B8]">مشتریان پرریسک (چک برگشتی / عبور اعتبار)</div>
              <div className="text-xl font-extrabold font-code text-rose-700 dark:text-[#FB7185] mt-1">
                {toPersianDigits(abcReport.riskCustomersCount)} مشتری
              </div>
            </div>
            <div className="glass-panel rounded-[20px] p-4">
              <div className="text-[11px] text-slate-600 dark:text-[#94A3B8]">اقلام راکد انبار (بدون فروش در دوره)</div>
              <div className="text-xl font-extrabold font-code text-[#141C27] dark:text-[#F8FAFC] mt-1">
                {toPersianDigits(abcReport.stagnantProductsCount)} قلم نخ
              </div>
            </div>
            <div className="glass-panel rounded-[20px] p-4">
              <div className="text-[11px] text-slate-600 dark:text-[#94A3B8]">سرمایه خوابیده در موجودی راکد</div>
              <div className="text-xl font-extrabold font-code tabular-nums text-[#00668A] dark:text-[#67E8F9] mt-1">
                {formatMoney(abcReport.stagnantStockValueIrr, unit)}
              </div>
            </div>
          </div>

          <div className="glass-panel rounded-[24px] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9]" />
                <span>تحلیل هوشمند ABC کالاها (پرفروش‌ترین‌ها و شناسایی موجودی راکد)</span>
              </h2>
              <span className="text-[11px] text-slate-600 dark:text-[#94A3B8]">
                رده A: ۷۰٪ درآمد اول · رده B: ۲۰٪ بعدی · رده C: ۱۰٪ پایانی
              </span>
            </div>
            <div className="overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch]">
              <table className="w-full min-w-[760px] text-right border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/70 dark:border-white/[0.10] bg-slate-100/85 dark:bg-[#0B131E]/90 text-slate-600 dark:text-[#94A3B8]">
                    <th className="py-2.5 px-4">کد</th>
                    <th className="py-2.5 px-4">نام نخ / کالا</th>
                    <th className="py-2.5 px-4 text-center">رده ABC</th>
                    <th className="py-2.5 px-4 text-left">وزن فروش</th>
                    <th className="py-2.5 px-4 text-left">فروش خالص</th>
                    <th className="py-2.5 px-4 text-left">سود ناخالص</th>
                    <th className="py-2.5 px-4 text-left">حاشیه سود</th>
                    <th className="py-2.5 px-4 text-left">سهم از فروش</th>
                    <th className="py-2.5 px-4">وضعیت انبار</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                  {abcReport.products.map((row) => (
                    <tr key={row.productId} className="hover:bg-sky-50/60 dark:hover:bg-white/[0.05] transition-colors">
                      <td className="py-2.5 px-4 font-code text-[#00668A] dark:text-[#67E8F9]">{row.sku}</td>
                      <td className="py-2.5 px-4 font-semibold text-[#141C27] dark:text-[#F8FAFC]">{row.name}</td>
                      <td className="py-2.5 px-4 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-lg font-code font-bold ${
                            row.grade === 'A'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-[#34D399]'
                              : row.grade === 'B'
                                ? 'bg-sky-500/15 text-[#00668A] dark:text-[#67E8F9]'
                                : 'bg-slate-200/70 dark:bg-white/[0.08] text-slate-600 dark:text-[#94A3B8]'
                          }`}
                        >
                          {row.grade}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-left font-code tabular-nums">
                        {formatWeight(row.soldKg)} کیلو
                      </td>
                      <td className="py-2.5 px-4 text-left font-code tabular-nums font-semibold">
                        {formatMoney(row.revenueIrr, unit, false)}
                      </td>
                      <td className="py-2.5 px-4 text-left font-code tabular-nums text-emerald-700 dark:text-[#34D399]">
                        {formatMoney(row.grossProfitIrr, unit, false)}
                      </td>
                      <td className="py-2.5 px-4 text-left font-code tabular-nums">
                        {toPersianDigits(row.marginPct)}٪
                      </td>
                      <td className="py-2.5 px-4 text-left font-code tabular-nums">
                        {toPersianDigits(row.revenueSharePct)}٪
                      </td>
                      <td className="py-2.5 px-4">
                        {row.isStagnant ? (
                          <span className="text-rose-700 dark:text-[#FB7185] font-semibold">
                            راکد ({formatMoney(row.stockValueIrr, unit)})
                          </span>
                        ) : (
                          <span className="text-emerald-700 dark:text-[#34D399]">پویا</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="glass-panel rounded-[24px] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-white/[0.08]">
              <h2 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
                رتبه‌بندی هوشمند ABC و امتیاز اعتباری مشتریان
              </h2>
            </div>
            <div className="overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch]">
              <table className="w-full min-w-[760px] text-right border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/70 dark:border-white/[0.10] bg-slate-100/85 dark:bg-[#0B131E]/90 text-slate-600 dark:text-[#94A3B8]">
                    <th className="py-2.5 px-4">کد</th>
                    <th className="py-2.5 px-4">نام مشتری</th>
                    <th className="py-2.5 px-4 text-center">رتبه هوشمند</th>
                    <th className="py-2.5 px-4 text-center">تعداد فاکتور</th>
                    <th className="py-2.5 px-4 text-left">حجم خرید دوره</th>
                    <th className="py-2.5 px-4 text-left">سود ایجادشده</th>
                    <th className="py-2.5 px-4 text-left">مانده جاری</th>
                    <th className="py-2.5 px-4 text-center">چک برگشتی</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                  {abcReport.customers.map((c) => (
                    <tr key={c.partyId} className="hover:bg-sky-50/60 dark:hover:bg-white/[0.05] transition-colors">
                      <td className="py-2.5 px-4 font-code text-[#00668A] dark:text-[#67E8F9]">
                        {toPersianDigits(c.code)}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-[#141C27] dark:text-[#F8FAFC]">{c.name}</td>
                      <td className="py-2.5 px-4 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-lg font-bold ${
                            c.tier === 'gold'
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : c.tier === 'silver'
                                ? 'bg-sky-500/15 text-[#00668A] dark:text-[#67E8F9]'
                                : c.tier === 'risk'
                                  ? 'bg-rose-500/15 text-rose-700 dark:text-[#FB7185]'
                                  : 'bg-slate-200/70 dark:bg-white/[0.08] text-slate-600 dark:text-[#94A3B8]'
                          }`}
                        >
                          {c.tierLabel}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-center font-code">
                        {toPersianDigits(c.invoiceCount)}
                      </td>
                      <td className="py-2.5 px-4 text-left font-code tabular-nums font-semibold">
                        {formatMoney(c.totalSalesIrr, unit, false)}
                      </td>
                      <td className="py-2.5 px-4 text-left font-code tabular-nums text-emerald-700 dark:text-[#34D399]">
                        {formatMoney(c.grossProfitIrr, unit, false)}
                      </td>
                      <td className="py-2.5 px-4 text-left font-code tabular-nums">
                        {formatMoney(Math.abs(c.currentBalanceIrr), unit, false)}{' '}
                        {c.currentBalanceIrr > 0 ? 'بد' : c.currentBalanceIrr < 0 ? 'بس' : ''}
                      </td>
                      <td className="py-2.5 px-4 text-center font-code">
                        {c.bouncedChequesCount > 0 ? (
                          <span className="text-rose-700 dark:text-[#FB7185] font-bold">
                            {toPersianDigits(c.bouncedChequesCount)} فقره
                          </span>
                        ) : (
                          '۰'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      </AnimatedTabPanel>

      {/* Holoo Signature Voucher Drill-Down Modal */}
      <Modal
        open={Boolean(drillVoucher)}
        onOpenChange={(next) => {
          if (!next) setDrillVoucher(null);
        }}
        size="lg"
        closeButton
        title={
          drillVoucher
            ? `پنجره نمایش سریع سند حسابداری #${toPersianDigits(drillVoucher.voucherNumber)}`
            : ''
        }
        className="max-w-3xl w-full text-xs no-print"
        footer={
          <div className="flex justify-end w-full">
            <GlisseButton type="button" variant="glass" onClick={() => setDrillVoucher(null)}>
              بستن
            </GlisseButton>
          </div>
        }
      >
        {drillVoucher && (
          <div className="space-y-3 text-xs">
            <p className="text-[11px] text-slate-600 dark:text-[#94A3B8]">
              تاریخ {toPersianDigits(drillVoucher.date)} · {drillVoucher.description} · وضعیت:{' '}
              {drillVoucher.status === 'permanent' ? 'دائم و قطعی' : 'موقت'}
            </p>
            <div className="glass-subcard overflow-auto rounded-2xl">
              <table className="w-full min-w-[760px] text-right border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/70 dark:border-white/[0.10] bg-slate-100/85 dark:bg-[#0B131E]/90 text-slate-600 dark:text-[#94A3B8]">
                    <th className="py-2.5 px-4">کد معین</th>
                    <th className="py-2.5 px-4">عنوان حساب و تفصیلی</th>
                    <th className="py-2.5 px-4">شرح آرتیکل</th>
                    <th className="py-2.5 px-4 text-left">بدهکار</th>
                    <th className="py-2.5 px-4 text-left">بستانکار</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                  {drillVoucher.lines.map((l, idx) => (
                    <tr key={idx} className="hover:bg-sky-50/60 dark:hover:bg-white/[0.04] transition-colors">
                      <td className="py-2.5 px-4 font-code font-semibold text-[#00668A] dark:text-[#67E8F9]">
                        {l.accountCode}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-[#141C27] dark:text-[#F8FAFC]">{l.accountTitle}</div>
                        {l.partyName && (
                          <div className="text-[11px] text-slate-500 dark:text-[#94A3B8]">{l.partyName}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{l.description}</td>
                      <td className="py-2.5 px-4 text-left font-code tabular-nums">
                        {l.debit > 0 ? formatMoney(l.debit, unit, false) : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-left font-code tabular-nums">
                        {l.credit > 0 ? formatMoney(l.credit, unit, false) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-300/70 dark:border-white/[0.14] bg-slate-100/85 dark:bg-[#0B131E]/90 font-bold text-[#141C27] dark:text-[#F8FAFC]">
                    <td colSpan={3} className="py-2.5 px-4">
                      جمع کل سند (تراز کامل)
                    </td>
                    <td className="py-2.5 px-4 text-left font-code tabular-nums">
                      {formatMoney(drillVoucher.totalDebit, unit, false)}
                    </td>
                    <td className="py-2.5 px-4 text-left font-code tabular-nums">
                      {formatMoney(drillVoucher.totalCredit, unit, false)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}
      </Modal>

      {/* Standard Accounting PDF Export & Print Studio Modal */}
      <ReportPrintPdfModal
        open={printModalOpen}
        onClose={() => setPrintModalOpen(false)}
        spec={currentReportSpec}
        profile={profile}
        operatorName={activeOperator?.fullName}
        onNotify={(msg, type) => showToast(msg, type)}
      />
      {showCloseChecklist && (
        <MonthEndCloseModal
          open={showCloseChecklist}
          onClose={() => setShowCloseChecklist(false)}
          onNavigate={onNavigate}
        />
      )}
      {showAuditPrintPreview && (
        <PrintPreviewModal
          open={showAuditPrintPreview}
          onClose={() => setShowAuditPrintPreview(false)}
          initialMode="audit-pack"
        />
      )}
      <SplitCompareWorkspaceModal
        open={showSplitCompare}
        onClose={() => setShowSplitCompare(false)}
        initialMode="periods"
      />
    </div>
  );
};
