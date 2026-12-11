import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FolderOpen,
  HardDrive,
  KeyRound,
  Laptop,
  Network,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import type { LocalFirstMeshController } from '../hooks/useLocalFirstMeshSync';
import { MESH_DEVICES, type MeshDevicePeerId } from '../lib/localFolderDexieDb';
import {
  MODAL_BACKDROP_TRANSITION,
  MODAL_DIALOG_ANIMATE,
  MODAL_DIALOG_EXIT,
  MODAL_DIALOG_INITIAL,
  MODAL_SPRING_TRANSITION,
} from '../lib/modalMotion';
import {
  generateSecureMeshPassphrase,
  isWeakMeshPassphrase,
  MIN_MESH_PASSPHRASE_LENGTH,
} from '../lib/p2pMeshSync';

export const MeshInitialSetupModal: React.FC<{
  localMesh: LocalFirstMeshController;
}> = ({ localMesh }) => {
  const [chosenPeer, setChosenPeer] = useState<MeshDevicePeerId>(
    localMesh.selectedPeerId || 'holoo-mesh-mehran-laptop'
  );
  const [passphraseInput, setPassphraseInput] = useState(localMesh.meshPassphrase);
  const [passphraseError, setPassphraseError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  useEffect(() => {
    if (localMesh.needsInitialSetup) {
      setPassphraseInput(localMesh.meshPassphrase);
      setPassphraseError(null);
      if (localMesh.selectedPeerId) {
        setChosenPeer(localMesh.selectedPeerId);
      }
    }
  }, [localMesh.needsInitialSetup, localMesh.meshPassphrase, localMesh.selectedPeerId]);

  const trimmedPass = passphraseInput.trim();
  const isPassWeak = isWeakMeshPassphrase(trimmedPass);

  const handleGeneratePassphrase = () => {
    const nextKey = generateSecureMeshPassphrase();
    setPassphraseInput(nextKey);
    setPassphraseError(null);
    setCopiedKey(false);
  };

  const handleCopyPassphrase = async () => {
    if (!trimmedPass || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(trimmedPass);
      setCopiedKey(true);
      window.setTimeout(() => setCopiedKey(false), 1800);
    } catch {
      // Clipboard write may be blocked outside user-gesture contexts
    }
  };

  const handleConfirm = async (pickFolderAfter: boolean) => {
    if (trimmedPass !== localMesh.meshPassphrase) {
      if (isPassWeak) {
        setPassphraseError(
          `کلید شبکه باید حداقل ${MIN_MESH_PASSPHRASE_LENGTH} کاراکتر و دارای تنوع و آنتروپی کافی باشد.`
        );
        return;
      }
      const savedOk = localMesh.updateMeshPassphrase(trimmedPass);
      if (!savedOk) {
        setPassphraseError('ذخیره کلید شبکه پذیرفته نشد؛ لطفاً یک کلید امن‌تر انتخاب یا تولید کنید.');
        return;
      }
    }
    setPassphraseError(null);
    localMesh.selectDevicePeerRole(chosenPeer);
    if (pickFolderAfter) {
      await localMesh.selectLocalFolder();
    }
  };

  return (
    <AnimatePresence>
      {localMesh.needsInitialSetup && (
        <motion.div
          key="mesh-initial-setup-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={MODAL_BACKDROP_TRANSITION}
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs no-print"
          role="dialog"
          aria-modal="true"
          aria-label="راه‌اندازی همگام‌سازی مستقیم PeerJS بین ۳ دستگاه"
        >
          <motion.div
            key="mesh-initial-setup-dialog"
            initial={MODAL_DIALOG_INITIAL}
            animate={MODAL_DIALOG_ANIMATE}
            exit={MODAL_DIALOG_EXIT}
            transition={MODAL_SPRING_TRANSITION}
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl text-right"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-600/12 dark:bg-teal-500/15 border border-teal-500/25 flex items-center justify-center shrink-0">
              <Network className="w-4 h-4 text-teal-700 dark:text-teal-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                راه‌اندازی همگام‌سازی محلی ۳ دستگاه (PeerJS)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                ۱۰۰٪ آفلاین روی دستگاه (IndexedDB) + کشف خودکار همتاهای PeerJS بدون نیاز به سرور حساب کاربری
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => localMesh.dismissInitialSetup()}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="بستن"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* 1. Station Selection */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
              ۱. شناسه این دستگاه در شبکه PeerJS
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {MESH_DEVICES.map((dev) => {
                const selected = chosenPeer === dev.peerId;
                return (
                  <button
                    key={dev.peerId}
                    type="button"
                    onClick={() => setChosenPeer(dev.peerId)}
                    className={`p-3 rounded-xl border text-right transition-colors cursor-pointer ${
                      selected
                        ? 'border-teal-600 bg-teal-50/90 dark:bg-teal-950/45 ring-2 ring-teal-500/20'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 hover:border-teal-400'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      {dev.deviceType === 'laptop' ? (
                        <Laptop
                          className={`w-4 h-4 ${
                            selected ? 'text-teal-700 dark:text-teal-300' : 'text-slate-500'
                          }`}
                        />
                      ) : (
                        <Smartphone
                          className={`w-4 h-4 ${
                            selected ? 'text-teal-700 dark:text-teal-300' : 'text-slate-500'
                          }`}
                        />
                      )}
                      {selected && <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-400" />}
                    </div>
                    <div className="mt-2 text-xs font-bold text-slate-900 dark:text-white">
                      {dev.shortLabel}
                    </div>
                    <div className="mt-0.5 text-[10px] font-code text-slate-500 truncate" dir="ltr">
                      {dev.peerId}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Shared E2EE Mesh Passphrase */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="mesh-initial-passphrase"
                className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>۲. کلید مشترک رمزنگاری شبکه (یکسان در هر ۳ دستگاه)</span>
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleGeneratePassphrase}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-teal-500 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3 text-teal-600" />
                  <span>تولید کلید امن</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyPassphrase()}
                  disabled={!trimmedPass}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-teal-500 disabled:opacity-45 cursor-pointer"
                >
                  {copiedKey ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      <span>کپی شد</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3 text-slate-500" />
                      <span>کپی</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <input
              id="mesh-initial-passphrase"
              type="text"
              value={passphraseInput}
              onChange={(e) => {
                setPassphraseInput(e.target.value);
                setPassphraseError(null);
              }}
              dir="ltr"
              autoComplete="off"
              spellCheck={false}
              className={`w-full px-3 py-2 rounded-lg border bg-slate-50 dark:bg-slate-950 text-xs font-code text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${
                isPassWeak && trimmedPass !== localMesh.meshPassphrase
                  ? 'border-amber-400 focus:ring-amber-500/30'
                  : 'border-slate-200 dark:border-slate-700 focus:ring-teal-500/30'
              }`}
              placeholder="حداقل ۱۲ کاراکتر تصادفی مشترک بین لپ‌تاپ و گوشی‌ها"
            />

            {(passphraseError || (trimmedPass.length > 0 && isPassWeak && trimmedPass !== localMesh.meshPassphrase)) && (
              <div
                role="alert"
                className="flex items-start gap-1.5 text-[11px] text-rose-700 dark:text-rose-400 pt-0.5"
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  {passphraseError ||
                    `کلید ضعیف است (حداقل ${MIN_MESH_PASSPHRASE_LENGTH} کاراکتر با تنوع کافی مورد نیاز است). از دکمه «تولید کلید امن» استفاده کنید.`}
                </span>
              </div>
            )}
          </div>

          {/* 3. Concise Local Storage Note */}
          <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 flex items-start gap-2 leading-5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <span>
              داده‌ها دائماً در <span className="font-code font-semibold">IndexedDB</span> این دستگاه نگه‌داری می‌شوند و در صورت انتخاب پوشه محلی، نسخه زنده{' '}
              <span className="font-code font-semibold">holoo_live_db.json</span> نیز هم‌زمان ذخیره می‌گردد.
            </span>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleConfirm(false)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
            >
              <HardDrive className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>تایید و ادامه با حافظه محلی</span>
            </button>
            {localMesh.localFolderStatus.supported && (
              <button
                type="button"
                onClick={() => void handleConfirm(true)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-xs font-bold text-white shadow-sm cursor-pointer"
              >
                <FolderOpen className="w-4 h-4" />
                <span>تایید و انتخاب پوشه بکاپ</span>
              </button>
            )}
          </div>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
