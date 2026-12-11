/**
 * Persistent Dashboard Layout & Universal Card Customization Engine
 * Stores user workspace customization locally in `localStorage` under
 * `holoo_dashboard_layout_v1` and `holoo_dashboard_workspace_v2`
 * (automatically cleared by `clearHolooLocalStorageKeys` during full factory reset).
 */

export type DashboardKpiCardId = 'balance' | 'receivables' | 'inventory';

export type DashboardWidgetCardId =
  | 'recent_invoices'
  | 'quick_actions'
  | 'liquidity_pulse'
  | 'urgent_cheques';

export type DashboardSuggestedCardId =
  | 'live_fx'
  | 'recent_invoices'
  | 'urgent_cheques'
  | 'quick_actions'
  | 'liquidity_pulse'
  | 'cash_bank_breakdown'
  | 'profit_margin_summary'
  | 'top_debtors'
  | 'inventory_alerts'
  | 'cheque_liquidity_radar'
  | 'account_watchlist';

export type DashboardCoreSectionId =
  | 'sync_health_bar'
  | 'hero_liquidity'
  | 'morning_briefing'
  | 'pending_approvals';

export type DashboardTopSectionId =
  | 'hero_grid'
  | 'bento_canvas'
  | 'morning_briefing'
  | 'pending_approvals';

export type DashboardCardSpan = 4 | 6 | 8 | 12;

export type DashboardCardTone = 'default' | 'indigo' | 'emerald' | 'amber' | 'rose';

export interface DashboardCanvasCardEntry {
  id: string;
  span: DashboardCardSpan;
  tone: DashboardCardTone;
  customTitle?: string;
}

export interface CoreSectionOverride {
  hidden: boolean;
  customTitle?: string;
  tone: DashboardCardTone;
}

export interface KpiCardOverride {
  hidden: boolean;
  customTitle?: string;
  tone?: 'indigo' | 'emerald' | 'coral';
}

export interface DashboardWorkspaceConfig {
  sectionOrder: DashboardTopSectionId[];
  canvasCards: DashboardCanvasCardEntry[];
  coreCards: Record<DashboardCoreSectionId, CoreSectionOverride>;
  kpiCards: Record<DashboardKpiCardId, KpiCardOverride>;
}

export interface DashboardLayoutConfig {
  kpiOrder: DashboardKpiCardId[];
  widgetOrder: DashboardWidgetCardId[];
  hiddenWidgets: DashboardWidgetCardId[];
}

export const DASHBOARD_LAYOUT_STORAGE_KEY = 'holoo_dashboard_layout_v1';
export const DASHBOARD_WORKSPACE_STORAGE_KEY = 'holoo_dashboard_workspace_v2';

export const DEFAULT_KPI_ORDER: readonly DashboardKpiCardId[] = [
  'balance',
  'receivables',
  'inventory',
] as const;

export const DEFAULT_WIDGET_ORDER: readonly DashboardWidgetCardId[] = [
  'recent_invoices',
  'quick_actions',
  'liquidity_pulse',
  'urgent_cheques',
] as const;

export const DEFAULT_TOP_SECTION_ORDER: readonly DashboardTopSectionId[] = [
  'hero_grid',
  'bento_canvas',
  'morning_briefing',
  'pending_approvals',
] as const;

export const TOP_SECTION_LABELS: Record<DashboardTopSectionId, string> = {
  hero_grid: 'نمودار نقدینگی و شاخص‌های کلیدی (KPI)',
  bento_canvas: 'کارت نرخ ارز و کارت‌های عملیاتی داشبورد',
  morning_briefing: 'خلاصه وضعیت روزانه و هشدارهای مالی',
  pending_approvals: 'کارتابل تاییدها و عملیات روزانه',
};

export const CORE_SECTION_DEFAULT_TITLES: Record<DashboardCoreSectionId, string> = {
  sync_health_bar: 'وضعیت بکاپ و همگام‌سازی سه‌دستگاهه',
  hero_liquidity: 'نبض نقدینگی و جریان مالی',
  morning_briefing: 'خلاصه وضعیت مالی و حساب‌ها',
  pending_approvals: 'کارتابل تاییدها و پیگیری‌های روزانه',
};

export const KPI_CARD_DEFAULT_TITLES: Record<DashboardKpiCardId, string> = {
  balance: 'موجودی نقد و بانک',
  receivables: 'مطالبات و چک‌های دریافتی',
  inventory: 'ارزش ریالی موجودی انبار',
};

export interface SuggestedCardMeta {
  id: DashboardSuggestedCardId;
  title: string;
  description: string;
  category: 'ارز و خزانه' | 'عملیات و فروش' | 'تحلیل سودآوری' | 'انبار و حسابداری';
  defaultSpan: DashboardCardSpan;
  defaultTone: DashboardCardTone;
}

export const SUGGESTED_DASHBOARD_CARDS: readonly SuggestedCardMeta[] = [
  {
    id: 'live_fx',
    title: 'نرخ لحظه‌ای ارزهای تجاری',
    description: 'نمایش نرخ بازار ارزها با امکان افزودن/حذف واحدهای ارزی و منابع نرخ و اعمال مستقیم در سیستم',
    category: 'ارز و خزانه',
    defaultSpan: 12,
    defaultTone: 'default',
  },
  {
    id: 'recent_invoices',
    title: 'آخرین اسناد و فاکتورها',
    description: 'جدول و کارت فاکتورهای اخیر فروش، خرید و پیش‌فاکتور با دسترسی مستقیم به صدور فاکتور',
    category: 'عملیات و فروش',
    defaultSpan: 8,
    defaultTone: 'default',
  },
  {
    id: 'urgent_cheques',
    title: 'سررسید چک‌های اولویت‌دار',
    description: 'لیست چک‌های نزدیک به سررسید و معوق با وصول یک‌لمسی و ارسال یادآور',
    category: 'ارز و خزانه',
    defaultSpan: 4,
    defaultTone: 'default',
  },
  {
    id: 'quick_actions',
    title: 'دسترسی سریع و هشدار انبار',
    description: 'میانبرهای عملیاتی صدور فاکتور، سند حسابداری، چک صیادی و هشدار کسری کالا',
    category: 'عملیات و فروش',
    defaultSpan: 4,
    defaultTone: 'indigo',
  },
  {
    id: 'cash_bank_breakdown',
    title: 'تفکیک موجودی بانک‌ها و صندوق',
    description: 'نمای لحظه‌ای مانده هر حساب بانکی و صندوق به تفکیک سهم نقدینگی',
    category: 'ارز و خزانه',
    defaultSpan: 6,
    defaultTone: 'emerald',
  },
  {
    id: 'profit_margin_summary',
    title: 'خلاصه سود ناخالص و خالص دوره',
    description: 'مقایسه فروش خالص، بهای تمام‌شده، سود ناخالص و حاشیه سود واقعی دوره جاری',
    category: 'تحلیل سودآوری',
    defaultSpan: 6,
    defaultTone: 'indigo',
  },
  {
    id: 'top_debtors',
    title: 'بدهکاران عمده و پیگیری وصول',
    description: 'مشتریان دارای بیشترین مانده بدهی برای پیگیری وصول مطالبات و تماس سریع',
    category: 'عملیات و فروش',
    defaultSpan: 6,
    defaultTone: 'amber',
  },
  {
    id: 'inventory_alerts',
    title: 'کالاهای بحرانی و کمبود انبار',
    description: 'کالاهایی که به نقطه سفارش رسیده‌اند یا موجودی آن‌ها منفی/کم است',
    category: 'انبار و حسابداری',
    defaultSpan: 6,
    defaultTone: 'rose',
  },
  {
    id: 'cheque_liquidity_radar',
    title: 'رادار نقدینگی ۳۰ روزه چک‌ها',
    description: 'پیش‌بینی ورودی و خروجی چک‌ها در افق ۳۰ روز آینده و وضعیت ریسک نقدینگی',
    category: 'تحلیل سودآوری',
    defaultSpan: 6,
    defaultTone: 'amber',
  },
  {
    id: 'account_watchlist',
    title: 'دیده‌بان حساب‌های کلیدی',
    description: 'پایش فوری مانده سرفصل‌های منتخب دارایی، بدهی و حساب‌های پرگردش',
    category: 'انبار و حسابداری',
    defaultSpan: 6,
    defaultTone: 'default',
  },
] as const;

export const CARD_SPAN_OPTIONS: Array<{ span: DashboardCardSpan; label: string }> = [
  { span: 4, label: '۱/۳ عرض' },
  { span: 6, label: 'نصف عرض' },
  { span: 8, label: '۲/۳ عرض' },
  { span: 12, label: 'تمام‌عرض' },
];

export const CARD_SPAN_COL_CLASSES: Record<DashboardCardSpan, string> = {
  4: 'lg:col-span-4',
  6: 'lg:col-span-6',
  8: 'lg:col-span-8',
  12: 'lg:col-span-12',
};

export const CARD_TONE_OPTIONS: Array<{
  tone: DashboardCardTone;
  label: string;
  swatchClass: string;
  surfaceClass: string;
}> = [
  {
    tone: 'default',
    label: 'پیش‌فرض',
    swatchClass: 'bg-slate-400',
    surfaceClass: '',
  },
  {
    tone: 'indigo',
    label: 'نیلی',
    swatchClass: 'bg-indigo-500',
    surfaceClass: 'apex-card-tone-indigo',
  },
  {
    tone: 'emerald',
    label: 'زمردی',
    swatchClass: 'bg-emerald-500',
    surfaceClass: 'apex-card-tone-emerald',
  },
  {
    tone: 'amber',
    label: 'کهربایی',
    swatchClass: 'bg-amber-500',
    surfaceClass: 'apex-card-tone-amber',
  },
  {
    tone: 'rose',
    label: 'سرخ',
    swatchClass: 'bg-rose-500',
    surfaceClass: 'apex-card-tone-rose',
  },
];

export function getCardToneSurfaceClass(tone?: DashboardCardTone): string {
  if (!tone || tone === 'default') return '';
  return CARD_TONE_OPTIONS.find((t) => t.tone === tone)?.surfaceClass ?? '';
}

export function getSuggestedCardMeta(cardId: string): SuggestedCardMeta | undefined {
  return SUGGESTED_DASHBOARD_CARDS.find((c) => c.id === cardId);
}

export function getEffectiveCanvasSpan(
  entry: DashboardCanvasCardEntry,
  _totalVisibleCards?: number
): string {
  return CARD_SPAN_COL_CLASSES[entry.span] || 'lg:col-span-6';
}

export const DEFAULT_CANVAS_CARDS: readonly DashboardCanvasCardEntry[] = [
  { id: 'live_fx', span: 12, tone: 'default' },
  { id: 'recent_invoices', span: 8, tone: 'default' },
  { id: 'urgent_cheques', span: 4, tone: 'default' },
] as const;

export function createDefaultDashboardWorkspaceConfig(): DashboardWorkspaceConfig {
  return {
    sectionOrder: [...DEFAULT_TOP_SECTION_ORDER],
    canvasCards: DEFAULT_CANVAS_CARDS.map((c) => ({ ...c })),
    coreCards: {
      sync_health_bar: { hidden: false, tone: 'default' },
      hero_liquidity: { hidden: false, tone: 'default' },
      morning_briefing: { hidden: false, tone: 'default' },
      pending_approvals: { hidden: false, tone: 'default' },
    },
    kpiCards: {
      balance: { hidden: false },
      receivables: { hidden: false },
      inventory: { hidden: false },
    },
  };
}

function isValidSpan(v: unknown): v is DashboardCardSpan {
  return v === 4 || v === 6 || v === 8 || v === 12;
}

function isValidTone(v: unknown): v is DashboardCardTone {
  return v === 'default' || v === 'indigo' || v === 'emerald' || v === 'amber' || v === 'rose';
}

export function normalizeDashboardWorkspaceConfig(raw: unknown): DashboardWorkspaceConfig {
  const def = createDefaultDashboardWorkspaceConfig();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Record<string, unknown>;

  const sectionOrder = normalizeIdList<DashboardTopSectionId>(
    obj.sectionOrder,
    DEFAULT_TOP_SECTION_ORDER
  );

  const knownSuggestedIds = new Set<string>(SUGGESTED_DASHBOARD_CARDS.map((c) => c.id));
  const canvasCards: DashboardCanvasCardEntry[] = [];
  const seenCanvas = new Set<string>();

  if (Array.isArray(obj.canvasCards)) {
    for (const item of obj.canvasCards) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const id = typeof rec.id === 'string' ? rec.id : '';
      if (!id || seenCanvas.has(id) || !knownSuggestedIds.has(id)) continue;
      seenCanvas.add(id);
      const fallbackMeta = getSuggestedCardMeta(id);
      canvasCards.push({
        id,
        span: isValidSpan(rec.span) ? rec.span : fallbackMeta?.defaultSpan ?? 6,
        tone: isValidTone(rec.tone) ? rec.tone : 'default',
        ...(typeof rec.customTitle === 'string' && rec.customTitle.trim()
          ? { customTitle: rec.customTitle.trim().slice(0, 80) }
          : {}),
      });
    }
  } else {
    canvasCards.push(...def.canvasCards);
  }

  const rawCore =
    obj.coreCards && typeof obj.coreCards === 'object'
      ? (obj.coreCards as Record<string, unknown>)
      : {};
  const normalizeCore = (key: DashboardCoreSectionId): CoreSectionOverride => {
    const cur = rawCore[key];
    if (!cur || typeof cur !== 'object') return { ...def.coreCards[key] };
    const r = cur as Record<string, unknown>;
    return {
      hidden: r.hidden === true,
      tone: isValidTone(r.tone) ? r.tone : 'default',
      ...(typeof r.customTitle === 'string' && r.customTitle.trim()
        ? { customTitle: r.customTitle.trim().slice(0, 80) }
        : {}),
    };
  };

  const rawKpi =
    obj.kpiCards && typeof obj.kpiCards === 'object'
      ? (obj.kpiCards as Record<string, unknown>)
      : {};
  const normalizeKpi = (key: DashboardKpiCardId): KpiCardOverride => {
    const cur = rawKpi[key];
    if (!cur || typeof cur !== 'object') return { ...def.kpiCards[key] };
    const r = cur as Record<string, unknown>;
    const tone =
      r.tone === 'indigo' || r.tone === 'emerald' || r.tone === 'coral' ? r.tone : undefined;
    return {
      hidden: r.hidden === true,
      ...(tone ? { tone } : {}),
      ...(typeof r.customTitle === 'string' && r.customTitle.trim()
        ? { customTitle: r.customTitle.trim().slice(0, 80) }
        : {}),
    };
  };

  return {
    sectionOrder,
    canvasCards,
    coreCards: {
      sync_health_bar: normalizeCore('sync_health_bar'),
      hero_liquidity: normalizeCore('hero_liquidity'),
      morning_briefing: normalizeCore('morning_briefing'),
      pending_approvals: normalizeCore('pending_approvals'),
    },
    kpiCards: {
      balance: normalizeKpi('balance'),
      receivables: normalizeKpi('receivables'),
      inventory: normalizeKpi('inventory'),
    },
  };
}

export function loadDashboardWorkspaceConfig(): DashboardWorkspaceConfig {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createDefaultDashboardWorkspaceConfig();
  }
  try {
    const raw = window.localStorage.getItem(DASHBOARD_WORKSPACE_STORAGE_KEY);
    if (!raw) return createDefaultDashboardWorkspaceConfig();
    return normalizeDashboardWorkspaceConfig(JSON.parse(raw));
  } catch {
    return createDefaultDashboardWorkspaceConfig();
  }
}

export function saveDashboardWorkspaceConfig(config: DashboardWorkspaceConfig): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const clean = normalizeDashboardWorkspaceConfig(config);
    window.localStorage.setItem(DASHBOARD_WORKSPACE_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage errors
  }
}

export function resetDashboardWorkspaceStorage(): DashboardWorkspaceConfig {
  const def = createDefaultDashboardWorkspaceConfig();
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(DASHBOARD_WORKSPACE_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  return def;
}

export function addSuggestedCardToWorkspace(
  cfg: DashboardWorkspaceConfig,
  cardId: DashboardSuggestedCardId
): DashboardWorkspaceConfig {
  if (cfg.canvasCards.some((c) => c.id === cardId)) return cfg;
  const meta = getSuggestedCardMeta(cardId);
  const entry: DashboardCanvasCardEntry = {
    id: cardId,
    span: meta?.defaultSpan ?? 6,
    tone: meta?.defaultTone ?? 'default',
  };
  return {
    ...cfg,
    canvasCards: cardId === 'live_fx' ? [entry, ...cfg.canvasCards] : [...cfg.canvasCards, entry],
  };
}

export function removeCanvasCardFromWorkspace(
  cfg: DashboardWorkspaceConfig,
  cardId: string
): DashboardWorkspaceConfig {
  return {
    ...cfg,
    canvasCards: cfg.canvasCards.filter((c) => c.id !== cardId),
  };
}

export function updateCanvasCardInWorkspace(
  cfg: DashboardWorkspaceConfig,
  cardId: string,
  patch: Partial<Pick<DashboardCanvasCardEntry, 'customTitle' | 'span' | 'tone'>>
): DashboardWorkspaceConfig {
  return {
    ...cfg,
    canvasCards: cfg.canvasCards.map((c) => (c.id === cardId ? { ...c, ...patch } : c)),
  };
}

export function reorderCanvasCardsInWorkspace(
  cfg: DashboardWorkspaceConfig,
  activeId: string,
  overId: string
): DashboardWorkspaceConfig {
  if (activeId === overId) return cfg;
  const oldIndex = cfg.canvasCards.findIndex((c) => c.id === activeId);
  const newIndex = cfg.canvasCards.findIndex((c) => c.id === overId);
  if (oldIndex === -1 || newIndex === -1) return cfg;
  const next = [...cfg.canvasCards];
  const [moved] = next.splice(oldIndex, 1);
  next.splice(newIndex, 0, moved);
  return { ...cfg, canvasCards: next };
}

export function moveCanvasCardStepInWorkspace(
  cfg: DashboardWorkspaceConfig,
  cardId: string,
  direction: 'up' | 'down'
): DashboardWorkspaceConfig {
  const idx = cfg.canvasCards.findIndex((c) => c.id === cardId);
  if (idx === -1) return cfg;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= cfg.canvasCards.length) return cfg;
  const next = [...cfg.canvasCards];
  const [moved] = next.splice(idx, 1);
  next.splice(targetIdx, 0, moved);
  return { ...cfg, canvasCards: next };
}

export function moveItemStep<T>(
  items: readonly T[],
  item: T,
  direction: 'up' | 'down'
): T[] {
  const idx = items.indexOf(item);
  if (idx === -1) return [...items];
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= items.length) return [...items];
  const next = [...items];
  const [moved] = next.splice(idx, 1);
  next.splice(targetIdx, 0, moved);
  return next;
}

export function moveSectionStepInWorkspace(
  cfg: DashboardWorkspaceConfig,
  sectionId: DashboardTopSectionId,
  direction: 'up' | 'down'
): DashboardWorkspaceConfig {
  return {
    ...cfg,
    sectionOrder: moveItemStep(cfg.sectionOrder, sectionId, direction),
  };
}

export function isDefaultDashboardWorkspace(cfg: DashboardWorkspaceConfig): boolean {
  for (let i = 0; i < DEFAULT_TOP_SECTION_ORDER.length; i++) {
    if (cfg.sectionOrder[i] !== DEFAULT_TOP_SECTION_ORDER[i]) return false;
  }
  if (cfg.canvasCards.length !== DEFAULT_CANVAS_CARDS.length) return false;
  for (let i = 0; i < DEFAULT_CANVAS_CARDS.length; i++) {
    const a = cfg.canvasCards[i];
    const b = DEFAULT_CANVAS_CARDS[i];
    if (a.id !== b.id || a.span !== b.span || a.tone !== b.tone || a.customTitle) {
      return false;
    }
  }
  for (const key of Object.keys(cfg.coreCards) as DashboardCoreSectionId[]) {
    const c = cfg.coreCards[key];
    if (c.hidden || c.tone !== 'default' || c.customTitle) return false;
  }
  for (const key of Object.keys(cfg.kpiCards) as DashboardKpiCardId[]) {
    const k = cfg.kpiCards[key];
    if (k.hidden || k.tone || k.customTitle) return false;
  }
  return true;
}

export function createDefaultDashboardLayout(): DashboardLayoutConfig {
  return {
    kpiOrder: [...DEFAULT_KPI_ORDER],
    widgetOrder: [...DEFAULT_WIDGET_ORDER],
    hiddenWidgets: [],
  };
}

function normalizeIdList<T extends string>(raw: unknown, allowed: readonly T[]): T[] {
  const allowedSet = new Set<string>(allowed);
  const seen = new Set<T>();
  const result: T[] = [];

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && allowedSet.has(item) && !seen.has(item as T)) {
        seen.add(item as T);
        result.push(item as T);
      }
    }
  }

  for (const fallback of allowed) {
    if (!seen.has(fallback)) {
      result.push(fallback);
    }
  }
  return result;
}

export function normalizeDashboardLayout(raw: unknown): DashboardLayoutConfig {
  if (!raw || typeof raw !== 'object') {
    return createDefaultDashboardLayout();
  }
  const obj = raw as Record<string, unknown>;
  const kpiOrder = normalizeIdList(obj.kpiOrder, DEFAULT_KPI_ORDER);
  const widgetOrder = normalizeIdList(obj.widgetOrder, DEFAULT_WIDGET_ORDER);

  const allowedWidgetSet = new Set<string>(DEFAULT_WIDGET_ORDER);
  const hiddenSet = new Set<DashboardWidgetCardId>();
  if (Array.isArray(obj.hiddenWidgets)) {
    for (const id of obj.hiddenWidgets) {
      if (typeof id === 'string' && allowedWidgetSet.has(id)) {
        hiddenSet.add(id as DashboardWidgetCardId);
      }
    }
  }

  // Guarantee at least one widget remains visible
  if (hiddenSet.size >= DEFAULT_WIDGET_ORDER.length) {
    hiddenSet.delete(widgetOrder[0]);
  }

  return {
    kpiOrder,
    widgetOrder,
    hiddenWidgets: Array.from(hiddenSet),
  };
}

export function loadDashboardLayout(): DashboardLayoutConfig {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createDefaultDashboardLayout();
  }
  try {
    const raw = window.localStorage.getItem(DASHBOARD_LAYOUT_STORAGE_KEY);
    if (!raw) return createDefaultDashboardLayout();
    const parsed: unknown = JSON.parse(raw);
    return normalizeDashboardLayout(parsed);
  } catch {
    return createDefaultDashboardLayout();
  }
}

export function saveDashboardLayout(config: DashboardLayoutConfig): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const clean = normalizeDashboardLayout(config);
    window.localStorage.setItem(DASHBOARD_LAYOUT_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore quota or storage restriction errors silently
  }
}

export function resetDashboardLayoutStorage(): DashboardLayoutConfig {
  const def = createDefaultDashboardLayout();
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(DASHBOARD_LAYOUT_STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
  }
  return def;
}

export function reorderIds<T extends string>(
  items: readonly T[],
  activeId: T,
  overId: T
): T[] {
  if (activeId === overId) return [...items];
  const oldIndex = items.indexOf(activeId);
  const newIndex = items.indexOf(overId);
  if (oldIndex === -1 || newIndex === -1) return [...items];
  const next = [...items];
  const [moved] = next.splice(oldIndex, 1);
  next.splice(newIndex, 0, moved);
  return next;
}

export function toggleDashboardWidgetVisibility(
  config: DashboardLayoutConfig,
  widgetId: DashboardWidgetCardId
): DashboardLayoutConfig {
  const isHidden = config.hiddenWidgets.includes(widgetId);
  if (isHidden) {
    return {
      ...config,
      hiddenWidgets: config.hiddenWidgets.filter((id) => id !== widgetId),
    };
  }
  const visibleCount = config.widgetOrder.length - config.hiddenWidgets.length;
  if (visibleCount <= 1) {
    return config;
  }
  return {
    ...config,
    hiddenWidgets: [...config.hiddenWidgets, widgetId],
  };
}

export function isDefaultDashboardLayout(config: DashboardLayoutConfig): boolean {
  if (config.hiddenWidgets.length > 0) return false;
  for (let i = 0; i < DEFAULT_KPI_ORDER.length; i++) {
    if (config.kpiOrder[i] !== DEFAULT_KPI_ORDER[i]) return false;
  }
  for (let i = 0; i < DEFAULT_WIDGET_ORDER.length; i++) {
    if (config.widgetOrder[i] !== DEFAULT_WIDGET_ORDER[i]) return false;
  }
  return true;
}
