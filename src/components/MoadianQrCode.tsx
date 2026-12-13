import React from 'react';

interface MoadianQrCodeProps {
  value: string;
  size?: number;
  className?: string;
}

/**
 * The application does not currently generate an authority-valid Moadian QR code.
 * Never render a pseudo-random matrix as a scannable tax QR: it could mislead
 * users or recipients of printed invoices.
 */
export const MoadianQrCode: React.FC<MoadianQrCodeProps> = ({
  value,
  size = 84,
  className = '',
}) => {
  const displaySize = Math.max(64, Math.min(size, 180));

  return (
    <div
      role="note"
      aria-label="رمزینه معتبر سامانه مودیان تولید نشده است"
      title="برای تولید رمزینه معتبر، اتصال و پاسخ معتبر سامانه مودیان لازم است."
      className={`flex flex-col items-center justify-center gap-1 rounded border border-dashed border-amber-400 bg-amber-50 px-1.5 py-2 text-center text-amber-900 ${className}`}
      style={{ width: displaySize, minHeight: displaySize }}
    >
      <span className="text-[9px] font-bold leading-tight">QR رسمی</span>
      <span className="text-[8px] leading-tight">تولید نشده</span>
      <span className="sr-only">{value}</span>
    </div>
  );
};
