import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  KeyRound,
  Lock,
  ShieldCheck,
  Unlock,
  UserCheck,
  Users,
} from 'lucide-react';
import { Button as GlisseButton } from 'glisse';
import { useAccounting } from '../context/AccountingContext';
import { RBAC_ROLE_LABELS } from '../lib/enterpriseAccounting';
import {
  MODAL_BACKDROP_TRANSITION,
  MODAL_DIALOG_ANIMATE,
  MODAL_DIALOG_EXIT,
  MODAL_DIALOG_INITIAL,
  MODAL_SPRING_TRANSITION,
} from '../lib/modalMotion';
import {
  configureSessionLockPin,
  hasConfiguredSessionPin,
  loadSessionLockConfig,
  verifySessionLockPin,
} from '../lib/sessionLock';
import { ScrollableSegmentedStrip } from './ui/ScrollableSegmentedStrip';

export interface SessionLockModalProps {
  open: boolean;
  reason: 'idle' | 'manual';
  onUnlock: (info?: { switchedOperatorName?: string }) => void;
}

export const SessionLockModal: React.FC<SessionLockModalProps> = ({
  open,
  reason,
  onUnlock,
}) => {
  const {
    profile,
    activeOperator,
    rbacOperators,
    switchActiveOperator,
    isPrivilegedOperator,
    rbacPinEnabled,
  } = useAccounting();

  const [tab, setTab] = useState<'unlock' | 'switch'>('unlock');
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [showInlinePinSetup, setShowInlinePinSetup] = useState(false);
  const [setupPinInput, setSetupPinInput] = useState('');
  const [setupError, setSetupError] = useState<string | null>(null);

  const [selectedSwitchId, setSelectedSwitchId] = useState<string | null>(null);
  const [rbacPinInput, setRbacPinInput] = useState('');
  const [rbacError, setRbacError] = useState<string | null>(null);

  const lockConfig = useMemo(() => loadSessionLockConfig(), [open]);
  const pinRequired = hasConfiguredSessionPin(lockConfig);

  useEffect(() => {
    if (!open) return;
    setTab('unlock');
    setPinInput('');
    setPinError(null);
    setShowInlinePinSetup(false);
    setSetupPinInput('');
    setSetupError(null);
    setSelectedSwitchId(null);
    setRbacPinInput('');
    setRbacError(null);
  }, [open]);

  const activeOps = rbacOperators.filter((op) => op.active);

  const handleUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinRequired) {
      onUnlock();
      return;
    }
    if (!verifySessionLockPin(pinInput)) {
      setPinError('پین قفل نشست نادرست است. دسترسی رد شد.');
      setPinInput('');
      return;
    }
    setPinInput('');
    setPinError(null);
    onUnlock();
  };

  const handleSetupPinAndUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    const res = configureSessionLockPin(setupPinInput);
    if (!res.ok) {
      setSetupError(res.error ?? 'ثبت پین ناموفق بود.');
      return;
    }
    setSetupPinInput('');
    setSetupError(null);
    onUnlock();
  };

  const handleRequestSwitch = (operatorId: string) => {
    setRbacError(null);
    if (operatorId === activeOperator.id) {
      setTab('unlock');
      return;
    }
    const target = activeOps.find((o) => o.id === operatorId);
    if (!target) return;

    if (rbacPinEnabled && isPrivilegedOperator(target)) {
      setSelectedSwitchId(operatorId);
      setRbacPinInput('');
      return;
    }

    const res = switchActiveOperator(operatorId);
    if (res.ok) {
      onUnlock({ switchedOperatorName: target.fullName });
    } else if (res.requiresPin) {
      setSelectedSwitchId(operatorId);
    } else {
      setRbacError(res.error ?? 'تغییر اپراتور انجام نشد.');
    }
  };

  const handleConfirmOperatorSwitch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSwitchId) return;
    const target = activeOps.find((o) => o.id === selectedSwitchId);
    if (!target) return;
    const res = switchActiveOperator(selectedSwitchId, rbacPinInput);
    if (res.ok) {
      setRbacPinInput('');
      setSelectedSwitchId(null);
      setRbacError(null);
      onUnlock({ switchedOperatorName: target.fullName });
    } else {
      setRbacError(res.error ?? 'پین امنیتی نقش مدیریتی نادرست است.');
      setRbacPinInput('');
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="session-lock-backdrop"
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label="قفل امنیتی نشست مالی"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={MODAL_BACKDROP_TRANSITION}
          className="fixed inset-0 z-[88] bg-slate-950/75 backdrop-blur-2xl flex items-start sm:items-center justify-center p-2 sm:p-4 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-[calc(0.5rem+env(safe-area-inset-bottom))] overflow-y-auto overscroll-y-contain no-print"
        >
          <motion.div
            key="session-lock-dialog"
            initial={MODAL_DIALOG_INITIAL}
            animate={MODAL_DIALOG_ANIMATE}
            exit={MODAL_DIALOG_EXIT}
            transition={MODAL_SPRING_TRANSITION}
            className="spatial-session-lock-dialog w-full max-w-md max-h-[calc(100dvh-1rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto overscroll-y-contain touch-pan-y rounded-[20px] sm:rounded-3xl apex-glass-popover border border-white/25 dark:border-white/10 p-3 sm:p-6 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl space-y-4 text-right"
          >
            {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-teal-600 flex items-center justify-center text-white shadow-lg shadow-indigo-600/30 shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                {profile.companyName}
              </h2>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-300 mt-0.5 truncate">
                اپراتور فعال: {activeOperator.fullName} ({RBAC_ROLE_LABELS[activeOperator.role]})
              </div>
            </div>
          </div>
          <span
            className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[10.5px] font-bold border ${
              reason === 'idle'
                ? 'bg-amber-50/90 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                : 'bg-indigo-50/90 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{reason === 'idle' ? 'تایمر بیکاری' : 'قفل دستی (Alt+L)'}</span>
          </span>
        </div>

        <section aria-label="هویت فضای کاری فعال" className="rounded-2xl border border-cyan-300/25 bg-sky-400/[0.06] dark:bg-cyan-300/[0.05] px-4 py-5 flex flex-col items-center text-center gap-2">
          <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-cyan-300/50 bg-sky-400/10 text-lg font-black text-[#00668A] dark:text-[#67E8F9] shadow-[0_0_24px_rgba(56,189,248,0.12)]">
            {activeOperator.fullName.trim().slice(0, 2)}
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">خوش آمدید، {activeOperator.fullName}</h3>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">فضای کاری فعال</p>
            <p className="mt-0.5 truncate text-xs font-bold text-[#00668A] dark:text-[#67E8F9]">{profile.companyName}</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-3 w-3" />
            محافظت نشست با کنترل دسترسی
          </span>
        </section>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed text-center">
          برای ادامه، قفل نشست را با پین امنیتی باز کنید یا در صورت نیاز اپراتور فعال را تغییر دهید. فرم‌ها و پیش‌نویس‌های باز محفوظ هستند.
        </p>

        {/* Tabs */}
        <div className="flex justify-center min-w-0 max-w-full">
          <ScrollableSegmentedStrip
            size="sm"
            aria-label="گزینه‌های باز کردن قفل نشست"
            value={tab}
            onValueChange={(v) => setTab(v as 'unlock' | 'switch')}
            items={[
              {
                value: 'unlock',
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <Unlock className="w-3.5 h-3.5" />
                    <span>باز کردن قفل</span>
                  </span>
                ),
              },
              {
                value: 'switch',
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    <span>تغییر اپراتور</span>
                  </span>
                ),
              },
            ]}
          />
        </div>

        {tab === 'unlock' ? (
          <div className="space-y-3">
            {pinRequired ? (
              <form onSubmit={handleUnlockSubmit} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    پین امنیتی قفل نشست (۴ تا ۲۴ کاراکتر)
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="password"
                      value={pinInput}
                      onChange={(e) => {
                        setPinInput(e.target.value);
                        if (pinError) setPinError(null);
                      }}
                      autoFocus
                      dir="ltr"
                      autoComplete="current-password"
                      placeholder="••••"
                      className="w-full pr-9 pl-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/85 dark:bg-slate-900/90 text-slate-900 dark:text-white font-code text-sm tracking-widest focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
                {pinError && (
                  <div className="text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50/90 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl px-3 py-2">
                    {pinError}
                  </div>
                )}
                <GlisseButton
                  type="submit"
                  variant="filled"
                  tint="#4338ca"
                  className="w-full justify-center"
                  icon={<Unlock />}
                >
                  باز کردن نشست حسابداری
                </GlisseButton>
              </form>
            ) : (
              <div className="space-y-3">
                <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/75 dark:bg-amber-950/30 p-3 text-[11.5px] text-amber-900 dark:text-amber-200 leading-relaxed">
                  هنوز پین شخصی برای قفل نشست تنظیم نکرده‌اید. می‌توانید همین حالا وارد شوید یا یک پین جدید تعیین کنید.
                </div>

                <GlisseButton
                  type="button"
                  variant="filled"
                  tint="#0f766e"
                  onClick={() => onUnlock()}
                  className="w-full justify-center"
                  icon={<Unlock />}
                >
                  باز کردن نشست
                </GlisseButton>

                {!showInlinePinSetup ? (
                  <button
                    type="button"
                    onClick={() => setShowInlinePinSetup(true)}
                    className="w-full min-h-[44px] text-center text-[11.5px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline py-2 cursor-pointer touch-manipulation"
                  >
                    تنظیم پین قفل شخصی برای دفعات بعد
                  </button>
                ) : (
                  <form
                    onSubmit={handleSetupPinAndUnlock}
                    className="space-y-2.5 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/70"
                  >
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      تعیین پین جدید (حداقل ۴ کاراکتر):
                    </label>
                    <input
                      type="password"
                      value={setupPinInput}
                      onChange={(e) => {
                        setSetupPinInput(e.target.value);
                        if (setupError) setSetupError(null);
                      }}
                      dir="ltr"
                      placeholder="پین جدید (۴ تا ۲۴)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-code text-xs"
                    />
                    {setupError && (
                      <div className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                        {setupError}
                      </div>
                    )}
                    <div className="flex flex-col sm:flex-row items-stretch gap-2">
                      <GlisseButton
                        type="submit"
                        size="sm"
                        variant="filled"
                        tint="#4338ca"
                        className="flex-1 justify-center"
                        icon={<CheckCircle2 />}
                      >
                        ذخیره پین و ورود
                      </GlisseButton>
                      <button
                        type="button"
                        onClick={() => setShowInlinePinSetup(false)}
                        className="min-h-[44px] px-3 py-2 rounded-xl text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer touch-manipulation"
                      >
                        انصراف
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="max-h-56 overflow-y-auto space-y-1.5 pl-0.5">
              {activeOps.map((op) => {
                const isCurrent = op.id === activeOperator.id;
                const needsRbacPin = rbacPinEnabled && isPrivilegedOperator(op);
                return (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => handleRequestSwitch(op.id)}
                    className={`w-full min-h-[56px] flex items-center justify-between gap-2 px-3 py-3 rounded-2xl border text-right transition-colors cursor-pointer touch-manipulation ${
                      isCurrent
                        ? 'border-teal-500/70 bg-teal-50/70 dark:bg-teal-950/35'
                        : 'border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-white/[0.04] hover:bg-white/90 dark:hover:bg-white/[0.09]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <UserCheck
                        className={`w-4 h-4 shrink-0 ${
                          isCurrent ? 'text-teal-600 dark:text-teal-400' : 'text-slate-500'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {op.fullName}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                          {RBAC_ROLE_LABELS[op.role]}
                        </div>
                      </div>
                    </div>
                    {isCurrent ? (
                      <span className="text-[10px] font-bold text-teal-700 dark:text-teal-300 shrink-0">
                        فعال
                      </span>
                    ) : needsRbacPin ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                        <KeyRound className="w-3 h-3" />
                        <span>پین مدیر</span>
                      </span>
                    ) : (
                      <span className="text-[10.5px] font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">
                        ورود سریع
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {selectedSwitchId && (
              <form
                onSubmit={handleConfirmOperatorSwitch}
                className="p-3 rounded-2xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 space-y-2"
              >
                <div className="text-[11px] font-bold text-amber-900 dark:text-amber-200">
                  پین نقش مدیریتی برای ورود به «
                  {activeOps.find((o) => o.id === selectedSwitchId)?.fullName}»:
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="password"
                    value={rbacPinInput}
                    onChange={(e) => setRbacPinInput(e.target.value)}
                    dir="ltr"
                    autoFocus
                    placeholder="پین RBAC"
                    className="w-full sm:flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 font-code text-xs"
                  />
                  <GlisseButton type="submit" size="sm" variant="filled" tint="#d97706">
                    تأیید
                  </GlisseButton>
                </div>
                {rbacError && (
                  <div className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                    {rbacError}
                  </div>
                )}
              </form>
            )}
          </div>
        )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
