import React from 'react';
import { motion } from 'framer-motion';

/**
 * Literal port of the Stitch Floating Interactive Local AI Assistant Orb
 * from stitch-reference/billion.co_1.html & billion.co_pwa.html.
 * Opens our 100% offline SmartCopilotDrawer directly.
 */
export const StitchFloatingAiOrb: React.FC<{
  onClick: () => void;
  isOpen?: boolean;
}> = ({ onClick, isOpen = false }) => {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileHover={{ scale: 1.07, y: -2 }}
      whileTap={{ scale: 0.94 }}
      aria-label="باز کردن دستیار هوشمند محلی Billion.co (Ctrl+J)"
      title="دستیار مالی محلی Billion.co (Ctrl+J)"
      className={`fixed bottom-[94px] left-3.5 md:bottom-5 md:left-5 z-40 group flex items-center gap-2 rounded-full p-1.5 glass-panel stitch-floating-chrome border transition-all cursor-pointer no-print ${
        isOpen
          ? 'border-ice-cyan cyan-glow bg-sky-accent/20'
          : 'border-cyan-300/35 hover:border-ice-cyan hover:cyan-glow'
      }`}
    >
      <span className="relative w-11 h-11 rounded-full bg-gradient-to-br from-[#0F2438] via-[#13324A] to-[#0B131E] border border-ice-cyan/55 flex items-center justify-center shadow-[inset_0_1px_2px_rgba(255,255,255,0.28)] overflow-hidden">
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_30%_25%,rgba(103,232,249,0.45),transparent_62%)]"
        />
        <svg
          className="w-7 h-7 relative z-10"
          viewBox="0 0 36 36"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="18" cy="18" r="14" stroke="#67E8F9" strokeWidth="1.5" strokeOpacity="0.65" />
          <rect
            x="9.5"
            y="12.5"
            width="17"
            height="11"
            rx="5.5"
            fill="rgba(11,19,30,0.85)"
            stroke="#38BDF8"
            strokeWidth="1.4"
          />
          <ellipse cx="14.5" cy="18" rx="1.9" ry="2.2" fill="#67E8F9" className="stitch-ai-eye" />
          <ellipse cx="21.5" cy="18" rx="1.9" ry="2.2" fill="#67E8F9" className="stitch-ai-eye" />
          <path
            d="M15.8 21.4 C17 22.3, 19 22.3, 20.2 21.4"
            stroke="#34D399"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </svg>
        <span
          aria-hidden="true"
          className="absolute top-1 right-1 w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.95)]"
        />
      </span>
      <span className="hidden lg:inline-flex flex-col text-right pl-2.5 pr-0.5 leading-tight">
        <span className="text-[11px] font-extrabold text-light-on-surface dark:text-crisp-white">
          دستیار محلی
        </span>
        <span className="text-[9.5px] font-semibold text-light-primary dark:text-ice-cyan">
          آفلاین · Ctrl+J
        </span>
      </span>
    </motion.button>
  );
};
