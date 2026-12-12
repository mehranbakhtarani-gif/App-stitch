import React, { useEffect, useState } from 'react';
import { Button as GlisseButton } from 'glisse';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, History, RotateCcw, X } from 'lucide-react';
import {
  dismissUndoToast,
  executeUndoEntry,
  subscribeUndoHistory,
  UndoHistoryEntry,
} from '../lib/undoHistory';
import { toPersianDigits } from '../shared/format';
import { isEditableElement } from '../lib/accountingUx';
import { Z_LAYER } from '../lib/zIndex';

export const UndoHistoryToast: React.FC<{ onAfterUndo?: (msg: string) => void }> = ({
  onAfterUndo,
}) => {
  const [entries, setEntries] = useState<UndoHistoryEntry[]>([]);
  const [activeToastId, setActiveToastId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => subscribeUndoHistory((nextEntries, nextActive) => {
    setEntries(nextEntries);
    setActiveToastId(nextActive);
  }), []);

  const activeEntry = activeToastId
    ? entries.find((e) => e.id === activeToastId && !e.undone) ?? null
    : null;

  const handleUndo = async (entry: UndoHistoryEntry) => {
    if (busyId || entry.undone) return;
    setBusyId(entry.id);
    try {
      const ok = await executeUndoEntry(entry.id);
      if (ok) {
        onAfterUndo?.(`تغییر «${entry.label}» با موفقیت بازگردانی شد.`);
      }
    } finally {
      setBusyId(null);
    }
  };

  // Support Ctrl+Z quick undo when an active undo toast is visible and user is not typing
  useEffect(() => {
    if (!activeEntry) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (isEditableElement(document.activeElement)) return;
        e.preventDefault();
        void handleUndo(activeEntry);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeEntry]);

  const reversibleCount = entries.filter((e) => !e.undone).length;

  return (
    <div dir="rtl" className={`fixed bottom-[5.75rem] lg:bottom-4 left-4 ${Z_LAYER.undoToast} flex flex-col items-start gap-2 no-print max-w-[calc(100vw-2rem)] sm:max-w-sm`}>
      {/* Collapsible Recent Session History Panel */}
      <AnimatePresence>
        {historyOpen && entries.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="w-80 rounded-2xl glisse-panel overflow-hidden text-xs"
          >
            <div className="px-3.5 py-2.5 bg-white/55 dark:bg-white/[0.06] border-b border-white/40 dark:border-white/[0.08] flex items-center justify-between">
              <span className="font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>تاریخچه آخرین تغییرات نشست ({toPersianDigits(entries.length)})</span>
              </span>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                aria-label="بستن تاریخچه"
                className="p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="max-h-60 overflow-y-auto overscroll-y-contain divide-y divide-slate-200/70 dark:divide-slate-800/80">
              {entries.map((entry) => (
                <div
                  key={entry.id}
                  className="px-3.5 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div
                      className={`font-semibold truncate ${
                        entry.undone
                          ? 'line-through text-slate-500 dark:text-slate-400'
                          : 'text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {entry.label}
                    </div>
                    <div className="text-[10.5px] text-slate-500 truncate">
                      {entry.timestamp}
                      {entry.detail ? ` · ${entry.detail}` : ''}
                    </div>
                  </div>
                  {entry.undone ? (
                    <span className="text-[10.5px] text-emerald-600 dark:text-emerald-400 font-semibold shrink-0 inline-flex items-center gap-0.5">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>بازگردانی شد</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === entry.id}
                      onClick={() => void handleUndo(entry)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 font-semibold text-[10.5px] shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>بازگردانی</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Active Undo Toast Banner (Video 00:19 -> 00:21 dark floating undo pill) */}
      <AnimatePresence>
        {activeEntry && (
          <motion.div
            key={activeEntry.id}
            initial={{ opacity: 0, y: 20, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.72 }}
            role="status"
            className="w-80 sm:w-96"
          >
            <div className="px-4 py-2.5 rounded-2xl bg-[#0B1224] dark:bg-[#131F3C] border border-white/15 flex items-center justify-between gap-3 text-xs text-white shadow-2xl">
              <div className="min-w-0">
                <div className="font-semibold truncate text-white">{activeEntry.label}</div>
                {activeEntry.detail && (
                  <div className="text-[10.5px] text-slate-300 truncate mt-0.5">
                    {activeEntry.detail}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={busyId === activeEntry.id}
                  onClick={() => void handleUndo(activeEntry)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#3B66F5] hover:bg-[#2554EB] text-white text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>بازگردانی</span>
                </button>
                <button
                  type="button"
                  onClick={dismissUndoToast}
                  aria-label="بستن"
                  className="p-2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subtle Session History Trigger (only appears after user performs reversible edits) */}
      {entries.length > 0 && !activeEntry && (
        <GlisseButton
          type="button"
          size="sm"
          variant="glass"
          onClick={() => setHistoryOpen((v) => !v)}
          icon={<History />}
        >
          تاریخچه نشست ({toPersianDigits(reversibleCount)})
        </GlisseButton>
      )}
    </div>
  );
};
