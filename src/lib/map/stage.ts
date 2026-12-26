/**
 * Runs the map area of the screen: the flat map or the globe, the effects
 * layer, the N/S/E/W markers, pointer input and the render loop. It reports
 * clicks and hovers as country indexes; what they mean is up to the caller.
 */
import { COUNTRIES } from '#lib/countries.ts';
import { EffectsLayer, type BeaconPoint, type MapDot, type Ripple, type RippleAnchor } from './effects';
import { FlatMapView, MARKER_OFFSET, type MapLabel, type MapOverlay, type Rect } from './flatMap';
import type { GlobeView } from './globe';
import { HIT_AREAS, smallGroup, type HitAreas } from './hitAreas';
import type { MapData } from './mapData';
import type { Mark, MapPalette } from './palette';
import { COAST_REACH, dotAt, resolvePick, type SnapPoint } from './picking';
import { loadStars, type StarData } from './stars';

export type ViewMode = 'map' | 'globe';
type Direction = 'N' | 'S' | 'E' | 'W';

export interface StageElements {
  mapCanvas: HTMLCanvasElement;
  globeCanvas: HTMLCanvasElement;
  effectsCanvas: HTMLCanvasElement;
  /** Transparent layer that receives pointer input. */
  input: HTMLElement;
  /** The N/S/E/W letters around the map; leave out for none. */
  markers?: Record<Direction, HTMLElement>;
}

export interface StageCallbacks {
  /** A click on the map. `index` is null for ocean or a territory. */
  onPick(index: number | null, anchor: RippleAnchor): void;
  /** The country under the pointer, and where on it the pointer is. */
  onHover(index: number | null, anchor: RippleAnchor | null): void;
  /** Where the map may go, and what it must not cover. */
  layout(): { area: Rect; avoid: Rect[] };
  /** After the map is redrawn. */
  onDraw?(): void;
}

/** How long turning the globe (or panning the map) to a country takes. */
const FOCUS_MS = 650;

/** The country a screen point means (after snapping), and where it is. */
type Picked = { index: number | null; anchor: RippleAnchor };

const isSmall = (map: MapData, index: number) => Boolean(map.countries[index]?.snap);

export class MapStage {
  private readonly elements: StageElements;
  private readonly callbacks: StageCallbacks;
  private readonly map: MapData;
  private readonly flat: FlatMapView;
  private readonly effects: EffectsLayer;
  private globe: GlobeView | null = null;
  private globeLoading: Promise<GlobeView> | null = null;

  private mode: ViewMode = 'map';
  private palette: MapPalette;
  private marks: ReadonlyMap<number, Mark> = new Map();
  /** Hover from this stage's own pointer, and from outside (the island panels). */
  private pointerHover: number | null = null;
  private externalHover: number | null = null;
  private width = 0;
  private height = 0;
  private dpr = 1;

  private frameRequested = false;
  /** Time of the previous frame, or 0 when the loop was idle. */
  private lastFrame = 0;
  private dirty = true;
  private hoverDirty = false;
  private pointer: { x: number; y: number } | null = null;
  private hitAreas: HitAreas = HIT_AREAS;
  /** `slop` is how far it may travel before it becomes a drag instead of a click. */
  private press: { travel: number; lastX: number; lastY: number; slop: number } | null = null;
  /** Fingers or pens currently down, by pointer id; two of them make a pinch. */
  private readonly touches = new Map<number, { x: number; y: number }>();
  private pinch: { distance: number; midX: number; midY: number } | null = null;
  private readonly cleanups: (() => void)[] = [];
  private destroyed = false;
  /** Turning the globe, or panning the map, to bring a country into view. */
  private focusMove: { start: number; from: [number, number]; to: [number, number]; done: [number, number] } | null = null;
  /** Countries drawn with a clickable dot on the flat map, and on the globe (which adds the panels' islands). */
  private readonly dotIndexes: number[];
  private readonly globeDotIndexes: number[];
  /** Island-panel countries, which always get a dot on the flat map too (at their label point). */
  private islandDots = new Set<number>();
  private overlays: readonly MapOverlay[] = [];
  private labels: readonly MapLabel[] = [];
  /** Which countries light up under the pointer (all, by default). Picks and onHover still report every country. */
  private hoverable: ((index: number) => boolean) | null = null;
  private faded: ReadonlySet<number> = new Set();
  private quiet: ReadonlySet<number> = new Set();
  /** Which countries' dots the flat map shows (all, by default). */
  private dotShown: ((index: number) => boolean) | null = null;
  /** Territories that can be picked for now, like countries (Learn's lessons ask about a few). */
  private pickableToo: ReadonlySet<number> = new Set();
  /** Whether the night sky shows behind the map, and the star catalog once loaded. */
  private starsOn = false;
  private stars: StarData | null = null;
  private starsLoading: Promise<void> | null = null;

  /** `view` is the view to start on. Starting on the globe draws nothing until setView('globe') has loaded it. */
  constructor(elements: StageElements, map: MapData, palette: MapPalette, callbacks: StageCallbacks, view: ViewMode = 'map') {
    this.elements = elements;
    this.mode = view;
    if (view === 'globe') elements.mapCanvas.style.display = 'none';
    this.map = map;
    this.palette = palette;
    this.callbacks = callbacks;
    this.flat = new FlatMapView(elements.mapCanvas, map);
    this.dotIndexes = map.countries.flatMap((country, index) => (country.dot ? [index] : []));
    this.globeDotIndexes = map.countries.flatMap((country, index) => (country.dot || country.globeDot ? [index] : []));
    this.effects = new EffectsLayer(elements.effectsCanvas);
    const css = getComputedStyle(document.documentElement);
    const mono = css.getPropertyValue('--mono') || 'monospace';
    this.effects.font = `500 11px ${mono}`;
    this.flat.monoFont = mono;
    this.flat.titleFont = css.getPropertyValue('--serif') || 'serif';
    this.flat.labelFont = `500 12px ${css.getPropertyValue('--sans') || 'sans-serif'}`;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const applyMotion = () => {
      this.flat.setReducedMotion(motion.matches);
      this.effects.reducedMotion = motion.matches;
    };
    applyMotion();
    this.listen(motion, 'change', applyMotion);
    this.bindInput();
    this.resize();
    // Mobile browsers can change the page's visible height (toolbars, in-app browsers) without a window resize event.
    const observer = new ResizeObserver(() => this.resize());
    observer.observe(elements.input);
    this.cleanups.push(() => observer.disconnect());
  }

  /* ---------- setup ---------- */

  private listen<K extends string>(target: EventTarget, type: K, handler: (event: never) => void, options?: AddEventListenerOptions): void {
    const listener = handler as EventListener;
    target.addEventListener(type, listener, options);
    this.cleanups.push(() => target.removeEventListener(type, listener, options));
  }

  private bindInput(): void {
    const input = this.elements.input;
    this.listen(input, 'pointerdown', (e: PointerEvent) => {
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.focusMove = null; // The player takes over.
      try {
        input.setPointerCapture(e.pointerId);
      } catch {
        // The pointer is already gone (or synthetic); the gesture still works without capture.
      }
      if (this.touches.size === 2) {
        // A second finger turns the gesture into a pinch: no click, no drag.
        this.press = null;
        this.pinch = this.pinchState();
        return;
      }
      if (this.touches.size === 1) this.press = { travel: 0, lastX: e.clientX, lastY: e.clientY, slop: this.hitAreas[e.pointerType === 'touch' ? 'touch' : 'mouse'].wobble };
    });
    this.listen(input, 'pointermove', (e: PointerEvent) => {
      if (this.touches.has(e.pointerId)) this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pinch) {
        const next = this.pinchState();
        if (next) this.pinchBy(this.pinch, next);
        this.pinch = next;
        return;
      }
      if (this.press) {
        const dx = e.clientX - this.press.lastX;
        const dy = e.clientY - this.press.lastY;
        this.press.lastX = e.clientX;
        this.press.lastY = e.clientY;
        this.press.travel += Math.abs(dx) + Math.abs(dy);
        if (this.press.travel >= this.press.slop) {
          input.classList.add('dragging');
          if (this.mode === 'globe') this.globe?.rotateBy(dx, dy);
          else this.flat.panBy(dx, dy);
          this.invalidate();
        }
      }
      this.trackPointer(e);
    });
    this.listen(input, 'pointerup', (e: PointerEvent) => {
      this.touches.delete(e.pointerId);
      if (this.endPinch()) return;
      if (this.press && this.press.travel < this.press.slop) this.click(e.clientX, e.clientY, e.pointerType === 'touch');
      this.press = null;
      input.classList.remove('dragging');
      this.trackPointer(e);
    });
    this.listen(input, 'pointercancel', (e: PointerEvent) => {
      this.touches.delete(e.pointerId);
      if (this.endPinch()) return;
      this.press = null;
      input.classList.remove('dragging');
    });
    this.listen(input, 'pointerleave', () => {
      this.pointer = null;
      this.hoverDirty = true;
      this.requestFrame();
    });
    this.listen(
      input,
      'wheel',
      (e: WheelEvent) => {
        e.preventDefault();
        this.focusMove = null;
        // Lines (Firefox mouse wheels) become pixels; trackpad pinches (ctrlKey) send tiny deltas, so boost them.
        const delta = e.deltaY * (e.deltaMode === 1 ? 16 : 1) * (e.ctrlKey ? 4 : 1);
        if (this.mode === 'globe') this.globe?.zoomBy(delta);
        else this.flat.zoomAt(e.clientX, e.clientY, delta);
        this.hoverDirty = true;
        this.invalidate();
      },
      { passive: false },
    );
  }

  /** Distance between the first two fingers and their midpoint, or null with fewer than two down. */
  private pinchState(): { distance: number; midX: number; midY: number } | null {
    const [a, b] = [...this.touches.values()];
    if (!a || !b) return null;
    return { distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), midX: (a.x + b.x) / 2, midY: (a.y + b.y) / 2 };
  }

  /** Zoom by how far the fingers spread, and pan or turn by how far their midpoint moved. */
  private pinchBy(from: { distance: number; midX: number; midY: number }, to: { distance: number; midX: number; midY: number }): void {
    const factor = to.distance / from.distance;
    const dx = to.midX - from.midX;
    const dy = to.midY - from.midY;
    if (this.mode === 'globe') {
      this.globe?.scaleBy(factor);
      this.globe?.rotateBy(dx, dy);
    } else {
      this.flat.zoomByFactor(to.midX, to.midY, factor);
      this.flat.panBy(dx, dy);
    }
    this.hoverDirty = true;
    this.invalidate();
  }

  /** After a finger lifts mid-pinch: true if a pinch was on. A finger still down drags on, but lifting it never clicks. */
  private endPinch(): boolean {
    if (!this.pinch) return false;
    if (this.touches.size >= 2) {
      this.pinch = this.pinchState();
      return true;
    }
    this.pinch = null;
    const [rest] = [...this.touches.values()];
    this.press = rest ? { travel: 0, lastX: rest.x, lastY: rest.y, slop: 0 } : null;
    if (!rest) this.elements.input.classList.remove('dragging');
    return true;
  }

  private trackPointer(e: PointerEvent): void {
    if (e.pointerType === 'touch') return;
    this.pointer = this.press && this.press.travel >= this.press.slop ? null : { x: e.clientX, y: e.clientY };
    this.hoverDirty = true;
    this.requestFrame();
  }

  /* ---------- public API ---------- */

  /**
   * Match the drawing to the size the canvases really have on the page. The
   * window's own size can differ from it on phones, which would stretch or
   * squash the picture.
   */
  resize(): void {
    const width = this.elements.input.clientWidth || window.innerWidth;
    const height = this.elements.input.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (width === this.width && height === this.height && dpr === this.dpr) return;
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.flat.resize(this.width, this.height, this.dpr);
    this.effects.resize(this.width, this.height, this.dpr);
    this.globe?.resize(this.width, this.height, this.dpr);
    this.refit();
  }

  /** Re-fit the map to the free area (after a resize or when the options card opens or closes). */
  refit(force = false): void {
    const { area, avoid } = this.callbacks.layout();
    this.flat.fit(area, avoid, force);
    this.invalidate();
  }

  setPalette(palette: MapPalette): void {
    this.palette = palette;
    this.globe?.setPalette(palette);
    this.invalidate();
  }

  /**
   * Which island-panel countries get a dot on the flat map: those whose panel
   * is closed or turned off. (The globe always shows them.)
   */
  setIslandDots(indexes: readonly number[]): void {
    this.islandDots = new Set(indexes);
    this.invalidate();
  }

  setMarks(marks: ReadonlyMap<number, Mark>): void {
    this.marks = marks;
    this.globe?.setMarks(marks);
    this.invalidate();
  }

  /** Lines drawn over the flat map, such as Learn's region outlines. */
  setOverlays(overlays: readonly MapOverlay[]): void {
    this.overlays = overlays;
    this.invalidate();
  }

  /** Country border and coastline widths on the flat map, in screen pixels. */
  setLineWidths(lines: { border: number; coast: number }): void {
    this.flat.lines = { ...lines };
    this.invalidate();
  }

  /** Names placed on the flat map. */
  setLabels(labels: readonly MapLabel[]): void {
    this.labels = labels;
    this.invalidate();
  }

  /** Countries faded nearly into the ocean on the flat map. */
  setFaded(faded: ReadonlySet<number>): void {
    this.faded = faded;
    this.invalidate();
  }

  /** Countries drawn as quiet grey background. */
  setQuiet(quiet: ReadonlySet<number>): void {
    this.quiet = quiet;
    this.globe?.setQuiet(quiet);
    this.invalidate();
  }

  /**
   * Show real stars behind the framed map and around the globe (the quiz's
   * dark theme). The star catalog loads on first use.
   */
  setStars(on: boolean): void {
    this.starsOn = on;
    if (on && !this.stars) {
      this.starsLoading ??= loadStars()
        .then((stars) => {
          this.stars = stars;
          if (!this.destroyed) this.applyStars();
        })
        .catch(() => {
          // The sky is decoration: without it the map works the same.
          this.starsLoading = null;
        });
    }
    this.applyStars();
  }

  private applyStars(): void {
    const stars = this.starsOn ? this.stars : null;
    this.flat.setStars(stars);
    this.globe?.setStars(stars);
    this.invalidate();
  }

  /** Frame the flat map in an oval with a grid (the default), or let the ocean fill the screen. */
  setFramed(framed: boolean): void {
    this.flat.framed = framed;
    this.invalidate();
  }

  /** Limit which countries get a dot; null shows them all. */
  setDotsShown(shown: ((index: number) => boolean) | null): void {
    this.dotShown = shown;
    this.invalidate();
  }

  /** Limit which countries light up under the pointer; null lights up any. */
  setHoverable(hoverable: ((index: number) => boolean) | null): void {
    this.hoverable = hoverable;
    this.syncHover();
  }

  /** How far the flat map can zoom in (1 fits the whole map). */
  setMaxZoom(zoom: number): void {
    this.flat.maxZoom = zoom;
  }

  /** Let clicks and hovers find these territories too. */
  setPickableToo(indexes: readonly number[]): void {
    this.pickableToo = new Set(indexes);
  }

  /**
   * Move the flat map so `box` (map units) fills the free area (or `area`), with
   * a margin (`padding` below 1). Takes `duration` ms; 0 jumps.
   */
  flyTo(box: Rect, padding = 0.9, duration = 900, area: Rect = this.callbacks.layout().area): void {
    this.focusMove = null;
    this.flat.flyTo(box, area, padding, duration);
    this.hoverDirty = true;
    this.invalidate();
  }

  /** Whether the flat map is still moving to a new view. */
  get flying(): boolean {
    return this.flat.flying;
  }

  /** The part of the flat map on screen, in map units. */
  visibleBox(): Rect {
    const [x0, y0] = this.flat.toMap(0, 0);
    const [x1, y1] = this.flat.toMap(this.width, this.height);
    return { x0, y0, x1, y1 };
  }

  setExternalHover(index: number | null): void {
    if (index === this.externalHover) return;
    this.externalHover = index;
    this.syncHover();
  }

  /** The view on screen, or null while the globe it starts on is still loading. */
  get view(): ViewMode | null {
    return this.mode === 'globe' && !this.globe ? null : this.mode;
  }

  /** Switch between the flat map and the globe. The globe code loads on first use. */
  async setView(mode: ViewMode): Promise<void> {
    if (mode === 'globe' && !this.globe) {
      this.globeLoading ??= import('./globe').then(async ({ createGlobe }) => {
        const globe = await createGlobe(this.elements.globeCanvas, this.palette);
        globe.resize(this.width, this.height, this.dpr);
        globe.setMarks(this.marks);
        globe.setQuiet(this.quiet);
        globe.setStars(this.starsOn ? this.stars : null);
        return globe;
      });
      try {
        this.globe = await this.globeLoading;
      } catch (error) {
        this.globeLoading = null;
        throw error;
      }
      if (this.destroyed) return this.globe.dispose();
    }
    this.mode = mode;
    this.elements.globeCanvas.style.display = mode === 'globe' ? 'block' : 'none';
    this.elements.mapCanvas.style.display = mode === 'map' ? 'block' : 'none';
    this.pointerHover = null;
    this.effects.clear();
    this.syncHover();
    this.invalidate();
  }

  addRipple(ripple: Ripple): void {
    this.effects.add(ripple);
    this.requestFrame();
  }

  /**
   * Mark a country with a pulsing ring (the country to name), plus rings at
   * any extra points (its dot in an island panel). Null clears them.
   */
  setBeacon(index: number | null, extra: BeaconPoint[] = []): void {
    if (index === null) {
      this.effects.setBeacons([]);
    } else {
      const anchor = this.anchorFor(index) as Extract<RippleAnchor, { kind: 'place' }>;
      this.effects.setBeacons([() => this.projectAnchor(anchor), ...extra]);
    }
    this.requestFrame();
  }

  /** Turn the globe to a country, or pan the map if the country is out of view. */
  focus(index: number): void {
    const anchor = this.anchorFor(index) as Extract<RippleAnchor, { kind: 'place' }>;
    if (this.mode === 'globe') {
      if (!this.globe) return;
      const [lon, lat] = this.globe.orientation;
      // The short way round.
      const toLon = lon + ((((anchor.lon - lon) % 360) + 540) % 360) - 180;
      this.focusMove = { start: performance.now(), from: [lon, lat], to: [toLon, anchor.lat], done: [0, 0] };
    } else {
      const { area } = this.callbacks.layout();
      const [x, y] = this.flat.toScreen(anchor.mapX, anchor.mapY);
      const margin = 40;
      if (x > area.x0 + margin && x < area.x1 - margin && y > area.y0 + margin && y < area.y1 - margin) return;
      const dx = (area.x0 + area.x1) / 2 - x;
      const dy = (area.y0 + area.y1) / 2 - y;
      this.focusMove = { start: performance.now(), from: [0, 0], to: [dx, dy], done: [0, 0] };
    }
    this.requestFrame();
  }

  /** Advance a focus move; true while it is still going. */
  private stepFocus(now: number): boolean {
    const move = this.focusMove;
    if (!move) return false;
    const t = Math.min(1, (now - move.start) / FOCUS_MS);
    const ease = 1 - (1 - t) ** 3;
    const at = (k: number) => move.from[k] + (move.to[k] - move.from[k]) * ease;
    if (this.mode === 'globe') {
      this.globe?.setOrientation(at(0), at(1));
    } else {
      // The map pans by the change since the last frame.
      this.flat.panBy(at(0) - move.done[0], at(1) - move.done[1]);
      move.done = [at(0), at(1)];
    }
    if (t >= 1) this.focusMove = null;
    this.hoverDirty = true;
    this.dirty = true;
    return this.focusMove !== null;
  }

  clearRipples(): void {
    this.effects.clear();
    this.requestFrame();
  }

  /** A ripple anchor at a country's label point. */
  anchorFor(index: number): RippleAnchor {
    const country = this.map.countries[index];
    // Countries with a dot ripple on the dot.
    if (country.dot) return { kind: 'place', mapX: country.dot[0], mapY: country.dot[1], lon: country.dot[2], lat: country.dot[3] };
    return { kind: 'place', mapX: country.label[0], mapY: country.label[1], lon: country.lonLat[0], lat: country.lonLat[1] };
  }

  /** Where a country's label point is on screen right now (for tests and debugging). */
  screenPointOf(index: number): { x: number; y: number } | null {
    return this.projectAnchor(this.anchorFor(index) as Extract<RippleAnchor, { kind: 'place' }>);
  }

  destroy(): void {
    this.destroyed = true;
    for (const cleanup of this.cleanups) cleanup();
    this.globe?.dispose();
  }

  /* ---------- picking ---------- */

  /** How far from small countries a click still counts, for a mouse or pen and for a finger. */
  setHitAreas(hitAreas: HitAreas): void {
    this.hitAreas = hitAreas;
  }

  /** Where the small countries are on screen: those drawn as a dot, and the parts of the others. */
  smallCountries(): { dots: SnapPoint[]; snapPoints: SnapPoint[] } {
    const globe = this.globe;
    return {
      dots: this.dotPoints(),
      snapPoints: this.snapPoints(
        this.mode === 'map'
          ? null
          : (lon, lat) => {
              const p = globe?.project(lon, lat);
              return p?.visible ? p : null;
            },
      ),
    };
  }

  private pickAt(x: number, y: number, touch = false): Picked | null {
    const { dots, snapPoints } = this.smallCountries();
    const dot = dotAt(dots, { x, y });
    if (dot !== null) return { index: dot, anchor: this.anchorFor(dot) };
    let under: number | null;
    let near: () => number | null;
    let anchor: RippleAnchor;
    if (this.mode === 'globe') {
      const globe = this.globe;
      const lonLat = globe?.lonLatAt(x, y);
      if (!globe || !lonLat) return null;
      const [lon, lat] = lonLat;
      under = globe.countryAt(lon, lat);
      near = () => globe.countryNear(lon, lat, COAST_REACH);
      anchor = { kind: 'place', mapX: NaN, mapY: NaN, lon, lat };
    } else {
      if (!this.flat.contains(x, y)) return null;
      under = this.flat.countryAt(x, y);
      near = () => this.flat.countryNear(x, y, COAST_REACH);
      const [mapX, mapY] = this.flat.toMap(x, y);
      anchor = { kind: 'place', mapX, mapY, lon: NaN, lat: NaN };
    }
    const hits = this.hitAreas[touch ? 'touch' : 'mouse'];
    let index = resolvePick({
      under,
      underPlayable: under !== null && this.isPlayable(under),
      underIsSmall: under !== null && isSmall(this.map, under),
      pointer: { x, y },
      snapPoints,
      dots,
      reach: (i) => hits[smallGroup(i, this.map.countries[i]) ?? 'coastal'],
    });
    if (index !== null && index !== under && dots.some((d) => d.index === index)) return { index, anchor: this.anchorFor(index) };
    // On open water just off a coast, the country it belongs to (a territory there means no pick).
    if (index === null && under === null) index = this.playableOrNull(near());
    return { index, anchor };
  }

  private isPlayable(index: number): boolean {
    return (COUNTRIES[index]?.playable ?? false) || this.pickableToo.has(index);
  }

  private playableOrNull(index: number | null): number | null {
    return index !== null && this.isPlayable(index) ? index : null;
  }

  /** Where each visible map dot is on screen. */
  private dotPoints(): SnapPoint[] {
    const points: SnapPoint[] = [];
    if (this.mode === 'globe') {
      for (const index of this.globeDotIndexes) {
        if (this.dotShown && !this.dotShown(index)) continue;
        const country = this.map.countries[index];
        const [lon, lat] = country.dot ? [country.dot[2], country.dot[3]] : country.lonLat;
        const p = this.globe?.project(lon, lat);
        if (p?.visible) points.push({ index, x: p.x, y: p.y });
      }
      return points;
    }
    for (const index of this.dotIndexes) {
      if (this.dotShown && !this.dotShown(index)) continue;
      const [x, y] = this.flat.toScreen(this.map.countries[index].dot![0], this.map.countries[index].dot![1]);
      points.push({ index, x, y });
    }
    // Islands whose panel is closed sit on their label point.
    for (const index of this.islandDots) {
      if (this.dotShown && !this.dotShown(index)) continue;
      const [x, y] = this.flat.toScreen(...this.map.countries[index].label);
      points.push({ index, x, y });
    }
    return points;
  }

  private snapPoints(projectGlobe: ((lon: number, lat: number) => { x: number; y: number } | null) | null): SnapPoint[] {
    const points: SnapPoint[] = [];
    this.map.countries.forEach((country, index) => {
      // Countries with a dot are picked by the dot alone.
      if (country.dot || (country.globeDot && (projectGlobe || this.islandDots.has(index)))) return;
      for (const [mapX, mapY, lon, lat] of country.snap ?? []) {
        if (projectGlobe) {
          const p = projectGlobe(lon, lat);
          if (p) points.push({ index, x: p.x, y: p.y });
        } else {
          const [x, y] = this.flat.toScreen(mapX, mapY);
          points.push({ index, x, y });
        }
      }
    });
    return points;
  }

  private click(x: number, y: number, touch: boolean): void {
    const picked = this.pickAt(x, y, touch);
    if (picked) this.callbacks.onPick(picked.index, picked.anchor);
  }

  private updatePointerHover(): void {
    this.hoverDirty = false;
    const picked = this.pointer ? this.pickAt(this.pointer.x, this.pointer.y) : null;
    const next = picked?.index ?? null;
    if (next === this.pointerHover) return;
    this.pointerHover = next;
    this.callbacks.onHover(next, picked?.anchor ?? null);
    this.syncHover();
  }

  /** The country drawn as hovered. */
  private get hover(): number | null {
    const index = this.externalHover ?? this.pointerHover;
    return index !== null && this.hoverable && !this.hoverable(index) ? null : index;
  }

  private syncHover(): void {
    this.globe?.setHover(this.mode === 'globe' ? this.hover : null);
    this.invalidate();
  }

  /* ---------- rendering ---------- */

  private invalidate(): void {
    this.dirty = true;
    this.requestFrame();
  }

  private requestFrame(): void {
    if (this.frameRequested || this.destroyed) return;
    this.frameRequested = true;
    requestAnimationFrame((now) => this.frame(now));
  }

  /** Called when finer map detail has loaded. */
  detailLoaded(): void {
    this.invalidate();
  }

  private projectAnchor = (anchor: Extract<RippleAnchor, { kind: 'place' }>): { x: number; y: number } | null => {
    if (this.mode === 'globe') {
      if (!this.globe || Number.isNaN(anchor.lon)) return null;
      const p = this.globe.project(anchor.lon, anchor.lat);
      return p.visible ? p : null;
    }
    if (Number.isNaN(anchor.mapX)) return null;
    const [x, y] = this.flat.toScreen(anchor.mapX, anchor.mapY);
    return { x, y };
  };

  private frame(now: number): void {
    this.frameRequested = false;
    if (this.destroyed) return;
    let animating = false;
    const elapsed = this.lastFrame ? now - this.lastFrame : 16;
    this.lastFrame = now;
    if (this.stepFocus(now)) animating = true;
    if (this.mode === 'map' && this.flat.step(elapsed)) {
      animating = true;
      this.dirty = true;
      this.hoverDirty = true;
    }
    if (this.hoverDirty) this.updatePointerHover();
    const drawn = this.dirty;
    if (this.dirty) {
      this.dirty = false;
      if (this.mode === 'map') this.flat.draw({ marks: this.marks, hover: this.hover, palette: this.palette, overlays: this.overlays, labels: this.labels, faded: this.faded, quiet: this.quiet });
      else this.globe?.render();
      this.placeMarkers();
      this.callbacks.onDraw?.();
    }
    // The effects layer also carries the map dots, so it redraws whenever the map does.
    if (drawn || this.effects.active) {
      const hover = this.hover;
      const dots: MapDot[] = this.dotPoints().map(({ index, x, y }) => ({ x, y, mark: this.marks.get(index), hovered: hover === index }));
      this.effects.draw(now, this.projectAnchor, this.palette, dots);
      animating ||= this.effects.active;
    }
    if (animating) this.requestFrame();
    else this.lastFrame = 0;
  }

  private placeMarkers(): void {
    const set = (direction: Direction, x: number, y: number) => {
      const el = this.elements.markers?.[direction];
      if (!el) return;
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    };
    // Letters stay on screen, even where the map or globe runs past its edges (a phone's narrow width).
    const clampX = (x: number) => Math.max(14, Math.min(this.width - 14, x));
    const clampY = (y: number, top = 10) => Math.max(top, Math.min(this.height - 10, y));
    if (this.mode === 'globe') {
      if (!this.globe) return;
      const points = this.globe.compass();
      for (const direction of ['N', 'S', 'E', 'W'] as const) set(direction, clampX(points[direction].x), clampY(points[direction].y));
      return;
    }
    const b = this.flat.bounds();
    const { area } = this.callbacks.layout();
    const top = area.y0 - MARKER_OFFSET;
    const midX = (clampX(b.x0) + clampX(b.x1)) / 2;
    const midY = (clampY(b.y0, top) + clampY(b.y1, top)) / 2;
    set('N', midX, clampY(b.y0 - 12, top));
    set('S', midX, clampY(b.y1 + 11, top));
    set('W', clampX(b.x0 - MARKER_OFFSET), midY);
    set('E', clampX(b.x1 + MARKER_OFFSET), midY);
  }
}
