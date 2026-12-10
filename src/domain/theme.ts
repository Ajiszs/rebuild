export type ThemeMode = 'dark' | 'light';

export type AccentId = 'orange' | 'blue' | 'emerald' | 'violet' | 'crimson';

export interface AccentOption {
  id: AccentId;
  name: string;
  hex: string;
  hoverHex: string;
  softDark: string;
  softLight: string;
}

export const ACCENT_OPTIONS: AccentOption[] = [
  {
    id: 'orange',
    name: 'Oranye',
    hex: '#F96706',
    hoverHex: '#E05A00',
    softDark: 'rgba(249, 103, 6, 0.16)',
    softLight: 'rgba(249, 103, 6, 0.12)',
  },
  {
    id: 'blue',
    name: 'Biru',
    hex: '#2563EB',
    hoverHex: '#1D4ED8',
    softDark: 'rgba(37, 99, 235, 0.18)',
    softLight: 'rgba(37, 99, 235, 0.12)',
  },
  {
    id: 'emerald',
    name: 'Hijau',
    hex: '#10B981',
    hoverHex: '#059669',
    softDark: 'rgba(16, 185, 129, 0.16)',
    softLight: 'rgba(16, 185, 129, 0.12)',
  },
  {
    id: 'violet',
    name: 'Ungu',
    hex: '#8B5CF6',
    hoverHex: '#7C3AED',
    softDark: 'rgba(139, 92, 246, 0.18)',
    softLight: 'rgba(139, 92, 246, 0.12)',
  },
  {
    id: 'crimson',
    name: 'Merah',
    hex: '#F43F5E',
    hoverHex: '#E11D48',
    softDark: 'rgba(244, 63, 94, 0.16)',
    softLight: 'rgba(244, 63, 94, 0.12)',
  },
];

const THEME_STORAGE_KEY = 'rebuild_theme_mode';
const ACCENT_STORAGE_KEY = 'rebuild_accent_id';

export function loadThemeMode(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore
  }
  return 'dark';
}

export function loadAccentId(): AccentId {
  try {
    const saved = localStorage.getItem(ACCENT_STORAGE_KEY) as AccentId | null;
    if (saved && ACCENT_OPTIONS.some((a) => a.id === saved)) return saved;
  } catch {
    // ignore
  }
  return 'orange';
}

export function applyThemeToDocument(mode: ThemeMode, accentId: AccentId) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const accent = ACCENT_OPTIONS.find((a) => a.id === accentId) ?? ACCENT_OPTIONS[0];

  root.dataset.theme = mode;
  root.classList.toggle('dark', mode === 'dark');

  root.style.setProperty('--accent', accent.hex);
  root.style.setProperty('--accent-hover', accent.hoverHex);
  root.style.setProperty('--accent-soft', mode === 'dark' ? accent.softDark : accent.softLight);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', mode === 'dark' ? '#111216' : '#16171B');
  }

  try {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
    localStorage.setItem(ACCENT_STORAGE_KEY, accentId);
  } catch {
    // ignore
  }
}
