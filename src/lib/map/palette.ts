/**
 * Canvas colors for the map, globe and effects. DOM colors live as CSS
 * variables in src/app.css; both come from the quiz prototype.
 */
export type ThemeName = 'light' | 'dark';

export interface MapPalette {
  ink: string;
  muted: string;
  ocean: string;
  land: string;
  coast: string;
  edge: string;
  grid: string;
  border: string;
  hover: string;
  correct: string;
  wrong: string;
  correctFill: string;
  wrongFill: string;
  /** The country to name in Type the name: the sky-blue accent. */
  target: string;
  targetFill: string;
  labelBox: string;
}

export const PALETTES: Record<ThemeName, MapPalette> = {
  light: {
    ink: '#0f172a',
    muted: '#94a3b8',
    ocean: '#f4f5f6',
    land: '#ffffff',
    coast: '#475569',
    edge: '#b6c2d1',
    grid: '#e9ebef',
    border: '#8696ac',
    hover: 'rgba(15,23,42,.13)',
    correct: '#15803d',
    wrong: '#dc2626',
    correctFill: 'rgba(22,163,74,.48)',
    wrongFill: 'rgba(220,38,38,.45)',
    target: '#0284c7',
    targetFill: 'rgba(2,132,199,.5)',
    labelBox: '#ffffff',
  },
  dark: {
    ink: '#eef1f7',
    muted: '#6f7d99',
    ocean: '#1e283c',
    land: '#313d55',
    coast: '#adb9ce',
    edge: '#5a6a8c',
    grid: '#263149',
    border: '#8492ae',
    hover: 'rgba(255,255,255,.14)',
    correct: '#4ade80',
    wrong: '#f87171',
    correctFill: 'rgba(74,222,128,.50)',
    wrongFill: 'rgba(248,113,113,.55)',
    target: '#4cc3fa',
    targetFill: 'rgba(76,195,250,.55)',
    labelBox: '#222c41',
  },
};

/** How a country is marked during a round. */
export type Mark = 'correct' | 'wrong' | 'target';

export function markFill(palette: MapPalette, mark: Mark): string {
  return mark === 'correct' ? palette.correctFill : mark === 'wrong' ? palette.wrongFill : palette.targetFill;
}

/** Solid color for a marked dot (tiny countries and island panels). */
export function markDot(palette: MapPalette, mark: Mark): string {
  return mark === 'correct' ? palette.correct : mark === 'wrong' ? palette.wrong : palette.target;
}
