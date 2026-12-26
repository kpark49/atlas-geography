/**
 * Prepares all map data at build time, so the browser only draws.
 *
 * Run with: npm run build:map  (writes src/data/generated/, which is committed)
 *
 * Output (index-aligned arrays: entry i always describes the same country):
 *   countries.json  names, continents, playable flag, neighbors
 *   map-coarse.json flat-map paths for low zoom, plus per-country metadata
 *   map-medium.json flat-map paths for medium zoom
 *   map-full.json   flat-map paths for high zoom
 *   globe.json      equirectangular paths for the globe texture and globe picking
 *   panels.json     Caribbean and Pacific close-up panels
 */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  geoArea,
  geoBounds,
  geoCentroid,
  geoEquirectangular,
  geoGraticule10,
  geoMercator,
  geoNaturalEarth1,
  geoPath,
  type GeoPermissibleObjects,
  type GeoProjection,
} from 'd3-geo';
import { Delaunay } from 'd3-delaunay';
import type { Feature, MultiLineString, Polygon, MultiPolygon, Position } from 'geojson';
import { COUNTRY_FACTS, MERGES } from './country-table.ts';
import { AMAZON, ANDES, CHILE, EQUATOR, MONGOL_EMPIRE, PLACES } from '../src/lib/learning/landmarks.ts';
import { FOCUS_BOX, FOCUS_WHOLE, REGIONS } from '../src/lib/learning/regions.ts';
import { colorNeighbors } from '../src/lib/map/tones.ts';

const require = createRequire(import.meta.url);
const topojson = require('topojson-client') as typeof import('topojson-client');
const simplifier = require('topojson-simplify') as typeof import('topojson-simplify');

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'generated');

/* ---------- tuning ---------- */

/** Flat map size in map units. The renderer scales it to the screen. */
const MAP_WIDTH = 1000;
const MAP_HEIGHT = 500;
/** Rotate 11 degrees so the map's cut falls at 169W, keeping Pacific island countries on the east side. */
const ROTATION = 11;
/** Minimum simplification weights for the coarse, medium and full levels. */
const LEVEL_WEIGHTS = [2e-5, 3e-6, 0];
/** Decimal places kept per level (small countries get one more). */
const LEVEL_DECIMALS = [1, 2, 2];
/** Islands smaller than this are dropped unless they belong to a small country or are its main piece. */
const MIN_ISLAND_KM2 = 1000;
/** Countries below this area (steradians) keep every island and are never simplified. */
const SMALL_COUNTRY_AREA = 0.001;
/** Polygon parts below this area are never simplified. */
const SMALL_PART_AREA = 2e-4;
/** Playable countries at or below this area get snap points for easy clicking. */
const SNAP_AREA = 0.0006;
/** Larger ones that get them too: Lesotho, hard to hit inside South Africa (chosen by the owner). */
const SNAP_TOO = new Set(['LSO']);
/** Tiny countries drawn with a clickable dot on the main map and globe, like the island panels. */
const MAP_DOT_IDS = new Set(['LUX', 'LIE', 'VAT', 'SMR', 'AND', 'MLT', 'MCO', 'BHR', 'SGP', 'TLS', 'GMB', 'COM', 'SYC', 'MUS', 'STP', 'BRN', 'MDV']);
/** Dots placed off the label point, as [longitude, latitude]: Bahrain's sits a little north, clear of Qatar; the Maldives' sits mid-chain. */
const DOT_POSITIONS: Record<string, [number, number]> = { BHR: [50.55, 26.45], MDV: [73.3, 3.2] };
/** Pieces left off the map entirely, as [shape name, longitude, latitude] near the piece's centre. */
const REMOVED_PIECES: [string, number, number][] = [
  ['France', 55.5, -21.1], // Réunion, kept off so it isn't mistaken for Mauritius
];
const EARTH_RADIUS_KM = 6371;

const GLOBE_WIDTH = 2000;
const GLOBE_HEIGHT = 1000;
const PANEL_WIDTH = 304;
const PANEL_HEIGHT = 170;

const PANELS = [
  {
    title: 'Caribbean',
    rotation: 0,
    // Florida's tip just peeking in at the top, Yucatán's at the left, Trinidad with some sea below it.
    box: [-87.213, 8.842, -55.893, 25.505],
    zones: false,
    names: ['Bahamas', 'Jamaica', 'Antigua and Barb.', 'St. Kitts and Nevis', 'Dominica', 'Saint Lucia', 'St. Vin. and Gren.', 'Barbados', 'Grenada', 'Trinidad and Tobago'],
  },
  {
    title: 'Pacific Islands',
    rotation: -170,
    box: [130, -25, -168, 15],
    zones: true,
    names: ['Palau', 'Micronesia', 'Marshall Is.', 'Nauru', 'Kiribati', 'Tuvalu', 'Solomon Is.', 'Vanuatu', 'Fiji', 'Samoa', 'Tonga'],
  },
];

/** Label points that the centroid gets wrong. */
const LABEL_OVERRIDES: Record<string, [number, number]> = { Kiribati: [173, 1.4] };

/* ---------- topology clean-up ---------- */

// The topology is plain JSON from world-atlas, handled loosely here.
/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyTopology = any;
type AnyGeometry = any;

/** Tuvalu is missing from the 1:50m data, so its nine atolls come from the 1:10m data, at full detail. */
function loadTuvalu(): Feature<MultiPolygon> {
  const fine = require('world-atlas/countries-10m.json') as AnyTopology;
  const geometry = fine.objects.countries.geometries.find((g: AnyGeometry) => g.properties.name === 'Tuvalu');
  if (!geometry) throw new Error('Tuvalu not found in countries-10m');
  const feature = topojson.feature(fine, geometry) as unknown as Feature<MultiPolygon>;
  return { type: 'Feature', properties: { name: 'Tuvalu' }, geometry: feature.geometry };
}

function loadTopology(): AnyTopology {
  return structuredClone(require('world-atlas/countries-50m.json'));
}

function geometriesOf(topology: AnyTopology): AnyGeometry[] {
  return topology.objects.countries.geometries;
}

function mergeParts(topology: AnyTopology): void {
  const geometries = geometriesOf(topology);
  const byName = (name: string) => {
    const found = geometries.find((g) => g.properties.name === name);
    if (!found) throw new Error(`Missing shape: ${name}`);
    return found;
  };
  for (const [part, whole] of Object.entries(MERGES)) {
    const wholeGeometry = byName(whole);
    const partGeometry = byName(part);
    const merged = topojson.mergeArcs(topology, [wholeGeometry, partGeometry]);
    wholeGeometry.type = merged.type;
    wholeGeometry.arcs = merged.arcs;
    geometries.splice(geometries.indexOf(partGeometry), 1);
  }
}

function neighborNames(topology: AnyTopology): Map<string, string[]> {
  const geometries = geometriesOf(topology);
  const neighbors = topojson.neighbors(geometries);
  return new Map(geometries.map((g, i) => [g.properties.name, neighbors[i].map((j) => geometries[j].properties.name)]));
}

/** Drop small islands so the picture stays calm. Keeps each country's main piece and all islands of small countries. */
function pruneIslands(topology: AnyTopology): void {
  const minArea = MIN_ISLAND_KM2 / EARTH_RADIUS_KM ** 2;
  interface Piece {
    geometry: AnyGeometry;
    arcs: number[][];
    ring: Position[];
    area: number;
    keep: boolean;
    removed: boolean;
    parent: Piece | null;
  }
  const pieces: Piece[] = [];
  for (const geometry of geometriesOf(topology)) {
    const feature = topojson.feature(topology, geometry) as unknown as Feature<Polygon | MultiPolygon>;
    const multi = geometry.type === 'MultiPolygon';
    const arcs: number[][][] = multi ? geometry.arcs : [geometry.arcs];
    const coords: Position[][][] = multi
      ? (feature.geometry as MultiPolygon).coordinates
      : [(feature.geometry as Polygon).coordinates];
    const own = arcs.map((a, j) => {
      const [lon, lat] = geoCentroid({ type: 'Polygon', coordinates: coords[j] });
      return {
        geometry,
        arcs: a,
        ring: coords[j][0],
        area: geoArea({ type: 'Polygon', coordinates: coords[j] }),
        keep: false,
        removed: REMOVED_PIECES.some(([name, x, y]) => name === geometry.properties.name && Math.hypot(lon - x, lat - y) < 1),
        parent: null as Piece | null,
      };
    });
    const total = own.reduce((sum, p) => sum + p.area, 0);
    const biggest = Math.max(...own.map((p) => p.area));
    const isCountry = COUNTRY_FACTS.get(geometry.properties.name)?.playable ?? false;
    for (const piece of own) {
      piece.keep = isCountry && (total < SMALL_COUNTRY_AREA || piece.area === biggest);
      pieces.push(piece);
    }
  }
  // Pieces that touch (a land border, or one island split at 180 degrees) form one landmass.
  const root = (p: Piece): Piece => {
    while (p.parent) p = p.parent;
    return p;
  };
  const join = (index: Map<unknown, Piece>, key: unknown, piece: Piece) => {
    const existing = index.get(key);
    if (!existing) return index.set(key, piece);
    const a = root(existing);
    const b = root(piece);
    if (a !== b) a.parent = b;
  };
  const byArc = new Map<unknown, Piece>();
  const bySeam = new Map<unknown, Piece>();
  for (const piece of pieces) {
    for (const arc of piece.arcs.flat()) join(byArc, arc < 0 ? ~arc : arc, piece);
    if (piece.ring.some((c) => Math.abs(c[0]) > 179.99)) join(bySeam, piece.geometry, piece);
  }
  const landmassArea = new Map<Piece, number>();
  for (const piece of pieces) landmassArea.set(root(piece), (landmassArea.get(root(piece)) ?? 0) + piece.area);

  topology.objects.countries.geometries = geometriesOf(topology).filter((geometry) => {
    const kept = pieces
      .filter((p) => p.geometry === geometry && !p.removed && (p.keep || (landmassArea.get(root(p)) ?? 0) >= minArea))
      .map((p) => p.arcs);
    geometry.type = 'MultiPolygon';
    geometry.arcs = kept;
    return kept.length > 0;
  });
}

/* ---------- geometry helpers ---------- */

/** Remove the artificial edges the data has along the 180 degree line and at the poles. */
function seamless(lines: Position[][]): MultiLineString {
  const out: Position[][] = [];
  for (const line of lines) {
    let current = [line[0]];
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1];
      const b = line[i];
      const onSeam = Math.abs(a[0]) > 179.99 && Math.abs(b[0]) > 179.99;
      const onPole = a[1] < -89.9 && b[1] < -89.9;
      if (onSeam || onPole) {
        if (current.length > 1) out.push(current);
        current = [b];
      } else current.push(b);
    }
    if (current.length > 1) out.push(current);
  }
  return { type: 'MultiLineString', coordinates: out };
}

function ringsOf(geometry: Polygon | MultiPolygon): Position[][] {
  return geometry.type === 'Polygon' ? geometry.coordinates : geometry.coordinates.flat();
}

function partsOf(geometry: Polygon | MultiPolygon): Position[][][] {
  return geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
}

/* ---------- compact SVG path strings ---------- */

interface RecordedRing {
  points: [number, number][];
  closed: boolean;
}

/** A d3-geo path context that records points instead of drawing them. */
class PathRecorder {
  rings: RecordedRing[] = [];
  private current: RecordedRing | null = null;
  moveTo(x: number, y: number) {
    this.current = { points: [[x, y]], closed: false };
    this.rings.push(this.current);
  }
  lineTo(x: number, y: number) {
    this.current?.points.push([x, y]);
  }
  closePath() {
    if (this.current) this.current.closed = true;
  }
  arc() {
    /* points are not drawn */
  }
}

function formatNumber(value: number, scale: number, decimals: number): string {
  if (value === 0) return '0';
  let text = (value / scale).toFixed(decimals);
  if (text.includes('.')) text = text.replace(/0+$/, '').replace(/\.$/, '');
  return text.replace(/^(-?)0\./, '$1.');
}

/** Encode rings as an SVG path: absolute moveto, then relative lineto deltas. */
function encodeRings(rings: RecordedRing[], decimals: number): string {
  const scale = 10 ** decimals;
  const num = (v: number) => formatNumber(v, scale, decimals);
  let out = '';
  for (const ring of rings) {
    const points: [number, number][] = [];
    for (const [x, y] of ring.points) {
      const px = Math.round(x * scale);
      const py = Math.round(y * scale);
      const last = points[points.length - 1];
      if (!last || last[0] !== px || last[1] !== py) points.push([px, py]);
    }
    if (ring.closed && points.length > 1) {
      const [fx, fy] = points[0];
      const [lx, ly] = points[points.length - 1];
      if (fx === lx && fy === ly) points.pop();
    }
    if (points.length < (ring.closed ? 3 : 2)) continue;
    out += `M${num(points[0][0])},${num(points[0][1])}l`;
    for (let i = 1; i < points.length; i++) {
      const dx = num(points[i][0] - points[i - 1][0]);
      const dy = num(points[i][1] - points[i - 1][1]);
      const pair = `${dx}${dy.startsWith('-') ? '' : ','}${dy}`;
      out += i > 1 && !dx.startsWith('-') ? ` ${pair}` : pair;
    }
    if (ring.closed) out += 'z';
  }
  return out;
}

function makeEncoder(projection: GeoProjection) {
  return (object: GeoPermissibleObjects, decimals: number): string => {
    const recorder = new PathRecorder();
    geoPath(projection, recorder as never)(object);
    return encodeRings(recorder.rings, decimals);
  };
}

const round = (value: number, decimals = 2) => Math.round(value * 10 ** decimals) / 10 ** decimals;

/* ---------- detail levels ---------- */

interface Level {
  /** The simplified topology the level was drawn from. */
  topology: AnyTopology;
  features: Feature<Polygon | MultiPolygon>[];
  borders: MultiLineString;
  coast: MultiLineString;
  outlines: MultiLineString[];
  /** True where the outline differs from the fill (the feature touches the seam). */
  seamed: boolean[];
}

function buildLevel(
  topology: AnyTopology,
  presimplified: AnyTopology | null,
  minWeight: number,
  original: Feature<Polygon | MultiPolygon>[],
): Level {
  const levelTopology = minWeight ? simplifier.simplify(presimplified, minWeight) : topology;
  const object = levelTopology.objects.countries;
  const features = (topojson.feature(levelTopology, object) as unknown as { features: Feature<Polygon | MultiPolygon>[] }).features.map(
    // Simplification can turn a shape inside out; fall back to the original.
    (feature, i) => (geoArea(feature) > 2 * Math.PI ? original[i] : feature),
  );
  const coastLines: Position[][] = topojson.mesh(levelTopology, object, (a, b) => a === b).coordinates;
  // Shapes that are not in the topology (Tuvalu) are appended with their own coastline.
  for (let i = features.length; i < original.length; i++) {
    features.push(original[i]);
    coastLines.push(...ringsOf(original[i].geometry));
  }
  const outlines: MultiLineString[] = [];
  const seamed: boolean[] = [];
  for (const feature of features) {
    const rings = ringsOf(feature.geometry);
    const outline = seamless(rings);
    outlines.push(outline);
    const kept = outline.coordinates.reduce((n, line) => n + line.length, 0);
    seamed.push(kept !== rings.reduce((n, ring) => n + ring.length, 0) || outline.coordinates.length !== rings.length);
  }
  return {
    topology: levelTopology,
    features,
    borders: seamless(topojson.mesh(levelTopology, object, (a, b) => a !== b).coordinates),
    coast: seamless(coastLines),
    outlines,
    seamed,
  };
}

function buildLevels(topology: AnyTopology, original: Feature<Polygon | MultiPolygon>[]): Level[] {
  const presimplified = simplifier.presimplify(topology, simplifier.sphericalTriangleArea);
  const keepArcs = (arcs: unknown): void => {
    if (Array.isArray(arcs)) arcs.forEach(keepArcs);
    else {
      const index = arcs as number;
      for (const point of presimplified.arcs[index < 0 ? ~index : index]) point[2] = Infinity;
    }
  };
  geometriesOf(topology).forEach((geometry, i) => {
    if (!geometry.arcs) return;
    const feature = original[i];
    if (geoArea(feature) < SMALL_COUNTRY_AREA) keepArcs(geometry.arcs);
    else if (geometry.type === 'MultiPolygon') {
      geometry.arcs.forEach((part: unknown, j: number) => {
        const coords = (feature.geometry as MultiPolygon).coordinates[j];
        if (geoArea({ type: 'Polygon', coordinates: coords }) < SMALL_PART_AREA) keepArcs(part);
      });
    }
  });
  return LEVEL_WEIGHTS.map((weight) => buildLevel(topology, presimplified, weight, original));
}

/* ---------- main ---------- */

function main() {
  const topology = loadTopology();
  mergeParts(topology);
  const neighbors = neighborNames(topology);
  pruneIslands(topology);

  const tuvalu = loadTuvalu();
  const original = [
    ...(topojson.feature(topology, topology.objects.countries) as unknown as { features: Feature<Polygon | MultiPolygon>[] }).features,
    tuvalu,
  ];
  const names: string[] = original.map((f) => f.properties!.name);

  // Every shape must be in the country table, and the playable count must be exact.
  const facts = names.map((name) => {
    const entry = COUNTRY_FACTS.get(name);
    if (!entry) throw new Error(`Not in country-table.ts: ${name}`);
    return entry;
  });
  const playableCount = facts.filter((f) => f.playable).length;
  if (playableCount !== 197) throw new Error(`Expected 197 playable countries, found ${playableCount}`);
  const ids = new Set(facts.map((f) => f.id));
  if (ids.size !== facts.length) throw new Error('Duplicate country ids');

  const levels = buildLevels(topology, original);
  const full = levels[2];

  /* flat map */
  const projection = geoNaturalEarth1().rotate([-ROTATION, 0]).fitSize([MAP_WIDTH, MAP_HEIGHT], { type: 'Sphere' });
  const encodeFlat = makeEncoder(projection);
  const flatPath = geoPath(projection);

  const areas = original.map((f) => geoArea(f));
  const countryMeta = original.map((feature, i) => {
    const name = names[i];
    const lonLat = LABEL_OVERRIDES[name] ?? (geoCentroid(feature) as [number, number]);
    const [x, y] = projection(lonLat)!;
    const [[x0, y0], [x1, y1]] = flatPath.bounds(full.features[i]);
    const meta: Record<string, unknown> = {
      bbox: [round(x0, 2), round(y0, 2), round(x1, 2), round(y1, 2)],
      label: [round(x), round(y)],
      lonLat: [round(lonLat[0], 3), round(lonLat[1], 3)],
      area: Number(areas[i].toPrecision(3)),
    };
    if (facts[i].playable && (areas[i] <= SNAP_AREA || SNAP_TOO.has(facts[i].id))) {
      meta.snap = partsOf(feature.geometry).map((part) => {
        const center = geoCentroid({ type: 'Polygon', coordinates: part }) as [number, number];
        const [sx, sy] = projection(center)!;
        return [round(sx), round(sy), round(center[0], 3), round(center[1], 3)];
      });
    }
    if (MAP_DOT_IDS.has(facts[i].id)) {
      const at = DOT_POSITIONS[facts[i].id] ?? lonLat;
      const [dx, dy] = projection(at)!;
      meta.dot = [round(dx), round(dy), round(at[0], 3), round(at[1], 3)];
    }
    // The globe has no close-up panels, so the panels' island countries get a dot there instead.
    if (PANELS.some((panel) => panel.names.includes(name))) meta.globeDot = true;
    return meta;
  });

  const encodeLevel = (level: Level, decimals: number) => ({
    fills: level.features.map((f, i) => encodeFlat(f, areas[i] <= SNAP_AREA ? decimals + 1 : decimals)),
    outlines: level.outlines.map((o, i) => (level.seamed[i] ? encodeFlat(o, decimals) : null)),
    borders: encodeFlat(level.borders, decimals),
    coast: encodeFlat(level.coast, decimals),
  });

  /* globe (equirectangular texture space, linear in longitude and latitude) */
  const equirect = geoEquirectangular().fitSize([GLOBE_WIDTH, GLOBE_HEIGHT], { type: 'Sphere' });
  const check = equirect([90, 45])!;
  if (Math.abs(check[0] - 1500) > 0.01 || Math.abs(check[1] - 250) > 0.01) throw new Error('Globe projection is not linear');
  const encodeGlobe = makeEncoder(equirect);
  const medium = levels[1];

  /* close-up panels */
  const panels = PANELS.map((panel) => {
    const [x0, y0, x1, y1] = panel.box;
    const panelProjection = geoMercator()
      .rotate([panel.rotation, 0])
      .fitExtent([[0, 0], [PANEL_WIDTH, PANEL_HEIGHT]], {
        type: 'MultiPoint',
        coordinates: [[x0, y0], [x1, y0], [x0, y1], [x1, y1]],
      })
      .clipExtent([[-5, -5], [PANEL_WIDTH + 5, PANEL_HEIGHT + 5]]);
    const encodePanel = makeEncoder(panelProjection);
    const countries = full.features
      .map((feature, index) => ({ index, path: encodePanel(feature, 1) }))
      .filter((c) => c.path.length > 0);
    const dots = panel.names.map((name) => {
      const index = names.indexOf(name);
      const [x, y] = panelProjection(countryMeta[index].lonLat as [number, number])!;
      return { index, x: round(x, 1), y: round(y, 1) };
    });
    let zones: number[][][] | undefined;
    if (panel.zones) {
      // Each zone is the area closest to its dot, trimmed to a rough circle.
      const voronoi = Delaunay.from(dots, (d) => d.x, (d) => d.y).voronoi([2, 2, PANEL_WIDTH - 2, PANEL_HEIGHT - 2]);
      const radius = 30;
      zones = dots.map((dot, j) => {
        let polygon = (voronoi.cellPolygon(j) as [number, number][]).slice(0, -1);
        for (let k = 0; k < 10; k++) {
          const angle = (k * Math.PI) / 5 + 0.3;
          const side = (q: [number, number]) => (q[0] - dot.x) * Math.cos(angle) + (q[1] - dot.y) * Math.sin(angle) - radius;
          const clipped: [number, number][] = [];
          polygon.forEach((q, m) => {
            const r = polygon[(m + 1) % polygon.length];
            const a = side(q);
            const b = side(r);
            if (a <= 0) clipped.push(q);
            if (a * b < 0) {
              const t = a / (a - b);
              clipped.push([q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t]);
            }
          });
          polygon = clipped;
        }
        return polygon.map(([x, y]) => [round(x, 1), round(y, 1)]);
      });
    }
    return {
      title: panel.title,
      width: PANEL_WIDTH,
      height: PANEL_HEIGHT,
      countries,
      borders: encodePanel(full.borders, 1),
      coast: encodePanel(full.coast, 1),
      dots,
      ...(zones ? { zones } : {}),
    };
  });

  const countryList = facts.map((f, i) => ({
    ...f,
    neighbors: (neighbors.get(names[i]) ?? [])
      .map((n) => COUNTRY_FACTS.get(MERGES[n] ?? n)?.id)
      .filter((id): id is string => Boolean(id) && id !== f.id),
  }));
  const indexOf = new Map(countryList.map((c, i) => [c.id, i]));
  const tones = colorNeighbors(countryList.map((c) => c.neighbors.flatMap((id) => indexOf.get(id) ?? [])));

  /* write */
  mkdirSync(OUT_DIR, { recursive: true });
  const write = (file: string, data: unknown) => {
    const text = JSON.stringify(data);
    writeFileSync(join(OUT_DIR, file), text);
    console.log(`${file.padEnd(18)} ${(text.length / 1024).toFixed(0).padStart(5)} KB`);
  };

  write('countries.json', countryList);
  write('map-coarse.json', {
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    sphere: encodeFlat({ type: 'Sphere' }, 2),
    graticule: encodeFlat(geoGraticule10(), 1),
    countries: countryMeta,
    ...encodeLevel(levels[0], LEVEL_DECIMALS[0]),
  });
  write('map-medium.json', encodeLevel(levels[1], LEVEL_DECIMALS[1]));
  write('map-full.json', encodeLevel(levels[2], LEVEL_DECIMALS[2]));
  write('globe.json', {
    width: GLOBE_WIDTH,
    height: GLOBE_HEIGHT,
    bboxes: medium.features.map((f) => geoPath(equirect).bounds(f).flat().map((v) => round(v, 1))),
    fills: medium.features.map((f) => encodeGlobe(f, 1)),
    outlines: medium.outlines.map((o) => encodeGlobe(o, 1)),
    borders: encodeGlobe(medium.borders, 1),
    coast: encodeGlobe(medium.coast, 1),
    graticule: encodeGlobe(geoGraticule10(), 1),
  });
  write('panels.json', panels);
  const home = buildHomeMap(topology, original, facts.map((f) => f.id), names, tones);
  write('home-map.json', home.map);
  write('home-globe.json', home.globe);
  write('learn-map.json', buildLearnMap(medium.topology, original, facts.map((f) => f.id), projection, encodeFlat));
}

/**
 * Extra flat-map shapes for Learn: what each country's close-up frames, and
 * one line around each region and continent (coasts plus land borders to the
 * outside), drawn at medium detail.
 */
function buildLearnMap(
  topology: AnyTopology,
  original: Feature<Polygon | MultiPolygon>[],
  ids: string[],
  projection: GeoProjection,
  encode: (object: GeoPermissibleObjects, decimals: number) => string,
) {
  const regionOf = new Map<string, string>();
  const continentOf = new Map<string, string>();
  for (const region of REGIONS) {
    for (const id of region.countries) {
      if (regionOf.has(id)) throw new Error(`${id} is in two Learn regions`);
      regionOf.set(id, region.id);
      continentOf.set(id, region.continent);
    }
  }
  const playable = ids.filter((id, i) => COUNTRY_FACTS.get(original[i].properties!.name)?.playable);
  const missing = playable.filter((id) => !regionOf.has(id));
  if (missing.length) throw new Error(`Not in a Learn region: ${missing.join(', ')}`);

  const object = topology.objects.countries;
  const idOf = (geometry: AnyGeometry): string | undefined => COUNTRY_FACTS.get(geometry.properties.name)?.id;
  const line = (filter: (a: AnyGeometry, b: AnyGeometry) => boolean, shapes = object) =>
    encode(seamless(topojson.mesh(topology, shapes, filter).coordinates), 1);
  const around = (inside: (geometry: AnyGeometry) => boolean, shapes = object) => line((a, b) => (a === b ? inside(a) : inside(a) !== inside(b)), shapes);

  const flatPath = geoPath(projection);
  const box = ([[x0, y0], [x1, y1]]: number[][]) => [round(x0, 1), round(y0, 1), round(x1, 1), round(y1, 1)];
  const focus = original.map((feature, i) => {
    const id = ids[i];
    if (!regionOf.has(id)) return null;
    const corners = FOCUS_BOX[id];
    if (corners) {
      const [a, b] = corners.map((corner) => projection(corner)!);
      return box([[Math.min(a[0], b[0]), Math.min(a[1], b[1])], [Math.max(a[0], b[0]), Math.max(a[1], b[1])]]);
    }
    if (FOCUS_WHOLE.has(id)) return box(flatPath.bounds(feature));
    const parts = partsOf(feature.geometry);
    const largest = parts.reduce((a, b) => (geoArea({ type: 'Polygon', coordinates: b }) > geoArea({ type: 'Polygon', coordinates: a }) ? b : a));
    return box(flatPath.bounds({ type: 'Polygon', coordinates: largest }));
  });

  // French Guiana is one piece of France's shape. Learn asks about it on its own.
  const france = topojson.feature(topology, object.geometries.find((g: AnyGeometry) => g.properties.name === 'France')) as unknown as Feature<MultiPolygon>;
  const guianaAt = partsOf(france.geometry).findIndex((part) => part[0].some(([lon, lat]) => lon > -55 && lon < -51 && lat > 2 && lat < 6));
  if (guianaAt < 0) throw new Error('French Guiana not found');
  const guiana = partsOf(france.geometry)[guianaAt];

  // For continent outlines it stands apart from France, inside South America.
  const guianaShape = { type: 'MultiPolygon', properties: { name: 'French Guiana' } };
  const split = {
    type: 'GeometryCollection',
    geometries: object.geometries.flatMap((g: AnyGeometry) =>
      g.properties.name === 'France'
        ? [{ ...g, arcs: g.arcs.filter((_: unknown, i: number) => i !== guianaAt) }, { ...guianaShape, arcs: [g.arcs[guianaAt]] }]
        : [g],
    ),
  };
  const continentOfShape = (g: AnyGeometry) => (g.properties.name === 'French Guiana' ? 'S. America' : continentOf.get(idOf(g) ?? ''));

  const continents = [...new Set(REGIONS.map((r) => r.continent))];
  return {
    focus,
    landmarks: buildLandmarks(projection),
    frenchGuiana: encode({ type: 'Polygon', coordinates: guiana }, 2),
    regions: Object.fromEntries(REGIONS.map((r) => [r.id, around((g) => regionOf.get(idOf(g) ?? '') === r.id)])),
    continents: Object.fromEntries(continents.map((c) => [c, around((g) => continentOfShape(g) === c, split)])),
    regionBorders: Object.fromEntries(
      continents.map((c) => [
        c,
        line((a, b) => {
          const ra = regionOf.get(idOf(a) ?? '');
          const rb = regionOf.get(idOf(b) ?? '');
          return a !== b && continentOf.get(idOf(a) ?? '') === c && continentOf.get(idOf(b) ?? '') === c && ra !== rb;
        }),
      ]),
    ),
  };
}

/** The places in landmarks.ts, projected: the Andes as a row of small peaks, each with a lit and a shaded face. */
function buildLandmarks(projection: GeoProjection) {
  type Point = [number, number];
  const at = (place: readonly [number, number]): Point => projection([place[0], place[1]])!;
  const text = ([x, y]: Point) => `${round(x, 2)},${round(y, 2)}`;

  // Walk the crest in equal steps, setting peaks alternately left and right of it with varied heights.
  const STEP = 2.5;
  const crest = ANDES.map(at);
  const peaks: { x: number; y: number; height: number }[] = [];
  let ahead = 0;
  for (let i = 1; i < crest.length; i++) {
    const [ax, ay] = crest[i - 1];
    const [bx, by] = crest[i];
    const length = Math.hypot(bx - ax, by - ay);
    for (; ahead < length; ahead += STEP) {
      const t = ahead / length;
      const n = peaks.length;
      peaks.push({ x: ax + (bx - ax) * t + [-1.5, 1.3, 0][n % 3], y: ay + (by - ay) * t, height: [5, 3.8, 5.8, 4.3][n % 4] });
    }
    ahead -= length;
  }
  // North to south, so nearer peaks stand in front.
  peaks.sort((a, b) => a.y - b.y);
  const face = ({ x, y, height }: (typeof peaks)[number], side: -1 | 1) =>
    `M${text([x, y - height / 2])}L${text([x + side * height * 0.55, y + height / 2])}L${text([x + height * 0.1, y + height / 2])}Z`;

  // A smooth closed curve through an area's points (quadratics between midpoints).
  const smoothRing = (places: readonly (readonly [number, number])[]) => {
    const ring = places.map(at);
    const middle = (i: number): Point => {
      const [a, b] = [ring[i % ring.length], ring[(i + 1) % ring.length]];
      return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    };
    return `M${text(middle(0))}${ring.map((_, i) => `Q${text(ring[(i + 1) % ring.length])} ${text(middle(i + 1))}`).join('')}Z`;
  };

  return {
    // One entry per peak, so each can cover the one behind it.
    andes: peaks.map((peak) => ({ lit: face(peak, -1), shade: face(peak, 1) })),
    crest: crest.map(([x, y]) => [round(x, 2), round(y, 2)]),
    chile: CHILE.map((p) => at(p).map((v) => round(v, 2))),
    amazon: smoothRing(AMAZON),
    mongolEmpire: smoothRing(MONGOL_EMPIRE),
    equator: `M${EQUATOR.map((p) => text(at(p))).join('L')}`,
    places: Object.fromEntries(Object.entries(PLACES).map(([name, place]) => [name, at(place).map((v) => round(v, 2))])),
  };
}

/** The Learn card's map: South America, with Brazil picked out and asked about. */
const LEARN_MAP_FOCUS = ['ARG', 'BOL', 'BRA', 'CHL', 'COL', 'ECU', 'GUY', 'PRY', 'PER', 'SUR', 'URY', 'VEN'];
const LEARN_MAP_PICK = 'BRA';
/** Where the question mark sits on Brazil, as [longitude, latitude]. */
const LEARN_MAP_MARK: [number, number] = [-53, -10];

/** The Quiz card's map, as if mid-round: right and wrong answers, each with a ✓ or ✗ placed at [longitude, latitude], so color is never the only sign. */
const QUIZ_MAP_MARKS: { id: string; mark: 'ok' | 'no'; at: [number, number] }[] = [
  { id: 'BRA', mark: 'ok', at: [-52, -10] },
  { id: 'EGY', mark: 'ok', at: [29.5, 26.5] },
  { id: 'IND', mark: 'ok', at: [78.5, 21] },
  { id: 'AUS', mark: 'ok', at: [134, -25] },
  { id: 'CAN', mark: 'ok', at: [-102, 57] },
  { id: 'ARG', mark: 'no', at: [-65, -36] },
];

/** Width and height of the small maps on the home page's cards. */
const HOME_MAP_WIDTH = 560;
const HOME_MAP_HEIGHT = 330;
/** Islands smaller than this (steradians) are left off the home page map, so it stays calm. */
const HOME_MAP_MIN_AREA = 1.5e-4;
/** Simplification for the home page map: much coarser than the quiz map, since it is small and only decorative. */
const HOME_MAP_WEIGHT = 1e-4;

/** A small, simplified world map as plain SVG paths, drawn straight into the prerendered home page. */
function buildHomeMap(topology: AnyTopology, original: Feature<Polygon | MultiPolygon>[], ids: string[], names: string[], tones: number[]) {
  const simple = simplifier.simplify(simplifier.presimplify(topology, simplifier.sphericalTriangleArea), HOME_MAP_WEIGHT);
  const features = (topojson.feature(simple, simple.objects.countries) as unknown as { features: Feature<Polygon | MultiPolygon>[] }).features
    // Simplification can turn a shape inside out or erase it; fall back to the original. Shapes outside the topology (Tuvalu) are too small to show.
    .map((feature, i) => (!feature.geometry || geoArea(feature) > 2 * Math.PI ? original[i] : feature));
  const kept = features
    .map((feature, i) => {
      const parts = partsOf(feature.geometry);
      const largest = parts.reduce((a, b) => (geoArea({ type: 'Polygon', coordinates: b }) > geoArea({ type: 'Polygon', coordinates: a }) ? b : a));
      const coordinates = parts.filter((part) => part === largest || geoArea({ type: 'Polygon', coordinates: part }) > HOME_MAP_MIN_AREA);
      return { id: ids[i], feature: { ...feature, geometry: { type: 'MultiPolygon', coordinates } } as Feature<MultiPolygon> };
    });
  const globe = homeGlobe(topology, original, ids, tones);
  kept.splice(names.indexOf('Antarctica'), 1);
  const projection = geoNaturalEarth1()
    .rotate([-ROTATION, 0])
    .fitExtent([[-6, 0], [HOME_MAP_WIDTH + 6, HOME_MAP_HEIGHT]], { type: 'FeatureCollection', features: kept.map((k) => k.feature) })
    .clipExtent([[0, 0], [HOME_MAP_WIDTH, HOME_MAP_HEIGHT]]);
  const path = geoPath(projection).digits(1);

  // Learn: framed on South America's mainlands, its neighbours drawn faintly around it.
  const mainland = (feature: Feature<MultiPolygon>): Polygon => ({
    type: 'Polygon',
    coordinates: feature.geometry.coordinates.reduce((a, b) =>
      geoArea({ type: 'Polygon', coordinates: b }) > geoArea({ type: 'Polygon', coordinates: a }) ? b : a,
    ),
  });
  const focus = kept.filter((k) => LEARN_MAP_FOCUS.includes(k.id));
  const learnProjection = geoMercator()
    .fitExtent(
      [[HOME_MAP_WIDTH * 0.04, HOME_MAP_HEIGHT * 0.04], [HOME_MAP_WIDTH * 0.96, HOME_MAP_HEIGHT * 0.96]],
      { type: 'GeometryCollection', geometries: focus.map((k) => mainland(k.feature)) },
    )
    .clipExtent([[0, 0], [HOME_MAP_WIDTH, HOME_MAP_HEIGHT]]);
  const learnPath = geoPath(learnProjection).digits(1);
  const [markX, markY] = learnProjection(LEARN_MAP_MARK) ?? [0, 0];

  const map = {
    width: HOME_MAP_WIDTH,
    height: HOME_MAP_HEIGHT,
    countries: kept.map((k) => ({ id: k.id, d: path(k.feature) ?? '' })).filter((c) => c.d),
    quizMarks: QUIZ_MAP_MARKS.map(({ id, mark, at }) => {
      const [x, y] = projection(at) ?? [0, 0];
      return { id, mark, x: round(x, 1), y: round(y, 1) };
    }),
    learn: {
      countries: kept
        .map((k) => ({
          id: k.id,
          d: learnPath(k.feature) ?? '',
          role: k.id === LEARN_MAP_PICK ? 'pick' : LEARN_MAP_FOCUS.includes(k.id) ? 'focus' : 'out',
        }))
        .filter((c) => c.d),
      mark: [round(markX, 1), round(markY, 1)],
    },
  };
  return { map, globe };
}

/** Which colour each country takes on the home page's globe: its part of the world, or 'x' for land that is not a quiz country. */
const GLOBE_TINT: Record<string, string> = { Africa: 'af', Asia: 'as', Europe: 'eu', 'N. America': 'na', 'S. America': 'sa', Oceania: 'oc' };
/** Greenland and Antarctica: their own group, drawn as ice (as on the quiz map). */
const GLOBE_ICE = new Set(['GRL', 'ATA']);

/** The home page globe is drawn larger than the flat map and turns, so it keeps more coastline and smaller islands. */
const HOME_GLOBE_WEIGHT = 2e-5;
const HOME_GLOBE_MIN_AREA = 2e-5;

/**
 * The home page's spinning globe: the countries in longitude and latitude (0.1° is
 * plenty at its size), simplified on their own and grouped by part of the world so
 * the page fills each group in one go. Loaded only when the regions section comes near.
 */
function homeGlobe(topology: AnyTopology, original: Feature<Polygon | MultiPolygon>[], ids: string[], tones: number[]) {
  const simple = simplifier.simplify(simplifier.presimplify(structuredClone(topology), simplifier.sphericalTriangleArea), HOME_GLOBE_WEIGHT);
  const features = (topojson.feature(simple, simple.objects.countries) as unknown as { features: Feature<Polygon | MultiPolygon>[] }).features
    .map((feature, i) => (!feature.geometry || geoArea(feature) > 2 * Math.PI ? original[i] : feature));
  const continentOf = new Map(REGIONS.flatMap((r) => r.countries.map((id) => [id, r.continent] as const)));
  const groups: Record<string, Position[][][]> = {};
  features.forEach((feature, i) => {
    // Keyed by colour group and shade tone, e.g. 'af/2'; the ice takes no tone.
    const tint = GLOBE_ICE.has(ids[i]) ? 'ice' : `${GLOBE_TINT[continentOf.get(ids[i]) ?? ''] ?? 'x'}/${tones[i]}`;
    const parts = partsOf(feature.geometry);
    const largest = parts.reduce((a, b) => (geoArea({ type: 'Polygon', coordinates: b }) > geoArea({ type: 'Polygon', coordinates: a }) ? b : a));
    for (const part of parts) {
      if (part !== largest && geoArea({ type: 'Polygon', coordinates: part }) <= HOME_GLOBE_MIN_AREA) continue;
      const rings = part
        .map((ring) => ring.map(([lon, lat]) => [round(lon, 1), round(lat, 1)]).filter((p, j, r) => j === 0 || p[0] !== r[j - 1][0] || p[1] !== r[j - 1][1]))
        .filter((ring) => ring.length >= 4);
      if (rings.length) (groups[tint] ??= []).push(rings);
    }
  });
  return groups;
}

main();
