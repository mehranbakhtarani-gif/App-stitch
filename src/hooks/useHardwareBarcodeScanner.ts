import { useEffect, useRef } from 'react';

export interface HardwareBarcodeDetectorOptions {
  /** Maximum inter-keystroke gap (ms) characteristic of USB/Bluetooth HID barcode scanners */
  maxInterKeyMs?: number;
  /** Minimum scanned code length required to emit a scan */
  minLength?: number;
  /** Maximum code length ceiling */
  maxLength?: number;
}

/**
 * Pure keystroke-cadence detector for USB/Bluetooth HID keyboard-wedge barcode scanners.
 * Hardware scanners emit characters in rapid bursts (< 55ms apart) terminated by Enter/Tab,
 * whereas human typing averages 100ms–300ms per key.
 */
export class HardwareBarcodeWedgeDetector {
  private buffer = '';
  private lastKeyAt = 0;
  private readonly maxInterKeyMs: number;
  private readonly minLength: number;
  private readonly maxLength: number;

  constructor(opts?: HardwareBarcodeDetectorOptions) {
    this.maxInterKeyMs = Math.max(20, opts?.maxInterKeyMs ?? 55);
    this.minLength = Math.max(4, opts?.minLength ?? 5);
    this.maxLength = Math.max(this.minLength, opts?.maxLength ?? 64);
  }

  public reset(): void {
    this.buffer = '';
    this.lastKeyAt = 0;
  }

  public feedKey(
    key: string,
    nowMs: number,
    modifiers?: { ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }
  ): { scannedCode: string | null; consumedTerminator: boolean } {
    if (modifiers?.ctrlKey || modifiers?.metaKey || modifiers?.altKey) {
      this.reset();
      return { scannedCode: null, consumedTerminator: false };
    }

    const gap = this.lastKeyAt > 0 ? nowMs - this.lastKeyAt : 0;

    if (key === 'Enter' || key === 'Tab') {
      const candidate = this.buffer.trim();
      const withinCadence = this.lastKeyAt > 0 && gap <= this.maxInterKeyMs * 2;
      this.reset();
      if (candidate.length >= this.minLength && withinCadence) {
        return { scannedCode: candidate, consumedTerminator: true };
      }
      return { scannedCode: null, consumedTerminator: false };
    }

    if (key.length !== 1) {
      if (key === 'Escape' || key === 'Backspace') {
        this.reset();
      }
      return { scannedCode: null, consumedTerminator: false };
    }

    if (this.buffer.length > 0 && gap > this.maxInterKeyMs) {
      this.buffer = '';
    }

    if (this.buffer.length < this.maxLength) {
      this.buffer += key;
    }
    this.lastKeyAt = nowMs;
    return { scannedCode: null, consumedTerminator: false };
  }
}

export interface UseHardwareBarcodeScannerOptions extends HardwareBarcodeDetectorOptions {
  enabled: boolean;
  onScan: (code: string) => void;
}

/**
 * Global listener for USB/Bluetooth HID keyboard-wedge barcode scanners.
 * Captures rapid scanner bursts even when focus is outside the dedicated barcode input,
 * without interfering with normal human typing inside form inputs.
 */
export function useHardwareBarcodeScanner({
  enabled,
  onScan,
  maxInterKeyMs = 55,
  minLength = 5,
  maxLength = 64,
}: UseHardwareBarcodeScannerOptions): void {
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    const detector = new HardwareBarcodeWedgeDetector({
      maxInterKeyMs,
      minLength,
      maxLength,
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isBarcodeInput = Boolean(target?.dataset?.barcodeInput);
      // Let the dedicated barcode input manage its own Enter submission
      if (isBarcodeInput) return;

      const tag = target?.tagName || '';
      const isEditable =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean(target?.isContentEditable);

      // Inside editable inputs, require stricter hardware cadence (<= 40ms, >= 6 chars)
      // to ensure normal fast typists are never hijacked.
      const res = detector.feedKey(e.key, performance.now(), {
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
      });

      if (res.scannedCode) {
        if (isEditable && res.scannedCode.length < 6) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        // If scanner burst accidentally appended to an active text input, strip the scanned suffix
        if (
          isEditable &&
          (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) &&
          target.value.endsWith(res.scannedCode)
        ) {
          const nativeSetter = Object.getOwnPropertyDescriptor(
            Object.getPrototypeOf(target),
            'value'
          )?.set;
          const cleaned = target.value.slice(0, target.value.length - res.scannedCode.length);
          if (nativeSetter) {
            nativeSetter.call(target, cleaned);
            target.dispatchEvent(new Event('input', { bubbles: true }));
          }
        }
        onScanRef.current(res.scannedCode);
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      detector.reset();
    };
  }, [enabled, maxInterKeyMs, minLength, maxLength]);
}
