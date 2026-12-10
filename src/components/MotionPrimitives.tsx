import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, type PanInfo } from 'framer-motion';
import { X } from 'lucide-react';

/**
 * Smooth iOS-native draggable spring bottom sheet adapting to Dark/Light theme & Accent.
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
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-[3px]"
          onClick={onClose}
        >
          <motion.div
            key="sheet-panel"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34, mass: 0.9 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.45 }}
            onDragEnd={handleDragEnd}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-t-[28px] px-5 pt-3"
            style={{
              backgroundColor: 'var(--surface)',
              borderTop: '1px solid var(--border)',
              paddingBottom: 'calc(24px + var(--safe-bottom))',
            }}
          >
            <div className="mx-auto mb-3.5 h-[4.5px] w-11 rounded-full bg-[var(--border)] cursor-grab active:cursor-grabbing" />
            {title && (
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-[18px] font-extrabold tracking-tight text-[var(--text-1)]">
                  {title}
                </h3>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--text-2)] active:scale-95"
                >
                  <X className="h-4 w-4" />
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

export const ProgressRing: React.FC<{
  percent: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  sublabel?: string;
  accent?: string;
  trackColor?: string;
  textColor?: string;
  subTextColor?: string;
}> = ({
  percent,
  size = 84,
  strokeWidth = 7,
  label,
  sublabel,
  accent = 'var(--accent)',
  trackColor = 'var(--surface-2)',
  textColor = 'var(--text-1)',
  subTextColor = 'var(--text-3)',
}) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const dashOffset = c - (clamped / 100) * c;

  return (
    <div
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={trackColor}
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
            <span
              className="text-[16px] font-extrabold tracking-tight tabular"
              style={{ color: textColor }}
            >
              {label}
            </span>
          )}
          {sublabel && (
            <span
              className="text-[9.5px] font-bold uppercase tracking-wider"
              style={{ color: subTextColor }}
            >
              {sublabel}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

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
    <span className={`tabular ${className}`}>
      {display.toFixed(decimals)}
      {suffix}
    </span>
  );
};
