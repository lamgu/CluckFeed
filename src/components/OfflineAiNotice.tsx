import React from 'react';

interface OfflineAiNoticeProps {
  compact?: boolean;
  message?: string;
  className?: string;
}

/**
 * Komponen Banner / Badge peringatan ketika perangkat offline dan fitur AI tidak dapat diakses
 */
export const OfflineAiNotice: React.FC<OfflineAiNoticeProps> = ({
  compact = false,
  message = 'Offline: tidak dapat menggunakan fitur AI',
  className = ''
}) => {
  if (compact) {
    return (
      <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold shadow-2xs ${className}`}>
        <span className="material-symbols-outlined text-[13px] text-amber-700">wifi_off</span>
        <span>{message}</span>
      </div>
    );
  }

  return (
    <div className={`px-3.5 py-2.5 rounded-[16px] bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-300 text-amber-950 flex items-center justify-between gap-3 shadow-2xs ${className}`}>
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-full bg-amber-200/80 text-amber-900 flex items-center justify-center shrink-0">
          <span className="material-symbols-outlined text-[18px]">wifi_off</span>
        </div>
        <div className="flex flex-col min-w-0">
          <strong className="text-[12px] font-extrabold text-amber-950 truncate">
            {message}
          </strong>
          <span className="text-[10px] text-amber-800 leading-tight">
            Perangkat sedang tidak terhubung ke internet. Sambungkan koneksi internet untuk mengaktifkan kembali fitur AI.
          </span>
        </div>
      </div>
      <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200/70 text-amber-900 uppercase tracking-wider">
        Mode Offline
      </span>
    </div>
  );
};

