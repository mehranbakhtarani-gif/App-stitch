import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, MotionConfig } from 'framer-motion';
import {
  BarChart3,
  Bell,
  BellOff,
  BellRing,
  BookOpen,
  Briefcase,
  Calculator,
  Camera,
  CheckCircle2,
  ChevronDown,
  Coins,
  Command,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  HardDrive,
  Landmark,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  Maximize2,
  Menu,
  Minimize2,
  Moon,
  Network,
  Package,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Ship,
  SlidersHorizontal,
  Store,
  Sun,
  TrendingUp,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import { ModuleSkeletonFallback, DrawerSkeletonFallback } from './components/UnifiedSkeletons';
import { useGlobalTableCrosshairEngine } from './components/TableFocusWrapper';
import { SmartBreadcrumbBar, VisitedNavEntry } from './components/SmartBreadcrumbBar';
import { InteractiveOnboardingTour } from './components/InteractiveOnboardingTour';
import {
  AppearanceStudioPopover,
  useAppearancePreferences,
  usePrivacyBlurMode,
} from './components/AppearanceStudioPopover';
import { ActiveModule } from './types/accounting';
import { useAccounting } from './context/AccountingContext';
import { DashboardView } from './components/DashboardView';
import { MobileQuickEntrySheet } from './components/MobileQuickEntrySheet';
import { MeshInitialSetupModal } from './components/MeshInitialSetupModal';
import { HeaderMeshStatusWidget } from './components/HeaderMeshStatusWidget';
import { SyncConflictResolutionModal } from './components/SyncConflictResolutionModal';
import { SessionLockModal } from './components/SessionLockModal';
import {
  hasConfiguredSessionPin,
  loadSessionLockConfig,
  SESSION_LOCK_CONFIG_EVENT,
} from './lib/sessionLock';
import { OfflineIndicator, PwaInstallPromptBanner, PwaUpdateBanner } from './components/PWAInstallButton';
import { TableDensityToggle } from './components/TableDensityToggle';
import { WorkspaceTabsBar } from './components/WorkspaceTabsBar';
import {
  TOPBAR_BUTTON_KEYS,
  TOPBAR_GLASS_OPTIONS,
  TOPBAR_PRESETS,
  TopBarPresetId,
  countVisibleTopBarButtons,
  detectActiveTopBarPreset,
  useTopBarPreferences,
} from './lib/topBarPreferences';
import { useTableDensity } from './lib/accountingUx';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { useLocalFirstMeshSync } from './hooks/useLocalFirstMeshSync';
import {
  loadSyncConflictDefaultMode,
  saveSyncConflictDefaultMode,
  syncConflictModeToCloudPolicy,
  type SyncConflictDefaultMode,
} from './lib/syncConflictResolver';
import { Z_LAYER } from './lib/zIndex';
import financeDirectorAvatar from './assets/images/avatar_finance_director_1795265732394.jpg';

import {
  loadAccountsView,
  loadAuditView,
  loadBrandStudioView,
  loadCorporateView,
  loadCurrenciesView,
  loadFinanceOpsView,
  loadImportAndSubcontractView,
  loadInventoryView,
  loadInvoicesView,
  loadOfflineQueueMonitorDrawer,
  loadOfflineSmartGuideDrawer,
  loadPartiesView,
  loadPrintPreviewModal,
  loadReportsView,
  loadSettingsView,
  loadSmartCopilotDrawer,
  loadSystemHealthDrawer,
  loadTreasuryView,
  loadUniversalExcelImportModal,
  loadVouchersView,
  loadWarehouseCrmOpsView,
  prefetchDrawer,
  prefetchModule,
  startIdleModulePrefetch,
} from './lib/modulePreloader';

// Lazy-loaded secondary views & drawers backed by the shared prefetch cache (instant switch once warm)
const InvoicesView = lazy(loadInvoicesView);
const VouchersView = lazy(loadVouchersView);
const AuditView = lazy(loadAuditView);
const AccountsView = lazy(loadAccountsView);
const PartiesView = lazy(loadPartiesView);
const InventoryView = lazy(loadInventoryView);
const TreasuryView = lazy(loadTreasuryView);
const CorporateView = lazy(loadCorporateView);
const ReportsView = lazy(loadReportsView);
const BrandStudioView = lazy(loadBrandStudioView);
const SettingsView = lazy(loadSettingsView);
const CurrenciesView = lazy(loadCurrenciesView);
const ImportAndSubcontractView = lazy(loadImportAndSubcontractView);
const FinanceOpsView = lazy(loadFinanceOpsView);
const WarehouseCrmOpsView = lazy(loadWarehouseCrmOpsView);
const SmartCopilotDrawer = lazy(loadSmartCopilotDrawer);
const SystemHealthDrawer = lazy(loadSystemHealthDrawer);
const OfflineQueueMonitorDrawer = lazy(loadOfflineQueueMonitorDrawer);
const OfflineSmartGuideDrawer = lazy(loadOfflineSmartGuideDrawer);
const UniversalExcelImportModal = lazy(loadUniversalExcelImportModal);
const PrintPreviewModal = lazy(loadPrintPreviewModal);
import { ExitConfirmationModal } from './components/ui/ExitConfirmationModal';
import { FlyToTargetOverlay } from './components/ui/UxPhysicsPrimitives';
import { initGlobalOriginAwarenessTracker } from './lib/uxMotionPrinciples';

function mapActiveModuleToExcelEntity(
  mod: ActiveModule
): 'parties' | 'products' | 'accounts' | 'vouchers' | 'invoices' | 'cheques' | 'employees' | 'costCenters' {
  switch (mod) {
    case 'parties':
      return 'parties';
    case 'inventory':
    case 'warehouse-crm':
      return 'products';
    case 'accounts':
      return 'accounts';
    case 'vouchers':
    case 'audit':
    case 'finance-ops':
      return 'vouchers';
    case 'invoices':
    case 'commercial':
      return 'invoices';
    case 'treasury':
    case 'currencies':
      return 'cheques';
    case 'corporate':
      return 'employees';
    default:
      return 'parties';
  }
}

// Unified Shimmer Skeletons are imported from ./components/UnifiedSkeletons
import { useNativeNotifications } from './hooks/useNativeNotifications';
import { ShortcutHelpModal } from './components/ShortcutHelpModal';
import { FloatingTapeCalculator } from './components/FloatingTapeCalculator';
import { SmartAlertsActivityDrawer } from './components/SmartAlertsActivityDrawer';
import { SmartGlobalSearchModal } from './components/SmartGlobalSearch';
import { AccountingActionPalette } from './components/AccountingActionPalette';
import { UndoHistoryToast } from './components/UndoHistoryToast';
import {
  getBreadcrumbLabel,
} from './lib/holooMenuTree';
import { toPersianDigits } from './shared/format';
import { computeChequeAlerts, useChequeAlertPreferences } from './lib/chequeAlerts';
import { RBAC_ROLE_LABELS } from './lib/enterpriseAccounting';

interface SidebarNavItem {
  id: string;
  label: string;
  module: ActiveModule;
  intent?: string;
  subKey?: string;
  icon: React.ComponentType<{ className?: string }>;
  dotAccent?: boolean;
  shortcut?: string;
}

interface SidebarNavSection {
  id: string;
  title: string;
  items: SidebarNavItem[];
}

const VIDEO_SIDEBAR_SECTIONS: SidebarNavSection[] = [
  {
    id: 'analytics',
    title: 'تحلیل و گزارش',
    items: [
      { id: 'overview', label: 'داشبورد', module: 'dashboard', intent: 'executive', subKey: 'dash-overview', icon: LayoutDashboard, shortcut: 'F10' },
      { id: 'insights', label: 'تحلیل نقدینگی', module: 'dashboard', intent: 'analytics', subKey: 'dash-analytics', icon: TrendingUp, dotAccent: true },
      { id: 'reports', label: 'گزارش‌های مالی', module: 'reports', subKey: 'rep-trial', icon: BarChart3, shortcut: 'F9' },
      { id: 'audit', label: 'حسابرسی و کنترل', module: 'audit', subKey: 'audit-center', icon: ShieldCheck },
    ],
  },
  {
    id: 'finance',
    title: 'مالی، خزانه و اسناد',
    items: [
      { id: 'vouchers', label: 'اسناد حسابداری', module: 'vouchers', subKey: 'voucher-list', icon: BookOpen, shortcut: 'F3' },
      { id: 'accounts', label: 'کدینگ حساب‌ها', module: 'accounts', subKey: 'accounts-tree', icon: FileText },
      { id: 'treasury', label: 'خزانه و چک‌ها', module: 'treasury', subKey: 'tr-cheques', icon: Landmark, shortcut: 'F7' },
      { id: 'currencies', label: 'ارز و تسعیر', module: 'currencies', subKey: 'fx-rates', icon: Coins },
      { id: 'finance-ops', label: 'تنخواه، وام و دوره‌ای', module: 'finance-ops', subKey: 'fin-petty', icon: Layers },
    ],
  },
  {
    id: 'commerce',
    title: 'فروش، انبار و بازرگانی',
    items: [
      { id: 'invoices', label: 'فاکتورها و فروش', module: 'invoices', subKey: 'inv-sale', icon: Receipt, shortcut: 'F2' },
      { id: 'parties', label: 'طرف‌حساب‌ها', module: 'parties', subKey: 'parties', icon: Users, shortcut: 'F5' },
      { id: 'inventory', label: 'انبار و کالا', module: 'inventory', subKey: 'inv-products', icon: Package, shortcut: 'F6' },
      { id: 'warehouse-crm', label: 'انبار تخصصی و اقساط', module: 'warehouse-crm', subKey: 'wcrm-hub', icon: Store },
      { id: 'commercial', label: 'بازرگانی و واردات', module: 'commercial', subKey: 'com-import', icon: Ship },
    ],
  },
  {
    id: 'workspace',
    title: 'سازمان و تنظیمات',
    items: [
      { id: 'corporate', label: 'حقوق و عملیات', module: 'corporate', subKey: 'corp-payroll', icon: Briefcase, shortcut: 'F8' },
      { id: 'studio', label: 'استودیو برند', module: 'studio', subKey: 'tool-studio', icon: Palette },
      { id: 'settings', label: 'تنظیمات سیستم', module: 'settings', subKey: 'tool-settings', icon: Settings },
    ],
  },
];

const ALL_MODULES: ActiveModule[] = [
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
  'finance-ops',
  'warehouse-crm',
  'reports',
  'studio',
  'settings',
];



export default function App() {
  const {
    profile,
    updateProfilePhoto,
    accounts,
    parties,
    cheques,
    trialBalance,
    auditReport,
    activeOperator,
    deviceLabel,
    localSnapshots,
    lastLocalBackupAt,
    triggerLocalBackupNow,
    toast,
    showToast,
    audioEnabled,
    setAudioEnabled,
    setCurrencyUnit,
    createPreUpdateSafetyBackup,
  } = useAccounting();

  useGlobalTableCrosshairEngine();
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 480;
  });
  const [isOverlaySidebarViewport, setIsOverlaySidebarViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 768;
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileQuickEntryOpen, setMobileQuickEntryOpen] = useState(false);
  const mobileDrawerPanelRef = useRef<HTMLDivElement | null>(null);
  const mobileDrawerTouchRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    lastDeltaX: number;
    axisLocked: 'x' | 'y' | null;
  } | null>(null);

  useEffect(() => {
    const panel = mobileDrawerPanelRef.current;
    if (!panel) return;
    panel.removeAttribute('data-dragging');
    panel.style.transform = '';
  }, [mobileMenuOpen]);

  const handleMobileDrawerTouchStart = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (!mobileMenuOpen || e.touches.length !== 1) return;
    const touch = e.touches[0];
    mobileDrawerTouchRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: performance.now(),
      lastDeltaX: 0,
      axisLocked: null,
    };
  }, [mobileMenuOpen]);

  const handleMobileDrawerTouchMove = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    const state = mobileDrawerTouchRef.current;
    const panel = mobileDrawerPanelRef.current;
    if (!state || !panel || e.touches.length !== 1) return;

    const touch = e.touches[0];
    const deltaX = touch.clientX - state.startX;
    const deltaY = touch.clientY - state.startY;
    const absX = Math.abs(deltaX);
    const absY = Math.abs(deltaY);

    if (state.axisLocked === null) {
      if (absX < 8 && absY < 8) return;
      if (deltaX > 8 && absX > absY * 1.15) {
        state.axisLocked = 'x';
        panel.setAttribute('data-dragging', 'true');
      } else {
        state.axisLocked = 'y';
        return;
      }
    }

    if (state.axisLocked !== 'x') return;
    const clampedX = Math.max(0, deltaX);
    state.lastDeltaX = clampedX;
    panel.style.transform = `translate3d(${clampedX}px, 0, 0)`;
  }, []);

  const handleMobileDrawerTouchEnd = useCallback(() => {
    const state = mobileDrawerTouchRef.current;
    const panel = mobileDrawerPanelRef.current;
    mobileDrawerTouchRef.current = null;
    if (!state || !panel) return;

    const wasHorizontal = state.axisLocked === 'x';
    const draggedX = state.lastDeltaX;
    const elapsed = Math.max(1, performance.now() - state.startTime);
    const velocity = draggedX / elapsed;

    panel.removeAttribute('data-dragging');
    panel.style.transform = '';

    if (wasHorizontal && (draggedX > 64 || (draggedX > 28 && velocity > 0.45))) {
      setMobileMenuOpen(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mqCompact = window.matchMedia('(max-width: 479px)');
    const mqOverlay = window.matchMedia('(max-width: 767px)');
    const syncCompact = () => setIsCompactViewport(mqCompact.matches);
    const syncOverlay = () => setIsOverlaySidebarViewport(mqOverlay.matches);
    const onOverlayChange = (ev: MediaQueryListEvent) => {
      setIsOverlaySidebarViewport(ev.matches);
      if (!ev.matches) {
        setMobileMenuOpen(false);
      }
    };
    syncCompact();
    syncOverlay();
    mqCompact.addEventListener('change', syncCompact);
    mqOverlay.addEventListener('change', onOverlayChange);
    return () => {
      mqCompact.removeEventListener('change', syncCompact);
      mqOverlay.removeEventListener('change', onOverlayChange);
    };
  }, []);

  const [showExitConfirmModal, setShowExitConfirmModal] = useState(false);
  const [isExitingWithBackup, setIsExitingWithBackup] = useState(false);
  const allowExitRef = useRef(false);
  const popStateHandlerRef = useRef<((e: PopStateEvent) => void) | null>(null);

  useEffect(() => {
    allowExitRef.current = false;
    try {
      if (!window.history.state?.billionExitGuard) {
        window.history.pushState({ billionExitGuard: true }, '', window.location.href);
      }
    } catch {
      // Ignore history API restrictions in sandboxed environments
    }

    const handlePopState = () => {
      if (allowExitRef.current) return;
      setShowExitConfirmModal(true);
    };

    const handlePageShow = () => {
      if (allowExitRef.current) {
        allowExitRef.current = false;
        try {
          if (!window.history.state?.billionExitGuard) {
            window.history.pushState({ billionExitGuard: true }, '', window.location.href);
          }
        } catch {
          // ignore
        }
        if (popStateHandlerRef.current) {
          window.removeEventListener('popstate', popStateHandlerRef.current);
        }
        popStateHandlerRef.current = handlePopState;
        window.addEventListener('popstate', handlePopState);
      }
    };

    popStateHandlerRef.current = handlePopState;
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('pageshow', handlePageShow);
      popStateHandlerRef.current = null;
    };
  }, []);

  const performCleanExit = useCallback(() => {
    allowExitRef.current = true;
    setShowExitConfirmModal(false);
    setIsExitingWithBackup(false);

    if (popStateHandlerRef.current) {
      window.removeEventListener('popstate', popStateHandlerRef.current);
      popStateHandlerRef.current = null;
    }

    // Attempt direct close first (works natively in installed PWAs / standalone windows)
    try {
      window.close();
    } catch {
      // ignore
    }

    // Step back past our root entry so Android WebAPK / mobile browsers close/exit cleanly
    // without triggering any native beforeunload warning or getting stuck on about:blank
    try {
      const stepsBack = window.history.state?.billionExitGuard ? -2 : -1;
      window.history.go(stepsBack);
    } catch {
      try {
        window.history.back();
      } catch {
        // ignore
      }
    }

    // Fallback if browser security refuses closing a standalone single-entry tab
    window.setTimeout(() => {
      if (document.visibilityState === 'visible') {
        try {
          window.close();
        } catch {
          // ignore
        }
        showToast('خروج امن انجام شد؛ در صورت باز ماندن تب، می‌توانید آن را ببندید.', 'neutral');
      }
    }, 550);
  }, [showToast]);

  const handleExitWithBackup = useCallback(async () => {
    if (isExitingWithBackup) return;
    setIsExitingWithBackup(true);
    try {
      await triggerLocalBackupNow(true);
      // Give the browser a brief moment to initiate the JSON download before exiting
      await new Promise((resolve) => window.setTimeout(resolve, 450));
    } catch {
      // Even if download was blocked, proceed with clean exit
    }
    performCleanExit();
  }, [isExitingWithBackup, performCleanExit, triggerLocalBackupNow]);

  const handleCancelExit = useCallback(() => {
    if (isExitingWithBackup) return;
    setShowExitConfirmModal(false);
    try {
      if (!window.history.state?.billionExitGuard) {
        window.history.pushState({ billionExitGuard: true }, '', window.location.href);
      }
    } catch {
      // ignore
    }
  }, [isExitingWithBackup]);

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('apex_sidebar_collapsed_v1');
      if (saved === 'true') return true;
      if (saved === 'false') return false;
      return false;
    } catch {
      return false;
    }
  });
  const [zenTableMode, setZenTableMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('holoo_zen_table_mode_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [showOnboardingTour, setShowOnboardingTour] = useState(false);
  const [navHistory, setNavHistory] = useState<VisitedNavEntry[]>([
    { module: 'dashboard', subKey: null, label: 'داشبورد اجرایی و نمای کل' },
  ]);
  const toggleSidebarCollapsed = useCallback(() => {
    const next = !sidebarCollapsed;
    setSidebarCollapsed(next);
    try {
      window.localStorage.setItem('apex_sidebar_collapsed_v1', String(next));
    } catch {
      // ignore
    }
  }, [sidebarCollapsed]);
  const handleToggleSidebarMode = useCallback(() => {
    if (isOverlaySidebarViewport) {
      setMobileMenuOpen((prev) => !prev);
      return;
    }
    toggleSidebarCollapsed();
  }, [isOverlaySidebarViewport, toggleSidebarCollapsed]);
  const isSideRailCollapsed = isOverlaySidebarViewport || sidebarCollapsed;
  const isSidebarMenuExpanded = isOverlaySidebarViewport ? mobileMenuOpen : !sidebarCollapsed;
  const toggleZenTableMode = useCallback(() => {
    const next = !zenTableMode;
    setZenTableMode(next);
    try {
      window.localStorage.setItem('holoo_zen_table_mode_v1', String(next));
    } catch {
      // ignore
    }
    showToast(
      next
        ? 'حالت تمام‌عرض جداول فعال شد (Alt+F برای بازگشت به نمای استاندارد).'
        : 'نوار کناری و عرض استاندارد صفحه بازیابی شد.'
    );
  }, [zenTableMode, showToast]);
  const [hoveredSlimTip, setHoveredSlimTip] = useState<{
    item: SidebarNavItem;
    badge: number;
    top: number;
    right: number;
  } | null>(null);
  useEffect(() => {
    if (!sidebarCollapsed) setHoveredSlimTip(null);
  }, [sidebarCollapsed]);

  const isOnline = useOnlineStatus();
  const localMesh = useLocalFirstMeshSync();
  const [conflictDefaultMode, setConflictDefaultModeState] = useState<SyncConflictDefaultMode>(() =>
    loadSyncConflictDefaultMode()
  );
  const conflictPolicy = useMemo(
    () => syncConflictModeToCloudPolicy(conflictDefaultMode),
    [conflictDefaultMode]
  );
  const updateConflictDefaultMode = useCallback((mode: SyncConflictDefaultMode) => {
    saveSyncConflictDefaultMode(mode);
    setConflictDefaultModeState(mode);
  }, []);

  const { prefs: chequeAlertPrefs } = useChequeAlertPreferences();

  const chequeAlertSummary = useMemo(
    () =>
      computeChequeAlerts({
        cheques,
        accounts,
        trialBalance,
        parties,
        leadDays: chequeAlertPrefs.leadDays,
        snoozedMap: chequeAlertPrefs.snoozedMap,
      }),
    [cheques, accounts, trialBalance, parties, chequeAlertPrefs.leadDays, chequeAlertPrefs.snoozedMap]
  );


  const [activeModule, setActiveModule] = useState<ActiveModule>('dashboard');
  const [moduleIntent, setModuleIntent] = useState<string | undefined>(undefined);
  const [activeSubKey, setActiveSubKey] = useState<string | null>(null);
  const [themeMode, setThemeMode] = useState<'dark' | 'light' | 'paper'>(() => {
    if (typeof window === 'undefined') return 'dark';
    const saved = window.localStorage.getItem('holoo_theme_mode');
    if (saved === 'light' || saved === 'paper' || saved === 'dark') return saved;
    return 'dark'; // Dark Mode Default matching Zenith reference
  });
  const darkMode = themeMode === 'dark';
  const [appearancePrefs, updateAppearancePrefs] = useAppearancePreferences();
  const { privacyBlur, togglePrivacyBlur } = usePrivacyBlurMode();
  const [topBarPrefs, updateTopBarPrefs, applyTopBarPreset, resetTopBarPrefs] =
    useTopBarPreferences();

  // Option 8: Sync active currency unit (IRR/IRT) to root attribute for currency-aware visual cues
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.currencyUnit = profile.currencyUnit;
    }
  }, [profile.currencyUnit]);

  // Option 5: Persisted Resizable Desktop Sidebar Width (210px - 340px, double-click resets to 256px)
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    if (typeof window === 'undefined') return 256;
    const saved = Number(window.localStorage.getItem('apex_sidebar_width_v1'));
    return Number.isFinite(saved) && saved >= 210 && saved <= 340 ? saved : 256;
  });
  const [isResizingSidebar, setIsResizingSidebar] = useState(false);

  const handleSidebarResizeStart = useCallback(
    (ev: React.PointerEvent<HTMLDivElement>) => {
      if (sidebarCollapsed) return;
      ev.preventDefault();
      const startX = ev.clientX;
      const startWidth = sidebarWidth;
      setIsResizingSidebar(true);
      document.body.style.cursor = 'col-resize';
      let latest = startWidth;

      const onMove = (moveEv: PointerEvent) => {
        // In RTL, sidebar is on the right edge: dragging left widens it
        const delta = startX - moveEv.clientX;
        latest = Math.max(210, Math.min(340, Math.round(startWidth + delta)));
        setSidebarWidth(latest);
      };
      const onUp = () => {
        setIsResizingSidebar(false);
        document.body.style.cursor = '';
        try {
          window.localStorage.setItem('apex_sidebar_width_v1', String(latest));
        } catch {
          // ignore
        }
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [sidebarCollapsed, sidebarWidth]
  );

  const runThemeTransition = useCallback((update: () => void) => {
    if (typeof document === 'undefined') {
      update();
      return;
    }
    const root = document.documentElement;
    const isReduced =
      root.dataset.renderQuality === 'max_performance' ||
      root.dataset.perfTier === 'eco' ||
      root.dataset.reduceMotion === 'on';

    if (isReduced) {
      update();
      return;
    }

    const docWithTransition = document as Document & {
      startViewTransition?: (cb: () => void) => {
        ready?: Promise<void>;
        updateCallbackDone?: Promise<void>;
        finished?: Promise<void>;
      };
    };
    if (
      document.visibilityState === 'visible' &&
      typeof docWithTransition.startViewTransition === 'function'
    ) {
      try {
        const transition = docWithTransition.startViewTransition(() => {
          update();
        });
        transition?.ready?.catch(() => {});
        transition?.updateCallbackDone?.catch(() => {});
        transition?.finished?.catch(() => {});
        return;
      } catch {
        // Fallback to CSS cross-fade below
      }
    }

    root.classList.add('apex-theme-morphing');
    update();
    window.setTimeout(() => {
      root.classList.remove('apex-theme-morphing');
    }, 420);
  }, []);

  const applyThemeMode = useCallback(
    (next: 'dark' | 'light' | 'paper') => {
      runThemeTransition(() => setThemeMode(next));
    },
    [runThemeTransition]
  );

  const cycleThemeMode = useCallback(() => {
    const next: 'dark' | 'light' | 'paper' =
      themeMode === 'dark' ? 'light' : themeMode === 'light' ? 'paper' : 'dark';
    runThemeTransition(() => {
      setThemeMode(next);
    });
    showToast(
      next === 'paper'
        ? 'پوسته «کاغذ حسابداری» (مناسب کار طولانی) فعال شد.'
        : next === 'light'
          ? 'پوسته روشن فعال شد.'
          : 'پوسته تاریک فعال شد.'
    );
  }, [themeMode, showToast, runThemeTransition]);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showActionPalette, setShowActionPalette] = useState(false);
  const [showQuickAuditPrint, setShowQuickAuditPrint] = useState(false);
  const [showCalculator, setShowCalculator] = useState(false);
  const [showAlertsDrawer, setShowAlertsDrawer] = useState(false);
  const [showCopilot, setShowCopilot] = useState(false);
  const [showHealthDrawer, setShowHealthDrawer] = useState(false);
  const [showQueueMonitor, setShowQueueMonitor] = useState(false);
  const [showOfflineGuide, setShowOfflineGuide] = useState(false);
  const [showUniversalExcelImport, setShowUniversalExcelImport] = useState(false);
  const [showToolsMenu, setShowToolsMenu] = useState(false);
  const [toolsPopoverTab, setToolsPopoverTab] = useState<'tools' | 'customize'>('tools');
  const [showQuickCreateMenu, setShowQuickCreateMenu] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [showCloudPopover, setShowCloudPopover] = useState(false);
  const [sessionLocked, setSessionLocked] = useState(false);
  const [sessionLockReason, setSessionLockReason] = useState<'idle' | 'manual'>('idle');
  const [sessionLockConfig, setSessionLockConfig] = useState(() => loadSessionLockConfig());
  const [avatarError, setAvatarError] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const syncLockConfig = () => setSessionLockConfig(loadSessionLockConfig());
    window.addEventListener(SESSION_LOCK_CONFIG_EVENT, syncLockConfig);
    return () => window.removeEventListener(SESSION_LOCK_CONFIG_EVENT, syncLockConfig);
  }, []);

  useEffect(() => {
    if (sessionLocked) return;
    if (sessionLockConfig.idleMinutes <= 0 || !hasConfiguredSessionPin(sessionLockConfig)) return;
    const timeoutMs = sessionLockConfig.idleMinutes * 60 * 1000;
    let timer = window.setTimeout(() => {
      setSessionLockReason('idle');
      setSessionLocked(true);
    }, timeoutMs);
    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setSessionLockReason('idle');
        setSessionLocked(true);
      }, timeoutMs);
    };
    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [sessionLocked, sessionLockConfig]);

  const handleAvatarFileChange = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('لطفاً یک فایل تصویری انتخاب کنید.');
      return;
    }
    try {
      const imageUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('خواندن تصویر ناموفق بود.'));
        reader.onerror = () => reject(new Error('خواندن تصویر ناموفق بود.'));
        reader.readAsDataURL(file);
      });
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error('فایل تصویر معتبر نیست.'));
        element.src = imageUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('پردازش تصویر در این مرورگر پشتیبانی نمی‌شود.');
      const side = Math.min(image.width, image.height);
      context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256);
      let quality = 0.82;
      let photoData = canvas.toDataURL('image/jpeg', quality);
      while (photoData.length > 200_000 && quality > 0.45) {
        quality -= 0.08;
        photoData = canvas.toDataURL('image/jpeg', quality);
      }
      if (photoData.length > 200_000) throw new Error('حجم عکس انتخابی بیش از حد مجاز است.');
      await updateProfilePhoto(photoData);
      setAvatarError(false);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'ذخیره عکس پروفایل ناموفق بود.');
    }
  }, [showToast, updateProfilePhoto]);

  const combinedPendingQueueCount = localMesh.pendingOutboxCount;

  const [globalTableDensity, setGlobalTableDensity] = useTableDensity();

  // Sync Tailwind v4 dark/warm-paper classes and Glisse data-theme on <html> and persist preference
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', themeMode === 'dark');
    root.classList.toggle('theme-paper', themeMode === 'paper');
    root.setAttribute('data-theme', themeMode === 'dark' ? 'dark' : 'light');
    if (themeMode !== 'dark' && appearancePrefs.palette === 'oled') {
      updateAppearancePrefs({ palette: 'indigo' });
    }
    try {
      window.localStorage.setItem('holoo_theme_mode', themeMode);
    } catch {
      // ignore storage quota errors
    }
  }, [themeMode, appearancePrefs.palette, updateAppearancePrefs]);

  // Warm secondary accounting modules silently in browser idle time after initial paint
  useEffect(() => {
    return startIdleModulePrefetch();
  }, []);

  // Auto-hide desktop scrollbars cleanly at rest; reveal briefly while actively scrolling
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const finePointer =
      window.matchMedia?.('(hover: hover) and (pointer: fine) and (min-width: 1024px)').matches ??
      false;
    if (!finePointer) return;

    const timers = new WeakMap<HTMLElement, number>();
    const onAnyScroll = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement) || !target.classList.contains('apex-autohide-scroll')) {
        return;
      }
      if (target.getAttribute('data-scrolling') !== 'true') {
        target.setAttribute('data-scrolling', 'true');
      }
      const prevTimer = timers.get(target);
      if (prevTimer !== undefined) window.clearTimeout(prevTimer);
      const nextTimer = window.setTimeout(() => {
        target.removeAttribute('data-scrolling');
        timers.delete(target);
      }, 900);
      timers.set(target, nextTimer);
    };

    document.addEventListener('scroll', onAnyScroll, { capture: true, passive: true });
    return () => {
      document.removeEventListener('scroll', onAnyScroll, { capture: true });
    };
  }, []);

  const navigate = useCallback((mod: ActiveModule, intent?: string, subKey?: string) => {
    prefetchModule(mod);
    setMobileMenuOpen(false);
    setHoveredSlimTip(null);
    const label = getBreadcrumbLabel(mod, subKey ?? null);
    setNavHistory((prev) => {
      const nextEntry: VisitedNavEntry = { module: mod, intent, subKey: subKey ?? null, label };
      const deduped = prev.filter(
        (e) => !(e.module === mod && (e.subKey ?? null) === (subKey ?? null) && e.intent === intent)
      );
      return [nextEntry, ...deduped].slice(0, 8);
    });
    setActiveModule(mod);
    setModuleIntent(intent);
    setActiveSubKey(subKey ?? null);
  }, []);

  const handleGoBack = useCallback(() => {
    if (navHistory.length < 2) return;
    const [, target, ...rest] = navHistory;
    setNavHistory([target, ...rest]);
    prefetchModule(target.module);
    setActiveModule(target.module);
    setModuleIntent(target.intent);
    setActiveSubKey(target.subKey ?? null);
  }, [navHistory]);

  const nativeNotifications = useNativeNotifications({
    chequeAlertSummary,
    companyName: profile.companyName,
    currencyUnit: profile.currencyUnit,
    onNavigate: navigate,
    showToast,
  });

  // Read PWA deep-link shortcut URL params on initial load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const view = params.get('view') as ActiveModule | null;
    const action = params.get('action') || undefined;
    if (view && ALL_MODULES.includes(view)) {
      navigate(view, action);
    }
  }, [navigate]);

  // Global Holoo Sherkati Apex Keyboard Shortcuts (F1 - F10, Ctrl+K, Ctrl+J, Alt+C, Esc)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowShortcuts(false);
        setShowCommandPalette(false);
        setShowActionPalette(false);
        setShowQuickAuditPrint(false);
        setShowAlertsDrawer(false);
        setShowCopilot(false);
        setShowHealthDrawer(false);
        setShowQueueMonitor(false);
        setShowOfflineGuide(false);
        setShowToolsMenu(false);
        setShowAccountMenu(false);
        setShowCloudPopover(false);
        setMobileMenuOpen(false);
        return;
      }

      const keyTarget = e.target;
      const isEditingText =
        keyTarget instanceof HTMLElement &&
        (keyTarget.isContentEditable ||
          Boolean(keyTarget.closest('input, textarea, select, [contenteditable="true"]')));
      if (isEditingText && !e.altKey && !(e.ctrlKey || e.metaKey)) return;

      if (
        (e.altKey && e.key.toLowerCase() === 'p') ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'k')
      ) {
        e.preventDefault();
        setShowActionPalette((prev) => !prev);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette((prev) => !prev);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setShowCopilot((prev) => !prev);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setShowHealthDrawer((prev) => !prev);
        return;
      }

      if (e.altKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        setShowOfflineGuide((prev) => !prev);
        return;
      }

      if (e.altKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        setShowCalculator((prev) => !prev);
        return;
      }

      if (e.altKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        const nextDensity = globalTableDensity === 'compact' ? 'comfortable' : 'compact';
        setGlobalTableDensity(nextDensity);
        showToast(
          nextDensity === 'compact'
            ? 'تراکم جداول مالی به حالت فشرده تغییر یافت.'
            : 'تراکم جداول مالی به حالت راحت (استاندارد) تغییر یافت.'
        );
        return;
      }

      if (e.altKey && (e.key === 'b' || e.key === 'B' || e.key === 'ذ')) {
        e.preventDefault();
        toggleSidebarCollapsed();
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key.toLowerCase() === 'f' || e.key === 'ب')) {
        e.preventDefault();
        toggleZenTableMode();
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key.toLowerCase() === 'l' || e.key === 'م')) {
        e.preventDefault();
        setSessionLockReason('manual');
        setSessionLocked(true);
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key.toLowerCase() === 'h' || e.key === 'ا')) {
        e.preventDefault();
        const enabled = togglePrivacyBlur();
        showToast(
          enabled
            ? 'حالت حریم خصوصی فعال شد — تمام مبالغ مالی تار شدند (Alt+H برای خروج).'
            : 'حالت حریم خصوصی غیرفعال شد و مبالغ مالی مجدداً نمایش داده می‌شوند.'
        );
        return;
      }

      switch (e.key) {
        case 'F1':
          e.preventDefault();
          setShowShortcuts((prev) => !prev);
          break;
        case 'F2':
          e.preventDefault();
          navigate('invoices', 'new-sale', 'inv-sale');
          break;
        case 'F3':
          e.preventDefault();
          navigate('vouchers', 'new-voucher', 'voucher-new');
          break;
        case 'F4':
          e.preventDefault();
          navigate('invoices', 'new-purchase', 'inv-purchase');
          break;
        case 'F5':
          e.preventDefault();
          navigate('parties', undefined, 'parties');
          break;
        case 'F6':
          e.preventDefault();
          navigate('inventory', undefined, 'inv-products');
          break;
        case 'F7':
          e.preventDefault();
          navigate('treasury', 'cheques', 'tr-cheques');
          break;
        case 'F8':
          e.preventDefault();
          navigate('corporate', 'payroll', 'corp-payroll');
          break;
        case 'F9':
          e.preventDefault();
          navigate('reports', 'trial', 'rep-trial');
          break;
        case 'F10':
          e.preventDefault();
          navigate('dashboard');
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    navigate,
    globalTableDensity,
    setGlobalTableDensity,
    showToast,
    toggleSidebarCollapsed,
    toggleZenTableMode,
    togglePrivacyBlur,
  ]);

  const getSidebarItemBadge = useCallback(
    (itemId: string): number => {
      if (itemId === 'treasury') return chequeAlertSummary.urgentAlerts.length;
      if (itemId === 'audit') return auditReport.errorCount + auditReport.warningCount;
      return 0;
    },
    [chequeAlertSummary.urgentAlerts.length, auditReport.errorCount, auditReport.warningCount]
  );

  const isSidebarItemActive = useCallback(
    (item: SidebarNavItem): boolean => {
      if (item.id === 'insights') {
        return activeModule === 'dashboard' && (moduleIntent === 'analytics' || activeSubKey === 'dash-analytics');
      }
      if (item.id === 'overview') {
        return activeModule === 'dashboard' && moduleIntent !== 'analytics' && activeSubKey !== 'dash-analytics';
      }
      return activeModule === item.module;
    },
    [activeModule, moduleIntent, activeSubKey]
  );

  const [openSectionGroups, setOpenSectionGroups] = useState<Record<string, boolean>>({
    analytics: true,
    finance: true,
    commerce: true,
    workspace: true,
  });

  const [mobileOpenSectionGroups, setMobileOpenSectionGroups] = useState<Record<string, boolean>>({
    analytics: false,
    finance: false,
    commerce: false,
    workspace: false,
  });

  const toggleSectionGroup = useCallback((groupId: string) => {
    setOpenSectionGroups((prev) => ({ ...prev, [groupId]: !(prev[groupId] ?? true) }));
  }, []);

  const toggleMobileSectionGroup = useCallback((groupId: string) => {
    setMobileOpenSectionGroups((prev) => ({ ...prev, [groupId]: !(prev[groupId] ?? false) }));
  }, []);

  const renderFlatSidebarNav = (layoutPrefix: string, isMobile = false) => (
    <LayoutGroup id={`sidebar-nav-${layoutPrefix}`}>
      <div className="space-y-4">
        {VIDEO_SIDEBAR_SECTIONS.map((group) => {
          const isOpen = openSectionGroups[group.id] ?? true;
          return (
          <div key={group.id} className="space-y-0.5">
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={isOpen ? `menu-group-${group.id}` : undefined}
              onClick={() => toggleSectionGroup(group.id)}
              className="w-full px-3 pb-1 flex items-center justify-between text-[10px] font-bold tracking-[0.06em] text-slate-500 dark:text-[#5F739D] hover:text-slate-600 dark:hover:text-[#8CA8FF] transition-colors cursor-pointer select-none"
            >
              <span>{group.title}</span>
              <ChevronDown
                className={`w-3 h-3 opacity-60 transition-transform duration-200 ${
                  isOpen ? 'rotate-0' : 'rotate-90'
                }`}
              />
            </button>
            <AnimatePresence initial={false}>
            {isOpen && (
              <motion.div
                id={`menu-group-${group.id}`}
                key={`section-body-${group.id}`}
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-visible space-y-0.5"
              >
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = isSidebarItemActive(item);
              const badge = getSidebarItemBadge(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => prefetchModule(item.module)}
                  onFocus={() => prefetchModule(item.module)}
                  onClick={() => navigate(item.module, item.intent, item.subKey)}
                  className={`group relative w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-[12.5px] transition-colors cursor-pointer ${
                    active
                      ? 'text-[#00668A] dark:text-[#67E8F9] font-semibold'
                      : 'text-slate-600 dark:text-[#94A3B8] hover:bg-slate-200/55 dark:hover:bg-white/[0.06] hover:text-[#141C27] dark:hover:text-[#F8FAFC] font-medium'
                  }`}
                >
                  {active && (
                    <motion.div
                      layoutId={`${layoutPrefix}ActiveNav`}
                      transition={{ type: 'spring', stiffness: 360, damping: 30, mass: 0.75 }}
                      className="absolute inset-0 rounded-xl bg-sky-100/85 dark:bg-sky-400/18 border border-[#00668A]/30 dark:border-cyan-300/50 shadow-[0_0_24px_-8px_rgba(103,232,249,0.52)]"
                    >
                      <span
                        aria-hidden="true"
                        className="absolute right-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-l-full bg-[#00668A] dark:bg-cyan-300 shadow-[0_0_10px_rgba(103,232,249,0.9)]"
                      />
                    </motion.div>
                  )}
                  <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-[17px] h-[17px] shrink-0 transition-transform duration-200 group-hover:scale-105 ${
                        active
                          ? 'text-[#00668A] dark:text-[#67E8F9]'
                          : 'text-slate-500 dark:text-[#64748B] group-hover:text-slate-800 dark:group-hover:text-[#F8FAFC]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="relative z-10 flex items-center gap-1.5 shrink-0">
                    {badge > 0 ? (
                      <span
                        className={`font-code tabular-nums text-[10.5px] font-bold px-1.5 py-0.5 rounded-md ${
                          active
                            ? 'bg-[#00668A] dark:bg-sky-400 text-white dark:text-[#00354A]'
                            : 'bg-sky-100 dark:bg-sky-400/20 text-[#00668A] dark:text-[#67E8F9]'
                        }`}
                      >
                        {toPersianDigits(badge)}
                      </span>
                    ) : item.dotAccent ? (
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full bg-[#00668A] dark:bg-[#67E8F9] shadow-[0_0_8px_rgba(103,232,249,0.95)]"
                      />
                    ) : !isMobile && item.shortcut ? (
                      <span className="font-code text-[10px] text-slate-400/80 dark:text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity">
                        {item.shortcut}
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })}
              </motion.div>
            )}
            </AnimatePresence>
          </div>
          );
        })}
      </div>
    </LayoutGroup>
  );

  const renderMobileDrawerNav = () => (
    <div className="space-y-2">
      {VIDEO_SIDEBAR_SECTIONS.map((group) => {
        const isOpen = mobileOpenSectionGroups[group.id] ?? false;
        return (
          <div key={group.id} className="space-y-0.5">
            <button
              type="button"
              tabIndex={mobileMenuOpen ? undefined : -1}
              aria-expanded={isOpen}
              aria-controls={`mobile-menu-group-${group.id}`}
              onClick={() => toggleMobileSectionGroup(group.id)}
              className="w-full min-h-[32px] px-2 py-1 rounded-lg flex items-center justify-between text-[10px] font-bold tracking-[0.03em] text-slate-500 dark:text-[#788DB8] hover:text-slate-700 dark:hover:text-[#A5BCFF] active:bg-slate-200/60 dark:active:bg-white/[0.06] transition-colors cursor-pointer select-none touch-manipulation"
            >
              <span>{group.title}</span>
              <ChevronDown
                className={`w-3 h-3 opacity-70 transition-transform duration-200 ${
                  isOpen ? 'rotate-0' : 'rotate-90'
                }`}
              />
            </button>
            <div
              id={`mobile-menu-group-${group.id}`}
              data-open={isOpen ? 'true' : 'false'}
              aria-hidden={!isOpen}
              className="apex-mobile-accordion"
            >
              <div className="apex-mobile-accordion-inner space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isSidebarItemActive(item);
                  const badge = getSidebarItemBadge(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      tabIndex={mobileMenuOpen && isOpen ? undefined : -1}
                      onTouchStart={() => prefetchModule(item.module)}
                      onMouseEnter={() => prefetchModule(item.module)}
                      onFocus={() => prefetchModule(item.module)}
                      onClick={() => navigate(item.module, item.intent, item.subKey)}
                      className={`group relative w-full min-h-[36px] flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-[11.5px] transition-transform duration-100 active:scale-[0.985] cursor-pointer touch-manipulation ${
                        active
                          ? 'bg-sky-100/85 dark:bg-sky-400/20 border border-[#00668A]/30 dark:border-cyan-300/50 text-[#00668A] dark:text-[#67E8F9] font-semibold'
                          : 'border border-transparent text-slate-600 dark:text-[#94A3B8] active:bg-slate-200/70 dark:active:bg-white/[0.08] hover:bg-slate-200/55 dark:hover:bg-white/[0.06] hover:text-[#141C27] dark:hover:text-[#F8FAFC] font-medium'
                      }`}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute right-0 top-1/2 -translate-y-1/2 w-[2.5px] h-3.5 rounded-l-full bg-[#00668A] dark:bg-cyan-300"
                        />
                      )}
                      <span className="flex items-center gap-2 min-w-0">
                        <Icon
                          className={`w-3.5 h-3.5 shrink-0 ${
                            active
                              ? 'text-[#00668A] dark:text-[#67E8F9]'
                              : 'text-slate-500 dark:text-[#64748B]'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span className="flex items-center gap-1 shrink-0">
                        {badge > 0 ? (
                          <span
                            className={`font-code tabular-nums text-[9.5px] font-bold px-1.5 py-0.5 rounded-md leading-none ${
                              active
                                ? 'bg-[#00668A] dark:bg-sky-400 text-white dark:text-[#00354A]'
                                : 'bg-sky-100 dark:bg-sky-400/20 text-[#00668A] dark:text-[#67E8F9]'
                            }`}
                          >
                            {toPersianDigits(badge)}
                          </span>
                        ) : item.dotAccent ? (
                          <span
                            aria-hidden="true"
                            className="w-1.5 h-1.5 rounded-full bg-[#00668A] dark:bg-[#67E8F9]"
                          />
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );

  const breadcrumbText = getBreadcrumbLabel(activeModule, activeSubKey);

  return (
    <MotionConfig reducedMotion={appearancePrefs.reducedMotion ? 'always' : 'user'}>
    <div className="h-dvh min-h-0 overflow-hidden flex spatial-canvas-bg text-[#141C27] dark:text-[#F8FAFC] transition-colors">
      <a
        href="#main-accounting-viewport"
        className={`sr-only focus:not-sr-only focus:fixed focus:top-2 focus:right-2 ${Z_LAYER.skipLink} focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#00668A] dark:focus:bg-sky-400 focus:text-white dark:focus:text-[#00354A] focus:text-xs focus:font-semibold`}
      >
        پرش به محتوای اصلی
      </a>

      {/* Spatial Glassmorphism Collapsible Navigation Rail (Desktop: Side-by-Side 62px↔256px | Mobile <768px: Floating Bottom Dock + Slide-Over Full Menu Drawer) */}
      <aside
        data-sidebar-mode={isSideRailCollapsed ? 'rail' : 'menu'}
        style={{
          width: isSideRailCollapsed
            ? isCompactViewport
              ? '52px'
              : isOverlaySidebarViewport
                ? '60px'
                : '62px'
            : `${sidebarWidth}px`,
          minWidth: isSideRailCollapsed
            ? isCompactViewport
              ? '52px'
              : isOverlaySidebarViewport
                ? '60px'
                : '62px'
            : undefined,
        }}
        className={`relative ${Z_LAYER.sidebar} ${
          zenTableMode ? 'hidden' : 'hidden md:flex flex-col'
        } shrink-0 flex-shrink-0 h-dvh sticky top-0 glass-panel !border-y-0 !border-r-0 border-l border-slate-300/65 dark:border-white/[0.12] ${
          isResizingSidebar || isOverlaySidebarViewport
            ? ''
            : 'transition-[width,min-width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
        } no-print overflow-visible`}
      >
        {/* Subtle Ice-Cyan Ambient Top Aura in Dark Mode */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-48 hidden dark:block bg-[radial-gradient(ellipse_at_top_right,rgba(56,189,248,0.16),transparent_70%)]"
        />

        {!isSideRailCollapsed && !isOverlaySidebarViewport && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="تغییر عرض نوار کناری"
            title="کشیدن برای تغییر عرض منوی کناری (دوبار کلیک برای بازنشانی)"
            onPointerDown={handleSidebarResizeStart}
            onDoubleClick={() => {
              setSidebarWidth(244);
              try {
                window.localStorage.setItem('apex_sidebar_width_v1', '244');
              } catch {
                // ignore
              }
            }}
            className={`apex-pane-resizer absolute top-0 bottom-0 left-0 w-1.5 z-[30] ${
              isResizingSidebar ? 'is-resizing' : ''
            }`}
          />
        )}

        {/* Brand Lockup + Built-in Mode Switcher (Full Menu <-> Icon Rail) */}
        <div
          className={`relative z-10 h-14 flex items-center border-b border-slate-200/75 dark:border-white/[0.10] shrink-0 overflow-hidden ${
            isSideRailCollapsed
              ? 'px-1.5 sm:px-2 justify-center'
              : 'px-2.5 sm:px-3.5 justify-between gap-1.5 sm:gap-2'
          }`}
        >
          <button
            type="button"
            onClick={() => (isSideRailCollapsed ? handleToggleSidebarMode() : navigate('dashboard'))}
            title={isSideRailCollapsed ? 'باز کردن منوی کامل Billion' : 'داشبورد Billion'}
            className="flex items-center gap-2 sm:gap-2.5 min-w-0 text-right cursor-pointer group"
          >
            <div className="w-8 h-8 rounded-xl bg-sky-400/20 dark:bg-sky-400/20 border border-[#00668A]/35 dark:border-cyan-300/50 flex items-center justify-center text-[#00668A] dark:text-[#67E8F9] font-black text-sm cyan-glow shrink-0 transition-transform duration-200 group-hover:scale-105">
              B
            </div>
            {!isSideRailCollapsed && (
              <div className="min-w-0 overflow-hidden">
                <div className="text-[13.5px] sm:text-[14px] font-extrabold tracking-tight text-[#141C27] dark:text-[#F8FAFC] truncate leading-tight">
                  Billion
                </div>
                <div className="text-[9.5px] sm:text-[10px] font-medium text-slate-500 dark:text-[#94A3B8] tabular-nums font-code truncate">
                  Billion.co · {toPersianDigits(profile.fiscalYear)}
                </div>
              </div>
            )}
          </button>

          {!isSideRailCollapsed && (
            <button
              type="button"
              onClick={handleToggleSidebarMode}
              title="جمع‌کردن سایدبار به حالت فقط آیکون (Alt+B)"
              aria-label="تبدیل سایدبار به حالت فقط آیکون"
              className="h-7 w-7 rounded-lg flex items-center justify-center text-slate-500 dark:text-[#94A3B8] hover:text-[#00668A] dark:hover:text-[#67E8F9] hover:bg-slate-200/70 dark:hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
            >
              <PanelRightClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Sectioned Flat Navigation or Sleek Icon Rail with Viewport-Positioned Dark Pill Tooltips */}
        <nav
          data-tour="sidebar-nav"
          onScroll={() => {
            if (hoveredSlimTip) setHoveredSlimTip(null);
          }}
          className={`no-scrollbar relative z-10 flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain ${
            isSideRailCollapsed ? 'px-1 sm:px-1.5 py-1.5' : 'px-2 sm:px-3 py-3 sm:py-3.5'
          }`}
          aria-label="منوی اصلی Billion"
        >
          {isSideRailCollapsed ? (
            <LayoutGroup id="sidebar-slim-rail">
              <div className="flex flex-col items-center gap-0.5">
                {/* Dedicated Menu Mode Trigger moved out of top header into Icon Rail */}
                <button
                  type="button"
                  data-testid="sidebar-mode-toggle"
                  onClick={handleToggleSidebarMode}
                  title="باز کردن حالت منوی کامل (Alt+B)"
                  aria-label="باز کردن حالت منو"
                  aria-pressed={isSidebarMenuExpanded}
                  className={`w-10 py-1 mb-0.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                    isSidebarMenuExpanded
                      ? 'bg-[#00668A] dark:bg-sky-400 border-[#00668A] dark:border-cyan-300 text-white dark:text-[#00354A] shadow-sm'
                      : 'bg-sky-100/80 dark:bg-sky-400/12 border-[#00668A]/30 dark:border-cyan-300/35 text-[#00668A] dark:text-[#67E8F9] hover:border-cyan-300'
                  }`}
                >
                  <PanelRightOpen className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[8.5px] font-bold leading-none">منو</span>
                </button>
                <div
                  aria-hidden="true"
                  className="w-6 h-px bg-slate-200/90 dark:bg-white/[0.10] my-1"
                />
                {VIDEO_SIDEBAR_SECTIONS.map((section, sIdx) => (
                  <React.Fragment key={section.id}>
                    {sIdx > 0 && (
                      <div
                        aria-hidden="true"
                        className="w-6 h-px bg-slate-200/90 dark:bg-white/[0.10] my-1"
                      />
                    )}
                    {section.items.map((item) => {
                      const Icon = item.icon;
                      const active = isSidebarItemActive(item);
                      const badge = getSidebarItemBadge(item.id);

                      return (
                        <div
                          key={item.id}
                          className="relative w-full flex justify-center"
                          onPointerEnter={(e) => {
                            if (e.pointerType !== 'mouse') return;
                            if (
                              typeof window !== 'undefined' &&
                              window.matchMedia &&
                              !window.matchMedia('(hover: hover) and (pointer: fine)').matches
                            ) {
                              return;
                            }
                            const rect = e.currentTarget.getBoundingClientRect();
                            const vw = document.documentElement.clientWidth || window.innerWidth;
                            setHoveredSlimTip({
                              item,
                              badge,
                              top: rect.top + rect.height / 2,
                              right: Math.max(isCompactViewport ? 60 : 70, vw - rect.left + 8),
                            });
                            prefetchModule(item.module);
                          }}
                          onPointerLeave={() =>
                            setHoveredSlimTip((cur) => (cur?.item.id === item.id ? null : cur))
                          }
                        >
                          <button
                            type="button"
                            onFocus={() => prefetchModule(item.module)}
                            onClick={() => {
                              setHoveredSlimTip(null);
                              navigate(item.module, item.intent, item.subKey);
                            }}
                            aria-label={item.label}
                            className={`relative w-9 h-8 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                              active
                                ? 'text-[#00668A] dark:text-[#67E8F9]'
                                : 'text-slate-500 dark:text-[#94A3B8] hover:bg-slate-200/60 dark:hover:bg-white/[0.08] hover:text-[#141C27] dark:hover:text-[#F8FAFC]'
                            }`}
                          >
                            {active && (
                              <motion.div
                                layoutId="slimRailActiveNav"
                                transition={{ type: 'spring', stiffness: 360, damping: 30, mass: 0.75 }}
                                className="absolute inset-0 rounded-xl bg-sky-100/85 dark:bg-sky-400/20 border border-[#00668A]/35 dark:border-cyan-300/55 shadow-[0_0_20px_-4px_rgba(103,232,249,0.55)]"
                              >
                                <span
                                  aria-hidden="true"
                                  className="absolute right-0 top-1/2 -translate-y-1/2 w-[2.5px] h-3.5 rounded-l-full bg-[#00668A] dark:bg-cyan-300 shadow-[0_0_8px_rgba(103,232,249,0.9)]"
                                />
                              </motion.div>
                            )}
                            <Icon className="w-[16px] h-[16px] relative z-10" />
                            {badge > 0 && (
                              <span className="absolute -top-0.5 -left-0.5 z-20 min-w-[15px] h-[15px] px-1 rounded-full bg-[#00668A] dark:bg-sky-400 text-white dark:text-[#00354A] font-code text-[9px] font-bold flex items-center justify-center leading-none shadow-sm">
                                {toPersianDigits(badge)}
                              </span>
                            )}
                            {badge === 0 && item.dotAccent && (
                              <span
                                aria-hidden="true"
                                className="absolute top-1.5 left-1.5 z-20 w-1.5 h-1.5 rounded-full bg-[#00668A] dark:bg-[#67E8F9]"
                              />
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </React.Fragment>
                ))}
              </div>
            </LayoutGroup>
          ) : (
            renderFlatSidebarNav('desktop')
          )}
        </nav>

        {/* Viewport-Anchored Floating Spatial Glass Pill Tooltip (unclipped on scroll) */}
        <AnimatePresence>
          {isSideRailCollapsed && hoveredSlimTip && (
            <motion.div
              key={`rail-tip-${hoveredSlimTip.item.id}`}
              initial={{ opacity: 0, x: 10, scale: 0.92 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 6, scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 480, damping: 32, mass: 0.65 }}
              style={{ top: hoveredSlimTip.top, right: hoveredSlimTip.right }}
              className="pointer-events-none fixed -translate-y-1/2 z-[65]"
            >
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0B131E]/95 backdrop-blur-xl text-[#F8FAFC] border border-cyan-300/30 shadow-2xl text-xs font-semibold whitespace-nowrap">
                <span>{hoveredSlimTip.item.label}</span>
                {hoveredSlimTip.badge > 0 && (
                  <span className="font-code text-[10px] px-1.5 py-0.5 rounded-md bg-sky-400 text-[#00354A] leading-none font-bold">
                    {toPersianDigits(hoveredSlimTip.badge)}
                  </span>
                )}
                {hoveredSlimTip.item.shortcut && (
                  <span className="font-code text-[10px] text-[#94A3B8]">
                    {hoveredSlimTip.item.shortcut}
                  </span>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Law 7 (Serial Position Effect): Anchor primary CTA at the bottom end of navigation */}
        <div className="relative z-10 border-t border-slate-200/80 dark:border-white/[0.10] bg-white/40 dark:bg-[#0B131E]/55 shrink-0 p-2.5 space-y-2">
          {isSideRailCollapsed ? (
            <div className="flex flex-col items-center gap-2 py-0.5">
              <button
                type="button"
                onClick={() => navigate('invoices', 'new-sale', 'inv-sale')}
                title="ثبت سریع فاکتور فروش (F2)"
                aria-label="ثبت سریع فاکتور فروش"
                className="apex-law-von-restorff w-9 h-9 rounded-xl inline-flex items-center justify-center cursor-pointer shrink-0 active:scale-95"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('settings', 'rbac', 'tool-rbac')}
                title={`${activeOperator.fullName} — پروفایل و تنظیمات`}
                aria-label="پروفایل کاربر"
                className="w-9 h-9 rounded-full overflow-hidden ring-2 ring-[#2563EB]/30 hover:ring-[#2563EB] transition-all cursor-pointer shrink-0"
              >
                {profile.profilePhotoData && !avatarError ? (
                  <img
                    src={profile.profilePhotoData}
                    alt={activeOperator.fullName}
                    className="w-full h-full object-cover"
                  />
                ) : !avatarError ? (
                  <img
                    src={financeDirectorAvatar}
                    alt={activeOperator.fullName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="w-full h-full bg-[#2563EB] text-white flex items-center justify-center text-xs font-bold">
                    {activeOperator.fullName.slice(0, 1)}
                  </span>
                )}
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => navigate('invoices', 'new-sale', 'inv-sale')}
                className="apex-law-von-restorff w-full min-h-[42px] px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs font-bold text-white cursor-pointer active:scale-[0.985]"
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <Plus className="w-4 h-4 shrink-0" />
                  <span className="truncate">ثبت سریع فاکتور</span>
                </span>
                <span className="font-code text-[10px] px-1.5 py-0.5 rounded bg-white/20 text-white shrink-0">
                  F2
                </span>
              </button>
              <button
                type="button"
                onClick={() => navigate('settings', 'rbac', 'tool-rbac')}
                className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-200/60 dark:hover:bg-white/[0.05] transition-colors text-right cursor-pointer"
              >
                <span className="block w-8 h-8 rounded-full overflow-hidden ring-2 ring-[#2563EB]/25 shrink-0">
                  {profile.profilePhotoData && !avatarError ? (
                    <img
                      src={profile.profilePhotoData}
                      alt={activeOperator.fullName}
                      className="w-full h-full object-cover"
                    />
                  ) : !avatarError ? (
                    <img
                      src={financeDirectorAvatar}
                      alt={activeOperator.fullName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="w-full h-full bg-[#2563EB] text-white flex items-center justify-center text-xs font-bold">
                      {activeOperator.fullName.slice(0, 1)}
                    </span>
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-[#0F172A] dark:text-white truncate leading-tight">
                    {activeOperator.fullName}
                  </div>
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {RBAC_ROLE_LABELS[activeOperator.role].split('(')[0].trim()}
                    {localMesh.connectedPeerCount > 0
                      ? ` · ${toPersianDigits(localMesh.connectedPeerCount)} همگام`
                      : ''}
                  </div>
                </div>
              </button>
            </>
          )}
        </div>
      </aside>

      {/* Slide-Over Full Menu Drawer for Viewports < 768px (Always-mounted GPU CSS transitions + instant touch swipe-to-close) */}
      <div
        role="dialog"
        aria-modal={mobileMenuOpen ? 'true' : undefined}
        aria-hidden={!mobileMenuOpen}
        aria-label="منوی ناوبری موبایل"
        data-open={mobileMenuOpen ? 'true' : 'false'}
        className={`apex-mobile-drawer-overlay fixed inset-0 ${Z_LAYER.modalOverlay} md:hidden flex no-print`}
      >
        <div
          ref={mobileDrawerPanelRef}
          onTouchStart={handleMobileDrawerTouchStart}
          onTouchMove={handleMobileDrawerTouchMove}
          onTouchEnd={handleMobileDrawerTouchEnd}
          onTouchCancel={handleMobileDrawerTouchEnd}
          className="apex-mobile-drawer-panel w-64 sm:w-72 max-w-[78vw] glass-panel !border-y-0 !border-r-0 h-full border-l border-slate-300/65 dark:border-white/[0.14] flex flex-col shadow-2xl"
        >
          <div className="h-14 px-3 flex items-center justify-between gap-2 border-b border-slate-200/75 dark:border-white/[0.10] shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-sky-400/20 border border-[#00668A]/35 dark:border-cyan-300/50 flex items-center justify-center text-[#00668A] dark:text-[#67E8F9] font-black text-sm cyan-glow shrink-0">
                B
              </div>
              <div className="min-w-0">
                <div className="font-extrabold text-sm text-[#141C27] dark:text-[#F8FAFC] leading-tight truncate">
                  Billion
                </div>
                <div className="text-[10px] text-slate-500 dark:text-[#94A3B8] font-code truncate">
                  Billion.co · {toPersianDigits(profile.fiscalYear)}
                </div>
              </div>
            </div>
            <button
              type="button"
              tabIndex={mobileMenuOpen ? undefined : -1}
              onClick={() => setMobileMenuOpen(false)}
              className="inline-flex items-center gap-1 px-2.5 min-h-[34px] py-1 rounded-xl glass-pill text-[11px] font-semibold text-slate-700 dark:text-[#94A3B8] hover:text-[#00668A] dark:hover:text-[#67E8F9] active:scale-95 transition-transform cursor-pointer shrink-0 touch-manipulation"
              aria-label="بستن منو"
            >
              <X className="w-3.5 h-3.5 shrink-0" />
              <span>بستن</span>
            </button>
          </div>
          <nav className="apex-mobile-drawer-scroll flex-1 min-h-0 overflow-y-auto p-2.5">
            {renderMobileDrawerNav()}
          </nav>
          <div className="p-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))] border-t border-slate-200/80 dark:border-white/[0.10] bg-white/45 dark:bg-[#0B131E]/65 space-y-2 shrink-0">
            <button
              type="button"
              tabIndex={mobileMenuOpen ? undefined : -1}
              onClick={() => {
                setMobileMenuOpen(false);
                navigate('invoices', 'new-sale', 'inv-sale');
              }}
              className="apex-law-von-restorff w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-center gap-2 text-xs font-bold active:scale-[0.985] cursor-pointer touch-manipulation"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>ثبت سریع فاکتور جدید</span>
            </button>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                tabIndex={mobileMenuOpen ? undefined : -1}
                onClick={cycleThemeMode}
                className="flex-1 min-w-0 min-h-[36px] inline-flex items-center justify-center gap-1 py-1.5 px-1.5 text-[11px] font-semibold rounded-xl border border-slate-200 dark:border-[#1E2E54] bg-white dark:bg-[#0D1630] text-slate-700 dark:text-slate-200 active:scale-95 transition-transform cursor-pointer whitespace-nowrap touch-manipulation"
                aria-label="تغییر پوسته"
              >
                {themeMode === 'dark' ? (
                  <Moon className="w-3.5 h-3.5 text-[#7FA2FF] shrink-0" />
                ) : themeMode === 'paper' ? (
                  <BookOpen className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                ) : (
                  <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                )}
                <span className="truncate">
                  {themeMode === 'dark' ? 'تاریک' : themeMode === 'paper' ? 'کاغذی' : 'روشن'}
                </span>
              </button>
              <button
                type="button"
                tabIndex={mobileMenuOpen ? undefined : -1}
                onClick={() => setCurrencyUnit(profile.currencyUnit === 'IRT' ? 'IRR' : 'IRT')}
                className="flex-1 min-w-0 min-h-[36px] inline-flex items-center justify-center gap-1 py-1.5 px-1.5 text-[11px] font-semibold rounded-xl border border-slate-200 dark:border-[#1E2E54] bg-white dark:bg-[#0D1630] text-slate-700 dark:text-slate-200 active:scale-95 transition-transform cursor-pointer whitespace-nowrap touch-manipulation"
              >
                <span className="truncate">واحد: {profile.currencyUnit === 'IRT' ? 'تومان' : 'ریال'}</span>
              </button>
              <button
                type="button"
                tabIndex={mobileMenuOpen ? undefined : -1}
                onClick={() => setAudioEnabled(!audioEnabled)}
                className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center p-2 rounded-xl border border-slate-200 dark:border-[#1E2E54] bg-white dark:bg-[#0D1630] text-slate-600 dark:text-slate-300 active:scale-95 transition-transform cursor-pointer touch-manipulation"
                aria-label={audioEnabled ? 'قطع صدای برنامه' : 'وصل صدای برنامه'}
              >
                {audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
            </div>
            <button
              type="button"
              tabIndex={mobileMenuOpen ? undefined : -1}
              onClick={() => {
                setMobileMenuOpen(false);
                navigate('settings', 'rbac', 'tool-rbac');
              }}
              className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-200/60 dark:hover:bg-white/[0.05] active:scale-[0.985] transition-transform text-right cursor-pointer touch-manipulation"
            >
              <span className="block w-8 h-8 rounded-full overflow-hidden ring-2 ring-[#3B66F5]/25 shrink-0">
                {profile.profilePhotoData && !avatarError ? (
                  <img
                    src={profile.profilePhotoData}
                    alt={activeOperator.fullName}
                    className="w-full h-full object-cover"
                  />
                ) : !avatarError ? (
                  <img
                    src={financeDirectorAvatar}
                    alt={activeOperator.fullName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="w-full h-full bg-[#3B66F5] text-white flex items-center justify-center text-xs font-bold">
                    {activeOperator.fullName.slice(0, 1)}
                  </span>
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[#0F172A] dark:text-white truncate leading-tight">
                  {activeOperator.fullName}
                </div>
                <div className="text-[10.5px] text-slate-500 dark:text-[#667AA3] truncate mt-0.5">
                  {RBAC_ROLE_LABELS[activeOperator.role].split('(')[0].trim()}
                </div>
              </div>
            </button>
          </div>
        </div>
        <div
          aria-hidden="true"
          className="apex-mobile-drawer-backdrop flex-1 bg-slate-950/55"
          onPointerDown={() => setMobileMenuOpen(false)}
        />
      </div>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 h-full overflow-hidden relative">
        {/* Floating Spatial Glass Top Header Stack */}
        <div
          data-bar-glass={topBarPrefs.glassStyle}
          className={`${
            topBarPrefs.stickyHeader
              ? `sticky top-2 sm:top-2.5 ${Z_LAYER.topChrome}`
              : `relative ${Z_LAYER.topChrome}`
          } mx-2.5 sm:mx-4 lg:mx-6 mt-2 sm:mt-2.5 rounded-[24px] sm:rounded-[28px] flex flex-col gap-0 glass-panel`}
        >
        {/* Crisp Floating Top Utility Bar */}
        <header
          data-bar-glass={topBarPrefs.glassStyle}
          className={`relative ${Z_LAYER.headerBar} mt-0 min-w-0 ${
            topBarPrefs.compactBar ? 'h-12' : 'h-14'
          } px-2.5 sm:px-5 ${
            topBarPrefs.showTabsBar || topBarPrefs.showBreadcrumbBar
              ? 'border-b border-slate-200/70 dark:border-white/[0.10]'
              : ''
          } flex items-center justify-between gap-1.5 sm:gap-4 no-print transition-[height] duration-150`}
        >
          {/* Zone 1 (Start): Clean Page Title (plus Zen exit trigger only when Zen full-width hides sidebar) */}
          <div className="flex items-center gap-2 min-w-0 flex-1 lg:flex-initial lg:max-w-[300px] xl:max-w-[350px]">
            {zenTableMode && (
              <button
                type="button"
                data-testid="sidebar-mode-toggle"
                onClick={toggleZenTableMode}
                title="خروج از تمام‌عرض و نمایش سایدبار (Alt+F)"
                aria-label="نمایش سایدبار"
                className="inline-flex h-8 px-3 items-center justify-center gap-1 rounded-full border border-[#00668A]/35 dark:border-cyan-300/45 bg-sky-100/80 dark:bg-sky-400/20 text-[#00668A] dark:text-[#67E8F9] text-[11px] font-semibold cursor-pointer shrink-0 whitespace-nowrap"
              >
                <PanelRightOpen className="w-3.5 h-3.5 shrink-0" />
                <span>نمایش منو</span>
              </button>
            )}
            <h1 className="min-w-0 text-[13px] sm:text-[15px] font-bold text-[#141C27] dark:text-[#F8FAFC] tracking-tight truncate">
              {breadcrumbText}
            </h1>
          </div>

          {/* Zone 2 (Center): Frosted Spatial Global Search Trigger (Ctrl+K) */}
          {topBarPrefs.showSearch && (
            <button
              type="button"
              data-tour="global-search"
              onClick={() => setShowCommandPalette(true)}
              className="hidden lg:flex flex-1 max-w-[360px] min-w-0 h-9 items-center justify-between gap-3 px-3.5 text-xs text-slate-600 dark:text-[#94A3B8] glass-pill hover:border-[#00668A]/45 dark:hover:border-cyan-300/45 rounded-full transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2 min-w-0 truncate">
                <Search className="w-3.5 h-3.5 shrink-0 text-[#00668A] dark:text-[#67E8F9]" />
                <span className="truncate">جستجو در منوها، اسناد و حساب‌ها...</span>
              </span>
              <kbd className="font-code text-[10px] px-2 py-0.5 rounded-full bg-white/80 dark:bg-[#0B131E]/80 border border-slate-200 dark:border-white/15 text-slate-500 dark:text-[#94A3B8] shrink-0">
                Ctrl+K
              </kbd>
            </button>
          )}

          {/* Zone 3 (End): Uniform h-9 Action Cluster + Luminous Cyan CTA + Account Menu */}
          <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 shrink-0">
            {/* Compact Search Icon for Tablet (< lg, >= 480px) */}
            {topBarPrefs.showSearch && (
              <button
                type="button"
                onClick={() => setShowCommandPalette(true)}
                title="جستجوی هوشمند منوها، اسناد و حساب‌ها (Ctrl+K)"
                aria-label="جستجوی هوشمند منوها، اسناد و حساب‌ها"
                className="hidden min-[480px]:inline-flex lg:hidden h-9 w-9 items-center justify-center rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
              >
                <Search className="w-[18px] h-[18px]" />
              </button>
            )}

            {/* Primary Luminous Sky-Accent Quick Create (+ جدید) Launcher */}
            {topBarPrefs.showQuickCreate && (
              <div className="relative min-w-0 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    window.dispatchEvent(new Event('apex:close-topbar-popovers'));
                    setShowCloudPopover(false);
                    setShowToolsMenu(false);
                    setShowAccountMenu(false);
                    setShowQuickCreateMenu((p) => !p);
                  }}
                  title="ثبت سریع فاکتور، سند حسابداری یا چک جدید"
                  aria-label="ثبت سریع سند یا فاکتور جدید"
                  aria-expanded={showQuickCreateMenu}
                  className="h-8 w-8 sm:h-9 sm:w-auto sm:px-3.5 min-w-0 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] text-xs font-bold cyan-glow transition-all cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden md:inline truncate">جدید</span>
                </button>

                {showQuickCreateMenu && (
                  <div
                    className={`fixed inset-0 ${Z_LAYER.popoverBackdrop}`}
                    onClick={() => setShowQuickCreateMenu(false)}
                    aria-hidden="true"
                  />
                )}
                <AnimatePresence>
                  {showQuickCreateMenu && (
                    <motion.div
                      key="quick-create-popover"
                      initial={{ opacity: 0, y: -8, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -6, scale: 0.97 }}
                        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                        className={`fixed inset-x-3 top-20 sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-2 sm:w-56 ${Z_LAYER.popoverSurface} rounded-2xl apex-glass-popover p-1.5 text-right space-y-0.5`}
                      >
                        <div className="px-2.5 py-1 text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200/60 dark:border-white/[0.08] mb-1">
                          ثبت فوری عملیات مالی
                        </div>
                        {[
                          {
                            label: 'فاکتور فروش جدید',
                            icon: FileText,
                            accent: 'text-emerald-600 dark:text-emerald-400',
                            onClick: () => navigate('invoices', 'new-sale', 'inv-sale'),
                          },
                          {
                            label: 'فاکتور خرید جدید',
                            icon: FileSpreadsheet,
                            accent: 'text-sky-600 dark:text-sky-400',
                            onClick: () => navigate('invoices', 'new-purchase', 'inv-purchase'),
                          },
                          {
                            label: 'سند حسابداری جدید',
                            icon: BookOpen,
                            accent: 'text-[#3B66F5] dark:text-[#7C9BFF]',
                            onClick: () => navigate('vouchers', 'new-voucher', 'voucher-new'),
                          },
                          {
                            label: 'ثبت چک و خزانه',
                            icon: Landmark,
                            accent: 'text-amber-600 dark:text-amber-400',
                            onClick: () => navigate('treasury', 'cheques', 'tr-cheques'),
                          },
                        ].map((action) => {
                          const Icon = action.icon;
                          return (
                            <button
                              key={action.label}
                              type="button"
                              onClick={() => {
                                setShowQuickCreateMenu(false);
                                action.onClick();
                              }}
                              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100/80 dark:hover:bg-white/[0.08] transition-colors cursor-pointer text-right"
                            >
                              <Icon className={`w-4 h-4 shrink-0 ${action.accent}`} />
                              <span className="truncate">{action.label}</span>
                            </button>
                          );
                        })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* Optional Pinned Action Palette Trigger (Alt+P) */}
            {topBarPrefs.showActionPalette && (
              <button
                type="button"
                onClick={() => setShowActionPalette(true)}
                title="پالت دستورات فوری حسابداری (Alt+P)"
                aria-label="پالت دستورات فوری حسابداری"
                className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-600 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
              >
                <Command className="w-[17px] h-[17px] text-indigo-600 dark:text-indigo-400" />
              </button>
            )}

            {/* Optional Pinned Table Density Toggle (Alt+D) */}
            {topBarPrefs.showTableDensity && (
              <div className="hidden md:flex shrink-0">
                <TableDensityToggle variant="header-button" className="h-9 !rounded-full" />
              </div>
            )}

            {/* Floating Paper-Tape Calculator Toggle (Alt+C) */}
            {topBarPrefs.showCalculator && (
              <button
                type="button"
                onClick={() => setShowCalculator((prev) => !prev)}
                title="ماشین‌حساب حسابداری شناور با نوار کاغذی و تزریق به فیلد مبلغ (Alt+C)"
                aria-label="باز کردن ماشین‌حساب حسابداری"
                className={`hidden md:inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors cursor-pointer shrink-0 ${
                  showCalculator
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.08]'
                }`}
              >
                <Calculator className="w-[17px] h-[17px]" />
              </button>
            )}

            {/* Single Unified Smart Financial Alerts & Activity Bell */}
            {topBarPrefs.showAlerts && (
              <button
                type="button"
                data-fly-target="notifications"
                onClick={() => {
                  window.dispatchEvent(new Event('apex:close-topbar-popovers'));
                  setShowCloudPopover(false);
                  setShowQuickCreateMenu(false);
                  setShowToolsMenu(false);
                  setShowAccountMenu(false);
                  setShowAlertsDrawer(true);
                }}
                title="مرکز اعلان‌های هوشمند (چک‌ها، تراز و ردپای آخرین اسناد)"
                aria-label="مرکز اعلان‌های مالی و اقدامات اخیر"
                className="relative h-8 w-8 sm:h-9 sm:w-9 inline-flex items-center justify-center rounded-full text-slate-600 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
              >
                <Bell className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px]" />
                {chequeAlertSummary.urgentAlerts.length + auditReport.errorCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[9.5px] font-bold font-code tabular-nums flex items-center justify-center leading-none shadow-xs">
                    {toPersianDigits(chequeAlertSummary.urgentAlerts.length + auditReport.errorCount)}
                  </span>
                )}
              </button>
            )}

            {/* Offline-First 3-Device Live P2P Mesh Status Indicator & Popover */}
            {topBarPrefs.showCloudSync && (
              <div className="hidden sm:block shrink-0">
                <HeaderMeshStatusWidget
                  localMesh={localMesh}
                  isOnline={isOnline}
                  deviceLabel={deviceLabel}
                  combinedPendingQueueCount={combinedPendingQueueCount}
                  conflictDefaultMode={conflictDefaultMode}
                  onUpdateConflictMode={updateConflictDefaultMode}
                  lastLocalBackupAt={lastLocalBackupAt}
                  localSnapshotCount={localSnapshots.length}
                  onTriggerLocalBackup={() => void triggerLocalBackupNow(false)}
                  open={showCloudPopover}
                  onToggle={() => {
                    window.dispatchEvent(new Event('apex:close-topbar-popovers'));
                    setShowQuickCreateMenu(false);
                    setShowToolsMenu(false);
                    setShowAccountMenu(false);
                    setShowCloudPopover((p) => !p);
                  }}
                  onClose={() => setShowCloudPopover(false)}
                  onOpenP2PSettings={() => navigate('settings', 'local-folder-mesh', 'tool-settings')}
                  onOpenLocalBackupSettings={() => navigate('settings', 'local-backup', 'tool-local-backup')}
                  onOpenQueueMonitor={() => setShowQueueMonitor(true)}
                  onOpenAuditLog={() => navigate('audit', 'p2p_mesh_log', 'audit-center')}
                />
              </div>
            )}

            {/* Optional Pinned 1-Click Privacy Blur Button (Alt+H) */}
            {topBarPrefs.showQuickPrivacy && (
              <button
                type="button"
                onClick={() => togglePrivacyBlur()}
                title={
                  privacyBlur
                    ? 'حالت حریم خصوصی فعال است — کلیک برای نمایش مبالغ (Alt+H)'
                    : 'مخفی‌سازی سریع مبالغ مالی (Alt+H)'
                }
                aria-label="مخفی‌سازی سریع مبالغ مالی"
                aria-pressed={privacyBlur}
                className={`inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full transition-colors cursor-pointer shrink-0 ${
                  privacyBlur
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-400/50'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.08]'
                }`}
              >
                {privacyBlur ? (
                  <EyeOff className="w-[17px] h-[17px]" />
                ) : (
                  <Eye className="w-[17px] h-[17px]" />
                )}
              </button>
            )}

            {/* Animated 1-Click Theme Switch (Dark / Light / Paper — Video 00:13 -> 00:14 morph) */}
            {topBarPrefs.showQuickTheme && (
              <button
                type="button"
                onClick={cycleThemeMode}
                title={
                  themeMode === 'dark'
                    ? 'پوسته تاریک — کلیک برای حالت روشن'
                    : themeMode === 'light'
                      ? 'پوسته روشن — کلیک برای حالت کاغذی'
                      : 'پوسته کاغذی — کلیک برای حالت تاریک'
                }
                aria-label="تغییر سریع پوسته نمایش"
                className={`h-8 w-8 sm:h-9 sm:w-9 inline-flex items-center justify-center rounded-full transition-colors cursor-pointer shrink-0 overflow-hidden ${
                  themeMode === 'paper'
                    ? 'bg-amber-100/80 text-amber-900 border border-amber-300/70'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08]'
                }`}
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={themeMode}
                    initial={{ rotate: -40, scale: 0.65, opacity: 0 }}
                    animate={{ rotate: 0, scale: 1, opacity: 1 }}
                    exit={{ rotate: 40, scale: 0.65, opacity: 0 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="inline-flex items-center justify-center"
                  >
                    {themeMode === 'dark' ? (
                      <Sun className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px] text-amber-400" />
                    ) : themeMode === 'paper' ? (
                      <BookOpen className="w-[16px] h-[16px] sm:w-[17px] sm:h-[17px] text-amber-800" />
                    ) : (
                      <Moon className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px] text-[#3B66F5]" />
                    )}
                  </motion.span>
                </AnimatePresence>
              </button>
            )}

            {/* Appearance Studio (Theme Mode + Privacy Blur + Palettes + Glass + Glow) */}
            {topBarPrefs.showAppearance && (
              <div className="shrink-0">
                <AppearanceStudioPopover
                  themeMode={themeMode}
                  onSelectThemeMode={(mode) => applyThemeMode(mode)}
                  onSwitchToDark={() => applyThemeMode('dark')}
                  onOpenAdvancedTheme={() => navigate('settings', 'ui-theme', 'tool-ui-theme')}
                  onOpenChange={(isOpen) => {
                    if (isOpen) {
                      setShowCloudPopover(false);
                      setShowQuickCreateMenu(false);
                      setShowToolsMenu(false);
                      setShowAccountMenu(false);
                    }
                  }}
                />
              </div>
            )}

            {/* Quick Workspace Tools & Top Bar Customization Menu */}
            <div className="relative" data-tour="action-palette">
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new Event('apex:close-topbar-popovers'));
                  setShowCloudPopover(false);
                  setShowQuickCreateMenu(false);
                  setShowAccountMenu(false);
                  setShowToolsMenu((p) => !p);
                }}
                title="ابزارهای سریع و شخصی‌سازی دکمه‌های نوار بالا"
                aria-label="ابزارهای سریع و شخصی‌سازی نوار بالا"
                aria-expanded={showToolsMenu}
                className={`relative h-8 w-8 sm:h-9 sm:w-9 inline-flex items-center justify-center rounded-full transition-colors cursor-pointer shrink-0 ${
                  showToolsMenu
                    ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-400/40'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.08]'
                }`}
              >
                <LayoutGrid className="w-[17px] h-[17px]" />
              </button>

              {showToolsMenu && (
                <div
                  className={`fixed inset-0 ${Z_LAYER.popoverBackdrop}`}
                  onClick={() => setShowToolsMenu(false)}
                  aria-hidden="true"
                />
              )}
              <AnimatePresence>
                {showToolsMenu && (
                  <motion.div
                    key="tools-popover"
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.7 }}
                    className={`fixed inset-x-3 top-20 sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-2 sm:w-[348px] max-h-[calc(100dvh-10.5rem)] sm:max-h-[82dvh] overflow-y-auto overscroll-y-contain ${Z_LAYER.popoverSurface} rounded-2xl apex-glass-popover p-2.5 text-right space-y-2`}
                  >
                    {/* 2-Tab Segmented Switch: Quick Tools | Customize Top Bar */}
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200/70 dark:border-white/[0.08] min-w-0">
                      <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-slate-100/90 dark:bg-white/[0.06] flex-1 min-w-0">
                        <button
                          type="button"
                          onClick={() => setToolsPopoverTab('tools')}
                          className={`min-w-0 inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                            toolsPopoverTab === 'tools'
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                          }`}
                        >
                          <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">ابزارهای سریع</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setToolsPopoverTab('customize')}
                          className={`min-w-0 inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                            toolsPopoverTab === 'customize'
                              ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-xs'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                          }`}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">شخصی‌سازی نوار بالا</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowToolsMenu(false)}
                        className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                        aria-label="بستن منو"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {toolsPopoverTab === 'tools' ? (
                      <div className="space-y-1.5">
                        {/* Always-reachable Search if user hid it from Top Bar */}
                        {!topBarPrefs.showSearch && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowToolsMenu(false);
                              setShowCommandPalette(true);
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-2">
                              <Search className="w-4 h-4 text-indigo-500 shrink-0" />
                              <span>جستجوی هوشمند سراسری</span>
                            </span>
                            <kbd className="font-code text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400">
                              Ctrl+K
                            </kbd>
                          </button>
                        )}

                        {/* Action Palette (Alt+P) */}
                        <button
                          type="button"
                          onClick={() => {
                            setShowToolsMenu(false);
                            setShowActionPalette(true);
                          }}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Command className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                            <span>پالت دستورات فوری حسابداری</span>
                          </span>
                          <kbd className="font-code text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400">
                            Alt+P
                          </kbd>
                        </button>

                        {/* Calculator */}
                        <button
                          type="button"
                          onClick={() => {
                            setShowToolsMenu(false);
                            setShowCalculator((prev) => !prev);
                          }}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Calculator className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                            <span>ماشین‌حساب حسابداری شناور</span>
                          </span>
                          <kbd className="font-code text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400">
                            Alt+C
                          </kbd>
                        </button>

                        {/* Alerts Center Shortcut (always reachable even if Bell hidden) */}
                        {!topBarPrefs.showAlerts && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowToolsMenu(false);
                              setShowAlertsDrawer(true);
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-2">
                              <Bell className="w-4 h-4 text-rose-500 shrink-0" />
                              <span>مرکز اعلان‌های مالی و فعالیت‌ها</span>
                            </span>
                            {chequeAlertSummary.urgentAlerts.length + auditReport.errorCount > 0 && (
                              <span className="font-code text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-rose-600 text-white">
                                {toPersianDigits(
                                  chequeAlertSummary.urgentAlerts.length + auditReport.errorCount
                                )}
                              </span>
                            )}
                          </button>
                        )}

                        {/* Currency switch remains available in the tools menu */}
                        <button
                            type="button"
                            onClick={() => {
                              const nextUnit = profile.currencyUnit === 'IRT' ? 'IRR' : 'IRT';
                              setCurrencyUnit(nextUnit);
                              showToast(
                                nextUnit === 'IRT'
                                  ? 'واحد نمایش به «تومان» تغییر یافت.'
                                  : 'واحد نمایش به «ریال» تغییر یافت.'
                              );
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-2">
                              <Wallet className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                              <span>واحد پول نمایش برنامه</span>
                            </span>
                            <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                              {profile.currencyUnit === 'IRT' ? 'تومان' : 'ریال'}
                            </span>
                        </button>

                        {/* Fallback Theme & Privacy Controls if Appearance & Quick buttons hidden */}
                        {!topBarPrefs.showAppearance && !topBarPrefs.showQuickTheme && (
                          <button
                            type="button"
                            onClick={cycleThemeMode}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-2">
                              {themeMode === 'dark' ? (
                                <Sun className="w-4 h-4 text-amber-400 shrink-0" />
                              ) : themeMode === 'paper' ? (
                                <BookOpen className="w-4 h-4 text-amber-700 shrink-0" />
                              ) : (
                                <Moon className="w-4 h-4 text-indigo-500 shrink-0" />
                              )}
                              <span>تغییر پوسته نمایش</span>
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              {themeMode === 'dark' ? 'تاریک' : themeMode === 'paper' ? 'کاغذی' : 'روشن'}
                            </span>
                          </button>
                        )}

                        {!topBarPrefs.showAppearance && !topBarPrefs.showQuickPrivacy && (
                          <button
                            type="button"
                            onClick={() => togglePrivacyBlur()}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-2">
                              {privacyBlur ? (
                                <EyeOff className="w-4 h-4 text-amber-600 shrink-0" />
                              ) : (
                                <Eye className="w-4 h-4 text-slate-500 shrink-0" />
                              )}
                              <span>حالت حریم خصوصی (تارکردن مبالغ)</span>
                            </span>
                            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              {privacyBlur ? 'فعال' : 'خاموش'}
                            </span>
                          </button>
                        )}

                        {!topBarPrefs.showCloudSync && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowToolsMenu(false);
                              navigate('settings', 'local-folder-mesh', 'tool-settings');
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-2">
                              <Network className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                              <span>همگام‌سازی P2P و بکاپ محلی</span>
                            </span>
                            <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                              {localMesh.connectedPeerCount > 0
                                ? `${toPersianDigits(localMesh.connectedPeerCount)} همتا`
                                : 'محلی'}
                            </span>
                          </button>
                        )}

                        {/* Full-Width Zen Table Mode */}
                        <button
                          type="button"
                          onClick={() => {
                            setShowToolsMenu(false);
                            toggleZenTableMode();
                          }}
                          className="hidden lg:flex w-full items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            {zenTableMode ? (
                              <Minimize2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                            ) : (
                              <Maximize2 className="w-4 h-4 text-slate-500 shrink-0" />
                            )}
                            <span>نمای تمام‌عرض جداول (بدون منوی کناری)</span>
                          </span>
                          <kbd className="font-code text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400">
                            Alt+F
                          </kbd>
                        </button>

                        {/* Table Density Switch */}
                        <div className="px-2.5 py-2 rounded-xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            تراکم جداول مالی
                          </span>
                          <TableDensityToggle variant="segmented" />
                        </div>

                        {/* Ledger Health & Instant Local Backup */}
                        <div className="px-2.5 py-2 rounded-xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.06] space-y-2">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                              <ShieldCheck
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  auditReport.errorCount > 0
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-emerald-600 dark:text-emerald-400'
                                }`}
                              />
                              <span>
                                {auditReport.errorCount > 0
                                  ? `${toPersianDigits(auditReport.errorCount)} خطای تراز شناسایی شد`
                                  : 'سلامت و تراز دفاتر مطلوب'}
                              </span>
                            </span>
                            <span className="font-code text-[10px] text-slate-500 dark:text-slate-400">
                              {lastLocalBackupAt ? toPersianDigits(lastLocalBackupAt) : 'بکاپ محلی'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setShowToolsMenu(false);
                              void triggerLocalBackupNow(false);
                            }}
                            className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-950/80 text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            <HardDrive className="w-3.5 h-3.5 shrink-0" />
                            <span>ثبت پشتیبان فوری روی دستگاه</span>
                          </button>
                        </div>

                        {/* Native PWA Notifications Quick Control */}
                        {nativeNotifications.isSupported && (
                          <div className="px-2.5 py-2 rounded-xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between gap-2 text-[11px]">
                            <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-medium truncate">
                              {nativeNotifications.permission === 'granted' &&
                              nativeNotifications.prefs.enabled ? (
                                <BellRing className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              ) : (
                                <BellOff className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              )}
                              <span className="truncate">اعلان بومی سررسید چک</span>
                            </span>
                            {nativeNotifications.permission === 'default' ? (
                              <button
                                type="button"
                                onClick={() => void nativeNotifications.requestPermission()}
                                className="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer whitespace-nowrap"
                              >
                                فعال‌سازی
                              </button>
                            ) : nativeNotifications.permission === 'granted' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  nativeNotifications.updatePrefs({
                                    enabled: !nativeNotifications.prefs.enabled,
                                  })
                                }
                                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-medium cursor-pointer whitespace-nowrap"
                              >
                                {nativeNotifications.prefs.enabled ? 'فعال' : 'متوقف'}
                              </button>
                            ) : (
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap">مسدود</span>
                            )}
                          </div>
                        )}

                        {/* System Settings Link */}
                        <button
                          type="button"
                          onClick={() => {
                            setShowToolsMenu(false);
                            navigate('settings', undefined, 'tool-settings');
                          }}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Settings className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                            <span>تنظیمات سیستم و راهنما</span>
                          </span>
                        </button>
                      </div>
                    ) : (
                      /* TAB 2: TOP BAR CUSTOMIZATION */
                      (() => {
                        const activePreset = detectActiveTopBarPreset(topBarPrefs);
                        const activeBtnCount = countVisibleTopBarButtons(topBarPrefs);
                        return (
                          <div className="space-y-2.5 px-0.5">
                            {/* Quick Presets */}
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                  چیدمان آماده · {toPersianDigits(activeBtnCount)} از{' '}
                                  {toPersianDigits(TOPBAR_BUTTON_KEYS.length)} دکمه فعال
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    resetTopBarPrefs();
                                    showToast('چیدمان نوار بالا به حالت پیش‌فرض بازنشانی شد.');
                                  }}
                                  className="inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>بازنشانی</span>
                                </button>
                              </div>
                              <div className="grid grid-cols-3 gap-1">
                                {(['minimal', 'balanced', 'full'] as TopBarPresetId[]).map((presetId) => {
                                  const isSelected = activePreset === presetId;
                                  return (
                                    <button
                                      key={presetId}
                                      type="button"
                                      onClick={() => {
                                        applyTopBarPreset(presetId);
                                        showToast(`چیدمان نوار بالا روی «${TOPBAR_PRESETS[presetId].label}» تنظیم شد.`);
                                      }}
                                      className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                                        isSelected
                                          ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                                          : 'border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.04] hover:border-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 text-slate-700 dark:text-slate-200'
                                      }`}
                                    >
                                      {TOPBAR_PRESETS[presetId].label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Glass Translucency Selector for Top Bar & Tabs Strip */}
                            <div className="space-y-1.5 pt-1 border-t border-slate-200/70 dark:border-white/[0.08]">
                              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                میزان شیشه‌ای بودن نوار بالا و نوار تب‌ها
                              </div>
                              <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-slate-100/80 dark:bg-white/[0.05]">
                                {TOPBAR_GLASS_OPTIONS.map((opt) => {
                                  const active = topBarPrefs.glassStyle === opt.id;
                                  return (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() => updateTopBarPrefs({ glassStyle: opt.id })}
                                      className={`py-1 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                                        active
                                          ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-xs'
                                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Individual Top Bar Button Toggles */}
                            <div className="space-y-1 pt-1 border-t border-slate-200/70 dark:border-white/[0.08]">
                              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                دکمه‌های قابل نمایش در نوار بالا
                              </div>
                              <div className="grid grid-cols-1 gap-0.5">
                                {(
                                  [
                                    { key: 'showSearch', label: 'نوار جستجوی هوشمند (Ctrl+K)' },
                                    { key: 'showQuickCreate', label: 'دکمه ثبت سریع سند و فاکتور (+ جدید)' },
                                    { key: 'showCalculator', label: 'ماشین‌حساب شناور (Alt+C)' },
                                    { key: 'showAlerts', label: 'زنگوله مرکز اعلان‌های مالی' },
                                    { key: 'showCloudSync', label: 'دکمه وضعیت همگام‌سازی P2P و آفلاین' },
                                    { key: 'showAppearance', label: 'استودیو ظاهر و پالت رنگی' },
                                    { key: 'showQuickTheme', label: 'تغییر تک‌کلیک پوسته (روشن/تاریک/کاغذی)' },
                                    { key: 'showQuickPrivacy', label: 'مخفی‌سازی تک‌کلیک مبالغ (Alt+H)' },
                                    { key: 'showTableDensity', label: 'تغییر سریع تراکم جداول (Alt+D)' },
                                    { key: 'showActionPalette', label: 'پالت دستورات فوری (Alt+P)' },
                                  ] as Array<{ key: (typeof TOPBAR_BUTTON_KEYS)[number]; label: string }>
                                ).map((item) => {
                                  const enabled = topBarPrefs[item.key];
                                  return (
                                    <button
                                      key={item.key}
                                      type="button"
                                      role="switch"
                                      aria-checked={enabled}
                                      onClick={() => updateTopBarPrefs({ [item.key]: !enabled })}
                                      className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/60 dark:hover:bg-white/[0.06] text-[11.5px] transition-colors cursor-pointer"
                                    >
                                      <span className="text-slate-700 dark:text-slate-200 font-medium truncate">
                                        {item.label}
                                      </span>
                                      <span
                                        className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                                          enabled
                                            ? 'bg-indigo-600 justify-start'
                                            : 'bg-slate-300 dark:bg-slate-700 justify-end'
                                        }`}
                                      >
                                        <span className="w-3.5 h-3.5 rounded-full bg-white shadow-xs" />
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Lower Bars, Height & Sticky Behavior */}
                            <div className="pt-1.5 border-t border-slate-200/70 dark:border-white/[0.08] space-y-0.5">
                              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                نوارهای کمکی و چیدمان هدر
                              </div>
                              {(
                                [
                                  { key: 'showTabsBar', label: 'نمایش نوار تب‌های باز زیر هدر' },
                                  { key: 'showBreadcrumbBar', label: 'نمایش نوار مسیر صفحه (Breadcrumb)' },
                                  { key: 'stickyHeader', label: 'ثابت ماندن نوار بالا هنگام اسکرول' },
                                  { key: 'compactBar', label: 'حالت فشرده نوار بالا (فضای کاری بیشتر)' },
                                ] as Array<{
                                  key: 'showTabsBar' | 'showBreadcrumbBar' | 'stickyHeader' | 'compactBar';
                                  label: string;
                                }>
                              ).map((item) => {
                                const enabled = topBarPrefs[item.key];
                                return (
                                  <button
                                    key={item.key}
                                    type="button"
                                    role="switch"
                                    aria-checked={enabled}
                                    onClick={() => updateTopBarPrefs({ [item.key]: !enabled })}
                                    className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/60 dark:hover:bg-white/[0.06] text-[11.5px] transition-colors cursor-pointer"
                                  >
                                    <span className="text-slate-700 dark:text-slate-200 font-medium truncate">
                                      {item.label}
                                    </span>
                                    <span
                                      className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                                        enabled
                                          ? 'bg-teal-600 justify-start'
                                          : 'bg-slate-300 dark:bg-slate-700 justify-end'
                                      }`}
                                    >
                                      <span className="w-3.5 h-3.5 rounded-full bg-white shadow-xs" />
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <span className="h-5 w-px bg-slate-200 dark:bg-white/10 mx-0.5 shrink-0" aria-hidden="true" />

            {/* Hidden Avatar File Input */}
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              aria-label="انتخاب عکس پروفایل"
              onChange={handleAvatarFileChange}
            />

            {/* Clean Unified User Account Dropdown */}
            <div className="relative min-w-0 shrink-0">
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new Event('apex:close-topbar-popovers'));
                  setShowCloudPopover(false);
                  setShowQuickCreateMenu(false);
                  setShowToolsMenu(false);
                  setShowAccountMenu((p) => !p);
                }}
                title={`${activeOperator.fullName} — حساب کاربری و تنظیمات`}
                aria-label="منوی حساب کاربری"
                aria-expanded={showAccountMenu}
                className="h-8 sm:h-9 pl-1.5 sm:pl-2 pr-1 min-w-0 inline-flex items-center gap-2 rounded-full hover:bg-white/55 dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                <span className="block w-7 h-7 shrink-0">
                  {profile.profilePhotoData && !avatarError ? (
                    <img
                      src={profile.profilePhotoData}
                      alt={`عکس پروفایل ${profile.displayName || activeOperator.fullName}`}
                      onError={() => setAvatarError(true)}
                      className="w-7 h-7 rounded-full object-cover border border-slate-200 dark:border-white/15"
                    />
                  ) : !avatarError ? (
                    <img
                      src={financeDirectorAvatar}
                      alt={activeOperator.fullName}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarError(true)}
                      className="w-7 h-7 rounded-full object-cover border border-slate-200 dark:border-white/15"
                    />
                  ) : (
                    <span className="w-7 h-7 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[11px] font-bold">
                      {(profile.displayName || activeOperator.fullName).slice(0, 1)}
                    </span>
                  )}
                </span>
                <span className="hidden 2xl:inline text-xs font-semibold text-[#0F172A] dark:text-white whitespace-nowrap max-w-[110px] truncate">
                  {activeOperator.fullName}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:block" />
              </button>

              {showAccountMenu && (
                <div
                  className={`fixed inset-0 ${Z_LAYER.popoverBackdrop}`}
                  onClick={() => setShowAccountMenu(false)}
                  aria-hidden="true"
                />
              )}
              <AnimatePresence>
                {showAccountMenu && (
                  <motion.div
                    key="account-popover"
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.7 }}
                    className={`fixed inset-x-3 top-20 sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-2 sm:w-64 max-h-[calc(100dvh-10.5rem)] sm:max-h-[82dvh] overflow-y-auto overscroll-y-contain ${Z_LAYER.popoverSurface} rounded-2xl apex-glass-popover p-2 text-right space-y-1`}
                  >
                    {/* User Summary */}
                    <div className="px-2.5 py-2 border-b border-slate-100 dark:border-white/[0.06]">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {activeOperator.fullName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {RBAC_ROLE_LABELS[activeOperator.role].split('(')[0].trim()}
                        {localMesh.selectedDeviceProfile
                          ? ` · ${localMesh.selectedDeviceProfile.shortLabel}`
                          : ' · حالت محلی PWA'}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShowAccountMenu(false);
                        avatarInputRef.current?.click();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                    >
                      <Camera className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>تغییر عکس پروفایل</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowAccountMenu(false);
                        navigate('settings', 'rbac', 'tool-rbac');
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                    >
                      <Users className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>پروفایل و دسترسی‌ها (RBAC)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowAccountMenu(false);
                        navigate('settings', undefined, 'tool-settings');
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                    >
                      <Settings className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>تنظیمات سیستم</span>
                    </button>

                    <div className="pt-1 border-t border-slate-100 dark:border-white/[0.06]">
                      <button
                        type="button"
                        onClick={() => {
                          setShowAccountMenu(false);
                          navigate('settings', 'local-folder-mesh', 'tool-settings');
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/35 transition-colors cursor-pointer"
                      >
                        <Network className="w-4 h-4 shrink-0" />
                        <span>تنظیمات شبکه ۳ دستگاه (P2P)</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Browser-style Open Workspace Tabs Strip (customizable visibility) */}
        {topBarPrefs.showTabsBar && (
          <WorkspaceTabsBar
            activeModule={activeModule}
            activeSubKey={activeSubKey}
            moduleIntent={moduleIntent}
            barGlassStyle={topBarPrefs.glassStyle}
            hasBelowBar={topBarPrefs.showBreadcrumbBar}
            onNavigate={navigate}
          />
        )}

        {/* Clickable Smart Breadcrumb & Quick-Jump Bar (customizable visibility) */}
        {topBarPrefs.showBreadcrumbBar && (
          <SmartBreadcrumbBar
            activeModule={activeModule}
            activeSubKey={activeSubKey}
            moduleIntent={moduleIntent}
            history={navHistory}
            barGlassStyle={topBarPrefs.glassStyle}
            onNavigate={navigate}
            onGoBack={handleGoBack}
            canGoBack={navHistory.length > 1}
            zenTableMode={zenTableMode}
            onToggleZenTableMode={toggleZenTableMode}
          />
        )}

        </div>

        {/* Active Module Viewport — instant non-blocking switch (no exit waterfall delay) */}
        <main
          id="main-accounting-viewport"
          data-tour="main-viewport"
          tabIndex={-1}
          onScroll={() => {
            if (hoveredSlimTip) setHoveredSlimTip(null);
          }}
          className={`apex-autohide-scroll flex-1 min-w-0 min-h-0 overflow-y-auto overflow-x-clip overscroll-y-contain px-3 sm:px-4 lg:px-6 pt-3.5 scroll-pt-4 pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] sm:pb-36 md:pb-6 ${
            zenTableMode ? 'max-w-none' : 'max-w-[1440px]'
          } w-full mx-auto focus:outline-none`}
        >
          <div
            key={activeModule === 'dashboard' && activeSubKey === 'dash-analytics' ? 'dashboard:analytics' : activeModule}
            className="apex-module-enter min-w-0 max-w-full"
          >
            <Suspense fallback={<ModuleSkeletonFallback activeModule={activeModule} />}>
                {activeModule === 'dashboard' && (
                  <DashboardView
                    onNavigate={navigate}
                    onOpenCopilot={() => setShowCopilot(true)}
                    localMesh={localMesh}
                    onOpenQueueMonitor={() => setShowQueueMonitor(true)}
                    onOpenSystemHealth={() => setShowHealthDrawer(true)}
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                  />
                )}
                {activeModule === 'invoices' && (
                  <InvoicesView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                  />
                )}
                {activeModule === 'vouchers' && (
                  <VouchersView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                    onNavigate={navigate}
                  />
                )}
                {activeModule === 'audit' && (
                  <AuditView
                    onNavigate={navigate}
                    onOpenSystemHealth={() => setShowHealthDrawer(true)}
                    onOpenQueueMonitor={() => setShowQueueMonitor(true)}
                    localMesh={localMesh}
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                  />
                )}
                {activeModule === 'accounts' && (
                  <AccountsView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                  />
                )}
                {activeModule === 'parties' && (
                  <PartiesView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                  />
                )}
                {activeModule === 'inventory' && (
                  <InventoryView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                  />
                )}
                {activeModule === 'treasury' && (
                  <TreasuryView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                  />
                )}
                {activeModule === 'currencies' && (
                  <CurrenciesView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                    onNavigate={navigate}
                  />
                )}
                {activeModule === 'commercial' && (
                  <ImportAndSubcontractView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                  />
                )}
                {activeModule === 'corporate' && (
                  <CorporateView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                  />
                )}
                {activeModule === 'finance-ops' && (
                  <FinanceOpsView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                  />
                )}
                {activeModule === 'warehouse-crm' && (
                  <WarehouseCrmOpsView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                  />
                )}
                {activeModule === 'reports' && (
                  <ReportsView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                    onNavigate={navigate}
                  />
                )}
                {activeModule === 'studio' && <BrandStudioView />}
                {activeModule === 'settings' && (
                  <SettingsView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                    localMesh={localMesh}
                    nativeNotifications={nativeNotifications}
                    urgentChequeCount={chequeAlertSummary.urgentAlerts.length}
                    onNavigate={navigate}
                    onOpenQueueMonitor={() => setShowQueueMonitor(true)}
                  />
                )}
            </Suspense>
          </div>
        </main>

        {/* Stitch Spatial Floating Glassmorphic Mobile Bottom Tab Dock (< md only) */}
        <nav
          aria-label="دسترسی سریع موبایل"
          data-bar-glass={topBarPrefs.glassStyle}
          className={`md:hidden fixed bottom-[calc(env(safe-area-inset-bottom,0px)+18px)] sm:bottom-[calc(env(safe-area-inset-bottom,0px)+22px)] left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-[420px] ${Z_LAYER.mobileDock} rounded-[28px] apex-glass-bar apex-floating-mobile-dock p-1.5 no-print`}
        >
          <LayoutGroup id="mobile-bottom-dock">
            <div className="grid grid-cols-5 items-center gap-1 min-w-0">
              {[
                {
                  id: 'dashboard' as const,
                  label: 'داشبورد',
                  icon: LayoutDashboard,
                  prefetchMod: 'dashboard' as ActiveModule,
                  isActive: !mobileMenuOpen && activeModule === 'dashboard',
                  onClick: () => navigate('dashboard', undefined, 'dashboard'),
                },
                {
                  id: 'invoices' as const,
                  label: 'فاکتورها',
                  icon: Receipt,
                  prefetchMod: 'invoices' as ActiveModule,
                  isActive: !mobileMenuOpen && (activeModule === 'invoices' || activeModule === 'vouchers'),
                  onClick: () => navigate('invoices', 'new-sale', 'inv-sale'),
                },
                {
                  id: 'quick_entry_fab' as const,
                  label: 'ثبت سریع',
                  icon: Plus,
                  prefetchMod: undefined,
                  isActive: mobileQuickEntryOpen,
                  isFab: true,
                  onClick: () => setMobileQuickEntryOpen(true),
                },
                {
                  id: 'treasury' as const,
                  label: 'خزانه',
                  icon: Landmark,
                  prefetchMod: 'treasury' as ActiveModule,
                  isActive: !mobileMenuOpen && activeModule === 'treasury',
                  onClick: () => navigate('treasury', 'cheques', 'tr-cheques'),
                },
                {
                  id: 'menus' as const,
                  label: 'منوها',
                  icon: Menu,
                  prefetchMod: undefined,
                  isActive:
                    mobileMenuOpen ||
                    (activeModule !== 'dashboard' &&
                      activeModule !== 'invoices' &&
                      activeModule !== 'vouchers' &&
                      activeModule !== 'treasury'),
                  onClick: handleToggleSidebarMode,
                },
              ].map((tab) => {
                const Icon = tab.icon;
                if ('isFab' in tab && tab.isFab) {
                  return (
                    <div key={tab.id} className="flex items-center justify-center">
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.92 }}
                        onClick={tab.onClick}
                        aria-label="ثبت سریع ۱۵ ثانیه‌ای"
                        title="ثبت سریع فاکتور یا دریافت/پرداخت"
                        className="w-12 h-12 -my-1 rounded-full bg-[#00668A] dark:bg-sky-400 text-white dark:text-[#00354A] border border-cyan-300/80 cyan-glow flex items-center justify-center shadow-lg cursor-pointer transition-transform"
                      >
                        <Plus className="w-6 h-6 stroke-[2.5]" />
                      </motion.button>
                    </div>
                  );
                }
                return (
                  <motion.button
                    key={tab.id}
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    onMouseEnter={() => tab.prefetchMod && prefetchModule(tab.prefetchMod)}
                    onFocus={() => tab.prefetchMod && prefetchModule(tab.prefetchMod)}
                    onClick={tab.onClick}
                    aria-current={tab.isActive ? 'page' : undefined}
                    className={`relative min-w-0 min-h-[46px] flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-[22px] text-[10px] font-semibold transition-colors cursor-pointer ${
                      tab.isActive
                        ? 'apex-mobile-dock-item--active text-[#00668A] dark:text-[#67E8F9]'
                        : 'text-slate-600 dark:text-[#94A3B8] hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.07]'
                    }`}
                  >
                    {tab.isActive && (
                      <motion.div
                        layoutId="mobileActiveNav"
                        transition={{ type: 'spring', stiffness: 360, damping: 30, mass: 0.78 }}
                        className="apex-mobile-dock-item__active-glass absolute inset-0 rounded-[22px]"
                      >
                        <span
                          aria-hidden="true"
                          className="absolute top-1 left-1/2 -translate-x-1/2 w-5 h-[2.5px] rounded-full bg-[#00668A] dark:bg-cyan-300 shadow-[0_0_10px_rgba(103,232,249,0.9)]"
                        />
                      </motion.div>
                    )}
                    <Icon className="w-4 h-4 relative z-10 shrink-0" />
                    <span className="relative z-10 max-w-full truncate">{tab.label}</span>
                  </motion.button>
                );
              })}
            </div>
          </LayoutGroup>
        </nav>
      </div>

      {/* Global Mobile Dock 15-Second Quick Entry Frosted Sheet */}
      <MobileQuickEntrySheet
        isOpen={mobileQuickEntryOpen}
        onClose={() => setMobileQuickEntryOpen(false)}
      />

      {/* Global Floating Spatial Glass Feedback Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 22, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.72 }}
            className={`fixed bottom-[calc(env(safe-area-inset-bottom,0px)+94px)] md:bottom-5 left-1/2 -translate-x-1/2 ${Z_LAYER.toast} max-w-[92vw] inline-flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-[#0B131E]/92 backdrop-blur-xl border border-cyan-300/30 text-[#F8FAFC] text-xs font-medium shadow-2xl no-print`}
          >
            <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0" />
            <span className="leading-relaxed">{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Global Overlays (mounted strictly on demand to keep module switching lean) */}
      {showShortcuts && (
        <ShortcutHelpModal
          open={showShortcuts}
          onClose={() => setShowShortcuts(false)}
          onNavigate={navigate}
        />
      )}
      {showCommandPalette && (
        <SmartGlobalSearchModal
          open={showCommandPalette}
          onClose={() => setShowCommandPalette(false)}
          onNavigate={navigate}
        />
      )}
      {showActionPalette && (
        <AccountingActionPalette
          open={showActionPalette}
          onClose={() => setShowActionPalette(false)}
          onNavigate={navigate}
          darkMode={darkMode}
          themeMode={themeMode}
          onToggleDarkMode={cycleThemeMode}
          onOpenAuditPrint={() => {
            prefetchDrawer('print-preview');
            setShowQuickAuditPrint(true);
          }}
        />
      )}
      <UndoHistoryToast onAfterUndo={(msg) => showToast(msg)} />
      <FloatingTapeCalculator
        open={showCalculator}
        onClose={() => setShowCalculator(false)}
        onNotify={(msg) => showToast(msg)}
      />
      <SmartAlertsActivityDrawer
        open={showAlertsDrawer}
        onClose={() => setShowAlertsDrawer(false)}
        onNavigate={navigate}
      />
      <Suspense fallback={<DrawerSkeletonFallback />}>
        {showQuickAuditPrint && (
          <PrintPreviewModal
            open={showQuickAuditPrint}
            onClose={() => setShowQuickAuditPrint(false)}
            initialMode="audit-pack"
          />
        )}
        {showCopilot && (
          <SmartCopilotDrawer
            open={showCopilot}
            onClose={() => setShowCopilot(false)}
            onNavigate={navigate}
            activeModule={activeModule}
            localSyncMeta={{
              pendingOutboxCount: localMesh.pendingOutboxCount,
              connectedPeerCount: localMesh.connectedPeerCount,
              meshConfigured: Boolean(localMesh.selectedPeerId),
              localFolderConfigured: Boolean(localMesh.localFolderStatus?.folderName),
              snapshotsCount: localSnapshots.length,
              lastBackupAt: lastLocalBackupAt,
            }}
          />
        )}
        {showHealthDrawer && (
          <SystemHealthDrawer
            open={showHealthDrawer}
            onClose={() => setShowHealthDrawer(false)}
            onNavigate={navigate}
            pendingOfflineQueueCount={combinedPendingQueueCount}
            conflictPolicy={conflictPolicy}
            localMesh={localMesh}
            onOpenQueueMonitor={() => setShowQueueMonitor(true)}
          />
        )}
        {showQueueMonitor && (
          <OfflineQueueMonitorDrawer
            open={showQueueMonitor}
            onClose={() => setShowQueueMonitor(false)}
            localMesh={localMesh}
            onOpenAuditLog={() => navigate('audit', 'p2p_mesh_log', 'audit-center')}
          />
        )}
        {showOfflineGuide && (
          <OfflineSmartGuideDrawer
            open={showOfflineGuide}
            onClose={() => setShowOfflineGuide(false)}
            activeModule={activeModule}
            onNavigate={navigate}
            localMesh={localMesh}
            onOpenQueueMonitor={() => setShowQueueMonitor(true)}
          />
        )}
        {showUniversalExcelImport && (
          <UniversalExcelImportModal
            open={showUniversalExcelImport}
            initialEntity={mapActiveModuleToExcelEntity(activeModule)}
            onClose={() => setShowUniversalExcelImport(false)}
          />
        )}
      </Suspense>
      <MeshInitialSetupModal localMesh={localMesh} />
      <SessionLockModal
        open={sessionLocked}
        reason={sessionLockReason}
        onUnlock={(info) => {
          setSessionLocked(false);
          if (info?.switchedOperatorName) {
            showToast(`کاربر فعال به «${info.switchedOperatorName}» تغییر یافت.`);
          }
        }}
      />
      <SyncConflictResolutionModal
        conflict={localMesh.pendingMeshConflict}
        pendingOutboxCount={localMesh.pendingOutboxCount}
        isResolving={localMesh.isResolvingMeshConflict}
        onResolve={async (choice, rememberAsDefault, options) => {
          const ok = await localMesh.resolvePendingMeshConflict(choice, rememberAsDefault, options);
          if (ok && rememberAsDefault && choice !== 'merge_safe') {
            updateConflictDefaultMode(choice);
          }
          return ok;
        }}
        onDismiss={() => localMesh.dismissPendingMeshConflict()}
      />
      <OfflineIndicator onOpenHealth={() => setShowHealthDrawer(true)} />
      <PwaInstallPromptBanner />
      <PwaUpdateBanner
        onCreatePreUpdateBackup={() => createPreUpdateSafetyBackup('pwa_update')}
      />
      <InteractiveOnboardingTour
        open={showOnboardingTour}
        onClose={() => setShowOnboardingTour(false)}
      />
      <ExitConfirmationModal
        open={showExitConfirmModal}
        isBackingUp={isExitingWithBackup}
        onConfirmWithBackup={handleExitWithBackup}
        onConfirmWithoutBackup={performCleanExit}
        onCancel={handleCancelExit}
      />
      <FlyToTargetOverlay />
    </div>
    </MotionConfig>
  );
}

initGlobalOriginAwarenessTracker();
