import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Coins,
  ExternalLink,
  Globe,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useAccounting } from '../context/AccountingContext';
import { formatMoney, toPersianDigits, getTodayShamsi } from '../shared/format';
import {
  buildLocalFxResponseFromRates,
  detectOptionalBackendServer,
  FX_BUILTIN_CURRENCY_META,
  isJsonHttpResponse,
} from '../lib/staticRuntimeGuard';
import { ActiveModule } from '../types/accounting';
import { InlineSparkline } from './InlineSparkline';
import { SearchableSelect } from './ui/SearchableSelect';

export interface LiveFxItem {
  code: string;
  name: string;
  symbol: string;
  priceIrr: number;
  highIrr?: number;
  lowIrr?: number;
  changeIrr: number;
  changePercent: number;
  direction: 'up' | 'down' | 'flat';
  updatedTime: string;
}

interface LiveFxResponse {
  fetchedAt: number;
  source: string;
  sourceUrl: string;
  items: LiveFxItem[];
  cached?: boolean;
  stale?: boolean;
  localOnly?: boolean;
}

export type FxSourceEngine =
  | 'chand_app'
  | 'tgju'
  | 'alanchand'
  | 'nerkhara'
  | 'chand'
  | 'netarz'
  | 'local_ledger';

export interface FxSourceDefinition {
  id: string;
  label: string;
  subtitle?: string;
  url?: string;
  engine: FxSourceEngine;
  builtIn?: boolean;
}

export interface FxCurrencyUnitPref {
  code: string;
  name: string;
  symbol: string;
}

export interface LiveFxTickerCardProps {
  onNavigate: (mod: ActiveModule, intent?: string, subKey?: string) => void;
  dragControls?: React.ReactNode;
  customTitle?: string;
  toneClassName?: string;
  onCustomizeCard?: () => void;
  compact?: boolean;
  tickerOnly?: boolean;
}

const DEFAULT_CURRENCY_CODES = ['USD', 'CNY', 'AED', 'EUR'] as const;

const CACHED_FX_STORAGE_KEY = 'holoo_apex_cached_live_fx_v2';
const FX_SOURCE_STORAGE_KEY = 'holoo_apex_live_fx_source_v1';
const FX_SOURCES_LIST_KEY = 'holoo_apex_fx_sources_v2';
const FX_UNITS_STORAGE_KEY = 'holoo_apex_fx_units_v1';

const DEFAULT_FX_SOURCES: FxSourceDefinition[] = [
  {
    id: 'chand_app',
    label: 'Chand.app (چند)',
    subtitle: 'بروزرسانی آنلاین از چند',
    url: 'https://chand.app',
    engine: 'chand_app',
    builtIn: true,
  },
  {
    id: 'tgju',
    label: 'TGJU (شبکه اطلاع‌رسانی طلا و ارز)',
    subtitle: 'مرجع رسمی نرخ‌های بازار',
    url: 'https://www.tgju.org',
    engine: 'tgju',
    builtIn: true,
  },
  {
    id: 'alanchand',
    label: 'AlanChand (الان چند)',
    subtitle: 'مرجع نرخ لحظه‌ای بازار آزاد',
    url: 'https://alanchand.com/currencies-price',
    engine: 'alanchand',
    builtIn: true,
  },
  {
    id: 'nerkhara',
    label: 'Nerkhara (نرخ‌حرا)',
    subtitle: 'منبع تخصصی نرخ آزاد',
    engine: 'nerkhara',
    builtIn: true,
  },
  {
    id: 'chand',
    label: 'Chand (چند دات‌کام)',
    subtitle: 'مرجع نرخ ارز و طلا',
    engine: 'chand',
    builtIn: true,
  },
  {
    id: 'netarz',
    label: 'نِت‌اَرز (Netarz)',
    subtitle: 'منبع نرخ ارز آزاد',
    engine: 'netarz',
    builtIn: true,
  },
];

function createDefaultUnits(): FxCurrencyUnitPref[] {
  return DEFAULT_CURRENCY_CODES.map((code) => ({
    code,
    name: FX_BUILTIN_CURRENCY_META[code]?.name || code,
    symbol: FX_BUILTIN_CURRENCY_META[code]?.symbol || code,
  }));
}

function loadFxUnits(): FxCurrencyUnitPref[] {
  try {
    const raw = localStorage.getItem(FX_UNITS_STORAGE_KEY);
    if (!raw) return createDefaultUnits();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return createDefaultUnits();
    const seen = new Set<string>();
    const clean: FxCurrencyUnitPref[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const code = String((item as FxCurrencyUnitPref).code || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '')
        .slice(0, 10);
      if (!code || code === 'IRR' || seen.has(code)) continue;
      seen.add(code);
      const builtin = FX_BUILTIN_CURRENCY_META[code];
      clean.push({
        code,
        name: String((item as FxCurrencyUnitPref).name || builtin?.name || code).trim() || code,
        symbol: String((item as FxCurrencyUnitPref).symbol || builtin?.symbol || code).trim() || code,
      });
    }
    return clean;
  } catch {
    return createDefaultUnits();
  }
}

function saveFxUnits(units: FxCurrencyUnitPref[]) {
  try {
    localStorage.setItem(FX_UNITS_STORAGE_KEY, JSON.stringify(units));
  } catch {
    // ignore storage limits
  }
}

function isValidEngine(v: unknown): v is FxSourceEngine {
  return (
    v === 'chand_app' ||
    v === 'tgju' ||
    v === 'alanchand' ||
    v === 'nerkhara' ||
    v === 'chand' ||
    v === 'netarz' ||
    v === 'local_ledger'
  );
}

function loadFxSources(): FxSourceDefinition[] {
  try {
    const raw = localStorage.getItem(FX_SOURCES_LIST_KEY);
    if (!raw) return DEFAULT_FX_SOURCES.map((s) => ({ ...s }));
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_FX_SOURCES.map((s) => ({ ...s }));
    const seen = new Set<string>();
    const clean: FxSourceDefinition[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as FxSourceDefinition;
      const id = String(rec.id || '').trim().slice(0, 60);
      const label = String(rec.label || '').trim().slice(0, 80);
      if (!id || !label || seen.has(id)) continue;
      seen.add(id);
      clean.push({
        id,
        label,
        subtitle: typeof rec.subtitle === 'string' ? rec.subtitle.trim().slice(0, 120) : undefined,
        url: typeof rec.url === 'string' && /^https?:\/\//i.test(rec.url.trim()) ? rec.url.trim() : undefined,
        engine: isValidEngine(rec.engine) ? rec.engine : 'tgju',
        builtIn: Boolean(rec.builtIn),
      });
    }
    return clean;
  } catch {
    return DEFAULT_FX_SOURCES.map((s) => ({ ...s }));
  }
}

function saveFxSources(sources: FxSourceDefinition[]) {
  try {
    localStorage.setItem(FX_SOURCES_LIST_KEY, JSON.stringify(sources));
  } catch {
    // ignore storage errors
  }
}

function loadSelectedFxSource(availableSources: FxSourceDefinition[]): string {
  try {
    const saved = localStorage.getItem(FX_SOURCE_STORAGE_KEY);
    if (saved && availableSources.some((s) => s.id === saved)) return saved;
  } catch {
    // ignore
  }
  return availableSources[0]?.id || '';
}

interface CachedLiveFxPayload extends LiveFxResponse {
  savedShamsiDate?: string;
}

function loadCachedFx(sourceKey: string): CachedLiveFxPayload | null {
  if (!sourceKey) return null;
  try {
    const raw = localStorage.getItem(`${CACHED_FX_STORAGE_KEY}_${sourceKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedLiveFxPayload;
    return Array.isArray(parsed?.items) && parsed.items.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function saveCachedFx(payload: LiveFxResponse, sourceKey: string): CachedLiveFxPayload {
  const enriched: CachedLiveFxPayload = {
    ...payload,
    savedShamsiDate: getTodayShamsi(),
  };
  if (sourceKey) {
    try {
      localStorage.setItem(`${CACHED_FX_STORAGE_KEY}_${sourceKey}`, JSON.stringify(enriched));
    } catch {
      // ignore storage quota issue
    }
  }
  return enriched;
}

const ENGINE_LABELS: Record<FxSourceEngine, string> = {
  chand_app: 'Chand.app',
  tgju: 'TGJU (شبکه طلا و ارز)',
  alanchand: 'AlanChand (الان چند)',
  nerkhara: 'Nerkhara',
  chand: 'Chand',
  netarz: 'نِت‌اَرز',
  local_ledger: 'دفتر نرخ محلی دستگاه',
};

export const LiveFxTickerCard: React.FC<LiveFxTickerCardProps> = React.memo(({
  onNavigate,
  dragControls,
  customTitle,
  toneClassName = '',
  onCustomizeCard,
  compact = false,
  tickerOnly = false,
}) => {
  const [compactExpanded, setCompactExpanded] = useState(false);
  const {
    profile,
    currencies,
    exchangeRates,
    addCurrency,
    upsertExchangeRate,
    showToast,
    logActivity,
  } = useAccounting();

  const [currencyUnits, setCurrencyUnits] = useState<FxCurrencyUnitPref[]>(() => loadFxUnits());
  const [sources, setSources] = useState<FxSourceDefinition[]>(() => loadFxSources());
  const [sourceId, setSourceId] = useState<string>(() => loadSelectedFxSource(loadFxSources()));

  const activeSourceDef = useMemo(
    () => sources.find((s) => s.id === sourceId) || sources[0] || null,
    [sources, sourceId]
  );

  const [showUnitsManager, setShowUnitsManager] = useState(false);
  const [showSourcesManager, setShowSourcesManager] = useState(false);

  // Add-unit inline form state
  const [newUnitCode, setNewUnitCode] = useState('');
  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitSymbol, setNewUnitSymbol] = useState('');
  const [newUnitInitialRate, setNewUnitInitialRate] = useState('');

  // Add-source inline form state
  const [newSourceLabel, setNewSourceLabel] = useState('');
  const [newSourceSubtitle, setNewSourceSubtitle] = useState('');
  const [newSourceUrl, setNewSourceUrl] = useState('');
  const [newSourceEngine, setNewSourceEngine] = useState<FxSourceEngine>('tgju');

  const unitCodes = useMemo(() => currencyUnits.map((u) => u.code), [currencyUnits]);

  const [data, setData] = useState<CachedLiveFxPayload | null>(() => {
    const initSources = loadFxSources();
    const initSource = loadSelectedFxSource(initSources);
    const engine = initSources.find((s) => s.id === initSource)?.engine || 'chand_app';
    const cached = loadCachedFx(engine);
    if (cached) return cached;
    const local = buildLocalFxResponseFromRates(
      exchangeRates,
      currencies,
      currencyUnits.map((u) => u.code)
    );
    return local.items.length > 0 ? local : null;
  });

  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [syncingToErp, setSyncingToErp] = useState(false);
  const [isOfflineFallback, setIsOfflineFallback] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isPulsing, setIsPulsing] = useState(false);
  const prevFetchedAtRef = useRef<number | undefined>(data?.fetchedAt);

  useEffect(() => {
    if (data?.fetchedAt && data.fetchedAt !== prevFetchedAtRef.current) {
      if (prevFetchedAtRef.current !== undefined) {
        setIsPulsing(true);
        const t = setTimeout(() => setIsPulsing(false), 1600);
        return () => clearTimeout(t);
      }
      prevFetchedAtRef.current = data.fetchedAt;
    }
  }, [data?.fetchedAt]);

  const workerBackoffRef = useRef(false);

  const fetchRates = useCallback(
    async (
      force = false,
      targetSource: FxSourceDefinition | null = activeSourceDef,
      codesOverride: string[] = unitCodes
    ) => {
      const requestedCodes = codesOverride.length > 0 ? codesOverride : [...DEFAULT_CURRENCY_CODES];
      const localLedgerPayload = buildLocalFxResponseFromRates(
        exchangeRates,
        currencies,
        requestedCodes
      );

      if (!targetSource || targetSource.engine === 'local_ledger') {
        setData({
          ...localLedgerPayload,
          source: targetSource?.label || localLedgerPayload.source,
          sourceUrl: targetSource?.url || '',
        });
        setIsOfflineFallback(true);
        setError(null);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const engineKey = targetSource.engine;
      const cached = loadCachedFx(engineKey);
      const localFallback =
        cached && cached.items.length > 0 ? cached : localLedgerPayload;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setData(localFallback);
        setIsOfflineFallback(true);
        setError(null);
        setLoading(false);
        setRefreshing(false);
        return;
      }
      if (!force && workerBackoffRef.current) {
        return;
      }

      try {
        setLoading(true);
        if (force) setRefreshing(true);
        setError(null);
        const hasBackend = await detectOptionalBackendServer();
        if (!hasBackend) {
          workerBackoffRef.current = true;
          setData(localFallback);
          setIsOfflineFallback(true);
          return;
        }
        const params = new URLSearchParams({
          source: engineKey,
          codes: requestedCodes.join(','),
        });
        if (force) params.set('refresh', '1');
        const res = await fetch(`/api/live-fx?${params.toString()}`, {
          method: 'GET',
          cache: force ? 'no-store' : 'default',
        });
        if (!isJsonHttpResponse(res)) {
          throw new Error('پاسخ منبع نرخ ارز معتبر نیست.');
        }
        const json = (await res.json()) as LiveFxResponse & { error?: string };
        if (!res.ok) {
          throw new Error(json.error || 'دریافت نرخ از منبع انتخاب‌شده ناموفق بود.');
        }
        if (Array.isArray(json.items) && json.items.length > 0) {
          workerBackoffRef.current = false;
          const branded: LiveFxResponse = {
            ...json,
            source: targetSource.label || json.source,
            sourceUrl: targetSource.url || json.sourceUrl,
          };
          setData(saveCachedFx(branded, engineKey));
          setIsOfflineFallback(false);
        } else {
          setData(localFallback);
          setIsOfflineFallback(true);
        }
      } catch (caught) {
        workerBackoffRef.current = true;
        setData(localFallback);
        setIsOfflineFallback(true);
        setError(
          caught instanceof Error
            ? caught.message
            : 'دریافت نرخ از منبع انتخاب‌شده ناموفق بود.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeSourceDef, currencies, exchangeRates, unitCodes]
  );

  const handleSourceChange = (nextId: string) => {
    setSourceId(nextId);
    workerBackoffRef.current = false;
    setError(null);
    try {
      localStorage.setItem(FX_SOURCE_STORAGE_KEY, nextId);
    } catch {
      // ignore storage errors
    }
    const targetDef = sources.find((s) => s.id === nextId) || null;
    if (targetDef) {
      const cached = loadCachedFx(targetDef.engine);
      const local = buildLocalFxResponseFromRates(exchangeRates, currencies, unitCodes);
      setData(cached || (local.items.length > 0 ? local : null));
      setIsOfflineFallback(true);
      void fetchRates(true, targetDef, unitCodes);
    } else {
      setData(null);
    }
  };

  useEffect(() => {
    void fetchRates(false, activeSourceDef, unitCodes);
    const onOnline = () => {
      workerBackoffRef.current = false;
      void fetchRates(false, activeSourceDef, unitCodes);
    };
    window.addEventListener('online', onOnline);
    const timer = window.setInterval(() => {
      void fetchRates(false, activeSourceDef, unitCodes);
    }, 180_000);
    return () => {
      window.removeEventListener('online', onOnline);
      window.clearInterval(timer);
    };
  }, [fetchRates, activeSourceDef, unitCodes]);

  // Merge API/cached prices with local ledger rates for any custom units not in API payload
  const displayedItems = useMemo(() => {
    const localLedger = buildLocalFxResponseFromRates(
      exchangeRates,
      currencies,
      unitCodes
    );
    const remoteMap = new Map<string, LiveFxItem>();
    for (const item of data?.items || []) {
      remoteMap.set(item.code.toUpperCase(), item);
    }
    const localMap = new Map<string, LiveFxItem>();
    for (const item of localLedger.items) {
      localMap.set(item.code.toUpperCase(), item);
    }

    return currencyUnits.map((pref) => {
      const code = pref.code.toUpperCase();
      const matched = remoteMap.get(code) || localMap.get(code);
      if (matched) {
        return {
          ...matched,
          name: pref.name || matched.name,
          symbol: pref.symbol || matched.symbol,
          hasLivePrice: true,
        };
      }
      return {
        code,
        name: pref.name,
        symbol: pref.symbol,
        priceIrr: 0,
        changeIrr: 0,
        changePercent: 0,
        direction: 'flat' as const,
        updatedTime: '',
        hasLivePrice: false,
      };
    });
  }, [currencyUnits, currencies, data?.items, exchangeRates, unitCodes]);

  const handleToggleCurrencyUnit = (unitDef: FxCurrencyUnitPref) => {
    const code = unitDef.code.toUpperCase();
    const exists = currencyUnits.some((u) => u.code === code);
    const next = exists
      ? currencyUnits.filter((u) => u.code !== code)
      : [...currencyUnits, unitDef];
    setCurrencyUnits(next);
    saveFxUnits(next);
    if (!exists) {
      void fetchRates(true, activeSourceDef, next.map((u) => u.code));
    }
  };

  const handleMoveUnitStep = (code: string, dir: 'prev' | 'next') => {
    const idx = currencyUnits.findIndex((u) => u.code === code);
    if (idx === -1) return;
    const targetIdx = dir === 'prev' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= currencyUnits.length) return;
    const next = [...currencyUnits];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    setCurrencyUnits(next);
    saveFxUnits(next);
  };

  const handleResetDefaultUnits = () => {
    const def = createDefaultUnits();
    setCurrencyUnits(def);
    saveFxUnits(def);
    void fetchRates(true, activeSourceDef, def.map((u) => u.code));
    showToast('واحدهای ارز کارت به ۴ ارز پیش‌فرض بازگردانی شد.');
  };

  const handleAddCustomUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = newUnitCode
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 10);
    if (cleanCode.length < 2 || cleanCode === 'IRR') {
      showToast('لطفاً کد استاندارد ۲ تا ۱۰ حرفی ارز (مثلاً GBP، TRY یا BHD) وارد کنید.', 'warning');
      return;
    }
    const builtin = FX_BUILTIN_CURRENCY_META[cleanCode];
    const cleanName = (newUnitName.trim() || builtin?.name || cleanCode).slice(0, 60);
    const cleanSymbol = (newUnitSymbol.trim() || builtin?.symbol || cleanCode).slice(0, 12);
    const rateNum = Number(newUnitInitialRate.replace(/,/g, '').trim());

    if (!currencyUnits.some((u) => u.code === cleanCode)) {
      const next = [...currencyUnits, { code: cleanCode, name: cleanName, symbol: cleanSymbol }];
      setCurrencyUnits(next);
      saveFxUnits(next);
      void fetchRates(true, activeSourceDef, next.map((u) => u.code));
    }

    if (Number.isFinite(rateNum) && rateNum > 0) {
      const alreadyDefined = currencies.some((c) => c.code.toUpperCase() === cleanCode);
      if (!alreadyDefined) {
        await addCurrency({
          code: cleanCode,
          name: cleanName,
          symbol: cleanSymbol,
          decimalPlaces: 2,
          defaultRateToIrr: Math.round(rateNum),
          active: true,
        });
      } else {
        await upsertExchangeRate({
          currencyCode: cleanCode,
          date: getTodayShamsi(),
          rateToIrr: Math.round(rateNum),
          rateType: 'market',
          notes: 'ثبت مستقیم از کارت ارز داشبورد',
        });
      }
    }

    setNewUnitCode('');
    setNewUnitName('');
    setNewUnitSymbol('');
    setNewUnitInitialRate('');
    showToast(`واحد ارز «${cleanName} (${cleanCode})» به تابلوی داشبورد اضافه شد.`, 'success');
  };

  const handleAddCustomSource = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = newSourceLabel.trim().slice(0, 80);
    if (!cleanLabel) {
      showToast('نام منبع نرخ ارز را وارد کنید.', 'warning');
      return;
    }
    const cleanUrl = newSourceUrl.trim();
    if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
      showToast('آدرس مرجع منبع باید با https:// یا http:// شروع شود.', 'warning');
      return;
    }
    const newId = `custom_${Date.now().toString(36)}`;
    const created: FxSourceDefinition = {
      id: newId,
      label: cleanLabel,
      subtitle: newSourceSubtitle.trim().slice(0, 100) || ENGINE_LABELS[newSourceEngine],
      url: cleanUrl || undefined,
      engine: newSourceEngine,
      builtIn: false,
    };
    const nextSources = [...sources, created];
    setSources(nextSources);
    saveFxSources(nextSources);
    setSourceId(newId);
    try {
      localStorage.setItem(FX_SOURCE_STORAGE_KEY, newId);
    } catch {
      // ignore
    }
    setNewSourceLabel('');
    setNewSourceSubtitle('');
    setNewSourceUrl('');
    void fetchRates(true, created, unitCodes);
    showToast(`منبع نرخ «${cleanLabel}» اضافه و فعال شد.`, 'success');
  };

  const handleDeleteSource = (targetId: string) => {
    const removed = sources.find((s) => s.id === targetId);
    const nextSources = sources.filter((s) => s.id !== targetId);
    setSources(nextSources);
    saveFxSources(nextSources);
    if (sourceId === targetId) {
      const nextActive = nextSources[0] || null;
      const nextActiveId = nextActive?.id || '';
      setSourceId(nextActiveId);
      try {
        localStorage.setItem(FX_SOURCE_STORAGE_KEY, nextActiveId);
      } catch {
        // ignore
      }
      if (nextActive) {
        void fetchRates(true, nextActive, unitCodes);
      } else {
        setData(buildLocalFxResponseFromRates(exchangeRates, currencies, unitCodes));
      }
    }
    if (removed) {
      showToast(`منبع «${removed.label}» حذف شد.`);
    }
  };

  const handleResetDefaultSources = () => {
    const def = DEFAULT_FX_SOURCES.map((s) => ({ ...s }));
    setSources(def);
    saveFxSources(def);
    setSourceId('chand_app');
    try {
      localStorage.setItem(FX_SOURCE_STORAGE_KEY, 'chand_app');
    } catch {
      // ignore
    }
    void fetchRates(true, def[0], unitCodes);
    showToast('منابع پیش‌فرض نرخ ارز بازگردانی شدند.');
  };

  const pricedItems = useMemo(
    () => displayedItems.filter((it) => it.hasLivePrice && it.priceIrr > 0),
    [displayedItems]
  );

  const handleApplyToSystem = async () => {
    if (pricedItems.length === 0) return;
    setSyncingToErp(true);
    try {
      const today = getTodayShamsi();
      for (const item of pricedItems) {
        await upsertExchangeRate({
          currencyCode: item.code,
          date: today,
          rateToIrr: item.priceIrr,
          rateType: 'market',
          notes: `همگام‌سازی خودکار از ${activeSourceDef?.label || data?.source || 'تابلوی زنده'}`,
        });
      }
      logActivity(
        'ارز و نرخ روز',
        'همگام‌سازی نرخ‌های زنده ارز در سیستم',
        `نرخ ${pricedItems.map((i) => i.name).join('، ')} در تاریخ ${today} ذخیره شد.`
      );
      showToast(`نرخ لحظه‌ای ${toPersianDigits(pricedItems.length)} ارز در تابلوی نرخ روز سیستم ثبت شد.`);
    } finally {
      setSyncingToErp(false);
    }
  };

  // Catalog of selectable currencies (17 built-in + any extra user currencies in accounting)
  const availableCurrencyCatalog = useMemo<FxCurrencyUnitPref[]>(() => {
    const map = new Map<string, FxCurrencyUnitPref>();
    for (const [code, meta] of Object.entries(FX_BUILTIN_CURRENCY_META)) {
      map.set(code, { code, name: meta.name, symbol: meta.symbol });
    }
    for (const c of currencies) {
      if (c.isBase || !c.code || c.code.toUpperCase() === 'IRR') continue;
      const code = c.code.toUpperCase();
      if (!map.has(code)) {
        map.set(code, { code, name: c.name, symbol: c.symbol });
      }
    }
    return Array.from(map.values());
  }, [currencies]);

  const unit = profile.currencyUnit;
  const canApplyToSystem = pricedItems.length > 0 && !isOfflineFallback && !data?.stale;
  const fetchedTimeLabel = data?.fetchedAt
    ? new Date(data.fetchedAt).toLocaleTimeString('fa-IR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '';

  const gridColsClass =
    displayedItems.length <= 1
      ? 'grid-cols-1'
      : displayedItems.length === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : displayedItems.length === 3
          ? 'grid-cols-1 sm:grid-cols-3'
          : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';

  if (compact && tickerOnly && !compactExpanded) {
    return (
      <section aria-label="نوار نرخ زنده بازار ارز و طلا" className={`stitch-mobile-fx-ticker glass-panel rounded-full px-2.5 py-2 min-w-0 ${toneClassName}`}>
        <div className="flex items-center gap-2 min-w-0 overflow-x-auto no-scrollbar">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-400/25 px-2 py-1 text-[9px] font-bold text-emerald-600 dark:text-emerald-300 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            زنده
          </span>
          {displayedItems.slice(0, 4).map((item) => (
            <div key={item.code} className="flex items-center gap-1.5 shrink-0 px-1.5">
              <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400">{item.code}</span>
              <span className="text-[9px] font-extrabold tabular-nums text-slate-800 dark:text-slate-100">
                {item.hasLivePrice && item.priceIrr > 0 ? formatMoney(item.priceIrr, unit) : '—'}
              </span>
              {item.hasLivePrice && (
                <span className={`text-[8px] font-bold tabular-nums ${item.direction === 'up' ? 'text-emerald-600 dark:text-emerald-300' : item.direction === 'down' ? 'text-rose-600 dark:text-rose-300' : 'text-slate-500'}`}>
                  {item.changePercent > 0 ? '+' : ''}{toPersianDigits(item.changePercent.toFixed(1))}٪
                </span>
              )}
            </div>
          ))}
          <button type="button" onClick={() => setCompactExpanded(true)} aria-label="مدیریت منابع نرخ زنده" className="w-7 h-7 rounded-full stitch-glass-btn inline-flex items-center justify-center shrink-0">
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>
    );
  }

  if (compact && !compactExpanded) {
    return (
      <section
        aria-label="نرخ زنده بازار ارز و طلا"
        className={`stitch-mobile-fx glass-panel rounded-[22px] p-3 flex flex-col gap-2.5 ${toneClassName}`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-400/25 px-2 py-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-300 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              زنده
            </span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              {isOfflineFallback ? 'آخرین نرخ ذخیره‌شده / دفتر محلی' : activeSourceDef?.label || customTitle || 'نرخ بازار'}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span className="text-[9px] text-slate-500 dark:text-slate-400 tabular-nums">
              {fetchedTimeLabel ? toPersianDigits(fetchedTimeLabel) : ''}
            </span>
            <button type="button" onClick={() => setCompactExpanded(true)} aria-label="مدیریت منابع نرخ زنده" className="w-7 h-7 rounded-lg stitch-glass-btn inline-flex items-center justify-center">
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => onNavigate('currencies', 'rates', 'tr-fx-reval')} aria-label="مدیریت ارزها" className="h-7 px-2 rounded-lg stitch-glass-btn text-[9px] font-bold">
              ارزها
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {displayedItems.slice(0, 4).map((item) => (
            <div key={item.code} className="flex items-center gap-1.5 shrink-0 rounded-full bg-slate-100/80 dark:bg-slate-950/45 border border-slate-200/70 dark:border-white/10 px-2.5 py-1.5">
              <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400">{item.code}</span>
              <span className="text-[10px] font-extrabold tabular-nums text-slate-800 dark:text-slate-100">
                {item.hasLivePrice && item.priceIrr > 0 ? formatMoney(item.priceIrr, unit) : '—'}
              </span>
              {item.hasLivePrice && (
                <span className={`text-[9px] font-bold tabular-nums ${item.direction === 'up' ? 'text-emerald-600 dark:text-emerald-300' : item.direction === 'down' ? 'text-rose-600 dark:text-rose-300' : 'text-slate-500'}`}>
                  {item.changePercent > 0 ? '+' : ''}{toPersianDigits(item.changePercent.toFixed(2))}٪
                </span>
              )}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          {displayedItems.slice(0, 2).map((item) => (
            <div key={item.code} className="glass-subcard rounded-[18px] border border-slate-200/70 dark:border-white/10 p-2.5 min-w-0">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-extrabold text-slate-700 dark:text-slate-200 truncate">{item.name}</span>
                <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 shrink-0">{item.code}</span>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-1">
                <span className="text-sm font-black tabular-nums text-slate-900 dark:text-white truncate">
                  {item.hasLivePrice && item.priceIrr > 0 ? formatMoney(item.priceIrr, unit) : 'نرخ ثبت‌نشده'}
                </span>
                {item.hasLivePrice && (
                  <span className={`text-[9px] font-bold tabular-nums shrink-0 ${item.direction === 'up' ? 'text-emerald-600 dark:text-emerald-300' : item.direction === 'down' ? 'text-rose-600 dark:text-rose-300' : 'text-slate-500'}`}>
                    {item.changePercent > 0 ? '+' : ''}{toPersianDigits(item.changePercent.toFixed(2))}٪
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>

      </section>
    );
  }

  return (
    <section
      aria-label="تابلوی زنده قیمت روز ارز"
      className={`h-full glass-panel rounded-[26px] p-4 sm:p-5 flex flex-col justify-between gap-3 ${toneClassName}`}
    >
      {/* Header & Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-3.5 border-b border-slate-200/75 dark:border-white/[0.08]">
        <div className="flex items-start gap-2 min-w-0">
          {dragControls}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                {customTitle || 'قیمت لحظه‌ای ارزهای تجاری'}
              </h2>
              {activeSourceDef && (
                <>
                  <span className="text-xs text-slate-400 dark:text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  {activeSourceDef.url || data?.sourceUrl ? (
                    <a
                      href={activeSourceDef.url || data?.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                    >
                      <span>منبع: {activeSourceDef.label}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  ) : (
                    <span className="text-xs font-medium text-teal-700 dark:text-teal-400">
                      منبع: {activeSourceDef.label}
                    </span>
                  )}
                </>
              )}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-2 tabular-nums">
              <span>{toPersianDigits(currencyUnits.length)} واحد ارزی فعال</span>
              {error && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-amber-700 dark:text-amber-400">{error}</span>
                </>
              )}
              {isOfflineFallback && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-amber-700 dark:text-amber-400">
                    نرخ دفتر محلی / آخرین نرخ ذخیره{data?.savedShamsiDate ? ` (${toPersianDigits(data.savedShamsiDate)})` : ''}
                  </span>
                </>
              )}
              {fetchedTimeLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-code">بروزرسانی: {fetchedTimeLabel}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300 hidden sm:inline">
              منبع:
            </span>
            <div className="w-44 sm:w-48" aria-label="انتخاب منبع نرخ ارز">
              <SearchableSelect
                value={sourceId}
                onChange={handleSourceChange}
                title="انتخاب منبع نرخ ارز"
                searchPlaceholder="جستجوی منبع نرخ..."
                options={sources.map((s) => ({
                  value: s.id,
                  label: s.label,
                  subtitle: s.subtitle || ENGINE_LABELS[s.engine],
                }))}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowUnitsManager((p) => !p);
              setShowSourcesManager(false);
            }}
            aria-expanded={showUnitsManager}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
              showUnitsManager
                ? 'bg-[#00668A] dark:bg-sky-400 border-[#00668A] dark:border-sky-400 text-white dark:text-[#00354A]'
                : 'stitch-glass-btn text-slate-700 dark:text-slate-200'
            }`}
          >
            <Coins className="w-3.5 h-3.5 shrink-0" />
            <span>واحدهای ارز ({toPersianDigits(currencyUnits.length)})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowSourcesManager((p) => !p);
              setShowUnitsManager(false);
            }}
            aria-expanded={showSourcesManager}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
              showSourcesManager
                ? 'bg-[#00668A] dark:bg-sky-400 border-[#00668A] dark:border-sky-400 text-white dark:text-[#00354A]'
                : 'stitch-glass-btn text-slate-700 dark:text-slate-200'
            }`}
          >
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span>منابع نرخ ({toPersianDigits(sources.length)})</span>
          </button>

          <button
            type="button"
            onClick={handleApplyToSystem}
            disabled={syncingToErp || !canApplyToSystem}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-45 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{syncingToErp ? 'در حال ثبت...' : 'اعمال در سیستم'}</span>
          </button>

          <button
            type="button"
            onClick={() => fetchRates(true, activeSourceDef, unitCodes)}
            disabled={refreshing || !activeSourceDef}
            className="stitch-glass-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${refreshing ? 'animate-spin' : ''}`} />
            <span>بروزرسانی</span>
          </button>

          {onCustomizeCard && (
            <button
              type="button"
              onClick={onCustomizeCard}
              title="تنظیمات نمایش کارت نرخ ارز"
              className="hidden sm:inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>تنظیم کارت</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigate('currencies', 'rates', 'tr-fx-reval')}
            className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline px-1 whitespace-nowrap cursor-pointer"
          >
            مدیریت ارزها
          </button>
          {compact && (
            <button type="button" onClick={() => setCompactExpanded(false)} className="text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline px-1 whitespace-nowrap cursor-pointer">
              نمایش فشرده
            </button>
          )}
        </div>
      </div>

      {/* Inline Currency Units Editor (Add / Remove / Reorder / Custom Currency) */}
      {showUnitsManager && (
        <div className="glass-subcard rounded-2xl border border-cyan-300/35 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                مدیریت واحدهای ارزی کارت داشبورد
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                روی هر ارز کلیک کنید تا به تابلو اضافه یا از آن حذف شود، یا یک واحد ارزی جدید تعریف کنید.
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleResetDefaultUnits}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-400 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>بازگردانی ۴ ارز پیش‌فرض</span>
              </button>
              <button
                type="button"
                onClick={() => setShowUnitsManager(false)}
                aria-label="بستن مدیریت واحدهای ارز"
                className="h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Active selected units order + remove */}
          {currencyUnits.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                ارزهای فعال در تابلو (به ترتیب نمایش):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {currencyUnits.map((u, idx) => (
                  <div
                    key={u.code}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-xs"
                  >
                    <span className="font-bold text-indigo-900 dark:text-indigo-200">
                      {u.name}
                    </span>
                    <span className="font-code text-[10px] text-indigo-600 dark:text-indigo-400">
                      {u.code}
                    </span>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveUnitStep(u.code, 'prev')}
                      title="انتقال به راست"
                      className="px-1 text-[10px] text-slate-500 hover:text-indigo-600 disabled:opacity-30 cursor-pointer"
                    >
                      →
                    </button>
                    <button
                      type="button"
                      disabled={idx === currencyUnits.length - 1}
                      onClick={() => handleMoveUnitStep(u.code, 'next')}
                      title="انتقال به چپ"
                      className="px-1 text-[10px] text-slate-500 hover:text-indigo-600 disabled:opacity-30 cursor-pointer"
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleCurrencyUnit(u)}
                      aria-label={`حذف ${u.name}`}
                      className="text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/60 rounded p-0.5 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Preset Catalog Quick Toggle */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              افزودن یا حذف سریع از فهرست ارزهای استاندارد:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {availableCurrencyCatalog.map((item) => {
                const active = currencyUnits.some((u) => u.code === item.code);
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => handleToggleCurrencyUnit(item)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                    }`}
                  >
                    <span>{item.name}</span>
                    <span className="font-code opacity-80">({item.code})</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Add Custom Unit Form */}
          <form
            onSubmit={handleAddCustomUnit}
            className="pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-5 gap-2 items-end"
          >
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                کد ارز (انگلیسی)
              </label>
              <input
                type="text"
                value={newUnitCode}
                onChange={(e) => setNewUnitCode(e.target.value.toUpperCase())}
                placeholder="مثلاً BHD"
                maxLength={10}
                dir="ltr"
                className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-code text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/35"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                نام ارز
              </label>
              <input
                type="text"
                value={newUnitName}
                onChange={(e) => setNewUnitName(e.target.value)}
                placeholder="مثلاً دینار بحرین"
                maxLength={60}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/35"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                نماد
              </label>
              <input
                type="text"
                value={newUnitSymbol}
                onChange={(e) => setNewUnitSymbol(e.target.value)}
                placeholder="BD"
                maxLength={12}
                dir="ltr"
                className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-code text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/35"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                نرخ پایه به ریال (اختیاری)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={newUnitInitialRate}
                onChange={(e) => setNewUnitInitialRate(e.target.value)}
                placeholder="مثلاً 2350000"
                dir="ltr"
                className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-code text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/35"
              />
            </div>
            <button
              type="submit"
              className="h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>افزودن واحد</span>
            </button>
          </form>
        </div>
      )}

      {/* Inline FX Sources Editor (Add / Delete Sources) */}
      {showSourcesManager && (
        <div className="glass-subcard rounded-2xl border border-cyan-300/35 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                مدیریت منابع دریافت نرخ ارز
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                منابع دلخواه خود را اضافه کنید یا منابع غیرضروری را از فهرست حذف کنید.
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleResetDefaultSources}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-teal-500 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>بازگردانی منابع پیش‌فرض</span>
              </button>
              <button
                type="button"
                onClick={() => setShowSourcesManager(false)}
                aria-label="بستن مدیریت منابع نرخ"
                className="h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {sources.length === 0 ? (
            <div className="py-3 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
              همه منابع حذف شده‌اند. منبع جدید اضافه کنید یا منابع پیش‌فرض را بازگردانی کنید.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {sources.map((src) => {
                const isActive = src.id === activeSourceDef?.id;
                return (
                  <div
                    key={src.id}
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                      isActive
                        ? 'bg-teal-50/80 dark:bg-teal-950/35 border-teal-300 dark:border-teal-700'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSourceChange(src.id)}
                      className="min-w-0 flex-1 text-right cursor-pointer"
                    >
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {src.label}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {ENGINE_LABELS[src.engine]}
                        {src.subtitle ? ` · ${src.subtitle}` : ''}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSource(src.id)}
                      aria-label={`حذف منبع ${src.label}`}
                      title={`حذف منبع ${src.label}`}
                      className="h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-300 inline-flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Add Custom Source Form */}
          <form
            onSubmit={handleAddCustomSource}
            className="pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-5 gap-2 items-end"
          >
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                نام منبع جدید
              </label>
              <input
                type="text"
                value={newSourceLabel}
                onChange={(e) => setNewSourceLabel(e.target.value)}
                placeholder="مثلاً نرخ صرافی اختصاصی"
                maxLength={80}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/35"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                موتور دریافت نرخ
              </label>
              <select
                value={newSourceEngine}
                onChange={(e) => setNewSourceEngine(e.target.value as FxSourceEngine)}
                aria-label="موتور دریافت نرخ"
                className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/35"
              >
                <option value="tgju">TGJU (شبکه طلا و ارز)</option>
                <option value="alanchand">AlanChand (الان چند)</option>
                <option value="chand_app">Chand.app</option>
                <option value="chand">Chand (چند دات‌کام)</option>
                <option value="netarz">نِت‌اَرز</option>
                <option value="local_ledger">دفتر نرخ محلی دستگاه</option>
              </select>
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                آدرس مرجع (اختیاری)
              </label>
              <input
                type="url"
                value={newSourceUrl}
                onChange={(e) => setNewSourceUrl(e.target.value)}
                placeholder="https://..."
                dir="ltr"
                className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-code text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/35"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                توضیح کوتاه (اختیاری)
              </label>
              <input
                type="text"
                value={newSourceSubtitle}
                onChange={(e) => setNewSourceSubtitle(e.target.value)}
                placeholder="نرخ توافقی / بازار آزاد"
                maxLength={100}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/35"
              />
            </div>
            <button
              type="submit"
              className="h-8 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>افزودن منبع</span>
            </button>
          </form>
        </div>
      )}

      {/* Currency Rates Grid */}
      {loading && !data ? (
        <div className={`grid ${gridColsClass} gap-3 pt-2`}>
          {(currencyUnits.length > 0 ? currencyUnits : createDefaultUnits()).map((c) => (
            <div
              key={c.code}
              className="h-20 rounded-xl apex-shimmer"
            />
          ))}
        </div>
      ) : displayedItems.length === 0 ? (
        <div className="py-6 text-center space-y-2 text-xs text-slate-500 dark:text-slate-400">
          <p>هیچ واحد ارزی برای نمایش در کارت انتخاب نشده است.</p>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setShowUnitsManager(true)}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
            >
              انتخاب واحدهای ارز
            </button>
            <button
              type="button"
              onClick={handleResetDefaultUnits}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
            >
              بازگردانی پیش‌فرض
            </button>
          </div>
        </div>
      ) : (
        <div
          className={`grid ${gridColsClass} gap-3 pt-1 transition-all duration-700 ${
            isPulsing ? 'ring-2 ring-teal-500/40 rounded-xl bg-teal-50/15 dark:bg-teal-950/15 p-1.5' : ''
          }`}
        >
          {displayedItems.map((item) => {
            const isUp = item.direction === 'up';
            const isDown = item.direction === 'down';
            const sparklineValues =
              item.priceIrr > 0
                ? [
                    item.priceIrr * (1 - (item.changePercent / 100) * 0.8),
                    item.priceIrr * (1 - (item.changePercent / 100) * 0.6),
                    item.priceIrr * (1 - (item.changePercent / 100) * 0.4),
                    item.priceIrr * (1 - (item.changePercent / 100) * 0.25),
                    item.priceIrr * (1 - (item.changePercent / 100) * 0.1),
                    item.priceIrr * (1 - (item.changePercent / 100) * 0.03),
                    item.priceIrr,
                  ]
                : [10, 10, 10, 10, 10];
            return (
              <div
                key={item.code}
                className="glass-subcard rounded-xl border border-slate-200/80 dark:border-white/[0.11] p-3 flex flex-col justify-between"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                    {item.name}
                  </span>
                  <div className="inline-flex items-center gap-1 shrink-0">
                    <span className="font-code text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      {item.code} ({item.symbol})
                    </span>
                    {showUnitsManager && (
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleCurrencyUnit({
                            code: item.code,
                            name: item.name,
                            symbol: item.symbol,
                          })
                        }
                        aria-label={`حذف ${item.name} از تابلو`}
                        className="text-rose-500 hover:text-rose-700 p-0.5 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-2 flex items-baseline justify-between gap-2">
                  {item.hasLivePrice && item.priceIrr > 0 ? (
                    <>
                      <span className="text-base sm:text-lg font-extrabold font-code tabular-nums text-slate-900 dark:text-white">
                        {formatMoney(item.priceIrr, unit)}
                      </span>
                      <span
                        className={`inline-flex items-center gap-0.5 text-[11px] font-code tabular-nums font-semibold ${
                          isUp
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : isDown
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-slate-500'
                        }`}
                      >
                        {isUp && <ArrowUpRight className="w-3.5 h-3.5" />}
                        {isDown && <ArrowDownRight className="w-3.5 h-3.5" />}
                        <span>
                          {item.changePercent > 0 ? '+' : ''}
                          {toPersianDigits(item.changePercent.toFixed(2))}٪
                        </span>
                      </span>
                    </>
                  ) : (
                    <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                      نرخ ثبت‌نشده (دکمه بروزرسانی یا مدیریت ارزها)
                    </span>
                  )}
                </div>

                <div className="mt-2 flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/60 dark:border-slate-800/80">
                  <InlineSparkline values={sparklineValues} width={88} height={24} />
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 font-code tabular-nums text-left">
                    {item.updatedTime ? toPersianDigits(item.updatedTime) : 'روند اخیر'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
});
