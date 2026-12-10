import React from 'react';
import { Award, CheckCircle2, X } from 'lucide-react';
import type { ToastMessage } from '../hooks/useRebuildData';

export const SystemToast: React.FC<{
  toast: ToastMessage | null;
  onDismiss: () => void;
}> = ({ toast, onDismiss }) => {
  if (!toast) return null;

  return (
    <div
      className="fixed left-4 right-4 z-50 mx-auto max-w-md animate-toast pointer-events-auto"
      style={{ bottom: 'calc(84px + var(--safe-bottom))' }}
    >
      <div
        className="flex items-center justify-between gap-3 rounded-[18px] px-4 py-3 shadow-xl"
        style={{
          backgroundColor: 'var(--header-bg)',
          color: '#FFFFFF',
          border: '1px solid rgba(255,255,255,0.08)',
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px]"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <CheckCircle2 className="h-4 w-4 text-white" />
          </div>
          <div className="min-w-0 text-[13px] font-semibold leading-snug text-white truncate">
            {toast.text}
          </div>
        </div>

        {toast.undo ? (
          <button
            type="button"
            onClick={async () => {
              const fn = toast.undo;
              onDismiss();
              if (fn) await fn();
            }}
            className="shrink-0 rounded-[10px] px-3 py-1.5 text-[12px] font-bold text-white active:opacity-80"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            Urungkan
          </button>
        ) : (
          <button
            type="button"
            onClick={onDismiss}
            className="shrink-0 p-1 text-white/60 active:text-white"
            aria-label="Tutup notifikasi"
          >
            <X className="h-4 w-4" />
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
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-sm px-6"
    >
      <div
        className="w-full max-w-xs rounded-[28px] p-7 text-center text-white shadow-2xl"
        style={{ backgroundColor: 'var(--accent)' }}
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[18px] bg-white/20">
          <Award className="h-8 w-8 text-white" />
        </div>
        <div className="mt-4 text-[12px] font-bold uppercase tracking-[0.16em] text-white/85">
          Naik Level!
        </div>
        <div className="mt-1 text-[48px] font-extrabold tracking-tight leading-none tabular">
          Level {level}
        </div>
        <div className="mt-3 text-[14px] font-medium text-white/90">
          Konsistensi kamu makin solid. Terus gas!
        </div>
        <div className="mt-5 inline-block rounded-full bg-white/20 px-4 py-1.5 text-[12px] font-bold text-white">
          Tap untuk lanjut
        </div>
      </div>
    </div>
  );
};
