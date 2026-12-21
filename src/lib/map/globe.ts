/**
 * The 3D globe. Loaded with a dynamic import only when the player picks
 * GLOBE, so Three.js and the globe data stay out of the first page load.
 *
 * The sphere is textured from an equirectangular canvas. That space is linear
 * in longitude and latitude, so the same paths are used for picking. The
 * texture holds only fills; borders, coastlines and the grid are real 3D
 * lines, so they stay sharp and hairline-thin at every zoom.
 */
import {
  BackSide,
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Points,
  Raycaster,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { sphereSegments } from './globeLines';
import { nearestShape } from './nearestShape';
import globeUrl from '#data/generated/globe.json?url';
import { ICE_SHEETS, landTones, markFill, type Mark, type MapPalette } from './palette';
import { SIDEREAL_ANGLE, STAR_STRIDE, starLook, type StarData } from './stars';

interface GlobeData {
  width: number;
  height: number;
  bboxes: [number, number, number, number][];
  fills: string[];
  outlines: string[];
  borders: string;
  coast: string;
  graticule: string;
}

export interface ScreenPoint {
  x: number;
  y: number;
  visible: boolean;
}

const FIELD_OF_VIEW = 30;
const HALF_FOV = (FIELD_OF_VIEW / 2) * (Math.PI / 180);
/**
 * How far below the screen center the globe sits, leaving room for the header.
 * Phones (the same sizes as the quiz's globe-only rule) have the quiz card
 * along the bottom, so there the globe sits a little above center instead.
 */
const VERTICAL_OFFSET = 50;
const PHONE_VERTICAL_OFFSET = -20;
const PHONE_QUERY = '(max-width: 640px), (max-height: 500px)';
const MIN_DISTANCE = 2.2;
const MAX_DISTANCE = 9;
/** Camera distance change per pixel of wheel delta: about ×1.18 per notch, which feels like the flat map's ×1.3. */
const GLOBE_ZOOM_SENSITIVITY = Math.log(1.3) / 160;
const MAX_LATITUDE = 85;
const HOVER_TEXTURE_WIDTH = 2048;
/** Lines sit just above the hover fill (radius 1.0005), so it never tints them. */
const LINE_RADIUS = 1.001;
/** Line widths in CSS pixels, as on the flat map (never thinner than one device pixel). */
const LINE_WIDTHS = { grid: 0.6, border: 0.7, coast: 0.65, hover: 0.8 } as const;
type LineKind = keyof typeof LINE_WIDTHS;
const DEG = Math.PI / 180;
/** The sky's radius: far enough that zooming barely shifts the stars, inside the camera's far plane. */
const SKY_RADIUS = 50;

/** Round, soft-edged stars of a fixed screen size, whatever the distance. */
const STAR_VERTEX = /* glsl */ `
  attribute float size;
  attribute vec4 tint;
  uniform float pixelRatio;
  varying vec4 vTint;
  varying float vEdge;
  void main() {
    vTint = tint;
    // One extra pixel around each star leaves room for a smooth edge.
    vEdge = size / (size + 1.0);
    gl_PointSize = (size + 1.0) * pixelRatio;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const STAR_FRAGMENT = /* glsl */ `
  varying vec4 vTint;
  varying float vEdge;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = vTint.a * clamp((vEdge - d) / (1.0 - vEdge) + 0.5, 0.0, 1.0);
    if (a <= 0.0) discard;
    gl_FragColor = vec4(vTint.rgb, a);
  }
`;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export class GlobeView {
  private readonly data: GlobeData;
  private readonly fills: Path2D[];
  private readonly hitContext: CanvasRenderingContext2D;

  private readonly renderer: WebGLRenderer;
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 100);
  private readonly scene = new Scene();
  private readonly tilt = new Group();
  private readonly sphere: Mesh<SphereGeometry, MeshBasicMaterial>;
  private readonly hoverMesh: Mesh<SphereGeometry, MeshBasicMaterial>;
  private readonly rim: Mesh<SphereGeometry, MeshBasicMaterial>;
  private readonly textureWidth: number;
  private readonly baseCanvas = document.createElement('canvas');
  private readonly textureCanvas = document.createElement('canvas');
  private readonly texture: CanvasTexture;
  private readonly hoverCanvas = document.createElement('canvas');
  private readonly hoverTexture: CanvasTexture;
  private readonly raycaster = new Raycaster();

  /** Pixels below the screen center (see VERTICAL_OFFSET); set on each resize. */
  private offset = VERTICAL_OFFSET;
  /** Whether the player has zoomed, so resizing keeps their zoom. */
  private zoomed = false;
  private width = 1;
  private height = 1;
  private longitude = -20;
  private latitude = 20;
  private distance = 5.2;
  private palette: MapPalette;
  private marks: ReadonlyMap<number, Mark> = new Map();
  private quiet: ReadonlySet<number> = new Set();
  private hover: number | null = null;
  private dpr = 1;
  private readonly lines: Record<Exclude<LineKind, 'hover'>, LineSegments2>;
  private hoverLine: LineSegments2 | null = null;
  private sky: Points<BufferGeometry, ShaderMaterial> | null = null;
  private stars: StarData | null = null;

  constructor(canvas: HTMLCanvasElement, data: GlobeData, palette: MapPalette) {
    this.data = data;
    this.palette = palette;
    this.fills = data.fills.map((d) => new Path2D(d));
    const hitContext = document.createElement('canvas').getContext('2d');
    if (!hitContext) throw new Error('Canvas is not supported');
    this.hitContext = hitContext;

    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.textureWidth = Math.min(4096, this.renderer.capabilities.maxTextureSize);
    for (const c of [this.baseCanvas, this.textureCanvas]) {
      c.width = this.textureWidth;
      c.height = this.textureWidth / 2;
    }
    this.texture = new CanvasTexture(this.textureCanvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.sphere = new Mesh(new SphereGeometry(1, 96, 64), new MeshBasicMaterial({ map: this.texture }));

    this.hoverCanvas.width = HOVER_TEXTURE_WIDTH;
    this.hoverCanvas.height = HOVER_TEXTURE_WIDTH / 2;
    this.hoverTexture = new CanvasTexture(this.hoverCanvas);
    this.hoverTexture.colorSpace = SRGBColorSpace;
    this.hoverMesh = new Mesh(
      new SphereGeometry(1.0005, 96, 64),
      new MeshBasicMaterial({ map: this.hoverTexture, transparent: true, depthWrite: false }),
    );
    this.hoverMesh.visible = false;
    this.sphere.add(this.hoverMesh);

    this.lines = {
      grid: this.makeLine(data.graticule, 'grid'),
      border: this.makeLine(data.borders, 'border'),
      coast: this.makeLine(data.coast, 'coast'),
    };
    this.sphere.add(this.lines.grid, this.lines.border, this.lines.coast);

    this.rim = new Mesh(new SphereGeometry(1.006, 96, 64), new MeshBasicMaterial({ color: palette.edge, side: BackSide }));
    this.tilt.add(this.sphere, this.rim);
    this.scene.add(this.tilt);
    this.paintBase();
  }

  /* ---------- lines ---------- */

  private makeLine(path: string, kind: LineKind): LineSegments2 {
    const geometry = new LineSegmentsGeometry();
    geometry.setPositions(sphereSegments(path, this.data.width, this.data.height, LINE_RADIUS));
    const line = new LineSegments2(geometry, new LineMaterial({ color: this.lineColor(kind), worldUnits: false }));
    this.sizeLine(line, kind);
    return line;
  }

  private lineColor(kind: LineKind): string {
    const p = this.palette;
    return kind === 'grid' ? p.grid : kind === 'border' ? p.border : p.coast;
  }

  private sizeLine(line: LineSegments2, kind: LineKind): void {
    line.material.linewidth = Math.max(LINE_WIDTHS[kind], 1 / this.dpr);
    line.material.resolution.set(this.width, this.height);
  }

  private disposeLine(line: LineSegments2): void {
    line.geometry.dispose();
    line.material.dispose();
  }

  /* ---------- texture ---------- */

  private paintBase(): void {
    const c = this.baseCanvas.getContext('2d')!;
    const p = this.palette;
    const scale = this.textureWidth / this.data.width;
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.fillStyle = p.ocean;
    c.fillRect(0, 0, this.data.width, this.data.height);
    c.fillStyle = p.land;
    for (const path of this.fills) c.fill(path, 'evenodd');
    for (const tone of landTones(p)) {
      c.fillStyle = tone.color;
      for (const index of tone.indexes) if (this.fills[index]) c.fill(this.fills[index], 'evenodd');
    }
    if (p.ice !== p.land) {
      c.fillStyle = p.ice;
      for (const index of ICE_SHEETS) c.fill(this.fills[index], 'evenodd');
    }
    this.rim.material.color.set(p.edge);
    for (const kind of ['grid', 'border', 'coast'] as const) this.lines[kind].material.color.set(this.lineColor(kind));
    this.hoverLine?.material.color.set(this.lineColor('hover'));
    this.paintMarks();
  }

  private paintMarks(): void {
    const c = this.textureCanvas.getContext('2d')!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.baseCanvas, 0, 0);
    const scale = this.textureWidth / this.data.width;
    c.setTransform(scale, 0, 0, scale, 0, 0);
    // Where the theme has its own ice color, Greenland and Antarctica keep it under any shading (Learn's faint and quiet land).
    const iced = this.palette.ice !== this.palette.land;
    const shaded = (index: number) => !(iced && ICE_SHEETS.includes(index));
    c.fillStyle = this.palette.mutedFill;
    for (const index of this.quiet) if (shaded(index)) c.fill(this.fills[index], 'evenodd');
    for (const [index, mark] of this.marks) {
      if (!shaded(index)) continue;
      c.fillStyle = markFill(this.palette, mark);
      c.fill(this.fills[index], 'evenodd');
    }
    this.texture.needsUpdate = true;
  }

  setPalette(palette: MapPalette): void {
    this.palette = palette;
    this.paintBase();
    this.paintHover();
  }

  setMarks(marks: ReadonlyMap<number, Mark>): void {
    this.marks = new Map(marks);
    this.paintMarks();
  }

  /** Countries painted as quiet grey background. */
  setQuiet(quiet: ReadonlySet<number>): void {
    this.quiet = quiet;
    this.paintMarks();
  }

  setHover(index: number | null): void {
    if (index === this.hover) return;
    this.hover = index;
    this.paintHover();
  }

  private paintHover(): void {
    const c = this.hoverCanvas.getContext('2d')!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.hoverCanvas.width, this.hoverCanvas.height);
    if (this.hover !== null) {
      const scale = HOVER_TEXTURE_WIDTH / this.data.width;
      c.setTransform(scale, 0, 0, scale, 0, 0);
      c.fillStyle = this.palette.hover;
      c.fill(this.fills[this.hover], 'evenodd');
    }
    this.hoverTexture.needsUpdate = true;
    this.hoverMesh.visible = this.hover !== null;
    // The hovered country's outline, as a sharp line like the borders.
    if (this.hoverLine) {
      this.sphere.remove(this.hoverLine);
      this.disposeLine(this.hoverLine);
      this.hoverLine = null;
    }
    if (this.hover !== null) {
      this.hoverLine = this.makeLine(this.data.outlines[this.hover], 'hover');
      this.sphere.add(this.hoverLine);
    }
  }

  /* ---------- stars ---------- */

  /** Show the night sky around the globe, or none (null). It turns with the Earth. */
  setStars(stars: StarData | null): void {
    if (stars && stars !== this.stars) {
      this.disposeSky();
      this.sky = this.makeSky(stars);
      this.sphere.add(this.sky);
    }
    this.stars = stars ?? this.stars;
    if (this.sky) this.sky.visible = stars !== null;
  }

  private makeSky(stars: StarData): Points<BufferGeometry, ShaderMaterial> {
    const count = stars.length / STAR_STRIDE;
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const tints = new Float32Array(count * 4);
    for (let n = 0; n < count; n++) {
      const i = n * STAR_STRIDE;
      // The same frame as project(): longitude from the star's right ascension, latitude from its declination.
      const a = (stars[i] - SIDEREAL_ANGLE) * DEG;
      const b = stars[i + 1] * DEG;
      positions.set([Math.cos(b) * Math.cos(a) * SKY_RADIUS, Math.sin(b) * SKY_RADIUS, -Math.cos(b) * Math.sin(a) * SKY_RADIUS], n * 3);
      const look = starLook(stars[i + 2], stars[i + 3]);
      sizes[n] = look.size;
      tints.set([look.r / 255, look.g / 255, look.b / 255, look.alpha], n * 4);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('size', new Float32BufferAttribute(sizes, 1));
    geometry.setAttribute('tint', new Float32BufferAttribute(tints, 4));
    const material = new ShaderMaterial({
      vertexShader: STAR_VERTEX,
      fragmentShader: STAR_FRAGMENT,
      uniforms: { pixelRatio: { value: this.dpr } },
      transparent: true,
      depthWrite: false,
    });
    return new Points(geometry, material);
  }

  private disposeSky(): void {
    if (!this.sky) return;
    this.sphere.remove(this.sky);
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    this.sky = null;
  }

  /* ---------- camera ---------- */

  resize(width: number, height: number, dpr: number): void {
    this.offset = window.matchMedia(PHONE_QUERY).matches ? PHONE_VERTICAL_OFFSET : VERTICAL_OFFSET;
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    for (const kind of ['grid', 'border', 'coast'] as const) this.sizeLine(this.lines[kind], kind);
    if (this.hoverLine) this.sizeLine(this.hoverLine, 'hover');
    if (this.sky) this.sky.material.uniforms.pixelRatio.value = dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.setViewOffset(width, height, 0, -this.offset, width, height);
    this.camera.updateProjectionMatrix();
    // Keep filling the free area as the screen changes, unless the player chose a zoom.
    if (!this.zoomed) this.fitDistance();
  }

  /** Pick a camera distance so the globe fills the free area (below the header, above the bottom). */
  private fitDistance(): void {
    const radius = Math.max(100, Math.min((this.height - 196) / 2, this.width * 0.43));
    this.distance = clamp(1 / Math.sin(Math.atan((radius * Math.tan(HALF_FOV)) / (this.height / 2))), MIN_DISTANCE, MAX_DISTANCE);
  }

  /** On-screen radius of the globe in pixels. */
  screenRadius(): number {
    return ((this.height / 2) * Math.tan(Math.asin(1 / this.distance))) / Math.tan(HALF_FOV);
  }

  rotateBy(dx: number, dy: number): void {
    const degreesPerPixel = 57.3 / this.screenRadius();
    this.longitude -= dx * degreesPerPixel;
    this.latitude = clamp(this.latitude + dy * degreesPerPixel, -MAX_LATITUDE, MAX_LATITUDE);
  }

  zoomBy(deltaY: number): void {
    this.zoomed = true;
    this.distance = clamp(this.distance * Math.exp(deltaY * GLOBE_ZOOM_SENSITIVITY), MIN_DISTANCE, MAX_DISTANCE);
  }

  /** The longitude and latitude at the middle of the view. */
  get orientation(): [number, number] {
    return [this.longitude, this.latitude];
  }

  setOrientation(longitude: number, latitude: number): void {
    this.longitude = longitude;
    this.latitude = clamp(latitude, -MAX_LATITUDE, MAX_LATITUDE);
  }

  /** Grow the globe's on-screen size by `factor` (a two-finger pinch). */
  scaleBy(factor: number): void {
    this.zoomed = true;
    const radius = this.screenRadius() * factor;
    const distance = 1 / Math.sin(Math.atan((radius * Math.tan(HALF_FOV)) / (this.height / 2)));
    this.distance = clamp(distance, MIN_DISTANCE, MAX_DISTANCE);
  }

  private updateOrientation(): void {
    this.tilt.rotation.x = this.latitude * DEG;
    this.sphere.rotation.y = -Math.PI / 2 - this.longitude * DEG;
    this.camera.position.z = this.distance;
    this.tilt.updateMatrixWorld(true);
  }

  render(): void {
    this.updateOrientation();
    this.renderer.render(this.scene, this.camera);
  }

  /* ---------- coordinates and picking ---------- */

  project(lon: number, lat: number): ScreenPoint {
    const a = lon * DEG;
    const b = lat * DEG;
    const v = new Vector3(Math.cos(b) * Math.cos(a), Math.sin(b), -Math.cos(b) * Math.sin(a));
    this.sphere.localToWorld(v);
    const visible = v.z * this.distance > 1.001;
    v.project(this.camera);
    return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height, visible };
  }

  /** Longitude and latitude under a screen point, or null when off the globe. */
  lonLatAt(x: number, y: number): [number, number] | null {
    this.updateOrientation();
    this.raycaster.setFromCamera(new Vector2((x / this.width) * 2 - 1, -((y / this.height) * 2 - 1)), this.camera);
    const hit = this.raycaster.intersectObject(this.sphere, false)[0];
    if (!hit) return null;
    const p = this.sphere.worldToLocal(hit.point.clone());
    return [Math.atan2(-p.z, p.x) / DEG, Math.asin(clamp(p.y / p.length(), -1, 1)) / DEG];
  }

  /** Index of the country (or territory) at a longitude and latitude. */
  countryAt(lon: number, lat: number): number | null {
    const x = ((lon + 180) / 360) * this.data.width;
    const y = ((90 - lat) / 180) * this.data.height;
    for (let i = 0; i < this.fills.length; i++) {
      const [x0, y0, x1, y1] = this.data.bboxes[i];
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      if (this.hitContext.isPointInPath(this.fills[i], x, y, 'evenodd')) return i;
    }
    return null;
  }

  /**
   * The country (or territory) nearest a longitude and latitude, if one lies
   * within `reach` screen pixels (measured at the globe's middle). Shapes are
   * redrawn in local degrees, so the reach is round on the globe, not stretched.
   */
  countryNear(lon: number, lat: number, reach: number): number | null {
    const reachDegrees = (reach / this.screenRadius()) * (180 / Math.PI);
    const cosLat = Math.max(0.15, Math.cos(lat * DEG));
    const kx = this.data.width / 360;
    const ky = this.data.height / 180;
    const x = ((lon + 180) / 360) * this.data.width;
    const y = ((90 - lat) / 180) * this.data.height;
    const reachX = (reachDegrees / cosLat) * kx;
    const reachY = reachDegrees * ky;
    const toDegrees = new DOMMatrix([cosLat / kx, 0, 0, 1 / ky, 0, 0]);
    const shapes: Path2D[] = [];
    const indexes: number[] = [];
    for (let i = 0; i < this.fills.length; i++) {
      const [x0, y0, x1, y1] = this.data.bboxes[i];
      if (x < x0 - reachX || x > x1 + reachX || y < y0 - reachY || y > y1 + reachY) continue;
      const shape = new Path2D();
      shape.addPath(this.fills[i], toDegrees);
      shapes.push(shape);
      indexes.push(i);
    }
    const found = nearestShape(this.hitContext, shapes, null, (x * cosLat) / kx, y / ky, reachDegrees);
    return found === null ? null : indexes[found];
  }

  /** Screen positions of the N, S, E and W markers around the globe's edge. */
  compass(): Record<'N' | 'S' | 'E' | 'W', { x: number; y: number }> {
    this.updateOrientation();
    const north = new Vector3(0, 1, 0);
    this.sphere.localToWorld(north);
    north.project(this.camera);
    let dx = (north.x * this.width) / 2;
    let dy = (-north.y * this.height) / 2 - this.offset;
    const length = Math.hypot(dx, dy);
    if (length < 1) {
      dx = 0;
      dy = -1;
    } else {
      dx /= length;
      dy /= length;
    }
    const r = this.screenRadius() + 16;
    const cx = this.width / 2;
    const cy = this.height / 2 + this.offset;
    return {
      N: { x: cx + dx * r, y: cy + dy * r },
      S: { x: cx - dx * r, y: cy - dy * r },
      E: { x: cx - dy * r, y: cy + dx * r },
      W: { x: cx + dy * r, y: cy - dx * r },
    };
  }

  dispose(): void {
    this.texture.dispose();
    this.hoverTexture.dispose();
    this.sphere.geometry.dispose();
    this.sphere.material.dispose();
    this.hoverMesh.geometry.dispose();
    this.hoverMesh.material.dispose();
    this.rim.geometry.dispose();
    this.rim.material.dispose();
    for (const line of [...Object.values(this.lines), this.hoverLine]) if (line) this.disposeLine(line);
    this.disposeSky();
    this.renderer.dispose();
  }
}

export async function createGlobe(canvas: HTMLCanvasElement, palette: MapPalette): Promise<GlobeView> {
  const response = await fetch(globeUrl);
  if (!response.ok) throw new Error('Could not load the globe');
  return new GlobeView(canvas, (await response.json()) as GlobeData, palette);
}
