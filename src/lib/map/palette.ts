/**
 * Canvas colors for the map, globe and effects. DOM colors live as CSS
 * variables in src/app.css; both come from the quiz prototype.
 */
import { COUNTRIES, COUNTRY_BY_ID } from '#lib/countries.ts';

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

/** Lightness steps, as fractions of `landShade`; neighbors never share one. */
const TONE_STEPS = [1, -1, 0.5, -0.5, 0, 0.75, -0.75];

/**
 * Each country's tone: a greedy coloring of the neighbor graph, busiest
 * countries first, so bordering countries always differ.
 */
const TONE_OF: readonly number[] = (() => {
  const tones = new Array<number>(COUNTRIES.length).fill(-1);
  const order = [...COUNTRIES].sort((a, b) => b.neighbors.length - a.neighbors.length || a.index - b.index);
  for (const country of order) {
    const taken = new Set(country.neighbors.map((id) => tones[COUNTRY_BY_ID.get(id)?.index ?? -1]));
    let tone = 0;
    while (taken.has(tone)) tone++;
    tones[country.index] = Math.min(tone, TONE_STEPS.length - 1);
  }
  return tones;
})();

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
    tones = TONE_STEPS.map((step) => ({ color: shiftLightness(palette.land, step * palette.landShade), indexes: [] as number[] }));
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

/** Shift a hex color's OKLab lightness by `delta`, keeping its hue. */
function shiftLightness(hex: string, delta: number): string {
  const n = parseInt(hex.slice(1), 16);
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const r = lin((n >> 16) & 255), g = lin((n >> 8) & 255), b = lin(n & 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  let L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  L = Math.min(1, Math.max(0, L + delta));
  const l2 = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m2 = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s2 = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const out = (v: number) => {
    v = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
    return Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0');
  };
  return '#' + out(4.0767416621 * l2 - 3.3077115913 * m2 + 0.2309699292 * s2) + out(-1.2684380046 * l2 + 2.6097574011 * m2 - 0.3413193965 * s2) + out(-0.0041960863 * l2 - 0.7034186147 * m2 + 1.707614701 * s2);
}
