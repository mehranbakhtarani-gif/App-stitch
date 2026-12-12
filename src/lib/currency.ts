import {
  CurrencyDefinition,
  ExchangeRateEntry,
  ExchangeRateType,
  VoucherLine,
} from '../types/accounting';
import { toPersianDigits } from '../shared/format';
import {
  addIrr,
  assertSafeIrrNumber,
  divRoundHalfToEvenBigInt,
  IrrBoundaryError,
  subIrr,
  sumIrr,
  toExactIrr,
} from '../shared/moneyMath';

export const BASE_CURRENCY_CODE = 'IRR';

export const RATE_TYPE_LABELS: Record<ExchangeRateType, string> = {
  market: 'بازار آزاد',
  exchange_center: 'مرکز مبادله ارز و طلا',
  nima: 'حواله / نیما',
  agreed: 'نرخ توافقی',
};

export function normalizeCurrencyCode(code?: string): string {
  const clean = (code || BASE_CURRENCY_CODE).trim().toUpperCase();
  return clean || BASE_CURRENCY_CODE;
}

export function isForeignCurrency(code?: string): boolean {
  return normalizeCurrencyCode(code) !== BASE_CURRENCY_CODE;
}

export function roundCurrency(amount: number, decimalPlaces = 2): number {
  const factor = Math.pow(10, Math.max(0, Math.min(4, decimalPlaces)));
  return Math.round((Number(amount) || 0) * factor) / factor;
}

function scaleFiniteNumberToBigInt(value: number, decimals: number, label: string): bigint {
  if (!Number.isFinite(value)) {
    throw new IrrBoundaryError(`مقدار «${label}» باید عدد متناهی معتبر باشد.`);
  }
  const fixed = Math.abs(value).toFixed(decimals);
  const [intPart, fracPart = ''] = fixed.split('.');
  const paddedFrac = fracPart.padEnd(decimals, '0').slice(0, decimals);
  const digits = `${intPart}${paddedFrac}`.replace(/^0+(?=\d)/, '') || '0';
  const sign = value < 0 ? -1n : 1n;
  return sign * BigInt(digits);
}

export function convertForeignToIrr(foreignAmount: number, rateToIrr: number): number {
  const f = Number(foreignAmount) || 0;
  const r = Number(rateToIrr) || 0;
  if (!Number.isFinite(f) || !Number.isFinite(r) || f === 0 || r <= 0) return 0;
  // Exact fixed-point BigInt math via string decimal scaling (no float overflow on large FX amounts)
  const scaledForeign = scaleFiniteNumberToBigInt(f, 4, 'مبلغ ارزی');
  const scaledRate = scaleFiniteNumberToBigInt(r, 2, 'نرخ تبدیل ارز');
  const denom = 1_000_000n;
  const product = scaledForeign * scaledRate;
  const rounded = divRoundHalfToEvenBigInt(product, denom);
  return assertSafeIrrNumber(rounded, 'تبدیل مبلغ ارزی به ریال');
}

export function convertIrrToForeign(
  irrAmount: number,
  rateToIrr: number,
  decimalPlaces = 2
): number {
  const irr = Number(irrAmount) || 0;
  const r = Number(rateToIrr) || 0;
  if (irr === 0 || r <= 0) return 0;
  return roundCurrency(irr / r, decimalPlaces);
}

export interface EffectiveExchangeRateResult {
  currencyCode: string;
  rateToIrr: number;
  rateDate: string | null;
  rateType: ExchangeRateType | 'default' | 'base';
  isExactDate: boolean;
}

/**
 * Resolves the effective daily exchange rate (in IRR per 1 unit of foreign currency)
 * for a given currency and Shamsi date YYYY/MM/DD:
 *  1. Base currency (IRR) always returns 1.
 *  2. Exact match on `shamsiDate` if recorded.
 *  3. Most recent rate on or before `shamsiDate`.
 *  4. Most recent recorded rate for that currency.
 *  5. Currency definition's `defaultRateToIrr`.
 */
export function getEffectiveExchangeRate(
  currencyCode: string | undefined,
  shamsiDate: string,
  exchangeRates: ExchangeRateEntry[],
  currencies: CurrencyDefinition[]
): EffectiveExchangeRateResult {
  const code = normalizeCurrencyCode(currencyCode);
  const def = currencies.find((c) => normalizeCurrencyCode(c.code) === code);

  if (code === BASE_CURRENCY_CODE || def?.isBase) {
    return {
      currencyCode: BASE_CURRENCY_CODE,
      rateToIrr: 1,
      rateDate: shamsiDate,
      rateType: 'base',
      isExactDate: true,
    };
  }

  const matching = exchangeRates
    .filter((r) => normalizeCurrencyCode(r.currencyCode) === code && r.rateToIrr > 0)
    .sort((a, b) => b.date.localeCompare(a.date));

  const exact = matching.find((r) => r.date === shamsiDate);
  if (exact) {
    return {
      currencyCode: code,
      rateToIrr: exact.rateToIrr,
      rateDate: exact.date,
      rateType: exact.rateType,
      isExactDate: true,
    };
  }

  const onOrBefore = matching.find((r) => r.date <= shamsiDate);
  if (onOrBefore) {
    return {
      currencyCode: code,
      rateToIrr: onOrBefore.rateToIrr,
      rateDate: onOrBefore.date,
      rateType: onOrBefore.rateType,
      isExactDate: false,
    };
  }

  if (matching.length > 0) {
    // matching is sorted descending by date; pick the earliest historical rate rather than a far-future rate
    const earliest = matching[matching.length - 1];
    return {
      currencyCode: code,
      rateToIrr: earliest.rateToIrr,
      rateDate: earliest.date,
      rateType: earliest.rateType,
      isExactDate: false,
    };
  }

  if (def?.defaultRateToIrr && def.defaultRateToIrr > 0) {
    return {
      currencyCode: code,
      rateToIrr: def.defaultRateToIrr,
      rateDate: null,
      rateType: 'default',
      isExactDate: false,
    };
  }

  // Never silently pretend 1 foreign unit === 1 IRR when no rate or default exists
  return {
    currencyCode: code,
    rateToIrr: 0,
    rateDate: null,
    rateType: 'default',
    isExactDate: false,
  };
}

export interface CurrencyRateSnapshot {
  currency: CurrencyDefinition;
  latestRateToIrr: number;
  latestDate: string | null;
  latestRateType: ExchangeRateType | 'default' | 'base';
  previousRateToIrr: number | null;
  deltaIrr: number | null;
  deltaPercent: number | null;
  historyCount: number;
}

export function getCurrencyRateSnapshot(
  currency: CurrencyDefinition,
  exchangeRates: ExchangeRateEntry[]
): CurrencyRateSnapshot {
  if (currency.isBase || normalizeCurrencyCode(currency.code) === BASE_CURRENCY_CODE) {
    return {
      currency,
      latestRateToIrr: 1,
      latestDate: null,
      latestRateType: 'base',
      previousRateToIrr: null,
      deltaIrr: null,
      deltaPercent: null,
      historyCount: 0,
    };
  }

  const code = normalizeCurrencyCode(currency.code);
  const matching = exchangeRates
    .filter((r) => normalizeCurrencyCode(r.currencyCode) === code && r.rateToIrr > 0)
    .sort((a, b) => b.date.localeCompare(a.date));

  if (matching.length === 0) {
    return {
      currency,
      latestRateToIrr: currency.defaultRateToIrr,
      latestDate: null,
      latestRateType: 'default',
      previousRateToIrr: null,
      deltaIrr: null,
      deltaPercent: null,
      historyCount: 0,
    };
  }

  const latest = matching[0];
  const prev = matching.length > 1 ? matching[1] : null;
  const deltaIrr = prev ? latest.rateToIrr - prev.rateToIrr : null;
  const deltaPercent =
    prev && prev.rateToIrr > 0
      ? Number((((latest.rateToIrr - prev.rateToIrr) / prev.rateToIrr) * 100).toFixed(2))
      : null;

  return {
    currency,
    latestRateToIrr: latest.rateToIrr,
    latestDate: latest.date,
    latestRateType: latest.rateType,
    previousRateToIrr: prev?.rateToIrr ?? null,
    deltaIrr,
    deltaPercent,
    historyCount: matching.length,
  };
}

export function formatForeignNumber(amount: number, decimalPlaces = 2): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimalPlaces,
    maximumFractionDigits: decimalPlaces,
  }).format(safe);
  return toPersianDigits(formatted);
}

export function formatForeignMoney(
  amount: number,
  currencyCode: string,
  currencies?: CurrencyDefinition[],
  explicitDecimals?: number
): string {
  const code = normalizeCurrencyCode(currencyCode);
  const def = currencies?.find((c) => normalizeCurrencyCode(c.code) === code);
  const decimals = explicitDecimals ?? def?.decimalPlaces ?? (code === BASE_CURRENCY_CODE ? 0 : 2);
  const num = formatForeignNumber(amount, decimals);
  const label = def?.symbol ? `${def.symbol} ${code}` : code;
  return `${num} ${label}`;
}

/**
 * Annotates Rial-balanced double-entry voucher lines with proportional foreign-currency
 * debit/credit equivalents when an invoice is issued in a foreign currency.
 * Preserves the exact integer Rial debit/credit so ledger equilibrium is never perturbed.
 */
export function annotateVoucherLinesWithCurrency(
  lines: VoucherLine[],
  exchangeRate: number,
  decimalPlaces = 2
): VoucherLine[] {
  if (!exchangeRate || exchangeRate <= 0) return lines;
  return lines.map((l) => ({
    ...l,
    ...(l.debit > 0 ? { foreignDebit: convertIrrToForeign(l.debit, exchangeRate, decimalPlaces) } : {}),
    ...(l.credit > 0 ? { foreignCredit: convertIrrToForeign(l.credit, exchangeRate, decimalPlaces) } : {}),
  }));
}

/**
 * Converts foreign-currency voucher lines (`foreignDebit` / `foreignCredit`) to exact integer
 * IRR debit/credit amounts and absorbs any ±1..N IRR rounding residual onto the largest credit
 * (or debit) line so double-entry equilibrium (∑debit === ∑credit) is mathematically guaranteed
 * when foreign totals are balanced.
 */
export function convertForeignLinesToBalancedIrr(
  lines: VoucherLine[],
  exchangeRate: number,
  decimalPlaces = 2
): { lines: VoucherLine[]; totalDebitIrr: number; totalCreditIrr: number; roundingAdjustmentIrr: number } {
  const rate = Number(exchangeRate) || 0;
  const safeDecimals = Math.max(0, Math.min(4, Math.trunc(decimalPlaces)));
  if (rate <= 0 || lines.length === 0) {
    const td = sumIrr(lines.map((l) => Math.max(0, toExactIrr(Math.round(Number(l.debit) || 0)))));
    const tc = sumIrr(lines.map((l) => Math.max(0, toExactIrr(Math.round(Number(l.credit) || 0)))));
    return { lines, totalDebitIrr: td, totalCreditIrr: tc, roundingAdjustmentIrr: 0 };
  }

  let foreignDebitScaled = 0n;
  let foreignCreditScaled = 0n;
  const converted: VoucherLine[] = lines.map((l) => {
    const fd = roundCurrency(Math.max(0, Number(l.foreignDebit) || 0), safeDecimals);
    const fc = roundCurrency(Math.max(0, Number(l.foreignCredit) || 0), safeDecimals);
    foreignDebitScaled += scaleFiniteNumberToBigInt(fd, 4, 'بدهکار ارزی');
    foreignCreditScaled += scaleFiniteNumberToBigInt(fc, 4, 'بستانکار ارزی');
    const debitIrr =
      fd > 0 ? convertForeignToIrr(fd, rate) : Math.max(0, toExactIrr(Math.round(Number(l.debit) || 0)));
    const creditIrr =
      fc > 0 ? convertForeignToIrr(fc, rate) : Math.max(0, toExactIrr(Math.round(Number(l.credit) || 0)));
    return {
      ...l,
      ...(fd > 0 ? { foreignDebit: fd } : {}),
      ...(fc > 0 ? { foreignCredit: fc } : {}),
      debit: debitIrr,
      credit: creditIrr,
    };
  });

  let totalDebitIrr = sumIrr(converted.map((l) => l.debit));
  let totalCreditIrr = sumIrr(converted.map((l) => l.credit));
  let roundingAdjustmentIrr = 0;

  // Only apply residual rounding absorption when foreign totals themselves are balanced (<= 0.0001 FX unit = 1n at 10^4 scale)
  const fxDiffScaled =
    foreignDebitScaled >= foreignCreditScaled
      ? foreignDebitScaled - foreignCreditScaled
      : foreignCreditScaled - foreignDebitScaled;
  const fxToleranceScaled = safeDecimals <= 2 ? 100n : 1n;
  const irrDiff = subIrr(totalDebitIrr, totalCreditIrr);

  if (fxDiffScaled <= fxToleranceScaled && irrDiff !== 0 && Math.abs(irrDiff) <= lines.length * 2) {
    if (irrDiff > 0) {
      let targetIdx = -1;
      for (let i = 0; i < converted.length; i++) {
        if (converted[i].credit > 0 && (targetIdx === -1 || converted[i].credit > converted[targetIdx].credit)) {
          targetIdx = i;
        }
      }
      if (targetIdx !== -1) {
        converted[targetIdx] = {
          ...converted[targetIdx],
          credit: addIrr(converted[targetIdx].credit, irrDiff),
        };
        totalCreditIrr = addIrr(totalCreditIrr, irrDiff);
        roundingAdjustmentIrr = irrDiff;
      }
    } else {
      const absDiff = Math.abs(irrDiff);
      let targetIdx = -1;
      for (let i = 0; i < converted.length; i++) {
        if (converted[i].debit > 0 && (targetIdx === -1 || converted[i].debit > converted[targetIdx].debit)) {
          targetIdx = i;
        }
      }
      if (targetIdx !== -1) {
        converted[targetIdx] = {
          ...converted[targetIdx],
          debit: addIrr(converted[targetIdx].debit, absDiff),
        };
        totalDebitIrr = addIrr(totalDebitIrr, absDiff);
        roundingAdjustmentIrr = -absDiff;
      }
    }
  }

  return { lines: converted, totalDebitIrr, totalCreditIrr, roundingAdjustmentIrr };
}
