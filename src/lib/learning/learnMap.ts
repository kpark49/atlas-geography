/**
 * Learn's extra map shapes (see buildLearnMap in scripts/build-map-data.ts):
 * the box each country's close-up frames, and outlines around each region
 * and continent, all in flat-map units.
 */
import learnMapUrl from '#data/generated/learn-map.json?url';
import type { PlaceName } from './landmarks.ts';
import type { Rect } from '#lib/map/flatMap.ts';

interface LearnMapFile {
  landmarks: { andes: { lit: string; shade: string }[]; amazon: string; equator: string; places: Record<PlaceName, [number, number]> };
  focus: ([number, number, number, number] | null)[];
  regions: Record<string, string>;
  continents: Record<string, string>;
  regionBorders: Record<string, string>;
}

export interface LearnMap {
  /** What a close-up of each country frames, by country index; null for countries not in the course. */
  focus: (Rect | null)[];
  regions: Map<string, Path2D>;
  continents: Map<string, Path2D>;
  /** What lessons draw over the map (see scenes.ts). */
  landmarks: { andes: { lit: Path2D; shade: Path2D }[]; amazon: Path2D; equator: Path2D; places: Record<PlaceName, [number, number]> };
  /** Lines between the regions of each continent. */
  regionBorders: Map<string, Path2D>;
}

const paths = (record: Record<string, string>) => new Map(Object.entries(record).map(([key, d]) => [key, new Path2D(d)]));

export async function loadLearnMap(): Promise<LearnMap> {
  const response = await fetch(learnMapUrl);
  if (!response.ok) throw new Error(`Could not load the Learn map (${response.status})`);
  const data = (await response.json()) as LearnMapFile;
  return {
    focus: data.focus.map((b) => (b ? { x0: b[0], y0: b[1], x1: b[2], y1: b[3] } : null)),
    regions: paths(data.regions),
    continents: paths(data.continents),
    regionBorders: paths(data.regionBorders),
    landmarks: {
      andes: data.landmarks.andes.map(({ lit, shade }) => ({ lit: new Path2D(lit), shade: new Path2D(shade) })),
      amazon: new Path2D(data.landmarks.amazon),
      equator: new Path2D(data.landmarks.equator),
      places: data.landmarks.places,
    },
  };
}
