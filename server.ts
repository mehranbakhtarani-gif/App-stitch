import 'dotenv/config';
import http from 'http';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

export type BindOutcome =
  | { status: 'listening' }
  | { status: 'already_healthy' }
  | { status: 'port_in_use'; error: NodeJS.ErrnoException };

export async function isExistingAppHealthyOnPort(
  port: number,
  expectedService = 'holoo-apex-corporate-erp',
  timeoutMs = 1500
): Promise<boolean> {
  try {
    const resp = await fetch(`http://127.0.0.1:${port}/api/health`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!resp.ok) return false;
    const data = (await resp.json()) as { status?: unknown; service?: unknown };
    return data?.status === 'ok' && data?.service === expectedService;
  } catch {
    return false;
  }
}

export async function bindHttpServerWithRetry(
  httpServer: http.Server,
  port: number,
  host = '0.0.0.0',
  options?: {
    retryDelaysMs?: number[];
    checkHealth?: (port: number) => Promise<boolean>;
  }
): Promise<BindOutcome> {
  const retryDelaysMs = options?.retryDelaysMs ?? [250, 450, 700, 1000, 1400];
  const checkHealth = options?.checkHealth ?? ((p: number) => isExistingAppHealthyOnPort(p));

  const tryListenOnce = () =>
    new Promise<{ ok: true } | { ok: false; error: NodeJS.ErrnoException }>((resolve) => {
      const onError = (err: NodeJS.ErrnoException) => {
        httpServer.off('listening', onListening);
        resolve({ ok: false, error: err });
      };
      const onListening = () => {
        httpServer.off('error', onError);
        resolve({ ok: true });
      };
      httpServer.once('error', onError);
      httpServer.once('listening', onListening);
      try {
        httpServer.listen(port, host);
      } catch (err) {
        httpServer.off('error', onError);
        httpServer.off('listening', onListening);
        resolve({ ok: false, error: err as NodeJS.ErrnoException });
      }
    });

  for (let attempt = 0; attempt <= retryDelaysMs.length; attempt++) {
    const result = await tryListenOnce();
    if (result.ok) {
      return { status: 'listening' };
    }
    if (result.error?.code !== 'EADDRINUSE') {
      throw result.error;
    }
    if (attempt < retryDelaysMs.length) {
      await new Promise((r) => setTimeout(r, retryDelaysMs[attempt]));
      continue;
    }
    if (await checkHealth(port)) {
      return { status: 'already_healthy' };
    }
    return { status: 'port_in_use', error: result.error };
  }

  return {
    status: 'port_in_use',
    error: Object.assign(new Error(`Port ${port} is already in use`), { code: 'EADDRINUSE' }),
  };
}

function hasValidCsrfGuard(req: Request): boolean {
  const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'same-site' && secFetchSite !== 'none') {
    return false;
  }
  const requestedWith = String(req.headers['x-requested-with'] || '');
  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (requestedWith === 'XMLHttpRequest' || contentType.includes('application/json')) {
    return true;
  }
  return false;
}

export async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline security headers (preserve iframe embed compatibility by omitting X-Frame-Options)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Lightweight sliding-window per-IP rate limiter for API routes
  const rateBuckets = new Map<string, { count: number; resetAt: number }>();
  const createRateLimiter = (maxPerMinute: number) => (req: Request, res: Response, next: express.NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
      if (rateBuckets.size > 5000) {
        for (const [k, v] of rateBuckets.entries()) {
          if (now > v.resetAt) rateBuckets.delete(k);
        }
      }
      next();
      return;
    }
    bucket.count += 1;
    if (bucket.count > maxPerMinute) {
      res.status(429).json({
        error: 'تعداد درخواست‌ها بیش از حد مجاز در دقیقه است. لطفاً کمی صبر کرده و دوباره تلاش کنید.',
      });
      return;
    }
    next();
  };

  app.use(express.json({ limit: '10mb' }));
  app.use('/api/ai', createRateLimiter(30));
  app.use('/api/live-fx', createRateLimiter(30));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'holoo-apex-corporate-erp',
      mode: 'offline_first_pwa',
      timestamp: new Date().toISOString(),
    });
  });

  // Live Tehran Free-Market FX Rate Proxy (synced with Chand / AlanChand & TGJU)
  interface LiveFxItem {
    code: string;
    name: string;
    symbol: string;
    priceIrr: number;
    buyIrr?: number;
    highIrr?: number;
    lowIrr?: number;
    changeIrr: number;
    changePercent: number;
    direction: 'up' | 'down' | 'flat';
    updatedTime: string;
  }

  interface LiveFxCache {
    fetchedAt: number;
    source: string;
    sourceUrl: string;
    items: LiveFxItem[];
  }

  const liveFxCacheBySource = new Map<string, LiveFxCache>();
  const inFlightFxBySource = new Map<string, Promise<LiveFxCache>>();
  const FX_CACHE_TTL_MS = 60_000;

  const parseNumericString = (raw: unknown): number => {
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    if (typeof raw !== 'string') return 0;
    const persian = '۰۱۲۳۴۵۶۷۸۹';
    const arabic = '٠١٢٣٤٥٦٧٨٩';
    let normalized = '';
    for (const ch of raw) {
      const pIdx = persian.indexOf(ch);
      if (pIdx !== -1) {
        normalized += String(pIdx);
      } else {
        const aIdx = arabic.indexOf(ch);
        normalized += aIdx !== -1 ? String(aIdx) : ch;
      }
    }
    const cleaned = normalized.replace(/[^0-9.-]/g, '');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : 0;
  };

  const FX_CURRENCY_SPECS: Array<{
    code: string;
    tgjuKey: string;
    alanchandSlug: string;
    name: string;
    symbol: string;
  }> = [
    { code: 'USD', tgjuKey: 'price_dollar_rl', alanchandSlug: 'usd', name: 'دلار آمریکا', symbol: '$' },
    { code: 'EUR', tgjuKey: 'price_eur', alanchandSlug: 'eur', name: 'یورو اروپا', symbol: '€' },
    { code: 'AED', tgjuKey: 'price_aed', alanchandSlug: 'aed', name: 'درهم امارات', symbol: 'د.إ' },
    { code: 'CNY', tgjuKey: 'price_cny', alanchandSlug: 'cny', name: 'یوان چین', symbol: '¥' },
    { code: 'GBP', tgjuKey: 'price_gbp', alanchandSlug: 'gbp', name: 'پوند انگلیس', symbol: '£' },
    { code: 'TRY', tgjuKey: 'price_try', alanchandSlug: 'try', name: 'لیر ترکیه', symbol: '₺' },
    { code: 'CHF', tgjuKey: 'price_chf', alanchandSlug: 'chf', name: 'فرانک سوئیس', symbol: 'Fr' },
    { code: 'CAD', tgjuKey: 'price_cad', alanchandSlug: 'cad', name: 'دلار کانادا', symbol: 'C$' },
    { code: 'AUD', tgjuKey: 'price_aud', alanchandSlug: 'aud', name: 'دلار استرالیا', symbol: 'A$' },
    { code: 'JPY', tgjuKey: 'price_jpy', alanchandSlug: 'jpy', name: 'ین ژاپن', symbol: '¥' },
    { code: 'IQD', tgjuKey: 'price_iqd', alanchandSlug: 'iqd', name: 'دینار عراق', symbol: 'ع.د' },
    { code: 'KWD', tgjuKey: 'price_kwd', alanchandSlug: 'kwd', name: 'دینار کویت', symbol: 'د.ك' },
    { code: 'QAR', tgjuKey: 'price_qar', alanchandSlug: 'qar', name: 'ریال قطر', symbol: 'ق.ر' },
    { code: 'SAR', tgjuKey: 'price_sar', alanchandSlug: 'sar', name: 'ریال عربستان', symbol: 'ر.س' },
    { code: 'OMR', tgjuKey: 'price_omr', alanchandSlug: 'omr', name: 'ریال عمان', symbol: 'ر.ع' },
    { code: 'RUB', tgjuKey: 'price_rub', alanchandSlug: 'rub', name: 'روبل روسیه', symbol: '₽' },
    { code: 'USDT', tgjuKey: 'crypto-tether-irr', alanchandSlug: 'usdt', name: 'تتر (USD Tether)', symbol: '₮' },
  ];

  const FX_SOURCE_META: Record<string, { label: string; url: string; engine: 'tgju' | 'alanchand' }> = {
    chand_app: { label: 'بازار آزاد تهران (همگام با chand.app)', url: 'https://chand.app/', engine: 'tgju' },
    tgju: { label: 'TGJU (شبکه اطلاع‌رسانی طلا و ارز)', url: 'https://www.tgju.org/', engine: 'tgju' },
    alanchand: { label: 'AlanChand (آلان چند)', url: 'https://alanchand.com/currencies-price', engine: 'alanchand' },
    nerkhara: { label: 'Nerkhara (نرخ آزاد)', url: 'https://chand.app/', engine: 'tgju' },
    chand: { label: 'Chand', url: 'https://chand.app/', engine: 'tgju' },
    netarz: { label: 'نِت‌اَرز (Netarz)', url: 'https://alanchand.com/currencies-price', engine: 'alanchand' },
  };

  async function fetchFromTgju(items: LiveFxItem[]): Promise<void> {
    const existing = new Set(items.map((i) => i.code));
    try {
      const tgjuResp = await fetch('https://call1.tgju.org/ajax.json', {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HolooApexERP/1.0)' },
        signal: AbortSignal.timeout(6000),
      });
      if (!tgjuResp.ok) return;
      const json = (await tgjuResp.json()) as {
        current?: Record<
          string,
          {
            p?: string;
            h?: string;
            l?: string;
            d?: string;
            dp?: number | string;
            dt?: string;
            t?: string;
            ts?: string;
          }
        >;
      };
      const cur = json?.current || {};
      for (const s of FX_CURRENCY_SPECS) {
        if (existing.has(s.code)) continue;
        const row = cur[s.tgjuKey];
        if (!row) continue;
        const priceIrr = Math.round(parseNumericString(row.p));
        if (priceIrr <= 0) continue;
        const highIrr = Math.round(parseNumericString(row.h)) || undefined;
        const lowIrr = Math.round(parseNumericString(row.l)) || undefined;
        const rawDelta = Math.round(parseNumericString(row.d));
        const dp = Math.abs(parseNumericString(row.dp));
        const dt = String(row.dt || '').toLowerCase();
        const direction: 'up' | 'down' | 'flat' =
          dt === 'high' ? 'up' : dt === 'low' ? 'down' : 'flat';
        const changeIrr = direction === 'down' ? -Math.abs(rawDelta) : Math.abs(rawDelta);

        items.push({
          code: s.code,
          name: s.name,
          symbol: s.symbol,
          priceIrr,
          highIrr,
          lowIrr,
          changeIrr,
          changePercent: direction === 'down' ? -dp : dp,
          direction,
          updatedTime: String(row.t || row.ts || ''),
        });
        existing.add(s.code);
      }
    } catch {
      // Ignore upstream failure so secondary provider can satisfy request
    }
  }

  async function fetchFromAlanChand(items: LiveFxItem[]): Promise<void> {
    const existing = new Set(items.map((i) => i.code));
    try {
      const acResp = await fetch('https://alanchand.com/currencies-price', {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HolooApexERP/1.0)' },
        signal: AbortSignal.timeout(6000),
      });
      if (!acResp.ok) return;
      const html = await acResp.text();
      for (const s of FX_CURRENCY_SPECS) {
        if (existing.has(s.code)) continue;
        const idx = html.indexOf(`currencies-price/${s.alanchandSlug}`);
        if (idx === -1) continue;
        const textChunk = html
          .slice(idx, idx + 700)
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ');
        const numMatch = textChunk.match(/([۰-۹0-9]{1,3}[,،][۰-۹0-9]{3})/);
        if (!numMatch) continue;
        const toman = parseNumericString(numMatch[1]);
        if (toman > 500) {
          items.push({
            code: s.code,
            name: s.name,
            symbol: s.symbol,
            priceIrr: Math.round(toman * 10),
            changeIrr: 0,
            changePercent: 0,
            direction: 'flat',
            updatedTime: new Date().toLocaleTimeString('fa-IR', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          });
          existing.add(s.code);
        }
      }
    } catch {
      // Ignore fallback failure
    }
  }

  async function fetchLiveFxRates(sourceId = 'chand_app'): Promise<LiveFxCache> {
    const meta = FX_SOURCE_META[sourceId] || FX_SOURCE_META.chand_app;
    const items: LiveFxItem[] = [];

    if (meta.engine === 'alanchand') {
      await fetchFromAlanChand(items);
      if (items.length < FX_CURRENCY_SPECS.length) {
        await fetchFromTgju(items);
      }
    } else {
      await fetchFromTgju(items);
      if (items.length < FX_CURRENCY_SPECS.length) {
        await fetchFromAlanChand(items);
      }
    }

    return {
      fetchedAt: Date.now(),
      source: meta.label,
      sourceUrl: meta.url,
      items,
    };
  }

  app.get('/api/live-fx', async (req: Request, res: Response) => {
    try {
      const rawSource = typeof req.query.source === 'string' ? req.query.source.trim().toLowerCase() : 'chand_app';
      const sourceKey = Object.prototype.hasOwnProperty.call(FX_SOURCE_META, rawSource)
        ? rawSource
        : 'chand_app';
      const forceRefresh = req.query.refresh === '1';
      const cached = liveFxCacheBySource.get(sourceKey);
      if (
        !forceRefresh &&
        cached &&
        cached.items.length > 0 &&
        Date.now() - cached.fetchedAt < FX_CACHE_TTL_MS
      ) {
        res.json({
          ...cached,
          cached: true,
        });
        return;
      }

      let pending = inFlightFxBySource.get(sourceKey);
      if (!pending) {
        pending = fetchLiveFxRates(sourceKey).finally(() => {
          inFlightFxBySource.delete(sourceKey);
        });
        inFlightFxBySource.set(sourceKey, pending);
      }
      const fresh = await pending;
      if (fresh.items.length > 0) {
        liveFxCacheBySource.set(sourceKey, fresh);
        res.json({ ...fresh, cached: false });
        return;
      }

      if (cached && cached.items.length > 0) {
        res.json({ ...cached, cached: true, stale: true });
        return;
      }

      res.status(502).json({
        error: 'امکان دریافت لحظه‌ای نرخ ارز از سرور منبع وجود ندارد.',
        items: [],
      });
    } catch {
      res.status(502).json({
        error: 'خطا در ارتباط با منبع نرخ لحظه‌ای ارز.',
        items: [],
      });
    }
  });

  // ---------------- LOCAL-ONLY AI POLICY ENDPOINTS ----------------
  // All AI features (Local-SLM copilot, offline document parser, smart Q&A)
  // execute 100% locally on-device with zero cloud egress or external API keys.
  app.post('/api/ai/vision-scan', (req: Request, res: Response) => {
    if (!hasValidCsrfGuard(req)) {
      res.status(403).json({ error: 'درخواست نامعتبر است (محافظ CSRF).' });
      return;
    }
    res.status(403).json({
      error: 'سیاست حریم خصوصی سرور روی حالت «۱۰۰٪ محلی بدون خروج داده» تنظیم شده است. لطفاً از موتور هوش مصنوعی بومی (آفلاین) استفاده کنید.',
      code: 'LOCAL_AI_ONLY_POLICY',
    });
  });

  app.post('/api/ai/copilot', (req: Request, res: Response) => {
    if (!hasValidCsrfGuard(req)) {
      res.status(403).json({ error: 'درخواست نامعتبر است (محافظ CSRF).' });
      return;
    }
    res.status(403).json({
      error: 'سیاست حریم خصوصی سرور روی حالت «۱۰۰٪ محلی» قفل است. لطفاً از موتور هوش مصنوعی بومی (آفلاین) استفاده کنید.',
      code: 'LOCAL_AI_ONLY_POLICY',
    });
  });

  app.post('/api/images/generate', (_req: Request, res: Response) => {
    res.status(410).json({
      error:
        'برای حفظ حریم خصوصی کامل و عملکرد کاملاً محلی، ارسال داده به سرویس‌های هوش مصنوعی ابری غیرفعال است.',
      mode: 'local_slm_only',
    });
  });

  const httpServer = http.createServer(app);
  let viteServer: { close: () => Promise<void> } | null = null;
  let isShuttingDown = false;

  const gracefulShutdown = async (signal: string) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    const forceExitTimer = setTimeout(() => {
      process.exit(0);
    }, 1000);
    forceExitTimer.unref?.();

    try {
      httpServer.closeAllConnections?.();
      await new Promise<void>((resolve) => {
        if (!httpServer.listening) {
          resolve();
          return;
        }
        httpServer.close(() => resolve());
      });
    } catch {
      // ignore close errors during shutdown
    }

    try {
      await viteServer?.close();
    } catch {
      // ignore Vite close errors during shutdown
    }

    console.log(`[server] Cleanly shut down on ${signal}.`);
    process.exit(0);
  };

  for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP'] as const) {
    process.once(sig, () => {
      void gracefulShutdown(sig);
    });
  }

  if (process.env.NODE_ENV !== 'production') {
    // Prevent Vite 8's @vite/client from opening a failing WebSocket to port 24678
    // behind Cloud Run's single-port proxy (including subpath bases like /Holo-11.29-/)
    // while keeping CSS injection & HMR stubs working.
    app.get(/^(\/.*)?\/@vite\/client$/, (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    // Ensure any previously registered dev Service Worker (dev-sw.js / sw.js)
    // immediately clears its caches and unregisters itself so preview refreshes
    // always reflect live files on disk.
    app.get(/^(\/.*)?\/(dev-sw\.js|sw\.js)$/, (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.send(`
self.addEventListener('install', () => {
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    } catch {}
    try {
      await self.registration.unregister();
    } catch {}
    try {
      const clients = await self.clients.matchAll({ type: 'window' });
      for (const client of clients) {
        client.navigate(client.url);
      }
    } catch {}
  })());
});
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    viteServer = vite;
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const staticMiddleware = express.static(distPath, {
      setHeaders: (res, filePath) => {
        if (
          filePath.endsWith('sw.js') ||
          filePath.endsWith('registerSW.js') ||
          filePath.endsWith('manifest.webmanifest')
        ) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        }
        if (filePath.endsWith('manifest.webmanifest')) {
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        }
      },
    });
    app.use('/Billion.co', staticMiddleware);
    app.use('/Billion-app', staticMiddleware);
    app.use('/Holo-11.29-', staticMiddleware);
    app.use(staticMiddleware);
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const bindOutcome = await bindHttpServerWithRetry(httpServer, PORT, '0.0.0.0');

  if (bindOutcome.status === 'listening') {
    httpServer.on('error', (err) => {
      console.error('[server] HTTP server runtime error:', err);
    });
    console.log(`Holoo Corporate Apex ERP running on http://0.0.0.0:${PORT}`);
    return;
  }

  try {
    await viteServer?.close();
  } catch {
    // ignore cleanup errors
  }

  if (bindOutcome.status === 'already_healthy') {
    console.log(
      `[server] Port ${PORT} is already served by an active Holoo Corporate Apex ERP instance.`
    );
    process.exit(0);
  }

  console.error(
    `[server] Failed to bind port ${PORT} (EADDRINUSE: address already in use on 0.0.0.0:${PORT}).`
  );
  process.exit(1);
}

const isEntrypoint =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isEntrypoint) {
  startServer().catch((err) => {
    console.error('[server] Fatal startup error:', err);
    process.exit(1);
  });
}
