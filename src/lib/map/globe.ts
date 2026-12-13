/**
 * The 3D globe. Loaded with a dynamic import only when the player picks
 * GLOBE, so Three.js and the globe data stay out of the first page load.
 *
 * The sphere is textured from an equirectangular canvas. That space is linear
 * in longitude and latitude, so the same paths are used for picking.
 */
import {
  BackSide,
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Raycaster,
  SRGBColorSpace,
  Scene,
  SphereGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import globeUrl from '#data/generated/globe.json?url';
import { markFill, type Mark, type MapPalette } from './palette';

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
/** The globe sits this many pixels below the screen center, leaving room for the header. */
const VERTICAL_OFFSET = 50;
const MIN_DISTANCE = 2.2;
const MAX_DISTANCE = 9;
/** Camera distance change per pixel of wheel delta: about ×1.18 per notch, which feels like the flat map's ×1.3. */
const GLOBE_ZOOM_SENSITIVITY = Math.log(1.3) / 160;
const MAX_LATITUDE = 85;
const HOVER_TEXTURE_WIDTH = 2048;
const DEG = Math.PI / 180;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export class GlobeView {
  private readonly data: GlobeData;
  private readonly fills: Path2D[];
  private readonly outlines: Path2D[];
  private readonly borders: Path2D;
  private readonly coast: Path2D;
  private readonly graticule: Path2D;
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

  private width = 1;
  private height = 1;
  private longitude = -20;
  private latitude = 20;
  private distance = 5.2;
  private palette: MapPalette;
  private marks: ReadonlyMap<number, Mark> = new Map();
  private hover: number | null = null;

  constructor(canvas: HTMLCanvasElement, data: GlobeData, palette: MapPalette) {
    this.data = data;
    this.palette = palette;
    this.fills = data.fills.map((d) => new Path2D(d));
    this.outlines = data.outlines.map((d) => new Path2D(d));
    this.borders = new Path2D(data.borders);
    this.coast = new Path2D(data.coast);
    this.graticule = new Path2D(data.graticule);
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
      new SphereGeometry(1.001, 96, 64),
      new MeshBasicMaterial({ map: this.hoverTexture, transparent: true, depthWrite: false }),
    );
    this.hoverMesh.visible = false;
    this.sphere.add(this.hoverMesh);

    this.rim = new Mesh(new SphereGeometry(1.006, 96, 64), new MeshBasicMaterial({ color: palette.edge, side: BackSide }));
    this.tilt.add(this.sphere, this.rim);
    this.scene.add(this.tilt);
    this.paintBase();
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
    c.strokeStyle = p.grid;
    c.lineWidth = 1.2 / scale;
    c.stroke(this.graticule);
    c.fillStyle = p.land;
    for (const path of this.fills) c.fill(path, 'evenodd');
    c.strokeStyle = p.border;
    c.lineWidth = 0.6;
    c.stroke(this.borders);
    c.strokeStyle = p.coast;
    c.lineWidth = 0.7;
    c.stroke(this.coast);
    this.rim.material.color.set(p.edge);
    this.paintMarks();
  }

  private paintMarks(): void {
    const c = this.textureCanvas.getContext('2d')!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.baseCanvas, 0, 0);
    const scale = this.textureWidth / this.data.width;
    c.setTransform(scale, 0, 0, scale, 0, 0);
    for (const [index, mark] of this.marks) {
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
      c.strokeStyle = this.palette.coast;
      c.lineWidth = 0.8 / scale;
      c.stroke(this.outlines[this.hover]);
    }
    this.hoverTexture.needsUpdate = true;
    this.hoverMesh.visible = this.hover !== null;
  }

  /* ---------- camera ---------- */

  resize(width: number, height: number, dpr: number): void {
    this.width = width;
    this.height = height;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.setViewOffset(width, height, 0, -VERTICAL_OFFSET, width, height);
    this.camera.updateProjectionMatrix();
  }

  /** Pick a camera distance so the globe fills the free area (below the header, above the bottom). */
  fitDistance(): void {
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
    this.distance = clamp(this.distance * Math.exp(deltaY * GLOBE_ZOOM_SENSITIVITY), MIN_DISTANCE, MAX_DISTANCE);
  }

  /** Grow the globe's on-screen size by `factor` (a two-finger pinch). */
  scaleBy(factor: number): void {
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

  /** Screen positions of the N, S, E and W markers around the globe's edge. */
  compass(): Record<'N' | 'S' | 'E' | 'W', { x: number; y: number }> {
    this.updateOrientation();
    const north = new Vector3(0, 1, 0);
    this.sphere.localToWorld(north);
    north.project(this.camera);
    let dx = (north.x * this.width) / 2;
    let dy = (-north.y * this.height) / 2 - VERTICAL_OFFSET;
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
    const cy = this.height / 2 + VERTICAL_OFFSET;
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
    this.renderer.dispose();
  }
}

export async function createGlobe(canvas: HTMLCanvasElement, palette: MapPalette): Promise<GlobeView> {
  const response = await fetch(globeUrl);
  if (!response.ok) throw new Error('Could not load the globe');
  return new GlobeView(canvas, (await response.json()) as GlobeData, palette);
}
