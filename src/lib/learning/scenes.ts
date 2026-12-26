/**
 * The drawings a written lesson lays over the map: memory words, traced
 * borders, arrows, the Amazon, Chile as a chili pepper, Bolivia's bowl, Machu
 * Picchu, the equator, and small pictures and words beside the map (pictures
 * themselves are in pictures.ts). Everything is in map units, so it moves and zooms with
 * the map. (The Andes in 3D are in #lib/map/terrain.ts.)
 */
import type { MapData } from '#lib/map/mapData.ts';
import type { MapLabel, MapOverlay, Rect } from '#lib/map/flatMap.ts';
import type { MapPalette, ThemeName } from '#lib/map/palette.ts';
import { COUNTRY_BY_ID } from '#lib/countries.ts';
import type { LearnMap } from './learnMap.ts';
import { PICTURE_SIZE, PICTURES } from './pictures.ts';
import { FRENCH_GUIANA, type Drawing, type Side } from './scripts/types.ts';
import { labelOf } from './teaching.ts';

const COLORS = {
  light: { forest: 'rgba(47,125,79,.45)', lit: '#ececec', shade: '#848484', line: '#585858', chili: '#c62f24', chiliDark: '#8f1d17', stem: '#3f7d3a', bowl: '#c98a4b', bowlDark: '#9a632f', bowlInside: '#7a4c22', sky: '#e8f1f6', far: '#b9c9c4', peak: '#7f9a78', peakShade: '#58745a', terrace: '#a9bd86', stone: '#d8d0bf', stoneShade: '#9b917d' },
  dark: { forest: 'rgba(74,170,112,.45)', lit: '#d3d3d3', shade: '#696969', line: '#2b2b2b', chili: '#d6463a', chiliDark: '#972b24', stem: '#6fb35f', bowl: '#c28a52', bowlDark: '#8f6034', bowlInside: '#5f3d20', sky: '#33475f', far: '#4d6470', peak: '#6b8a6c', peakShade: '#45624c', terrace: '#8fa870', stone: '#d2cab9', stoneShade: '#8a816f' },
} as const satisfies Record<ThemeName, Record<string, string>>;

export interface Still {
  overlays: MapOverlay[];
  labels: MapLabel[];
  /** Map area the drawing needs in view, beyond the region. */
  frame?: Rect;
}

export interface Scene {
  /** The drawing this many ms after it appeared. */
  at(age: number): Still;
  /** How long it moves for (ms), before it holds still. */
  length: number;
  /** Fades out by itself after this long (ms); otherwise it stays until the next line. */
  hold?: number;
  frame?: Rect;
}

/* Machu Picchu, drawn in a 120 by 84 box. */
const PICTURE = { width: 120, height: 84 };
const PICTURE_MAP_WIDTH = 42;
const house = (x: number, y: number, w: number) => ({
  wall: `M${x} ${y}h${w}v${w * 0.6}h${-w}Z`,
  gable: `M${x} ${y}l${w * 0.3} ${-w * 0.5}l${w * 0.3} ${w * 0.5}Z M${x + w * 0.6} ${y}h${w * 0.4}v${w * 0.6}h${-w * 0.4}Z`,
});

function machuPicchu(learnMap: LearnMap, peru: Rect, theme: ThemeName, palette: MapPalette): Still {
  const c = COLORS[theme];
  const scale = PICTURE_MAP_WIDTH / PICTURE.width;
  const height = PICTURE.height * scale;
  const [siteX, siteY] = learnMap.landmarks.places.machuPicchu;
  // In the Pacific, left of Peru.
  const x1 = peru.x0 - 7;
  const frame = { x0: x1 - PICTURE_MAP_WIDTH, x1, y0: siteY - height * 0.6, y1: siteY + height * 0.4 };
  const place = new DOMMatrix([scale, 0, 0, scale, frame.x0, frame.y0]);
  const draw = (d: string) => {
    const path = new Path2D();
    path.addPath(new Path2D(d), place);
    return path;
  };
  const houses = [house(24, 61, 11), house(38, 58, 9), house(50, 62, 12), house(66, 59, 9), house(78, 63, 11), house(34, 70, 11), house(60, 72, 12)];
  const card = draw('M0 0H120V84H0Z');
  const spot = new Path2D();
  spot.arc(siteX, siteY, 0.9, 0, Math.PI * 2);
  const leader = new Path2D();
  leader.moveTo(frame.x1, siteY);
  leader.lineTo(siteX, siteY);
  return {
    frame,
    labels: [{ x: (frame.x0 + frame.x1) / 2, y: frame.y1, dy: 12, text: 'Machu Picchu' }],
    overlays: [
      { path: leader, color: palette.ink, width: 1.2 },
      { path: spot, fill: palette.ink },
      { path: card, fill: c.sky },
      { path: draw('M0 44L14 30L26 38L42 22L58 36L88 26L104 36L120 28V84H0Z'), fill: c.far },
      // Huayna Picchu, the steep peak behind the ruins.
      { path: draw('M50 60C58 48 62 26 70 13C73 8 77 9 80 15C87 29 90 47 102 60Z'), fill: c.peak },
      { path: draw('M75 10C77 10 79 12 80 15C87 29 90 47 102 60H82C84 44 79 28 75 10Z'), fill: c.peakShade },
      { path: draw('M0 56C16 50 30 56 46 54C70 52 92 54 120 60V84H0Z'), fill: c.terrace },
      { path: draw('M0 64C8 62 14 63 20 66M0 70C10 68 18 70 26 74M0 77C12 75 22 77 32 81M120 66C110 65 102 67 96 70M120 73C110 72 100 74 90 78'), color: c.peakShade, width: 1 },
      { path: draw(houses.map((h) => h.wall).join('')), fill: c.stone },
      { path: draw(houses.map((h) => h.gable).join('')), fill: c.stoneShade },
      { path: card, color: palette.ink, width: 1 },
    ],
  };
}

/* ---------- movement ---------- */

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
/** Eased progress from 0 to 1 between two moments (ms). */
function between(age: number, from: number, to: number): number {
  const t = clamp01((age - from) / (to - from));
  return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
}
const still = (drawn: Still): Scene => ({ at: () => drawn, length: 0, frame: drawn.frame });

/* ---------- shapes ---------- */

type Point = readonly [number, number];

/** A smooth curve through points (quadratics between midpoints). */
function smooth(path: Path2D, points: readonly Point[]): void {
  points.forEach(([x, y], i) => {
    const next = points[i + 1];
    if (next) path.quadraticCurveTo(x, y, (x + next[0]) / 2, (y + next[1]) / 2);
    else path.lineTo(x, y);
  });
}

/** Diagonal stripes across a box: the sign that French Guiana is not a country. */
export function stripes(box: Rect, gap: number): Path2D {
  const path = new Path2D();
  const height = box.y1 - box.y0;
  for (let x = box.x0 - height; x < box.x1; x += gap) {
    path.moveTo(x, box.y1);
    path.lineTo(x + height, box.y0);
  }
  return path;
}

/** An arrow that grows from one point to another, bowed upward (or to the right) so it clears the names at each end. */
function arrow(from: Point, to: Point, t: number, color: string, bow = 0, unit = 1): MapOverlay[] {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  if (length * t < unit) return [];
  // Square to the line, on whichever side faces up and right.
  let side: Point = [(to[1] - from[1]) / length, -(to[0] - from[0]) / length];
  if (side[0] - side[1] < 0) side = [-side[0], -side[1]];
  const at = (u: number): Point => {
    const out = (4 * bow * u * (1 - u) + (bow && 3)) * unit;
    return [from[0] + (to[0] - from[0]) * u + side[0] * out, from[1] + (to[1] - from[1]) * u + side[1] * out];
  };
  const steps = Array.from({ length: 21 }, (_, i) => at((i / 20) * t));
  const shaft = new Path2D();
  shaft.moveTo(...steps[0]);
  for (const point of steps.slice(1)) shaft.lineTo(...point);
  const [x, y] = steps[20];
  const angle = Math.atan2(y - steps[17][1], x - steps[17][0]);
  const wing = 3.2 * unit;
  const head = new Path2D();
  head.moveTo(x - Math.cos(angle - 0.5) * wing, y - Math.sin(angle - 0.5) * wing);
  head.lineTo(x, y);
  head.lineTo(x - Math.cos(angle + 0.5) * wing, y - Math.sin(angle + 0.5) * wing);
  return [
    { path: shaft, color, width: 3 },
    { path: head, color, width: 3 },
  ];
}

/** Chile's pepper: a long tapering body that swells from the country's width, wrinkled, with a green stem on top. */
function chiliPepper(spine: readonly Point[], age: number, colors: (typeof COLORS)[ThemeName]): MapOverlay[] {
  const grown = between(age, 300, 1400);
  const last = spine.length - 1;
  // Half-widths down the spine: full shoulders, then a taper to a curled tip.
  const half = (i: number) => (0.6 + grown * 0.4) * 4.6 * Math.min(1, 0.72 + i * 0.2) * (1 - (i / last) ** 2.2) + 0.15;
  const side = (sign: 1 | -1, inset = 1): Point[] =>
    spine.map(([x, y], i) => {
      const [ax, ay] = spine[Math.max(0, i - 1)];
      const [bx, by] = spine[Math.min(last, i + 1)];
      const length = Math.hypot(bx - ax, by - ay);
      const w = half(i) * sign * inset;
      return [x + ((by - ay) / length) * w, y - ((bx - ax) / length) * w];
    });
  const right = side(1);
  const left = side(-1);
  const body = new Path2D();
  body.moveTo(...left[0]);
  smooth(body, left);
  smooth(body, [...right].reverse());
  body.closePath();
  const folds = new Path2D();
  for (const inset of [0.45, -0.35]) {
    const line = side(1, inset).slice(0, -2);
    folds.moveTo(...line[0]);
    smooth(folds, line);
  }
  const shine = new Path2D();
  const gleam = side(-1, 0.65).slice(1, 4);
  shine.moveTo(...gleam[0]);
  smooth(shine, gleam);
  const [x, y] = spine[0];
  const stemGrown = between(age, 1200, 1800);
  const stem = new Path2D(`M${x} ${y - 1}C${x} ${y - 5} ${x + 1} ${y - 7} ${x + 4.5} ${y - 9}`);
  const cap = new Path2D(`M${x - 4.4} ${y + 2.6}C${x - 4} ${y - 3} ${x + 4} ${y - 3} ${x + 4.4} ${y + 2.6}L${x + 2} ${y + 1}L${x} ${y + 3.4}L${x - 2} ${y + 1}Z`);
  return [
    { path: body, fill: colors.chili, color: colors.chiliDark, width: 1.2 },
    { path: folds, color: colors.chiliDark, width: 1.4, alpha: 0.6 * grown },
    { path: shine, color: '#ffffff', width: 2, alpha: 0.45 * grown },
    { path: stem, color: colors.stem, width: 5, alpha: stemGrown },
    { path: cap, fill: colors.stem, alpha: stemGrown },
  ];
}

/** A round bowl that drops into place over a country's box. */
function bowl(box: Rect, age: number, colors: (typeof COLORS)[ThemeName]): MapOverlay[] {
  const t = clamp01(age / 800);
  // Falls, then settles with one small bounce.
  const lift = (t < 0.7 ? 1 - (t / 0.7) ** 2 : 0.07 * Math.sin(((t - 0.7) / 0.3) * Math.PI)) * 45;
  const cx = (box.x0 + box.x1) / 2;
  const rx = (box.x1 - box.x0) * 0.62;
  const top = box.y0 + (box.y1 - box.y0) * 0.26 - lift;
  const depth = (box.y1 - box.y0) * 0.64;
  const rim = new Path2D();
  rim.ellipse(cx, top, rx, rx * 0.24, 0, 0, Math.PI * 2);
  // Half a wide ellipse, standing on a small foot.
  const body = new Path2D();
  body.ellipse(cx, top, rx, depth, 0, 0, Math.PI);
  body.closePath();
  const foot = new Path2D(`M${cx - rx * 0.36} ${top + depth * 0.9}L${cx - rx * 0.3} ${top + depth * 1.1}H${cx + rx * 0.3}L${cx + rx * 0.36} ${top + depth * 0.9}Z`);
  const band = new Path2D();
  band.ellipse(cx, top + depth * 0.2, rx, rx * 0.24, 0, 0, Math.PI);
  return [
    { path: foot, fill: colors.bowlDark },
    { path: body, fill: colors.bowl, color: colors.bowlDark, width: 1.5, alpha: 0.94 },
    { path: band, color: colors.bowlDark, width: 3, clip: body },
    { path: rim, fill: colors.bowlInside, color: colors.bowlDark, width: 2.5 },
  ];
}

/* ---------- names ---------- */

/** Countries whose far-off parts pull the map's usual label point away from the part a lesson shows. */
const NAMED_IN_FOCUS = new Set(['FRA', 'RUS']);

/** Where a country's name goes, and where arrows to it point. */
function namePoint(id: string, map: MapData, learnMap: LearnMap): Point {
  const { index } = COUNTRY_BY_ID.get(id)!;
  const focus = learnMap.focus[index];
  return NAMED_IN_FOCUS.has(id) && focus ? [(focus.x0 + focus.x1) / 2, (focus.y0 + focus.y1) / 2] : map.countries[index].label;
}

/** A country's name on the map. */
export function countryLabel(id: string, map: MapData, learnMap: LearnMap): MapLabel {
  const [x, y] = namePoint(id, map, learnMap);
  const side = landSide(id, map);
  return { x, y, text: labelOf(id), ...(side < SMALL ? { halfHeight: side / 2 } : {}) };
}

/** Countries under this size (see `landSide`; Bhutan is just under it) can be hidden by their own names. */
const SMALL = 5;
/** How wide a country's land would be if it were one square, in map units. */
export const landSide = (id: string, map: MapData): number => Math.sqrt(map.countries[COUNTRY_BY_ID.get(id)!.index].area) * (map.width / (2 * Math.PI));

/* ---------- building a drawing ---------- */

export interface SceneTools {
  map: MapData;
  learnMap: LearnMap;
  theme: ThemeName;
  palette: MapPalette;
  /** What the lesson keeps in view, which sets the size of drawings and where the ones beside the map go. */
  view: Rect;
}

/** The height of South America's view (map units), which drawings were first sized for. */
const SIZED_FOR = 203;
/** How much smaller or larger drawings should be in a view, to look the same size on screen. */
function unitOf(view: Rect): number {
  return Math.max(view.y1 - view.y0, (view.x1 - view.x0) / 1.6) / SIZED_FOR;
}
const TINTS = { yellow: '#f2c230', orange: '#ec8a3d', green: '#58a877' } as const;

const EARTH_RADIUS_KM = 6371;
/** "8.5M km²". */
const areaText = (steradians: number) => `${((steradians * EARTH_RADIUS_KM ** 2) / 1e6).toFixed(1)}M km²`;

export function buildScene(drawing: Drawing, { map, learnMap, theme, palette, view }: SceneTools): Scene {
  const c = COLORS[theme];
  const { andes, amazon, equator, places, chile } = learnMap.landmarks;
  const indexOf = (id: string) => COUNTRY_BY_ID.get(id)!.index;
  const level = map.levels[1] ?? map.levels[0];
  const shapeOf = (id: string) => (id === FRENCH_GUIANA ? learnMap.frenchGuiana : level.fills[indexOf(id)]);
  const boxOf = (id: string): Rect => {
    const [x0, y0, x1, y1] = map.countries[indexOf(id)].bbox;
    return learnMap.focus[indexOf(id)] ?? { x0, y0, x1, y1 };
  };
  const unit = unitOf(view);
  /** A place for something `width` by `height` beside the map, level with a country, and the line joining them. */
  const beside = (id: string, width: number, height: number, side?: Side, joinMiddle = false): { box: Rect; leader: MapOverlay[] } => {
    const [x, y] = middleOf(id);
    const left = side ? side === 'left' : x - view.x0 < view.x1 - x;
    const x0 = left ? view.x0 - 7 * unit - width : view.x1 + 7 * unit;
    // Within the view's own height, unless it is taller than that.
    const top = Math.max(view.y0, Math.min(view.y1 - height, y - height / 2));
    const y0 = view.y1 - view.y0 < height ? (view.y0 + view.y1 - height) / 2 : top;
    const box = { x0, x1: x0 + width, y0, y1: y0 + height };
    const line = new Path2D();
    line.moveTo(left ? box.x1 : box.x0, joinMiddle ? (y0 + box.y1) / 2 : Math.max(y0, Math.min(box.y1, y)));
    line.lineTo(x, y);
    const dot = new Path2D();
    dot.arc(x, y, unit, 0, Math.PI * 2);
    return { box, leader: [{ path: line, color: palette.ink, width: 1.2 }, { path: dot, fill: palette.ink }] };
  };
  const middleOf = (id: string): Point => (id === FRENCH_GUIANA ? places.frenchGuiana : namePoint(id, map, learnMap));
  const nameLabel = (id: string, alpha = 1): MapLabel => (id === FRENCH_GUIANA ? { x: middleOf(id)[0], y: middleOf(id)[1], text: 'French Guiana', alpha } : { ...countryLabel(id, map, learnMap), alpha });

  switch (drawing.draw) {
    case 'word': {
      const { big, small, above, at, size, to } = drawing;
      const smallSize = Math.max(5, size * 0.5);
      const labels: MapLabel[] = [{ x: at[0], y: at[1], text: big, size }];
      if (small) labels.push({ x: at[0], y: at[1] + (size + smallSize) * 0.62, text: small, size: smallSize });
      if (above) labels.push({ x: at[0], y: at[1] - (size + smallSize) * 0.6, text: above, size: smallSize });
      const halfWidth = Math.max(big.length * size, (small ?? above ?? '').length * smallSize) * 0.36;
      const overlays: MapOverlay[] = [];
      if (to) {
        const [x, y] = middleOf(to);
        const line = new Path2D();
        line.moveTo(at[0] - halfWidth * Math.sign(at[0] - x), at[1]);
        line.lineTo(x, y);
        const dot = new Path2D();
        dot.arc(x, y, 1, 0, Math.PI * 2);
        overlays.push({ path: line, color: palette.ink, width: 1.2 }, { path: dot, fill: palette.ink });
      }
      return still({ overlays, labels, frame: { x0: at[0] - halfWidth, x1: at[0] + halfWidth, y0: at[1] - size, y1: at[1] + size } });
    }
    case 'trace': {
      const shape = shapeOf(drawing.id);
      const box = boxOf(drawing.id);
      // Longer than any piece's outline, so the line closes on itself by the end.
      const around = 4 * (box.x1 - box.x0 + box.y1 - box.y0);
      return {
        length: 1800,
        at: (age) => ({ labels: [], overlays: [{ path: shape, color: palette.target, width: 3.5, ...(age < 1800 ? { dash: [Math.max(0.01, around * between(age, 0, 1800)), 1e5] } : {}) }] }),
      };
    }
    case 'beside':
      return {
        ...still({ overlays: [{ path: shapeOf(drawing.id), fill: palette.targetFill, color: palette.target, width: 1, alpha: 0.45 }], labels: [nameLabel(drawing.id)] }),
        ...(drawing.stay ? {} : { hold: 3500 }),
      };
    case 'arrow': {
      const from = middleOf(drawing.from);
      const to = middleOf(drawing.to);
      return { length: 1100, at: (age) => ({ labels: [], overlays: arrow(from, to, between(age, 200, 1100), palette.ink, 7, unit) }) };
    }
    case 'sizes':
      return still({
        overlays: [],
        labels: drawing.ids.map((id) => ({ ...nameLabel(id), halfHeight: undefined, text: areaText(map.countries[indexOf(id)].area) })),
      });
    case 'coast': {
      const { ids, seas } = drawing;
      const land = new Path2D();
      for (const id of ids) land.addPath(shapeOf(id));
      return {
        length: 1800,
        at: (age) => ({
          labels: seas.map(({ name, at }) => ({ x: at[0], y: at[1], text: name })),
          // Pulses twice, then rests.
          overlays: [{ path: level.coast, clip: land, color: palette.target, width: age < 1800 ? 8 + 5 * Math.sin((age / 1800) * Math.PI * 3) : 8 }],
        }),
      };
    }
    case 'picture': {
      const width = 54 * unit;
      const scale = width / PICTURE_SIZE.width;
      const { box, leader } = beside(drawing.of, width, PICTURE_SIZE.height * scale, drawing.side);
      const place = new DOMMatrix([scale, 0, 0, scale, box.x0, box.y0]);
      const at = (d: string) => {
        const path = new Path2D();
        path.addPath(new Path2D(d), place);
        return path;
      };
      const card = at(`M0 0H${PICTURE_SIZE.width}V${PICTURE_SIZE.height}H0Z`);
      return still({
        frame: { ...box, y1: box.y1 + 8 * unit },
        labels: [{ x: (box.x0 + box.x1) / 2, y: box.y1, dy: 12, text: drawing.caption }],
        overlays: [
          ...leader,
          ...PICTURES[drawing.name].map(({ d, fill, line, width: lineWidth }) => ({ path: at(d), fill, color: line, width: lineWidth, clip: card })),
          // Softer in the dark theme, so it doesn't glare.
          ...(theme === 'dark' ? [{ path: card, fill: 'rgba(16,22,30,.22)' }] : []),
          { path: card, color: palette.ink, width: 1 },
        ],
      });
    }
    case 'sign': {
      const { big, small, of, side } = drawing;
      // Long words are set smaller, so none pushes the map aside.
      const size = Math.min(13, 100 / big.length) * unit;
      const smallSize = size * 0.55;
      const width = Math.max(big.length * size, (small ?? '').length * smallSize) * 0.74;
      const { box, leader } = beside(of, width, size * 2, side, true);
      const x = (box.x0 + box.x1) / 2;
      const y = (box.y0 + box.y1) / 2;
      const labels: MapLabel[] = [{ x, y, text: big, size }];
      if (small) labels.push({ x, y: y + (size + smallSize) * 0.64, text: small, size: smallSize });
      return still({ overlays: leader, labels, frame: box });
    }
    case 'route': {
      const { ids } = drawing;
      const STEP = 750;
      const length = STEP * (ids.length - 1) + 300;
      return {
        length,
        at: (age) => ({
          labels: ids.map((id, i) => nameLabel(id, between(age, (i - 1) * STEP, i * STEP))),
          overlays: ids.slice(1).flatMap((id, i) => arrow(middleOf(ids[i]), middleOf(id), between(age, i * STEP, (i + 1) * STEP), palette.ink, 4, unit)),
        }),
      };
    }
    case 'tags':
      return still({ overlays: [], labels: Object.entries(drawing.tags).map(([id, text]) => ({ x: middleOf(id)[0], y: middleOf(id)[1], text, size: 13 * unit })) });
    case 'tint':
      return still({
        overlays: drawing.ids.map((id) => ({ path: shapeOf(id), fill: TINTS[drawing.color], color: palette.coast, width: 1, alpha: 0.85 })),
        labels: drawing.unnamed ? [] : drawing.ids.map((id) => nameLabel(id)),
      });
    case 'equator-line': {
      const y = places.equator[1];
      const x0 = view.x0 - 12 * unit;
      const x1 = view.x1 + 12 * unit;
      return {
        length: 1500,
        at: (age) => {
          const line = new Path2D();
          line.moveTo(x0, y);
          line.lineTo(x0 + (x1 - x0) * between(age, 0, 1500), y);
          return { labels: [{ x: x0 + 14 * unit, y, dy: -10, text: 'Equator' }], overlays: [{ path: line, color: palette.target, width: 2.5 }] };
        },
        frame: { x0, x1, y0: Math.min(view.y0, y), y1: Math.max(view.y1, y) },
      };
    }
    case 'mongol-empire': {
      const land = new Path2D();
      for (const fill of level.fills) land.addPath(fill);
      return still({ labels: [], overlays: [{ path: learnMap.landmarks.mongolEmpire, clip: land, fill: TINTS.orange, alpha: 0.45 }] });
    }
    case 'andes':
      return still({
        labels: [{ x: places.andes[0], y: places.andes[1], text: 'Andes Mountains', dx: 60 }],
        overlays: andes.flatMap(({ lit, shade }) => [
          { path: lit, fill: c.lit, color: c.line, width: 0.6 },
          { path: shade, fill: c.shade, color: c.line, width: 0.6 },
        ]),
      });
    case 'amazon':
      return still({ labels: [{ x: places.amazon[0], y: places.amazon[1], text: 'Amazon rainforest' }], overlays: [{ path: amazon, fill: c.forest }] });
    case 'chili':
      return { length: 1800, hold: 5200, at: (age) => ({ labels: [], overlays: chiliPepper(chile, age, c) }) };
    case 'bowl':
      return { length: 800, at: (age) => ({ labels: [], overlays: bowl(boxOf('BOL'), age, c) }) };
    case 'machu-picchu':
      return still(machuPicchu(learnMap, boxOf('PER'), theme, palette));
    case 'equator': {
      const ecuador = shapeOf('ECU');
      const box = boxOf('ECU');
      const x0 = 215;
      const x1 = 395;
      return {
        length: 2600,
        at: (age) => {
          const line = new Path2D();
          line.moveTo(x0, places.equator[1]);
          line.lineTo(x0 + (x1 - x0) * between(age, 0, 1500), places.equator[1]);
          const crossing = between(age, 1300, 1800);
          return {
            labels: [],
            overlays: [
              { path: line, color: palette.target, width: 2.5 },
              // Where it crosses Ecuador.
              { path: equator, clip: ecuador, color: palette.ink, width: 6, alpha: crossing },
              { path: ecuador, color: palette.ink, width: 1.5 + 2.5 * Math.sin(between(age, 1500, 2600) * Math.PI), alpha: crossing },
            ],
          };
        },
        frame: { x0: box.x0 - 30, y0: box.y0, x1: box.x1, y1: box.y1 },
      };
    }
    case 'panama': {
      const [x, y] = places.panamaBorder;
      const panama = map.countries[indexOf('PAN')].label;
      return {
        length: 1300,
        at: (age) => ({
          labels: [{ x: panama[0], y: panama[1], text: 'Panama', dy: -16 }],
          overlays: [{ path: shapeOf('PAN'), fill: palette.targetFill, color: palette.target, width: 1.5 }, ...arrow([panama[0] - 4, panama[1]], [x + 9, y + 9], between(age, 300, 1300), palette.ink)],
        }),
        frame: { x0: 246, y0: 214, x1: 270, y1: 232 },
      };
    }
    case 'france': {
      // Mainland France in its flag's colors, in a small card out at sea.
      const card = { x0: 356, y0: 222, x1: 381, y1: 243 };
      const france = learnMap.focus[indexOf('FRA')]!;
      const scale = Math.min(20 / (france.x1 - france.x0), 13 / (france.y1 - france.y0));
      const midX = (card.x0 + card.x1) / 2;
      const midY = card.y0 + 8.6;
      const shape = new Path2D();
      shape.addPath(shapeOf('FRA'), new DOMMatrix([scale, 0, 0, scale, midX - ((france.x0 + france.x1) / 2) * scale, midY - ((france.y0 + france.y1) / 2) * scale]));
      const frame = new Path2D();
      frame.rect(card.x0, card.y0, card.x1 - card.x0, card.y1 - card.y0);
      const inside = new Path2D();
      inside.rect(card.x0 + 0.5, card.y0 + 0.5, card.x1 - card.x0 - 1, 16.5);
      const third = ((france.x1 - france.x0) * scale) / 3;
      const flag = ['#23408e', '#ffffff', '#d9303a'].map((fill, i) => {
        const band = new Path2D();
        band.rect(midX - third * 1.5 + third * i, card.y0 + 0.5, third, 16.5);
        return { path: band, fill, clip: shape };
      });
      const link = new Path2D();
      link.moveTo(card.x0, card.y0 + 12);
      link.lineTo(...(middleOf(FRENCH_GUIANA) as [number, number]));
      return still({
        frame: card,
        labels: [{ x: midX, y: card.y1 - 2.6, text: 'France' }],
        overlays: [
          { path: link, color: palette.ink, width: 1.2, dash: [1.5, 1.2] },
          { path: frame, fill: palette.labelBox, color: palette.ink, width: 1 },
          ...flag,
          { path: shape, clip: inside, color: palette.coast, width: 1 },
        ],
      });
    }
  }
}
