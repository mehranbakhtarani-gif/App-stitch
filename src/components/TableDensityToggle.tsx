import React from 'react';
import { Button } from 'glisse';
import { Rows3, Rows4, Sparkles } from 'lucide-react';
import {
  getTableVolumeMeta,
  TableDensity,
  useTableDensity,
  useTableVolumeAdaptive,
} from '../lib/accountingUx';
import { toPersianDigits } from '../shared/format';
import { ScrollableSegmentedStrip } from './ui/ScrollableSegmentedStrip';

interface TableDensityToggleProps {
  /** Visual density control style */
  variant?: 'segmented' | 'icon-segmented' | 'header-button';
  /** Optional current row count to show smart data-volume adaptation feedback */
  rowCount?: number;
  /** Optional show inline volume-adaptive toggle button */
  showVolumeAdaptiveToggle?: boolean;
  /** Optional custom className */
  className?: string;
}

export const TableDensityToggle: React.FC<TableDensityToggleProps> = ({
  variant = 'segmented',
  rowCount,
  showVolumeAdaptiveToggle = false,
  className = '',
}) => {
  const [density, setDensity] = useTableDensity();
  const [volumeAdaptive, setVolumeAdaptive] = useTableVolumeAdaptive();

  const volumeMeta = typeof rowCount === 'number' ? getTableVolumeMeta(rowCount) : null;
  const isHighVolumeAutoTightened =
    volumeAdaptive && volumeMeta !== null && volumeMeta.tier === 'high';

  if (variant === 'header-button') {
    const isCompact = density === 'compact';
    return (
      <Button
        type="button"
        size="md"
        variant="glass"
        tint={isCompact ? 'var(--lg-fill)' : undefined}
        icon={isCompact ? <Rows4 /> : <Rows3 />}
        onClick={() => setDensity(isCompact ? 'comfortable' : 'compact')}
        title={
          isCompact
            ? 'تراکم جداول: فشرده (کلیک برای تغییر به حالت راحت · Alt+D)'
            : 'تراکم جداول: راحت (کلیک برای تغییر به حالت فشرده · Alt+D)'
        }
        aria-label={isCompact ? 'تغییر تراکم جداول به راحت' : 'تغییر تراکم جداول به فشرده'}
        aria-pressed={isCompact}
        className={className}
      >
        <span className="hidden 2xl:inline text-xs font-medium">
          {isCompact ? 'جدول فشرده' : 'جدول راحت'}
        </span>
      </Button>
    );
  }

  const isIconOnly = variant === 'icon-segmented';

  return (
    <div className={`inline-flex items-center gap-1.5 shrink-0 min-w-0 max-w-full ${className}`}>
      <ScrollableSegmentedStrip
        size="sm"
        aria-label="تراکم نمایش جداول مالی"
        value={density}
        tabWidth={isIconOnly ? '38px' : '74px'}
        centerWhenFits={false}
        onValueChange={(val) => {
          if (val === 'comfortable' || val === 'compact') {
            setDensity(val as TableDensity);
          }
        }}
        items={[
          {
            value: 'compact',
            label: isIconOnly ? (
              <span title="نمای فشرده حسابداری (Alt+D)" className="inline-flex items-center justify-center">
                <Rows4 className="w-3.5 h-3.5" />
              </span>
            ) : (
              <span dir="rtl" className="inline-flex items-center gap-1 text-[11px] font-semibold">
                <Rows4 className="w-3 h-3 shrink-0" />
                <span>فشرده</span>
              </span>
            ),
          },
          {
            value: 'comfortable',
            label: isIconOnly ? (
              <span title="نمای راحت استاندارد جداول (Alt+D)" className="inline-flex items-center justify-center">
                <Rows3 className="w-3.5 h-3.5" />
              </span>
            ) : (
              <span dir="rtl" className="inline-flex items-center gap-1 text-[11px] font-semibold">
                <Rows3 className="w-3 h-3 shrink-0" />
                <span>راحت</span>
              </span>
            ),
          },
        ]}
      />

      {showVolumeAdaptiveToggle && (
        <Button
          type="button"
          size="sm"
          variant={volumeAdaptive ? 'filled' : 'glass'}
          icon={<Sparkles />}
          onClick={() => setVolumeAdaptive(!volumeAdaptive)}
          aria-pressed={volumeAdaptive}
          title={
            volumeAdaptive
              ? 'تنظیم هوشمند تراکم بر اساس حجم داده فعال است (در جداول بالای ۲۰ ردیف، فاصله و اندازه فونت بهینه می‌شود)'
              : 'تنظیم هوشمند تراکم بر اساس حجم داده غیرفعال است'
          }
        >
          تطبیق حجم
        </Button>
      )}

      {isHighVolumeAutoTightened && typeof rowCount === 'number' && !showVolumeAdaptiveToggle && (
        <span
          title={`به‌دلیل حجم بالای داده (${toPersianDigits(rowCount)} ردیف)، فاصله و فونت جدول به‌صورت خودکار بهینه شده است.`}
          className="hidden lg:inline-flex items-center text-[10.5px] text-slate-500 dark:text-slate-400 whitespace-nowrap font-code tabular-nums"
        >
          · {toPersianDigits(rowCount)} ردیف (پرحجم)
        </span>
      )}
    </div>
  );
};
