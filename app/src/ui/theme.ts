import { Platform } from 'react-native';

export const colors = {
  bg: '#070b18',
  bgSoft: '#0c1226',
  panel: 'rgba(12, 18, 38, 0.92)',
  panelSolid: '#0f1630',
  panelBorder: 'rgba(130, 150, 255, 0.16)',
  panelHighlight: 'rgba(255, 255, 255, 0.06)',
  text: '#eef2ff',
  textDim: '#9aa6cf',
  textMute: '#5f6b96',
  accent: '#22d3ee',
  accent2: '#a78bfa',
  gold: '#fbbf24',
  goldDeep: '#d97706',
  danger: '#fb7185',
  success: '#4ade80',
  neutral: '#64748b',
};

/** Barvy, ze kterých si hráč vybírá barvu svého území. */
export const PLAYER_COLORS = [
  '#22d3ee',
  '#a3e635',
  '#f472b6',
  '#fb923c',
  '#a78bfa',
  '#facc15',
  '#34d399',
  '#f87171',
  '#60a5fa',
];

export const radius = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 };

export const font = {
  family: Platform.select({
    web: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    default: undefined,
  }),
  mono: Platform.select({ ios: 'Menlo', android: 'monospace', web: 'ui-monospace, Menlo, monospace' }),
};

export const shadow = Platform.select({
  web: { boxShadow: '0 10px 30px rgba(0,0,0,0.45)' } as object,
  default: {
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
});

/** Rozjasní / ztmaví hex barvu (amount -1..1). */
export function shade(hex: string, amount: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h, 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  const t = amount < 0 ? 0 : 255;
  const p = Math.abs(amount);
  r = Math.round((t - r) * p + r);
  g = Math.round((t - g) * p + g);
  b = Math.round((t - b) * p + b);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

export function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
