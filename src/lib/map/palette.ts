/**
 * Canvas colors for the map, globe and effects. DOM colors live as CSS
 * variables in src/app.css; both come from the quiz prototype.
 */
import { COUNTRIES, COUNTRY_BY_ID } from '#lib/countries.ts';
import { colorNeighbors, shiftHex, TONE_STEPS } from './tones.ts';

export type ThemeName = 'light' | 'dark';

/**
 * Greenland and Antarctica, painted as ice (`palette.ice`) instead of land.
 * Both are territories, so they are never marked or hovered.
 */
export const ICE_SHEETS: readonly number[] = ['GRL', 'ATA'].flatMap((id) => {
  const country = COUNTRY_BY_ID.get(id);
  return country ? [country.index] : [];
});

export interface MapPalette {
  ink: string;
  muted: string;
  ocean: string;
  land: string;
  /** Greenland and Antarctica (see ICE_SHEETS). */
  ice: string;
  /** How far (OKLCH lightness, 0 to 1) blank countries step lighter or darker than their neighbors; 0 for one flat land color. */
  landShade: number;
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
  /** Learn: how well a country is known (weak, getting there, solid), and land outside the region in view. */
  weakFill: string;
  fair: string;
  fairFill: string;
  solidFill: string;
  mutedFill: string;
  /** Learn: territories, and land far from the continent in view. */
  faintFill: string;
  /** Learn: the soft outline of land outside the region being learned. */
  quietLine: string;
}

export const PALETTES: Record<ThemeName, MapPalette> = {
  light: {
    ink: '#0f172a',
    muted: '#94a3b8',
    ocean: '#f4f5f6',
    land: '#ffffff',
    ice: '#ffffff',
    landShade: 0,
    coast: '#475569',
    edge: '#b6c2d1',
    grid: '#e9ebef',
    border: '#6b7a91',
    hover: 'rgba(15,23,42,.13)',
    correct: '#15803d',
    wrong: '#dc2626',
    correctFill: 'rgba(22,163,74,.48)',
    wrongFill: 'rgba(220,38,38,.45)',
    target: '#0284c7',
    targetFill: 'rgba(2,132,199,.34)',
    labelBox: '#ffffff',
    weakFill: '#f0a8a8',
    fair: '#ca8a04',
    fairFill: '#f2dc8e',
    solidFill: '#9ccfae',
    mutedFill: '#e3e5e9',
    faintFill: '#edeff2',
    quietLine: '#cdd2da',
  },
  dark: {
    ink: '#eef1f7',
    muted: '#6f7d99',
    ocean: '#1e283c',
    land: '#2a4050',
    ice: '#435671',
    landShade: 0.004,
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
    weakFill: '#8f424c',
    fair: '#facc15',
    fairFill: '#8c7a33',
    solidFill: '#2f7a53',
    mutedFill: '#273249',
    faintFill: '#222c40',
    quietLine: '#39465f',
  },
};

/**
 * How a country is marked: answers and the country asked about (quiz and
 * Learn), and in Learn how well each is known, or that it is out of view.
 */
export type Mark = 'correct' | 'wrong' | 'target' | 'weak' | 'fair' | 'solid' | 'muted' | 'faint';

export function markFill(palette: MapPalette, mark: Mark): string {
  switch (mark) {
    case 'correct':
      return palette.correctFill;
    case 'wrong':
      return palette.wrongFill;
    case 'target':
      return palette.targetFill;
    case 'weak':
      return palette.weakFill;
    case 'fair':
      return palette.fairFill;
    case 'solid':
      return palette.solidFill;
    case 'muted':
      return palette.mutedFill;
    case 'faint':
      return palette.faintFill;
  }
}

/** Solid color for a marked dot (tiny countries and island panels). */
export function markDot(palette: MapPalette, mark: Mark): string {
  switch (mark) {
    case 'correct':
    case 'solid':
      return palette.correct;
    case 'wrong':
    case 'weak':
      return palette.wrong;
    case 'target':
      return palette.target;
    case 'fair':
      return palette.fair;
    case 'muted':
    case 'faint':
      return palette.muted;
  }
}

/* ---------- land tones ---------- */

/** Each country's tone (see colorNeighbors). */
const TONE_OF = colorNeighbors(COUNTRIES.map((c) => c.neighbors.flatMap((id) => COUNTRY_BY_ID.get(id)?.index ?? [])));

export interface LandTone {
  color: string;
  indexes: number[];
}

const toneCache = new Map<string, LandTone[]>();

/** The blank land, grouped by tone, to paint over the flat land color. Empty when `landShade` is 0. Ice sheets are left out. */
export function landTones(palette: MapPalette): LandTone[] {
  if (!palette.landShade) return [];
  const key = `${palette.land} ${palette.landShade}`;
  let tones = toneCache.get(key);
  if (!tones) {
    tones = TONE_STEPS.map((step) => ({ color: shiftHex(palette.land, step * palette.landShade), indexes: [] as number[] }));
    TONE_OF.forEach((tone, index) => {
      if (!ICE_SHEETS.includes(index)) tones![tone].indexes.push(index);
    });
    toneCache.set(key, tones);
  }
  return tones;
}

/** One country's blank land color. */
export function landColor(palette: MapPalette, index: number): string {
  if (!palette.landShade || ICE_SHEETS.includes(index)) return palette.land;
  return landTones(palette)[TONE_OF[index]]?.color ?? palette.land;
}
