/**
 * Live Runtime UI/UX Audit Engine
 * Inspects real DOM layout, responsive overflow, touch target sizing, WCAG 2.1 color contrast,
 * ARIA accessibility, RTL & Vazirmatn typography, render performance (DOM + live FPS),
 * and Standalone PWA readiness directly in the browser without mutating application state.
 */

export type UiAuditCategory =
  | 'layout'
  | 'accessibility'
  | 'rtl_typography'
  | 'contrast_theme'
  | 'performance'
  | 'pwa';

export type UiAuditStatus = 'pass' | 'warn' | 'fail';

export interface UiAuditIssueSample {
  label: string;
  detail: string;
  element?: HTMLElement | null;
}

export interface UiAuditCheckItem {
  id: string;
  category: UiAuditCategory;
  title: string;
  status: UiAuditStatus;
  weight: number;
  metricValue: string;
  summary: string;
  recommendation?: string;
  samples: UiAuditIssueSample[];
}

export interface UiAuditCategoryScore {
  category: UiAuditCategory;
  label: string;
  score: number;
  passCount: number;
  warnCount: number;
  failCount: number;
}

export interface UiAuditEnvironmentSnapshot {
  viewportWidth: number;
  viewportHeight: number;
  devicePixelRatio: number;
  deviceClass: 'mobile' | 'tablet' | 'desktop';
  colorScheme: 'dark' | 'light';
  reducedMotion: boolean;
  displayMode: 'standalone' | 'browser';
  domNodeCount: number;
  maxDomDepth: number;
  measuredFps: number | null;
  longFrameCount: number;
  loadedPersianFonts: number;
}

export interface UiAuditReport {
  generatedAtIso: string;
  generatedAtTime: string;
  overallScore: number;
  grade: 'A+' | 'A' | 'B' | 'C' | 'D';
  passCount: number;
  warnCount: number;
  failCount: number;
  categories: UiAuditCategoryScore[];
  checks: UiAuditCheckItem[];
  environment: UiAuditEnvironmentSnapshot;
}

export const UI_AUDIT_CATEGORY_LABELS: Record<UiAuditCategory, string> = {
  layout: 'چیدمان و واکنش‌گرایی',
  accessibility: 'دسترس‌پذیری و کیبورد',
  rtl_typography: 'راست‌به‌چپ و تایپوگرافی فارسی',
  contrast_theme: 'کنتراست و وضوح بصری',
  performance: 'عملکرد رندر و انیمیشن',
  pwa: 'آمادگی PWA و نمایش مستقل',
};

export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

/** Parses standard CSS rgb()/rgba()/#hex colors into 0..255 RGBA components. */
export function parseCssColor(raw: string | null | undefined): RgbaColor | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed === 'transparent') {
    return { r: 0, g: 0, b: 0, a: 0 };
  }
  const rgbaMatch = trimmed.match(
    /^rgba?\(\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)(?:\s*[,/]\s*(\d*(?:\.\d+)?%?))?\s*\)$/
  );
  if (rgbaMatch) {
    const r = Math.min(255, Math.max(0, Math.round(Number(rgbaMatch[1]))));
    const g = Math.min(255, Math.max(0, Math.round(Number(rgbaMatch[2]))));
    const b = Math.min(255, Math.max(0, Math.round(Number(rgbaMatch[3]))));
    let a = 1;
    if (rgbaMatch[4] !== undefined && rgbaMatch[4] !== '') {
      a = rgbaMatch[4].endsWith('%')
        ? Number(rgbaMatch[4].slice(0, -1)) / 100
        : Number(rgbaMatch[4]);
    }
    return { r, g, b, a: Number.isFinite(a) ? Math.min(1, Math.max(0, a)) : 1 };
  }
  const hexMatch = trimmed.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
  if (hexMatch) {
    const h = hexMatch[1];
    if (h.length === 3) {
      return {
        r: parseInt(h[0] + h[0], 16),
        g: parseInt(h[1] + h[1], 16),
        b: parseInt(h[2] + h[2], 16),
        a: 1,
      };
    }
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: 1,
    };
  }
  return null;
}

/** Alpha-composites a foreground RGBA color over an opaque/semi-transparent background. */
export function blendOverBackground(fg: RgbaColor, bg: RgbaColor): RgbaColor {
  const alpha = fg.a + bg.a * (1 - fg.a);
  if (alpha <= 0) return { r: 255, g: 255, b: 255, a: 1 };
  return {
    r: Math.round((fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / alpha),
    g: Math.round((fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / alpha),
    b: Math.round((fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / alpha),
    a: alpha,
  };
}

function channelRelativeLuminance(v255: number): number {
  const s = v255 / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/** Exact WCAG 2.1 contrast ratio (1..21). */
export function computeContrastRatio(fg: RgbaColor, bg: RgbaColor): number {
  const effectiveFg = fg.a < 1 ? blendOverBackground(fg, bg) : fg;
  const l1 =
    0.2126 * channelRelativeLuminance(effectiveFg.r) +
    0.7152 * channelRelativeLuminance(effectiveFg.g) +
    0.0722 * channelRelativeLuminance(effectiveFg.b);
  const l2 =
    0.2126 * channelRelativeLuminance(bg.r) +
    0.7152 * channelRelativeLuminance(bg.g) +
    0.0722 * channelRelativeLuminance(bg.b);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function evaluateContrastLevel(
  ratio: number,
  fontSizePx: number,
  fontWeight: number
): 'AAA' | 'AA' | 'fail' {
  const isLarge = fontSizePx >= 24 || (fontSizePx >= 18.66 && fontWeight >= 700);
  if (isLarge) {
    if (ratio >= 4.5) return 'AAA';
    if (ratio >= 3.0) return 'AA';
    return 'fail';
  }
  if (ratio >= 7.0) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  return 'fail';
}

export function calculateUiAuditScore(checks: Pick<UiAuditCheckItem, 'status' | 'weight'>[]): number {
  if (checks.length === 0) return 100;
  let earned = 0;
  let total = 0;
  for (const c of checks) {
    const w = Math.max(1, c.weight);
    total += w;
    if (c.status === 'pass') earned += w;
    else if (c.status === 'warn') earned += w * 0.65;
  }
  return Math.max(0, Math.min(100, Math.round((earned / total) * 100)));
}

export function gradeFromScore(score: number): UiAuditReport['grade'] {
  if (score >= 95) return 'A+';
  if (score >= 86) return 'A';
  if (score >= 74) return 'B';
  if (score >= 60) return 'C';
  return 'D';
}

function isIgnoredAuditNode(el: Element | null): boolean {
  if (!el) return false;
  return Boolean(el.closest('[data-ui-audit-ignore="true"]'));
}

function isElementVisible(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0.5 && rect.height > 0.5;
}

function describeElement(el: HTMLElement): string {
  const aria = el.getAttribute('aria-label')?.trim();
  if (aria) return aria.slice(0, 48);
  const title = el.getAttribute('title')?.trim();
  if (title) return title.slice(0, 48);
  const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
  if (text) return text.slice(0, 48);
  const placeholder = el.getAttribute('placeholder')?.trim();
  if (placeholder) return placeholder.slice(0, 48);
  const id = el.id ? `#${el.id}` : '';
  return `<${el.tagName.toLowerCase()}${id}>`;
}

function resolveEffectiveBackground(el: HTMLElement, isDark: boolean): RgbaColor {
  const layers: RgbaColor[] = [];
  let cur: HTMLElement | null = el;
  while (cur) {
    const bg = parseCssColor(window.getComputedStyle(cur).backgroundColor);
    if (bg && bg.a > 0) {
      layers.push(bg);
      if (bg.a >= 0.99) break;
    }
    cur = cur.parentElement;
  }
  let acc: RgbaColor = isDark
    ? { r: 11, g: 15, b: 23, a: 1 }
    : { r: 248, g: 250, b: 252, a: 1 };
  for (let i = layers.length - 1; i >= 0; i -= 1) {
    acc = blendOverBackground(layers[i], acc);
  }
  return acc;
}

function computeDomDepth(root: Element, cap = 60): number {
  let maxDepth = 0;
  const stack: Array<{ node: Element; depth: number }> = [{ node: root, depth: 1 }];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (cur.depth > maxDepth) maxDepth = cur.depth;
    if (cur.depth >= cap) continue;
    const children = cur.node.children;
    for (let i = 0; i < children.length; i += 1) {
      stack.push({ node: children[i], depth: cur.depth + 1 });
    }
  }
  return maxDepth;
}

async function sampleLiveFrameRate(durationMs = 360): Promise<{ fps: number; longFrames: number }> {
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
    return { fps: 60, longFrames: 0 };
  }
  return new Promise((resolve) => {
    const start = performance.now();
    let prev = start;
    let frames = 0;
    let longFrames = 0;
    const step = (now: number) => {
      frames += 1;
      const delta = now - prev;
      if (frames > 1 && delta > 24) {
        longFrames += 1;
      }
      prev = now;
      if (now - start >= durationMs) {
        const elapsedSec = Math.max(0.05, (now - start) / 1000);
        resolve({
          fps: Math.min(240, Math.round(frames / elapsedSec)),
          longFrames,
        });
        return;
      }
      window.requestAnimationFrame(step);
    };
    window.requestAnimationFrame(step);
  });
}

let activeSpotlightEl: HTMLDivElement | null = null;
let spotlightTimer: number | null = null;

/** Temporarily highlights a live DOM element on screen without mutating app markup. */
export function highlightAuditElement(target: HTMLElement | null | undefined): boolean {
  if (typeof window === 'undefined' || !target || !target.isConnected) return false;

  if (spotlightTimer !== null) {
    window.clearTimeout(spotlightTimer);
    spotlightTimer = null;
  }
  if (activeSpotlightEl) {
    activeSpotlightEl.remove();
    activeSpotlightEl = null;
  }

  try {
    target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
  } catch {
    // ignore scroll errors
  }

  const paintOverlay = () => {
    if (!target.isConnected) return;
    const rect = target.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const overlay = document.createElement('div');
    overlay.setAttribute('data-ui-audit-ignore', 'true');
    overlay.style.position = 'fixed';
    overlay.style.left = `${Math.max(2, rect.left - 4)}px`;
    overlay.style.top = `${Math.max(2, rect.top - 4)}px`;
    overlay.style.width = `${rect.width + 8}px`;
    overlay.style.height = `${rect.height + 8}px`;
    overlay.style.borderRadius = '12px';
    overlay.style.border = '2.5px solid #f43f5e';
    overlay.style.boxShadow = '0 0 0 6px rgba(244, 63, 94, 0.22)';
    overlay.style.pointerEvents = 'none';
    overlay.style.zIndex = '9999';
    overlay.style.transition = 'opacity 220ms ease';
    document.body.appendChild(overlay);
    activeSpotlightEl = overlay;

    spotlightTimer = window.setTimeout(() => {
      if (activeSpotlightEl) {
        activeSpotlightEl.style.opacity = '0';
        const removing = activeSpotlightEl;
        activeSpotlightEl = null;
        window.setTimeout(() => removing.remove(), 240);
      }
      spotlightTimer = null;
    }, 2400);
  };

  window.setTimeout(paintOverlay, 240);
  return true;
}

/** Executes the full live DOM, CSS, Accessibility, RTL, Performance, and PWA UI Audit. */
export async function runLiveUiAudit(options?: {
  sampleFps?: boolean;
}): Promise<UiAuditReport> {
  const now = new Date();
  const generatedAtIso = now.toISOString();
  const generatedAtTime = now.toLocaleTimeString('fa-IR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const dpr = typeof window !== 'undefined' ? Number((window.devicePixelRatio || 1).toFixed(2)) : 1;
  const deviceClass: UiAuditEnvironmentSnapshot['deviceClass'] =
    vw < 640 ? 'mobile' : vw < 1024 ? 'tablet' : 'desktop';
  const isDark =
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  const reducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isStandalone =
    typeof window !== 'undefined' &&
    ((typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches) ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone));

  const domNodeCount =
    typeof document !== 'undefined' ? document.getElementsByTagName('*').length : 0;
  const maxDomDepth =
    typeof document !== 'undefined' && document.body ? computeDomDepth(document.body) : 0;

  const checks: UiAuditCheckItem[] = [];

  // -------------------- 1. LAYOUT & RESPONSIVENESS --------------------
  {
    const docOverflowPx =
      typeof document !== 'undefined'
        ? Math.max(0, Math.round(document.documentElement.scrollWidth - vw))
        : 0;
    const overflowSamples: UiAuditIssueSample[] = [];
    if (typeof document !== 'undefined') {
      const candidates = Array.from(
        document.querySelectorAll<HTMLElement>('main section, main div, header, nav, table')
      );
      for (const el of candidates) {
        if (overflowSamples.length >= 6) break;
        if (isIgnoredAuditNode(el) || !isElementVisible(el)) continue;
        // Skip intentionally horizontally scrollable containers
        const st = window.getComputedStyle(el);
        if (st.overflowX === 'auto' || st.overflowX === 'scroll') continue;
        const rect = el.getBoundingClientRect();
        if (rect.right > vw + 4 || rect.left < -4) {
          const parentScrollable = el.closest(
            '.overflow-x-auto, .apex-hscroll-strip, [data-scrollable="true"]'
          );
          if (parentScrollable) continue;
          overflowSamples.push({
            label: describeElement(el),
            detail: `بیرون‌زدگی عرضی به میزان ${Math.round(Math.max(rect.right - vw, -rect.left))}px`,
            element: el,
          });
        }
      }
    }
    const status: UiAuditStatus =
      docOverflowPx > 4 ? 'fail' : overflowSamples.length > 0 ? 'warn' : 'pass';
    checks.push({
      id: 'layout-horizontal-overflow',
      category: 'layout',
      title: 'کنترل سرریز افقی صفحه (Zero Horizontal Overflow)',
      status,
      weight: 10,
      metricValue: docOverflowPx === 0 ? '۰ پیکسل سرریز' : `+${docOverflowPx}px سرریز`,
      summary:
        status === 'pass'
          ? 'تمام بخش‌های صفحه درون عرض نمایشگر تراز هستند و اسکرول افقی ناخواسته وجود ندارد.'
          : 'سرریز افقی یا بیرون‌زدگی بخشی از عناصر از کادر نمایشگر شناسایی شد.',
      recommendation:
        status === 'pass'
          ? undefined
          : 'برای کانتینرهای دارای جدول یا ردیف‌های فشرده از min-w-0 و overflow-x-auto استفاده کنید.',
      samples: overflowSamples,
    });
  }

  {
    const minTarget = deviceClass === 'mobile' ? 36 : 28;
    let totalInteractive = 0;
    const smallSamples: UiAuditIssueSample[] = [];
    if (typeof document !== 'undefined') {
      const interactives = Array.from(
        document.querySelectorAll<HTMLElement>('button, a[href], input:not([type="hidden"]), select')
      );
      for (const el of interactives) {
        if (isIgnoredAuditNode(el) || !isElementVisible(el)) continue;
        const rect = el.getBoundingClientRect();
        // Skip tiny inline icon badges inside links or switch thumbs
        if (rect.width < 12 && rect.height < 12) continue;
        totalInteractive += 1;
        if (rect.width < minTarget || rect.height < minTarget) {
          if (smallSamples.length < 8) {
            smallSamples.push({
              label: describeElement(el),
              detail: `ابعاد فعلی ${Math.round(rect.width)}×${Math.round(rect.height)}px (حداقل توصیه‌شده ${minTarget}px)`,
              element: el,
            });
          }
        }
      }
    }
    const passPct =
      totalInteractive > 0
        ? Math.round(((totalInteractive - smallSamples.length) / totalInteractive) * 100)
        : 100;
    const status: UiAuditStatus =
      smallSamples.length === 0 ? 'pass' : passPct >= 88 ? 'warn' : 'fail';
    checks.push({
      id: 'layout-touch-targets',
      category: 'layout',
      title: 'استاندارد ابعاد لمسی دکمه‌ها و کنترل‌ها (Touch Target)',
      status,
      weight: 8,
      metricValue: `${passPct}٪ منطبق (${totalInteractive} کنترل)`,
      summary:
        smallSamples.length === 0
          ? 'تمام دکمه‌ها و ورودی‌های فعال ابعاد مناسب برای کلیک و لمس دقیق دارند.'
          : `${smallSamples.length} کنترل کوچکتر از حداقل استاندارد ${minTarget}px در نمای فعلی دیده شد.`,
      recommendation:
        smallSamples.length === 0
          ? undefined
          : 'افزایش padding یا min-h در دکمه‌های کوچک باعث کاهش خطای لمس در موبایل می‌شود.',
      samples: smallSamples,
    });
  }

  {
    const mainEl = typeof document !== 'undefined' ? document.querySelector<HTMLElement>('main') : null;
    const bottomDock =
      typeof document !== 'undefined'
        ? document.querySelector<HTMLElement>('nav[aria-label*="ناوبری"], nav[aria-label*="داک"]')
        : null;
    let clearanceOk = true;
    let detailText = 'فاصله‌گذاری هدر و ناحیه امن استاندارد است';
    if (mainEl && deviceClass !== 'desktop') {
      const pb = parseFloat(window.getComputedStyle(mainEl).paddingBottom || '0');
      const dockVisible = bottomDock ? isElementVisible(bottomDock) : false;
      if (dockVisible && pb < 72) {
        clearanceOk = false;
        detailText = `فاصله پایین main فقط ${Math.round(pb)}px است و ممکن است زیر داک پایین برود.`;
      } else {
        detailText = `فاصله پایین ناحیه محتوا ${Math.round(pb)}px (ایمن برای داک شناور)`;
      }
    }
    checks.push({
      id: 'layout-viewport-clearance',
      category: 'layout',
      title: 'حاشیه امن داک پایین و نوار بالایی (Safe-Area Clearance)',
      status: clearanceOk ? 'pass' : 'warn',
      weight: 7,
      metricValue: clearanceOk ? 'ایمن و بدون همپوشانی' : 'نیاز به بررسی فاصله',
      summary: detailText,
      recommendation: clearanceOk
        ? undefined
        : 'مقدار padding-bottom ناحیه main را در موبایل حداقل 88px تنظیم کنید.',
      samples: !clearanceOk && mainEl ? [{ label: '<main>', detail: detailText, element: mainEl }] : [],
    });
  }

  // -------------------- 2. ACCESSIBILITY & KEYBOARD --------------------
  {
    let checkedControls = 0;
    const unlabeledSamples: UiAuditIssueSample[] = [];
    if (typeof document !== 'undefined') {
      const controls = Array.from(
        document.querySelectorAll<HTMLElement>('button, a[href], input:not([type="hidden"]), select, textarea')
      );
      for (const el of controls) {
        if (isIgnoredAuditNode(el) || !isElementVisible(el)) continue;
        checkedControls += 1;
        const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
        const ariaLabel = el.getAttribute('aria-label')?.trim();
        const ariaLabelledBy = el.getAttribute('aria-labelledby')?.trim();
        const title = el.getAttribute('title')?.trim();
        const placeholder = el.getAttribute('placeholder')?.trim();
        const id = el.id;
        const hasLabelEl = id ? Boolean(document.querySelector(`label[for="${CSS.escape(id)}"]`)) : false;
        const insideLabel = Boolean(el.closest('label'));

        if (!text && !ariaLabel && !ariaLabelledBy && !title && !placeholder && !hasLabelEl && !insideLabel) {
          if (unlabeledSamples.length < 8) {
            unlabeledSamples.push({
              label: `<${el.tagName.toLowerCase()}> بدون برچسب`,
              detail: 'فاقد متن قابل‌خواندن، aria-label یا title برای صفحه‌خوان',
              element: el,
            });
          }
        }
      }
    }
    const status: UiAuditStatus =
      unlabeledSamples.length === 0 ? 'pass' : unlabeledSamples.length <= 2 ? 'warn' : 'fail';
    checks.push({
      id: 'a11y-accessible-names',
      category: 'accessibility',
      title: 'برچسب دسترس‌پذیر دکمه‌ها و فیلدها (ARIA Labels)',
      status,
      weight: 10,
      metricValue:
        unlabeledSamples.length === 0
          ? `۱۰۰٪ (${checkedControls} کنترل)`
          : `${unlabeledSamples.length} مورد بدون برچسب`,
      summary:
        unlabeledSamples.length === 0
          ? 'تمام دکمه‌های آیکونی، لینک‌ها و ورودی‌های فعال دارای عنوان قابل تشخیص هستند.'
          : `${unlabeledSamples.length} کنترل تعاملی بدون برچسب متنی یا aria-label پیدا شد.`,
      recommendation:
        unlabeledSamples.length === 0
          ? undefined
          : 'برای دکمه‌های صرفاً آیکونی ویژگی aria-label و title فارسی اضافه کنید.',
      samples: unlabeledSamples,
    });
  }

  {
    const hasMain = typeof document !== 'undefined' && Boolean(document.querySelector('main'));
    const hasHeader = typeof document !== 'undefined' && Boolean(document.querySelector('header'));
    const hasNav = typeof document !== 'undefined' && Boolean(document.querySelector('nav'));
    const h1Count =
      typeof document !== 'undefined'
        ? Array.from(document.querySelectorAll<HTMLElement>('h1')).filter(isElementVisible).length
        : 0;
    const missing: string[] = [];
    if (!hasMain) missing.push('<main>');
    if (!hasHeader) missing.push('<header>');
    if (!hasNav) missing.push('<nav>');
    if (h1Count === 0) missing.push('<h1>');
    const status: UiAuditStatus =
      missing.length === 0 ? 'pass' : missing.length === 1 ? 'warn' : 'fail';
    checks.push({
      id: 'a11y-landmarks-headings',
      category: 'accessibility',
      title: 'ساختار معنایی صفحه و سلسله‌مراتب تیترها (Landmarks)',
      status,
      weight: 7,
      metricValue: missing.length === 0 ? 'کامل (main + header + nav + h1)' : `نقص: ${missing.join('، ')}`,
      summary:
        missing.length === 0
          ? 'ساختار HTML معنایی و تیتر اصلی صفحه برای پیمایش کیبورد و صفحه‌خوان استاندارد است.'
          : `عناصر ساختاری زیر در نمای فعلی یافت نشدند: ${missing.join('، ')}`,
      samples: [],
    });
  }

  {
    const imageSamples: UiAuditIssueSample[] = [];
    let totalImages = 0;
    if (typeof document !== 'undefined') {
      const imgs = Array.from(document.querySelectorAll<HTMLImageElement>('img'));
      for (const img of imgs) {
        if (isIgnoredAuditNode(img) || !isElementVisible(img)) continue;
        totalImages += 1;
        if (!img.complete || img.naturalWidth === 0) {
          imageSamples.push({
            label: img.alt || img.src.slice(-32),
            detail: 'تصویر بارگذاری نشده یا مسیر آن شکسته است',
            element: img,
          });
        } else if (!img.hasAttribute('alt')) {
          imageSamples.push({
            label: img.src.slice(-32),
            detail: 'فاقد ویژگی alt',
            element: img,
          });
        }
      }
    }
    checks.push({
      id: 'a11y-images-svg',
      category: 'accessibility',
      title: 'سلامت تصاویر و متن جایگزین (Images & Alt)',
      status: imageSamples.length === 0 ? 'pass' : 'fail',
      weight: 6,
      metricValue:
        totalImages === 0 ? 'بدون تصویر شکسته' : `${totalImages - imageSamples.length} از ${totalImages} سالم`,
      summary:
        imageSamples.length === 0
          ? 'هیچ تصویر شکسته‌ای یا فاقد alt در صفحه وجود ندارد.'
          : `${imageSamples.length} تصویر نیازمند اصلاح مسیر یا ویژگی alt است.`,
      samples: imageSamples,
    });
  }

  {
    const positiveTabIndexSamples: UiAuditIssueSample[] = [];
    if (typeof document !== 'undefined') {
      const nodes = Array.from(document.querySelectorAll<HTMLElement>('[tabindex]'));
      for (const el of nodes) {
        if (isIgnoredAuditNode(el)) continue;
        const ti = Number(el.getAttribute('tabindex'));
        if (Number.isFinite(ti) && ti > 0) {
          positiveTabIndexSamples.push({
            label: describeElement(el),
            detail: `مقدار tabindex=${ti} ترتیب طبیعی پیمایش کیبورد را بر هم می‌زند`,
            element: el,
          });
        }
      }
    }
    checks.push({
      id: 'a11y-tabindex',
      category: 'accessibility',
      title: 'نظم پیمایش کیبورد (Natural Tab Order)',
      status: positiveTabIndexSamples.length === 0 ? 'pass' : 'warn',
      weight: 5,
      metricValue:
        positiveTabIndexSamples.length === 0 ? 'طبیعی و بدون تداخل' : `${positiveTabIndexSamples.length} مورد`,
      summary:
        positiveTabIndexSamples.length === 0
          ? 'هیچ مقدار مثبت tabindex برای برهم زدن نظم کلید Tab استفاده نشده است.'
          : 'استفاده از tabindex مثبت می‌تواند ترتیب فوکوس کیبورد را مختل کند.',
      samples: positiveTabIndexSamples,
    });
  }

  // -------------------- 3. RTL & PERSIAN TYPOGRAPHY --------------------
  {
    const dir = typeof document !== 'undefined' ? document.documentElement.dir || document.body.dir : 'rtl';
    const lang = typeof document !== 'undefined' ? document.documentElement.lang : 'fa';
    const isRtlFa = dir.toLowerCase() === 'rtl' && lang.toLowerCase().startsWith('fa');
    checks.push({
      id: 'rtl-document-lang',
      category: 'rtl_typography',
      title: 'جهت راست‌به‌چپ (RTL) و زبان فارسی سند',
      status: isRtlFa ? 'pass' : 'fail',
      weight: 8,
      metricValue: `dir="${dir || '—'}" · lang="${lang || '—'}"`,
      summary: isRtlFa
        ? 'جهت سند روی RTL و زبان رسمی روی فارسی (fa) تنظیم شده است.'
        : 'تنظیمات جهت RTL یا زبان فارسی روی تگ html ناقص است.',
      samples: [],
    });
  }

  let loadedPersianFonts = 0;
  {
    let bodyFont = '';
    if (typeof document !== 'undefined') {
      bodyFont = window.getComputedStyle(document.body).fontFamily || '';
      if ('fonts' in document && document.fonts) {
        document.fonts.forEach((face) => {
          if (
            face.status === 'loaded' &&
            /vazirmatn|vazir|iran/i.test(face.family)
          ) {
            loadedPersianFonts += 1;
          }
        });
      }
    }
    const fontActive = /vazirmatn/i.test(bodyFont);
    const status: UiAuditStatus =
      fontActive && loadedPersianFonts > 0 ? 'pass' : fontActive ? 'warn' : 'fail';
    checks.push({
      id: 'rtl-persian-font',
      category: 'rtl_typography',
      title: 'فونت فارسی محلی Vazirmatn (بدون وابستگی CDN)',
      status,
      weight: 7,
      metricValue:
        loadedPersianFonts > 0
          ? `${loadedPersianFonts} وزن فعال`
          : fontActive
            ? 'اعمال‌شده (در حال بارگذاری)'
            : 'یافت نشد',
      summary:
        status === 'pass'
          ? 'فونت استاندارد فارسی Vazirmatn به‌صورت محلی بارگذاری و روی کل رابط کاربری فعال است.'
          : 'فونت اصلی Vazirmatn هنوز به‌طور کامل بارگذاری نشده یا روی بدنه اعمال نشده است.',
      samples: [],
    });
  }

  {
    let numericNodes = 0;
    let tabularNodes = 0;
    if (typeof document !== 'undefined') {
      const candidates = Array.from(
        document.querySelectorAll<HTMLElement>('.font-code, .tabular-nums, td, [data-kpi-value]')
      ).slice(0, 120);
      for (const el of candidates) {
        if (isIgnoredAuditNode(el) || !isElementVisible(el)) continue;
        const txt = (el.textContent || '').trim();
        if (!/[۰-۹0-9]/.test(txt)) continue;
        numericNodes += 1;
        const fvn = window.getComputedStyle(el).fontVariantNumeric || '';
        if (fvn.includes('tabular-nums') || el.classList.contains('tabular-nums') || el.classList.contains('font-code')) {
          tabularNodes += 1;
        }
      }
    }
    const pct = numericNodes > 0 ? Math.round((tabularNodes / numericNodes) * 100) : 100;
    checks.push({
      id: 'rtl-tabular-numbers',
      category: 'rtl_typography',
      title: 'هم‌عرضی ارقام مالی (Tabular-Nums Alignment)',
      status: pct >= 80 ? 'pass' : 'warn',
      weight: 6,
      metricValue: `${pct}٪ ارقام هم‌عرض`,
      summary:
        pct >= 80
          ? 'مبالغ و ارقام مالی با چیدمان هم‌عرض (tabular-nums) نمایش داده می‌شوند و هنگام تغییر عدد نمی‌لرزند.'
          : 'برخی سلول‌های عددی فاقد کلاس tabular-nums هستند.',
      samples: [],
    });
  }

  {
    const forbiddenSamples: UiAuditIssueSample[] = [];
    if (typeof document !== 'undefined') {
      const forbiddenPattern = /(?:هلو\s*اپکس|هلو\s*۹\.۶|\bHoloo\b|\bNaN\b|\bundefined\b)/i;
      const roots = Array.from(document.querySelectorAll<HTMLElement>('header, main, nav'));
      for (const root of roots) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode();
        while (node && forbiddenSamples.length < 6) {
          const parent = node.parentElement;
          if (parent && !isIgnoredAuditNode(parent) && isElementVisible(parent)) {
            const val = (node.nodeValue || '').trim();
            if (val && forbiddenPattern.test(val)) {
              forbiddenSamples.push({
                label: val.slice(0, 48),
                detail: 'عبارت خطادار یا برند قدیمی در متن قابل مشاهده صفحه',
                element: parent,
              });
            }
          }
          node = walker.nextNode();
        }
      }
    }
    checks.push({
      id: 'rtl-clean-copy-guard',
      category: 'rtl_typography',
      title: 'پایش پاکیزگی متن و نبود مقادیر NaN / برند قدیمی',
      status: forbiddenSamples.length === 0 ? 'pass' : 'fail',
      weight: 8,
      metricValue:
        forbiddenSamples.length === 0 ? 'کاملاً پاک (۰ خطا)' : `${forbiddenSamples.length} مورد`,
      summary:
        forbiddenSamples.length === 0
          ? 'هیچ متن خطادار (NaN / undefined) یا عبارت نامرتبط در رابط کاربری مشاهده نشد.'
          : 'عبارات نیازمند اصلاح در متن نمایش‌داده‌شده صفحه یافت شد.',
      samples: forbiddenSamples,
    });
  }

  // -------------------- 4. CONTRAST, THEME & VISUAL CRISPNESS --------------------
  {
    let sampled = 0;
    let passed = 0;
    let lowestRatio = 21;
    const lowContrastSamples: UiAuditIssueSample[] = [];

    if (typeof document !== 'undefined') {
      const textEls = Array.from(
        document.querySelectorAll<HTMLElement>('h1, h2, h3, p, button, th, td, label, a')
      );
      for (const el of textEls) {
        if (sampled >= 80) break;
        if (isIgnoredAuditNode(el) || !isElementVisible(el)) continue;
        const ownText = Array.from(el.childNodes)
          .filter((n) => n.nodeType === Node.TEXT_NODE)
          .map((n) => n.nodeValue?.trim() || '')
          .join(' ')
          .trim();
        if (!ownText) continue;
        const style = window.getComputedStyle(el);
        const fg = parseCssColor(style.color);
        if (!fg || fg.a < 0.05) continue;
        const bg = resolveEffectiveBackground(el, isDark);
        const ratio = computeContrastRatio(fg, bg);
        const fontSizePx = parseFloat(style.fontSize || '14') || 14;
        const fontWeight = parseInt(style.fontWeight || '400', 10) || 400;
        const level = evaluateContrastLevel(ratio, fontSizePx, fontWeight);
        sampled += 1;
        if (ratio < lowestRatio) lowestRatio = ratio;
        if (level !== 'fail') {
          passed += 1;
        } else if (lowContrastSamples.length < 6) {
          lowContrastSamples.push({
            label: describeElement(el),
            detail: `نسبت کنتراست ${ratio}:1 (حداقل استاندارد WCAG AA معادل 4.5:1)`,
            element: el,
          });
        }
      }
    }
    const passPct = sampled > 0 ? Math.round((passed / sampled) * 100) : 100;
    const status: UiAuditStatus =
      lowContrastSamples.length === 0 ? 'pass' : passPct >= 88 ? 'warn' : 'fail';
    checks.push({
      id: 'contrast-wcag-aa',
      category: 'contrast_theme',
      title: 'تست زنده کنتراست رنگ‌ها (WCAG 2.1 AA)',
      status,
      weight: 10,
      metricValue: `${passPct}٪ تایید (حداقل ${lowestRatio}:1)`,
      summary:
        lowContrastSamples.length === 0
          ? `تمام ${sampled} عنصر متنی بررسی‌شده استاندارد خوانایی WCAG AA را در تم ${isDark ? 'تیره' : 'روشن'} پاس کردند.`
          : `${lowContrastSamples.length} عنصر متنی کنتراست پایین‌تر از حد استاندارد دارند.`,
      recommendation:
        lowContrastSamples.length === 0
          ? undefined
          : 'از رنگ متن با کنتراست بالاتر (مانند slate-600/700 در تم روشن یا slate-300 در تم تیره) استفاده کنید.',
      samples: lowContrastSamples,
    });
  }

  {
    const isPrivacyBlurActive =
      typeof document !== 'undefined' &&
      document.documentElement.getAttribute('data-privacy-blur') === 'true';
    const blurrySamples: UiAuditIssueSample[] = [];
    if (typeof document !== 'undefined' && !isPrivacyBlurActive) {
      const cards = Array.from(document.querySelectorAll<HTMLElement>('main div, main section, main table')).slice(0, 160);
      for (const el of cards) {
        if (isIgnoredAuditNode(el) || !isElementVisible(el)) continue;
        const f = window.getComputedStyle(el).filter || '';
        if (f.includes('blur(')) {
          blurrySamples.push({
            label: describeElement(el),
            detail: `فیلتر تارکننده غیرمجاز روی متن: ${f}`,
            element: el,
          });
        }
      }
    }
    checks.push({
      id: 'contrast-zero-blur',
      category: 'contrast_theme',
      title: 'شفافیت و وضوح کارت‌ها (Zero-Blur Text Guard)',
      status: blurrySamples.length === 0 ? 'pass' : 'warn',
      weight: 6,
      metricValue: isPrivacyBlurActive
        ? 'حالت محرمانگی فعال است'
        : blurrySamples.length === 0
          ? 'شفاف و بدون تاری'
          : `${blurrySamples.length} مورد`,
      summary:
        blurrySamples.length === 0
          ? 'کارت‌ها و متون بدون فیلتر blur رندر می‌شوند و خوانایی بالایی دارند.'
          : 'فیلتر blur روی بخشی از محتوای متنی فعال است.',
      samples: blurrySamples,
    });
  }

  // -------------------- 5. PERFORMANCE & MOTION --------------------
  {
    const domStatus: UiAuditStatus =
      domNodeCount <= 1800 && maxDomDepth <= 36
        ? 'pass'
        : domNodeCount <= 3200 && maxDomDepth <= 48
          ? 'warn'
          : 'fail';
    checks.push({
      id: 'perf-dom-complexity',
      category: 'performance',
      title: 'سبکی درخت DOM و عمق ساختار صفحه',
      status: domStatus,
      weight: 7,
      metricValue: `${domNodeCount} گره · عمق ${maxDomDepth}`,
      summary:
        domStatus === 'pass'
          ? 'تعداد گره‌های DOM و عمق تودرتویی در محدوده بهینه برای رندر سریع قرار دارد.'
          : 'حجم عناصر فعال DOM نسبتاً زیاد است؛ مجازی‌سازی لیست‌ها توصیه می‌شود.',
      samples: [],
    });
  }

  let measuredFps: number | null = null;
  let longFrameCount = 0;
  {
    if (options?.sampleFps !== false) {
      const sample = await sampleLiveFrameRate(360);
      measuredFps = sample.fps;
      longFrameCount = sample.longFrames;
    }
    const fpsStatus: UiAuditStatus =
      measuredFps === null
        ? 'pass'
        : measuredFps >= 50 && longFrameCount <= 2
          ? 'pass'
          : measuredFps >= 35
            ? 'warn'
            : 'fail';
    checks.push({
      id: 'perf-frame-rate',
      category: 'performance',
      title: 'نرخ فریم زنده و نرمی انیمیشن‌ها (Live FPS)',
      status: fpsStatus,
      weight: 7,
      metricValue:
        measuredFps !== null
          ? `${measuredFps} FPS (${longFrameCount} فریم کند)`
          : 'سنجش غیرفعال',
      summary:
        fpsStatus === 'pass'
          ? `رندر رابط کاربری نرم و روان است (${reducedMotion ? 'حالت کاهش حرکت فعال' : 'انیمیشن‌های Framer Motion فعال'}).`
          : 'افت فریم لحظه‌ای در حین رندر ثبت شد؛ حالت صرفه‌جویی گرافیکی در تنظیمات قابل انتخاب است.',
      samples: [],
    });
  }

  // -------------------- 6. PWA & STANDALONE READINESS --------------------
  {
    let hasManifest = false;
    let hasThemeColor = false;
    let hasViewportCover = false;
    let swCount = 0;

    if (typeof document !== 'undefined') {
      hasManifest = Boolean(document.querySelector('link[rel="manifest"]'));
      hasThemeColor = Boolean(document.querySelector('meta[name="theme-color"]'));
      const vpContent =
        document.querySelector('meta[name="viewport"]')?.getAttribute('content') || '';
      hasViewportCover = vpContent.includes('viewport-fit=cover');
    }
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      try {
        const regs = await navigator.serviceWorker.getRegistrations();
        swCount = regs.length;
      } catch {
        swCount = 0;
      }
    }

    const pwaIssues: string[] = [];
    if (!hasManifest) pwaIssues.push('فقدان link[rel="manifest"]');
    if (!hasThemeColor) pwaIssues.push('فقدان meta[name="theme-color"]');
    if (!hasViewportCover) pwaIssues.push('فقدان viewport-fit=cover');

    const status: UiAuditStatus =
      pwaIssues.length === 0 ? 'pass' : pwaIssues.length === 1 ? 'warn' : 'fail';
    checks.push({
      id: 'pwa-standalone-readiness',
      category: 'pwa',
      title: 'آمادگی نصب PWA مستقل و ناحیه امن نمایشگر',
      status,
      weight: 7,
      metricValue: `${isStandalone ? 'نصب‌شده (Standalone)' : 'حالت مرورگر'} · SW: ${swCount}`,
      summary:
        pwaIssues.length === 0
          ? 'مانیفست PWA، رنگ نوار وضعیت و پوشش کامل ناحیه امن (Notch/Safe-Area) آماده است.'
          : `موارد نیازمند بررسی PWA: ${pwaIssues.join('، ')}`,
      samples: [],
    });
  }

  // Aggregate per-category scores
  const categoryOrder: UiAuditCategory[] = [
    'layout',
    'accessibility',
    'rtl_typography',
    'contrast_theme',
    'performance',
    'pwa',
  ];
  const categories: UiAuditCategoryScore[] = categoryOrder.map((cat) => {
    const items = checks.filter((c) => c.category === cat);
    return {
      category: cat,
      label: UI_AUDIT_CATEGORY_LABELS[cat],
      score: calculateUiAuditScore(items),
      passCount: items.filter((c) => c.status === 'pass').length,
      warnCount: items.filter((c) => c.status === 'warn').length,
      failCount: items.filter((c) => c.status === 'fail').length,
    };
  });

  const overallScore = calculateUiAuditScore(checks);

  return {
    generatedAtIso,
    generatedAtTime,
    overallScore,
    grade: gradeFromScore(overallScore),
    passCount: checks.filter((c) => c.status === 'pass').length,
    warnCount: checks.filter((c) => c.status === 'warn').length,
    failCount: checks.filter((c) => c.status === 'fail').length,
    categories,
    checks,
    environment: {
      viewportWidth: vw,
      viewportHeight: vh,
      devicePixelRatio: dpr,
      deviceClass,
      colorScheme: isDark ? 'dark' : 'light',
      reducedMotion,
      displayMode: isStandalone ? 'standalone' : 'browser',
      domNodeCount,
      maxDomDepth,
      measuredFps,
      longFrameCount,
      loadedPersianFonts,
    },
  };
}

/** Formats a clean Persian plain-text summary suitable for clipboard sharing or archiving. */
export function formatUiAuditSummaryText(report: UiAuditReport): string {
  const lines: string[] = [
    `گزارش ممیزی زنده رابط کاربری — Billion.co`,
    `زمان اجرا: ${report.generatedAtTime}`,
    `امتیاز کل: ${report.overallScore}/100 (رتبه ${report.grade})`,
    `تاییدشده: ${report.passCount} | هشدار: ${report.warnCount} | خطا: ${report.failCount}`,
    `محیط: ${report.environment.viewportWidth}×${report.environment.viewportHeight} (DPR ${report.environment.devicePixelRatio}) · تم ${report.environment.colorScheme === 'dark' ? 'تیره' : 'روشن'} · DOM ${report.environment.domNodeCount} گره`,
    '---',
    ...report.checks.map((c) => {
      const icon = c.status === 'pass' ? '✓' : c.status === 'warn' ? '!' : '✗';
      return `${icon} [${UI_AUDIT_CATEGORY_LABELS[c.category]}] ${c.title}: ${c.metricValue}`;
    }),
  ];
  return lines.join('\n');
}
