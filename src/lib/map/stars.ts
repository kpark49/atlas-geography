/**
 * The real night sky behind the quiz map in dark mode: the ~5,000 stars of the
 * Yale Bright Star Catalog that the eye can see, at their true positions,
 * brightness and color (built by scripts/build-stars.ts).
 *
 * The flat map shows a fixed patch of the winter sky around Orion. The globe
 * (globe.ts) puts the whole sky on a sphere that turns with the Earth, so
 * Polaris stays above the North Pole.
 */
import starsUrl from '#data/generated/stars.json?url';

/** Flat array of [right ascension°, declination°, magnitude, B−V] per star, brightest first. */
export type StarData = Float32Array;
export const STAR_STRIDE = 4;

export async function loadStars(): Promise<StarData> {
  const response = await fetch(starsUrl);
  if (!response.ok) throw new Error('Could not load the stars');
  return new Float32Array((await response.json()) as number[]);
}

/**
 * The sky is fixed to the Earth at one moment, as if it had stopped turning:
 * a star at right ascension `ra` sits over longitude `ra - SIDEREAL_ANGLE`.
 * This angle puts Orion behind the globe at its opening view, which faces the Atlantic.
 */
export const SIDEREAL_ANGLE = -77;

export interface StarLook {
  /** Diameter in CSS pixels. */
  size: number;
  /** 0 to 1. */
  alpha: number;
  r: number;
  g: number;
  b: number;
}

/** Star color by B−V index, from blue-white hot stars to orange cool ones. */
const COLOR_STOPS: [number, [number, number, number]][] = [
  [-0.4, [155, 176, 255]],
  [0, [202, 216, 255]],
  [0.4, [248, 247, 255]],
  [0.8, [255, 238, 214]],
  [1.2, [255, 214, 165]],
  [1.8, [255, 187, 123]],
];
/** How much of the true color shows; the rest is white, so the tints stay quiet. */
const SATURATION = 0.7;

function starColor(bv: number): [number, number, number] {
  const last = COLOR_STOPS.length - 1;
  if (bv <= COLOR_STOPS[0][0]) return COLOR_STOPS[0][1];
  if (bv >= COLOR_STOPS[last][0]) return COLOR_STOPS[last][1];
  const i = COLOR_STOPS.findIndex(([at]) => at > bv);
  const [a, ca] = COLOR_STOPS[i - 1];
  const [b, cb] = COLOR_STOPS[i];
  const t = (bv - a) / (b - a);
  return [0, 1, 2].map((k) => ca[k] + (cb[k] - ca[k]) * t) as [number, number, number];
}

/**
 * How a star of magnitude `mag` and color `bv` is drawn. Brightness falls off
 * more gently than in the real sky (where each magnitude is 2.5× dimmer), so
 * the faint stars still read as a field while the bright ones stand out.
 */
export function starLook(mag: number, bv: number): StarLook {
  const [r, g, b] = starColor(bv).map((c) => Math.round(255 + (c - 255) * SATURATION));
  return {
    size: Math.min(4, Math.max(1, 3.3 - 0.4 * mag)),
    alpha: Math.min(0.95, Math.max(0.22, 0.9 - 0.12 * mag)),
    r,
    g,
    b,
  };
}

/** Where the flat map's sky is centered: Orion, with Taurus, Gemini and Sirius around it. */
const SKY_CENTER = { ra: 88, dec: 2 };
/** Angle from the sky's center to the screen's corner. */
const SKY_HALF_DIAGONAL = 62;
const DEG = Math.PI / 180;

/**
 * Paint the flat map's sky into `canvas`, sized to `width` × `height` CSS
 * pixels: a stereographic view looking up at Orion, east to the left as on a sky chart.
 */
export function paintSky(canvas: HTMLCanvasElement, stars: StarData, width: number, height: number, dpr: number): void {
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const c = canvas.getContext('2d');
  if (!c) return;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const scale = Math.hypot(width, height) / 2 / (2 * Math.tan((SKY_HALF_DIAGONAL / 2) * DEG));
  const ra0 = SKY_CENTER.ra * DEG;
  const sin0 = Math.sin(SKY_CENTER.dec * DEG);
  const cos0 = Math.cos(SKY_CENTER.dec * DEG);
  // Faintest first, so bright stars are drawn over the faint ones around them.
  for (let i = stars.length - STAR_STRIDE; i >= 0; i -= STAR_STRIDE) {
    const dra = stars[i] * DEG - ra0;
    const dec = stars[i + 1] * DEG;
    const cosC = sin0 * Math.sin(dec) + cos0 * Math.cos(dec) * Math.cos(dra);
    if (cosC < 0.2) continue; // Far outside the view.
    const k = 2 / (1 + cosC);
    const x = width / 2 - scale * k * Math.cos(dec) * Math.sin(dra);
    const y = height / 2 - scale * k * (cos0 * Math.sin(dec) - sin0 * Math.cos(dec) * Math.cos(dra));
    if (x < -4 || y < -4 || x > width + 4 || y > height + 4) continue;
    const look = starLook(stars[i + 2], stars[i + 3]);
    c.fillStyle = `rgba(${look.r},${look.g},${look.b},${look.alpha})`;
    c.beginPath();
    c.arc(x, y, look.size / 2, 0, Math.PI * 2);
    c.fill();
  }
}
