import React from 'react';
import type { ToastMessage } from '../hooks/useRebuildData';

export const SystemToast: React.FC<{
  toast: ToastMessage | null;
  onDismiss: () => void;
}> = ({ toast, onDismiss }) => {
  if (!toast) return null;

  return (
    <div
      className="fixed left-4 right-4 z-50 mx-auto max-w-md animate-toast pointer-events-auto"
      style={{ bottom: 'calc(78px + var(--safe-bottom))' }}
    >
      <div className="flex items-center justify-between gap-3 rounded-[10px] border border-[#303036] bg-[#141416]/95 backdrop-blur-md px-3.5 py-2.5">
        <div className="min-w-0 font-mono text-[11.5px] leading-snug text-[#EDEDED] truncate">
          <span className="text-[#5A88B8] font-semibold mr-1.5">[{toast.tag}]</span>
          <span>{toast.text}</span>
        </div>
        {toast.undo ? (
          <button
            type="button"
            onClick={async () => {
              const fn = toast.undo;
              onDismiss();
              if (fn) await fn();
            }}
            className="shrink-0 rounded-[6px] border border-[#5A88B8]/50 bg-[#223E5B] px-2.5 py-1 font-mono text-[11px] font-medium text-[#EDEDED] active:opacity-80"
          >
            UNDO
          </button>
        ) : (
          <button
            type="button"
            onClick={onDismiss}
            className="shrink-0 font-mono text-[13px] text-[#6B6B6B] px-1"
            aria-label="Tutup notifikasi"
          >
            ×
          </button>
        )}
      </div>
    </div>
  );
};

export const LevelUpOverlay: React.FC<{
  level: number | null;
  onDismiss: () => void;
}> = ({ level, onDismiss }) => {
  if (level === null) return null;

  return (
    <div
      onClick={onDismiss}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Escape' && onDismiss()}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#0A0A0A]/90 backdrop-blur-sm px-6 animate-levelup"
    >
      <div className="w-full max-w-xs rounded-[12px] border border-[#5A88B8]/70 bg-[#223E5B] p-7 text-center">
        <div className="font-mono text-[11px] tracking-[0.2em] text-[#EDEDED]/80">
          [LEVEL UP]
        </div>
        <div className="mt-2 font-mono-num text-[44px] font-bold tracking-tight text-[#EDEDED] leading-none">
          LV {level}
        </div>
        <div className="mx-auto my-4 flex justify-center gap-1">
          {Array.from({ length: 8 }).map((_, i) => (
            <span key={i} className="h-[4px] w-4 rounded-[1px] bg-[#5A88B8]" />
          ))}
        </div>
        <div className="text-[13px] text-[#EDEDED]/90">
          Konsistensi tercatat. Lanjut jalan.
        </div>
        <div className="mt-4 font-mono text-[10px] tracking-widest text-[#EDEDED]/55">
          TAP UNTUK LANJUT
        </div>
      </div>
    </div>
  );
};
