import React, { useState } from 'react';
import { Button as GlisseButton, Glass, Modal } from 'glisse';
import { CheckCircle2, Download, Monitor, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { Z_LAYER } from '../lib/zIndex';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <GlisseButton
        type="button"
        variant="glass"
        size={compact ? 'sm' : 'md'}
        icon={<Download />}
        onClick={handleClick}
        title="نصب نسخه موبایل (PWA) و اپلیکیشن دسکتاپ"
      >
        {isInstallable ? 'نصب اپلیکیشن' : 'نسخه دسکتاپ و موبایل'}
      </GlisseButton>

      <Modal
        open={showGuide}
        onOpenChange={setShowGuide}
        title="نصب اپلیکیشن مستقل Billion.co (بدون آیکون مرورگر)"
        footer={
          <GlisseButton
            type="button"
            variant="filled"
            onClick={() => setShowGuide(false)}
          >
            متوجه شدم
          </GlisseButton>
        }
      >
        <div dir="rtl" className="space-y-3.5 text-sm text-slate-700 dark:text-slate-200 leading-relaxed text-right">
          <div className="p-3.5 rounded-2xl bg-white/55 dark:bg-white/[0.06] border border-white/60 dark:border-white/[0.10] space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <Smartphone className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <span>
                {isIOS
                  ? 'نصب روی آیفون و آیپد (Safari iOS)'
                  : isAndroid
                    ? 'نصب مثل اپلیکیشن واقعی روی اندروید (بدون آیکون کروم)'
                    : 'نصب روی گوشی موبایل (Android / iOS)'}
              </span>
            </div>
            {isIOS ? (
              <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">
                در مرورگر <strong>Safari</strong> دکمه <strong>Share</strong> را لمس کرده و گزینه <strong>Add to Home Screen</strong> را بزنید تا Billion.co با آیکون مستقل و تمام‌صفحه نصب شود.
              </p>
            ) : (
              <div className="space-y-1.5 text-xs leading-6 text-slate-600 dark:text-slate-300">
                <p>
                  ۱) لینک برنامه را مستقیماً در مرورگر <strong>Chrome</strong> باز کنید (نه داخل مرورگر داخلی تلگرام یا واتساپ).
                </p>
                <p>
                  ۲) از منوی سه‌نقطه کروم گزینه <strong>نصب برنامه (Install app)</strong> را بزنید — نه «ایجاد میانبر / Create shortcut».
                </p>
                <p>
                  ۳) اگر کروم به‌جای «نصب برنامه» فقط میانبر با آیکون کوچک کروم ساخت، سرویس WebAPK گوگل روی اینترنت فعلی در دسترس نبوده است؛ هنگام نصب فقط برای چند ثانیه فیلترشکن را روشن کنید و پس از نصب دوباره خاموش نمایید تا اپلیکیشن کاملاً مستقل و بدون نشان مرورگر نصب شود.
                </p>
              </div>
            )}
          </div>

          <div className="p-3.5 rounded-2xl bg-white/55 dark:bg-white/[0.06] border border-white/60 dark:border-white/[0.10] space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <Monitor className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <span>اپلیکیشن دسکتاپ (Windows / macOS / Linux)</span>
            </div>
            <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">
              در مرورگر Chrome یا Edge، روی آیکون <strong>نصب (Install)</strong> در نوار آدرس کلیک کنید یا از منوی مرورگر گزینه <strong>Save and share ← Install page as app</strong> را انتخاب نمایید تا آیکون مستقل Billion.co روی دسکتاپ ایجاد شود.
            </p>
          </div>
        </div>
      </Modal>
    </>
  );
};

export const PwaInstallPromptBanner: React.FC = () => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem('billion:pwa-install-banner-dismissed') === '1';
    } catch {
      return false;
    }
  });
  const [installing, setInstalling] = useState(false);

  if (!isInstallable || isInstalled || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem('billion:pwa-install-banner-dismissed', '1');
    } catch {
      // Ignore storage failures in restricted contexts.
    }
  };

  const handleInstall = async () => {
    if (installing) return;
    setInstalling(true);
    try {
      await install();
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div
      className={`fixed bottom-24 lg:bottom-4 right-3 left-3 sm:right-auto sm:left-4 sm:max-w-md ${Z_LAYER.statusBanner} no-print`}
    >
      <Glass
        variant="regular"
        tint="var(--lg-fill)"
        style={{ borderRadius: 20 }}
        className="px-4 py-3 flex items-center gap-3 text-xs font-semibold text-slate-900 dark:text-white shadow-2xl"
      >
        <img
          src="./pwa-192x192.png"
          alt="Billion.co"
          className="w-9 h-9 rounded-xl shrink-0 shadow-sm"
        />
        <div className="min-w-0 flex-1 leading-relaxed">
          <div className="font-bold text-slate-900 dark:text-white">نصب اپلیکیشن مستقل Billion.co</div>
          <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
            اجرای تمام‌صفحه، آفلاین و بدون آیکون مرورگر
          </div>
        </div>
        <GlisseButton
          type="button"
          size="sm"
          variant="filled"
          loading={installing}
          icon={<Download />}
          onClick={() => void handleInstall()}
          disabled={installing}
        >
          نصب
        </GlisseButton>
        <GlisseButton
          type="button"
          size="sm"
          variant="glass"
          onClick={handleDismiss}
          aria-label="بستن پیشنهاد نصب"
          icon={<X />}
        />
      </Glass>
    </div>
  );
};

export const OfflineIndicator: React.FC<{ onOpenHealth?: () => void }> = ({ onOpenHealth }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      className={`fixed bottom-24 lg:bottom-4 right-3 left-3 sm:left-auto sm:right-4 sm:max-w-md ${Z_LAYER.statusBanner} no-print`}
    >
      <Glass
        variant="regular"
        tint="#f59e0b"
        style={{ borderRadius: 18 }}
        className="px-4 py-2.5 flex flex-wrap items-center gap-2.5 text-xs font-semibold text-slate-900 dark:text-white shadow-xl"
      >
        <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
        <span className="min-w-0 flex-1 leading-relaxed">
          حالت کاملاً آفلاین فعال است — تمام ثبت‌ها روی حافظه دستگاه ذخیره می‌شوند.
        </span>
        {onOpenHealth && (
          <GlisseButton
            type="button"
            size="sm"
            variant="filled"
            tint="#d97706"
            onClick={onOpenHealth}
          >
            بررسی وضعیت آفلاین
          </GlisseButton>
        )}
      </Glass>
    </div>
  );
};

export const PwaUpdateBanner: React.FC<{
  onCreatePreUpdateBackup?: () => Promise<boolean> | boolean;
}> = ({ onCreatePreUpdateBackup }) => {
  const [needRefresh, setNeedRefresh] = React.useState(false);
  const prevNeedRefreshRef = React.useRef(false);
  const [applying, setApplying] = React.useState(false);
  const [dismissed, setDismissed] = React.useState(false);
  const [updateError, setUpdateError] = React.useState<string | null>(null);
  const [updateComplete, setUpdateComplete] = React.useState(false);

  React.useEffect(() => {
    let unsub: (() => void) | undefined;
    void import('../lib/offlineStatus').then(({ subscribeOfflineSwState }) => {
      unsub = subscribeOfflineSwState((st) => {
        if (st.needRefresh && !prevNeedRefreshRef.current) {
          setDismissed(false);
        }
        prevNeedRefreshRef.current = st.needRefresh;
        setNeedRefresh(st.needRefresh);
      });
    });
    return () => {
      if (unsub) unsub();
    };
  }, []);

  React.useEffect(() => {
    try {
      const pendingAt = Number(sessionStorage.getItem('billion:pwa-update-pending'));
      if (!pendingAt) return;
      sessionStorage.removeItem('billion:pwa-update-pending');
      if (Date.now() - pendingAt < 120000 && navigator.serviceWorker?.controller) {
        setUpdateComplete(true);
        const timer = window.setTimeout(() => setUpdateComplete(false), 5500);
        return () => window.clearTimeout(timer);
      }
    } catch {
      // Storage can be unavailable in restricted browser contexts.
    }
  }, []);

  if (updateComplete) {
    return (
      <div
        role="status"
        className={`fixed bottom-24 lg:bottom-4 right-3 left-3 sm:right-auto sm:left-4 sm:max-w-md ${Z_LAYER.statusBanner} no-print`}
      >
        <Glass
          variant="regular"
          tint="#10b981"
          style={{ borderRadius: 18 }}
          className="px-4 py-3 flex items-center gap-2.5 text-xs font-semibold text-slate-900 dark:text-white shadow-xl"
        >
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>نسخه جدید Billion.co با موفقیت فعال شد.</span>
        </Glass>
      </div>
    );
  }
  if (!needRefresh || dismissed) return null;

  const handleApply = async () => {
    if (applying) return;
    setApplying(true);
    setUpdateError(null);
    try {
      sessionStorage.setItem('billion:pwa-update-pending', String(Date.now()));
      const { safeApplySwUpdateWithBackup } = await import('../lib/offlineStatus');
      const result = await safeApplySwUpdateWithBackup(onCreatePreUpdateBackup);
      if (!result.applied) {
        sessionStorage.removeItem('billion:pwa-update-pending');
        setUpdateError(result.error || 'بروزرسانی انجام نشد. دوباره تلاش کنید.');
        setApplying(false);
        return;
      }
      return;
    } catch (error) {
      try { sessionStorage.removeItem('billion:pwa-update-pending'); } catch { /* ignore */ }
      setUpdateError(error instanceof Error ? error.message : 'بروزرسانی ناموفق بود.');
      setApplying(false);
    }
  };

  return (
    <div
      className={`fixed bottom-24 lg:bottom-4 right-3 left-3 sm:right-auto sm:left-4 sm:max-w-md ${Z_LAYER.statusBanner} no-print`}
    >
      <Glass
        variant="regular"
        tint="var(--lg-fill)"
        style={{ borderRadius: 20 }}
        className="px-4 py-3 flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-900 dark:text-white shadow-2xl"
      >
        <span className="min-w-0 flex-1 leading-relaxed">
          {applying
            ? 'در حال تهیه پشتیبان، دریافت و فعال‌سازی نسخه جدید Billion.co؛ لطفاً صبر کنید...'
            : 'نسخه جدید Billion.co (بهبود امنیتی و همگام‌سازی) آماده نصب است؛ اطلاعات محلی محفوظ می‌ماند.'}
        </span>
        {updateError && (
          <span role="alert" className="w-full text-rose-700 dark:text-rose-300 font-medium">
            {updateError}
          </span>
        )}
        <GlisseButton
          type="button"
          size="sm"
          variant="filled"
          loading={applying}
          onClick={() => void handleApply()}
          disabled={applying}
        >
          {applying ? 'در حال بروزرسانی...' : 'پشتیبان و بروزرسانی'}
        </GlisseButton>
        <GlisseButton
          type="button"
          size="sm"
          variant="glass"
          onClick={() => setDismissed(true)}
          disabled={applying}
          aria-label="بستن اعلان بروزرسانی"
          icon={<X />}
        />
      </Glass>
    </div>
  );
};
