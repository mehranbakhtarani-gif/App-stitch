import type { PanInfo, Transition, Variants } from 'framer-motion';

/**
 * ============================================================================
 * 19-PRINCIPLE UX MOTION & INTERACTION PHYSICS ENGINE
 * ============================================================================
 * Implements:
 *  1. Rolling numbers (per-digit vertical odometer wheel)
 *  2. Staggering (cascading spring list/grid entries)
 *  3. Exaggeration (elastic celebratory pop & validation recoil shake)
 *  4. Shared element transition (layoutId continuum across views/tabs)
 *  5. Origin awareness (click/tap coordinate tracking -> transform-origin)
 *  6. Morph (button -> circular spinner -> checkmark completion morph)
 *  7. Scroll snap (mandatory horizontal card lock)
 *  8. Squash and stretch (impact compression & in-flight elongation)
 *  9. Rubber banding (elastic resistance when pulling past bounds)
 * 10. Labour illusion (transparent multi-stage accounting verification steps)
 * 11. Doherty threshold (<400ms guaranteed response budget)
 * 12. Anticipation (pre-action wind-up / charge-up compression)
 * 13. Skeleton screens (geometry-faithful wireframe placeholders)
 * 14. Fitts's law (44px+ ergonomic hit targets & proximity)
 * 15. Von Restorff effect (high-salience primary CTA isolation)
 * 16. Change blindness (parabolic fly-to-badge arc across viewport)
 * 17. Interruptible motion (mid-press slide-off / click-to-abort cancellation)
 * 18. Peak-end rule (high-craft final receipt & celebratory checkmark ending)
 * 19. Fling (velocity-triggered flick dismissal even on short drag distance)
 */

export interface OriginPoint {
  x: number;
  y: number;
  timestamp: number;
}

let lastPointerOrigin: OriginPoint = {
  x: typeof window !== 'undefined' ? Math.round(window.innerWidth / 2) : 640,
  y: typeof window !== 'undefined' ? Math.round(window.innerHeight / 2) : 400,
  timestamp: 0,
};

let originTrackerInitialized = false;

/**
 * Principle 5: Origin Awareness
 * Tracks the exact mouse click / finger tap coordinates globally and exposes
 * CSS variables `--apex-origin-x` and `--apex-origin-y` on `document.documentElement`
 * so dialogs, modals, and popovers grow directly from the user's tap point.
 */
export function initGlobalOriginAwarenessTracker(): void {
  if (typeof window === 'undefined' || originTrackerInitialized) return;
  originTrackerInitialized = true;

  const recordOrigin = (clientX: number, clientY: number) => {
    if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
    lastPointerOrigin = {
      x: Math.round(clientX),
      y: Math.round(clientY),
      timestamp: performance.now(),
    };
    if (typeof document !== 'undefined') {
      const root = document.documentElement;
      root.style.setProperty('--apex-origin-x', `${lastPointerOrigin.x}px`);
      root.style.setProperty('--apex-origin-y', `${lastPointerOrigin.y}px`);
    }
  };

  window.addEventListener(
    'pointerdown',
    (e: PointerEvent) => {
      if (e.clientX > 0 || e.clientY > 0) {
        recordOrigin(e.clientX, e.clientY);
      }
    },
    { capture: true, passive: true }
  );

  window.addEventListener(
    'touchstart',
    (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) {
        recordOrigin(t.clientX, t.clientY);
      }
    },
    { capture: true, passive: true }
  );
}

export function getLastPointerOrigin(): OriginPoint {
  return lastPointerOrigin;
}

/**
 * Principle 19: Fling (Velocity-aware dismissal)
 * A quick flick closes the sheet/drawer immediately even if it barely moved (`offset` is small),
 * or closes if dragged past the distance threshold.
 */
export const FLING_VELOCITY_THRESHOLD = 380; // px/s
export const FLING_MIN_FLICK_DISTANCE = 14; // px — even a tiny 14px flick closes if velocity > 380px/s
export const DRAG_DISTANCE_THRESHOLD = 110; // px — slow drag distance threshold

export function shouldDismissOnFling(
  info: PanInfo,
  axis: 'x' | 'y',
  dismissDirection: 1 | -1 = 1
): boolean {
  const offset = axis === 'y' ? info.offset.y : info.offset.x;
  const velocity = axis === 'y' ? info.velocity.y : info.velocity.x;
  const signedOffset = offset * dismissDirection;
  const signedVelocity = velocity * dismissDirection;

  // Fast flick in the dismiss direction (Principle 19: Fling)
  if (signedVelocity >= FLING_VELOCITY_THRESHOLD && signedOffset >= FLING_MIN_FLICK_DISTANCE) {
    return true;
  }
  // Standard drag past distance threshold without strong opposite flick
  if (signedOffset >= DRAG_DISTANCE_THRESHOLD && signedVelocity > -180) {
    return true;
  }
  return false;
}

/**
 * Principle 8 (Squash & Stretch) + Principle 12 (Anticipation)
 * Interactive button/card variants:
 * - `press`: Anticipation wind-up + Squash on impact (`scaleX: 1.05, scaleY: 0.93, y: 1.5`)
 * - `hover`: Subtle stretch lift (`scaleX: 1.015, scaleY: 1.015, y: -1`)
 */
export const SQUASH_STRETCH_TAP = {
  scaleX: 1.05,
  scaleY: 0.93,
  y: 1.5,
};

export const ANTICIPATION_SPRING: Transition = {
  type: 'spring',
  stiffness: 520,
  damping: 24,
  mass: 0.65,
};

/**
 * Principle 3: Exaggeration
 * Keyframe variants for celebratory pop vs. error recoil shake.
 */
export const EXAGGERATED_POP_VARIANTS: Variants = {
  idle: { scale: 1, rotate: 0, x: 0 },
  celebrate: {
    scale: [1, 0.92, 1.12, 0.97, 1.03, 1],
    rotate: [0, -2, 2, -1, 0],
    transition: { duration: 0.42, ease: [0.22, 1, 0.36, 1] },
  },
  shake: {
    x: [0, -10, 10, -7, 7, -4, 4, 0],
    scaleX: [1, 1.04, 0.96, 1.02, 1],
    transition: { duration: 0.36, ease: 'easeInOut' },
  },
};

/**
 * Principle 16: Change Blindness — Fly-to-Target Event Bus
 * Launches a visible flying token from the clicked button to a corner badge
 * (`data-fly-target="cartable" | "outbox" | "vouchers" | "notifications"`)
 * so quiet corner counter updates are never missed.
 */
export interface FlyToTargetPayload {
  id?: string;
  label: string;
  sublabel?: string;
  tone?: 'indigo' | 'emerald' | 'amber' | 'rose';
  sourceX?: number;
  sourceY?: number;
  targetSelector?: string;
}

const FLY_EVENT_NAME = 'apex:fly-to-target';

export function triggerFlyToTarget(payload: FlyToTargetPayload): void {
  if (typeof window === 'undefined') return;
  const origin = getLastPointerOrigin();
  const detail: Required<FlyToTargetPayload> = {
    id: payload.id || `fly-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label: payload.label,
    sublabel: payload.sublabel || '',
    tone: payload.tone || 'indigo',
    sourceX: payload.sourceX ?? origin.x,
    sourceY: payload.sourceY ?? origin.y,
    targetSelector:
      payload.targetSelector ||
      '[data-fly-target="cartable"], [data-fly-target="outbox"], [data-fly-target="notifications"]',
  };
  window.dispatchEvent(new CustomEvent<Required<FlyToTargetPayload>>(FLY_EVENT_NAME, { detail }));
}

export function subscribeFlyToTarget(
  handler: (payload: Required<FlyToTargetPayload>) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (e: Event) => {
    const custom = e as CustomEvent<Required<FlyToTargetPayload>>;
    if (custom.detail) handler(custom.detail);
  };
  window.addEventListener(FLY_EVENT_NAME, listener);
  return () => window.removeEventListener(FLY_EVENT_NAME, listener);
}

/**
 * Principle 10: Labour Illusion Step Definitions
 * Shows transparent, domain-authentic accounting verification steps during fast operations
 * while staying within or near the Doherty Threshold (<400ms per stage).
 */
export const ACCOUNTING_LABOUR_STEPS = {
  quick_invoice: [
    '۱. کنترل تراز دوبل و موجودی انبار...',
    '۲. محاسبه مالیات ارزش افزوده و میانگین موزون...',
    '۳. ثبت قطعی فاکتور و صدور سند اتوماتیک ✓',
  ],
  quick_treasury: [
    '۱. اعتبارسنجی حساب معین بانک/صندوق...',
    '۲. ثبت ردیف بدهکار و بستانکار در دفتر روزنامه...',
    '۳. به‌روزرسانی مانده طرف‌حساب و رادار نقدینگی ✓',
  ],
  cartable_approval: [
    '۱. ممیزی خودکار تراز و کنترل اسناد تکراری...',
    '۲. تخصیص شماره قطعی و قفل حسابرسی...',
    '۳. انتقال به دفتر کل و صف همگام‌سازی P2P ✓',
  ],
} as const;
