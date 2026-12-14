import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  MODAL_DIALOG_ANIMATE,
  MODAL_DIALOG_EXIT,
  MODAL_DIALOG_INITIAL,
  MODAL_SPRING_TRANSITION,
} from '../lib/modalMotion';
import { SmoothSlider } from './ui/SmoothSlider';
import {
  BookOpen,
  CheckSquare,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  Printer,
  SlidersHorizontal,
  Square,
  Stamp,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useAccounting } from '../context/AccountingContext';
import {
  formatMoney,
  formatWeight,
  getTodayShamsi,
  numberToPersianWords,
  toPersianDigits,
} from '../shared/format';
import { sanitizeBrandingImageDataUrl } from '../lib/invoiceSettings';
import { Invoice, Voucher } from '../types/accounting';

export type PrintPaperPreset = 'a4-portrait' | 'a4-landscape' | 'invoice-a5';
export type PrintLayoutStyle = 'official' | 'compact';

export type ReportPageId =
  | 'audit-checklist'
  | 'trial-balance'
  | 'income-statement'
  | 'balance-sheet';

interface PrintPreviewModalProps {
  open: boolean;
  onClose: () => void;
  /** Default selection preset when opening the modal */
  initialMode?: 'audit-pack' | 'invoices' | 'reports' | 'vouchers';
  /** Pre-selected invoice IDs when opened from InvoicesView */
  initialInvoiceIds?: string[];
  /** Pre-selected voucher IDs when opened from VouchersView */
  initialVoucherIds?: string[];
}

const REPORT_PAGES: { id: ReportPageId; title: string; subtitle: string }[] = [
  {
    id: 'audit-checklist',
    title: 'چک‌لیست کنترل‌های بستن دوره و امضا',
    subtitle: 'خلاصه سلامت دفاتر، تراز و تأییدیه حسابرس',
  },
  {
    id: 'trial-balance',
    title: 'تراز آزمایشی کل و معین',
    subtitle: 'گردش و مانده بدهکار/بستانکار سرفصل‌ها',
  },
  {
    id: 'income-statement',
    title: 'صورت سود و زیان دوره مالی',
    subtitle: 'درآمد فروش، بهای تمام‌شده، هزینه‌ها و سود خالص',
  },
  {
    id: 'balance-sheet',
    title: 'صورت وضعیت مالی (ترازنامه)',
    subtitle: 'دارایی‌ها، بدهی‌ها و حقوق مالکانه',
  },
];

const INVOICE_TYPE_TITLES: Record<Invoice['invoiceType'], string> = {
  sale: 'فاکتور فروش رسمی کالا و خدمات',
  purchase: 'فاکتور خرید کالا',
  proforma: 'پیش‌فاکتور فروش',
  sale_return: 'فاکتور برگشت از فروش',
  purchase_return: 'فاکتور برگشت از خرید',
  waste: 'سند ضایعات انبار',
};

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  open,
  onClose,
  initialMode = 'audit-pack',
  initialInvoiceIds,
  initialVoucherIds,
}) => {
  const {
    profile,
    trialBalance,
    incomeStatement,
    balanceSheet,
    invoices,
    vouchers,
    products,
    cheques,
  } = useAccounting();
  const unit = profile.currencyUnit;
  const today = getTodayShamsi();

  const [paperSize, setPaperSize] = useState<PrintPaperPreset>(
    initialMode === 'invoices' ? 'invoice-a5' : 'a4-portrait'
  );
  const [layoutStyle, setLayoutStyle] = useState<PrintLayoutStyle>('official');
  const [autoStatusStamp, setAutoStatusStamp] = useState<boolean>(true);
  const [selectedReports, setSelectedReports] = useState<ReportPageId[]>([]);
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);
  const [selectedVoucherIds, setSelectedVoucherIds] = useState<string[]>([]);
  const [showLetterhead, setShowLetterhead] = useState(true);
  const [showSignatures, setShowSignatures] = useState(true);
  const [zoomPct, setZoomPct] = useState<number>(85);
  const [userAdjustedZoom, setUserAdjustedZoom] = useState<boolean>(false);
  const [showMobileControls, setShowMobileControls] = useState<boolean>(false);
  const stageRef = useRef<HTMLDivElement | null>(null);

  // Persisted Digital Stamp, Signature & Custom Watermark settings
  const [watermarkText, setWatermarkText] = useState<string>(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem('apex_print_branding_v1') || '{}');
      return typeof saved.watermarkText === 'string' ? saved.watermarkText : '';
    } catch {
      return '';
    }
  });
  const [watermarkOpacity, setWatermarkOpacity] = useState<number>(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem('apex_print_branding_v1') || '{}');
      return typeof saved.watermarkOpacity === 'number' ? saved.watermarkOpacity : 12;
    } catch {
      return 12;
    }
  });
  const [useAutoSvgStamp, setUseAutoSvgStamp] = useState<boolean>(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem('apex_print_branding_v1') || '{}');
      return Boolean(saved.useAutoSvgStamp);
    } catch {
      return false;
    }
  });
  const [stampImageData, setStampImageData] = useState<string>(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem('apex_print_branding_v1') || '{}');
      return sanitizeBrandingImageDataUrl(saved.stampImageData);
    } catch {
      return '';
    }
  });
  const [signatureImageData, setSignatureImageData] = useState<string>(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem('apex_print_branding_v1') || '{}');
      return sanitizeBrandingImageDataUrl(saved.signatureImageData);
    } catch {
      return '';
    }
  });
  const [stampScale, setStampScale] = useState<number>(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem('apex_print_branding_v1') || '{}');
      return typeof saved.stampScale === 'number' ? saved.stampScale : 90;
    } catch {
      return 90;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(
        'apex_print_branding_v1',
        JSON.stringify({
          watermarkText,
          watermarkOpacity,
          useAutoSvgStamp,
          stampImageData,
          signatureImageData,
          stampScale,
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [watermarkText, watermarkOpacity, useAutoSvgStamp, stampImageData, signatureImageData, stampScale]);

  const handleBrandingImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (dataUrl: string) => void
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);
    if (!file || !allowedTypes.has(file.type) || file.size > 4 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? sanitizeBrandingImageDataUrl(reader.result) : '';
      if (!rawUrl) return;
      const img = new Image();
      img.onload = () => {
        const maxDim = 320;
        const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(24, Math.round(img.width * ratio));
        const h = Math.max(24, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const safePng = sanitizeBrandingImageDataUrl(canvas.toDataURL('image/png', 0.92));
        if (safePng) setter(safePng);
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  };

  const recentInvoices = useMemo(
    () =>
      [...invoices]
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 20),
    [invoices]
  );

  const recentVouchers = useMemo(
    () =>
      [...vouchers]
        .sort((a, b) => b.voucherNumber - a.voucherNumber)
        .slice(0, 20),
    [vouchers]
  );

  // Sync defaults each time modal opens
  useEffect(() => {
    if (!open) return;
    if (initialMode === 'vouchers') {
      setPaperSize('a4-portrait');
      setSelectedReports([]);
      setSelectedInvoiceIds([]);
      if (initialVoucherIds && initialVoucherIds.length > 0) {
        setSelectedVoucherIds(initialVoucherIds);
      } else if (recentVouchers[0]) {
        setSelectedVoucherIds([recentVouchers[0].id]);
      } else {
        setSelectedVoucherIds([]);
      }
    } else if (initialMode === 'invoices') {
      setPaperSize('invoice-a5');
      setSelectedReports([]);
      setSelectedVoucherIds([]);
      if (initialInvoiceIds && initialInvoiceIds.length > 0) {
        setSelectedInvoiceIds(initialInvoiceIds);
      } else if (recentInvoices[0]) {
        setSelectedInvoiceIds([recentInvoices[0].id]);
      } else {
        setSelectedInvoiceIds([]);
      }
    } else if (initialMode === 'reports') {
      setPaperSize('a4-portrait');
      setSelectedReports(['trial-balance', 'income-statement', 'balance-sheet']);
      setSelectedInvoiceIds([]);
      setSelectedVoucherIds([]);
    } else {
      // Full Audit Pack preset
      setPaperSize('a4-portrait');
      setSelectedReports([
        'audit-checklist',
        'trial-balance',
        'income-statement',
        'balance-sheet',
      ]);
      setSelectedInvoiceIds([]);
      setSelectedVoucherIds([]);
    }
  }, [open, initialMode, initialInvoiceIds, initialVoucherIds, recentInvoices, recentVouchers]);

  // Activate isolated @media print CSS mode while modal is open
  useEffect(() => {
    if (!open) return;
    const html = document.documentElement;
    html.dataset.printPreviewActive = 'true';
    html.dataset.printPaper = paperSize;
    return () => {
      delete html.dataset.printPreviewActive;
      delete html.dataset.printPaper;
    };
  }, [open, paperSize]);

  // Reset manual zoom override & auto-collapse controls on phone when opening with preselected pages
  useEffect(() => {
    if (!open) return;
    setUserAdjustedZoom(false);
    setShowMobileControls(false);
  }, [open, paperSize]);

  // Auto-fit sheet width cleanly inside the visible preview stage (prevents clipped A4/A5 preview on phones & tablets)
  useEffect(() => {
    if (!open || userAdjustedZoom) return;
    const sheetPxWidth =
      paperSize === 'a4-landscape' ? 1048 : paperSize === 'invoice-a5' ? 560 : 794;
    const computeFit = () => {
      const stageWidth = stageRef.current?.clientWidth || window.innerWidth;
      const available = Math.max(260, stageWidth - 28);
      const fit = Math.max(36, Math.min(100, Math.floor((available / sheetPxWidth) * 100)));
      setZoomPct(fit);
    };
    computeFit();
    const el = stageRef.current;
    if (typeof ResizeObserver !== 'undefined' && el) {
      const ro = new ResizeObserver(computeFit);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', computeFit);
    return () => window.removeEventListener('resize', computeFit);
  }, [open, paperSize, userAdjustedZoom, showMobileControls]);

  // Escape key closes modal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const toggleReportPage = (id: ReportPageId) => {
    setSelectedReports((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleInvoicePage = (id: string) => {
    setSelectedInvoiceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleVoucherPage = (id: string) => {
    setSelectedVoucherIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const applyAuditPackPreset = () => {
    setPaperSize('a4-portrait');
    setSelectedReports([
      'audit-checklist',
      'trial-balance',
      'income-statement',
      'balance-sheet',
    ]);
    setSelectedInvoiceIds([]);
    setSelectedVoucherIds([]);
  };

  const applyRecentInvoicesPreset = () => {
    setPaperSize('invoice-a5');
    setSelectedReports([]);
    setSelectedVoucherIds([]);
    setSelectedInvoiceIds(recentInvoices.slice(0, 3).map((i) => i.id));
  };

  const selectedInvoiceList = useMemo(
    () =>
      selectedInvoiceIds
        .map((id) => invoices.find((inv) => inv.id === id))
        .filter((inv): inv is Invoice => Boolean(inv)),
    [selectedInvoiceIds, invoices]
  );

  const selectedVoucherList = useMemo(
    () =>
      selectedVoucherIds
        .map((id) => vouchers.find((v) => v.id === id))
        .filter((v): v is Voucher => Boolean(v)),
    [selectedVoucherIds, vouchers]
  );

  // Live audit checks summary for audit-checklist page
  const auditMetrics = useMemo(() => {
    const unbalanced = vouchers.filter((v) => {
      const d = v.lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
      const c = v.lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
      return Math.abs(d - c) > 0 || v.lines.length < 2;
    }).length;
    const drafts = vouchers.filter((v) => v.status === 'draft').length;
    const negStock = products.filter((p) => Number(p.stock) < 0).length;
    const bouncedCheques = cheques.filter((c) => c.nature !== 'guarantee' && c.status === 'bounced').length;
    return {
      totalVouchers: vouchers.length,
      unbalanced,
      drafts,
      negStock,
      bouncedCheques,
      balanceSheetBalanced: balanceSheet.isBalanced,
    };
  }, [vouchers, products, cheques, balanceSheet.isBalanced]);

  const orderedPages = useMemo(() => {
    const pages: Array<
      | { kind: 'report'; id: ReportPageId; title: string }
      | { kind: 'invoice'; invoice: Invoice; title: string }
      | { kind: 'voucher'; voucher: Voucher; title: string }
    > = [];
    for (const rp of REPORT_PAGES) {
      if (selectedReports.includes(rp.id)) {
        pages.push({ kind: 'report', id: rp.id, title: rp.title });
      }
    }
    for (const inv of selectedInvoiceList) {
      pages.push({
        kind: 'invoice',
        invoice: inv,
        title: `فاکتور ${inv.invoiceNumber} — ${inv.partyName}`,
      });
    }
    for (const v of selectedVoucherList) {
      pages.push({
        kind: 'voucher',
        voucher: v,
        title: `سند حسابداری شماره ${toPersianDigits(v.voucherNumber)}`,
      });
    }
    return pages;
  }, [selectedReports, selectedInvoiceList, selectedVoucherList]);

  const pageCssRule = useMemo(() => {
    if (paperSize === 'a4-landscape') {
      return '@page { size: A4 landscape; margin: 10mm; }';
    }
    if (paperSize === 'invoice-a5') {
      return '@page { size: A5 portrait; margin: 8mm; }';
    }
    return '@page { size: A4 portrait; margin: 10mm; }';
  }, [paperSize]);

  const sheetWidthClass =
    paperSize === 'a4-landscape'
      ? 'w-[277mm] min-h-[190mm]'
      : paperSize === 'invoice-a5'
        ? 'w-[148mm] min-h-[200mm]'
        : 'w-[210mm] min-h-[277mm]';

  const handleDirectPrint = () => {
    if (orderedPages.length === 0) return;
    window.print();
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="apex-print-preview-portal"
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label="پیش‌نمایش چاپ و انتخاب صفحات"
          initial={MODAL_DIALOG_INITIAL}
          animate={MODAL_DIALOG_ANIMATE}
          exit={MODAL_DIALOG_EXIT}
          transition={MODAL_SPRING_TRANSITION}
          className="spatial-print-preview apex-print-preview-portal fixed inset-0 z-[80] bg-[#0B131E]/80 backdrop-blur-md flex flex-col overflow-hidden pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
        >
          {/* Dynamic @page rule for A4 Portrait / A4 Landscape / A5 Invoice size */}
          <style media="print">{pageCssRule}</style>

          {/* Top Toolbar (Screen Only) */}
          <div className="spatial-print-toolbar no-print px-4 sm:px-6 py-3 bg-[#0B131E]/95 text-[#F8FAFC] border-b border-white/[0.12] flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-sky-400/15 border border-cyan-300/35 flex items-center justify-center shrink-0">
                <Printer className="w-4 h-4 text-[#67E8F9]" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[#F8FAFC] truncate">
                  {initialMode === 'invoices'
                    ? 'پیش‌نمایش رسمی فاکتور'
                    : 'پیش‌نمایش چاپ هوشمند و بسته حسابرسی (A4 / اندازه فاکتور)'}
                </h2>
                <p className="text-[11px] text-[#94A3B8] truncate">
                  {initialMode === 'invoices'
                    ? 'جزئیات سند انتخاب‌شده را بررسی کنید و نسخه چاپی A4 بگیرید'
                    : 'صفحات دلخواه را انتخاب کنید و مستقیماً با صفحه‌بندی بهینه چاپ بگیرید'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowMobileControls((v) => !v)}
                className={`sm:hidden inline-flex min-h-[44px] items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-semibold transition-colors cursor-pointer touch-manipulation ${
                  showMobileControls
                    ? 'bg-sky-400 text-[#00354A] cyan-glow'
                    : 'bg-white/10 border border-white/15 text-slate-200 hover:bg-white/15'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{showMobileControls ? 'بستن تنظیمات' : 'تنظیمات چاپ'}</span>
              </button>

              <div className="flex items-center gap-1 bg-white/10 border border-white/15 rounded-xl p-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setUserAdjustedZoom(true);
                    setZoomPct((z) => Math.max(35, z - 10));
                  }}
                  title="کوچک‌نمایی"
                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-1 rounded-lg hover:bg-white/15 cursor-pointer touch-manipulation"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setUserAdjustedZoom(false)}
                  title="تنظیم خودکار متناسب با صفحه"
                  className="min-h-[44px] min-w-[44px] px-1.5 font-code tabular-nums text-[#67E8F9] hover:text-white cursor-pointer touch-manipulation"
                >
                  {toPersianDigits(zoomPct)}٪
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUserAdjustedZoom(true);
                    setZoomPct((z) => Math.min(125, z + 10));
                  }}
                  title="بزرگ‌نمایی"
                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-1 rounded-lg hover:bg-white/15 cursor-pointer touch-manipulation"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={orderedPages.length === 0}
                onClick={handleDirectPrint}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl bg-sky-400 hover:bg-cyan-300 disabled:opacity-45 text-[#00354A] text-xs font-bold cyan-glow transition-colors cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                <span>چاپ / PDF ({toPersianDigits(orderedPages.length)})</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="بستن پیش‌نمایش چاپ"
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer touch-manipulation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Main Split Body */}
          <div className="flex-1 flex flex-col sm:flex-row min-h-0 overflow-hidden">
            {/* Sidebar Controls (Screen Only) */}
            <aside
              className={`no-print ${
                showMobileControls || orderedPages.length === 0 ? 'block' : 'hidden sm:block'
              } w-full sm:w-80 max-h-[48dvh] sm:max-h-none shrink-0 glass-panel spatial-print-controls rounded-none border-y-0 border-r-0 border-b sm:border-b-0 sm:border-l border-slate-200/70 dark:border-white/[0.12] overflow-y-auto p-4 space-y-5 text-xs`}
            >
              {/* Paper Format & Official/Compact Layout Density */}
              <div className="space-y-2">
                <div className="font-bold text-[#141C27] dark:text-[#F8FAFC]">قطع کاغذ و چیدمان چاپ</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'a4-portrait', label: 'A4 عمودی' },
                      { id: 'a4-landscape', label: 'A4 افقی' },
                      { id: 'invoice-a5', label: 'فاکتور A5' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPaperSize(opt.id)}
                      className={`min-h-[44px] px-2 py-2 rounded-xl border text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap touch-manipulation ${
                        paperSize === opt.id
                          ? 'bg-[#00668A] dark:bg-sky-400 text-white dark:text-[#00354A] border-[#00668A] dark:border-sky-400 cyan-glow'
                          : 'glass-subcard text-slate-700 dark:text-[#F8FAFC] hover:border-cyan-400/50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                  {(
                    [
                      { id: 'official', label: 'چیدمان رسمی (باز)' },
                      { id: 'compact', label: 'چیدمان فشرده (اقتصادی)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLayoutStyle(opt.id)}
                      className={`min-h-[44px] px-2 py-2 rounded-xl border text-[10.5px] font-semibold transition-all cursor-pointer whitespace-nowrap touch-manipulation ${
                        layoutStyle === opt.id
                          ? 'bg-[#00668A] dark:bg-sky-400 text-white dark:text-[#00354A] border-[#00668A] dark:border-sky-400 cyan-glow'
                          : 'glass-subcard text-slate-700 dark:text-[#F8FAFC] hover:border-cyan-400/50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quick One-Click Presets */}
              <div className="space-y-2">
                <div className="font-bold text-[#141C27] dark:text-[#F8FAFC]">پکیج‌های آماده چاپ</div>
                <div className="grid grid-cols-1 gap-1.5">
                  <button
                    type="button"
                    onClick={applyAuditPackPreset}
                    className="w-full min-h-[56px] text-right px-3 py-3 rounded-2xl glass-subcard hover:border-cyan-400/50 flex items-center gap-2.5 transition-colors cursor-pointer touch-manipulation"
                  >
                    <ClipboardCheck className="w-4 h-4 text-emerald-600 dark:text-[#34D399] shrink-0" />
                    <div className="min-w-0">
                      <div className="font-bold text-[#141C27] dark:text-[#F8FAFC]">
                        بسته کامل حسابرسی (Audit Pack)
                      </div>
                      <div className="text-[10.5px] text-slate-600 dark:text-[#94A3B8]">
                        تراز + سود و زیان + ترازنامه + چک‌لیست بستن دوره
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={applyRecentInvoicesPreset}
                    className="w-full min-h-[56px] text-right px-3 py-2.5 rounded-2xl glass-subcard hover:border-cyan-400/50 flex items-center gap-2.5 transition-colors cursor-pointer touch-manipulation"
                  >
                    <FileText className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9] shrink-0" />
                    <div className="min-w-0">
                      <div className="font-bold text-[#141C27] dark:text-[#F8FAFC]">
                        چاپ دسته‌ای فاکتورهای اخیر (A5)
                      </div>
                      <div className="text-[10.5px] text-slate-600 dark:text-[#94A3B8]">
                        انتخاب ۳ فاکتور اخیر با فرمت رسمی فاکتور
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Digital Stamp, Signature & Custom Watermark Controls */}
              <div className="space-y-3 pt-3 border-t border-slate-200/70 dark:border-white/[0.10]">
                <div className="font-bold text-[#141C27] dark:text-[#F8FAFC] flex items-center gap-1.5">
                  <Stamp className="w-3.5 h-3.5 text-[#00668A] dark:text-[#67E8F9]" />
                  <span>مهر دیجیتال، امضا و واترمارک</span>
                </div>

                {/* Watermark Presets & Custom Input */}
                <div className="space-y-1.5">
                  <div className="text-[11px] text-slate-600 dark:text-[#94A3B8]">واترمارک پس‌زمینه برگه:</div>
                  <div className="flex flex-wrap gap-1">
                    {['', 'پیش‌فاکتور', 'تسویه‌شده', 'رونوشت برابر اصل', 'محرمانه'].map((wm) => (
                      <button
                        key={wm || 'none'}
                        type="button"
                        onClick={() => setWatermarkText(wm)}
                        className={`min-h-[40px] px-2.5 py-2 rounded-lg border text-[10.5px] font-medium transition-colors cursor-pointer touch-manipulation ${
                          watermarkText === wm
                            ? 'bg-[#00668A] dark:bg-sky-400 text-white dark:text-[#00354A] border-[#00668A] dark:border-sky-400'
                            : 'glass-subcard text-slate-600 dark:text-[#94A3B8] hover:border-cyan-400/50'
                        }`}
                      >
                        {wm || 'بدون واترمارک'}
                      </button>
                    ))}
                  </div>
                  <input
                    value={watermarkText}
                    onChange={(e) => setWatermarkText(e.target.value)}
                    placeholder="یا متن واترمارک دلخواه بنویسید..."
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] text-[11px] focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
                  />
                  {watermarkText.trim() && (
                    <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-600 dark:text-[#94A3B8]">
                      <span>شفافیت واترمارک ({toPersianDigits(watermarkOpacity)}٪)</span>
                      <SmoothSlider
                        min={5}
                        max={30}
                        step={1}
                        tone="indigo"
                        value={watermarkOpacity}
                        aria-label="شفافیت واترمارک"
                        onChange={setWatermarkOpacity}
                        className="w-28"
                      />
                    </div>
                  )}
                </div>

                {/* Company Stamp & Financial Director Signature */}
                <div className="space-y-2 pt-1">
                  <label className="flex items-center gap-2 cursor-pointer text-[11px] text-slate-700 dark:text-[#F8FAFC]">
                    <input
                      type="checkbox"
                      checked={useAutoSvgStamp}
                      onChange={(e) => setUseAutoSvgStamp(e.target.checked)}
                      className="rounded border-slate-300 dark:border-white/25 accent-[#00668A] dark:accent-sky-400"
                    />
                    <span>درج مهر رسمی خودکار شرکت (با نام و شناسه)</span>
                  </label>

                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl glass-subcard border-dashed hover:border-cyan-400/60 text-[10.5px] font-medium text-slate-700 dark:text-[#F8FAFC] cursor-pointer">
                      <Upload className="w-3 h-3 text-[#00668A] dark:text-[#67E8F9]" />
                      <span>{stampImageData ? 'تغییر تصویر مهر' : 'آپلود تصویر مهر'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="hidden"
                        onChange={(e) => handleBrandingImageUpload(e, setStampImageData)}
                      />
                    </label>
                    <label className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl glass-subcard border-dashed hover:border-cyan-400/60 text-[10.5px] font-medium text-slate-700 dark:text-[#F8FAFC] cursor-pointer">
                      <Upload className="w-3 h-3 text-[#00668A] dark:text-[#67E8F9]" />
                      <span>{signatureImageData ? 'تغییر امضا' : 'آپلود تصویر امضا'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="hidden"
                        onChange={(e) => handleBrandingImageUpload(e, setSignatureImageData)}
                      />
                    </label>
                  </div>

                  {(stampImageData || signatureImageData || useAutoSvgStamp) && (
                    <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-600 dark:text-[#94A3B8]">
                      <span>اندازه مهر و امضا ({toPersianDigits(stampScale)}٪)</span>
                      <div className="flex items-center gap-1.5">
                        <SmoothSlider
                          min={60}
                          max={130}
                          step={1}
                          tone="indigo"
                          value={stampScale}
                          aria-label="اندازه مهر و امضا"
                          onChange={setStampScale}
                          className="w-24"
                        />
                        {(stampImageData || signatureImageData) && (
                          <button
                            type="button"
                            onClick={() => {
                              setStampImageData('');
                              setSignatureImageData('');
                            }}
                            title="حذف تصاویر مهر و امضا"
                            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center p-1 text-slate-500 dark:text-[#94A3B8] hover:text-rose-500 dark:hover:text-[#FB7185] cursor-pointer touch-manipulation"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Selectable Financial Report Pages */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#141C27] dark:text-[#F8FAFC] flex items-center gap-1.5">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-[#34D399]" />
                    <span>صفحات گزارش‌های مالی</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedReports(
                        selectedReports.length === REPORT_PAGES.length
                          ? []
                          : REPORT_PAGES.map((r) => r.id)
                      )
                    }
                    className="min-h-[44px] inline-flex items-center px-2 text-[11px] text-[#00668A] dark:text-[#67E8F9] hover:underline font-semibold cursor-pointer touch-manipulation"
                  >
                    {selectedReports.length === REPORT_PAGES.length ? 'لغو همه' : 'انتخاب همه'}
                  </button>
                </div>

                <div className="space-y-1.5">
                  {REPORT_PAGES.map((rp) => {
                    const checked = selectedReports.includes(rp.id);
                    return (
                      <button
                        key={rp.id}
                        type="button"
                        onClick={() => toggleReportPage(rp.id)}
                        className={`w-full min-h-[52px] text-right px-2.5 py-2 rounded-xl border flex items-start gap-2 transition-colors cursor-pointer touch-manipulation ${
                          checked
                            ? 'border-[#00668A]/45 dark:border-cyan-300/45 bg-sky-100/75 dark:bg-sky-400/15'
                            : 'glass-subcard hover:border-cyan-400/40'
                        }`}
                      >
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9] shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-[#141C27] dark:text-[#F8FAFC] leading-snug">
                            {rp.title}
                          </div>
                          <div className="text-[10.5px] text-slate-600 dark:text-[#94A3B8] mt-0.5">{rp.subtitle}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selectable Invoices */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#141C27] dark:text-[#F8FAFC] flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[#00668A] dark:text-[#67E8F9]" />
                    <span>صفحات فاکتورها ({toPersianDigits(selectedInvoiceIds.length)})</span>
                  </span>
                  {selectedInvoiceIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedInvoiceIds([])}
                      className="min-h-[44px] inline-flex items-center px-2 text-[11px] text-rose-600 dark:text-[#FB7185] hover:underline font-semibold cursor-pointer touch-manipulation"
                    >
                      پاک کردن
                    </button>
                  )}
                </div>

                <div className="max-h-52 overflow-y-auto space-y-1 glass-subcard rounded-2xl p-1.5">
                  {recentInvoices.length === 0 ? (
                    <div className="py-4 text-center text-[11px] text-slate-500 dark:text-[#94A3B8]">
                      فاکتور فعالی برای چاپ وجود ندارد.
                    </div>
                  ) : (
                    recentInvoices.map((inv) => {
                      const checked = selectedInvoiceIds.includes(inv.id);
                      return (
                        <button
                          key={inv.id}
                          type="button"
                          onClick={() => toggleInvoicePage(inv.id)}
                          className={`w-full min-h-[48px] text-right px-2 py-2 rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer touch-manipulation ${
                            checked
                              ? 'bg-sky-100/80 dark:bg-sky-400/15 text-[#00668A] dark:text-[#67E8F9]'
                              : 'hover:bg-white/60 dark:hover:bg-white/[0.06] text-slate-700 dark:text-[#F8FAFC]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {checked ? (
                              <CheckSquare className="w-3.5 h-3.5 text-[#00668A] dark:text-[#67E8F9] shrink-0" />
                            ) : (
                              <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                            <div className="min-w-0">
                              <div className="font-semibold truncate">
                                {inv.invoiceNumber} · {inv.partyName}
                              </div>
                              <div className="text-[10px] text-slate-500 dark:text-[#94A3B8] font-code">
                                {toPersianDigits(inv.date)}
                              </div>
                            </div>
                          </div>
                          <span className="font-code tabular-nums text-[10.5px] font-bold shrink-0">
                            {formatMoney(inv.grandTotal, unit, false)}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Selectable Accounting Vouchers */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#141C27] dark:text-[#F8FAFC] flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-emerald-600 dark:text-[#34D399]" />
                    <span>صفحات اسناد حسابداری ({toPersianDigits(selectedVoucherIds.length)})</span>
                  </span>
                  {selectedVoucherIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedVoucherIds([])}
                      className="min-h-[44px] inline-flex items-center px-2 text-[11px] text-rose-600 dark:text-[#FB7185] hover:underline font-semibold cursor-pointer touch-manipulation"
                    >
                      پاک کردن
                    </button>
                  )}
                </div>

                <div className="max-h-44 overflow-y-auto space-y-1 glass-subcard rounded-2xl p-1.5">
                  {recentVouchers.length === 0 ? (
                    <div className="py-3 text-center text-[11px] text-slate-500 dark:text-[#94A3B8]">
                      سند حسابداری ثبت نشده است.
                    </div>
                  ) : (
                    recentVouchers.map((v) => {
                      const checked = selectedVoucherIds.includes(v.id);
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => toggleVoucherPage(v.id)}
                          className={`w-full min-h-[48px] text-right px-2 py-2 rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer touch-manipulation ${
                            checked
                              ? 'bg-emerald-100/80 dark:bg-emerald-400/15 text-emerald-800 dark:text-[#34D399]'
                              : 'hover:bg-white/60 dark:hover:bg-white/[0.06] text-slate-700 dark:text-[#F8FAFC]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {checked ? (
                              <CheckSquare className="w-3.5 h-3.5 text-emerald-600 dark:text-[#34D399] shrink-0" />
                            ) : (
                              <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                            <div className="min-w-0">
                              <div className="font-semibold truncate">
                                سند #{toPersianDigits(v.voucherNumber)} ·{' '}
                                {v.status === 'permanent' ? 'دائم' : 'موقت'}
                              </div>
                              <div className="text-[10px] text-slate-500 dark:text-[#94A3B8] truncate">
                                {toPersianDigits(v.date)} — {v.description}
                              </div>
                            </div>
                          </div>
                          <span className="font-code tabular-nums text-[10.5px] font-bold shrink-0">
                            {formatMoney(v.totalDebit, unit, false)}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Layout Toggles */}
              <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.10]">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-slate-700 dark:text-[#F8FAFC] font-medium">
                    مهر گرافیکی خودکار وضعیت سند (تسویه/موقت/باطل)
                  </span>
                  <input
                    type="checkbox"
                    checked={autoStatusStamp}
                    onChange={(e) => setAutoStatusStamp(e.target.checked)}
                    className="accent-[#00668A] dark:accent-sky-400"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-slate-700 dark:text-[#F8FAFC] font-medium">
                    نمایش سربرگ رسمی شرکت
                  </span>
                  <input
                    type="checkbox"
                    checked={showLetterhead}
                    onChange={(e) => setShowLetterhead(e.target.checked)}
                    className="accent-[#00668A] dark:accent-sky-400"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-slate-700 dark:text-[#F8FAFC] font-medium">
                    کادر مهر و امضای تاییدکنندگان
                  </span>
                  <input
                    type="checkbox"
                    checked={showSignatures}
                    onChange={(e) => setShowSignatures(e.target.checked)}
                    className="accent-[#00668A] dark:accent-sky-400"
                  />
                </label>
              </div>
            </aside>

            {/* Live Paginated Paper Preview Canvas */}
            <div
              ref={stageRef}
              className="apex-print-preview-stage flex-1 min-w-0 min-h-0 overflow-auto spatial-canvas-bg p-3 sm:p-6"
            >
              {orderedPages.length === 0 ? (
                <div className="no-print my-auto mx-auto max-w-md text-center glass-panel rounded-[24px] p-8 space-y-3">
                  <Printer className="w-10 h-10 text-[#00668A]/50 dark:text-[#67E8F9]/60 mx-auto" />
                  <h3 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
                    صفحه‌ای برای چاپ انتخاب نشده است
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
                    از بخش تنظیمات، یک یا چند گزارش مالی، سند یا فاکتور را انتخاب کنید تا پیش‌نمایش صفحه‌بندی‌شده اینجا نمایش داده شود.
                  </p>
                </div>
              ) : (
                <div className="apex-print-preview-content mx-auto w-full flex flex-col items-center gap-4">
                  {initialMode === 'invoices' && selectedInvoiceList[0] && (
                    <section
                      aria-label="خلاصه پیش‌نمایش فاکتور موبایل"
                      className="no-print sm:hidden w-full max-w-[560px] glass-panel active-card-glow rounded-2xl border border-cyan-300/30 p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
                        <div className="min-w-0 space-y-1">
                          <span className="text-[10px] font-semibold text-[#67E8F9]">صورتحساب الکترونیکی</span>
                          <h3 className="text-sm font-bold text-[#F8FAFC] truncate">
                            {INVOICE_TYPE_TITLES[selectedInvoiceList[0].invoiceType]}
                          </h3>
                          <p className="text-[11px] text-[#94A3B8]">شماره {toPersianDigits(selectedInvoiceList[0].invoiceNumber)}</p>
                        </div>
                        <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-semibold ${
                          selectedInvoiceList[0].status === 'cancelled'
                            ? 'border-rose-400/40 bg-rose-400/10 text-rose-300'
                            : selectedInvoiceList[0].status === 'settled'
                              ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300'
                              : 'border-sky-400/40 bg-sky-400/10 text-sky-200'
                        }`}>
                          {selectedInvoiceList[0].status === 'cancelled'
                            ? 'باطل‌شده در برنامه'
                            : selectedInvoiceList[0].status === 'settled'
                              ? 'تسویه‌شده'
                              : 'ثبت‌شده در برنامه'}
                        </span>
                      </div>
                      <div className="space-y-1.5 text-xs">
                        <div className="flex justify-between gap-3">
                          <span className="text-[#94A3B8]">خریدار / طرف‌حساب</span>
                          <strong className="text-[#F8FAFC] text-left">{selectedInvoiceList[0].partyName}</strong>
                        </div>
                        <div className="flex justify-between gap-3">
                          <span className="text-[#94A3B8]">تاریخ صدور</span>
                          <span className="font-code tabular-nums text-[#F8FAFC]">{toPersianDigits(selectedInvoiceList[0].date)}</span>
                        </div>
                        {selectedInvoiceList[0].taxSerial && (
                          <div className="flex justify-between gap-3">
                            <span className="text-[#94A3B8]">شناسه ثبت‌شده</span>
                            <span className="font-code tabular-nums text-[#F8FAFC]">{toPersianDigits(selectedInvoiceList[0].taxSerial)}</span>
                          </div>
                        )}
                      </div>
                      <div className="rounded-xl border border-white/10 bg-[#0B131E]/45 p-3 space-y-2 text-xs">
                        <div className="flex justify-between gap-3">
                          <span className="text-[#94A3B8]">جمع جزء</span>
                          <span className="font-code tabular-nums text-[#F8FAFC]">{formatMoney(selectedInvoiceList[0].subtotal, unit)}</span>
                        </div>
                        {selectedInvoiceList[0].discount > 0 && (
                          <div className="flex justify-between gap-3">
                            <span className="text-[#94A3B8]">تخفیف</span>
                            <span className="font-code tabular-nums text-[#F8FAFC]">{formatMoney(selectedInvoiceList[0].discount, unit)}</span>
                          </div>
                        )}
                        {selectedInvoiceList[0].vatAmount > 0 && (
                          <div className="flex justify-between gap-3">
                            <span className="text-[#94A3B8]">مالیات ارزش افزوده</span>
                            <span className="font-code tabular-nums text-[#F8FAFC]">{formatMoney(selectedInvoiceList[0].vatAmount, unit)}</span>
                          </div>
                        )}
                        <div className="flex justify-between gap-3 border-t border-white/10 pt-2 font-bold">
                          <span className="text-[#67E8F9]">مبلغ قابل پرداخت</span>
                          <span className="font-code tabular-nums text-[#67E8F9]">{formatMoney(selectedInvoiceList[0].grandTotal, unit)}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPaperSize('a4-portrait');
                          setUserAdjustedZoom(false);
                          setShowMobileControls(false);
                        }}
                        className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-sky-400 px-4 py-2.5 text-xs font-bold text-[#00354A] cyan-glow"
                      >
                        <Printer className="h-4 w-4" />
                        نمایش نسخه کامل چاپی A4
                      </button>
                      {selectedInvoiceList.length > 1 && (
                        <p className="text-center text-[10px] text-[#94A3B8]">
                          {toPersianDigits(selectedInvoiceList.length)} فاکتور در پیش‌نمایش انتخاب شده است؛ سایر اسناد نیز پایین صفحه قابل مشاهده‌اند.
                        </p>
                      )}
                    </section>
                  )}
                  <div
                    className="apex-print-sheets-wrap mx-auto w-fit flex flex-col items-center gap-6"
                    style={{ zoom: zoomPct / 100 }}
                  >
                  {orderedPages.map((page, pageIdx) => (
                    <article
                      key={
                        page.kind === 'report'
                          ? page.id
                          : page.kind === 'invoice'
                            ? `inv-${page.invoice.id}`
                            : `vch-${page.voucher.id}`
                      }
                      className={`apex-print-sheet relative overflow-hidden ${sheetWidthClass} bg-white text-slate-900 shadow-lg border border-slate-300/80 ${
                        layoutStyle === 'compact' ? 'p-4 text-[10.5px]' : 'p-7 text-xs'
                      } flex flex-col justify-between`}
                    >
                      <div className="space-y-4">
                        {/* Sheet Letterhead */}
                        {showLetterhead && (
                          <header className="pb-3 border-b-2 border-slate-800 flex items-start justify-between gap-4">
                            <div>
                              <div className="text-base font-extrabold text-slate-900">
                                {profile.companyName || 'شرکت حسابداری'}
                              </div>
                              <div className="text-[11px] text-slate-600 mt-0.5">
                                سال مالی {toPersianDigits(profile.fiscalYear)}
                                {profile.economicCode
                                  ? ` · کد اقتصادی: ${toPersianDigits(profile.economicCode)}`
                                  : ''}
                                {profile.nationalId
                                  ? ` · شناسه ملی: ${toPersianDigits(profile.nationalId)}`
                                  : ''}
                              </div>
                            </div>
                            <div className="text-left text-[11px] text-slate-600 space-y-0.5 shrink-0">
                              <div className="font-bold text-slate-900 text-xs">{page.title}</div>
                              <div>تاریخ تهیه: {toPersianDigits(today)}</div>
                              <div>واحد مبالغ: {unit === 'IRT' ? 'تومان' : 'ریال'}</div>
                            </div>
                          </header>
                        )}

                        {/* Page Content */}
                        {page.kind === 'report' && page.id === 'audit-checklist' && (
                          <div className="space-y-4">
                            <h3 className="text-sm font-bold text-slate-900">
                              گزارش کنترل‌های داخلی و آمادگی بستن دوره مالی {toPersianDigits(profile.fiscalYear)}
                            </h3>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                              <div className="p-2.5 border border-slate-300 rounded">
                                <div className="text-[10.5px] text-slate-500">تعداد کل اسناد</div>
                                <div className="font-code font-bold text-sm mt-0.5">
                                  {toPersianDigits(auditMetrics.totalVouchers)}
                                </div>
                              </div>
                              <div className="p-2.5 border border-slate-300 rounded">
                                <div className="text-[10.5px] text-slate-500">اسناد نامتوازن</div>
                                <div className="font-code font-bold text-sm mt-0.5">
                                  {toPersianDigits(auditMetrics.unbalanced)}
                                </div>
                              </div>
                              <div className="p-2.5 border border-slate-300 rounded">
                                <div className="text-[10.5px] text-slate-500">اسناد موقت</div>
                                <div className="font-code font-bold text-sm mt-0.5">
                                  {toPersianDigits(auditMetrics.drafts)}
                                </div>
                              </div>
                              <div className="p-2.5 border border-slate-300 rounded">
                                <div className="text-[10.5px] text-slate-500">وضعیت ترازنامه</div>
                                <div className="font-bold text-sm mt-0.5">
                                  {auditMetrics.balanceSheetBalanced ? 'متوازن' : 'نیاز به بررسی'}
                                </div>
                              </div>
                            </div>

                            <table className="w-full border-collapse border border-slate-300 text-[11px] no-density-scale">
                              <thead>
                                <tr className="bg-slate-100">
                                  <th className="border border-slate-300 p-2 text-right">شرح کنترل حسابرسی</th>
                                  <th className="border border-slate-300 p-2 text-center w-32">وضعیت سیستمی</th>
                                  <th className="border border-slate-300 p-2 text-center w-24">تأیید حسابرس</th>
                                </tr>
                              </thead>
                              <tbody>
                                {[
                                  {
                                    label: 'کنترل تراز بدهکار و بستانکار تمامی اسناد دفتر روزنامه',
                                    ok: auditMetrics.unbalanced === 0,
                                    note: auditMetrics.unbalanced === 0 ? 'تأییدشده' : `${toPersianDigits(auditMetrics.unbalanced)} مغایرت`,
                                  },
                                  {
                                    label: 'دائم‌سازی اسناد موقت پیش از بستن دوره',
                                    ok: auditMetrics.drafts === 0,
                                    note: auditMetrics.drafts === 0 ? 'تکمیل‌شده' : `${toPersianDigits(auditMetrics.drafts)} سند موقت`,
                                  },
                                  {
                                    label: 'کنترل عدم وجود موجودی منفی در کاردکس انبار',
                                    ok: auditMetrics.negStock === 0,
                                    note: auditMetrics.negStock === 0 ? 'سالم' : `${toPersianDigits(auditMetrics.negStock)} کالا منفی`,
                                  },
                                  {
                                    label: 'تعیین تکلیف چک‌های برگشتی و معوق خزانه‌داری',
                                    ok: auditMetrics.bouncedCheques === 0,
                                    note: auditMetrics.bouncedCheques === 0 ? 'سالم' : `${toPersianDigits(auditMetrics.bouncedCheques)} چک برگشتی`,
                                  },
                                  {
                                    label: 'کنترل معادله اساسی ترازنامه (دارایی = بدهی + سرمایه)',
                                    ok: auditMetrics.balanceSheetBalanced,
                                    note: auditMetrics.balanceSheetBalanced ? 'تراز کامل' : 'اختلاف تراز',
                                  },
                                ].map((row, idx) => (
                                  <tr key={idx}>
                                    <td className="border border-slate-300 p-2">{row.label}</td>
                                    <td className="border border-slate-300 p-2 text-center font-semibold">
                                      {row.note}
                                    </td>
                                    <td className="border border-slate-300 p-2 text-center">☐</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}

                        {page.kind === 'report' && page.id === 'trial-balance' && (
                          <div className="space-y-3">
                            <h3 className="text-sm font-bold text-slate-900">تراز آزمایشی چهارستونی</h3>
                            <table className="w-full border-collapse border border-slate-300 text-[10.5px] no-density-scale">
                              <thead>
                                <tr className="bg-slate-100">
                                  <th className="border border-slate-300 p-1.5 text-right w-16">کد</th>
                                  <th className="border border-slate-300 p-1.5 text-right">عنوان حساب</th>
                                  <th className="border border-slate-300 p-1.5 text-left">گردش بدهکار</th>
                                  <th className="border border-slate-300 p-1.5 text-left">گردش بستانکار</th>
                                  <th className="border border-slate-300 p-1.5 text-left">مانده بدهکار</th>
                                  <th className="border border-slate-300 p-1.5 text-left">مانده بستانکار</th>
                                </tr>
                              </thead>
                              <tbody>
                                {trialBalance.map((row) => (
                                  <tr key={row.accountCode}>
                                    <td className="border border-slate-300 p-1.5 font-code">
                                      {toPersianDigits(row.accountCode)}
                                    </td>
                                    <td className="border border-slate-300 p-1.5">{row.accountTitle}</td>
                                    <td className="border border-slate-300 p-1.5 text-left font-code tabular-nums">
                                      {formatMoney(row.totalDebit, unit, false)}
                                    </td>
                                    <td className="border border-slate-300 p-1.5 text-left font-code tabular-nums">
                                      {formatMoney(row.totalCredit, unit, false)}
                                    </td>
                                    <td className="border border-slate-300 p-1.5 text-left font-code tabular-nums">
                                      {row.balanceDebit > 0 ? formatMoney(row.balanceDebit, unit, false) : '—'}
                                    </td>
                                    <td className="border border-slate-300 p-1.5 text-left font-code tabular-nums">
                                      {row.balanceCredit > 0 ? formatMoney(row.balanceCredit, unit, false) : '—'}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                              <tfoot>
                                <tr className="bg-slate-100 font-bold">
                                  <td colSpan={2} className="border border-slate-300 p-1.5">
                                    جمع کل تراز آزمایشی
                                  </td>
                                  <td className="border border-slate-300 p-1.5 text-left font-code tabular-nums">
                                    {formatMoney(
                                      trialBalance.reduce((s, r) => s + r.totalDebit, 0),
                                      unit,
                                      false
                                    )}
                                  </td>
                                  <td className="border border-slate-300 p-1.5 text-left font-code tabular-nums">
                                    {formatMoney(
                                      trialBalance.reduce((s, r) => s + r.totalCredit, 0),
                                      unit,
                                      false
                                    )}
                                  </td>
                                  <td className="border border-slate-300 p-1.5 text-left font-code tabular-nums">
                                    {formatMoney(
                                      trialBalance.reduce((s, r) => s + r.balanceDebit, 0),
                                      unit,
                                      false
                                    )}
                                  </td>
                                  <td className="border border-slate-300 p-1.5 text-left font-code tabular-nums">
                                    {formatMoney(
                                      trialBalance.reduce((s, r) => s + r.balanceCredit, 0),
                                      unit,
                                      false
                                    )}
                                  </td>
                                </tr>
                              </tfoot>
                            </table>
                          </div>
                        )}

                        {page.kind === 'report' && page.id === 'income-statement' && (
                          <div className="space-y-3">
                            <h3 className="text-sm font-bold text-slate-900">صورت سود و زیان</h3>
                            <table className="w-full border-collapse border border-slate-300 text-[11px] no-density-scale">
                              <thead>
                                <tr className="bg-slate-100">
                                  <th className="border border-slate-300 p-2 text-right">شرح سرفصل</th>
                                  <th className="border border-slate-300 p-2 text-left w-44">مبلغ</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr>
                                  <td className="border border-slate-300 p-2 font-semibold">فروش خالص و درآمدهای عملیاتی</td>
                                  <td className="border border-slate-300 p-2 text-left font-code tabular-nums">
                                    {formatMoney(incomeStatement.netSales + incomeStatement.otherRevenue + incomeStatement.fxGain, unit)}
                                  </td>
                                </tr>
                                <tr>
                                  <td className="border border-slate-300 p-2">کسر می‌شود: بهای تمام‌شده کالای فروش‌رفته</td>
                                  <td className="border border-slate-300 p-2 text-left font-code tabular-nums">
                                    ({formatMoney(incomeStatement.cogs, unit)})
                                  </td>
                                </tr>
                                <tr className="bg-slate-50 font-bold">
                                  <td className="border border-slate-300 p-2">سود (زیان) ناخالص</td>
                                  <td className="border border-slate-300 p-2 text-left font-code tabular-nums">
                                    {formatMoney(incomeStatement.grossProfit, unit)}
                                  </td>
                                </tr>
                                <tr>
                                  <td className="border border-slate-300 p-2">کسر می‌شود: هزینه‌های عملیاتی و غیرعملیاتی</td>
                                  <td className="border border-slate-300 p-2 text-left font-code tabular-nums">
                                    ({formatMoney(incomeStatement.operatingExpenses + incomeStatement.nonOperatingExpenses, unit)})
                                  </td>
                                </tr>
                                <tr className="bg-slate-100 font-extrabold text-xs">
                                  <td className="border border-slate-300 p-2.5">سود (زیان) خالص دوره مالی</td>
                                  <td className="border border-slate-300 p-2.5 text-left font-code tabular-nums">
                                    {formatMoney(incomeStatement.netProfit, unit)}
                                  </td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                        )}

                        {page.kind === 'report' && page.id === 'balance-sheet' && (
                          <div className="space-y-3">
                            <h3 className="text-sm font-bold text-slate-900">صورت وضعیت مالی (ترازنامه)</h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div>
                                <div className="font-bold bg-slate-100 border border-slate-300 p-2">
                                  دارایی‌ها
                                </div>
                                <table className="w-full border-collapse border border-slate-300 border-t-0 text-[10.5px] no-density-scale">
                                  <tbody>
                                    {balanceSheet.assets.map((a) => (
                                      <tr key={a.code}>
                                        <td className="border border-slate-300 p-1.5">{a.title}</td>
                                        <td className="border border-slate-300 p-1.5 text-left font-code tabular-nums">
                                          {formatMoney(a.amount, unit, false)}
                                        </td>
                                      </tr>
                                    ))}
                                    <tr className="bg-slate-100 font-bold">
                                      <td className="border border-slate-300 p-2">جمع کل دارایی‌ها</td>
                                      <td className="border border-slate-300 p-2 text-left font-code tabular-nums">
                                        {formatMoney(balanceSheet.totalAssets, unit)}
                                      </td>
                                    </tr>
                                  </tbody>
                                </table>
                              </div>

                              <div>
                                <div className="font-bold bg-slate-100 border border-slate-300 p-2">
                                  بدهی‌ها و حقوق مالکانه
                                </div>
                                <table className="w-full border-collapse border border-slate-300 border-t-0 text-[10.5px] no-density-scale">
                                  <tbody>
                                    {balanceSheet.liabilities.map((l) => (
                                      <tr key={l.code}>
                                        <td className="border border-slate-300 p-1.5">{l.title}</td>
                                        <td className="border border-slate-300 p-1.5 text-left font-code tabular-nums">
                                          {formatMoney(l.amount, unit, false)}
                                        </td>
                                      </tr>
                                    ))}
                                    {balanceSheet.equity.map((eq) => (
                                      <tr key={eq.code}>
                                        <td className="border border-slate-300 p-1.5">{eq.title}</td>
                                        <td className="border border-slate-300 p-1.5 text-left font-code tabular-nums">
                                          {formatMoney(eq.amount, unit, false)}
                                        </td>
                                      </tr>
                                    ))}
                                    <tr>
                                      <td className="border border-slate-300 p-1.5">سود (زیان) جاری دوره</td>
                                      <td className="border border-slate-300 p-1.5 text-left font-code tabular-nums">
                                        {formatMoney(balanceSheet.currentPeriodProfit, unit, false)}
                                      </td>
                                    </tr>
                                    <tr className="bg-slate-100 font-bold">
                                      <td className="border border-slate-300 p-2">جمع بدهی‌ها و سرمایه</td>
                                      <td className="border border-slate-300 p-2 text-left font-code tabular-nums">
                                        {formatMoney(
                                          balanceSheet.totalLiabilities + balanceSheet.totalEquity,
                                          unit
                                        )}
                                      </td>
                                    </tr>
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          </div>
                        )}

                        {page.kind === 'invoice' && (
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-100 border border-slate-300 rounded px-3 py-2 text-[11px]">
                              <div>
                                <span className="font-bold">
                                  {INVOICE_TYPE_TITLES[page.invoice.invoiceType]}
                                </span>
                                <span className="mx-2 text-slate-500 dark:text-slate-400">·</span>
                                <span>
                                  خریدار/طرف‌حساب: <strong>{page.invoice.partyName}</strong>
                                </span>
                              </div>
                              <div className="font-code">
                                شماره: <strong>{page.invoice.invoiceNumber}</strong> · تاریخ:{' '}
                                <strong>{toPersianDigits(page.invoice.date)}</strong>
                              </div>
                            </div>

                            <table className="w-full border-collapse border border-slate-300 text-[10.5px] no-density-scale">
                              <thead>
                                <tr className="bg-slate-100">
                                  <th className="border border-slate-300 p-1.5 w-8 text-center">ردیف</th>
                                  <th className="border border-slate-300 p-1.5 text-right">شرح کالا</th>
                                  <th className="border border-slate-300 p-1.5 text-center w-20">مقدار</th>
                                  <th className="border border-slate-300 p-1.5 text-left w-24">مبلغ واحد</th>
                                  <th className="border border-slate-300 p-1.5 text-left w-28">جمع کل</th>
                                </tr>
                              </thead>
                              <tbody>
                                {page.invoice.items.map((it, idx) => (
                                  <tr key={`${it.productId}-${idx}`}>
                                    <td className="border border-slate-300 p-1.5 text-center font-code">
                                      {toPersianDigits(idx + 1)}
                                    </td>
                                    <td className="border border-slate-300 p-1.5">
                                      <div className="font-semibold">{it.productName}</div>
                                      {it.lotNumber && (
                                        <div className="text-[9.5px] text-slate-500">
                                          لات: {it.lotNumber}
                                        </div>
                                      )}
                                    </td>
                                    <td className="border border-slate-300 p-1.5 text-center font-code tabular-nums">
                                      {formatWeight(it.quantity)} {it.unit}
                                    </td>
                                    <td className="border border-slate-300 p-1.5 text-left font-code tabular-nums">
                                      {formatMoney(it.unitPrice, unit, false)}
                                    </td>
                                    <td className="border border-slate-300 p-1.5 text-left font-code tabular-nums font-semibold">
                                      {formatMoney(it.lineTotal, unit, false)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>

                            <div className="grid grid-cols-2 gap-3 text-[11px]">
                              <div className="p-2.5 border border-slate-300 rounded space-y-1">
                                <div className="text-slate-500">مبلغ به حروف:</div>
                                <div className="font-bold leading-5">
                                  {numberToPersianWords(page.invoice.grandTotal, unit)}
                                </div>
                                {page.invoice.creditAmount > 0 && (
                                  <div className="text-slate-600 pt-1">
                                    مانده نسیه: {formatMoney(page.invoice.creditAmount, unit)}
                                  </div>
                                )}
                              </div>
                              <div className="p-2.5 border border-slate-300 rounded space-y-1">
                                <div className="flex justify-between">
                                  <span>جمع جزء:</span>
                                  <span className="font-code tabular-nums">
                                    {formatMoney(page.invoice.subtotal, unit)}
                                  </span>
                                </div>
                                {page.invoice.discount > 0 && (
                                  <div className="flex justify-between">
                                    <span>تخفیف:</span>
                                    <span className="font-code tabular-nums">
                                      {formatMoney(page.invoice.discount, unit)}
                                    </span>
                                  </div>
                                )}
                                {page.invoice.vatAmount > 0 && (
                                  <div className="flex justify-between">
                                    <span>مالیات ارزش افزوده:</span>
                                    <span className="font-code tabular-nums">
                                      {formatMoney(page.invoice.vatAmount, unit)}
                                    </span>
                                  </div>
                                )}
                                <div className="flex justify-between pt-1.5 border-t border-slate-300 font-extrabold text-xs">
                                  <span>جمع قابل پرداخت:</span>
                                  <span className="font-code tabular-nums">
                                    {formatMoney(page.invoice.grandTotal, unit)}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                        {page.kind === 'voucher' && (
                          <div className={layoutStyle === 'compact' ? 'space-y-2' : 'space-y-3'}>
                            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-100 border border-slate-300 rounded px-3 py-2 text-[11px]">
                              <div>
                                <span className="font-bold">
                                  سند حسابداری شماره {toPersianDigits(page.voucher.voucherNumber)}
                                </span>
                                <span className="mx-2 text-slate-500 dark:text-slate-400">·</span>
                                <span>
                                  وضعیت:{' '}
                                  <strong>
                                    {page.voucher.status === 'permanent' ? 'قطعی و دائم' : 'موقت / پیش‌نویس'}
                                  </strong>
                                </span>
                              </div>
                              <div className="font-code">
                                تاریخ: <strong>{toPersianDigits(page.voucher.date)}</strong>
                              </div>
                            </div>
                            <div className="text-[11px] text-slate-700 px-1">
                              شرح سند: <strong>{page.voucher.description}</strong>
                            </div>
                            <table className="w-full border-collapse border border-slate-300 text-[10.5px] no-density-scale">
                              <thead>
                                <tr className="bg-slate-100">
                                  <th className="border border-slate-300 p-1.5 w-8 text-center">ردیف</th>
                                  <th className="border border-slate-300 p-1.5 text-right w-20">کد معین</th>
                                  <th className="border border-slate-300 p-1.5 text-right">شرح آرتیکل و حساب</th>
                                  <th className="border border-slate-300 p-1.5 text-left w-28">بدهکار</th>
                                  <th className="border border-slate-300 p-1.5 text-left w-28">بستانکار</th>
                                </tr>
                              </thead>
                              <tbody>
                                {page.voucher.lines.map((line, lIdx) => (
                                  <tr key={`${page.voucher.id}-${lIdx}`}>
                                    <td className="border border-slate-300 p-1.5 text-center font-code">
                                      {toPersianDigits(lIdx + 1)}
                                    </td>
                                    <td className="border border-slate-300 p-1.5 font-code">
                                      {toPersianDigits(line.accountCode)}
                                    </td>
                                    <td className="border border-slate-300 p-1.5">
                                      <div className="font-semibold">{line.accountTitle}</div>
                                      {line.description && (
                                        <div className="text-[9.5px] text-slate-500">{line.description}</div>
                                      )}
                                    </td>
                                    <td className="border border-slate-300 p-1.5 text-left font-code tabular-nums">
                                      {line.debit > 0 ? formatMoney(line.debit, unit, false) : '—'}
                                    </td>
                                    <td className="border border-slate-300 p-1.5 text-left font-code tabular-nums">
                                      {line.credit > 0 ? formatMoney(line.credit, unit, false) : '—'}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                              <tfoot>
                                <tr className="bg-slate-100 font-bold">
                                  <td colSpan={3} className="border border-slate-300 p-2">
                                    جمع سند ({numberToPersianWords(page.voucher.totalDebit, unit)})
                                  </td>
                                  <td className="border border-slate-300 p-2 text-left font-code tabular-nums">
                                    {formatMoney(page.voucher.totalDebit, unit, false)}
                                  </td>
                                  <td className="border border-slate-300 p-2 text-left font-code tabular-nums">
                                    {formatMoney(page.voucher.totalCredit, unit, false)}
                                  </td>
                                </tr>
                              </tfoot>
                            </table>
                          </div>
                        )}
                      </div>

                      {/* Automatic Graphical Document Status Stamp (Settled / Draft / Cancelled / Permanent) */}
                      {autoStatusStamp &&
                        (() => {
                          let stampLabel = '';
                          let stampColor = '';
                          if (page.kind === 'invoice') {
                            if (page.invoice.status === 'cancelled') {
                              stampLabel = 'ابطال‌شده';
                              stampColor = 'border-rose-600/80 text-rose-700/85';
                            } else if (page.invoice.status === 'settled') {
                              stampLabel = 'تسویه‌شده';
                              stampColor = 'border-emerald-600/80 text-emerald-700/85';
                            } else if (page.invoice.invoiceType === 'proforma') {
                              stampLabel = 'پیش‌فاکتور';
                              stampColor = 'border-indigo-600/80 text-indigo-700/85';
                            }
                          } else if (page.kind === 'voucher') {
                            if (page.voucher.status === 'draft') {
                              stampLabel = 'موقت · پیش‌نویس';
                              stampColor = 'border-amber-600/85 text-amber-700/90';
                            } else {
                              stampLabel = 'ثبت قطعی و دائم';
                              stampColor = 'border-teal-700/75 text-teal-800/85';
                            }
                          }
                          if (!stampLabel) return null;
                          return (
                            <div
                              aria-label={`مهر وضعیت سند: ${stampLabel}`}
                              className="pointer-events-none select-none absolute top-20 left-8 z-20 -rotate-12"
                            >
                              <div
                                className={`border-[3px] border-double px-3.5 py-1 rounded-lg text-sm font-black tracking-wide bg-white/70 ${stampColor}`}
                              >
                                {stampLabel}
                              </div>
                            </div>
                          );
                        })()}

                      {/* Custom Diagonal Watermark Layer */}
                      {watermarkText.trim() && (
                        <div
                          aria-hidden="true"
                          style={{ opacity: watermarkOpacity / 100 }}
                          className="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden z-10"
                        >
                          <div className="-rotate-[32deg] border-4 border-slate-500/80 px-8 py-3 rounded-2xl text-4xl sm:text-5xl font-black tracking-wide text-slate-600 whitespace-nowrap">
                            {watermarkText.trim()}
                          </div>
                        </div>
                      )}

                      {/* Sheet Footer & Signatures */}
                      <footer className="mt-8 pt-3 border-t border-slate-300 space-y-4 relative z-20">
                        {showSignatures && (
                          <div className="grid grid-cols-3 gap-4 text-center text-[10.5px] text-slate-600 items-end">
                            <div className="pt-8 border-b border-dashed border-slate-400 pb-1">
                              تنظیم‌کننده / حسابدار
                            </div>
                            <div className="relative pt-8 border-b border-dashed border-slate-400 pb-1 flex flex-col items-center justify-end">
                              {(stampImageData || signatureImageData || useAutoSvgStamp) && (
                                <div
                                  style={{ transform: `scale(${stampScale / 100})` }}
                                  className="pointer-events-none flex items-center justify-center gap-1 -mb-2 origin-bottom"
                                >
                                  {stampImageData ? (
                                    <img
                                      src={stampImageData}
                                      alt="مهر رسمی شرکت"
                                      className="max-h-16 max-w-20 object-contain mix-blend-multiply opacity-90"
                                    />
                                  ) : useAutoSvgStamp ? (
                                    <div className="w-16 h-16 rounded-full border-2 border-double border-indigo-700/80 text-indigo-800/85 flex flex-col items-center justify-center px-1 text-center leading-tight -rotate-6">
                                      <span className="text-[7px] font-black truncate max-w-[54px]">
                                        {profile.companyName || 'شرکت'}
                                      </span>
                                      <span className="text-[6px] font-code border-y border-indigo-700/40 my-0.5 px-1">
                                        {profile.nationalId ? toPersianDigits(profile.nationalId) : 'مهر رسمی'}
                                      </span>
                                      <span className="text-[6px] font-semibold">امور مالی</span>
                                    </div>
                                  ) : null}
                                  {signatureImageData && (
                                    <img
                                      src={signatureImageData}
                                      alt="امضای مدیر مالی"
                                      className="max-h-14 max-w-20 object-contain mix-blend-multiply -mr-4"
                                    />
                                  )}
                                </div>
                              )}
                              <span>مهر و امضای مدیر مالی</span>
                            </div>
                            <div className="pt-8 border-b border-dashed border-slate-400 pb-1">
                              تأییدیه حسابرس / خریدار
                            </div>
                          </div>
                        )}
                        <div className="flex items-center justify-between text-[10px] text-slate-500">
                          <span>{profile.companyName || 'دفتر مالی'}</span>
                          <span className="font-code">
                            صفحه {toPersianDigits(pageIdx + 1)} از {toPersianDigits(orderedPages.length)}
                          </span>
                        </div>
                      </footer>
                    </article>
                  ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
