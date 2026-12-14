import React, { useMemo, useState } from 'react';
import { SmoothSlider } from './ui/SmoothSlider';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Image as ImageIcon,
  LayoutTemplate,
  Loader2,
  Printer,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Type,
  Wand2,
} from 'lucide-react';
import {
  Button as GlisseButton,
  Glass,
} from 'glisse';
import { ScrollableSegmentedStrip } from './ui/ScrollableSegmentedStrip';
import { SmoothSwitch as Switch } from './ui/SmoothSwitch';
import { AnimatedTabPanel } from './ui/AnimatedTabPanel';
import { useAccounting } from '../context/AccountingContext';
import {
  ACCENT_THEMES,
  InvoiceAccentColor,
  InvoicePaperSize,
  InvoicePersianFont,
  InvoiceTemplateStyle,
  InvoiceUnitMode,
  PAPER_SIZE_LABELS,
  PERSIAN_FONT_OPTIONS,
  reorderListItem,
  TEMPLATE_LABELS,
  UNIT_MODE_LABELS,
  useInvoiceSettings,
} from '../lib/invoiceSettings';
import { formatMoney, formatWeight, numberToPersianWords, toPersianDigits } from '../shared/format';
import corporateHqBanner from '../assets/images/corporate_hq_banner_1795265734976.jpg';

type StudioTabMode = 'all' | 'print_customizer' | 'brand_canvas';

const IMAGE_SIZES = ['1K', '2K', '4K'] as const;
const ASPECT_RATIOS = ['1:1', '2:3', '3:2', '3:4', '4:3', '9:16', '16:9', '21:9'] as const;

type PaletteTheme = 'emerald_slate' | 'cobalt_gold' | 'obsidian_teal';

const STUDIO_PRESETS = [
  {
    label: 'سربرگ رسمی فاکتور شرکتی',
    ratio: '21:9' as const,
    theme: 'emerald_slate' as PaletteTheme,
    prompt: 'سربرگ رسمی فاکتور و صورتحساب الکترونیکی با خطوط معماری مدرن و هویت بصری شرکتی',
  },
  {
    label: 'کارت کاتالوگ محصولات انبار',
    ratio: '4:3' as const,
    theme: 'cobalt_gold' as PaletteTheme,
    prompt: 'قالب استاندارد معرفی کالا، مشخصات فنی و کدینگ انبار برای کاتالوگ فروش سازمانی',
  },
  {
    label: 'جلد گزارش مالی سالانه هیئت‌مدیره',
    ratio: '3:4' as const,
    theme: 'obsidian_teal' as PaletteTheme,
    prompt: 'جلد رسمی گزارش صورت‌های مالی حسابرسی‌شده و ترازنامه پایان دوره مالی',
  },
  {
    label: 'بنر معرفی خدمات بازرگانی',
    ratio: '16:9' as const,
    theme: 'emerald_slate' as PaletteTheme,
    prompt: 'بنر معرفی مجموعه بازرگانی و تولیدی با طراحی مینیمال، خوانا و آماده چاپ',
  },
];

const PALETTES: Record<
  PaletteTheme,
  {
    label: string;
    bg1: string;
    bg2: string;
    accent: string;
    secondary: string;
    ink: string;
    muted: string;
  }
> = {
  emerald_slate: {
    label: 'زمردی و سرمه‌ای شرکتی',
    bg1: '#0B172A',
    bg2: '#132A3E',
    accent: '#14B8A6',
    secondary: '#38BDF8',
    ink: '#F8FAFC',
    muted: '#CBD5E1',
  },
  cobalt_gold: {
    label: 'کبالتی و طلایی مالی',
    bg1: '#111827',
    bg2: '#1E3A5F',
    accent: '#F59E0B',
    secondary: '#60A5FA',
    ink: '#F8FAFC',
    muted: '#CBD5E1',
  },
  obsidian_teal: {
    label: 'مینیمال روشن آماده چاپ',
    bg1: '#F8FAFC',
    bg2: '#E2E8F0',
    accent: '#0F766E',
    secondary: '#2563EB',
    ink: '#0F172A',
    muted: '#475569',
  },
};

function computeCanvasDimensions(
  imageSize: (typeof IMAGE_SIZES)[number],
  aspectRatio: (typeof ASPECT_RATIOS)[number]
): { width: number; height: number } {
  const baseLongEdge = imageSize === '4K' ? 2400 : imageSize === '2K' ? 1600 : 1024;
  const [rw, rh] = aspectRatio.split(':').map(Number);
  if (rw >= rh) {
    return {
      width: baseLongEdge,
      height: Math.round((baseLongEdge * rh) / rw),
    };
  }
  return {
    width: Math.round((baseLongEdge * rw) / rh),
    height: baseLongEdge,
  };
}

/**
 * 100% Local Offline Studio Renderer (HTML5 Canvas 2D)
 * Generates crisp architectural corporate visuals completely inside the browser
 * with zero external cloud AI calls.
 */
function renderLocalCorporateGraphic(params: {
  title: string;
  subtitle: string;
  companyName: string;
  fiscalYear: string;
  imageSize: (typeof IMAGE_SIZES)[number];
  aspectRatio: (typeof ASPECT_RATIOS)[number];
  theme: PaletteTheme;
}): string {
  const { width, height } = computeCanvasDimensions(params.imageSize, params.aspectRatio);
  const pal = PALETTES[params.theme];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('مرورگر از رندر گرافیکی محلی پشتیبانی نمی‌کند.');
  }

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, pal.bg1);
  grad.addColorStop(1, pal.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural grid
  const gridStep = Math.max(36, Math.round(Math.min(width, height) / 14));
  ctx.strokeStyle =
    params.theme === 'obsidian_teal' ? 'rgba(15, 23, 42, 0.05)' : 'rgba(248, 250, 252, 0.05)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= width; x += gridStep) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y <= height; y += gridStep) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Decorative geometric rings & diagonal ribbons
  const minSide = Math.min(width, height);
  ctx.save();
  ctx.globalAlpha = 0.14;
  const glow = ctx.createRadialGradient(
    width * 0.18,
    height * 0.25,
    minSide * 0.05,
    width * 0.18,
    height * 0.25,
    minSide * 0.72
  );
  glow.addColorStop(0, pal.accent);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  const glow2 = ctx.createRadialGradient(
    width * 0.85,
    height * 0.8,
    minSide * 0.05,
    width * 0.85,
    height * 0.8,
    minSide * 0.6
  );
  glow2.addColorStop(0, pal.secondary);
  glow2.addColorStop(1, 'transparent');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  // Architectural corner framing lines
  const pad = Math.round(minSide * 0.075);
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = Math.max(2, Math.round(minSide * 0.005));
  ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);

  // Accent bar on right (RTL anchor)
  const barW = Math.max(8, Math.round(minSide * 0.018));
  ctx.fillStyle = pal.accent;
  ctx.fillRect(width - pad - barW, pad, barW, height - pad * 2);

  // Typography (RTL Persian safe)
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  const textRightX = width - pad - barW - Math.round(minSide * 0.055);
  const maxTextWidth = width - pad * 2 - barW - Math.round(minSide * 0.12);

  // Company kicker
  const kickerSize = Math.max(16, Math.round(minSide * 0.036));
  ctx.font = `600 ${kickerSize}px Vazirmatn, Tahoma, sans-serif`;
  ctx.fillStyle = pal.accent;
  ctx.fillText(
    `${params.companyName || 'سیستم حسابداری Billion.co'}  •  سال مالی ${params.fiscalYear || '۱۴۰۴'}`,
    textRightX,
    pad + Math.round(minSide * 0.11)
  );

  // Main prompt title wrapped cleanly
  const titleSize = Math.max(24, Math.round(minSide * 0.068));
  ctx.font = `800 ${titleSize}px Vazirmatn, Tahoma, sans-serif`;
  ctx.fillStyle = pal.ink;

  const words = params.title.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxTextWidth && current) {
      lines.push(current);
      current = w;
      if (lines.length >= 3) break;
    } else {
      current = test;
    }
  }
  if (current && lines.length < 3) lines.push(current);

  const startY = Math.round(height * 0.44);
  const lineH = Math.round(titleSize * 1.48);
  lines.forEach((line, idx) => {
    ctx.fillText(line, textRightX, startY + idx * lineH);
  });

  // Subtitle / footer metadata
  const subSize = Math.max(14, Math.round(minSide * 0.03));
  ctx.font = `500 ${subSize}px Vazirmatn, Tahoma, sans-serif`;
  ctx.fillStyle = pal.muted;
  ctx.fillText(params.subtitle, textRightX, height - pad - Math.round(minSide * 0.06));

  return canvas.toDataURL('image/png');
}

export const BrandStudioView: React.FC = () => {
  const { profile, invoices, parties, showToast } = useAccounting();
  const { settings: printSettings, updateSettings: updatePrintSettings, reset: resetPrintSettings } =
    useInvoiceSettings();

  const [studioMode, setStudioMode] = useState<StudioTabMode>('all');
  const [prompt, setPrompt] = useState(STUDIO_PRESETS[0].prompt);
  const [imageSize, setImageSize] = useState<(typeof IMAGE_SIZES)[number]>('2K');
  const [aspectRatio, setAspectRatio] = useState<(typeof ASPECT_RATIOS)[number]>('16:9');
  const [theme, setTheme] = useState<PaletteTheme>('emerald_slate');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [imgFallback, setImgFallback] = useState(false);

  const previewInvoice = useMemo(() => {
    const latest = invoices.find((inv) => inv.status !== 'cancelled') ?? invoices[0];
    if (latest) return latest;
    return {
      id: 'preview-sample',
      invoiceNumber: `F-${profile.fiscalYear}-101`,
      taxSerial: 'A1B2C3D4E5F6G7H8J9K0L1',
      invoiceType: 'sale' as const,
      date: '1405/09/15',
      partyId: parties[0]?.id ?? 'p-1',
      partyName: parties[0]?.name ?? 'نساجی و بافندگی البرز بافت',
      warehouse: 'انبار مرکزی نخ شادآباد',
      subtotal: 425000000,
      discount: 5000000,
      vatAmount: 42000000,
      grandTotal: 462000000,
      paidCash: 162000000,
      paidBank: 200000000,
      paidCheque: 0,
      creditAmount: 100000000,
      status: 'issued' as const,
      items: [
        {
          productId: 'prod-1',
          sku: 'YRN-FDY-150',
          productName: 'نخ پلی‌استر FDY نمره ۱۵۰/۴۸ نیمه‌مات درجه یک',
          unit: 'کیلوگرم',
          quantity: 1250,
          cartonCount: 50,
          bobbinCount: 300,
          lotNumber: 'LOT-405-A12',
          unitPrice: 240000,
          discount: 3000000,
          vatAmount: 29700000,
          lineTotal: 326700000,
        },
        {
          productId: 'prod-2',
          sku: 'YRN-VIS-30',
          productName: 'نخ ویسکوز رینگ نمره ۳۰/۱ خام صادراتی',
          unit: 'کیلوگرم',
          quantity: 500,
          cartonCount: 20,
          bobbinCount: 120,
          lotNumber: 'LOT-405-V08',
          unitPrice: 250000,
          discount: 2000000,
          vatAmount: 12300000,
          lineTotal: 135300000,
        },
      ],
    };
  }, [invoices, parties, profile.fiscalYear]);

  const activeAccent = ACCENT_THEMES[printSettings.accentColor] ?? ACCENT_THEMES.teal;
  const activeFont = PERSIAN_FONT_OPTIONS[printSettings.fontFamily] ?? PERSIAN_FONT_OPTIONS.vazirmatn;
  const visibleColumns = useMemo(
    () => printSettings.columnOrder.filter((c) => c.visible),
    [printSettings.columnOrder]
  );

  const handleToggleColumnVisible = (colKey: string) => {
    const nextCols = printSettings.columnOrder.map((c) =>
      c.key === colKey ? { ...c, visible: !c.visible } : c
    );
    updatePrintSettings({ columnOrder: nextCols });
  };

  const handleMoveColumn = (index: number, delta: -1 | 1) => {
    const nextCols = reorderListItem(printSettings.columnOrder, index, index + delta);
    updatePrintSettings({ columnOrder: nextCols });
  };

  const handleApplyGeneratedAsInvoiceLogo = () => {
    if (!generatedUrl) return;
    updatePrintSettings({ logoDataUrl: generatedUrl });
    showToast('تصویر استودیو به‌عنوان لوگوی سربرگ فاکتورهای چاپی A4/A5 ذخیره شد.');
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setIsGenerating(true);
    setErrorMsg(null);

    try {
      const dataUrl = renderLocalCorporateGraphic({
        title: prompt.trim(),
        subtitle: `طراحی و رندر ۱۰۰٪ محلی و آفلاین • ${imageSize} (${aspectRatio})`,
        companyName: profile.companyName,
        fiscalYear: profile.fiscalYear,
        imageSize,
        aspectRatio,
        theme,
      });
      setGeneratedUrl(dataUrl);
      setCaption(
        `خروجی ${imageSize} با نسبت ${aspectRatio} کاملاً درون دستگاه (بدون ارسال داده به سرور ابری) رندر شد.`
      );
      showToast('طرح گرافیکی سازمانی به صورت کاملاً محلی تولید شد.');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'خطا در رندر محلی تصویر سازمانی رخ داد.';
      setErrorMsg(msg);
      showToast(msg);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-6 min-w-0 max-w-full spatial-brand-studio-view">
      <Glass
        className="p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-slate-900/85 flex flex-col lg:flex-row lg:items-center justify-between gap-3 min-w-0 max-w-full overflow-hidden"
      >
        <div className="min-w-0 max-w-full flex-1">
          <h1 className="text-base sm:text-xl font-bold text-slate-900 dark:text-white leading-snug">
            استودیو طراحی بصری اسناد، قالب زنده فاکتور و هویت شرکتی
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
            شخصی‌سازی زنده قالب چاپ فاکتور رسمی A4/A5، فونت و ترتیب ستون‌ها به‌همراه رندر آفلاین گرافیک ۱K تا ۴K
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full w-full lg:w-auto">
          <ScrollableSegmentedStrip
            aria-label="حالت استودیو برند و چاپ"
            size="sm"
            centerWhenFits={false}
            className="w-full sm:w-auto max-w-full min-w-0"
            value={studioMode}
            onValueChange={(v) => setStudioMode(v as StudioTabMode)}
            items={[
              { value: 'brand_canvas', label: <span dir="rtl">استودیو گرافیک (1K–4K)</span> },
              { value: 'print_customizer', label: <span dir="rtl">طراحی زنده فاکتور (A4/A5)</span> },
              { value: 'all', label: <span dir="rtl">نمای کامل (قالب چاپ + گرافیک)</span> },
            ]}
          />
          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 rounded-lg px-3 py-1.5 shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>پردازش ۱۰۰٪ محلی و آفلاین</span>
          </div>
        </div>
      </Glass>

      <AnimatedTabPanel
        tabKey={studioMode}
        tabOrder={['all', 'print_customizer', 'brand_canvas']}
        className="space-y-6"
      >
      {/* LIVE SPLIT-VIEW INVOICE PRINT CUSTOMIZER */}
      {(studioMode === 'all' || studioMode === 'print_customizer') && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Controls Column */}
          <Glass
            className="xl:col-span-5 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/90 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <Sliders className="w-4 h-4 text-teal-600 shrink-0" />
                <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                  شخصی‌سازی زنده قالب چاپ فاکتور (Split-View)
                </h2>
              </div>
              <GlisseButton
                type="button"
                size="sm"
                variant="glass"
                icon={<RotateCcw />}
                onClick={() => {
                  resetPrintSettings();
                  showToast('قالب چاپ فاکتور به استاندارد پیش‌فرض بازنشانی شد.');
                }}
              >
                <span>بازنشانی</span>
              </GlisseButton>
            </div>

            {/* Template Style Cards */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                ۱. الگوی چیدمان فاکتور رسمی
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(TEMPLATE_LABELS) as InvoiceTemplateStyle[]).map((tpl) => {
                  const active = printSettings.template === tpl;
                  return (
                    <button
                      key={tpl}
                      type="button"
                      onClick={() => updatePrintSettings({ template: tpl })}
                      className={`p-2.5 rounded-xl border text-right transition-all cursor-pointer ${
                        active
                          ? 'border-teal-600 bg-teal-50/80 dark:bg-teal-950/40 text-teal-900 dark:text-teal-200 shadow-2xs'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div className="text-xs font-bold truncate">{TEMPLATE_LABELS[tpl].title}</div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                        {TEMPLATE_LABELS[tpl].desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Paper Size & Multi-Unit Mode */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  ۲. قطع کاغذ چاپ
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(PAPER_SIZE_LABELS) as InvoicePaperSize[]).map((ps) => (
                    <button
                      key={ps}
                      type="button"
                      onClick={() => updatePrintSettings({ paperSize: ps })}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                        printSettings.paperSize === ps
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {PAPER_SIZE_LABELS[ps]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  ۳. تفکیک واحدهای صنف نخ
                </label>
                <select
                  value={printSettings.unitDisplayMode}
                  onChange={(e) =>
                    updatePrintSettings({ unitDisplayMode: e.target.value as InvoiceUnitMode })
                  }
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                >
                  {(Object.keys(UNIT_MODE_LABELS) as InvoiceUnitMode[]).map((um) => (
                    <option key={um} value={um}>
                      {UNIT_MODE_LABELS[um].title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Accent Color Swatches & Persian Typography */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  ۴. تم رنگی سربرگ و جدول
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(Object.keys(ACCENT_THEMES) as InvoiceAccentColor[]).map((colorKey) => {
                    const acc = ACCENT_THEMES[colorKey];
                    const active = printSettings.accentColor === colorKey;
                    return (
                      <button
                        key={colorKey}
                        type="button"
                        onClick={() => updatePrintSettings({ accentColor: colorKey })}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] border cursor-pointer ${
                          active
                            ? 'border-slate-900 dark:border-white font-bold bg-slate-100 dark:bg-slate-800'
                            : 'border-slate-200 dark:border-slate-700 opacity-80 hover:opacity-100'
                        }`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${acc.swatch}`} />
                        <span>{acc.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  <Type className="w-3.5 h-3.5 inline ml-1 text-teal-600" />
                  ۵. فونت فارسی چاپ و ابعاد لوگو
                </label>
                <select
                  value={printSettings.fontFamily}
                  onChange={(e) =>
                    updatePrintSettings({ fontFamily: e.target.value as InvoicePersianFont })
                  }
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 mb-2"
                >
                  {(Object.keys(PERSIAN_FONT_OPTIONS) as InvoicePersianFont[]).map((fk) => (
                    <option key={fk} value={fk}>
                      {PERSIAN_FONT_OPTIONS[fk].label}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                  <span className="shrink-0">لوگو: {toPersianDigits(printSettings.logoSizePx)}px</span>
                  <SmoothSlider
                    min={36}
                    max={110}
                    step={1}
                    tone="teal"
                    value={printSettings.logoSizePx}
                    aria-label="اندازه لوگو"
                    onChange={(v) => updatePrintSettings({ logoSizePx: v })}
                    className="flex-1"
                  />
                </div>
              </div>
            </div>

            {/* Interactive Column Order & Visibility */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                ۶. چیدمان و نمایش ستون‌های جدول چاپ
              </label>
              <div className="flex flex-wrap gap-1.5 p-2 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800">
                {printSettings.columnOrder.map((col, idx) => (
                  <div
                    key={col.key}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] border ${
                      col.visible
                        ? 'bg-white dark:bg-slate-900 border-teal-300 dark:border-teal-800 text-slate-800 dark:text-slate-100 font-medium'
                        : 'bg-slate-100/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 line-through'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleColumnVisible(col.key)}
                      title={col.visible ? 'مخفی کردن ستون' : 'نمایش ستون'}
                      className="cursor-pointer hover:text-teal-600"
                    >
                      {col.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                    </button>
                    <span>{col.label}</span>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveColumn(idx, -1)}
                      title="انتقال به راست"
                      className="disabled:opacity-25 hover:text-teal-600 cursor-pointer"
                    >
                      <ArrowRight className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === printSettings.columnOrder.length - 1}
                      onClick={() => handleMoveColumn(idx, 1)}
                      title="انتقال به چپ"
                      className="disabled:opacity-25 hover:text-teal-600 cursor-pointer"
                    >
                      <ArrowLeft className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Glisse Switch Toggles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <label className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50/70 dark:bg-slate-950/50 cursor-pointer">
                <span className="text-slate-700 dark:text-slate-200">مانده حساب قبل و بعد مشتری</span>
                <Switch
                  checked={printSettings.showPartyBalance}
                  onCheckedChange={(v) => updatePrintSettings({ showPartyBalance: v })}
                />
              </label>
              <label className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50/70 dark:bg-slate-950/50 cursor-pointer">
                <span className="text-slate-700 dark:text-slate-200">مبلغ کل به حروف فارسی</span>
                <Switch
                  checked={printSettings.showAmountInWords}
                  onCheckedChange={(v) => updatePrintSettings({ showAmountInWords: v })}
                />
              </label>
              <label className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50/70 dark:bg-slate-950/50 cursor-pointer">
                <span className="text-slate-700 dark:text-slate-200">کادر مهر و امضای طرفین</span>
                <Switch
                  checked={printSettings.showSignatures}
                  onCheckedChange={(v) => updatePrintSettings({ showSignatures: v })}
                />
              </label>
              <label className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50/70 dark:bg-slate-950/50 cursor-pointer">
                <span className="text-slate-700 dark:text-slate-200">کادر QR سامانه مودیان</span>
                <Switch
                  checked={printSettings.showTaxQrBox}
                  onCheckedChange={(v) => updatePrintSettings({ showTaxQrBox: v })}
                />
              </label>
            </div>
          </Glass>

          {/* Live Split-View Sheet Preview Column */}
          <div className="xl:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                <LayoutTemplate className="w-4 h-4 text-teal-600" />
                <span>
                  پیش‌نمایش زنده برگه چاپ ({PAPER_SIZE_LABELS[printSettings.paperSize]} ·{' '}
                  {TEMPLATE_LABELS[printSettings.template].title})
                </span>
              </div>
              <GlisseButton
                type="button"
                size="sm"
                variant="filled"
                icon={<Printer />}
                onClick={() => window.print()}
              >
                <span>چاپ آزمایشی برگه</span>
              </GlisseButton>
            </div>

            <div
              style={{ fontFamily: activeFont.bodyFontCss }}
              className={`mx-auto rounded-2xl bg-white text-slate-900 border-2 ${activeAccent.border} shadow-xl p-5 sm:p-6 transition-all ${
                printSettings.paperSize === 'thermal_80mm'
                  ? 'max-w-[360px] text-[11px]'
                  : printSettings.paperSize === 'A5'
                    ? 'max-w-[640px] text-xs'
                    : 'w-full text-xs'
              }`}
            >
              <div className={`p-3.5 rounded-xl ${activeAccent.headerBg} flex flex-wrap items-center justify-between gap-3`}>
                <div className="flex items-center gap-3 min-w-0">
                  {(printSettings.logoDataUrl || generatedUrl) && (
                    <img
                      src={printSettings.logoDataUrl || generatedUrl || ''}
                      alt="لوگوی شرکت"
                      style={{
                        width: `${printSettings.logoSizePx}px`,
                        height: `${printSettings.logoSizePx}px`,
                      }}
                      className="rounded-lg bg-white p-1 object-contain shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <div
                      style={{ fontFamily: activeFont.headingFontCss }}
                      className="text-sm sm:text-base font-bold truncate"
                    >
                      {profile.companyName}
                    </div>
                    <div className="text-[11px] opacity-90 truncate">{printSettings.customTitle}</div>
                    <div className="text-[10px] opacity-75 font-code mt-0.5">
                      کد اقتصادی: {toPersianDigits(profile.economicCode || '')} · سال مالی {toPersianDigits(profile.fiscalYear)}
                    </div>
                  </div>
                </div>

                <div className="text-left font-code text-[11px] bg-black/20 px-3 py-1.5 rounded-lg shrink-0">
                  <div>شماره: <strong>{toPersianDigits(previewInvoice.invoiceNumber)}</strong></div>
                  <div>تاریخ: <strong>{toPersianDigits(previewInvoice.date)}</strong></div>
                  {printSettings.showTaxQrBox && (
                    <div className="text-[9.5px] opacity-85 mt-0.5">
                      مودیان: {previewInvoice.taxSerial?.slice(0, 12)}...
                    </div>
                  )}
                </div>
              </div>

              <div className={`mt-3 p-2.5 rounded-xl ${activeAccent.softBg} border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]`}>
                <div>
                  <span className="text-slate-500">خریدار / طرف‌حساب: </span>
                  <strong className="text-slate-900">{previewInvoice.partyName}</strong>
                </div>
                <div className="sm:text-left">
                  <span className="text-slate-500">انبار تحویل: </span>
                  <strong className="text-slate-900">{previewInvoice.warehouse}</strong>
                </div>
              </div>

              <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-right border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 border-b border-slate-200">
                      {visibleColumns.map((col) => (
                        <th key={col.key} className="py-2 px-2.5 font-bold whitespace-nowrap">
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {previewInvoice.items.map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        {visibleColumns.map((col) => {
                          if (col.key === 'rowNum') return <td key={col.key} className="py-2 px-2.5 font-code">{toPersianDigits(idx + 1)}</td>;
                          if (col.key === 'sku') return <td key={col.key} className="py-2 px-2.5 font-code text-slate-600">{item.sku}</td>;
                          if (col.key === 'productName') return <td key={col.key} className="py-2 px-2.5 font-semibold text-slate-900">{item.productName}</td>;
                          if (col.key === 'lot') return <td key={col.key} className="py-2 px-2.5 font-code text-teal-800">{item.lotNumber || '—'}</td>;
                          if (col.key === 'carton') return <td key={col.key} className="py-2 px-2.5 font-code tabular-nums">{formatWeight(item.cartonCount ?? 0)}</td>;
                          if (col.key === 'bobbin') return <td key={col.key} className="py-2 px-2.5 font-code tabular-nums">{formatWeight(item.bobbinCount ?? 0)}</td>;
                          if (col.key === 'quantity') return <td key={col.key} className="py-2 px-2.5 font-code tabular-nums font-bold">{formatWeight(item.quantity)} کیلو</td>;
                          if (col.key === 'unitPrice') return <td key={col.key} className="py-2 px-2.5 font-code tabular-nums">{formatMoney(item.unitPrice, profile.currencyUnit, false)}</td>;
                          if (col.key === 'discount') return <td key={col.key} className="py-2 px-2.5 font-code tabular-nums text-rose-700">{formatMoney(item.discount, profile.currencyUnit, false)}</td>;
                          if (col.key === 'vat') return <td key={col.key} className="py-2 px-2.5 font-code tabular-nums">{formatMoney(item.vatAmount, profile.currencyUnit, false)}</td>;
                          return (
                            <td key={col.key} className="py-2 px-2.5 font-code tabular-nums font-bold text-slate-900">
                              {formatMoney(item.lineTotal, profile.currencyUnit, false)}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-3 p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-1 text-[11px]">
                  {printSettings.showAmountInWords && (
                    <div className="font-semibold text-slate-800">
                      مبلغ به حروف: <span className={activeAccent.text}>{numberToPersianWords(previewInvoice.grandTotal)} ریال</span>
                    </div>
                  )}
                  {printSettings.showPartyBalance && (
                    <div className="text-slate-600 font-code">
                      مانده نسیه فاکتور: <strong>{formatMoney(previewInvoice.creditAmount, profile.currencyUnit)}</strong>
                    </div>
                  )}
                </div>
                <div className="text-left font-code tabular-nums">
                  <div className="text-[11px] text-slate-500">
                    ارزش افزوده: {formatMoney(previewInvoice.vatAmount, profile.currencyUnit)}
                  </div>
                  <div className={`text-sm font-bold ${activeAccent.text}`}>
                    جمع کل: {formatMoney(previewInvoice.grandTotal, profile.currencyUnit)}
                  </div>
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-slate-200 text-[10.5px] text-slate-600 space-y-2">
                <div className="font-medium text-slate-800">{printSettings.bankInfo}</div>
                <div>{printSettings.footerTerms}</div>
                {printSettings.showSignatures && (
                  <div className="grid grid-cols-3 gap-2 pt-2 text-center text-[10px] text-slate-500">
                    <div className="p-2 rounded-lg border border-dashed border-slate-300">مهر و امضای فروشنده</div>
                    <div className="p-2 rounded-lg border border-dashed border-slate-300">تأیید باسکول و انبار</div>
                    <div className="p-2 rounded-lg border border-dashed border-slate-300">مهر و امضای خریدار</div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {(studioMode === 'all' || studioMode === 'brand_canvas') && (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Controls Column */}
        <form
          onSubmit={handleGenerate}
          className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5"
        >
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              الگوهای آماده سازمانی
            </label>
            <div className="grid grid-cols-2 gap-2">
              {STUDIO_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setPrompt(preset.prompt);
                    setAspectRatio(preset.ratio);
                    setTheme(preset.theme);
                  }}
                  className="text-right p-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 hover:border-teal-600 dark:hover:border-teal-500 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              تیتر یا شرح طرح مورد نظر
            </label>
            <textarea
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="عنوان سربرگ فاکتور، جلد گزارش مالی سالانه یا بنر معرفی شرکت..."
              className="w-full p-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white leading-6 focus:outline-none focus:ring-2 focus:ring-teal-600/30"
            />
          </div>

          {/* Local Palette Theme Selector */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              پالت رنگی هویت بصری
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(PALETTES) as PaletteTheme[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTheme(key)}
                  className={`px-2.5 py-2 text-[11px] font-medium rounded-lg border transition-colors ${
                    theme === key
                      ? 'border-teal-700 bg-teal-50 dark:bg-teal-950/40 text-teal-900 dark:text-teal-200'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {PALETTES[key].label}
                </button>
              ))}
            </div>
          </div>

          {/* Resolution (1K / 2K / 4K) */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              وضوح خروجی تصویر (Resolution)
            </label>
            <div className="grid grid-cols-3 gap-2" dir="ltr">
              {IMAGE_SIZES.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setImageSize(sz)}
                  className={`py-2 text-xs font-code font-semibold rounded-lg border transition-colors ${
                    imageSize === sz
                      ? 'border-teal-700 bg-teal-700 text-white'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          {/* Aspect Ratio */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              نسبت ابعاد تصویر (Aspect Ratio)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" dir="ltr">
              {ASPECT_RATIOS.map((ar) => (
                <button
                  key={ar}
                  type="button"
                  onClick={() => setAspectRatio(ar)}
                  className={`py-2 text-xs font-code font-medium rounded-lg border transition-colors ${
                    aspectRatio === ar
                      ? 'border-teal-700 bg-teal-700 text-white'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {ar}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={isGenerating}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>در حال رندر محلی {imageSize} ({aspectRatio})...</span>
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4" />
                <span>تولید آفلاین تصویر سازمانی</span>
              </>
            )}
          </button>
        </form>

        {/* Preview Column */}
        <div className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              پیش‌نمایش خروجی استودیو محلی
            </div>
            <div className="text-xs font-code text-slate-500">
              {imageSize} · {aspectRatio}
            </div>
          </div>

          {errorMsg && (
            <div className="p-4 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2.5 leading-6">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex-1 flex items-center justify-center bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden min-h-[340px]">
            {generatedUrl ? (
              <img
                src={generatedUrl}
                alt="تصویر تولیدشده برای اسناد سازمانی"
                className="max-h-[460px] w-full object-contain"
              />
            ) : !imgFallback ? (
              <div className="relative w-full h-full min-h-[340px]">
                <img
                  src={corporateHqBanner}
                  alt="نمونه هویت بصری شرکتی Billion.co"
                  onError={() => setImgFallback(true)}
                  className="w-full h-full object-cover min-h-[340px]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent flex flex-col justify-end p-6 text-white">
                  <div className="text-sm font-bold">استودیوی آفلاین هویت بصری شرکتی</div>
                  <div className="text-xs text-slate-200 mt-1">
                    وضوح، نسبت ابعاد و پالت رنگی را انتخاب کنید تا خروجی استاندارد کاملاً درون دستگاه شما ساخته شود.
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-8 text-center text-slate-500 space-y-2">
                <ImageIcon className="w-8 h-8 mx-auto text-slate-400" />
                <div className="text-xs">پیش‌نمایش تصویر تولیدشده در این بخش نمایش داده می‌شود.</div>
              </div>
            )}
          </div>

          {caption && (
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{caption}</p>
          )}

          {generatedUrl && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleApplyGeneratedAsInvoiceLogo}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>اعمال مستقیم روی سربرگ فاکتور چاپی</span>
              </button>
              <a
                href={generatedUrl}
                download={`billion-asset-${imageSize}-${aspectRatio.replace(':', 'x')}.png`}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-700 hover:bg-slate-800 rounded-lg"
              >
                <Download className="w-4 h-4" />
                <span>دانلود فایل PNG با کیفیت اصلی</span>
              </a>
            </div>
          )}
        </div>
      </div>
      )}
      </AnimatedTabPanel>
    </div>
  );
};
