import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, Loader2, LogOut, ShieldCheck, X } from 'lucide-react';

import {
  MODAL_BACKDROP_TRANSITION,
  MODAL_DIALOG_ANIMATE,
  MODAL_DIALOG_EXIT,
  MODAL_DIALOG_INITIAL,
  MODAL_SPRING_TRANSITION,
} from '../../lib/modalMotion';

interface ExitConfirmationModalProps {
  open: boolean;
  isBackingUp?: boolean;
  onConfirmWithBackup: () => void | Promise<void>;
  onConfirmWithoutBackup: () => void;
  onCancel: () => void;
}

export const ExitConfirmationModal: React.FC<ExitConfirmationModalProps> = ({
  open,
  isBackingUp = false,
  onConfirmWithBackup,
  onConfirmWithoutBackup,
  onCancel,
}) => {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="exit-confirm-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={MODAL_BACKDROP_TRANSITION}
          className="fixed inset-0 z-[999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm no-print"
          onClick={() => {
            if (!isBackingUp) onCancel();
          }}
        >
          <motion.div
            key="exit-confirm-dialog"
            initial={MODAL_DIALOG_INITIAL}
            animate={MODAL_DIALOG_ANIMATE}
            exit={MODAL_DIALOG_EXIT}
            transition={MODAL_SPRING_TRANSITION}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[26px] shadow-2xl overflow-hidden flex flex-col"
            dir="rtl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="exit-confirm-title"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-amber-50/50 dark:bg-amber-950/30">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-amber-600 text-white flex items-center justify-center shadow-md shadow-amber-600/30">
                  <LogOut className="w-4 h-4" />
                </div>
                <h2
                  id="exit-confirm-title"
                  className="text-sm font-extrabold text-slate-900 dark:text-white"
                >
                  تأیید خروج از برنامه
                </h2>
              </div>
              <button
                type="button"
                disabled={isBackingUp}
                onClick={onCancel}
                aria-label="بستن"
                className="p-2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-full text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-3">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300 leading-relaxed">
                آیا مطمئن هستید که می‌خواهید از Billion.co خارج شوید؟ می‌توانید پیش از خروج یک فایل پشتیبان جدید ذخیره کنید یا مستقیماً خارج شوید.
              </p>
              <div className="flex items-center gap-2 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/60 px-3 py-2 text-[11px] text-emerald-800 dark:text-emerald-200">
                <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>تراکنش‌های شما به‌صورت خودکار در حافظه آفلاین دستگاه ذخیره شده‌اند.</span>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 flex flex-col gap-2">
              <button
                type="button"
                disabled={isBackingUp}
                onClick={() => void onConfirmWithBackup()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs font-extrabold text-white bg-emerald-700 hover:bg-emerald-800 shadow-md shadow-emerald-700/25 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-wait"
              >
                {isBackingUp ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>در حال تهیه پشتیبان و خروج...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>خروج با پشتیبان‌گیری</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isBackingUp}
                onClick={onConfirmWithoutBackup}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold text-white bg-rose-700 hover:bg-rose-800 shadow-sm shadow-rose-700/20 transition-all cursor-pointer disabled:opacity-50"
              >
                <LogOut className="w-4 h-4" />
                <span>خروج بدون پشتیبان‌گیری</span>
              </button>

              <button
                type="button"
                disabled={isBackingUp}
                onClick={onCancel}
                className="w-full px-4 py-2 rounded-full text-xs font-bold text-slate-700 dark:text-slate-300 bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300/80 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-50"
              >
                انصراف (ماندن در برنامه)
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
