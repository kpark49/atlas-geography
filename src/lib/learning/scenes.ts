/**
 * The drawings a written lesson lays over the map: the Andes, the Amazon,
 * Chile as a chili pepper, Machu Picchu, the equator. Everything is in map
 * units, so it moves and zooms with the map.
 */
import type { MapLabel, MapOverlay, Rect } from '#lib/map/flatMap.ts';
import type { MapPalette, ThemeName } from '#lib/map/palette.ts';
import type { LearnMap } from './learnMap.ts';
import type { SceneName } from './scripts.ts';

const COLORS = {
  light: { forest: 'rgba(47,125,79,.42)', lit: '#f1ece2', shade: '#8d8371', line: '#5f574a', chili: '#c62f24', stem: '#3f7d3a', sky: '#e8f1f6', far: '#b9c9c4', peak: '#7f9a78', peakShade: '#58745a', terrace: '#a9bd86', stone: '#d8d0bf', stoneShade: '#9b917d' },
  dark: { forest: 'rgba(74,170,112,.42)', lit: '#d9d3c7', shade: '#6f685d', line: '#2b2a2a', chili: '#d6463a', stem: '#6fb35f', sky: '#33475f', far: '#4d6470', peak: '#6b8a6c', peakShade: '#45624c', terrace: '#8fa870', stone: '#d2cab9', stoneShade: '#8a816f' },
} as const satisfies Record<ThemeName, Record<string, string>>;

export interface Scene {
  overlays: MapOverlay[];
  labels: MapLabel[];
  /** Map area the drawing needs in view, beyond the region. */
  frame?: Rect;
  /** Fades out by itself after this long (ms); otherwise it stays for the whole step. */
  hold?: number;
}

/* Machu Picchu, drawn in a 120 by 84 box. */
const PICTURE = { width: 120, height: 84 };
const PICTURE_MAP_WIDTH = 42;
const house = (x: number, y: number, w: number) => ({
  wall: `M${x} ${y}h${w}v${w * 0.6}h${-w}Z`,
  gable: `M${x} ${y}l${w * 0.3} ${-w * 0.5}l${w * 0.3} ${w * 0.5}Z M${x + w * 0.6} ${y}h${w * 0.4}v${w * 0.6}h${-w * 0.4}Z`,
});

function machuPicchu(learnMap: LearnMap, peru: Rect, theme: ThemeName, palette: MapPalette): Scene {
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

/** Build a scene. `shapeOf` gives a country's outline, `boxOf` the box its close-up frames. */
export function buildScene(
  name: SceneName,
  learnMap: LearnMap,
  theme: ThemeName,
  palette: MapPalette,
  shapeOf: (id: string) => Path2D,
  boxOf: (id: string) => Rect,
): Scene {
  const c = COLORS[theme];
  const { andes, amazon, equator, places } = learnMap.landmarks;
  const label = (place: keyof typeof places, text: string, more: Partial<MapLabel> = {}): MapLabel => ({ x: places[place][0], y: places[place][1], text, ...more });
  switch (name) {
    case 'andes':
      return {
        labels: [label('andes', 'Andes', { dx: 48 })],
        overlays: andes.flatMap(({ lit, shade }) => [
          { path: lit, fill: c.lit, color: c.line, width: 0.6 },
          { path: shade, fill: c.shade, color: c.line, width: 0.6 },
        ]),
      };
    case 'amazon':
      return { labels: [label('amazon', 'Amazon rainforest')], overlays: [{ path: amazon, fill: c.forest }] };
    case 'chili': {
      const [x, y] = places.chileTop;
      const stem = new Path2D(`M${x} ${y + 1}C${x} ${y - 3} ${x + 1} ${y - 5} ${x + 4} ${y - 7}`);
      const cap = new Path2D(`M${x - 2.6} ${y + 3.4}C${x - 2.4} ${y - 0.8} ${x + 2.4} ${y - 0.8} ${x + 2.6} ${y + 3.4}L${x + 1} ${y + 2}L${x} ${y + 4}L${x - 1.2} ${y + 2}Z`);
      return {
        hold: 4500,
        labels: [],
        overlays: [
          { path: shapeOf('CHL'), fill: c.chili, color: c.chili, width: 1.5 },
          { path: stem, color: c.stem, width: 5 },
          { path: cap, fill: c.stem, color: c.stem, width: 1 },
        ],
      };
    }
    case 'machu-picchu':
      return machuPicchu(learnMap, boxOf('PER'), theme, palette);
    case 'equator':
      return { labels: [label('equator', 'Equator', { accent: true })], overlays: [{ path: equator, color: palette.target, width: 2.5 }] };
    case 'french-guiana':
      return { labels: [label('frenchGuiana', 'French Guiana', { dx: 52, dy: -10 })], overlays: [] };
  }
}
