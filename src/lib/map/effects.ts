/**
 * Ripples and answer labels drawn on a transparent canvas above the map.
 * A ripple is either fixed on screen or tied to a place on the map, so it
 * follows the map (or globe) while the player pans or rotates.
 */
import type { Mark, MapPalette } from './palette';

/** A tiny country's clickable dot, in screen pixels. */
export interface MapDot {
  x: number;
  y: number;
  mark: Mark | undefined;
  hovered: boolean;
}

/** Dot radius (px), a touch larger than the island panels' dots since these sit on the full map. */
const DOT_RADIUS = 4.2;
const DOT_HOVER_RADIUS = 5.6;

export type RippleAnchor =
  | { kind: 'screen'; x: number; y: number }
  | { kind: 'place'; mapX: number; mapY: number; lon: number; lat: number };

export interface Ripple {
  anchor: RippleAnchor;
  /** performance.now() time when the ripple appears. */
  start: number;
  /** Lifetime in milliseconds. */
  life: number;
  color: string;
  label?: string;
  /** Put the label below the point instead of above it. */
  labelBelow?: boolean;
}

/** Converts a place to a screen point, or null when it is out of view (the far side of the globe). */
export type PlaceProjector = (anchor: Extract<RippleAnchor, { kind: 'place' }>) => { x: number; y: number } | null;

const RING_PERIOD = 1400;
const LABEL_FADE = 600;
const HEADER_CLEARANCE = 50;

export class EffectsLayer {
  private readonly context: CanvasRenderingContext2D;
  private ripples: Ripple[] = [];
  private width = 0;
  private height = 0;
  private dpr = 1;
  private hadContent = false;
  reducedMotion = false;
  font = '500 11px monospace';

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is not supported');
    this.context = context;
  }

  resize(width: number, height: number, dpr: number): void {
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.context.canvas.width = Math.round(width * dpr);
    this.context.canvas.height = Math.round(height * dpr);
    this.hadContent = true;
  }

  add(ripple: Ripple): void {
    this.ripples.push(ripple);
  }

  clear(): void {
    this.ripples = [];
  }

  /** Whether a redraw is needed this frame. */
  get active(): boolean {
    return this.ripples.length > 0 || this.hadContent;
  }

  draw(now: number, project: PlaceProjector, palette: MapPalette, dots: readonly MapDot[] = []): void {
    const c = this.context;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, this.width, this.height);
    this.drawDots(dots, palette);
    this.ripples = this.ripples.filter((r) => now - r.start < r.life);
    this.hadContent = this.ripples.length > 0;
    c.font = this.font;
    c.lineWidth = 1.5;

    for (const ripple of this.ripples) {
      if (now < ripple.start) continue;
      const point = ripple.anchor.kind === 'screen' ? ripple.anchor : project(ripple.anchor);
      if (!point) continue;
      const age = now - ripple.start;

      if (this.reducedMotion) {
        c.globalAlpha = Math.max(0, 1 - age / ripple.life);
        c.strokeStyle = ripple.color;
        c.beginPath();
        c.arc(point.x, point.y, 6, 0, Math.PI * 2);
        c.stroke();
      } else {
        const progress = age / RING_PERIOD;
        for (let ring = 0; ring < 2; ring++) {
          const u = progress - ring * 0.2;
          if (u <= 0 || u > 1) continue;
          c.globalAlpha = (1 - u) * 0.9;
          c.strokeStyle = ripple.color;
          c.lineWidth = 1.5;
          c.beginPath();
          c.arc(point.x, point.y, 4 + u * 48, 0, Math.PI * 2);
          c.stroke();
        }
      }

      if (ripple.label) {
        c.globalAlpha = Math.min(1, (ripple.life - age) / LABEL_FADE);
        const boxWidth = c.measureText(ripple.label).width + 14;
        const boxX = Math.min(point.x + 16, this.width - boxWidth - 8);
        const boxY = ripple.labelBelow
          ? Math.min(point.y + 8, this.height - 26)
          : Math.max(point.y - 34, HEADER_CLEARANCE);
        c.fillStyle = palette.labelBox;
        c.fillRect(boxX, boxY, boxWidth, 20);
        c.strokeStyle = ripple.color;
        c.lineWidth = 1;
        c.strokeRect(boxX + 0.5, boxY + 0.5, boxWidth, 20);
        c.beginPath();
        c.moveTo(point.x, point.y);
        c.lineTo(boxX, ripple.labelBelow ? boxY : boxY + 20);
        c.stroke();
        c.fillStyle = palette.ink;
        c.fillText(ripple.label, boxX + 7, boxY + 14);
      }
    }
    c.globalAlpha = 1;
  }

  /** Same look as the island panels' dots: filled when answered, ringed in ink. */
  private drawDots(dots: readonly MapDot[], palette: MapPalette): void {
    const c = this.context;
    c.globalAlpha = 1;
    c.lineWidth = 1.1;
    c.strokeStyle = palette.ink;
    for (const dot of dots) {
      c.beginPath();
      c.arc(dot.x, dot.y, dot.hovered ? DOT_HOVER_RADIUS : DOT_RADIUS, 0, Math.PI * 2);
      c.fillStyle = dot.mark ? (dot.mark === 'correct' ? palette.correct : palette.wrong) : dot.hovered ? palette.muted : palette.land;
      c.fill();
      c.stroke();
    }
  }
}
