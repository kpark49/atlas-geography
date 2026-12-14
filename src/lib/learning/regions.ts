/**
 * The Learn course: the world in 22 regions of up to 14 countries, in the
 * order a first-time learner meets them. Country ids are ISO 3166-1 alpha-3,
 * as in the country table. Plain data with no app imports, so the map data
 * script (scripts/build-map-data.ts) can read it too.
 */

export type LearnContinent = 'Africa' | 'Asia' | 'Europe' | 'N. America' | 'S. America' | 'Oceania';

export interface LearnRegion {
  id: string;
  name: string;
  continent: LearnContinent;
  /** Country ids. South America's are in teaching order; the others are ordered by geography when a lesson starts. */
  countries: readonly string[];
}

export const REGIONS: readonly LearnRegion[] = [
  { id: 'south-america', name: 'South America', continent: 'S. America', countries: ['BRA', 'ARG', 'CHL', 'URY', 'PRY', 'BOL', 'PER', 'ECU', 'COL', 'VEN', 'GUY', 'SUR'] },
  { id: 'north-central-america', name: 'North & Central America', continent: 'N. America', countries: ['CAN', 'USA', 'MEX', 'GTM', 'BLZ', 'HND', 'SLV', 'NIC', 'CRI', 'PAN'] },
  { id: 'caribbean', name: 'Caribbean', continent: 'N. America', countries: ['CUB', 'JAM', 'HTI', 'DOM', 'BHS', 'TTO', 'BRB', 'LCA', 'VCT', 'GRD', 'ATG', 'DMA', 'KNA'] },
  { id: 'western-europe', name: 'Western Europe', continent: 'Europe', countries: ['GBR', 'IRL', 'FRA', 'BEL', 'NLD', 'LUX', 'DEU', 'CHE', 'AUT', 'LIE', 'MCO'] },
  { id: 'northern-europe', name: 'Northern Europe', continent: 'Europe', countries: ['ISL', 'NOR', 'SWE', 'FIN', 'DNK', 'EST', 'LVA', 'LTU'] },
  { id: 'southern-europe', name: 'Southern Europe', continent: 'Europe', countries: ['PRT', 'ESP', 'AND', 'ITA', 'SMR', 'VAT', 'MLT', 'GRC'] },
  { id: 'central-eastern-europe', name: 'Central & Eastern Europe', continent: 'Europe', countries: ['POL', 'CZE', 'SVK', 'HUN', 'ROU', 'MDA', 'UKR', 'BLR', 'RUS'] },
  { id: 'balkans', name: 'The Balkans', continent: 'Europe', countries: ['SVN', 'HRV', 'BIH', 'SRB', 'MNE', 'XKX', 'MKD', 'ALB', 'BGR'] },
  { id: 'levant-turkey', name: 'Levant & Turkey', continent: 'Asia', countries: ['TUR', 'CYP', 'SYR', 'LBN', 'ISR', 'PSE', 'JOR', 'IRQ'] },
  { id: 'arabia-iran', name: 'Arabia & Iran', continent: 'Asia', countries: ['SAU', 'YEM', 'OMN', 'ARE', 'QAT', 'KWT', 'BHR', 'IRN'] },
  { id: 'north-africa', name: 'North Africa', continent: 'Africa', countries: ['MAR', 'DZA', 'TUN', 'LBY', 'EGY', 'SDN', 'MRT'] },
  { id: 'east-africa', name: 'East Africa', continent: 'Africa', countries: ['ETH', 'ERI', 'DJI', 'SOM', 'KEN', 'UGA', 'TZA', 'RWA', 'BDI', 'SSD', 'MDG', 'COM', 'MUS', 'SYC'] },
  { id: 'southern-africa', name: 'Southern Africa', continent: 'Africa', countries: ['AGO', 'ZMB', 'MWI', 'MOZ', 'ZWE', 'BWA', 'NAM', 'ZAF', 'LSO', 'SWZ'] },
  { id: 'west-africa-coast', name: 'West Africa · Atlantic', continent: 'Africa', countries: ['SEN', 'GMB', 'GNB', 'GIN', 'SLE', 'LBR', 'CIV', 'CPV'] },
  { id: 'west-africa-interior', name: 'West Africa · Interior', continent: 'Africa', countries: ['MLI', 'BFA', 'NER', 'GHA', 'TGO', 'BEN', 'NGA'] },
  { id: 'central-africa', name: 'Central Africa', continent: 'Africa', countries: ['TCD', 'CAF', 'CMR', 'GNQ', 'GAB', 'COG', 'COD', 'STP'] },
  { id: 'caucasus-central-asia', name: 'Caucasus & Central Asia', continent: 'Asia', countries: ['GEO', 'ARM', 'AZE', 'KAZ', 'UZB', 'TKM', 'KGZ', 'TJK'] },
  { id: 'south-asia', name: 'South Asia', continent: 'Asia', countries: ['AFG', 'PAK', 'IND', 'NPL', 'BTN', 'BGD', 'LKA', 'MDV'] },
  { id: 'east-asia', name: 'East Asia', continent: 'Asia', countries: ['CHN', 'MNG', 'JPN', 'PRK', 'KOR', 'TWN'] },
  { id: 'southeast-asia', name: 'Southeast Asia', continent: 'Asia', countries: ['MMR', 'THA', 'LAO', 'KHM', 'VNM', 'MYS', 'SGP', 'BRN', 'IDN', 'PHL', 'TLS'] },
  { id: 'australasia-melanesia', name: 'Australia & Melanesia', continent: 'Oceania', countries: ['AUS', 'NZL', 'PNG', 'SLB', 'VUT', 'FJI'] },
  { id: 'micronesia-polynesia', name: 'Micronesia & Polynesia', continent: 'Oceania', countries: ['PLW', 'FSM', 'MHL', 'NRU', 'KIR', 'WSM', 'TON', 'TUV'] },
];

/** Regions whose teaching order is fixed, rather than worked out from the map. */
export const FIXED_ORDER = new Set(['south-america']);

/** The default route for a first-time learner: build outward, easy first, scattered islands last. */
export const LEARNING_PATH: readonly string[] = [
  'south-america',
  'north-central-america',
  'caribbean',
  'western-europe',
  'northern-europe',
  'southern-europe',
  'central-eastern-europe',
  'balkans',
  'levant-turkey',
  'arabia-iran',
  'north-africa',
  'east-africa',
  'southern-africa',
  'west-africa-coast',
  'west-africa-interior',
  'central-africa',
  'caucasus-central-asia',
  'south-asia',
  'east-asia',
  'southeast-asia',
  'australasia-melanesia',
  'micronesia-polynesia',
];

/** Regions that face each other across water, so "next to" still means something for islands. */
export const ACROSS_WATER: readonly (readonly [string, string])[] = [
  ['caribbean', 'north-central-america'],
  ['caribbean', 'south-america'],
  ['southern-europe', 'north-africa'],
  ['northern-europe', 'western-europe'],
  ['southeast-asia', 'australasia-melanesia'],
  ['micronesia-polynesia', 'australasia-melanesia'],
  ['micronesia-polynesia', 'southeast-asia'],
  ['east-africa', 'arabia-iran'],
];

/** Continents in the order the course card lists them. */
export const CONTINENT_ORDER: readonly LearnContinent[] = ['S. America', 'N. America', 'Europe', 'Africa', 'Asia', 'Oceania'];

/** Continent names spelled out, for headings. */
export const CONTINENT_NAMES: Record<LearnContinent, string> = {
  'S. America': 'South America',
  'N. America': 'North America',
  Europe: 'Europe',
  Africa: 'Africa',
  Asia: 'Asia',
  Oceania: 'Oceania',
};

/** Shorter names for map labels, where the full name is long. */
export const LABEL_NAMES: Record<string, string> = {
  USA: 'United States',
  BIH: 'Bosnia & Herz.',
  ARE: 'UAE',
  CAF: 'Central African Rep.',
  TTO: 'Trinidad & Tobago',
  STP: 'São Tomé & Príncipe',
  VCT: 'St. Vincent',
  ATG: 'Antigua',
  KNA: 'St. Kitts',
};

/**
 * What a close-up of one country frames, as [[west, south], [east, north]].
 * For countries whose whole shape would zoom the view out too far.
 * Kiribati keeps its western groups, which are on this side of the map's edge.
 */
export const FOCUS_BOX: Record<string, [[number, number], [number, number]]> = {
  USA: [[-125, 24], [-67, 49]],
  RUS: [[28, 43], [60, 70]],
  KIR: [[169, -5], [-170, 4]],
};

/** Archipelagos whose biggest island is not the country: their close-ups frame every island. */
export const FOCUS_WHOLE = new Set(['IDN', 'PHL', 'JPN', 'MYS', 'NZL', 'PNG', 'SLB', 'VUT', 'FJI']);

/** Map labels moved off the label point (screen pixels), where the neighbors crowd them. */
export const LABEL_NUDGE: Record<string, [number, number]> = {
  CHL: [-30, -34],
  ARG: [8, 6],
  GUY: [-14, -8],
  SUR: [14, 8],
};
