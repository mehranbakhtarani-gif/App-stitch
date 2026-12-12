import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FolderOpen,
  FolderSync,
  HardDrive,
  KeyRound,
  Laptop,
  Network,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Unlink,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { LocalFirstMeshController } from '../hooks/useLocalFirstMeshSync';
import { PeerMeshSyncButton } from './PeerMeshSyncButton';
import { LIVE_DB_FILENAME, MESH_DEVICES } from '../lib/localFolderDexieDb';
import { generateSecureMeshPassphrase, isWeakMeshPassphrase, MIN_MESH_PASSPHRASE_LENGTH } from '../lib/p2pMeshSync';
import { formatShamsiFromIso, toPersianDigits } from '../shared/format';
import {
  loadMeshTransportConfig,
  saveMeshTransportConfig,
  type MeshIceServerConfig,
} from '../lib/meshTransportConfig';

export const LocalStorageMeshSettingsPanel: React.FC<{
  localMesh: LocalFirstMeshController;
  highlighted?: boolean;
  onOpenQueueMonitor?: () => void;
}> = ({ localMesh, highlighted = false, onOpenQueueMonitor }) => {
  const [passphraseDraft, setPassphraseDraft] = useState(localMesh.meshPassphrase);
  const [passphraseError, setPassphraseError] = useState<string | null>(null);
  const [signalingUrlDraft, setSignalingUrlDraft] = useState(() => loadMeshTransportConfig().signalingUrl);
  const [serverKeyDraft, setServerKeyDraft] = useState(() => loadMeshTransportConfig().serverKey);
  const [iceServersDraft, setIceServersDraft] = useState(() => JSON.stringify(loadMeshTransportConfig().iceServers, null, 2));
  const [transportError, setTransportError] = useState<string | null>(null);
  const { localFolderStatus, storagePersistence } = localMesh;
  const totalPending = localMesh.pendingOutboxCount;

  useEffect(() => {
    setPassphraseDraft(localMesh.meshPassphrase);
    setPassphraseError(null);
  }, [localMesh.meshPassphrase]);

  return (
    <div
      className={`bg-white dark:bg-slate-900 border rounded-xl p-5 space-y-6 transition-all ${
        highlighted
          ? 'border-teal-500 ring-2 ring-teal-500/20'
          : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      {/* Top Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#00668A]/10 dark:bg-sky-400/15 border border-[#00668A]/20 dark:border-sky-400/30 flex items-center justify-center shrink-0">
            <FolderSync className="w-5 h-5 text-[#00668A] dark:text-[#67E8F9]" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
              تنظیمات مسیر ذخیره‌سازی محلی و همگام‌سازی خودکار P2P بین ۳ دستگاه
            </h2>
            <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-1 leading-5">
              ذخیره‌سازی دائمی روی دستگاه (Dexie IndexedDB + پوشه انتخابی کاربر) به همراه همگام‌سازی مستقیم WebRTC / PeerJS با رله سه‌دستگاهی و ادغام قطعی LWW.
            </p>
          </div>
        </div>

        {onOpenQueueMonitor && (
          <button
            type="button"
            onClick={onOpenQueueMonitor}
            className="stitch-glass-btn shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
          >
            <Database className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9]" />
            <span>مانیتور صف آفلاین</span>
            {totalPending > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-amber-500 text-white font-code text-[10px]">
                {toPersianDigits(totalPending)}
              </span>
            )}
          </button>
        )}
      </div>

      {/* SECTION A: User-Selectable Local Storage Directory (File System Access API + Smart Fallback) */}
      <div className="glass-subcard p-4 rounded-2xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9]" />
            <span className="text-xs font-bold text-[#141C27] dark:text-[#F8FAFC]">
              ۱. مسیر ذخیره‌سازی محلی (File System Access API + حالت جایگزین موبایل)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span
              className={`px-2.5 py-0.5 rounded-lg font-semibold border ${
                storagePersistence.persisted
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-400/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-sky-50 dark:bg-sky-400/15 border-sky-200 dark:border-sky-400/30 text-[#00668A] dark:text-[#67E8F9]'
              }`}
            >
              حافظه داخلی Dexie: {storagePersistence.persisted ? 'دائمی و محافظت‌شده' : 'فعال'} (
              {toPersianDigits(localMesh.dexieRecordCount)} رکورد)
            </span>
            {localFolderStatus.configured ? (
              <span
                className={`px-2.5 py-0.5 rounded-lg font-semibold border ${
                  localFolderStatus.permission === 'granted'
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-400/30 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-400/30 text-amber-700 dark:text-amber-300'
                }`}
              >
                پوشه: {localFolderStatus.folderName}{' '}
                {localFolderStatus.permission === 'granted' ? '✅ فعال' : '⚠️ نیازمند تایید مجوز'}
              </span>
            ) : (
              <span className="glass-pill px-2.5 py-0.5 rounded-lg font-semibold text-slate-600 dark:text-[#94A3B8]">
                پوشه انتخاب نشده
              </span>
            )}
          </div>
        </div>

        {/* Folder metadata strip */}
        {localFolderStatus.configured && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
            <div className="glass-subcard p-3 rounded-xl">
              <div className="text-slate-500 dark:text-[#94A3B8]">فایل زنده آینه‌ای</div>
              <div className="font-code font-bold text-[#141C27] dark:text-[#F8FAFC] mt-0.5">
                {localFolderStatus.folderName}/{LIVE_DB_FILENAME}
              </div>
            </div>
            <div className="glass-subcard p-3 rounded-xl">
              <div className="text-slate-500 dark:text-[#94A3B8]">آخرین ذخیره خودکار</div>
              <div className="font-code font-semibold text-[#141C27] dark:text-[#F8FAFC] mt-0.5">
                {localFolderStatus.lastMirroredAt
                  ? formatShamsiFromIso(localFolderStatus.lastMirroredAt)
                  : 'هنوز نوشته نشده'}
              </div>
            </div>
            <div className="glass-subcard p-3 rounded-xl">
              <div className="text-slate-500 dark:text-[#94A3B8]">آخرین اسنپ‌شات روزانه (حداکثر ۱۴ روز)</div>
              <div className="font-code font-semibold text-[#141C27] dark:text-[#F8FAFC] mt-0.5 truncate">
                {localFolderStatus.lastDailySnapshotFile || 'خودکار هنگام اولین ثبت'}
              </div>
            </div>
          </div>
        )}

        {localFolderStatus.lastError && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-400/35 text-xs text-amber-800 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{localFolderStatus.lastError}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void localMesh.selectLocalFolder()}
            disabled={localMesh.isFolderBusy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] cyan-glow text-xs font-bold disabled:opacity-50 cursor-pointer transition-colors"
          >
            <FolderOpen className="w-4 h-4" />
            <span>
              {localFolderStatus.configured
                ? 'تغییر پوشه ذخیره‌سازی محلی'
                : 'انتخاب پوشه ذخیره‌سازی محلی'}
            </span>
          </button>

          {localFolderStatus.configured && localFolderStatus.permission === 'prompt' && (
            <button
              type="button"
              onClick={() => void localMesh.regrantFolderPermission()}
              disabled={localMesh.isFolderBusy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>تایید مجدد مجوز پوشه (۱ کلیک)</span>
            </button>
          )}

          {localFolderStatus.configured && (
            <button
              type="button"
              onClick={() => void localMesh.mirrorNowToFolder()}
              disabled={localMesh.isFolderBusy}
              className="stitch-glass-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              <HardDrive className="w-3.5 h-3.5 text-[#00668A] dark:text-[#67E8F9]" />
              <span>نوشتن فوری holoo_live_db.json</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void localMesh.restoreFromSelectedFolder()}
            disabled={localMesh.isFolderBusy}
            className="stitch-glass-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>بازیابی از پوشه انتخابی (LWW)</span>
          </button>

          <button
            type="button"
            onClick={() => void localMesh.saveFallbackToDownloads()}
            disabled={localMesh.isFolderBusy}
            className="stitch-glass-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#00668A] dark:text-[#38BDF8]" />
            <span>ذخیره در پوشه دانلودها (جایگزین موبایل)</span>
          </button>

          {localFolderStatus.configured && (
            <button
              type="button"
              onClick={() => void localMesh.disconnectLocalFolder()}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs text-rose-600 dark:text-[#FB7185] hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer"
            >
              <Unlink className="w-3.5 h-3.5" />
              <span>قطع اتصال پوشه</span>
            </button>
          )}
        </div>
      </div>

      {/* SECTION B: 3-Device Automatic PeerJS Mesh */}
      <div className="glass-subcard p-4 rounded-2xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Network className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9]" />
            <span className="text-xs font-bold text-[#141C27] dark:text-[#F8FAFC]">
              ۲. همگام‌سازی خودکار «در لحظه باز شدن» بین ۳ دستگاه (PeerJS Mesh + Relay)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold border ${
                localMesh.meshSelfOnline
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-400/30 text-emerald-700 dark:text-emerald-300'
                  : 'glass-pill text-slate-600 dark:text-[#94A3B8]'
              }`}
            >
              {localMesh.meshSelfOnline ? (
                <Wifi className="w-3.5 h-3.5" />
              ) : (
                <WifiOff className="w-3.5 h-3.5" />
              )}
              <span>
                {localMesh.meshSelfOnline
                  ? `گره آنلاین (${toPersianDigits(localMesh.connectedPeerCount)} از ۲ همتا متصل)`
                  : localMesh.selectedPeerId
                    ? 'در انتظار اتصال سیگنالینگ P2P'
                    : 'نقش دستگاه انتخاب نشده'}
              </span>
            </span>
            <PeerMeshSyncButton
              variant="action"
              isMeshActive={localMesh.meshSelfOnline || localMesh.connectedPeerCount > 0}
              isSyncing={localMesh.isP2PSyncing}
              label="همگام‌سازی فوری P2P"
              onClick={() => void localMesh.triggerP2PSyncNow()}
            />
          </div>
        </div>

        {/* Device Role Selector (3 Fixed Peer IDs) */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-slate-600 dark:text-[#94A3B8]">
            انتخاب شناسه ثابت این دستگاه (هر دستگاه یک شناسه منحصربه‌فرد انتخاب کند):
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {MESH_DEVICES.map((dev) => {
              const isMine = localMesh.selectedPeerId === dev.peerId;
              const runtimePeer = localMesh.peerStates.find((p) => p.peerId === dev.peerId);
              return (
                <button
                  key={dev.peerId}
                  type="button"
                  onClick={() => localMesh.selectDevicePeerRole(dev.peerId)}
                  className={`p-3 rounded-2xl border text-right transition-all cursor-pointer ${
                    isMine
                      ? 'active-card-glow border-[#00668A]/50 dark:border-sky-400/50 bg-sky-50/80 dark:bg-sky-400/12'
                      : 'glass-subcard hover:border-[#00668A]/40 dark:hover:border-sky-400/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {dev.deviceType === 'laptop' ? (
                        <Laptop className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9]" />
                      ) : (
                        <Smartphone className="w-4 h-4 text-[#00668A] dark:text-[#67E8F9]" />
                      )}
                      <span className="text-xs font-bold text-[#141C27] dark:text-[#F8FAFC]">
                        {dev.shortLabel}
                      </span>
                    </div>
                    {isMine ? (
                      <span className="px-2 py-0.5 rounded-lg bg-[#00668A] dark:bg-sky-400 text-white dark:text-[#00354A] text-[10px] font-bold">
                        دستگاه فعلی
                      </span>
                    ) : (
                      <span
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                          runtimePeer?.status === 'connected'
                            ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                            : runtimePeer?.status === 'connecting'
                              ? 'bg-sky-100 dark:bg-sky-400/20 text-[#00668A] dark:text-[#67E8F9]'
                              : runtimePeer?.status === 'error'
                                ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-[#FB7185]'
                                : 'bg-slate-100 dark:bg-white/[0.08] text-slate-500 dark:text-[#94A3B8]'
                        }`}
                      >
                        {runtimePeer?.status === 'connected'
                          ? 'متصل'
                          : runtimePeer?.status === 'connecting'
                            ? 'در حال اتصال'
                            : runtimePeer?.status === 'error'
                              ? 'خطای کلید'
                              : 'آفلاین'}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 text-[10px] font-code text-slate-500 dark:text-[#94A3B8] truncate">
                    {dev.peerId}
                  </div>
                  {!isMine && runtimePeer?.lastSyncedAt && (
                    <div className="mt-1 text-[10px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>آخرین همگام‌سازی: {formatShamsiFromIso(runtimePeer.lastSyncedAt)}</span>
                    </div>
                  )}
                  {!isMine && runtimePeer?.lastError && (
                    <div className="mt-1 text-[10px] text-rose-600 dark:text-[#FB7185]">
                      {runtimePeer.lastError}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Shared Mesh Passphrase */}
        <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-end gap-2">
            <div className="flex-1 space-y-1">
              <label
                htmlFor="mesh-settings-passphrase"
                className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5 text-teal-600" />
                <span>کلید امنیتی مشترک شبکه خصوصی ۳ دستگاه (Auth Passphrase)</span>
              </label>
              <input
                id="mesh-settings-passphrase"
                type="text"
                value={passphraseDraft}
                onChange={(e) => {
                  setPassphraseDraft(e.target.value);
                  setPassphraseError(null);
                }}
                dir="ltr"
                autoComplete="off"
                spellCheck={false}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-code text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setPassphraseDraft(generateSecureMeshPassphrase());
                  setPassphraseError(null);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-teal-500 text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 text-teal-600" />
                <span>تولید کلید</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const trimmed = passphraseDraft.trim();
                  if (isWeakMeshPassphrase(trimmed)) {
                    setPassphraseError(
                      `کلید امنیتی باید حداقل ${MIN_MESH_PASSPHRASE_LENGTH} کاراکتر، دارای تنوع کاراکتر و آنتروپی کافی باشد.`
                    );
                    return;
                  }
                  const ok = localMesh.updateMeshPassphrase(trimmed);
                  if (!ok) {
                    setPassphraseError('ذخیره کلید شبکه در حافظه دستگاه تأیید نشد؛ تغییر اعمال نگردید.');
                    return;
                  }
                  setPassphraseError(null);
                }}
                className="px-3.5 py-2 rounded-lg border border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-200 hover:bg-teal-100 text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                ذخیره کلید شبکه
              </button>
            </div>
          </div>
          {passphraseError && (
            <p role="alert" className="text-[11px] text-rose-600 dark:text-rose-400">
              {passphraseError}
            </p>
          )}
        </div>

        <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
          <div className="flex items-center gap-2">
            <Network className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span className="text-xs font-bold text-slate-900 dark:text-white">۳. مسیر سیگنالینگ داخلی ایران یا سرور محلی</span>
          </div>
          <p className="text-[11px] leading-5 text-slate-600 dark:text-slate-400">
            برای حذف وابستگی به PeerJS عمومی، آدرس سرور PeerJS خودتان را وارد کنید. برای استفاده از PWA نصب‌شده با HTTPS، سرور غیرمحلی باید گواهی TLS معتبر داشته باشد. خالی گذاشتن آدرس، حالت سازگاری قبلی و سرور عمومی را حفظ می‌کند.
          </p>
          <div className="space-y-1">
            <label htmlFor="mesh-signaling-url" className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">آدرس کامل سرور سیگنالینگ (HTTPS)</label>
            <input id="mesh-signaling-url" type="url" dir="ltr" value={signalingUrlDraft}
              onChange={(e) => setSignalingUrlDraft(e.target.value)}
              placeholder="https://mesh.example.ir"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white" />
          </div>
          <div className="space-y-1">
            <label htmlFor="mesh-server-key" className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">کلید PeerServer</label>
            <input id="mesh-server-key" type="text" dir="ltr" value={serverKeyDraft}
              onChange={(e) => setServerKeyDraft(e.target.value)}
              autoComplete="off"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white" />
          </div>
          <div className="space-y-1">
            <label htmlFor="mesh-ice-servers" className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">تنظیمات STUN/TURN به‌صورت JSON (اختیاری)</label>
            <textarea id="mesh-ice-servers" dir="ltr" rows={4} value={iceServersDraft}
              onChange={(e) => setIceServersDraft(e.target.value)}
              spellCheck={false}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-[11px] font-mono text-slate-900 dark:text-white"
              placeholder={'[{"urls":"stun:YOUR_HOST:3478"}]'} />
          </div>
          {transportError && <p role="alert" className="text-[11px] text-rose-600 dark:text-rose-400">{transportError}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => {
              try {
                const parsed = JSON.parse(iceServersDraft) as MeshIceServerConfig[];
                saveMeshTransportConfig({ signalingUrl: signalingUrlDraft, serverKey: serverKeyDraft, iceServers: parsed });
                setTransportError(null);
                localMesh.restartMeshConnection();
              } catch (error) {
                setTransportError(error instanceof Error ? error.message : 'تنظیمات شبکه معتبر نیست.');
              }
            }} className="rounded-lg bg-indigo-700 hover:bg-indigo-800 px-3.5 py-2 text-xs font-semibold text-white">
              ذخیره و اتصال مجدد شبکه
            </button>
            <span className="text-[10px] text-slate-500">برای ارتباط بین شبکه‌های جدا، معمولاً TURN لازم است؛ سرور سیگنالینگ به‌تنهایی مسیر رسانه‌ای/داده‌ای ایجاد نمی‌کند.</span>
          </div>
        </div>

        {localMesh.meshSelfError && (
          <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{localMesh.meshSelfError}</span>
          </div>
        )}
      </div>
    </div>
  );
};
