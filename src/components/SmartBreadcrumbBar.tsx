import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'glisse';
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  Clock,
  Home,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { ActiveModule } from '../types/accounting';
import { HOLOO_MENU_TREE, findGroupIdForModule } from '../lib/holooMenuTree';
import type { TopBarGlassStyle } from '../lib/topBarPreferences';
import { Z_LAYER } from '../lib/zIndex';
import { TableDensityToggle } from './TableDensityToggle';

export interface VisitedNavEntry {
  module: ActiveModule;
  intent?: string;
  subKey?: string | null;
  label: string;
}

interface SmartBreadcrumbBarProps {
  activeModule: ActiveModule;
  activeSubKey: string | null;
  moduleIntent?: string;
  history: VisitedNavEntry[];
  barGlassStyle?: TopBarGlassStyle;
  onNavigate: (mod: ActiveModule, intent?: string, subKey?: string) => void;
  onGoBack: () => void;
  canGoBack: boolean;
  zenTableMode?: boolean;
  onToggleZenTableMode?: () => void;
}

export const SmartBreadcrumbBar: React.FC<SmartBreadcrumbBarProps> = ({
  activeModule,
  activeSubKey,
  moduleIntent,
  history,
  barGlassStyle = 'crystal',
  onNavigate,
  onGoBack,
  canGoBack,
  zenTableMode = false,
  onToggleZenTableMode,
}) => {
  const [openMenu, setOpenMenu] = useState<'group' | 'recent' | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleGlobalClose = () => setOpenMenu(null);
    window.addEventListener('apex:close-topbar-popovers', handleGlobalClose);
    return () => window.removeEventListener('apex:close-topbar-popovers', handleGlobalClose);
  }, []);

  useEffect(() => {
    if (!openMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [openMenu]);

  const toggleMenu = (target: 'group' | 'recent') => {
    setOpenMenu((prev) => {
      const next = prev === target ? null : target;
      if (next) {
        window.dispatchEvent(new CustomEvent('apex:close-header-only-popovers'));
      }
      return next;
    });
  };

  const currentGroup = useMemo(() => {
    const groupId = findGroupIdForModule(activeModule, moduleIntent, activeSubKey ?? undefined);
    return HOLOO_MENU_TREE.find((g) => g.id === groupId) ?? HOLOO_MENU_TREE[0];
  }, [activeModule, moduleIntent, activeSubKey]);

  const currentSubItem = useMemo(() => {
    if (!currentGroup?.items) return null;
    if (activeSubKey) {
      const exact = currentGroup.items.find((it) => it.key === activeSubKey);
      if (exact) return exact;
    }
    return (
      currentGroup.items.find((it) => it.module === activeModule && it.intent === moduleIntent) ??
      currentGroup.items.find((it) => it.module === activeModule) ??
      null
    );
  }, [currentGroup, activeModule, activeSubKey, moduleIntent]);

  const recentEntries = useMemo(() => {
    return history.slice(0, 6);
  }, [history]);

  return (
    <div
      ref={barRef}
      data-tour="breadcrumb-bar"
      data-bar-glass={barGlassStyle}
      className={`mt-0 px-3 sm:px-5 py-1.5 min-w-0 rounded-b-[26px] sm:rounded-b-[28px] bg-white/85 dark:bg-[#0B1224]/85 flex items-center justify-between gap-2 text-[11.5px] no-print relative ${
        openMenu ? Z_LAYER.breadcrumbOpen : Z_LAYER.content
      }`}
    >
      {/* Breadcrumb Trail with Quick Jump Dropdown */}
      <nav aria-label="مسیر صفحه" className="flex items-center gap-1 min-w-0 flex-1 overflow-hidden">
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className={`min-w-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeModule === 'dashboard'
              ? 'text-[#2554EB] dark:text-[#7C9BFF] font-semibold'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06]'
          }`}
        >
          <Home className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">خانه</span>
        </button>

        {activeModule !== 'dashboard' && currentGroup && (
          <>
            <ChevronLeft className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0" />
            <div className="relative min-w-0 max-w-[42%] sm:max-w-none shrink">
              <button
                type="button"
                onClick={() => toggleMenu('group')}
                title={currentGroup.label}
                className="inline-flex items-center gap-1 max-w-full min-w-0 px-2 py-0.5 rounded-md text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-white/[0.06] font-medium cursor-pointer"
              >
                <span className="min-w-0 truncate">{currentGroup.label}</span>
                {currentGroup.items && currentGroup.items.length > 0 && (
                  <ChevronDown className="w-3 h-3 opacity-70 shrink-0" />
                )}
              </button>

              {openMenu === 'group' && currentGroup.items && currentGroup.items.length > 0 && (
                <div className={`absolute right-0 top-full mt-1.5 ${Z_LAYER.popoverSurface} min-w-[245px] max-w-[min(340px,88vw)] rounded-2xl apex-glass-popover p-1.5 text-right`}>
                  <div className="px-2.5 py-1 text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 mb-1 truncate">
                    پرش سریع در {currentGroup.label}
                  </div>
                  {currentGroup.items.map((item) => {
                    const isActive = currentSubItem?.key === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          onNavigate(item.module, item.intent, item.key);
                          setOpenMenu(null);
                        }}
                        className={`w-full min-w-0 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[11.5px] transition-colors cursor-pointer text-right ${
                          isActive
                            ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-semibold'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="leading-snug min-w-0 truncate">{item.label}</span>
                        {item.shortcut && (
                          <span className="font-code text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                            {item.shortcut}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {currentSubItem && (
              <>
                <ChevronLeft className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0" />
                <span
                  title={currentSubItem.label}
                  className="min-w-0 flex-1 truncate px-1.5 py-0.5 font-semibold text-slate-900 dark:text-white leading-snug"
                >
                  {currentSubItem.label}
                </span>
              </>
            )}
          </>
        )}
      </nav>

      {/* Right Utility Actions: Back + Recent Visits + Density + Full-Width Table Mode */}
      <div className="flex items-center gap-1.5 min-w-0 shrink-0">
        {canGoBack && (
          <Button
            type="button"
            size="sm"
            variant="glass"
            icon={<ArrowRight />}
            onClick={onGoBack}
            title="بازگشت به صفحه قبلی"
            aria-label="بازگشت به صفحه قبلی"
          >
            <span className="hidden sm:inline text-[11px] font-medium truncate">بازگشت</span>
          </Button>
        )}

        {recentEntries.length > 1 && (
          <div className="relative min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => toggleMenu('recent')}
              title="بازدیدهای اخیر"
              className="min-w-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-white/[0.06] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline truncate">بازدیدهای اخیر</span>
              <ChevronDown className="w-3 h-3 opacity-70 shrink-0" />
            </button>

            {openMenu === 'recent' && (
              <div className={`absolute left-0 top-full mt-1.5 ${Z_LAYER.popoverSurface} min-w-[245px] max-w-[min(340px,88vw)] rounded-2xl apex-glass-popover p-1.5 text-right`}>
                <div className="px-2.5 py-1 text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 mb-1 truncate">
                  آخرین بخش‌های دیده‌شده
                </div>
                {recentEntries.map((entry, idx) => (
                  <button
                    key={`${entry.module}-${entry.subKey || ''}-${idx}`}
                    type="button"
                    onClick={() => {
                      onNavigate(entry.module, entry.intent, entry.subKey ?? undefined);
                      setOpenMenu(null);
                    }}
                    className={`w-full min-w-0 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[11.5px] transition-colors cursor-pointer text-right ${
                      idx === 0
                        ? 'bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 font-semibold'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="leading-snug min-w-0 truncate">{entry.label}</span>
                    {idx === 0 && (
                      <span className="text-[10px] text-teal-600 dark:text-teal-400 shrink-0">
                        فعلی
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <span
          aria-hidden="true"
          className="hidden sm:inline-block h-3.5 w-px bg-slate-300/70 dark:bg-white/10 shrink-0"
        />

        {/* Quick Global Table Density Switcher */}
        <TableDensityToggle variant="icon-segmented" />

        {/* Full-Width / Zen Table Mode (Desktop lg+) */}
        {onToggleZenTableMode && (
          <div className="hidden lg:inline-flex min-w-0 shrink-0">
            <Button
              type="button"
              size="sm"
              variant={zenTableMode ? 'filled' : 'glass'}
              icon={zenTableMode ? <Minimize2 /> : <Maximize2 />}
              onClick={onToggleZenTableMode}
              aria-pressed={zenTableMode}
              aria-label={zenTableMode ? 'خروج از حالت تمام‌عرض جداول' : 'حالت تمام‌عرض جداول'}
              title={
                zenTableMode
                  ? 'بازگردانی منوی کناری و عرض استاندارد (Alt+F)'
                  : 'حالت تمام‌عرض جداول و مخفی‌سازی موقت منوی کناری (Alt+F)'
              }
            >
              <span className="hidden xl:inline text-[11px] font-medium truncate">تمام‌عرض</span>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};
