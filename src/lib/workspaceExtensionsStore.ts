/**
 * Shared state types, storage keys, event names, and pure localStorage hydration helpers
 * for Workspace Extensions.
 *
 * Extracted out of `WorkspaceExtensionsContext.tsx` to break the circular dependency
 * between `AccountingContext` and `WorkspaceExtensionsContext` so dependency flow is
 * strictly one-way (`WorkspaceExtensionsContext -> AccountingContext -> workspaceExtensionsStore`).
 */
import {
  BankLoan,
  BomFormula,
  DEFAULT_RECURRING_TEMPLATES,
  DEFAULT_VOLUME_DISCOUNT_RULES,
  FiscalYearArchive,
  InstallmentPlan,
  MoadianInvoiceMeta,
  PettyCashItem,
  RecurringVoucherTemplate,
  VolumeDiscountRule,
  WarehouseSlip,
  YarnDyeLot,
} from './apexExtensions';
import {
  DEFAULT_FAVORITE_KEYS,
  loadFavoriteMenus,
  loadProductApexMetaMap,
  loadReservedInvoices,
  ProductApexMeta,
  ReservedInvoice,
} from './smartIntelligence';

export const LOCAL_EXT_STORAGE_KEY = 'holoo_apex96_workspace_extensions_v2';
export const WORKSPACE_EXT_UPDATED_EVENT = 'holoo:workspace-extensions-updated';
export const WORKSPACE_EXT_IMPORTED_EVENT = 'holoo:workspace-extensions-imported';
export const WORKSPACE_EXT_RESET_EVENT = 'holoo:workspace-extensions-reset';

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

export function buildBlankWorkspaceExtensionsState(
  mode: 'blank' | 'demo' = 'blank'
): WorkspaceExtensionsState {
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
