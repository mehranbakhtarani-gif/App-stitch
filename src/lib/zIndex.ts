/**
 * Centralized Tailwind Z-Index Management System
 *
 * Guarantees strict, predictable stacking order across the entire shell:
 * - Aurora backdrop canvas stays behind everything (z-0)
 * - Main scrolling viewport sits at z-10
 * - Floating desktop sidebar sits at z-20
 * - Mobile bottom navigation dock sits at z-30 — ALWAYS BELOW the sticky top chrome (z-40)
 *   and top-bar popovers (z-[70]) so they never visually collide or overlap each other
 * - Floating toolbars / non-modal calculators sit at z-[68]
 * - Primary modals & side drawers sit at z-[80]
 * - Onboarding spotlight & global feedback toasts sit above modals (z-[90]..z-[95])
 */
export const Z_LAYER = {
  backdrop: 'z-0',
  content: 'z-10',
  sidebar: 'z-20',
  workspaceTabs: 'z-20',
  mobileDock: 'z-30',
  resizer: 'z-30',
  topChrome: 'z-[48]',
  statusBanner: 'z-[45]',
  undoToast: 'z-[46]',
  headerBar: 'z-50',
  popoverBackdrop: 'z-[55]',
  skipLink: 'focus:z-[60]',
  floatingBar: 'z-[62]',
  breadcrumbOpen: 'z-[65]',
  glisseMenu: 'z-[65]',
  floatingTool: 'z-[68]',
  popoverSurface: 'z-[70]',
  fullscreenTable: 'z-[72]',
  secondaryModal: 'z-[75]',
  splitCompareModal: 'z-[78]',
  modalOverlay: 'z-[80]',
  hoverPreview: 'z-[85]',
  tourBackdrop: 'z-[90]',
  tourSpotlight: 'z-[91]',
  tourCard: 'z-[92]',
  toast: 'z-[95]',
} as const;
