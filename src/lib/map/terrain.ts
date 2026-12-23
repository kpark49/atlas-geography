/**
 * The Andes in 3D: the lesson's map laid on a table, with the mountains rising
 * out of it as the camera tilts down. It opens looking straight down, lined up
 * with the flat map behind it, so the two can cross-fade.
 *
 * The heights are modelled, not measured: a ridge along the hand-placed crest
 * in learning/landmarks.ts, roughened with noise. It shows where the range
 * runs, not how high any one place is.
 */
import * as THREE from 'three';
import { FlatMapView, type FlatMapDrawState, type Rect } from './flatMap.ts';
import type { MapData } from './mapData.ts';

type Point = readonly [number, number];

const FIELD_OF_VIEW = 35;
/** How far the camera leans over (radians). */
const TILT = 0.95;
const TILT_MS = 1700;
const RISE_MS = 1900;
/** Ridge height and half-width, in map units. Exaggerated many times over, so it reads at this scale. */
const PEAK = 8.5;
const HALF_WIDTH = 6;
const TEXTURE_WIDTH = 2048;

export interface TerrainOptions {
  map: MapData;
  /** The flat map as it looks now. */
  look: FlatMapDrawState;
  /** What the flat map shows on screen, in map units. */
  view: Rect;
  crest: readonly Point[];
  /** Land the mountains may cover. */
  land: Path2D;
  /** Called each frame with where the range's name goes on screen. */
  onFrame(label: { x: number; y: number }): void;
}

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

/** Repeatable smooth noise, 0 to 1. */
function noise(x: number, y: number): number {
  const corner = (i: number, j: number) => {
    const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [x - i, y - j].map((t) => t * t * (3 - 2 * t));
  return (corner(i, j) * (1 - u) + corner(i + 1, j) * u) * (1 - v) + (corner(i, j + 1) * (1 - u) + corner(i + 1, j + 1) * u) * v;
}

/** Height of the modelled range at a place, 0 (flat) to about 1. */
export function heightAt(x: number, y: number, crest: readonly Point[]): number {
  let nearest = Infinity;
  let along = 0;
  for (let i = 1; i < crest.length; i++) {
    const [ax, ay] = crest[i - 1];
    const [bx, by] = crest[i];
    const [dx, dy] = [bx - ax, by - ay];
    const t = clamp01(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy));
    const distance = Math.hypot(x - ax - dx * t, y - ay - dy * t);
    if (distance < nearest) [nearest, along] = [distance, (i - 1 + t) / (crest.length - 1)];
  }
  if (nearest > HALF_WIDTH * 2.4) return 0;
  // Broadest around the high plateau of Bolivia, lower toward both ends.
  const width = HALF_WIDTH * (0.75 + 0.5 * Math.exp(-(((along - 0.48) / 0.16) ** 2)));
  const profile = Math.exp(-((nearest / width) ** 2) * 1.4) * Math.min(1, along * 9 + 0.35, (1 - along) * 5 + 0.35);
  // Three sizes of ridge line, so no two stretches look alike.
  const ridge = (scale: number, shift: number) => 1 - Math.abs(2 * noise(x * scale + shift, y * scale) - 1);
  return profile * (0.25 + 0.42 * ridge(0.22, 7) ** 1.5 + 0.33 * ridge(0.5, 31) + 0.16 * ridge(1.15, 90));
}

export class TerrainView {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 1, 4000);
  private readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly range: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly options: TerrainOptions;
  private readonly reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly start = performance.now();
  private frame = 0;

  /** Throws when the browser has no WebGL. */
  constructor(canvas: HTMLCanvasElement, options: TerrainOptions) {
    this.options = options;
    const { crest, view, look } = options;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    const ocean = new THREE.Color(look.palette.ocean);
    this.scene.background = ocean;

    // A sheet of the map around the range, wide enough to fill the tilted view.
    const xs = crest.map((p) => p[0]);
    const ys = crest.map((p) => p[1]);
    const box: Rect = {
      x0: Math.min(view.x0, Math.min(...xs) - 110),
      x1: Math.max(view.x1, Math.max(...xs) + 150),
      y0: Math.min(view.y0, Math.min(...ys) - 130),
      y1: Math.max(view.y1, Math.max(...ys) + 30),
    };
    const [width, depth] = [box.x1 - box.x0, box.y1 - box.y0];
    const distance = this.overheadDistance();
    this.scene.fog = new THREE.Fog(ocean, distance * 1.15, distance * 2.1);

    // Fine enough for the ridges, whatever the sheet's size.
    const columns = Math.min(640, Math.ceil(width * 1.7));
    const rows = Math.min(520, Math.ceil(depth * 1.7));
    const geometry = new THREE.PlaneGeometry(width, depth, columns, rows);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate((box.x0 + box.x1) / 2, 0, (box.y0 + box.y1) / 2);
    const position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) position.setY(i, heightAt(position.getX(i), position.getZ(i), crest) * PEAK);
    geometry.computeBoundingSphere();

    const textures = paintTextures(options, box);
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: toTexture(textures.map, this.renderer) }));
    this.range = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: toTexture(textures.range, this.renderer), transparent: true, depthWrite: false }));
    this.range.renderOrder = 1;
    this.scene.add(this.mesh, this.range);
    this.renderFrame();
  }

  /** How high the camera hangs so the sheet lines up with the flat map. */
  private overheadDistance(): number {
    const { view } = this.options;
    return (view.y1 - view.y0) / 2 / Math.tan(((FIELD_OF_VIEW / 2) * Math.PI) / 180);
  }

  private renderFrame = (): void => {
    const canvas = this.renderer.domElement;
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (!w || !h) return void (this.frame = requestAnimationFrame(this.renderFrame));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    const age = this.reduced ? Infinity : performance.now() - this.start;
    const tilt = ease(clamp01((age - 250) / TILT_MS));
    const rise = ease(clamp01((age - 700) / RISE_MS));
    const { view, crest } = this.options;
    const middle = crest[Math.floor(crest.length / 2)];
    // From the flat view's middle to just east of the range's, a little closer in.
    const x = (view.x0 + view.x1) / 2 + (middle[0] + 14 - (view.x0 + view.x1) / 2) * tilt * 0.8;
    const z = (view.y0 + view.y1) / 2 + (middle[1] + 6 - (view.y0 + view.y1) / 2) * tilt;
    const distance = this.overheadDistance() * (1 - 0.24 * tilt);
    const lean = TILT * tilt;
    this.camera.position.set(x, distance * Math.cos(lean), z + distance * Math.sin(lean));
    this.camera.up.set(0, Math.sin(lean), -Math.cos(lean));
    this.camera.lookAt(x, 0, z);
    this.mesh.scale.y = this.range.scale.y = Math.max(0.001, rise);
    this.range.material.opacity = rise;
    this.renderer.render(this.scene, this.camera);

    const anchor = crest[Math.floor(crest.length * 0.72)];
    const label = new THREE.Vector3(anchor[0], PEAK * 0.6 * rise, anchor[1]).project(this.camera);
    this.options.onFrame({ x: ((label.x + 1) / 2) * w, y: ((1 - label.y) / 2) * h });
    // Keep going after the camera settles only while something still moves.
    if (tilt < 1 || rise < 1) this.frame = requestAnimationFrame(this.renderFrame);
  };

  /** Redraw at the canvas's new size. */
  resize(): void {
    cancelAnimationFrame(this.frame);
    this.renderFrame();
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
    this.mesh.geometry.dispose();
    for (const mesh of [this.mesh, this.range]) {
      mesh.material.map?.dispose();
      mesh.material.dispose();
    }
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

function toTexture(canvas: HTMLCanvasElement, renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
}

/** The map sheet, drawn by the flat map itself so they match, and the range's own coloring to lay over it. */
function paintTextures({ map, look, crest, land }: TerrainOptions, box: Rect): { map: HTMLCanvasElement; range: HTMLCanvasElement } {
  const scale = TEXTURE_WIDTH / (box.x1 - box.x0);
  const [w, h] = [TEXTURE_WIDTH, Math.round((box.y1 - box.y0) * scale)];
  const sheet = document.createElement('canvas');
  const flat = new FlatMapView(sheet, map);
  flat.framed = false;
  flat.lines = { border: 1.1, coast: 1.1 };
  flat.resize(w, h, 1);
  flat.flyTo(box, { x0: 0, y0: 0, x1: w, y1: h }, 1, 0);
  flat.draw(look);

  const range = document.createElement('canvas');
  range.width = w;
  range.height = h;
  const c = range.getContext('2d')!;
  const margin = HALF_WIDTH * 2.5;
  const x0 = Math.floor((Math.min(...crest.map((p) => p[0])) - margin - box.x0) * scale);
  const y0 = Math.floor((Math.min(...crest.map((p) => p[1])) - margin - box.y0) * scale);
  const width = Math.ceil((Math.max(...crest.map((p) => p[0])) + margin - box.x0) * scale) - x0;
  const height = Math.ceil((Math.max(...crest.map((p) => p[1])) + margin - box.y0) * scale) - y0;
  const heights = new Float32Array(width * height);
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) heights[j * width + i] = heightAt(box.x0 + (x0 + i) / scale, box.y0 + (y0 + j) / scale, crest);
  const image = c.createImageData(width, height);
  const FOOT = [136, 136, 136];
  const SNOW = [248, 248, 248];
  for (let j = 1; j < height - 1; j++) {
    for (let i = 1; i < width - 1; i++) {
      const at = j * width + i;
      const value = heights[at];
      if (value <= 0.02) continue;
      // Lit from the west: slopes facing left are bright, the far side is in shade.
      const slope = (heights[at + 1] - heights[at - 1]) * scale * 0.9 + (heights[at + width] - heights[at - width]) * scale * 0.35;
      const light = Math.max(0.5, Math.min(1.3, 0.95 + slope * 1.1));
      const snow = clamp01((value - 0.7) / 0.14);
      for (let k = 0; k < 3; k++) image.data[at * 4 + k] = (FOOT[k] + (SNOW[k] - FOOT[k]) * snow) * light;
      image.data[at * 4 + 3] = 235 * clamp01((value - 0.06) / 0.22);
    }
  }
  c.putImageData(image, x0, y0);
  // Only on land.
  c.globalCompositeOperation = 'destination-in';
  c.setTransform(scale, 0, 0, scale, -box.x0 * scale, -box.y0 * scale);
  c.fill(land);
  return { map: sheet, range };
}
