import React from 'react';
import { Button as GlisseButton, Modal } from 'glisse';
import { ActiveModule } from '../types/accounting';

export const HOLOO_SHORTCUTS: { key: string; label: string; module?: ActiveModule; desc: string }[] = [
  { key: 'F1', label: 'راهنمای کلیدهای میانبر', desc: 'باز/بسته کردن پنجره راهنمای کلیدهای میانبر Billion.co' },
  { key: 'F2', label: 'فاکتور فروش سریع', module: 'invoices', desc: 'ورود مستقیم به فرم صدور فاکتور فروش رسمی و سامانه مودیان' },
  { key: 'F3', label: 'ثبت سند حسابداری', module: 'vouchers', desc: 'باز کردن ویرایشگر سند دوبل حسابداری' },
  { key: 'F4', label: 'فاکتور خرید و انبار', module: 'invoices', desc: 'ورود به بخش صدور فاکتور خرید کالا و ورود به انبار' },
  { key: 'F5', label: 'طرف‌حساب‌ها و اشخاص', module: 'parties', desc: 'مدیریت مشتریان، تأمین‌کنندگان، سقف اعتبار و مانده حساب' },
  { key: 'F6', label: 'انبارداری و کالاها', module: 'inventory', desc: 'تعریف کالا، کاردکس، انبارگردانی و هشدار نقطه سفارش' },
  { key: 'F7', label: 'خزانه‌داری و چک صیادی', module: 'treasury', desc: 'دریافت و پرداخت، مدیریت چک صیادی و ماشین‌حساب راس‌گیری' },
  { key: 'F8', label: 'ماژول‌های شرکتی', module: 'corporate', desc: 'حقوق و دستمزد، دارایی ثابت و استهلاک، مراکز هزینه و بستن حساب' },
  { key: 'F9', label: 'گزارش‌های مالی پیشرفته', module: 'reports', desc: 'تراز آزمایشی ۲/۴/۶/۸ ستونی، سود و زیان، ترازنامه و دفاتر' },
  { key: 'F10', label: 'داشبورد مدیریت مالی', module: 'dashboard', desc: 'نمای مدیریتی نقدینگی، فروش، شبیه‌ساز What-If و هشدارهای مالی' },
  { key: 'Ctrl + K', label: 'جستجوی سراسری فرمان‌ها', desc: 'جستجوی فازی فوری در اسناد، چک‌ها، فاکتورها، کالاها، طرف‌حساب‌ها و منوها' },
  { key: 'Ctrl + J', label: 'دستیار هوشمند حسابداری (AI)', desc: 'تحلیل آفلاین کارتابل و دفاتر روی دستگاه + دستیار آنلاین جمینای' },
  { key: 'Ctrl + Shift + H', label: 'پایش سلامت سیستم و یکپارچگی', desc: 'باز کردن کشوی کنترل سلامت دفاتر، تراز و وضعیت ذخیره‌سازی' },
  { key: 'Alt + P', label: 'پالت دستورات فوری حسابداری', desc: 'دسترسی سریع به عملیات پرکاربرد و پرش آنی به دفتر حساب‌ها (یا Ctrl+Shift+K)' },
  { key: 'Alt + G', label: 'منوی راهنمای هوشمند آفلاین', desc: 'آموزش گام‌به‌گام منوها، ۵ لایه همگام‌سازی و عیب‌یابی بدون اینترنت' },
  { key: 'Alt + H', label: 'حالت حریم خصوصی (تارکردن مبالغ)', desc: 'مخفی‌سازی و تارکردن فوری تمام مبالغ مالی در محیط مغازه' },
  { key: 'Alt + C', label: 'ماشین‌حساب حسابداری', desc: 'باز کردن ماشین‌حساب سریع مالی در هر صفحه (به‌همراه محاسبه ارزش افزوده)' },
  { key: 'Alt + D', label: 'تغییر تراکم جداول', desc: 'جابه‌جایی سریع بین نمای راحت و فشرده در تمام جداول مالی' },
  { key: 'Alt + F', label: 'حالت تمرکز تمام‌عرض جداول', desc: 'مخفی‌سازی موقت نوار کناری و بازکردن عرض کامل صفحه برای جداول' },
  { key: 'Alt + B', label: 'جمع و باز کردن نوار کناری', desc: 'تغییر سریع حالت نوار کناری بین نمای کامل و حالت باریک' },
  { key: 'Esc', label: 'بستن پنجره‌ها و منوها', desc: 'بستن فوری راهنما، جستجو، پالت دستورات، دستیار AI و منوهای باز' },
];

export const ShortcutHelpModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onNavigate: (mod: ActiveModule, intent?: string) => void;
}> = ({ open, onClose, onNavigate }) => {
  return (
    <Modal
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      title="کلیدهای میانبر استاندارد Billion.co"
      closeButton
      style={{ '--lg-modal-width': 'min(660px, 94vw)' } as React.CSSProperties}
    >
      <Modal.Body className="p-0 max-h-[70vh] overflow-y-auto divide-y divide-slate-200/50 dark:divide-white/[0.08]">
        {HOLOO_SHORTCUTS.map((sc) => (
          <div
            key={sc.key}
            className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-white/35 dark:hover:bg-white/[0.05] transition-colors"
          >
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {sc.label}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{sc.desc}</div>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              {sc.module && (
                <GlisseButton
                  size="sm"
                  variant="glass"
                  onClick={() => {
                    onNavigate(
                      sc.module!,
                      sc.key === 'F2'
                        ? 'new-sale'
                        : sc.key === 'F4'
                          ? 'new-purchase'
                          : sc.key === 'F3'
                            ? 'new-voucher'
                            : undefined
                    );
                    onClose();
                  }}
                >
                  اجرا
                </GlisseButton>
              )}
              <kbd className="font-code text-xs font-semibold px-2.5 py-1 rounded-lg border border-slate-300/70 dark:border-white/15 bg-white/60 dark:bg-white/[0.08] text-slate-800 dark:text-slate-200 min-w-[54px] text-center">
                {sc.key}
              </kbd>
            </div>
          </div>
        ))}
      </Modal.Body>
    </Modal>
  );
};
