import React from 'react';
import { motion } from 'framer-motion';
import { Glass } from 'glisse';
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  CheckCircle2,
  Landmark,
  Package,
} from 'lucide-react';
import type { ActiveModule, Product } from '../../types/accounting';
import { toPersianDigits } from '../../shared/format';

const snappySpring = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.8,
};

interface QuickActionsAndAlertsBentoCardProps {
  lowStockProducts: Product[];
  totalProductsCount: number;
  urgentChequesCount: number;
  onNavigate: (mod: ActiveModule, intent?: string, subKey?: string) => void;
  dragControls?: React.ReactNode;
  balanceGlowClass?: string;
  customTitle?: string;
}

export const QuickActionsAndAlertsBentoCard: React.FC<QuickActionsAndAlertsBentoCardProps> = ({
  lowStockProducts,
  totalProductsCount,
  urgentChequesCount,
  onNavigate,
  dragControls,
  balanceGlowClass: _balanceGlowClass = 'apex-bento-glow-neutral',
  customTitle,
}) => {
  return (
    <Glass
      variant="regular"
      style={{ borderRadius: 26 }}
      className="h-full glisse-card-elevate p-5 flex flex-col justify-between gap-4 overflow-hidden"
    >
      <div>
        <div className="flex items-start gap-2 mb-4">
          {dragControls}
          <div className="min-w-0">
            <h2 className="font-bold text-base text-slate-900 dark:text-white leading-snug">
              {customTitle || 'دسترسی سریع'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              عملیات پرتکرار خزانه، انبار و تراز مالی
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {[
            {
              title: 'دریافت / پرداخت',
              sub: 'صندوق و بانک',
              icon: ArrowLeftRight,
              onClick: () => onNavigate('treasury', 'quick', 'tr-quick'),
            },
            {
              title: 'کاردکس کالا',
              sub: 'ورود و خروج انبار',
              icon: Package,
              onClick: () => onNavigate('inventory', 'kardex', 'inv-kardex'),
            },
            {
              title: 'چک‌های صیادی',
              sub:
                urgentChequesCount > 0
                  ? `${toPersianDigits(urgentChequesCount)} چک فعال`
                  : 'وصول و سررسید',
              icon: Landmark,
              onClick: () => onNavigate('treasury', 'cheques', 'tr-cheques'),
            },
            {
              title: 'تراز آزمایشی',
              sub: 'مرور حساب‌ها',
              icon: BarChart3,
              onClick: () => onNavigate('reports', 'trial', 'rep-trial'),
            },
          ].map((action) => {
            const Icon = action.icon;
            return (
              <motion.button
                key={action.title}
                type="button"
                whileHover={{ y: -1.5 }}
                whileTap={{ scale: 0.97 }}
                transition={snappySpring}
                onClick={action.onClick}
                className="p-3.5 min-h-[78px] rounded-2xl bg-white/55 dark:bg-white/[0.07] hover:bg-white/80 dark:hover:bg-white/[0.13] border border-white/60 dark:border-white/[0.12] hover:border-sky-400/50 dark:hover:border-sky-400/40 text-right transition-colors cursor-pointer flex flex-col justify-between shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
              >
                <Icon className="w-4 h-4 text-sky-600 dark:text-sky-400 mb-2 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                    {action.title}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-snug tabular-nums">
                    {action.sub}
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Live Inventory Reorder Point Alert */}
      {lowStockProducts.length > 0 ? (
        <button
          type="button"
          onClick={() => onNavigate('inventory')}
          className="w-full text-right p-4 rounded-2xl bg-rose-500/12 dark:bg-rose-500/16 border border-rose-400/35 dark:border-rose-400/25 hover:bg-rose-500/18 dark:hover:bg-rose-500/22 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 text-rose-800 dark:text-rose-200 text-xs font-bold mb-1.5">
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>هشدار نقطه سفارش انبار</span>
            </span>
            <span className="font-code tabular-nums">
              {toPersianDigits(lowStockProducts.length)} کالا
            </span>
          </div>
          <p className="text-xs text-rose-800/90 dark:text-rose-100/90 leading-relaxed">
            موجودی {toPersianDigits(lowStockProducts.length)} قلم کالا از حداقل تعریف‌شده کمتر
            است:{' '}
            <span className="font-semibold">
              {lowStockProducts
                .slice(0, 2)
                .map((p) => p.name)
                .join('، ')}
              {lowStockProducts.length > 2
                ? ` و ${toPersianDigits(lowStockProducts.length - 2)} مورد دیگر`
                : ''}
            </span>
          </p>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onNavigate('inventory')}
          className="w-full text-right p-4 rounded-2xl bg-emerald-500/12 dark:bg-emerald-500/16 border border-emerald-400/35 dark:border-emerald-400/25 hover:bg-emerald-500/18 dark:hover:bg-emerald-500/22 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200 text-xs font-bold mb-1">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>وضعیت موجودی انبار مطلوب است</span>
          </div>
          <p className="text-xs text-emerald-800/90 dark:text-emerald-100/85 leading-relaxed tabular-nums">
            موجودی تمامی {toPersianDigits(totalProductsCount)} کالای تعریف‌شده بالاتر از حداقل
            نقطه سفارش است.
          </p>
        </button>
      )}
    </Glass>
  );
};
