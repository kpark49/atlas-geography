/**
 * Close-up panels for island groups that are too small to click on the world
 * map (the Caribbean and the Pacific). Each panel has its own projection,
 * prepared at build time in a 304 x 170 space and scaled to the panel size.
 */
import panelsUrl from '#data/generated/panels.json?url';
import { landColor, markDot, markFill, type Mark, type MapPalette } from './palette';

interface PanelData {
  title: string;
  width: number;
  height: number;
  countries: { index: number; path: string }[];
  borders: string;
  coast: string;
  dots: { index: number; x: number; y: number }[];
  zones?: [number, number][][];
}

export interface IslandPanel {
  title: string;
  /** Base size the geometry was prepared at. */
  width: number;
  height: number;
  countries: { index: number; path: Path2D }[];
  borders: Path2D;
  coast: Path2D;
  dots: { index: number; x: number; y: number; zone: [number, number][] | null }[];
}

export async function loadIslandPanels(): Promise<IslandPanel[]> {
  const response = await fetch(panelsUrl);
  if (!response.ok) throw new Error('Could not load island panels');
  const data = (await response.json()) as PanelData[];
  return data.map((panel) => ({
    title: panel.title,
    width: panel.width,
    height: panel.height,
    countries: panel.countries.map((c) => ({ index: c.index, path: new Path2D(c.path) })),
    borders: new Path2D(panel.borders),
    coast: new Path2D(panel.coast),
    dots: panel.dots.map((dot, i) => ({ ...dot, zone: panel.zones?.[i] ?? null })),
  }));
}

/** A dot this close (px) to the pointer is picked first. */
const DOT_RADIUS = 8;

export interface PanelDrawState {
  marks: ReadonlyMap<number, Mark>;
  hover: number | null;
  palette: MapPalette;
}

function polygonContains(polygon: [number, number][], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export class IslandPanelView {
  readonly panel: IslandPanel;
  private readonly context: CanvasRenderingContext2D;
  private readonly hitContext: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private dpr = 1;

  constructor(canvas: HTMLCanvasElement, panel: IslandPanel) {
    this.panel = panel;
    const context = canvas.getContext('2d');
    const hitContext = document.createElement('canvas').getContext('2d');
    if (!context || !hitContext) throw new Error('Canvas is not supported');
    this.context = context;
    this.hitContext = hitContext;
  }

  /** Size in CSS pixels; height follows the panel's aspect ratio. */
  resize(width: number, dpr: number): void {
    this.width = width;
    this.height = Math.round((width * this.panel.height) / this.panel.width);
    this.dpr = dpr;
    const canvas = this.context.canvas;
    canvas.width = Math.round(this.width * dpr);
    canvas.height = Math.round(this.height * dpr);
    canvas.style.width = `${this.width}px`;
    canvas.style.height = `${this.height}px`;
  }

  private get ratio(): number {
    return this.width / this.panel.width;
  }

  /** A dot's position in CSS pixels relative to the panel canvas. */
  dotPosition(index: number): { x: number; y: number } | null {
    const dot = this.panel.dots.find((d) => d.index === index);
    return dot ? { x: dot.x * this.ratio, y: dot.y * this.ratio } : null;
  }

  draw({ marks, hover, palette }: PanelDrawState, playable: (index: number) => boolean): void {
    const c = this.context;
    const r = this.ratio;
    c.setTransform(this.dpr * r, 0, 0, this.dpr * r, 0, 0);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.fillStyle = palette.ocean;
    c.fillRect(0, 0, this.panel.width, this.panel.height);

    for (const { index, path } of this.panel.countries) {
      c.fillStyle = landColor(palette, index);
      c.fill(path, 'evenodd');
      const mark = marks.get(index);
      if (mark) {
        c.fillStyle = markFill(palette, mark);
        c.fill(path, 'evenodd');
      }
    }
    c.strokeStyle = palette.border;
    c.lineWidth = 0.7 / r;
    c.stroke(this.panel.borders);
    c.strokeStyle = palette.coast;
    c.lineWidth = 0.8 / r;
    c.stroke(this.panel.coast);

    if (hover !== null && playable(hover)) {
      const shape = this.panel.countries.find((c) => c.index === hover);
      if (shape) {
        c.fillStyle = palette.hover;
        c.fill(shape.path, 'evenodd');
        c.stroke(shape.path);
      }
    }

    for (const dot of this.panel.dots) {
      if (!dot.zone) continue;
      const mark = marks.get(dot.index);
      c.beginPath();
      dot.zone.forEach(([x, y], j) => (j ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath();
      if (mark || hover === dot.index) {
        c.fillStyle = mark ? markFill(palette, mark) : palette.hover;
        c.fill();
      }
      c.setLineDash([4 / r, 3 / r]);
      c.strokeStyle = palette.muted;
      c.lineWidth = 0.9 / r;
      c.stroke();
      c.setLineDash([]);
    }

    for (const dot of this.panel.dots) {
      const mark = marks.get(dot.index);
      const hovered = hover === dot.index;
      c.beginPath();
      c.arc(dot.x, dot.y, (hovered ? 4.6 : 3.4) / r, 0, Math.PI * 2);
      c.fillStyle = mark ? markDot(palette, mark) : hovered ? palette.muted : palette.land;
      c.fill();
      c.strokeStyle = palette.ink;
      c.lineWidth = 1.1 / r;
      c.stroke();
    }
  }

  /** Country at a point in CSS pixels relative to the panel canvas. */
  pick(x: number, y: number, playable: (index: number) => boolean): number | null {
    const r = this.ratio;
    let best: number | null = null;
    let bestDistance = DOT_RADIUS;
    for (const dot of this.panel.dots) {
      const distance = Math.hypot(dot.x * r - x, dot.y * r - y);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = dot.index;
      }
    }
    if (best !== null) return best;
    const px = x / r;
    const py = y / r;
    for (const { index, path } of this.panel.countries) {
      if (this.hitContext.isPointInPath(path, px, py, 'evenodd')) return playable(index) ? index : null;
    }
    const zone = this.panel.dots.find((d) => d.zone && polygonContains(d.zone, px, py));
    return zone ? zone.index : null;
  }
}
