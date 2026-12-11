import { sha256HexSync } from './accountingEngine';

export type IdleLockMinutes = 0 | 1 | 5 | 15;

export const IDLE_LOCK_OPTIONS: readonly IdleLockMinutes[] = [0, 1, 5, 15] as const;

export const IDLE_LOCK_LABELS: Record<IdleLockMinutes, string> = {
  0: 'خاموش',
  1: '۱ دقیقه',
  5: '۵ دقیقه',
  15: '۱۵ دقیقه',
};

export const SESSION_LOCK_STORAGE_KEY = 'apex_session_lock_config_v1';
export const SESSION_LOCK_EVENT = 'apex:lock-session';
export const SESSION_LOCK_CONFIG_EVENT = 'apex:session-lock-config-changed';

export interface SessionLockConfig {
  idleMinutes: IdleLockMinutes;
  pinSaltHex: string | null;
  pinSha256Hex: string | null;
  pinHashVersion?: 1 | 2;
}

const DEFAULT_CONFIG: SessionLockConfig = {
  idleMinutes: 0,
  pinSaltHex: null,
  pinSha256Hex: null,
  pinHashVersion: 2,
};

function isValidIdleMinutes(value: unknown): value is IdleLockMinutes {
  return value === 0 || value === 1 || value === 5 || value === 15;
}

export function generateRandomSaltHex(byteLength = 16): string {
  if (typeof globalThis === 'undefined' || typeof globalThis.crypto?.getRandomValues !== 'function') {
    throw new Error('CSPRNG_UNAVAILABLE: WebCrypto getRandomValues برای تولید نمک امن در دسترس نیست.');
  }
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const SESSION_PIN_STRETCH_ROUNDS = 1000;

export function hashPinWithSalt(pin: string, saltHex: string, version: 1 | 2 = 2): string {
  const normalizedPin = pin.trim();
  if (version === 1) {
    return sha256HexSync(`holoo-apex-session-lock-v1:${saltHex}:${normalizedPin}`);
  }
  let digest = sha256HexSync(`holoo-apex-session-lock-v2:${saltHex}:${normalizedPin}`);
  for (let i = 1; i < SESSION_PIN_STRETCH_ROUNDS; i += 1) {
    digest = sha256HexSync(`${digest}:${saltHex}:${i}`);
  }
  return digest;
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function loadSessionLockConfig(): SessionLockConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_CONFIG };
  try {
    const raw = window.localStorage.getItem(SESSION_LOCK_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(raw) as Partial<SessionLockConfig> | null;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_CONFIG };
    const idleMinutes = isValidIdleMinutes(parsed.idleMinutes) ? parsed.idleMinutes : 0;
    const pinSaltHex =
      typeof parsed.pinSaltHex === 'string' && parsed.pinSaltHex.length >= 16
        ? parsed.pinSaltHex
        : null;
    const pinSha256Hex =
      typeof parsed.pinSha256Hex === 'string' && /^[0-9a-f]{64}$/i.test(parsed.pinSha256Hex)
        ? parsed.pinSha256Hex
        : null;
    const pinHashVersion: 1 | 2 = parsed.pinHashVersion === 2 ? 2 : 1;
    if (!pinSaltHex || !pinSha256Hex) {
      return { idleMinutes, pinSaltHex: null, pinSha256Hex: null, pinHashVersion: 2 };
    }
    return { idleMinutes, pinSaltHex, pinSha256Hex, pinHashVersion };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveSessionLockConfig(config: SessionLockConfig): SessionLockConfig {
  const normalized: SessionLockConfig = {
    idleMinutes: isValidIdleMinutes(config.idleMinutes) ? config.idleMinutes : 0,
    pinSaltHex: config.pinSaltHex && config.pinSha256Hex ? config.pinSaltHex : null,
    pinSha256Hex: config.pinSaltHex && config.pinSha256Hex ? config.pinSha256Hex : null,
    pinHashVersion: config.pinHashVersion === 1 ? 1 : 2,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SESSION_LOCK_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // ignore quota errors
    }
    window.dispatchEvent(new CustomEvent(SESSION_LOCK_CONFIG_EVENT, { detail: normalized }));
  }
  return normalized;
}

export function hasConfiguredSessionPin(config: SessionLockConfig = loadSessionLockConfig()): boolean {
  return Boolean(config.pinSaltHex && config.pinSha256Hex);
}

export function setIdleLockMinutes(idleMinutes: IdleLockMinutes): SessionLockConfig {
  const current = loadSessionLockConfig();
  return saveSessionLockConfig({
    ...current,
    idleMinutes,
  });
}

export function verifySessionLockPin(
  pin: string,
  config: SessionLockConfig = loadSessionLockConfig()
): boolean {
  if (!config.pinSaltHex || !config.pinSha256Hex) return false;
  const trimmed = pin.trim();
  if (!trimmed) return false;
  const hashVersion: 1 | 2 = config.pinHashVersion === 2 ? 2 : 1;
  const candidateHash = hashPinWithSalt(trimmed, config.pinSaltHex, hashVersion);
  return constantTimeEqualHex(candidateHash, config.pinSha256Hex);
}

export function configureSessionLockPin(
  newPin: string | null,
  currentPin?: string
): { ok: boolean; error?: string; config?: SessionLockConfig } {
  const current = loadSessionLockConfig();

  if (hasConfiguredSessionPin(current)) {
    const providedCurrent = (currentPin ?? '').trim();
    if (!providedCurrent) {
      return {
        ok: false,
        error: 'برای تغییر یا حذف پین قفل نشست، وارد کردن پین فعلی الزامی است.',
      };
    }
    if (!verifySessionLockPin(providedCurrent, current)) {
      return {
        ok: false,
        error: 'پین فعلی قفل نشست نادرست است.',
      };
    }
  }

  if (newPin === null) {
    const nextConfig = saveSessionLockConfig({
      ...current,
      pinSaltHex: null,
      pinSha256Hex: null,
    });
    return { ok: true, config: nextConfig };
  }

  const trimmedNew = newPin.trim();
  if (trimmedNew.length < 4 || trimmedNew.length > 24) {
    return {
      ok: false,
      error: 'پین قفل نشست باید بین ۴ تا ۲۴ کاراکتر باشد.',
    };
  }

  const pinSaltHex = generateRandomSaltHex(16);
  const pinSha256Hex = hashPinWithSalt(trimmedNew, pinSaltHex, 2);
  const nextConfig = saveSessionLockConfig({
    ...current,
    pinSaltHex,
    pinSha256Hex,
    pinHashVersion: 2,
  });
  return { ok: true, config: nextConfig };
}

export function clearSessionLockPin(currentPin?: string): {
  ok: boolean;
  error?: string;
  config?: SessionLockConfig;
} {
  return configureSessionLockPin(null, currentPin);
}
