import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ClipboardList,
  Cpu,
  Download,
  Gauge,
  HardDrive,
  Laptop,
  Lock,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { useAccounting } from '../context/AccountingContext';
import type { LocalFirstMeshController } from '../hooks/useLocalFirstMeshSync';
import type { NativeNotificationsController } from '../hooks/useNativeNotifications';
import { ActiveModule, RbacPermissions, RbacRoleKey } from '../types/accounting';
import { RBAC_ROLE_LABELS, RBAC_ROLE_PRESETS } from '../lib/enterpriseAccounting';
import { exportToCsv, toPersianDigits } from '../shared/format';
import { playErrorTone, playSuccessChime } from '../lib/audioFeedback';
import { PWAInstallButton } from './PWAInstallButton';
import { NativeNotificationsPanel } from './NativeNotificationsPanel';
import { LocalStorageMeshSettingsPanel } from './LocalStorageMeshSettingsPanel';
import { OfflineFirstControlPanel } from './OfflineFirstControlPanel';
import { UiThemeCustomizerPanel } from './UiThemeCustomizerPanel';
import { InvoiceTemplateDesigner } from './InvoiceTemplateDesigner';
import { SafetyBackupManagerPanel } from './SafetyBackupManagerPanel';
import { EnterpriseAuditPanel } from './EnterpriseAuditPanel';
import { SystemResetCenter } from './SystemResetCenter';
import { useInvoiceSettings } from '../lib/invoiceSettings';
import { fuzzyFilterAndRank } from '../lib/fuzzySearch';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import {
  loadSyncConflictDefaultMode,
  saveSyncConflictDefaultMode,
  type SyncConflictDefaultMode,
} from '../lib/syncConflictResolver';
import {
  clearSessionLockPin,
  configureSessionLockPin,
  hasConfiguredSessionPin,
  IDLE_LOCK_LABELS,
  IDLE_LOCK_OPTIONS,
  IdleLockMinutes,
  loadSessionLockConfig,
  SESSION_LOCK_CONFIG_EVENT,
  SESSION_LOCK_EVENT,
  setIdleLockMinutes,
} from '../lib/sessionLock';
import { ScrollableSegmentedStrip } from './ui/ScrollableSegmentedStrip';
import { getOfflineSwState, safeApplySwUpdateWithBackup, subscribeOfflineSwState, triggerSwUpdateCheck } from '../lib/offlineStatus';
import { SmoothSwitch as Switch } from './ui/SmoothSwitch';
import { type RenderQualityMode, useRenderQualityMode } from '../lib/smartMotion';
import {
  Button as GlisseButton,
  Checkbox,
  Progress,
  SearchField,
  Select,
} from 'glisse';

const PERMISSION_LABELS: { key: keyof RbacPermissions; label: string }[] = [
  { key: 'canCreateVoucher', label: 'ثبت سند حسابداری' },
  { key: 'canFinalizeVoucher', label: 'قطعی‌سازی سند' },
  { key: 'canIssueInvoice', label: 'صدور فاکتور' },
  { key: 'canEditInventory', label: 'تغییر انبار و باسکول' },
  { key: 'canManageTreasury', label: 'خزانه‌داری و چک' },
  { key: 'canManageCurrencies', label: 'نرخ ارز و تسعیر' },
  { key: 'canManageSettings', label: 'تنظیمات و کاربران' },
  { key: 'canDeleteRecords', label: 'حذف و ابطال رکورد' },
];

export const SettingsView: React.FC<{
  initialIntent?: string;
  clearIntent?: () => void;
  localMesh?: LocalFirstMeshController;
  nativeNotifications?: NativeNotificationsController;
  urgentChequeCount?: number;
  onNavigate?: (mod: ActiveModule, intent?: string, subKey?: string) => void;
  onOpenQueueMonitor?: () => void;
}> = ({
  initialIntent,
  clearIntent,
  localMesh,
  nativeNotifications,
  urgentChequeCount = 0,
  onNavigate,
  onOpenQueueMonitor,
}) => {
  const {
    profile,
    vouchers,
    deviceId,
    deviceLabel,
    setDeviceLabel,
    autoBackupOnClose,
    setAutoBackupOnClose,
    localSnapshots,
    lastLocalBackupAt,
    triggerLocalBackupNow,
    restoreFromLocalSnapshot,
    removeLocalSnapshot,
    rbacOperators,
    activeOperator,
    rbacPinEnabled,
    isPrivilegedOperator,
    switchActiveOperator,
    configureRbacSwitchPin,
    addRbacOperator,
    updateRbacOperator,
    deleteRbacOperator,
    auditLogs,
    updateCompanyProfile,
    updateProfilePhoto,
    exportBackupJson,
    createPreUpdateSafetyBackup,
    restoreBackupJsonSafely,
    audioEnabled,
    setAudioEnabled,
    operationalDbStats,
    showToast,
  } = useAccounting();

  const [profilePhotoBusy, setProfilePhotoBusy] = useState(false);
  const [manualUpdateBusy, setManualUpdateBusy] = useState(false);
  const profilePhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [conflictDefaultMode, setConflictDefaultModeState] = useState<SyncConflictDefaultMode>(() =>
    loadSyncConflictDefaultMode()
  );
  const updateConflictDefaultMode = (mode: SyncConflictDefaultMode) => {
    saveSyncConflictDefaultMode(mode);
    setConflictDefaultModeState(mode);
    showToast('سیاست پیش‌فرض حل تداخلات همگام‌سازی ذخیره شد.');
  };
  const [pendingSwitchOpId, setPendingSwitchOpId] = useState<string | null>(null);
  const [switchPinInput, setSwitchPinInput] = useState('');
  const [switchPinError, setSwitchPinError] = useState<string | null>(null);
  const [rbacCurrentPin, setRbacCurrentPin] = useState('');
  const [rbacNewPin, setRbacNewPin] = useState('');
  const [sessionLockCfg, setSessionLockCfg] = useState(() => loadSessionLockConfig());
  const [sessionCurrentPin, setSessionCurrentPin] = useState('');
  const [sessionNewPin, setSessionNewPin] = useState('');

  useEffect(() => {
    const syncCfg = () => setSessionLockCfg(loadSessionLockConfig());
    window.addEventListener(SESSION_LOCK_CONFIG_EVENT, syncCfg);
    return () => window.removeEventListener(SESSION_LOCK_CONFIG_EVENT, syncCfg);
  }, []);

  const handleRequestOperatorSwitch = (targetId: string) => {
    setSwitchPinError(null);
    const target = rbacOperators.find((o) => o.id === targetId);
    if (!target) return;
    if (rbacPinEnabled && isPrivilegedOperator(target) && target.id !== activeOperator.id) {
      setPendingSwitchOpId(target.id);
      setSwitchPinInput('');
      return;
    }
    const res = switchActiveOperator(targetId);
    if (res.ok) {
      showToast(`اپراتور فعال به «${target.fullName}» تغییر یافت.`);
    } else if (res.requiresPin) {
      setPendingSwitchOpId(targetId);
      setSwitchPinInput('');
    } else if (res.error) {
      showToast(res.error, 'error');
    }
  };

  const handleConfirmSwitchPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingSwitchOpId) return;
    const res = switchActiveOperator(pendingSwitchOpId, switchPinInput);
    if (res.ok) {
      const chosen = rbacOperators.find((o) => o.id === pendingSwitchOpId);
      setPendingSwitchOpId(null);
      setSwitchPinInput('');
      setSwitchPinError(null);
      if (chosen) showToast(`اپراتور فعال به «${chosen.fullName}» تغییر یافت.`);
    } else {
      setSwitchPinError(res.error || 'پین امنیتی نادرست است.');
    }
  };

  const {
    settings: invSettings,
    updateSettings: updateInvSettings,
    reset: resetInvSettings,
  } = useInvoiceSettings();

  const [companyName, setCompanyName] = useState(profile.companyName);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [economicCode, setEconomicCode] = useState(profile.economicCode || '');
  const [nationalId, setNationalId] = useState(profile.nationalId || '');
  const [registrationNumber, setRegistrationNumber] = useState(profile.registrationNumber || '');
  const [taxMemoryId, setTaxMemoryId] = useState(profile.taxMemoryId || '');
  const [fiscalYear, setFiscalYear] = useState(profile.fiscalYear);
  const [currencyUnit, setCurrencyUnit] = useState(profile.currencyUnit);
  const [deviceNameInput, setDeviceNameInput] = useState(deviceLabel);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const renderRateRef = useRef<HTMLDivElement | null>(null);
  const uiThemeRef = useRef<HTMLDivElement | null>(null);
  const offlineFirstRef = useRef<HTMLDivElement | null>(null);
  const localFolderMeshRef = useRef<HTMLDivElement | null>(null);
  const localBackupRef = useRef<HTMLDivElement | null>(null);
  const designerRef = useRef<HTMLDivElement | null>(null);
  const companyRef = useRef<HTMLFormElement | null>(null);
  const rbacRef = useRef<HTMLDivElement | null>(null);
  const auditLogRef = useRef<HTMLDivElement | null>(null);
  const jsonBackupRef = useRef<HTMLDivElement | null>(null);
  const notificationsRef = useRef<HTMLDivElement | null>(null);
  const pwaRef = useRef<HTMLDivElement | null>(null);

  const renderQualityCtrl = useRenderQualityMode();

  const draftVoucherCount = useMemo(
    () => vouchers.filter((v) => v.status === 'draft').length,
    [vouchers]
  );

  // Billion Smart Settings Search
  const [settingsQuery, setSettingsQuery] = useState('');
  const [highlightedSection, setHighlightedSection] = useState<string | null>(null);

  const settingsDirectory = useMemo(
    () => [
      {
        id: 'render-rate',
        title: 'تنظیم نرخ رندر و اسکرول مجازی دستگاه',
        keywords:
          'نرخ رندر بیشینه کارایی کیفیت حداکثری اسکرول مجازی virtual scroll سیستم ضعیف لگ فریم fps عملکرد render quality',
        ref: renderRateRef,
      },
      {
        id: 'ui-theme',
        title: 'شخصی‌سازی رنگ‌بندی محیط کاربری (برند و Accent)',
        keywords:
          'رنگ رنگبندی تم پوسته برند accent primary پالت ظاهر محیط کاربری localStorage theme customizer color',
        ref: uiThemeRef,
      },
      {
        id: 'company',
        title: 'مشخصات حقوقی، سال مالی و واحد پول',
        keywords: 'شرکت کد اقتصادی شناسه ملی سال مالی ریال تومان واحد پول نام شرکت',
        ref: companyRef,
      },
      {
        id: 'designer',
        title: 'طراحی Drag-and-Drop قالب فاکتور، لوگو و فونت فارسی',
        keywords:
          'فاکتور چاپ قالب رنگ کاغذ a4 a5 لوگو فونت فارسی درگ دراپ drag drop ستون بوبین کارتن مودیان طراحی invoice template',
        ref: designerRef,
      },
      {
        id: 'rbac',
        title: 'کاربران، قفل نشست و سطوح دسترسی (RBAC)',
        keywords: 'کاربر اپراتور نقش مدیر حسابدار انباردار فروشنده دسترسی مجوز rbac پین قفل نشست',
        ref: rbacRef,
      },
      {
        id: 'audit-log',
        title: 'گزارش ممیزی و تاریخچه عملیات',
        keywords: 'ممیزی لاگ تاریخچه گزارش عملیات کاربری audit log سلامت فشار',
        ref: auditLogRef,
      },
      {
        id: 'offline-first',
        title: 'مرکز کنترل آفلاین-محور (Local / Hybrid / Online) و قفل محلی',
        keywords:
          'آفلاین مستقل حالت محلی local hybrid online رمزنگاری aes پشتیبان سهمیه حافظه pbkdf2 قفل',
        ref: offlineFirstRef,
      },
      {
        id: 'local-folder-mesh',
        title: 'مسیر ذخیره‌سازی محلی و همگام‌سازی P2P (۳ دستگاه)',
        keywords:
          'پوشه محلی مسیر ذخیره فایل p2p peerjs mesh dexie indexeddb رله سه دستگاه لپ تاپ موبایل مهران احسان مغازه آفلاین صف folder',
        ref: localFolderMeshRef,
      },
      {
        id: 'local-backup',
        title: 'پشتیبان داخلی و همزمانی ۳ دستگاه',
        keywords: 'پشتیبان حافظه داخلی گوشی تبلت کامپیوتر بسته شدن دستگاه همزمانی تداخل local backup',
        ref: localBackupRef,
      },
      {
        id: 'json-backup',
        title: 'پشتیبان‌گیری JSON و بازیابی فایل',
        keywords: 'دانلود فایل json بازیابی ریستور پشتیبان کامل export import',
        ref: jsonBackupRef,
      },
      {
        id: 'notifications',
        title: 'اعلان‌های بومی سیستم (Notifications API) و یادآوری چک',
        keywords:
          'اعلان اعلانها نوتیفیکیشن بومی native notification یادآوری سررسید چک تاییدیه سند حسابداری pwa هشدار',
        ref: notificationsRef,
      },
      {
        id: 'pwa',
        title: 'نصب اپلیکیشن (PWA) و بروزرسانی برنامه',
        keywords: 'نصب اپلیکیشن pwa آفلاین موبایل ویندوز دسکتاپ بروزرسانی update',
        ref: pwaRef,
      },
    ],
    []
  );

  const debouncedSettingsQuery = useDebouncedValue(settingsQuery, 80);

  const matchedSettingsSections = useMemo(() => {
    const ranked = fuzzyFilterAndRank(settingsDirectory, debouncedSettingsQuery, (s) => [
      { text: s.title, weight: 1.35 },
      { text: s.keywords, weight: 1.1 },
    ]);
    return ranked.map((r) => r.item);
  }, [settingsDirectory, debouncedSettingsQuery]);

  const jumpToSettingsSection = (id: string) => {
    const found = settingsDirectory.find((s) => s.id === id);
    if (!found) return;
    found.ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setHighlightedSection(id);
    setTimeout(() => {
      setHighlightedSection((curr) => (curr === id ? null : curr));
    }, 2200);
  };

  // RBAC new operator state
  const [newOpName, setNewOpName] = useState('');
  const [newOpEmail, setNewOpEmail] = useState('');
  const [newOpRole, setNewOpRole] = useState<RbacRoleKey>('accountant');
  const [auditSearch, setAuditSearch] = useState('');

  const debouncedAuditSearch = useDebouncedValue(auditSearch, 90);

  const filteredAuditLogs = useMemo(() => {
    const ranked = fuzzyFilterAndRank(auditLogs, debouncedAuditSearch, (log) => [
      { text: log.operatorName, weight: 1.3 },
      { text: log.module, weight: 1.2 },
      { text: log.action, weight: 1.2 },
      { text: log.details, weight: 1.0 },
      { text: log.timestamp, weight: 0.95 },
    ]);
    return ranked.map((r) => r.item);
  }, [auditLogs, debouncedAuditSearch]);

  useEffect(() => {
    if (initialIntent === 'local-folder-mesh' || initialIntent === 'cloud') {
      setTimeout(() => {
        localFolderMeshRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setHighlightedSection('local-folder-mesh');
      }, 60);
      setTimeout(() => {
        setHighlightedSection((curr) => (curr === 'local-folder-mesh' ? null : curr));
      }, 2400);
      clearIntent?.();
    } else if (initialIntent === 'local-backup') {
      setTimeout(() => {
        localBackupRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      clearIntent?.();
    } else if (initialIntent === 'invoice-designer') {
      setTimeout(() => {
        designerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      clearIntent?.();
    } else if (initialIntent === 'rbac') {
      setTimeout(() => {
        rbacRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      clearIntent?.();
    } else if (initialIntent === 'audit-log') {
      setTimeout(() => {
        auditLogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      clearIntent?.();
    } else if (initialIntent === 'ui-theme') {
      setTimeout(() => {
        uiThemeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setHighlightedSection('ui-theme');
      }, 60);
      setTimeout(() => {
        setHighlightedSection((curr) => (curr === 'ui-theme' ? null : curr));
      }, 2400);
      clearIntent?.();
    } else if (initialIntent === 'notifications') {
      setTimeout(() => {
        notificationsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setHighlightedSection('notifications');
      }, 60);
      setTimeout(() => {
        setHighlightedSection((curr) => (curr === 'notifications' ? null : curr));
      }, 2400);
      clearIntent?.();
    }
  }, [initialIntent, clearIntent]);

  const handleAddOperator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOpName.trim()) {
      showToast('نام و نام خانوادگی کاربر را وارد کنید.');
      return;
    }
    await addRbacOperator({
      fullName: newOpName.trim(),
      email: newOpEmail.trim() || undefined,
      role: newOpRole,
      active: true,
      permissions: { ...RBAC_ROLE_PRESETS[newOpRole] },
    });
    setNewOpName('');
    setNewOpEmail('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateCompanyProfile({
      companyName,
      displayName,
      economicCode,
      nationalId,
      registrationNumber,
      taxMemoryId,
      fiscalYear,
      currencyUnit,
    });
  };

  const handleProfilePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('فقط فایل‌های تصویری (JPG/PNG/WebP) مجاز هستند.', 'error');
      return;
    }
    setProfilePhotoBusy(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('خواندن فایل تصویر ناموفق بود.'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('فرمت تصویر قابل پردازش نیست.'));
          img.onload = () => {
            const maxDim = 256;
            const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              reject(new Error('امکان فشرده‌سازی تصویر وجود ندارد.'));
              return;
            }
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            let encoded = canvas.toDataURL('image/jpeg', 0.82);
            if (encoded.length > 180_000) {
              encoded = canvas.toDataURL('image/jpeg', 0.6);
            }
            if (encoded.length > 200_000) {
              reject(new Error('حجم تصویر پس از فشرده‌سازی همچنان بیش از ۱۵۰ کیلوبایت است.'));
              return;
            }
            resolve(encoded);
          };
          img.src = String(reader.result || '');
        };
        reader.readAsDataURL(file);
      });
      await updateProfilePhoto(dataUrl);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ذخیره عکس پروفایل ناموفق بود.', 'error');
    } finally {
      setProfilePhotoBusy(false);
    }
  };

  const handleRemoveProfilePhoto = async () => {
    setProfilePhotoBusy(true);
    try {
      await updateProfilePhoto(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'حذف عکس پروفایل ناموفق بود.', 'error');
    } finally {
      setProfilePhotoBusy(false);
    }
  };

  const handleDownloadBackup = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `billion-backup-${profile.fiscalYear}-${dateStamp}.json`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('فایل پشتیبان کامل حسابداری (JSON) با موفقیت دانلود شد.');
  };

  const handleRestoreBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void restoreBackupJsonSafely(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleManualAppUpdate = async () => {
    if (manualUpdateBusy) return;
    setManualUpdateBusy(true);
    try {
      if (!navigator.onLine) {
        showToast('برای دریافت بروزرسانی، ابتدا به اینترنت متصل شوید.', 'error');
        return;
      }

      await triggerSwUpdateCheck();
      let updateAvailable = getOfflineSwState().needRefresh;

      if (!updateAvailable) {
        updateAvailable = await new Promise<boolean>((resolve) => {
          let settled = false;
          let unsubscribe: (() => void) | undefined;
          const finish = (available: boolean) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timeout);
            unsubscribe?.();
            resolve(available);
          };
          const timeout = window.setTimeout(() => finish(false), 30000);
          unsubscribe = subscribeOfflineSwState((state) => {
            if (state.needRefresh) finish(true);
          });
          if (settled) unsubscribe();
          if (getOfflineSwState().needRefresh) finish(true);
        });
      }

      if (!updateAvailable) {
        showToast('نسخه جدیدی پیدا نشد؛ برنامه به‌روز است.');
        return;
      }

      const result = await safeApplySwUpdateWithBackup(() =>
        createPreUpdateSafetyBackup('pwa_update')
      );

      if (!result.applied) {
        showToast(result.error || 'اعمال بروزرسانی ناموفق بود.', 'error');
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'بررسی بروزرسانی ناموفق بود.', 'error');
    } finally {
      setManualUpdateBusy(false);
    }
  };


  const isDarkMode = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

  return (
    <div className="space-y-6 max-w-5xl spatial-settings-view" dir="rtl">
      <section aria-label="خلاصه تنظیمات هسته موبایل" className="md:hidden glass-panel rounded-[24px] border border-cyan-300/30 dark:border-cyan-300/25 p-3 flex flex-col gap-2 no-print">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold text-[#141C27] dark:text-[#F8FAFC]">تنظیمات هسته موبایل</h1>
            <p className="text-[10px] font-semibold text-slate-700 dark:text-slate-200 mt-1 truncate">{profile.displayName || 'کاربر فعال'}</p>
            <p className="text-[10px] text-slate-500 dark:text-[#94A3B8] mt-0.5 truncate">{profile.companyName || 'شرکت ثبت‌نشده'}</p>
          </div>
          <span className="shrink-0 w-9 h-9 rounded-xl bg-sky-400/15 border border-cyan-300/25 text-[#00668A] dark:text-[#67E8F9] flex items-center justify-center"><Smartphone className="w-4 h-4" /></span>
        </div>
        <div className="divide-y divide-slate-200/70 dark:divide-white/10">
          <div className="py-2 flex items-center justify-between gap-3"><span className="text-xs font-semibold text-slate-700 dark:text-slate-200">حالت نمایش (روز / شب)</span><span className="text-[10px] font-bold text-sky-700 dark:text-sky-300">{isDarkMode ? 'حالت شب (Dark)' : 'حالت روز (Light)'}</span></div>
          <div className="py-2 flex items-center justify-between gap-3"><span className="text-xs font-semibold text-slate-700 dark:text-slate-200">واحد پول پیش‌فرض</span><span className="text-[10px] font-bold text-slate-700 dark:text-slate-200">{currencyUnit === 'IRR' ? 'ریال' : 'تومان'}</span></div>
          <div className="py-2 flex items-center justify-between gap-3"><span className="text-xs font-semibold text-slate-700 dark:text-slate-200">قفل نشست PIN</span><span className={`text-[10px] font-bold ${hasConfiguredSessionPin() ? 'text-emerald-600 dark:text-emerald-300' : 'text-amber-600 dark:text-amber-300'}`}>{hasConfiguredSessionPin() ? 'فعال ✓' : 'غیرفعال'}</span></div>
        </div>
        <button type="button" onClick={() => jumpToSettingsSection('company')} className="min-h-[44px] rounded-xl bg-[#38BDF8] text-[#00354A] text-xs font-extrabold inline-flex items-center justify-center gap-1.5">تنظیمات پیشرفته شرکت و کلیدهای مودیان</button>
      </section>
      <div className="hidden md:block">
        <h1 className="text-xl font-bold text-[#141C27] dark:text-[#F8FAFC] tracking-tight">
          تنظیمات شرکتی، طراحی قالب فاکتور، پشتیبان‌گیری و نصب اپلیکیشن
        </h1>
        <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-1">
          مدیریت اطلاعات رسمی مودیان، سفارشی‌سازی کامل فاکتورهای چندواحدی نخ، پشتیبان‌گیری رمزنگاری‌شده و همگام‌سازی مستقیم P2P بین ۳ دستگاه
        </p>
      </div>

      {/* Holoo Apex 9.6 Smart Settings Search Bar */}
      <div className="glass-panel rounded-[22px] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 dark:text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={settingsQuery}
              onChange={(e) => setSettingsQuery(e.target.value)}
              placeholder="جستجوی هوشمند تنظیمات Billion (مثلاً: نرخ رندر، اسکرول مجازی، چاپ فاکتور، پشتیبان، RBAC، ریال، P2P)..."
              className="w-full pr-9 pl-8 py-2 text-xs rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-cyan-400/35 focus:border-[#00668A] dark:focus:border-[#38BDF8]"
            />
            {settingsQuery && (
              <button
                type="button"
                onClick={() => setSettingsQuery('')}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-500 dark:text-[#94A3B8] hover:text-[#141C27] dark:hover:text-[#F8FAFC] cursor-pointer"
                aria-label="پاک کردن جستجو"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-[#94A3B8] font-code shrink-0">
            {toPersianDigits(matchedSettingsSections.length)} بخش یافت شد
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {matchedSettingsSections.length === 0 ? (
            <span className="text-xs text-amber-700 dark:text-amber-400">
              تنظیمی با عبارت «{settingsQuery}» یافت نشد. کلیدواژه‌ای مانند «نرخ رندر»، «فاکتور»، «پشتیبان» یا «کاربر» را امتحان کنید.
            </span>
          ) : (
            matchedSettingsSections.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => jumpToSettingsSection(sec.id)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  highlightedSection === sec.id
                    ? 'bg-[#00668A] dark:bg-sky-400 text-white dark:text-[#00354A] cyan-glow'
                    : 'glass-pill text-slate-700 dark:text-[#CBD5E1] hover:text-[#00668A] dark:hover:text-[#67E8F9]'
                }`}
              >
                {sec.title}
              </button>
            ))
          )}
        </div>
      </div>

      {/* Device Render Rate & Virtual Scrolling Control Panel (Persisted in localStorage) */}
      <div
        ref={renderRateRef}
        className={`glass-panel rounded-[24px] p-5 space-y-4 transition-all ${
          highlightedSection === 'render-rate' ? 'active-card-glow ring-1 ring-sky-400/40' : ''
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9] shrink-0" />
              <h2 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
                تنظیم نرخ رندر و اسکرول مجازی دستگاه
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
              موتور اسکرول مجازی به‌صورت خودکار فقط ردیف‌های قابل مشاهده جداول مالی سنگین را در DOM رندر می‌کند. این تنظیم روی حافظه همین دستگاه ذخیره می‌شود.
            </p>
          </div>
          <div className="glass-pill px-2.5 py-1 rounded-lg text-[11px] font-code tabular-nums text-slate-600 dark:text-[#94A3B8] whitespace-nowrap">
            {toPersianDigits(renderQualityCtrl.hardwareHint.cores)} هسته پردازشی
            {renderQualityCtrl.hardwareHint.deviceMemoryGb
              ? ` · ${toPersianDigits(renderQualityCtrl.hardwareHint.deviceMemoryGb)} گیگ رم`
              : ''}
            {' · '}
            {toPersianDigits(renderQualityCtrl.measuredFps)}Hz
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {(
            [
              {
                id: 'max_performance' as RenderQualityMode,
                title: 'بیشینه کارایی',
                subtitle: 'مناسب سیستم‌های ضعیف، لپ‌تاپ‌های قدیمی و موبایل',
                icon: Zap,
                accent: 'text-emerald-600 dark:text-[#34D399]',
                points: [
                  'حذف کامل افکت‌های تاری (Blur)، سایه‌های سنگین و بوم پس‌زمینه',
                  'اسکرول مجازی سخت‌گیرانه با حداقل بافر (۲ ردیف) برای کمترین مصرف رم و CPU',
                  'غیرفعال‌سازی انیمیشن‌های جابه‌جایی ردیف در جداول سنگین مالی',
                ],
              },
              {
                id: 'max_quality' as RenderQualityMode,
                title: 'کیفیت حداکثری',
                subtitle: 'مناسب سیستم‌های قدرتمند و نمایشگرهای پرسرعت',
                icon: Sparkles,
                accent: 'text-[#00668A] dark:text-[#67E8F9]',
                points: [
                  'انیمیشن‌های ۱۲۰Hz فوق‌روان، گذارهای نرم و عمق بصری کامل',
                  'بافر پیش‌بارگذاری گسترده در اسکرول مجازی برای پیمایش بدون چشمک',
                  'نورپردازی محیطی دقیق و تفکیک کامل سطوح در حالت تاریک و روشن',
                ],
              },
            ] as const
          ).map((card) => {
            const Icon = card.icon;
            const active = renderQualityCtrl.mode === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => {
                  renderQualityCtrl.setMode(card.id);
                  showToast(
                    card.id === 'max_performance'
                      ? 'حالت «بیشینه کارایی» روی این دستگاه فعال و ذخیره شد.'
                      : 'حالت «کیفیت حداکثری» روی این دستگاه فعال و ذخیره شد.'
                  );
                }}
                className={`p-4 rounded-2xl text-right transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                  active
                    ? 'glass-subcard active-card-glow border-[#00668A]/60 dark:border-sky-400/50 bg-sky-50/70 dark:bg-sky-400/[0.10]'
                    : 'glass-subcard hover:border-sky-400/35'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Icon className={`w-4 h-4 shrink-0 ${card.accent}`} />
                      <span className="text-xs font-bold text-[#141C27] dark:text-[#F8FAFC]">
                        {card.title}
                      </span>
                    </div>
                    {active && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#00668A] dark:text-[#67E8F9]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>فعال</span>
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-[#94A3B8]">{card.subtitle}</p>
                  <ul className="space-y-1 pt-1 text-[11px] text-slate-600 dark:text-[#CBD5E1]">
                    {card.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-1.5">
                        <span className="text-[#00668A] dark:text-[#67E8F9] mt-0.5">·</span>
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200/70 dark:border-white/[0.08] text-[11px] text-slate-600 dark:text-[#94A3B8]">
          <div className="flex items-center gap-2">
            <Cpu className="w-3.5 h-3.5 text-slate-400 dark:text-[#64748B] shrink-0" />
            <span>
              حالت فعلی دستگاه:{' '}
              <strong className="text-[#141C27] dark:text-[#F8FAFC]">
                {renderQualityCtrl.mode === 'max_performance'
                  ? 'بیشینه کارایی'
                  : renderQualityCtrl.mode === 'max_quality'
                    ? 'کیفیت حداکثری'
                    : 'تطبیقی هوشمند'}
              </strong>
              {' · '}
              پیشنهاد سخت‌افزار:{' '}
              {renderQualityCtrl.hardwareHint.suggestedTier === 'eco'
                ? 'بیشینه کارایی'
                : renderQualityCtrl.hardwareHint.suggestedTier === '120'
                  ? 'کیفیت حداکثری'
                  : 'متعادل'}
            </span>
          </div>
          {renderQualityCtrl.mode !== 'balanced' && (
            <button
              type="button"
              onClick={() => {
                renderQualityCtrl.setMode('balanced');
                showToast('نرخ رندر به حالت «تطبیقی هوشمند» بازنشانی شد.');
              }}
              className="text-xs font-semibold text-[#00668A] dark:text-[#67E8F9] hover:underline cursor-pointer"
            >
              بازگشت به حالت تطبیقی هوشمند
            </button>
          )}
        </div>
      </div>

      {/* UI Theme Customizer (Brand Primary & Semantic Accents persisted in localStorage) */}
      <div ref={uiThemeRef}>
        <UiThemeCustomizerPanel highlighted={highlightedSection === 'ui-theme'} />
      </div>

      {/* Offline Web Audio API Sound Feedback Controls */}
      <div className="glass-panel rounded-[24px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          {audioEnabled ? (
            <Volume2 className="w-5 h-5 text-[#00668A] dark:text-[#67E8F9] shrink-0 mt-0.5" />
          ) : (
            <VolumeX className="w-5 h-5 text-slate-400 dark:text-[#64748B] shrink-0 mt-0.5" />
          )}
          <div>
            <div className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
              سیستم بازخورد صوتی بومی (Web Audio API — ۱۰۰٪ آفلاین)
            </div>
            <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-1 leading-5">
              تولید صدای نرم و مدرن تایید هنگام ثبت موفق اسناد، فاکتورها و تراکنش‌ها، و صدای متمایز خطا هنگام مغایرت حسابداری یا هشدار بدون نیاز به اینترنت و دانلود فایل صوتی.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => playSuccessChime(true)}
            className="glass-pill px-3 py-1.5 text-xs font-semibold rounded-xl text-emerald-700 dark:text-[#34D399] hover:border-emerald-400/40 transition-colors cursor-pointer"
          >
            تست صدای تایید
          </button>
          <button
            type="button"
            onClick={() => playErrorTone(true)}
            className="glass-pill px-3 py-1.5 text-xs font-semibold rounded-xl text-rose-700 dark:text-[#FB7185] hover:border-rose-400/40 transition-colors cursor-pointer"
          >
            تست صدای خطا
          </button>
          <button
            type="button"
            onClick={() => setAudioEnabled(!audioEnabled)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
              audioEnabled
                ? 'bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] cyan-glow'
                : 'glass-pill text-slate-700 dark:text-[#CBD5E1]'
            }`}
          >
            {audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{audioEnabled ? 'صدا فعال است' : 'بی‌صدا (Mute)'}</span>
          </button>
        </div>
      </div>

      {/* Company Form */}
      <form
        ref={companyRef}
        aria-label="فرم مشخصات حقوقی و مالیاتی شرکت"
        onSubmit={handleSave}
        className={`glass-panel rounded-[24px] p-3 sm:p-6 space-y-5 text-xs scroll-mt-20 transition-all ${
          highlightedSection === 'company' ? 'active-card-glow ring-1 ring-sky-400/40' : ''
        }`}
      >
        <h2 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC] border-b border-slate-200/70 dark:border-white/[0.08] pb-3">
          مشخصات حقوقی شرکت و تنظیمات پایه
        </h2>
        <div className="glass-subcard flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl">
          <div className="flex items-center gap-3">
            {profile.profilePhotoData ? (
              <img
                src={profile.profilePhotoData}
                alt={displayName || 'پروفایل کاربر'}
                className="w-12 h-12 rounded-full object-cover border border-slate-300/70 dark:border-white/[0.15] shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-sky-500/15 text-[#00668A] dark:text-[#67E8F9] border border-sky-400/25 flex items-center justify-center font-bold text-sm shrink-0">
                {(displayName || companyName || 'ه').slice(0, 1)}
              </div>
            )}
            <div>
              <div className="font-semibold text-[#141C27] dark:text-[#F8FAFC]">تصویر پروفایل مدیر مالی</div>
              <div className="text-[11px] text-slate-600 dark:text-[#94A3B8]">
                فشرده‌سازی خودکار به فرمت JPEG (حداکثر ۱۵۰ کیلوبایت) با همگام‌سازی ابری
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={profilePhotoInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleProfilePhotoChange(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={profilePhotoBusy}
              onClick={() => profilePhotoInputRef.current?.click()}
              className="glass-pill inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[#141C27] dark:text-[#F8FAFC] font-semibold disabled:opacity-50 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-[#00668A] dark:text-[#67E8F9]" />
              <span>{profilePhotoBusy ? 'در حال ذخیره...' : 'انتخاب تصویر'}</span>
            </button>
            {profile.profilePhotoData && (
              <button
                type="button"
                disabled={profilePhotoBusy}
                onClick={() => void handleRemoveProfilePhoto()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-rose-700 dark:text-[#FB7185] hover:bg-rose-500/10 font-medium disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>حذف</span>
              </button>
            )}
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">نام رسمی شرکت (درج در فاکتور رسمی)</label>
            <input
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="ورود نام ثبتی و رسمی شرکت"
              className="w-full px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
            />
          </div>
          <div>
            <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">نام مدیر مالی / کاربر</label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="نام و نام خانوادگی مدیر مالی یا کاربر اصلی"
              className="w-full px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
            />
          </div>
          <div>
            <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">شناسه ملی شرکت</label>
            <input
              value={nationalId}
              onChange={(e) => setNationalId(e.target.value)}
              placeholder="ورود شناسه ملی ۱۱ رقمی شرکت"
              className="w-full px-3 py-2 font-code rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
            />
          </div>
          <div>
            <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">کد اقتصادی (۱۲ رقمی مودیان)</label>
            <input
              value={economicCode}
              onChange={(e) => setEconomicCode(e.target.value)}
              placeholder="ورود کد اقتصادی ۱۲ رقمی سامانه مودیان"
              className="w-full px-3 py-2 font-code rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
            />
          </div>
          <div>
            <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">شماره ثبت شرکت</label>
            <input
              value={registrationNumber}
              onChange={(e) => setRegistrationNumber(e.target.value)}
              placeholder="شماره ثبت مندرج در آگهی رسمی"
              className="w-full px-3 py-2 font-code rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
            />
          </div>
          <div>
            <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">شناسه یکتای حافظه مالیاتی (سامانه مودیان)</label>
            <input
              value={taxMemoryId}
              onChange={(e) => setTaxMemoryId(e.target.value.trimStart())}
              placeholder="شناسه ثبت‌شده حافظه مالیاتی"
              className="w-full px-3 py-2 font-code rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
            />
            <p className="mt-1 text-[10px] text-slate-500 dark:text-[#94A3B8]">صرفاً اطلاعات ثبتی شرکت است؛ ذخیره آن به‌معنای اتصال یا تأیید سازمان امور مالیاتی نیست.</p>
          </div>
          <div>
            <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">سال مالی فعال</label>
            <Select
              aria-label="سال مالی فعال"
              value={fiscalYear}
              onValueChange={(val) => setFiscalYear(val)}
              items={[
                { value: '1404', label: '1404' },
                { value: '1405', label: '1405' },
                { value: '1406', label: '1406' },
              ]}
              className="w-full font-code"
            />
          </div>
          <div>
            <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">واحد نمایش مبالغ</label>
            <Select
              aria-label="واحد نمایش مبالغ"
              value={currencyUnit}
              onValueChange={(val) => setCurrencyUnit(val as 'IRR' | 'IRT')}
              items={[
                { value: 'IRT', label: 'تومان (نمایش خوانا — ثبت دقیق ریالی)' },
                { value: 'IRR', label: 'ریال (مطابق دفاتر رسمی مالیاتی)' },
              ]}
              className="w-full"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2 text-xs font-bold bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] cyan-glow rounded-xl transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>ذخیره تنظیمات</span>
          </button>
        </div>
      </form>

      {/* Holoo Invoice Designer & Customization Studio */}
      <div
        ref={designerRef}
        className={`glass-panel rounded-[24px] p-6 space-y-5 text-xs scroll-mt-20 transition-all ${
          highlightedSection === 'designer' ? 'active-card-glow ring-1 ring-sky-400/40' : ''
        }`}
      >
        <InvoiceTemplateDesigner
          settings={invSettings}
          companyName={companyName}
          nationalId={nationalId}
          economicCode={economicCode}
          onUpdate={updateInvSettings}
          onReset={resetInvSettings}
          onNotify={(msg) => showToast(msg)}
        />
      </div>

      {/* Multi-User RBAC Roles & Operator Switcher */}
      <div
        ref={rbacRef}
        className={`glass-panel rounded-[24px] p-6 space-y-5 text-xs scroll-mt-20 transition-all ${
          highlightedSection === 'rbac' ? 'active-card-glow ring-1 ring-sky-400/40' : ''
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/70 dark:border-white/[0.08] pb-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9]" />
            <div>
              <h2 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
                مدیریت کاربران، نقش‌های دسترسی (RBAC) و تعویض اپراتور فعال
              </h2>
              <p className="text-[11px] text-slate-600 dark:text-[#94A3B8] mt-0.5">
                تعریف دسترسی مجزا برای مدیر مالی، حسابدار، انباردار، فروش و حسابرس — تمامی عملیات با نام اپراتور فعال ثبت ممیزی می‌شود.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-600 dark:text-[#34D399] shrink-0" />
            <Select
              size="sm"
              aria-label="اپراتور فعال سیستم"
              value={activeOperator.id}
              onValueChange={(val) => handleRequestOperatorSwitch(val)}
              items={rbacOperators
                .filter((o) => o.active)
                .map((op) => ({
                  value: op.id,
                  label: `اپراتور فعال: ${op.fullName} (${RBAC_ROLE_LABELS[op.role]})`,
                }))}
            />
          </div>
        </div>

        {/* Inline PIN Verification Prompt when switching to a privileged role */}
        {pendingSwitchOpId && (
          <form
            onSubmit={handleConfirmSwitchPin}
            className="glass-subcard p-3.5 rounded-2xl border-amber-400/40 bg-amber-50/70 dark:bg-amber-950/30 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5"
          >
            <span className="font-semibold text-amber-900 dark:text-amber-300">
              تأیید پین امنیتی برای ورود به نقش «
              {rbacOperators.find((o) => o.id === pendingSwitchOpId)?.fullName}»:
            </span>
            <input
              type="password"
              value={switchPinInput}
              onChange={(e) => setSwitchPinInput(e.target.value)}
              placeholder="پین امنیتی مدیر"
              dir="ltr"
              autoFocus
              className="w-full sm:w-40 min-h-[44px] px-3 py-2 rounded-xl border border-amber-400/50 bg-white/85 dark:bg-[#0B131E]/80 text-[#141C27] dark:text-[#F8FAFC] font-code focus:outline-none focus:ring-2 focus:ring-amber-400/35"
            />
            <button
              type="submit"
              className="w-full sm:w-auto min-h-[44px] px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
            >
              تأیید و ورود
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingSwitchOpId(null);
                setSwitchPinInput('');
                setSwitchPinError(null);
              }}
              className="w-full sm:w-auto min-h-[44px] px-3 py-2 rounded-xl glass-pill text-slate-700 dark:text-[#CBD5E1] cursor-pointer"
            >
              انصراف
            </button>
            {switchPinError && (
              <span className="w-full text-[11px] font-semibold text-rose-700 dark:text-[#FB7185]">
                {switchPinError}
              </span>
            )}
          </form>
        )}

        {/* Privileged Role PIN Gate Configuration */}
        <div className="glass-subcard p-3.5 rounded-2xl flex flex-wrap items-center justify-between gap-2.5">
          <div className="space-y-0.5">
            <div className="font-bold text-[#141C27] dark:text-[#F8FAFC]">
              قفل پین امنیتی تغییر نقش مدیریتی (RBAC PIN Gate) —{' '}
              <span className={rbacPinEnabled ? 'text-emerald-700 dark:text-[#34D399]' : 'text-amber-700 dark:text-amber-400'}>
                {rbacPinEnabled ? 'فعال (SHA-256)' : 'غیرفعال'}
              </span>
            </div>
            <div className="text-[11px] text-slate-600 dark:text-[#94A3B8]">
              با فعال‌سازی پین، جابجایی از نقش‌های کم‌دسترسی به مدیر سیستم یا مدیر مالی تنها پس از وارد کردن پین مجاز خواهد بود.
            </div>
          </div>
          {activeOperator.permissions.canManageSettings && (
            <div className="flex w-full flex-col sm:w-auto sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
              {rbacPinEnabled && (
                <input
                  type="password"
                  value={rbacCurrentPin}
                  onChange={(e) => setRbacCurrentPin(e.target.value)}
                  placeholder="پین فعلی"
                  dir="ltr"
                  className="w-full sm:w-28 min-h-[44px] px-2.5 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] font-code focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
                />
              )}
              <input
                type="password"
                value={rbacNewPin}
                onChange={(e) => setRbacNewPin(e.target.value)}
                placeholder="پین جدید (۴ تا ۲۴)"
                dir="ltr"
                className="w-full sm:w-36 min-h-[44px] px-2.5 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] font-code focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
              />
              <button
                type="button"
                onClick={() => {
                  const res = configureRbacSwitchPin(rbacNewPin, rbacCurrentPin);
                  if (res.ok) {
                    setRbacCurrentPin('');
                    setRbacNewPin('');
                    showToast('پین امنیتی تغییر نقش مدیریتی با موفقیت ثبت شد.');
                  } else if (res.error) {
                    showToast(res.error, 'error');
                  }
                }}
                className="w-full sm:w-auto min-h-[44px] px-3.5 py-2 rounded-xl bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] font-bold cyan-glow transition-colors cursor-pointer"
              >
                {rbacPinEnabled ? 'تغییر پین' : 'فعال‌سازی پین'}
              </button>
              {rbacPinEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    const res = configureRbacSwitchPin(null, rbacCurrentPin);
                    if (res.ok) {
                      setRbacCurrentPin('');
                      setRbacNewPin('');
                      showToast('قفل پین امنیتی غیرفعال شد.');
                    } else if (res.error) {
                      showToast(res.error, 'error');
                    }
                  }}
                  className="w-full sm:w-auto min-h-[44px] glass-pill px-2.5 py-2 rounded-xl border-rose-400/40 text-rose-700 dark:text-[#FB7185] font-semibold hover:bg-rose-500/10 cursor-pointer"
                >
                  حذف پین
                </button>
              )}
            </div>
          )}
        </div>

        {/* Session Idle Lock Timer & Quick Operator Lock PIN */}
        <div className="glass-subcard p-3.5 rounded-2xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="space-y-0.5">
              <div className="font-bold text-[#141C27] dark:text-[#F8FAFC] inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#00668A] dark:text-[#67E8F9]" />
                <span>قفل خودکار بیکاری نشست و تغییر سریع اپراتور —</span>{' '}
                <span
                  className={
                    hasConfiguredSessionPin(sessionLockCfg)
                      ? 'text-emerald-700 dark:text-[#34D399]'
                      : 'text-amber-700 dark:text-amber-400'
                  }
                >
                  {hasConfiguredSessionPin(sessionLockCfg)
                    ? `پین قفل فعال (${IDLE_LOCK_LABELS[sessionLockCfg.idleMinutes]})`
                    : 'بدون پین شخصی'}
                </span>
              </div>
              <div className="text-[11px] text-slate-600 dark:text-[#94A3B8]">
                پس از مدت عدم فعالیت مشخص‌شده (در صورت تنظیم پین) یا با میانبر Alt+L صفحه به‌صورت امن قفل می‌شود و فرم‌های باز حفظ می‌مانند.
              </div>
            </div>
            <GlisseButton
              size="sm"
              variant="glass"
              onClick={() => {
                window.dispatchEvent(new CustomEvent(SESSION_LOCK_EVENT));
              }}
              icon={<Lock />}
            >
              قفل فوری نشست (Alt+L)
            </GlisseButton>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-200/70 dark:border-white/[0.08] min-w-0">
            <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-[#CBD5E1]">
                تایمر قفل خودکار:
              </span>
              <ScrollableSegmentedStrip
                size="sm"
                aria-label="مدت زمان قفل خودکار بیکاری"
                value={String(sessionLockCfg.idleMinutes)}
                onValueChange={(v) => {
                  const mins = Number(v) as IdleLockMinutes;
                  const next = setIdleLockMinutes(mins);
                  setSessionLockCfg(next);
                  if (mins > 0 && !hasConfiguredSessionPin(next)) {
                    showToast('تایمر ذخیره شد — برای فعال شدن قفل خودکار، ابتدا یک پین قفل تنظیم کنید.');
                  } else {
                    showToast(`قفل خودکار بیکاری روی «${IDLE_LOCK_LABELS[mins]}» تنظیم شد.`);
                  }
                }}
                items={IDLE_LOCK_OPTIONS.map((opt) => ({
                  value: String(opt),
                  label: IDLE_LOCK_LABELS[opt],
                }))}
              />
            </div>

            <div className="flex w-full flex-col sm:w-auto sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
              {hasConfiguredSessionPin(sessionLockCfg) && (
                <input
                  type="password"
                  value={sessionCurrentPin}
                  onChange={(e) => setSessionCurrentPin(e.target.value)}
                  placeholder="پین قفل فعلی"
                  dir="ltr"
                  className="w-full sm:w-28 min-h-[44px] px-2.5 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] font-code focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
                />
              )}
              <input
                type="password"
                value={sessionNewPin}
                onChange={(e) => setSessionNewPin(e.target.value)}
                placeholder="پین قفل جدید (۴ تا ۲۴)"
                dir="ltr"
                className="w-full sm:w-36 min-h-[44px] px-2.5 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] font-code focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
              />
              <button
                type="button"
                onClick={() => {
                  const res = configureSessionLockPin(sessionNewPin, sessionCurrentPin);
                  if (res.ok && res.config) {
                    setSessionLockCfg(res.config);
                    setSessionCurrentPin('');
                    setSessionNewPin('');
                    showToast('پین قفل امنیتی نشست (Salted SHA-256) با موفقیت ذخیره شد.');
                  } else if (res.error) {
                    showToast(res.error, 'error');
                  }
                }}
                className="w-full sm:w-auto min-h-[44px] px-3.5 py-2 rounded-xl bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] font-bold cyan-glow transition-colors cursor-pointer"
              >
                {hasConfiguredSessionPin(sessionLockCfg) ? 'تغییر پین قفل' : 'تنظیم پین قفل'}
              </button>
              {hasConfiguredSessionPin(sessionLockCfg) && (
                <button
                  type="button"
                  onClick={() => {
                    const res = clearSessionLockPin(sessionCurrentPin);
                    if (res.ok && res.config) {
                      setSessionLockCfg(res.config);
                      setSessionCurrentPin('');
                      setSessionNewPin('');
                      showToast('پین قفل نشست حذف شد.');
                    } else if (res.error) {
                      showToast(res.error, 'error');
                    }
                  }}
                  className="w-full sm:w-auto min-h-[44px] glass-pill px-2.5 py-2 rounded-xl border-rose-400/40 text-rose-700 dark:text-[#FB7185] font-semibold hover:bg-rose-500/10 cursor-pointer"
                >
                  حذف پین قفل
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Add New Operator Form */}
        <form
          onSubmit={handleAddOperator}
          className="glass-subcard grid grid-cols-1 md:grid-cols-12 gap-3 p-3.5 rounded-2xl"
        >
          <div className="md:col-span-4">
            <label className="block text-[11px] text-slate-600 dark:text-[#94A3B8] mb-1">نام کامل کاربر جدید</label>
            <input
              value={newOpName}
              onChange={(e) => setNewOpName(e.target.value)}
              placeholder="نام و نام خانوادگی اپراتور جدید"
              className="w-full px-3 py-1.5 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] text-slate-600 dark:text-[#94A3B8] mb-1">ایمیل یا شناسه کاربری</label>
            <input
              value={newOpEmail}
              onChange={(e) => setNewOpEmail(e.target.value)}
              placeholder="ایمیل یا نام کاربری ورود اپراتور"
              dir="ltr"
              className="w-full px-3 py-1.5 font-code rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] text-slate-600 dark:text-[#94A3B8] mb-1">نقش سازمانی</label>
            <select
              value={newOpRole}
              onChange={(e) => setNewOpRole(e.target.value as RbacRoleKey)}
              className="w-full px-3 py-1.5 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
            >
              {(Object.keys(RBAC_ROLE_LABELS) as RbacRoleKey[]).map((rk) => (
                <option key={rk} value={rk}>
                  {RBAC_ROLE_LABELS[rk]}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2 flex items-end">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 font-bold bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] cyan-glow rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>افزودن کاربر</span>
            </button>
          </div>
        </form>

        {/* Operators & 8 Granular Permission Matrix */}
        <div className="space-y-3">
          {rbacOperators.map((op) => {
            const isActiveUser = op.id === activeOperator.id;
            return (
              <div
                key={op.id}
                className={`glass-subcard p-4 rounded-2xl transition-all space-y-3 ${
                  isActiveUser
                    ? 'active-card-glow border-[#00668A]/55 dark:border-sky-400/50 bg-sky-50/60 dark:bg-sky-400/[0.08]'
                    : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="font-bold text-[#141C27] dark:text-[#F8FAFC] text-sm">
                      {op.fullName}
                    </span>
                    <span className="text-[11px] text-[#00668A] dark:text-[#67E8F9] font-semibold">
                      {RBAC_ROLE_LABELS[op.role]}
                    </span>
                    {op.email && (
                      <span className="text-[11px] font-code text-slate-500 dark:text-[#94A3B8]" dir="ltr">
                        {op.email}
                      </span>
                    )}
                    {isActiveUser && (
                      <span className="text-[11px] font-semibold text-emerald-700 dark:text-[#34D399]">
                        · اپراتور فعال
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={op.role}
                      onChange={(e) => {
                        const nextRole = e.target.value as RbacRoleKey;
                        updateRbacOperator(op.id, {
                          role: nextRole,
                          permissions: { ...RBAC_ROLE_PRESETS[nextRole] },
                        });
                      }}
                      className="px-2.5 py-1 text-[11px] rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
                    >
                      {(Object.keys(RBAC_ROLE_LABELS) as RbacRoleKey[]).map((rk) => (
                        <option key={rk} value={rk}>
                          {RBAC_ROLE_LABELS[rk]}
                        </option>
                      ))}
                    </select>
                    {!isActiveUser && (
                      <button
                        type="button"
                        onClick={() => handleRequestOperatorSwitch(op.id)}
                        className="glass-pill px-2.5 py-1 text-[11px] font-semibold text-[#00668A] dark:text-[#67E8F9] rounded-xl cursor-pointer"
                      >
                        ورود به نقش
                      </button>
                    )}
                    {rbacOperators.length > 1 && !isActiveUser && (
                      <button
                        type="button"
                        onClick={() => deleteRbacOperator(op.id)}
                        title="حذف کاربر"
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-rose-700 dark:hover:text-[#FB7185] hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2.5 border-t border-slate-200/70 dark:border-white/[0.08]">
                  {PERMISSION_LABELS.map(({ key, label }) => (
                    <label
                      key={key}
                      className="inline-flex items-center gap-2 text-[11px] text-slate-700 dark:text-[#CBD5E1] cursor-pointer"
                    >
                      <Checkbox
                        checked={Boolean(op.permissions[key])}
                        onCheckedChange={(checked) =>
                          updateRbacOperator(op.id, {
                            permissions: {
                              ...op.permissions,
                              [key]: checked,
                            },
                          })
                        }
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Audit Activity Log (گزارش ممیزی و تاریخچه عملیات کاربران) */}
      <div
        ref={auditLogRef}
        className={`glass-panel rounded-[24px] p-3 sm:p-6 space-y-4 text-xs scroll-mt-20 transition-all ${
          highlightedSection === 'audit-log' ? 'active-card-glow ring-1 ring-sky-400/40' : ''
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/70 dark:border-white/[0.08] pb-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9]" />
            <div>
              <h2 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
                گزارش ممیزی و تاریخچه عملیات کاربران ({toPersianDigits(auditLogs.length)} رویداد)
              </h2>
              <p className="text-[11px] text-slate-600 dark:text-[#94A3B8] mt-0.5">
                ثبت خودکار تمامی اسناد، فاکتورها، ترخیص واردات، باسکول و تغییرات نرخ ارز به تفکیک اپراتور و ساعت
              </p>
            </div>
          </div>
          <div className="flex w-full flex-col sm:w-auto sm:flex-row items-stretch sm:items-center gap-2 min-w-0">
            <SearchField
              size="sm"
              aria-label="جستجو در گزارش ممیزی"
              value={auditSearch}
              onValueChange={(v) => setAuditSearch(v)}
              placeholder="جستجو در اپراتور، بخش یا شرح..."
              className="w-full sm:w-56"
            />
            <button
              type="button"
              onClick={() =>
                exportToCsv(
                  `billion-audit-log-${profile.fiscalYear}.csv`,
                  ['تاریخ و ساعت', 'اپراتور', 'نقش', 'بخش', 'عملیات', 'شرح جزئیات'],
                  filteredAuditLogs.map((l) => [
                    l.timestamp,
                    l.operatorName,
                    RBAC_ROLE_LABELS[l.operatorRole],
                    l.module,
                    l.action,
                    l.details,
                  ])
                )
              }
              className="glass-pill inline-flex w-full sm:w-auto justify-center items-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl text-[#141C27] dark:text-[#F8FAFC] font-semibold whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#00668A] dark:text-[#67E8F9]" />
              <span>خروجی CSV</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch] max-h-80 overflow-y-auto border border-slate-200/70 dark:border-white/[0.10] rounded-2xl">
          <table className="w-full min-w-[720px] text-right text-xs border-collapse">
            <thead className="sticky top-0 border-b border-slate-200/70 dark:border-white/[0.10] bg-slate-100/85 dark:bg-[#0B131E]/90 backdrop-blur-md text-slate-600 dark:text-[#94A3B8]">
              <tr>
                <th className="py-2.5 px-3 font-semibold">زمان ثبت</th>
                <th className="py-2.5 px-3 font-semibold">اپراتور</th>
                <th className="py-2.5 px-3 font-semibold">بخش</th>
                <th className="py-2.5 px-3 font-semibold">عملیات</th>
                <th className="py-2.5 px-3 font-semibold">شرح ممیزی</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
              {filteredAuditLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500 dark:text-[#94A3B8]">
                    رویدادی مطابق جستجو یافت نشد.
                  </td>
                </tr>
              ) : (
                filteredAuditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-sky-50/60 dark:hover:bg-white/[0.05] transition-colors">
                    <td className="py-2 px-3 font-code text-slate-600 dark:text-[#94A3B8] whitespace-nowrap">
                      {toPersianDigits(log.timestamp)}
                    </td>
                    <td className="py-2 px-3 font-semibold text-[#141C27] dark:text-[#F8FAFC] whitespace-nowrap">
                      {log.operatorName}
                    </td>
                    <td className="py-2 px-3 text-[#00668A] dark:text-[#67E8F9] font-medium whitespace-nowrap">
                      {log.module}
                    </td>
                    <td className="py-2 px-3 font-medium text-[#141C27] dark:text-[#F8FAFC] whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-2 px-3 text-slate-600 dark:text-[#CBD5E1]">{log.details}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Enterprise System Health, 3-Device Offline Sync & Stress Audit Simulator */}
      <EnterpriseAuditPanel
        activeWorkspaceId={localMesh?.selectedPeerId || 'local_workspace'}
        pendingQueueCount={localMesh?.pendingOutboxCount ?? 0}
      />

      {/* Standalone Offline-First PWA Control Center (3 Modes, AES-256-GCM Backups, PBKDF2 Auth, Storage & Safe Updates) */}
      <div ref={offlineFirstRef}>
        <OfflineFirstControlPanel highlighted={highlightedSection === 'offline-first'} />
      </div>

      {/* Local Storage Directory (File System Access API + Dexie) & 3-Device PeerJS Mesh Panel */}
      {localMesh && (
        <div ref={localFolderMeshRef}>
          <LocalStorageMeshSettingsPanel
            localMesh={localMesh}
            highlighted={highlightedSection === 'local-folder-mesh'}
            onOpenQueueMonitor={onOpenQueueMonitor}
          />
        </div>
      )}

      {/* P2P Mesh & Local Backup Sync Conflict Resolution Default Preference */}
      <div className="glass-panel rounded-[24px] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9]" />
            <span className="font-bold text-[#141C27] dark:text-[#F8FAFC] text-sm">
              حل تداخلات همگام‌سازی اسناد بین ۳ دستگاه (P2P Mesh و فایل پشتیبان)
            </span>
          </div>
          {operationalDbStats && (
            <span className="glass-pill font-code text-[11px] px-2.5 py-1 rounded-xl text-slate-600 dark:text-[#CBD5E1]">
              IndexedDB عملیاتی: {toPersianDigits(operationalDbStats.totalRecords)} رکورد · نسخه #
              {toPersianDigits(operationalDbStats.localRevision)}
            </span>
          )}
        </div>

        <p className="text-xs text-slate-600 dark:text-[#94A3B8] leading-5">
          اگر یک سند حسابداری یا فاکتور همزمان روی دو دستگاه ویرایش شود، مشخص کنید سامانه چگونه تصمیم بگیرد:
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => updateConflictDefaultMode('ask')}
            className={`glass-subcard p-3.5 rounded-2xl text-right transition-all space-y-1 cursor-pointer ${
              conflictDefaultMode === 'ask'
                ? 'active-card-glow border-[#00668A]/60 dark:border-sky-400/50 bg-sky-50/70 dark:bg-sky-400/[0.10] text-[#141C27] dark:text-[#F8FAFC]'
                : 'text-slate-700 dark:text-[#CBD5E1] hover:border-sky-400/35'
            }`}
          >
            <div className="font-bold text-xs">همیشه از من بپرس (پیشنهادی)</div>
            <div className="text-[10.5px] text-slate-600 dark:text-[#94A3B8] leading-4">
              نمایش مقایسه اسناد متداخل و ادغام امن دستی به تفکیک رکورد
            </div>
          </button>

          <button
            type="button"
            onClick={() => updateConflictDefaultMode('keep_local')}
            className={`glass-subcard p-3.5 rounded-2xl text-right transition-all space-y-1 cursor-pointer ${
              conflictDefaultMode === 'keep_local'
                ? 'active-card-glow border-emerald-500/60 dark:border-emerald-400/50 bg-emerald-50/70 dark:bg-emerald-400/[0.10] text-[#141C27] dark:text-[#F8FAFC]'
                : 'text-slate-700 dark:text-[#CBD5E1] hover:border-emerald-400/35'
            }`}
          >
            <div className="font-bold text-xs">خودکار: حفظ آخرین تغییر محلی</div>
            <div className="text-[10.5px] text-slate-600 dark:text-[#94A3B8] leading-4">
              در تداخلات آینده، تغییرات این دستگاه اولویت دارد و به همتایان ارسال می‌شود
            </div>
          </button>

          <button
            type="button"
            onClick={() => updateConflictDefaultMode('restore_remote')}
            className={`glass-subcard p-3.5 rounded-2xl text-right transition-all space-y-1 cursor-pointer ${
              conflictDefaultMode === 'restore_remote'
                ? 'active-card-glow border-sky-500/60 dark:border-cyan-400/50 bg-sky-50/70 dark:bg-cyan-400/[0.10] text-[#141C27] dark:text-[#F8FAFC]'
                : 'text-slate-700 dark:text-[#CBD5E1] hover:border-cyan-400/35'
            }`}
          >
            <div className="font-bold text-xs">خودکار: اعمال نسخه جدید همتا (LWW)</div>
            <div className="text-[10.5px] text-slate-600 dark:text-[#94A3B8] leading-4">
              در تداخلات آینده، آخرین تغییر ثبت‌شده در دستگاه همتا اعمال می‌گردد
            </div>
          </button>
        </div>
      </div>

      {/* Multi-Device Concurrency (3 Simultaneous Devices) & Automatic Local Internal Storage Backup */}
      <div
        ref={localBackupRef}
        className={`glass-panel rounded-[24px] p-6 space-y-5 text-xs scroll-mt-20 transition-all ${
          highlightedSection === 'local-backup' ? 'active-card-glow ring-1 ring-sky-400/40' : ''
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200/70 dark:border-white/[0.08] pb-3.5">
          <div className="flex items-start gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-sky-500/15 text-[#00668A] dark:text-[#67E8F9] border border-sky-400/25 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
                پشتیبان‌گیری خودکار روی حافظه داخلی دستگاه و همزمانی بدون تداخل (۳ دستگاه همزمان)
              </h2>
              <p className="text-[11px] text-slate-600 dark:text-[#94A3B8] mt-0.5 leading-5">
                شماره‌گذاری اتمی اسناد، تراکنش اتمی موجودی انبار و کنترل نسخه (_version) از تداخل ورود همزمان روی موبایل مهران، موبایل احسان و لپ‌تاپ مغازه جلوگیری می‌کند. هنگام بستن برنامه به‌صورت خودکار یک پشتیبان در حافظه داخلی این دستگاه ذخیره می‌شود.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void triggerLocalBackupNow(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 font-bold bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] cyan-glow rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              <HardDrive className="w-3.5 h-3.5" />
              <span>پشتیبان فوری روی حافظه دستگاه</span>
            </button>
            <button
              type="button"
              onClick={() => void triggerLocalBackupNow(true)}
              className="glass-pill inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold rounded-xl text-[#141C27] dark:text-[#F8FAFC] whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#00668A] dark:text-[#67E8F9]" />
              <span>ذخیره + دانلود فایل JSON</span>
            </button>
          </div>
        </div>

        {/* Device Identity & Auto-Backup Toggle */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="glass-subcard p-4 rounded-2xl space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#141C27] dark:text-[#F8FAFC] flex items-center gap-1.5">
                <Laptop className="w-3.5 h-3.5 text-[#00668A] dark:text-[#67E8F9]" />
                <span>هویت این دستگاه در ثبت همزمان</span>
              </span>
              <span className="font-code text-[11px] text-slate-500 dark:text-[#94A3B8]">
                ID: {deviceId.slice(-8)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                value={deviceNameInput}
                onChange={(e) => setDeviceNameInput(e.target.value)}
                placeholder="مثلاً: کامپیوتر دفتر، تبلت انبار، گوشی مدیر..."
                className="flex-1 px-3 py-1.5 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
              />
              <button
                type="button"
                onClick={() => setDeviceLabel(deviceNameInput)}
                className="px-3.5 py-1.5 font-bold bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] cyan-glow rounded-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                ثبت نام دستگاه
              </button>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-[#94A3B8]">
              نام دستگاه در تاریخچه ممیزی و هر ویرایش همزمان ثبت می‌شود تا تداخلی میان کاربران ۳ دستگاه رخ ندهد.
            </p>
          </div>

          <div className="glass-subcard p-4 rounded-2xl flex flex-col justify-between gap-2.5">
            <div className="flex items-start gap-2.5">
              <Switch
                checked={autoBackupOnClose}
                onCheckedChange={(checked) => setAutoBackupOnClose(checked)}
                aria-label="پشتیبان‌گیری خودکار در حافظه داخلی هنگام بستن برنامه"
              />
              <div>
                <div className="font-bold text-[#141C27] dark:text-[#F8FAFC]">
                  پشتیبان‌گیری خودکار در حافظه داخلی هنگام بستن برنامه (و پس از تغییرات)
                </div>
                <div className="text-[11px] text-slate-600 dark:text-[#94A3B8] mt-0.5">
                  قبل از بسته شدن تب، خروج از اپلیکیشن موبایل/دسکتاپ یا پس از ثبت اسناد، آخرین نسخه کامل به‌طور خودکار در حافظه داخلی (IndexedDB + بافر خروجی) ذخیره می‌شود.
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between text-[11px] pt-2 border-t border-slate-200/70 dark:border-white/[0.08] text-slate-600 dark:text-[#94A3B8]">
              <span>تعداد نسخه‌های ذخیره‌شده روی این دستگاه:</span>
              <span className="font-code font-bold text-[#00668A] dark:text-[#67E8F9]">
                {toPersianDigits(localSnapshots.length)} نسخه ·{' '}
                {lastLocalBackupAt ? `آخرین: ${toPersianDigits(lastLocalBackupAt)}` : 'آماده'}
              </span>
            </div>
          </div>
        </div>

        {/* Local Device Snapshots Table */}
        <div className="overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch] border border-slate-200/70 dark:border-white/[0.10] rounded-2xl">
          <table className="w-full min-w-[760px] text-right text-xs border-collapse">
            <thead className="border-b border-slate-200/70 dark:border-white/[0.10] bg-slate-100/85 dark:bg-[#0B131E]/90 backdrop-blur-md text-slate-600 dark:text-[#94A3B8]">
              <tr>
                <th className="py-2.5 px-3 font-semibold">تاریخ و ساعت ذخیره</th>
                <th className="py-2.5 px-3 font-semibold">نحوه ثبت</th>
                <th className="py-2.5 px-3 font-semibold">دستگاه</th>
                <th className="py-2.5 px-3 font-semibold">آمار اطلاعات</th>
                <th className="py-2.5 px-3 font-semibold">حجم</th>
                <th className="py-2.5 px-3 text-left font-semibold">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
              {localSnapshots.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-5 text-center text-slate-500 dark:text-[#94A3B8]">
                    هنوز نسخه پشتیبانی در حافظه داخلی ثبت نشده است — روی دکمه «پشتیبان فوری» کلیک کنید یا هنگام بستن برنامه به‌صورت خودکار ذخیره می‌شود.
                  </td>
                </tr>
              ) : (
                localSnapshots.map((snap) => (
                  <tr key={snap.id} className="hover:bg-sky-50/60 dark:hover:bg-white/[0.05] transition-colors">
                    <td className="py-2.5 px-3 font-code font-semibold text-[#141C27] dark:text-[#F8FAFC] whitespace-nowrap">
                      {toPersianDigits(snap.savedAtShamsi)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          snap.reason === 'before_close'
                            ? 'text-sky-700 dark:text-sky-300'
                            : snap.reason === 'manual'
                              ? 'text-[#00668A] dark:text-[#67E8F9]'
                              : 'text-slate-600 dark:text-[#CBD5E1]'
                        }`}
                      >
                        {snap.reason === 'before_close'
                          ? 'خودکار هنگام خروج'
                          : snap.reason === 'manual'
                            ? 'ذخیره دستی'
                            : 'خودکار پس از تغییر'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 dark:text-[#CBD5E1]">
                      {snap.deviceLabel}
                    </td>
                    <td className="py-2.5 px-3 font-code tabular-nums text-slate-600 dark:text-[#94A3B8] whitespace-nowrap">
                      {toPersianDigits(snap.voucherCount)} سند ·{' '}
                      {toPersianDigits(snap.invoiceCount)} فاکتور ·{' '}
                      {toPersianDigits(snap.productCount)} کالا
                    </td>
                    <td className="py-2.5 px-3 font-code tabular-nums text-slate-500 dark:text-[#94A3B8] whitespace-nowrap">
                      {toPersianDigits(snap.sizeKb)} KB
                    </td>
                    <td className="py-2.5 px-3 text-left whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void restoreFromLocalSnapshot(snap.id)}
                          className="glass-pill inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#00668A] dark:text-[#67E8F9] rounded-xl cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>بازیابی</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeLocalSnapshot(snap.id)}
                          title="حذف از حافظه دستگاه"
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-rose-700 dark:hover:text-[#FB7185] hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <SafetyBackupManagerPanel />
      </div>

      {/* Backup & Restore Center */}
      <div
        ref={jsonBackupRef}
        className={`glass-panel rounded-[24px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 scroll-mt-20 transition-all ${
          highlightedSection === 'json-backup' ? 'active-card-glow ring-1 ring-sky-400/40' : ''
        }`}
      >
        <div className="flex items-start gap-3">
          <HardDrive className="w-5 h-5 text-[#00668A] dark:text-[#67E8F9] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
              پشتیبان‌گیری و بازیابی اطلاعات حسابداری (JSON)
            </h3>
            <p className="text-xs text-slate-600 dark:text-[#94A3B8] leading-5">
              دریافت نسخه پشتیبان کامل از کدینگ، اسناد، فاکتورها، انبار نخ، طرف‌حساب‌ها، چک‌ها، پرسنل و اموال جهت بایگانی یا انتقال به دستگاه دیگر.
            </p>
          </div>
        </div>
        <div className="flex w-full sm:w-auto flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-bold bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] cyan-glow rounded-xl transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>دریافت پشتیبان</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full sm:w-auto min-h-[44px] glass-pill inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl text-[#141C27] dark:text-[#F8FAFC] whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9]" />
            <span>بازیابی فایل</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleRestoreBackup}
            className="hidden"
          />
        </div>
      </div>

      {/* Native PWA Notifications Center (Web Notifications API) */}
      {nativeNotifications && (
        <div ref={notificationsRef} className="scroll-mt-20">
          <NativeNotificationsPanel
            controller={nativeNotifications}
            urgentChequeCount={urgentChequeCount}
            draftVoucherCount={draftVoucherCount}
            highlighted={highlightedSection === 'notifications'}
            onNavigate={onNavigate}
            showToast={showToast}
          />
        </div>
      )}

      {/* Manual application update */}
      <div className="glass-panel rounded-[24px] p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <RefreshCw className="w-5 h-5 text-[#00668A] dark:text-[#67E8F9] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">دریافت و اعمال دستی بروزرسانی برنامه</h3>
              <p className="text-xs text-slate-600 dark:text-[#94A3B8] leading-5">
                نسخه جدید سرویس‌ورکر PWA را بررسی و در صورت وجود، پس از تهیه پشتیبان ایمنی در IndexedDB دریافت و اعمال می‌کند.
              </p>
            </div>
          </div>
          <GlisseButton
            type="button"
            variant="filled"
            tint="#00668A"
            loading={manualUpdateBusy}
            disabled={manualUpdateBusy}
            icon={<RefreshCw />}
            onClick={() => void handleManualAppUpdate()}
            className="whitespace-nowrap shrink-0"
          >
            {manualUpdateBusy ? 'در حال بررسی و بروزرسانی...' : 'بررسی و دریافت بروزرسانی'}
          </GlisseButton>
        </div>
        {manualUpdateBusy && (
          <Progress aria-label="در حال بررسی و اعمال بروزرسانی برنامه" />
        )}
      </div>

      {/* PWA & Desktop App Installation Center */}
      <div
        ref={pwaRef}
        className={`glass-panel rounded-[24px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 scroll-mt-20 transition-all ${
          highlightedSection === 'pwa' ? 'active-card-glow ring-1 ring-sky-400/40' : ''
        }`}
      >
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
            نصب اپلیکیشن دسکتاپ و موبایل (PWA) برای کارکنان
          </h3>
          <p className="text-xs text-slate-600 dark:text-[#94A3B8] leading-5">
            این سامانه به‌صورت کامل از استاندارد PWA (Service Worker، کش آفلاین و میانبرهای سریع) پشتیبانی می‌کند و بدون نیاز به فروشگاه نرم‌افزاری روی ویندوز، مک، اندروید و آیفون نصب می‌شود.
          </p>
        </div>
        <PWAInstallButton />
      </div>

      {/* Comprehensive Multi-Layer Reset & Factory Wipe Center */}
      <SystemResetCenter
        localMesh={localMesh}
        onDownloadBackupBeforeReset={handleDownloadBackup}
      />

      {/* Security Reminder */}
      <div className="glass-subcard p-4 rounded-2xl flex items-start gap-3 text-xs text-slate-600 dark:text-[#94A3B8]">
        <ShieldCheck className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9] shrink-0 mt-0.5" />
        <span>
          ذخیره‌سازی کاملاً محلی در IndexedDB با پشتیبانی از پشتیبان رمزنگاری‌شده AES-256-GCM، همگام‌سازی مستقیم P2P بین ۳ دستگاه، کنترل تراز دوبل اسناد و قفل اسناد دائم پیاده‌سازی شده‌اند.
        </span>
      </div>
    </div>
  );
};
