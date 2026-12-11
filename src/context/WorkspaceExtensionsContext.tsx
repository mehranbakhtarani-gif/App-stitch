import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAccounting } from './AccountingContext';
import {
  BankLoan,
  BomFormula,
  DEFAULT_RECURRING_TEMPLATES,
  DEFAULT_VOLUME_DISCOUNT_RULES,
  DevicePresenceRecord,
  FiscalYearArchive,
  InstallmentPlan,
  MoadianInvoiceMeta,
  PettyCashItem,
  RecurringVoucherTemplate,
  VolumeDiscountRule,
  WarehouseSlip,
  YarnDyeLot,
} from '../lib/apexExtensions';
import {
  DEFAULT_FAVORITE_KEYS,
  loadFavoriteMenus,
  loadProductApexMetaMap,
  loadReservedInvoices,
  ProductApexMeta,
  ReservedInvoice,
  saveFavoriteMenus,
  saveProductApexMeta,
  saveReservedInvoices,
} from '../lib/smartIntelligence';
import { ActiveModule } from '../types/accounting';
import {
  loadWorkspaceExtensionsIdb,
  saveWorkspaceExtensionsIdb,
} from '../lib/operationalDb';

export const LOCAL_EXT_STORAGE_KEY = 'holoo_apex96_workspace_extensions_v2';
export const WORKSPACE_EXT_UPDATED_EVENT = 'holoo:workspace-extensions-updated';
export const WORKSPACE_EXT_IMPORTED_EVENT = 'holoo:workspace-extensions-imported';
export const WORKSPACE_EXT_RESET_EVENT = 'holoo:workspace-extensions-reset';
const LOCAL_PRESENCE_KEY = 'holoo_apex96_tab_presence_v1';

export interface WorkspaceExtensionsState {
  reservedInvoices: ReservedInvoice[];
  productMetaMap: Record<string, ProductApexMeta>;
  favoriteMenus: string[];
  pettyCashCeilingIrr: number;
  pettyCashItems: PettyCashItem[];
  recurringTemplates: RecurringVoucherTemplate[];
  bankLoans: BankLoan[];
  dyeLots: YarnDyeLot[];
  warehouseSlips: WarehouseSlip[];
  bomFormulas: BomFormula[];
  installmentPlans: InstallmentPlan[];
  volumeDiscountRules: VolumeDiscountRule[];
  moadianLinks: Record<string, MoadianInvoiceMeta>;
  fiscalArchives: FiscalYearArchive[];
}

export function buildBlankWorkspaceExtensionsState(mode: 'blank' | 'demo' = 'blank'): WorkspaceExtensionsState {
  return {
    reservedInvoices: [],
    productMetaMap: {},
    favoriteMenus: DEFAULT_FAVORITE_KEYS,
    pettyCashCeilingIrr: mode === 'demo' ? 200_000_000 : 0,
    pettyCashItems: [],
    recurringTemplates: mode === 'demo' ? DEFAULT_RECURRING_TEMPLATES : [],
    bankLoans: [],
    dyeLots: [],
    warehouseSlips: [],
    bomFormulas: [],
    installmentPlans: [],
    volumeDiscountRules: mode === 'demo' ? DEFAULT_VOLUME_DISCOUNT_RULES : [],
    moadianLinks: {},
    fiscalArchives: [],
  };
}

export function loadSavedWorkspaceExtensions(): WorkspaceExtensionsState {
  let saved: Partial<WorkspaceExtensionsState> = {};
  try {
    const raw = localStorage.getItem(LOCAL_EXT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        saved = parsed as Partial<WorkspaceExtensionsState>;
      }
    }
  } catch {
    // ignore corrupted local storage
  }

  return {
    reservedInvoices: Array.isArray(saved.reservedInvoices)
      ? saved.reservedInvoices
      : loadReservedInvoices(),
    productMetaMap:
      saved.productMetaMap && typeof saved.productMetaMap === 'object'
        ? saved.productMetaMap
        : loadProductApexMetaMap(),
    favoriteMenus:
      Array.isArray(saved.favoriteMenus) && saved.favoriteMenus.length > 0
        ? saved.favoriteMenus
        : loadFavoriteMenus() || DEFAULT_FAVORITE_KEYS,
    pettyCashCeilingIrr:
      typeof saved.pettyCashCeilingIrr === 'number' && saved.pettyCashCeilingIrr >= 0
        ? saved.pettyCashCeilingIrr
        : 0,
    pettyCashItems: Array.isArray(saved.pettyCashItems) ? saved.pettyCashItems : [],
    recurringTemplates: Array.isArray(saved.recurringTemplates) ? saved.recurringTemplates : [],
    bankLoans: Array.isArray(saved.bankLoans) ? saved.bankLoans : [],
    dyeLots: Array.isArray(saved.dyeLots) ? saved.dyeLots : [],
    warehouseSlips: Array.isArray(saved.warehouseSlips) ? saved.warehouseSlips : [],
    bomFormulas: Array.isArray(saved.bomFormulas) ? saved.bomFormulas : [],
    installmentPlans: Array.isArray(saved.installmentPlans) ? saved.installmentPlans : [],
    volumeDiscountRules: Array.isArray(saved.volumeDiscountRules) ? saved.volumeDiscountRules : [],
    moadianLinks:
      saved.moadianLinks && typeof saved.moadianLinks === 'object' ? saved.moadianLinks : {},
    fiscalArchives: Array.isArray(saved.fiscalArchives) ? saved.fiscalArchives : [],
  };
}

interface WorkspaceExtensionsContextValue extends WorkspaceExtensionsState {
  isCloudSynced: boolean;
  updateExtensions: (
    updater: (prev: WorkspaceExtensionsState) => WorkspaceExtensionsState
  ) => void;
  setReservedInvoicesSynced: (items: ReservedInvoice[]) => void;
  upsertProductMetaSynced: (productKey: string, meta: ProductApexMeta) => void;
  setFavoriteMenusSynced: (keys: string[]) => void;
  upsertMoadianMeta: (invoiceId: string, meta: MoadianInvoiceMeta) => void;
  deductDyeLotStock: (lotCode: string, productId: string, kgToDeduct: number) => void;
  restoreDyeLotStock: (lotCode: string, productId: string, kgToRestore: number) => void;
  // Live multi-device & multi-tab presence + concurrent edit locking
  onlineDevices: DevicePresenceRecord[];
  otherOnlineDevices: DevicePresenceRecord[];
  setPresenceModule: (mod: ActiveModule) => void;
  setEditingLock: (recordKey: string, recordLabel?: string) => void;
  getConflictingDevices: (recordKey: string) => DevicePresenceRecord[];
}

const WorkspaceExtensionsContext = createContext<WorkspaceExtensionsContextValue | null>(null);

export const WorkspaceExtensionsProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { deviceId, deviceLabel, activeOperator, products, isWorkspaceLoading } = useAccounting();

  const [state, setState] = useState<WorkspaceExtensionsState>(() => loadSavedWorkspaceExtensions());
  const [onlineDevices, setOnlineDevices] = useState<DevicePresenceRecord[]>([]);
  const [activePresenceModule, setActivePresenceModule] = useState<string>('dashboard');
  const [editingLock, setEditingLockState] = useState<{ key: string; label: string }>({
    key: '',
    label: '',
  });

  const tabInstanceIdRef = useRef<string>(
    `${deviceId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'dev'}_${Math.random().toString(36).slice(2, 8)}`
  );
  const stateRef = useRef(state);
  stateRef.current = state;

  // Derive dye-lots only from real loaded products (never while workspace is still hydrating)
  useEffect(() => {
    if (isWorkspaceLoading) return;
    if (stateRef.current.dyeLots.length === 0 && products.length > 0) {
      const seededLots: YarnDyeLot[] = products
        .filter((p) => p.lotNumber && p.stock > 0)
        .slice(0, 12)
        .map((p, idx) => ({
          id: `lot-seed-${p.id}`,
          productId: p.id,
          productSku: p.sku,
          productName: p.name,
          lotCode: p.lotNumber || `LOT-1405-${idx + 1}`,
          shadeCode: p.category.includes('پنبه') ? 'RAW-COTTON' : 'RAW-WHITE',
          originCountry: p.originCountry || 'چین',
          warehouse: p.warehouse,
          arrivalDate: '1405/01/15',
          initialWeightKg: p.stock,
          remainingWeightKg: p.stock,
          cartonCount:
            p.kgPerCarton && p.kgPerCarton > 0 ? Math.round(p.stock / p.kgPerCarton) : 0,
        }));
      if (seededLots.length > 0) {
        setState((prev) => (prev.dyeLots.length === 0 ? { ...prev, dyeLots: seededLots } : prev));
      }
    }
  }, [products, isWorkspaceLoading]);

  // Persist local mirror and Operational IndexedDB whenever extensions state changes
  const persistLocalMirror = useCallback((next: WorkspaceExtensionsState, emitUpdate = true) => {
    try {
      localStorage.setItem(LOCAL_EXT_STORAGE_KEY, JSON.stringify(next));
      saveReservedInvoices(next.reservedInvoices);
      saveFavoriteMenus(next.favoriteMenus);
      for (const [k, v] of Object.entries(next.productMetaMap)) {
        saveProductApexMeta(k, v);
      }
      if (emitUpdate && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(WORKSPACE_EXT_UPDATED_EVENT));
      }
    } catch {
      // ignore quota errors
    }
    void saveWorkspaceExtensionsIdb(next as unknown as Record<string, unknown>);
  }, []);

  // Hydrate workspace extensions from Operational IndexedDB first on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;
    void loadWorkspaceExtensionsIdb().then((idbPayload) => {
      if (cancelled || !idbPayload) return;
      const merged: WorkspaceExtensionsState = {
        ...loadSavedWorkspaceExtensions(),
        ...(idbPayload as Partial<WorkspaceExtensionsState>),
      };
      setState(merged);
      try {
        localStorage.setItem(LOCAL_EXT_STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // ignore quota errors
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Re-hydrate extensions whenever a P2P merge or backup restore imports a snapshot
  useEffect(() => {
    const handleImported = () => {
      const hydrated = loadSavedWorkspaceExtensions();
      setState(hydrated);
      persistLocalMirror(hydrated, false);
    };
    const handleReset = (evt: Event) => {
      const detail = (evt as CustomEvent<{ mode?: 'blank' | 'demo'; persist?: boolean }>).detail;
      const mode = detail?.mode === 'demo' ? 'demo' : 'blank';
      const shouldPersist = detail?.persist !== false;
      const clean = buildBlankWorkspaceExtensionsState(mode);
      setState(clean);
      try {
        localStorage.removeItem('holoo_apex96_product_meta_v1');
        localStorage.removeItem('holoo_apex96_reserved_invoices_v1');
      } catch {
        // ignore storage errors
      }
      if (shouldPersist) {
        persistLocalMirror(clean, false);
      } else {
        try {
          localStorage.removeItem(LOCAL_EXT_STORAGE_KEY);
        } catch {
          // ignore storage errors
        }
      }
    };
    window.addEventListener(WORKSPACE_EXT_IMPORTED_EVENT, handleImported);
    window.addEventListener(WORKSPACE_EXT_RESET_EVENT, handleReset);
    return () => {
      window.removeEventListener(WORKSPACE_EXT_IMPORTED_EVENT, handleImported);
      window.removeEventListener(WORKSPACE_EXT_RESET_EVENT, handleReset);
    };
  }, [persistLocalMirror]);

  // Local multi-tab presence & concurrent edit locking (90_000ms TTL, 25_000ms cadence)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const myTabId = tabInstanceIdRef.current;

    const readPresenceMap = (): Record<string, DevicePresenceRecord> => {
      try {
        const raw = localStorage.getItem(LOCAL_PRESENCE_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw) as Record<string, DevicePresenceRecord>;
        return parsed && typeof parsed === 'object' ? parsed : {};
      } catch {
        return {};
      }
    };

    const syncPresence = () => {
      const now = Date.now();
      const map = readPresenceMap();
      const merged: Record<string, DevicePresenceRecord> = {};
      for (const [k, rec] of Object.entries(map)) {
        if (rec && typeof rec.lastSeenMs === 'number' && now - rec.lastSeenMs <= 90_000) {
          merged[k] = rec;
        }
      }
      merged[myTabId] = {
        id: myTabId,
        ownerId: 'local_workspace',
        deviceId: myTabId,
        deviceLabel: (deviceLabel || 'دستگاه وب').slice(0, 115),
        operatorName: (activeOperator.fullName || 'مدیر مالی').slice(0, 115),
        activeModule: activePresenceModule.slice(0, 44),
        editingRecordKey: editingLock.key.slice(0, 120),
        editingRecordLabel: editingLock.label.slice(0, 175),
        lastSeenMs: now,
      };
      try {
        localStorage.setItem(LOCAL_PRESENCE_KEY, JSON.stringify(merged));
      } catch {
        // ignore storage quota errors
      }

      setOnlineDevices(Object.values(merged).sort((a, b) => b.lastSeenMs - a.lastSeenMs));
    };

    syncPresence();
    const interval = window.setInterval(() => {
      syncPresence();
    }, 25_000);
    const onStorage = (e: StorageEvent) => {
      if (e.key !== LOCAL_PRESENCE_KEY) return;
      const now = Date.now();
      const rows = Object.values(readPresenceMap()).filter(
        (r) => r && typeof r.lastSeenMs === 'number' && now - r.lastSeenMs <= 90_000
      );
      setOnlineDevices(rows.sort((a, b) => b.lastSeenMs - a.lastSeenMs));
    };
    const handleBeforeUnload = () => {
      try {
        const map = readPresenceMap();
        delete map[myTabId];
        localStorage.setItem(LOCAL_PRESENCE_KEY, JSON.stringify(map));
      } catch {
        // ignore
      }
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [
    deviceLabel,
    activeOperator.fullName,
    activePresenceModule,
    editingLock.key,
    editingLock.label,
  ]);

  const updateExtensions = useCallback(
    (updater: (prev: WorkspaceExtensionsState) => WorkspaceExtensionsState) => {
      setState((prev) => {
        const next = updater(prev);
        persistLocalMirror(next, true);
        return next;
      });
    },
    [persistLocalMirror]
  );

  const setReservedInvoicesSynced = useCallback(
    (items: ReservedInvoice[]) => {
      updateExtensions((prev) => ({ ...prev, reservedInvoices: items.slice(0, 50) }));
    },
    [updateExtensions]
  );

  const upsertProductMetaSynced = useCallback(
    (productKey: string, meta: ProductApexMeta) => {
      updateExtensions((prev) => ({
        ...prev,
        productMetaMap: {
          ...prev.productMetaMap,
          [productKey]: {
            ...prev.productMetaMap[productKey],
            ...meta,
          },
        },
      }));
    },
    [updateExtensions]
  );

  const setFavoriteMenusSynced = useCallback(
    (keys: string[]) => {
      updateExtensions((prev) => ({ ...prev, favoriteMenus: keys.slice(0, 30) }));
    },
    [updateExtensions]
  );

  const upsertMoadianMeta = useCallback(
    (invoiceId: string, meta: MoadianInvoiceMeta) => {
      updateExtensions((prev) => ({
        ...prev,
        moadianLinks: {
          ...prev.moadianLinks,
          [invoiceId]: meta,
        },
      }));
    },
    [updateExtensions]
  );

  const deductDyeLotStock = useCallback(
    (lotCode: string, productId: string, kgToDeduct: number) => {
      if (!lotCode || kgToDeduct <= 0) return;
      updateExtensions((prev) => ({
        ...prev,
        dyeLots: prev.dyeLots.map((lot) =>
          lot.productId === productId && lot.lotCode === lotCode
            ? {
                ...lot,
                remainingWeightKg: Math.max(
                  0,
                  Math.round((lot.remainingWeightKg - kgToDeduct) * 100) / 100
                ),
              }
            : lot
        ),
      }));
    },
    [updateExtensions]
  );

  const restoreDyeLotStock = useCallback(
    (lotCode: string, productId: string, kgToRestore: number) => {
      if (!lotCode || kgToRestore <= 0) return;
      updateExtensions((prev) => ({
        ...prev,
        dyeLots: prev.dyeLots.map((lot) => {
          if (lot.productId !== productId || lot.lotCode !== lotCode) return lot;
          const nextKg = Math.round((lot.remainingWeightKg + kgToRestore) * 100) / 100;
          const cap =
            typeof lot.initialWeightKg === 'number' && lot.initialWeightKg > 0
              ? lot.initialWeightKg
              : nextKg;
          return {
            ...lot,
            remainingWeightKg: Math.min(cap, nextKg),
          };
        }),
      }));
    },
    [updateExtensions]
  );

  const setPresenceModule = useCallback((mod: ActiveModule) => {
    setActivePresenceModule(mod);
  }, []);

  const setEditingLock = useCallback((recordKey: string, recordLabel = '') => {
    setEditingLockState((prev) =>
      prev.key === recordKey && prev.label === recordLabel
        ? prev
        : { key: recordKey, label: recordLabel }
    );
  }, []);

  const myTabId = tabInstanceIdRef.current;

  const otherOnlineDevices = useMemo(
    () => onlineDevices.filter((d) => d.deviceId !== myTabId),
    [onlineDevices, myTabId]
  );

  const getConflictingDevices = useCallback(
    (recordKey: string) => {
      if (!recordKey) return [];
      return otherOnlineDevices.filter((d) => d.editingRecordKey === recordKey);
    },
    [otherOnlineDevices]
  );

  const value = useMemo<WorkspaceExtensionsContextValue>(
    () => ({
      ...state,
      isCloudSynced: true,
      updateExtensions,
      setReservedInvoicesSynced,
      upsertProductMetaSynced,
      setFavoriteMenusSynced,
      upsertMoadianMeta,
      deductDyeLotStock,
      restoreDyeLotStock,
      onlineDevices,
      otherOnlineDevices,
      setPresenceModule,
      setEditingLock,
      getConflictingDevices,
    }),
    [
      state,
      updateExtensions,
      setReservedInvoicesSynced,
      upsertProductMetaSynced,
      setFavoriteMenusSynced,
      upsertMoadianMeta,
      deductDyeLotStock,
      restoreDyeLotStock,
      onlineDevices,
      otherOnlineDevices,
      setPresenceModule,
      setEditingLock,
      getConflictingDevices,
    ]
  );

  return (
    <WorkspaceExtensionsContext.Provider value={value}>
      {children}
    </WorkspaceExtensionsContext.Provider>
  );
};

export function useWorkspaceExtensions() {
  const ctx = useContext(WorkspaceExtensionsContext);
  if (!ctx) {
    throw new Error('useWorkspaceExtensions must be used inside WorkspaceExtensionsProvider');
  }
  return ctx;
}
