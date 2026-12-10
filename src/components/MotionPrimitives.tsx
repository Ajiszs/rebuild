import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, type PanInfo } from 'framer-motion';

/**
 * Native-feeling iOS draggable spring bottom sheet in REBUILD Monochrome-Navy aesthetic.
 */
export const SpringSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > 90 || info.velocity.y > 450) {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="sheet-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#0A0A0A]/78 backdrop-blur-[3px]"
          onClick={onClose}
        >
          <motion.div
            key="sheet-panel"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 36, mass: 0.9 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.45 }}
            onDragEnd={handleDragEnd}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-t-[18px] border-t border-x border-[#262626] bg-[#121212] px-4 pt-2.5"
            style={{ paddingBottom: 'calc(24px + var(--safe-bottom))' }}
          >
            {/* iOS Drag Handle */}
            <div className="mx-auto mb-3 h-[4px] w-10 rounded-full bg-[#36363C] cursor-grab active:cursor-grabbing" />
            {title && (
              <div className="mb-3.5 flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#5A88B8]">
                  {title}
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full bg-[#1A1A1D] px-2.5 py-1 font-mono text-[11px] text-[#A1A1A1] active:text-[#EDEDED]"
                >
                  TUTUP
                </button>
              </div>
            )}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/**
 * Crisp circular progress ring (Jepran polish, REBUILD Monochrome-Navy palette).
 */
export const ProgressRing: React.FC<{
  percent: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  sublabel?: string;
  accent?: string;
}> = ({
  percent,
  size = 76,
  strokeWidth = 6,
  label,
  sublabel,
  accent = '#5A88B8',
}) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const dashOffset = c - (clamped / 100) * c;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#1E1E22"
          strokeWidth={strokeWidth}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={accent}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={false}
          animate={{ strokeDashoffset: dashOffset }}
          transition={{ type: 'spring', stiffness: 120, damping: 20 }}
        />
      </svg>
      {(label || sublabel) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-tight">
          {label && (
            <span className="font-mono-num text-[14px] font-semibold text-[#EDEDED]">
              {label}
            </span>
          )}
          {sublabel && (
            <span className="font-mono text-[9px] text-[#6B6B6B] uppercase tracking-wider">
              {sublabel}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

/**
 * Smooth numeric count interpolation (tabular-nums).
 */
export const AnimatedNumber: React.FC<{
  value: number;
  decimals?: number;
  className?: string;
  suffix?: string;
}> = ({ value, decimals = 0, className = '', suffix = '' }) => {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const start = prevRef.current;
    const end = value;
    if (start === end) return;
    const duration = 260;
    const startTime = performance.now();
    let raf = 0;

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(start + (end - start) * eased);
      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        prevRef.current = end;
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return (
    <span className={`font-mono-num ${className}`}>
      {display.toFixed(decimals)}
      {suffix}
    </span>
  );
};
