/**
 * The flat world map: drawing, cursor-anchored zoom, panning, fitting the map
 * around on-screen obstacles, and finding the country under a screen point.
 * Knows nothing about quizzes: callers pass in marks and the hovered country.
 */
import type { MapData, MapLevel } from './mapData';
import { markFill, type Mark, type MapPalette } from './palette';
import { nearestShape } from './nearestShape';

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
    const [mapX, mapY] = this.toMap(screenX, screenY);
    this.anchor = { screenX, screenY, mapX, mapY };
    this.targetZoom = clamp(this.targetZoom * Math.exp(-deltaY * ZOOM_SENSITIVITY), MIN_ZOOM, MAX_ZOOM);
    if (this.reducedMotion) this.applyZoom(this.targetZoom);
  }

  /** Zoom by `factor` around a screen point at once, with no easing (a two-finger pinch follows the fingers). */
  zoomByFactor(screenX: number, screenY: number, factor: number): void {
    this.moved = true;
    const [mapX, mapY] = this.toMap(screenX, screenY);
    this.anchor = { screenX, screenY, mapX, mapY };
    this.targetZoom = clamp(this.zoom * factor, MIN_ZOOM, MAX_ZOOM);
    this.applyZoom(this.targetZoom);
  }

  panBy(dx: number, dy: number): void {
    this.moved = true;
    this.targetZoom = this.zoom;
    this.anchor = null;
    this.offsetX += dx;
    this.offsetY += dy;
    this.clampPan();
  }

  /** Advance the zoom animation by `elapsed` ms. Returns true while still moving. */
  step(elapsed: number): boolean {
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

  private level(): MapLevel {
    const [coarse, medium, full] = this.map.levels;
    if (this.zoom >= FULL_DETAIL_ZOOM && full) return full;
    if (this.zoom >= MEDIUM_DETAIL_ZOOM) return medium ?? coarse;
    return coarse;
  }

  draw({ marks, hover, palette }: FlatMapDrawState): void {
    const c = this.context;
    const k = this.scale;
    const level = this.level();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    c.setTransform(this.dpr * k, 0, 0, this.dpr * k, this.dpr * this.offsetX, this.dpr * this.offsetY);
    // Bevel joins: invisible at these hairline widths and about a fifth cheaper to stroke than round ones.
    c.lineJoin = 'bevel';
    c.lineCap = 'butt';

    c.fillStyle = palette.ocean;
    c.fill(this.map.sphere);
    c.strokeStyle = palette.grid;
    c.lineWidth = 0.6 / k;
    c.stroke(this.map.graticule);

    c.fillStyle = palette.land;
    for (const path of level.fills) c.fill(path, 'evenodd');
    for (const [index, mark] of marks) {
      c.fillStyle = markFill(palette, mark);
      c.fill(level.fills[index], 'evenodd');
    }

    c.strokeStyle = palette.border;
    c.lineWidth = 0.7 / k;
    c.stroke(level.borders);
    c.strokeStyle = palette.coast;
    c.lineWidth = 0.65 / k;
    c.stroke(level.coast);
    c.strokeStyle = palette.edge;
    c.lineWidth = 1.2 / k;
    c.stroke(this.map.sphere);

    if (hover !== null) {
      c.fillStyle = palette.hover;
      c.fill(level.fills[hover], 'evenodd');
      c.strokeStyle = palette.coast;
      c.lineWidth = 0.8 / k;
      c.stroke(level.outlines[hover] ?? level.fills[hover]);
    }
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
