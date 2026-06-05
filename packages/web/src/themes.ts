export type AccentTheme = 'classic' | 'ocean' | 'violet' | 'rose' | 'amber' | 'forest';

export const ACCENT_THEME_STORAGE_KEY = 'openclaude.accent';

export const ACCENT_THEMES: AccentTheme[] = ['classic', 'ocean', 'violet', 'rose', 'amber', 'forest'];

export const DEFAULT_ACCENT_THEME: AccentTheme = 'classic';

interface AccentPalette {
  dot: string;
  light: {
    accent: string;
    accentStrong: string;
    accentSoft: string;
  };
  dark: {
    accent: string;
    accentStrong: string;
    accentSoft: string;
  };
}

export const ACCENT_PALETTES: Record<AccentTheme, AccentPalette> = {
  classic: {
    dot: '#22d3ee',
    light: {
      accent: '#286b62',
      accentStrong: '#1d504a',
      accentSoft: 'rgb(40 107 98 / 0.14)',
    },
    dark: {
      accent: '#22d3ee',
      accentStrong: '#a5f3fc',
      accentSoft: 'rgb(34 211 238 / 0.12)',
    },
  },
  ocean: {
    dot: '#3b82f6',
    light: {
      accent: '#1e40af',
      accentStrong: '#1e3a8a',
      accentSoft: 'rgb(30 64 175 / 0.14)',
    },
    dark: {
      accent: '#3b82f6',
      accentStrong: '#93c5fd',
      accentSoft: 'rgb(59 130 246 / 0.12)',
    },
  },
  violet: {
    dot: '#8b5cf6',
    light: {
      accent: '#6d28d9',
      accentStrong: '#5b21b6',
      accentSoft: 'rgb(109 40 217 / 0.14)',
    },
    dark: {
      accent: '#8b5cf6',
      accentStrong: '#c4b5fd',
      accentSoft: 'rgb(139 92 246 / 0.12)',
    },
  },
  rose: {
    dot: '#f43f5e',
    light: {
      accent: '#be123c',
      accentStrong: '#9f1239',
      accentSoft: 'rgb(190 18 60 / 0.14)',
    },
    dark: {
      accent: '#fb7185',
      accentStrong: '#fda4af',
      accentSoft: 'rgb(251 113 133 / 0.12)',
    },
  },
  amber: {
    dot: '#f59e0b',
    light: {
      accent: '#b45309',
      accentStrong: '#92400e',
      accentSoft: 'rgb(180 83 9 / 0.14)',
    },
    dark: {
      accent: '#fbbf24',
      accentStrong: '#fde68a',
      accentSoft: 'rgb(251 191 36 / 0.12)',
    },
  },
  forest: {
    dot: '#22c55e',
    light: {
      accent: '#15803d',
      accentStrong: '#166534',
      accentSoft: 'rgb(21 128 61 / 0.14)',
    },
    dark: {
      accent: '#4ade80',
      accentStrong: '#86efac',
      accentSoft: 'rgb(74 222 128 / 0.12)',
    },
  },
};

export function isAccentTheme(value: string | null | undefined): value is AccentTheme {
  return ACCENT_THEMES.includes(value as AccentTheme);
}
