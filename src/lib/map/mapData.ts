/**
 * Loads the prepared map data (see scripts/build-map-data.ts) and turns the
 * path strings into Path2D objects. The coarse level comes first; the finer
 * levels load in the background because they are only needed when zooming in.
 */
import coarseUrl from '#data/generated/map-coarse.json?url';
import mediumUrl from '#data/generated/map-medium.json?url';
import fullUrl from '#data/generated/map-full.json?url';

export interface CountryGeometry {
  /** Bounding box in map units: [x0, y0, x1, y1]. */
  bbox: [number, number, number, number];
  /** Label point in map units. */
  label: [number, number];
  /** Label point as [longitude, latitude]. */
  lonLat: [number, number];
  /** Area in steradians. */
  area: number;
  /** For small countries: [mapX, mapY, lon, lat] of each part, used to make them easy to click. */
  snap?: [number, number, number, number][];
  /** The tiniest countries get a clickable dot here: [mapX, mapY, lon, lat]. */
  dot?: [number, number, number, number];
  /** True for the close-up panels' island countries: on the globe, which has no panels, they get a dot at `lonLat`. */
  globeDot?: boolean;
}

interface LevelData {
  fills: string[];
  outlines: (string | null)[];
  borders: string;
  coast: string;
}

interface CoarseData extends LevelData {
  width: number;
  height: number;
  sphere: string;
  graticule: string;
  countries: CountryGeometry[];
}

export interface MapLevel {
  fills: Path2D[];
  /** Outline for hover; null where the fill path can be stroked instead. */
  outlines: (Path2D | null)[];
  borders: Path2D;
  coast: Path2D;
}

export interface MapData {
  width: number;
  height: number;
  sphere: Path2D;
  graticule: Path2D;
  countries: CountryGeometry[];
  /** Coarse, medium and full detail. Finer levels are null until loaded. */
  levels: [MapLevel, MapLevel | null, MapLevel | null];
}

function toLevel(data: LevelData): MapLevel {
  return {
    fills: data.fills.map((d) => new Path2D(d)),
    outlines: data.outlines.map((d) => (d ? new Path2D(d) : null)),
    borders: new Path2D(data.borders),
    coast: new Path2D(data.coast),
  };
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load map data (${response.status})`);
  return response.json() as Promise<T>;
}

/** Load the coarse map: enough to draw it, find countries and play. */
export async function loadMapData(): Promise<MapData> {
  const coarse = await fetchJson<CoarseData>(coarseUrl);
  const map: MapData = {
    width: coarse.width,
    height: coarse.height,
    sphere: new Path2D(coarse.sphere),
    graticule: new Path2D(coarse.graticule),
    countries: coarse.countries,
    levels: [toLevel(coarse), null, null],
  };
  return map;
}

const detailRequested = new WeakSet<MapData>();

/**
 * Fetch the sharper borders for zooming in (medium, then full), once per map.
 * Only the flat map draws them, so this waits until it is first shown: phones,
 * which only show the globe, never download them. `onDetail` runs as each arrives.
 */
export function loadMapDetail(map: MapData, onDetail: () => void): void {
  if (detailRequested.has(map)) return;
  detailRequested.add(map);
  const loadLevel = async (index: 1 | 2, url: string) => {
    try {
      map.levels[index] = toLevel(await fetchJson<LevelData>(url));
      onDetail();
    } catch {
      // The coarser level keeps working; detail is a nice-to-have.
    }
  };
  // Medium first, then full, without competing with the first paint.
  void loadLevel(1, mediumUrl).then(() => loadLevel(2, fullUrl));
}
