/**
 * Faint per-country shading: each country steps a little lighter or darker
 * than its neighbors. Shared by the quiz map (palette.ts), the home page
 * globe and the map build script, so it imports nothing.
 */

/** Lightness steps, as fractions of the shade amount; neighbors never share one. */
export const TONE_STEPS = [1, -1, 0.5, -0.5, 0, 0.75, -0.75];

/**
 * Each country's tone (an index into TONE_STEPS): a greedy coloring of the
 * neighbor graph, busiest countries first, so bordering countries differ.
 */
export function colorNeighbors(neighbors: readonly (readonly number[])[]): number[] {
  const tones = new Array<number>(neighbors.length).fill(-1);
  const order = neighbors.map((_, i) => i).sort((a, b) => neighbors[b].length - neighbors[a].length || a - b);
  for (const i of order) {
    const taken = new Set(neighbors[i].map((j) => tones[j]));
    let tone = 0;
    while (taken.has(tone)) tone++;
    tones[i] = Math.min(tone, TONE_STEPS.length - 1);
  }
  return tones;
}

export type Rgb = [number, number, number];

/** Shift a color's OKLab lightness by `delta` (0 to 1 scale), keeping its hue. Channels 0 to 255. */
export function shiftRgb([r8, g8, b8]: Rgb, delta: number): Rgb {
  if (!delta) return [r8, g8, b8];
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const r = lin(r8), g = lin(g8), b = lin(b8);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = Math.min(1, Math.max(0, 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s + delta));
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const l2 = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m2 = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s2 = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const out = (v: number) => Math.round(Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)) * 255);
  return [
    out(4.0767416621 * l2 - 3.3077115913 * m2 + 0.2309699292 * s2),
    out(-1.2684380046 * l2 + 2.6097574011 * m2 - 0.3413193965 * s2),
    out(-0.0041960863 * l2 - 0.7034186147 * m2 + 1.707614701 * s2),
  ];
}

/** shiftRgb for a #rrggbb color. */
export function shiftHex(hex: string, delta: number): string {
  const n = parseInt(hex.slice(1), 16);
  const rgb = shiftRgb([(n >> 16) & 255, (n >> 8) & 255, n & 255], delta);
  return '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');
}
