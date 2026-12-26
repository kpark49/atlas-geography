/**
 * The flat world map: drawing, cursor-anchored zoom, panning, fitting the map
 * around on-screen obstacles, and finding the country under a screen point.
 * Knows nothing about quizzes: callers pass in marks and the hovered country.
 */
import type { MapData, MapLevel } from './mapData';
import { ICE_SHEETS, landTones, markFill, type Mark, type MapPalette } from './palette';
import { nearestShape } from './nearestShape';
import { paintSky, type StarData } from './stars';

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface FlatMapDrawState {
  marks: ReadonlyMap<number, Mark>;
  hover: number | null;
  palette: MapPalette;
  /** Lines and shapes drawn over the countries (Learn's outlines and lesson drawings). */
  overlays?: readonly MapOverlay[];
  /** Text placed on the map, kept clear of each other. */
  labels?: readonly MapLabel[];
  /** Countries faded nearly into the ocean, fill and outline (Learn's other continents). */
  faded?: ReadonlySet<number>;
  /** Countries drawn as quiet background: flat grey with soft outlines (land outside a Learn lesson or the quiz's regions). */
  quiet?: ReadonlySet<number>;
}

/** How much of a faded country still shows. */
const FADED_OPACITY = 0.25;

export interface MapOverlay {
  path: Path2D;
  /** Fills the shape, under its line. */
  fill?: string;
  /** The line's color; none is drawn without one. */
  color?: string;
  /** Line width in screen pixels. */
  width?: number;
  alpha?: number;
  /** Dash pattern for the line, in map units. */
  dash?: readonly number[];
  /** Draw only inside this shape. */
  clip?: Path2D;
}

export interface MapLabel {
  /** Where the label is centred, in map units. */
  x: number;
  y: number;
  text: string;
  /** Extra screen offset, for labels the neighbors crowd. */
  dx?: number;
  dy?: number;
  /** Half the height of what it names, in map units: when that is tiny on screen, the name goes just below instead of on top. */
  halfHeight?: number;
  /** Small sky-blue capitals (a signpost such as "Up next") instead of a country name. */
  accent?: boolean;
  /** Letter height in map units: a word drawn large in the title font, growing with the map (Learn's memory words). */
  size?: number;
  alpha?: number;
}

/** A place less than twice this tall on screen (px) would be hidden by its own name. */
const TINY_HALF = 12;

/** A smooth move to a new view: zoom eases in log space, the middle moves in map units. */
interface Flight {
  elapsed: number;
  duration: number;
  from: { zoom: number; mapX: number; mapY: number };
  to: { zoom: number; mapX: number; mapY: number };
  /** The screen point the middle of the view is held at. */
  screenX: number;
  screenY: number;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 12;
/** Zoom change per pixel of wheel delta: ×1.3 per mouse-wheel notch (100px). Exponential, so every notch scales alike. */
const ZOOM_SENSITIVITY = Math.log(1.3) / 100;
/** Time constant (ms) of the zoom easing: about 95% of the way there after three of these, at any frame rate. */
const ZOOM_EASING_MS = 70;
/** Zoom levels at which the medium and full detail take over. */
const MEDIUM_DETAIL_ZOOM = 2.6;
const FULL_DETAIL_ZOOM = 6;
/**
 * The map opens a touch closer than the fitted view, around a point a little
 * north of the map's middle (a fraction of its height), chosen by the owner.
 */
const START_ZOOM = 1.05;
const START_FOCUS_Y = -0.01;
/** Distance of the N/S/E/W markers from the map edge, in pixels. */
export const MARKER_OFFSET = 16;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export class FlatMapView {
  readonly map: MapData;
  /** The closest zoom. Learn goes closer than the quiz, to show Europe's smallest countries. */
  maxZoom = MAX_ZOOM;
  /** Country border and coastline widths, in screen pixels. */
  lines = { border: 0.7, coast: 0.65 };
  private readonly context: CanvasRenderingContext2D;
  /** Off-screen context used only for point-in-path tests in map units. */
  private readonly hitContext: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private dpr = 1;
  /** Scale that fits the whole map at zoom 1. */
  private baseScale = 1;
  private zoom = 1;
  private targetZoom = 1;
  private offsetX = 0;
  private offsetY = 0;
  /** Map point that stays under the cursor while zooming. */
  private anchor: { screenX: number; screenY: number; mapX: number; mapY: number } | null = null;
  /** Once the player pans or zooms, resizing no longer resets the view. */
  private moved = false;
  private reducedMotion = false;
  private flight: Flight | null = null;
  /** Every country not drawn quiet, as one shape, kept until the quiet set or detail level changes. */
  private kept: { level: MapLevel; quiet: ReadonlySet<number>; path: Path2D } | null = null;
  /**
   * Draw the map as a framed oval with a grid (the quiz), or with no frame or
   * grid and the ocean running to the screen's edges (Learn).
   */
  framed = true;
  /** Fonts for map labels, from the page's CSS. */
  labelFont = '500 12px sans-serif';
  monoFont = 'monospace';
  titleFont = 'serif';
  /** Stars around the framed map (dark mode in the quiz), and their sky painted at the current size. */
  private stars: StarData | null = null;
  private sky: HTMLCanvasElement | null = null;

  constructor(canvas: HTMLCanvasElement, map: MapData) {
    this.map = map;
    const context = canvas.getContext('2d');
    const hitContext = document.createElement('canvas').getContext('2d');
    if (!context || !hitContext) throw new Error('Canvas is not supported');
    this.context = context;
    this.hitContext = hitContext;
  }

  get scale(): number {
    return this.baseScale * this.zoom;
  }

  /** Whether a flyTo is still under way. */
  get flying(): boolean {
    return this.flight !== null;
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  resize(width: number, height: number, dpr: number): void {
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    const canvas = this.context.canvas;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    this.sky = null;
  }

  /** Show the night sky around the framed map, or none (null). */
  setStars(stars: StarData | null): void {
    if (stars !== this.stars) this.sky = null;
    this.stars = stars;
  }

  private skyCanvas(): HTMLCanvasElement | null {
    if (!this.stars || !this.framed) return null;
    if (!this.sky) {
      this.sky = document.createElement('canvas');
      paintSky(this.sky, this.stars, this.width, this.height, this.dpr);
    }
    return this.sky;
  }

  /**
   * Fit the whole map inside `area` as large as possible without covering any
   * `avoid` rectangle (the options card, for example) with land, ocean or the
   * compass markers. Does nothing once the player has moved the map.
   */
  fit(area: Rect, avoid: readonly Rect[], force = false): void {
    if (this.moved && !force) return;
    const { width: mapWidth, height: mapHeight } = this.map;
    const fullScale = Math.min((area.x1 - area.x0) / mapWidth, (area.y1 - area.y0) / mapHeight);
    const anchors = [0.5, 0, 1];
    for (let factor = 1; factor >= 0.6; factor -= 0.02) {
      const scale = fullScale * factor;
      const freeX = area.x1 - area.x0 - mapWidth * scale;
      const freeY = area.y1 - area.y0 - mapHeight * scale;
      for (const ay of anchors) {
        for (const ax of anchors) {
          const offsetX = area.x0 + freeX * ax;
          const offsetY = area.y0 + freeY * ay;
          if (this.isClear(scale, offsetX, offsetY, avoid)) {
            return this.setView(scale, offsetX, offsetY);
          }
        }
      }
    }
    const scale = fullScale * 0.6;
    this.setView(scale, (area.x0 + area.x1 - mapWidth * scale) / 2, (area.y0 + area.y1 - mapHeight * scale) / 2);
  }

  private setView(scale: number, offsetX: number, offsetY: number): void {
    this.baseScale = scale;
    this.zoom = this.targetZoom = START_ZOOM;
    this.anchor = null;
    this.moved = false;
    // Zoom in around the focus point, keeping it where the fitted map's center was.
    const screenX = offsetX + (this.map.width * scale) / 2;
    const screenY = offsetY + (this.map.height * scale) / 2;
    this.offsetX = screenX - (this.map.width / 2) * this.scale;
    this.offsetY = screenY - this.map.height * (0.5 + START_FOCUS_Y) * this.scale;
    this.clampPan();
  }

  private isClear(scale: number, offsetX: number, offsetY: number, avoid: readonly Rect[]): boolean {
    const { width: mapWidth, height: mapHeight } = this.map;
    const centerX = offsetX + (mapWidth * scale) / 2;
    const centerY = offsetY + (mapHeight * scale) / 2;
    const markers: [number, number][] = [
      [centerX, offsetY - MARKER_OFFSET],
      [centerX, offsetY + mapHeight * scale + MARKER_OFFSET],
      [offsetX - MARKER_OFFSET, centerY],
      [offsetX + mapWidth * scale + MARKER_OFFSET, centerY],
    ];
    for (const rect of avoid) {
      const pad = 8;
      if (markers.some(([x, y]) => x > rect.x0 - pad - 8 && x < rect.x1 + pad + 8 && y > rect.y0 - pad - 8 && y < rect.y1 + pad + 8)) {
        return false;
      }
      const steps = 10;
      for (let i = 0; i <= steps; i++) {
        for (let j = 0; j <= steps; j++) {
          const x = rect.x0 - pad + ((rect.x1 - rect.x0 + 2 * pad) * i) / steps;
          const y = rect.y0 - pad + ((rect.y1 - rect.y0 + 2 * pad) * j) / steps;
          if (this.hitContext.isPointInPath(this.map.sphere, (x - offsetX) / scale, (y - offsetY) / scale)) return false;
        }
      }
    }
    return true;
  }

  /* ---------- coordinates ---------- */

  toMap(x: number, y: number): [number, number] {
    return [(x - this.offsetX) / this.scale, (y - this.offsetY) / this.scale];
  }

  toScreen(mapX: number, mapY: number): [number, number] {
    return [mapX * this.scale + this.offsetX, mapY * this.scale + this.offsetY];
  }

  /** Screen rectangle of the whole map (for the compass markers). */
  bounds(): Rect {
    const [x0, y0] = this.toScreen(0, 0);
    const [x1, y1] = this.toScreen(this.map.width, this.map.height);
    return { x0, y0, x1, y1 };
  }

  /* ---------- interaction ---------- */

  /** Zoom around a screen point. `deltaY` is a wheel delta in pixels. */
  zoomAt(screenX: number, screenY: number, deltaY: number): void {
    this.moved = true;
    this.flight = null;
    const [mapX, mapY] = this.toMap(screenX, screenY);
    this.anchor = { screenX, screenY, mapX, mapY };
    this.targetZoom = clamp(this.targetZoom * Math.exp(-deltaY * ZOOM_SENSITIVITY), MIN_ZOOM, this.maxZoom);
    if (this.reducedMotion) this.applyZoom(this.targetZoom);
  }

  /** Zoom by `factor` around a screen point at once, with no easing (a two-finger pinch follows the fingers). */
  zoomByFactor(screenX: number, screenY: number, factor: number): void {
    this.moved = true;
    this.flight = null;
    const [mapX, mapY] = this.toMap(screenX, screenY);
    this.anchor = { screenX, screenY, mapX, mapY };
    this.targetZoom = clamp(this.zoom * factor, MIN_ZOOM, this.maxZoom);
    this.applyZoom(this.targetZoom);
  }

  panBy(dx: number, dy: number): void {
    this.moved = true;
    this.flight = null;
    this.targetZoom = this.zoom;
    this.anchor = null;
    this.offsetX += dx;
    this.offsetY += dy;
    this.clampPan();
  }

  /**
   * Move the view so `box` (map units) fills `area` (screen), times `padding`
   * (below 1 leaves a margin), over `duration` ms; 0 or reduced motion jumps.
   * Afterwards the view stays put on resize, as after the player moves it.
   */
  flyTo(box: Rect, area: Rect, padding = 0.9, duration = 900): void {
    const boxWidth = Math.max(1, box.x1 - box.x0);
    const boxHeight = Math.max(1, box.y1 - box.y0);
    const scale = Math.min((area.x1 - area.x0) / boxWidth, (area.y1 - area.y0) / boxHeight) * padding;
    const zoom = clamp(scale / this.baseScale, MIN_ZOOM, this.maxZoom);
    const screenX = (area.x0 + area.x1) / 2;
    const screenY = (area.y0 + area.y1) / 2;
    const [mapX, mapY] = this.toMap(screenX, screenY);
    this.moved = true;
    this.anchor = null;
    this.flight = {
      elapsed: 0,
      duration: this.reducedMotion ? 0 : duration,
      from: { zoom: this.zoom, mapX, mapY },
      to: { zoom, mapX: (box.x0 + box.x1) / 2, mapY: (box.y0 + box.y1) / 2 },
      screenX,
      screenY,
    };
    if (this.flight.duration === 0) this.stepFlight(0);
  }

  /** Advance a flight; true while it is still going. */
  private stepFlight(elapsed: number): boolean {
    const f = this.flight;
    if (!f) return false;
    f.elapsed += Math.min(elapsed, 100);
    const t = f.duration ? Math.min(1, f.elapsed / f.duration) : 1;
    const ease = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
    this.zoom = this.targetZoom = f.from.zoom * (f.to.zoom / f.from.zoom) ** ease;
    const mapX = f.from.mapX + (f.to.mapX - f.from.mapX) * ease;
    const mapY = f.from.mapY + (f.to.mapY - f.from.mapY) * ease;
    this.offsetX = f.screenX - mapX * this.scale;
    this.offsetY = f.screenY - mapY * this.scale;
    if (t >= 1) this.flight = null;
    return this.flight !== null;
  }

  /** Advance the zoom animation by `elapsed` ms. Returns true while still moving. */
  step(elapsed: number): boolean {
    if (this.flight) return this.stepFlight(elapsed) || true;
    if (!this.anchor || Math.abs(this.targetZoom - this.zoom) < 1e-4) return false;
    // Ease in log space so zooming in and out feel the same speed.
    const t = 1 - Math.exp(-Math.min(elapsed, 100) / ZOOM_EASING_MS);
    let next = this.zoom * (this.targetZoom / this.zoom) ** t;
    if (Math.abs(this.targetZoom - next) / this.targetZoom < 2e-3) next = this.targetZoom;
    this.applyZoom(next);
    return this.zoom !== this.targetZoom;
  }

  private applyZoom(zoom: number): void {
    this.zoom = zoom;
    if (this.anchor) {
      this.offsetX = this.anchor.screenX - this.anchor.mapX * this.scale;
      this.offsetY = this.anchor.screenY - this.anchor.mapY * this.scale;
    }
    this.clampPan();
  }

  /** Keep at least part of the map on screen. */
  private clampPan(): void {
    const w = this.map.width * this.scale;
    const h = this.map.height * this.scale;
    this.offsetX = clamp(this.offsetX, this.width * 0.15 - w, this.width * 0.85);
    this.offsetY = clamp(this.offsetY, this.height * 0.15 - h, this.height * 0.85);
  }

  /* ---------- drawing ---------- */

  private keptLand(level: MapLevel, quiet: ReadonlySet<number>): Path2D {
    if (this.kept?.level !== level || this.kept.quiet !== quiet) {
      const path = new Path2D();
      level.fills.forEach((fill, i) => {
        if (!quiet.has(i)) path.addPath(fill);
      });
      this.kept = { level, quiet, path };
    }
    return this.kept.path;
  }

  private level(): MapLevel {
    const [coarse, medium, full] = this.map.levels;
    if (this.zoom >= FULL_DETAIL_ZOOM && full) return full;
    if (this.zoom >= MEDIUM_DETAIL_ZOOM) return medium ?? coarse;
    return coarse;
  }

  draw({ marks, hover, palette, overlays, labels, faded, quiet }: FlatMapDrawState): void {
    const c = this.context;
    const k = this.scale;
    const level = this.level();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    const sky = this.skyCanvas();
    if (sky) c.drawImage(sky, 0, 0);
    if (!this.framed) {
      c.fillStyle = palette.ocean;
      c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    }
    c.setTransform(this.dpr * k, 0, 0, this.dpr * k, this.dpr * this.offsetX, this.dpr * this.offsetY);
    // Bevel joins: invisible at these hairline widths and about a fifth cheaper to stroke than round ones.
    c.lineJoin = 'bevel';
    c.lineCap = 'butt';

    if (this.framed) {
      c.fillStyle = palette.ocean;
      c.fill(this.map.sphere);
      c.strokeStyle = palette.grid;
      c.lineWidth = 0.6 / k;
      c.stroke(this.map.graticule);
    }

    c.fillStyle = palette.land;
    for (const path of level.fills) c.fill(path, 'evenodd');
    for (const tone of landTones(palette)) {
      c.fillStyle = tone.color;
      for (const index of tone.indexes) if (level.fills[index]) c.fill(level.fills[index], 'evenodd');
    }
    // Where the theme has its own ice color, Greenland and Antarctica keep it under any shading (Learn's faint and quiet land).
    const iced = palette.ice !== palette.land;
    const shaded = (index: number) => !(iced && ICE_SHEETS.includes(index));
    if (iced) {
      c.fillStyle = palette.ice;
      for (const index of ICE_SHEETS) if (level.fills[index]) c.fill(level.fills[index], 'evenodd');
    }
    for (const [index, mark] of marks) {
      if (!shaded(index)) continue;
      c.fillStyle = markFill(palette, mark);
      c.fill(level.fills[index], 'evenodd');
    }

    c.strokeStyle = palette.border;
    c.lineWidth = this.lines.border / k;
    c.stroke(level.borders);
    c.strokeStyle = palette.coast;
    c.lineWidth = this.lines.coast / k;
    c.stroke(level.coast);
    if (this.framed) {
      c.strokeStyle = palette.edge;
      c.lineWidth = 1.2 / k;
      c.stroke(this.map.sphere);
    }

    if (quiet?.size) {
      // Paint over the country and its dark outline; the region's own edge is redrawn on top by an overlay.
      c.fillStyle = palette.mutedFill;
      c.strokeStyle = palette.quietLine;
      c.lineWidth = 0.9 / k;
      for (const index of quiet) if (shaded(index)) c.fill(level.fills[index], 'evenodd');
      for (const index of quiet) if (shaded(index)) c.stroke(level.outlines[index] ?? level.fills[index]);
      // The soft outlines also run along the kept countries' edges: redraw the real lines inside the kept land.
      c.save();
      c.clip(this.keptLand(level, quiet));
      c.strokeStyle = palette.border;
      c.lineWidth = this.lines.border / k;
      c.stroke(level.borders);
      c.strokeStyle = palette.coast;
      c.lineWidth = this.lines.coast / k;
      c.stroke(level.coast);
      c.restore();
    }

    if (faded?.size) {
      // Wash the country, and the outer half of its outline, with the ocean.
      c.save();
      c.globalAlpha = 1 - FADED_OPACITY;
      c.fillStyle = palette.ocean;
      c.strokeStyle = palette.ocean;
      c.lineWidth = 1 / k;
      for (const index of faded) {
        c.fill(level.fills[index], 'evenodd');
        c.stroke(level.outlines[index] ?? level.fills[index]);
      }
      c.restore();
    }

    if (hover !== null) {
      c.fillStyle = palette.hover;
      c.fill(level.fills[hover], 'evenodd');
      c.strokeStyle = palette.coast;
      c.lineWidth = 0.8 / k;
      c.stroke(level.outlines[hover] ?? level.fills[hover]);
    }

    if (overlays?.length) {
      c.save();
      c.lineJoin = 'round';
      c.lineCap = 'round';
      for (const overlay of overlays) {
        c.save();
        c.globalAlpha = overlay.alpha ?? 1;
        if (overlay.clip) c.clip(overlay.clip, 'evenodd');
        if (overlay.fill) {
          c.fillStyle = overlay.fill;
          c.fill(overlay.path, 'evenodd');
        }
        if (overlay.color) {
          c.strokeStyle = overlay.color;
          c.lineWidth = (overlay.width ?? 1) / k;
          if (overlay.dash) c.setLineDash([...overlay.dash]);
          c.stroke(overlay.path);
        }
        c.restore();
      }
      c.restore();
    }
    if (labels?.length) this.drawLabels(labels, palette);
  }

  /** Country names with a halo, pushed down where they would overlap one already placed. */
  private drawLabels(labels: readonly MapLabel[], palette: MapPalette): void {
    const c = this.context;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    const placed: { x: number; y: number; w: number }[] = [];
    for (const label of labels) if (label.size) this.drawWord(label, label.size * this.scale, palette);
    const items = labels
      .filter((label) => !label.size)
      .map((label) => {
        const [x, y] = this.toScreen(label.x, label.y);
        c.font = label.accent ? `500 11px ${this.monoFont}` : this.labelFont;
        const text = label.accent ? label.text.toUpperCase() : label.text;
        const half = (label.halfHeight ?? Infinity) * this.scale;
        const below = !label.dy && half < TINY_HALF ? Math.max(21, half + 12) : 0;
        return { label, text, font: c.font, x: x + (label.dx ?? 0), y: y + (label.dy ?? 0) + below, w: c.measureText(text).width + 6 };
      })
      .sort((a, b) => a.y - b.y);
    for (const item of items) {
      c.globalAlpha = item.label.alpha ?? 1;
      for (let j = 0; j < placed.length; j++) {
        const other = placed[j];
        if (Math.abs(item.x - other.x) < (item.w + other.w) / 2 && Math.abs(item.y - other.y) < 14) {
          item.y = other.y + 14;
          j = -1;
        }
      }
      placed.push(item);
      c.font = item.font;
      if (item.label.accent) {
        // A solid sky-blue tag, so the signpost reads over coastlines and islands alike.
        c.fillStyle = palette.target;
        c.fillRect(Math.round(item.x - item.w / 2 - 3), Math.round(item.y - 9), Math.round(item.w + 6), 18);
        c.fillStyle = palette.land;
        c.fillText(item.text, item.x, item.y + 0.5);
        continue;
      }
      c.strokeStyle = palette.land;
      c.lineWidth = 3;
      c.strokeText(item.text, item.x, item.y);
      c.fillStyle = palette.ink;
      c.fillText(item.text, item.x, item.y);
    }
    c.globalAlpha = 1;
  }

  /** One large word, `height` screen pixels tall. */
  private drawWord(label: MapLabel, height: number, palette: MapPalette): void {
    const c = this.context;
    const [x, y] = this.toScreen(label.x, label.y);
    c.globalAlpha = label.alpha ?? 1;
    c.font = `600 ${Math.max(11, height)}px ${this.titleFont}`;
    c.strokeStyle = palette.land;
    c.lineWidth = Math.max(3, height * 0.12);
    c.strokeText(label.text, x, y);
    c.fillStyle = palette.ink;
    c.fillText(label.text, x, y);
    c.globalAlpha = 1;
  }

  /* ---------- picking ---------- */

  /** Whether a screen point is on the map (inside the globe's outline). */
  contains(x: number, y: number): boolean {
    const [mapX, mapY] = this.toMap(x, y);
    return this.hitContext.isPointInPath(this.map.sphere, mapX, mapY);
  }

  /** Index of the country (or territory) drawn at a screen point, or null. */
  countryAt(x: number, y: number): number | null {
    const [mapX, mapY] = this.toMap(x, y);
    if (!this.hitContext.isPointInPath(this.map.sphere, mapX, mapY)) return null;
    const level = this.level();
    const countries = this.map.countries;
    for (let i = 0; i < countries.length; i++) {
      const [x0, y0, x1, y1] = countries[i].bbox;
      if (mapX < x0 || mapX > x1 || mapY < y0 || mapY > y1) continue;
      if (this.hitContext.isPointInPath(level.fills[i], mapX, mapY, 'evenodd')) return i;
    }
    return null;
  }

  /**
   * The country (or territory) whose shape comes nearest a screen point, if
   * one lies within `reach` pixels. For clicks on water just off a coast.
   */
  countryNear(x: number, y: number, reach: number): number | null {
    return nearestShape(this.hitContext, this.level().fills, this.map.countries.map((c) => c.bbox), ...this.toMap(x, y), reach / this.scale);
  }
}
