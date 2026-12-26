/**
 * Places Learn draws over the map, as [longitude, latitude]. Hand-placed and
 * simplified: they show roughly where something is, not its exact edge.
 * Plain data, so the map data script can project it (scripts/build-map-data.ts).
 */
type LonLat = readonly [number, number];

/** The crest of the Andes, north to south. */
export const ANDES: readonly LonLat[] = [
  [-72.6, 9], [-73, 7], [-74.5, 4.5], [-76.2, 2], [-78, -0.5], [-78.8, -3.5], [-78, -7], [-76.3, -10], [-73.8, -13], [-70.8, -15.3], [-68.4, -18],
  [-67.4, -21], [-67.6, -24], [-68.4, -27], [-69.7, -30], [-70, -33], [-70.6, -36], [-71.2, -39], [-71.7, -42], [-72.1, -45], [-72.9, -48], [-72.9, -50.8],
];

/** Down the middle of Chile, north to south: the spine of the chili pepper. */
export const CHILE: readonly LonLat[] = [
  [-69.4, -18.2], [-69.2, -22], [-69.7, -26], [-70.6, -30], [-71.1, -33.5], [-71.9, -37], [-72.6, -41], [-73, -45], [-73.4, -49], [-72.4, -52], [-70, -54.3],
];

/** Around the Amazon rainforest. */
export const AMAZON: readonly LonLat[] = [
  [-76.5, 1], [-73, 3], [-70, 3.5], [-66, 4.5], [-62, 5], [-58, 4.8], [-54.5, 3.8], [-52, 2.6], [-50.8, 0.6], [-48.5, -1.6], [-46.8, -3.5], [-48, -7],
  [-51, -10], [-55, -11.5], [-59, -13], [-63, -15], [-66.5, -16], [-69.5, -14], [-72.5, -12.2], [-75, -10], [-77, -6.5], [-78, -3],
];

/** Roughly the Mongol Empire at its height, around 1279. */
export const MONGOL_EMPIRE: readonly LonLat[] = [
  [29, 46], [29, 51], [37, 56], [48, 59], [60, 60], [75, 58], [90, 60], [105, 58], [120, 56], [134, 54], [140, 50], [134, 44], [130, 42], [129, 36], [126, 35],
  [122, 31], [120, 27], [116, 23], [109, 21], [105, 23], [99, 23], [97, 27], [90, 28], [82, 30], [75, 34], [68, 32], [62, 27], [56, 27], [50, 30], [46, 32], [40, 36],
  [33, 37], [31, 40], [36, 42], [41, 43], [35, 46],
];

/** The stretch of the equator drawn across South America. */
export const EQUATOR: readonly LonLat[] = [[-90, 0], [-75, 0], [-60, 0], [-45, 0], [-32, 0]];

/** Single places: labels, and where drawings attach. */
export const PLACES = {
  andes: [-69.5, -31],
  amazon: [-61, -5],
  equator: [-58, 0],
  frenchGuiana: [-53.1, 4],
  machuPicchu: [-72.55, -13.16],
  /** Where Panama meets Colombia. */
  panamaBorder: [-77.4, 8],
} as const satisfies Record<string, LonLat>;

export type PlaceName = keyof typeof PLACES;
