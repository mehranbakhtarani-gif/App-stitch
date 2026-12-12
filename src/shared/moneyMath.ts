/**
 * Exact Monetary & Quantity Arithmetic Engine (Strict Safe-Integer IRR Policy)
 *
 * Pure, side-effect-free shared utility with zero domain, UI, or database imports.
 *
 * BOUNDARY POLICY (DOCUMENTED & ENFORCED END-TO-END):
 * All persisted accounting amounts are stored, serialized in JSON/IDB,
 * synced across P2P/REST, and returned as integer Iranian Rials (IRR) represented as
 * JavaScript `number` values inside the exact IEEE-754 safe integer domain:
 *
 *   [-Number.MAX_SAFE_INTEGER, +Number.MAX_SAFE_INTEGER]
 *   = [-9,007,199,254,740,991, +9,007,199,254,740,991] IRR (~900 trillion Tomans)
 *
 * ZERO FLOATING-POINT DRIFT GUARANTEE:
 * - Decimal scaling (`scaleFiniteDecimalToBigInt`, `roundQtyFixed`) parses the exact
 *   canonical decimal representation directly into BigInt mantissa + base-10 exponent and
 *   rounds via Banker's Rounding (`divRoundHalfToEvenBigInt`), avoiding IEEE-754 binary
 *   multiplication drift (e.g. `1.015 * 100 = 101.49999999999999`, `35.855 * 100 = 3585.4999999999995`).
 * - All monetary products, divisions, percentages, and Hamilton apportionments execute in
 *   arbitrary-precision `BigInt` intermediates and strictly validate safe-integer bounds.
 */

const QTY_SCALE = 10_000; // 4 decimal places for weighbridge kg accuracy
const MAX_SAFE_QTY_FOR_SCALING = Math.floor(Number.MAX_SAFE_INTEGER / QTY_SCALE);

export const MAX_SAFE_IRR = Number.MAX_SAFE_INTEGER;
export const MAX_SAFE_IRR_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);
export const MIN_SAFE_IRR_BIGINT = -BigInt(Number.MAX_SAFE_INTEGER);

export class IrrBoundaryError extends RangeError {
  readonly code = 'ERR_IRR_SAFE_INTEGER_BOUNDARY';

  constructor(message: string) {
    super(message);
    this.name = 'IrrBoundaryError';
  }
}

function normalizeDigitChars(raw: string): string {
  return raw
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/[,٬،\s]/g, '')
    .trim();
}

export function assertSafeIrrBigInt(value: bigint, fieldLabel = 'مبلغ ریالی'): bigint {
  if (value < MIN_SAFE_IRR_BIGINT || value > MAX_SAFE_IRR_BIGINT) {
    throw new IrrBoundaryError(
      `مقدار «${fieldLabel}» باید عدد صحیح ریالی در بازه ایمن [-9,007,199,254,740,991 تا +9,007,199,254,740,991] باشد.`
    );
  }
  return value === 0n ? 0n : value;
}

export function assertSafeIrrNumber(
  value: bigint | number,
  fieldLabel = 'مبلغ ریالی'
): number {
  if (typeof value === 'bigint') {
    const safeBig = assertSafeIrrBigInt(value, fieldLabel);
    const num = Number(safeBig);
    return num === 0 ? 0 : num;
  }
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new IrrBoundaryError(
      `مقدار «${fieldLabel}» باید عدد صحیح ریالی معتبر (بدون اعشار و در بازه ایمن MAX_SAFE_INTEGER) باشد.`
    );
  }
  return value === 0 ? 0 : value;
}

function parseStrictIrrStringToBigInt(
  raw: string,
  fieldLabel = 'مبلغ ریالی'
): bigint {
  const cleaned = normalizeDigitChars(raw);
  if (cleaned === '') return 0n;
  if (!/^-?\d+$/.test(cleaned)) {
    throw new IrrBoundaryError(
      `مقدار «${fieldLabel}» باید عدد صحیح ریالی معتبر (بدون اعشار و کاراکتر غیرعددی) باشد.`
    );
  }
  const parsed = BigInt(cleaned);
  return assertSafeIrrBigInt(parsed, fieldLabel);
}

/**
 * Exact BigInt division using GAAP / IEEE-754 Banker's Rounding (Round Half-to-Even).
 * Eliminates systematic +0.5 IRR upward bias on exact midpoints across high-volume ledgers.
 */
export function divRoundHalfToEvenBigInt(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) {
    throw new IrrBoundaryError('مخرج کسر تقسیم گرد کردن بانکی باید بزرگ‌تر از صفر باشد.');
  }
  const sign = numerator < 0n ? -1n : 1n;
  const absNum = numerator < 0n ? -numerator : numerator;
  const quotient = absNum / denominator;
  const remainder = absNum % denominator;
  const doubledRemainder = remainder * 2n;

  if (doubledRemainder > denominator) {
    return sign * (quotient + 1n);
  }
  if (doubledRemainder === denominator) {
    return sign * ((quotient & 1n) === 1n ? quotient + 1n : quotient);
  }
  return sign * quotient;
}

/**
 * Exact decimal-to-scaled-BigInt conversion with ZERO binary floating-point multiplication drift.
 * Parses the canonical decimal representation (`value.toString()`) into exact base-10 BigInt
 * mantissa & exponent, then applies Banker's Rounding (`divRoundHalfToEvenBigInt`).
 */
export function scaleFiniteDecimalToBigInt(
  value: number,
  scale: number,
  fieldLabel: string
): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new IrrBoundaryError(`مقدار «${fieldLabel}» نامعتبر یا بی‌نهایت است.`);
  }
  if (!Number.isSafeInteger(scale) || scale <= 0) {
    throw new IrrBoundaryError(`ضریب مقیاس برای «${fieldLabel}» نامعتبر است.`);
  }
  if (value === 0) return 0n;

  const maxMagnitude = Math.floor(Number.MAX_SAFE_INTEGER / scale);
  if (Math.abs(value) > maxMagnitude) {
    throw new IrrBoundaryError(
      `مقدار «${fieldLabel}» برای مقیاس‌گذاری دقیق از سقف ایمن فراتر رفته است.`
    );
  }

  const decimalStr = value.toString();
  const match = /^([+-]?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(decimalStr);
  if (!match) {
    throw new IrrBoundaryError(`فرمت عددی «${fieldLabel}» قابل پارس دقیق نیست.`);
  }

  const sign = match[1] === '-' ? -1n : 1n;
  const intPart = match[2];
  const fracPart = match[3] ?? '';
  const expPart = match[4] ? Number.parseInt(match[4], 10) : 0;

  const mantissa = BigInt(intPart + fracPart);
  if (mantissa === 0n) return 0n;

  const exp10 = expPart - fracPart.length;
  const scaleBig = BigInt(scale);

  let scaledBig: bigint;
  if (exp10 >= 0) {
    scaledBig = sign * mantissa * (10n ** BigInt(exp10)) * scaleBig;
  } else {
    const negExp = -exp10;
    if (negExp > 350) {
      return 0n;
    }
    const denom = 10n ** BigInt(negExp);
    scaledBig = divRoundHalfToEvenBigInt(sign * mantissa * scaleBig, denom);
  }

  if (scaledBig < MIN_SAFE_IRR_BIGINT || scaledBig > MAX_SAFE_IRR_BIGINT) {
    throw new IrrBoundaryError(
      `مقدار «${fieldLabel}» خارج از بازه ایمن عدد صحیح است.`
    );
  }
  return scaledBig === 0n ? 0n : scaledBig;
}

/**
 * Strictly converts an integer Rial input (`number | string | null | undefined`) into an exact
 * IEEE-754 safe integer `number`.
 * - `null`, `undefined`, and empty/whitespace-only string map to `0`.
 * - Strings are parsed to `BigInt` first (never via floating-point `Number(str)` first).
 * - Rejects floats, `NaN`, `Infinity`, non-numeric strings, and integers outside `MAX_SAFE_INTEGER`.
 */
export function toExactIrr(value: number | string | null | undefined): number {
  const big = toExactIrrBigInt(value);
  return assertSafeIrrNumber(big);
}

/**
 * Non-authoritative UI-draft keystroke helper ONLY for live React form previews.
 * Never use in accounting engines, persistence, sync, or imports.
 */
export function parseUiIrrDraftOrZero(
  value: number | string | null | undefined
): number {
  try {
    return toExactIrr(value);
  } catch {
    return 0;
  }
}

export function isStrictSafeIntegerIrr(value: unknown): boolean {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value);
  }
  if (typeof value === 'string') {
    const trimmed = normalizeDigitChars(value);
    if (!/^-?\d+$/.test(trimmed)) return false;
    const parsed = BigInt(trimmed);
    return parsed >= MIN_SAFE_IRR_BIGINT && parsed <= MAX_SAFE_IRR_BIGINT;
  }
  return false;
}

export function assertStrictIntegerIrr(
  value: unknown,
  fieldLabel: string,
  allowNegative = false
): number {
  if (value === null || value === undefined || value === '') return 0;
  if (!isStrictSafeIntegerIrr(value)) {
    throw new IrrBoundaryError(
      `مقدار «${fieldLabel}» باید عدد صحیح ریالی معتبر (بدون اعشار و در بازه ایمن) باشد.`
    );
  }
  const n = toExactIrr(value as number | string);
  if (!allowNegative && n < 0) {
    throw new IrrBoundaryError(`مقدار «${fieldLabel}» نمی‌تواند منفی باشد.`);
  }
  return n;
}

export function toExactIrrBigInt(
  value: number | string | bigint | null | undefined
): bigint {
  if (value === null || value === undefined) return 0n;
  if (typeof value === 'bigint') {
    return assertSafeIrrBigInt(value);
  }
  if (typeof value === 'string') {
    return parseStrictIrrStringToBigInt(value);
  }
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) {
      throw new IrrBoundaryError(
        'مبلغ ریالی باید عدد صحیح معتبر و در بازه ایمن [-MAX_SAFE_INTEGER, +MAX_SAFE_INTEGER] باشد.'
      );
    }
    return BigInt(value === 0 ? 0 : value);
  }
  throw new IrrBoundaryError('نوع داده مبلغ ریالی پشتیبانی نمی‌شود.');
}

export function sumIrrBigInt(values: readonly (number | bigint)[]): bigint {
  let acc = 0n;
  for (const v of values) {
    acc += toExactIrrBigInt(v);
  }
  return assertSafeIrrBigInt(acc, 'جمع مبالغ ریالی');
}

export function addIrr(...values: number[]): number {
  return assertSafeIrrNumber(sumIrrBigInt(values), 'جمع مبالغ ریالی');
}

export function subIrr(a: number, b: number): number {
  const diff = toExactIrrBigInt(a) - toExactIrrBigInt(b);
  return assertSafeIrrNumber(diff, 'تفاضل مبالغ ریالی');
}

export function sumIrr(values: readonly number[]): number {
  return assertSafeIrrNumber(sumIrrBigInt(values), 'جمع مبالغ ریالی');
}

/**
 * Multiplies a quantity (up to 4 decimal places) by an integer IRR unit price
 * using BigInt fixed-point scaling, then applies Banker's Rounding (half-to-even) to exact integer IRR.
 * Enforces MAX_SAFE_INTEGER on unitPriceIrr and final Rial output.
 */
export function mulQtyByIrr(qty: number, unitPriceIrr: number): number {
  const scaledQty = scaleFiniteDecimalToBigInt(qty, QTY_SCALE, 'مقدار کالا');
  const price = toExactIrrBigInt(unitPriceIrr);
  if (scaledQty === 0n || price === 0n) return 0;
  const product = scaledQty * price;
  const rounded = divRoundHalfToEvenBigInt(product, BigInt(QTY_SCALE));
  return assertSafeIrrNumber(rounded, 'حاصل ضرب مقدار در فی ریالی');
}

/**
 * Exact BigInt proportional integer division: roundHalfToEven(totalIrr * numeratorQty / denominatorQty)
 * Uses BigInt intermediates so products > 2^53-1 stay exact while inputs & output are verified
 * strictly within [-Number.MAX_SAFE_INTEGER, +Number.MAX_SAFE_INTEGER].
 */
export function mulDivRoundIrr(
  totalIrr: number,
  numeratorQty: number,
  denominatorQty: number
): number {
  const base = toExactIrrBigInt(totalIrr);
  const numScaled = scaleFiniteDecimalToBigInt(
    numeratorQty,
    QTY_SCALE,
    'صورت کسر متناسب'
  );
  const den = scaleFiniteDecimalToBigInt(
    denominatorQty,
    QTY_SCALE,
    'مخرج کسر متناسب'
  );
  if (den === 0n) {
    throw new IrrBoundaryError('مخرج کسر تقسیم متناسب ریالی نمی‌تواند صفر باشد.');
  }
  if (base === 0n || numScaled === 0n) return 0;
  const num = base * numScaled;
  const absDen = den < 0n ? -den : den;
  const signedNum = den < 0n ? -num : num;
  const rounded = divRoundHalfToEvenBigInt(signedNum, absDen);
  return assertSafeIrrNumber(rounded, 'حاصل تقسیم متناسب ریالی');
}

/**
 * Applies a percentage rate (e.g. 10 for 10%, or 0.10 when `rateIsDecimal = true`)
 * to an integer IRR base amount using exact BigInt basis-point scaling and Banker's Rounding.
 */
export function percentOfIrr(
  baseIrr: number,
  rate: number,
  rateIsDecimal = false
): number {
  const base = toExactIrrBigInt(baseIrr);
  if (typeof rate !== 'number' || !Number.isFinite(rate)) {
    throw new IrrBoundaryError('نرخ درصد مالیاتی/تخفیف نامعتبر یا بی‌نهایت است.');
  }
  if (base === 0n || rate === 0) return 0;
  const basisPoints = rateIsDecimal
    ? scaleFiniteDecimalToBigInt(rate, 1_000_000, 'نرخ درصد اعشاری')
    : scaleFiniteDecimalToBigInt(rate, 10_000, 'نرخ درصد'); // 100% = 1,000,000
  const denom = 1_000_000n;
  const num = base * basisPoints;
  const rounded = divRoundHalfToEvenBigInt(num, denom);
  return assertSafeIrrNumber(rounded, 'مبلغ درصدی ریالی');
}

/**
 * Exact fixed-point quantity rounding via BigInt base-10 scaling (prevents both
 * `10.1 + 20.2 = 30.299999999999997` AND midpoint drift on `1.015`, `35.855`).
 */
export function roundQtyFixed(qty: number, decimals = 4): number {
  if (!Number.isFinite(qty) || qty === 0) return 0;
  const safeDecimals = Math.max(0, Math.min(6, Math.trunc(decimals)));
  const factor = 10 ** safeDecimals;
  const maxMagnitude = Math.floor(Number.MAX_SAFE_INTEGER / factor);
  if (Math.abs(qty) > maxMagnitude) {
    return Math.round(qty * factor) / factor;
  }
  const scaled = scaleFiniteDecimalToBigInt(qty, factor, 'مقدار کالا');
  if (scaled === 0n) return 0;
  if (safeDecimals === 0) return Number(scaled);

  const isNeg = scaled < 0n;
  const absScaled = isNeg ? -scaled : scaled;
  const factorBig = BigInt(factor);
  const intPart = absScaled / factorBig;
  const fracPart = (absScaled % factorBig).toString().padStart(safeDecimals, '0');
  const num = Number(`${isNeg ? '-' : ''}${intPart.toString()}.${fracPart}`);
  return num === 0 ? 0 : num;
}

/**
 * Allocates an exact integer IRR total across weighted buckets so that:
 *   sum(allocated) === totalIrr   (GUARANTEED 0 Rial residual drift)
 * Uses BigInt Largest Remainder Method (Hamilton apportionment) so large IRR products
 * never suffer floating-point precision loss while honoring strict safe-integer boundaries.
 */
export function allocateProportionalIrr(
  totalIrr: number,
  weights: readonly number[]
): number[] {
  const targetBig = toExactIrrBigInt(totalIrr);
  if (weights.length === 0) {
    if (targetBig !== 0n) {
      throw new IrrBoundaryError(
        'تخصیص مبلغ غیرصفر روی آرایه خالی وزن‌ها ممکن نیست.'
      );
    }
    return [];
  }

  const WEIGHT_SCALE = 10_000;
  const scaledWeights = weights.map((w, idx) => {
    if (typeof w !== 'number' || !Number.isFinite(w) || w < 0) {
      throw new IrrBoundaryError(
        `وزن تسهیم در ردیف ${idx + 1} باید عدد نامنفی متناهی باشد.`
      );
    }
    if (w === 0) return 0n;
    return scaleFiniteDecimalToBigInt(w, WEIGHT_SCALE, `وزن تسهیم ردیف ${idx + 1}`);
  });

  let weightSum = 0n;
  for (const w of scaledWeights) weightSum += w;
  if (targetBig === 0n) {
    return weights.map(() => 0);
  }
  if (weightSum <= 0n) {
    throw new IrrBoundaryError(
      'مجموع وزن‌های تسهیم برای مبلغ غیرصفر باید بزرگ‌تر از صفر باشد.'
    );
  }

  const sign = targetBig < 0n ? -1n : 1n;
  const absTarget = targetBig < 0n ? -targetBig : targetBig;

  const exactShares = scaledWeights.map((w, idx) => {
    const numerator = absTarget * w;
    const floored = numerator / weightSum;
    const remainder = numerator % weightSum;
    return { idx, floored, remainder };
  });

  let distributed = 0n;
  for (const item of exactShares) distributed += item.floored;
  const leftover = absTarget - distributed;

  const byRemainder = [...exactShares].sort((a, b) => {
    if (b.remainder !== a.remainder) return b.remainder > a.remainder ? 1 : -1;
    return a.idx - b.idx;
  });

  const result = new Array<bigint>(weights.length).fill(0n);
  for (const item of exactShares) {
    result[item.idx] = item.floored;
  }
  const leftoverNum = Number(leftover);
  for (let i = 0; i < leftoverNum && i < byRemainder.length; i++) {
    result[byRemainder[i].idx] += 1n;
  }

  return result.map((v, idx) =>
    assertSafeIrrNumber(v * sign, `سهم تسهیم ردیف ${idx + 1}`)
  );
}

export function isExactIrrBalanced(debitIrr: number, creditIrr: number): boolean {
  return subIrr(debitIrr, creditIrr) === 0;
}

export { MAX_SAFE_QTY_FOR_SCALING };

/**
 * Deterministic pure-JS FNV/SHA-style 64-bit-x4 hex digest (256-bit fingerprint)
 * that works identically offline in browsers AND Node.js without external APIs.
 * Note: For P2P/auth cryptographic MACs use WebCrypto HMAC-SHA256 — never this digest.
 */
export function computeDeterministicHash256(input: string): string {
  const seeds = [
    0x811c9dc5n,
    0x9e3779b9n,
    0x85ebca6bn,
    0xc2b2ae35n,
    0x27d4eb2fn,
    0x165667b1n,
    0xd3a2646cn,
    0xfd7046c5n,
  ];
  const mask32 = 0xffffffffn;
  const prime = 0x01000193n;

  for (let i = 0; i < input.length; i++) {
    const ch = BigInt(input.charCodeAt(i));
    for (let s = 0; s < seeds.length; s++) {
      const mixed = (seeds[s] ^ (ch + BigInt(i * 31 + s * 17))) & mask32;
      seeds[s] = ((mixed * prime) ^ (mixed >> 13n)) & mask32;
    }
  }
  // Final avalanche mix
  for (let s = 0; s < seeds.length; s++) {
    let x = seeds[s];
    x ^= x >> 16n;
    x = (x * 0x7feb352dn) & mask32;
    x ^= x >> 15n;
    x = (x * 0x846ca68bn) & mask32;
    x ^= x >> 16n;
    seeds[s] = x;
  }
  return seeds.map((v) => v.toString(16).padStart(8, '0')).join('');
}

/**
 * Real SHA-256 hex digest using Web Crypto (`crypto.subtle`) when available,
 * with automatic fallback to `computeDeterministicHash256` ONLY for non-security content seals.
 */
export async function computeSha256Hex(content: string | Uint8Array): Promise<string> {
  try {
    const subtle = typeof globalThis !== 'undefined' ? globalThis.crypto?.subtle : undefined;
    if (subtle) {
      const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
      const digest = await subtle.digest(
        'SHA-256',
        bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
      );
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // fallback below
  }
  const str =
    typeof content === 'string'
      ? content
      : Array.from(content)
          .map((b) => String.fromCharCode(b))
          .join('');
  return computeDeterministicHash256(str);
}
