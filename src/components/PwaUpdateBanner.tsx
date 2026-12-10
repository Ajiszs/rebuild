import React from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

export const PwaUpdateBanner: React.FC = () => {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  return (
    <div className="mx-auto max-w-md px-4 pt-3">
      <div
        className="flex items-center justify-between gap-3 rounded-[16px] px-4 py-2.5 text-white"
        style={{ backgroundColor: 'var(--accent)' }}
      >
        <span className="text-[12.5px] font-bold">Versi baru REBUILD tersedia</span>
        <button
          type="button"
          onClick={() => updateServiceWorker(true)}
          className="shrink-0 rounded-[10px] bg-white/20 px-3 py-1 text-[12px] font-bold text-white active:bg-white/30"
        >
          Muat ulang
        </button>
      </div>
    </div>
  );
};
