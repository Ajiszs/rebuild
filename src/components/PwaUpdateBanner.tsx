import React from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

export const PwaUpdateBanner: React.FC = () => {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  return (
    <div className="mx-auto max-w-md px-4 pt-2">
      <div className="flex items-center justify-between gap-3 rounded-[8px] border border-[#5A88B8]/60 bg-[#223E5B] px-3.5 py-2">
        <span className="font-mono text-[11px] text-[#EDEDED]">
          [UPDATE] Versi baru REBUILD tersedia.
        </span>
        <button
          type="button"
          onClick={() => updateServiceWorker(true)}
          className="shrink-0 rounded-[6px] border border-[#EDEDED]/30 bg-[#0A0A0A]/40 px-2.5 py-1 font-mono text-[11px] text-[#EDEDED]"
        >
          Muat ulang
        </button>
      </div>
    </div>
  );
};
