/**
 * The Learn course: the world in 20 regions of up to 15 countries, in the
 * order of the owner's course script. Each region is a run of its lessons.
 * Country ids are ISO 3166-1 alpha-3, as in the country table. Plain data with
 * no app imports, so the map data script (scripts/build-map-data.ts) can read
 * it too.
 */

export type LearnContinent = 'Africa' | 'Asia' | 'Europe' | 'N. America' | 'S. America' | 'Oceania';

export interface LearnRegion {
  id: string;
  name: string;
  continent: LearnContinent;
  /** Country ids, in teaching order. */
  countries: readonly string[];
}

export const REGIONS: readonly LearnRegion[] = [
  { id: 'south-america', name: 'South America', continent: 'S. America', countries: ['BRA', 'ARG', 'PRY', 'URY', 'CHL', 'BOL', 'PER', 'ECU', 'COL', 'VEN', 'GUY', 'SUR'] },
  { id: 'north-central-america', name: 'North & Central America', continent: 'N. America', countries: ['CAN', 'USA', 'MEX', 'PAN', 'CRI', 'NIC', 'HND', 'GTM', 'BLZ', 'SLV'] },
  { id: 'caribbean', name: 'Caribbean', continent: 'N. America', countries: ['CUB', 'BHS', 'JAM', 'HTI', 'DOM', 'KNA', 'ATG', 'DMA', 'LCA', 'VCT', 'GRD', 'TTO', 'BRB'] },
  { id: 'western-central-europe', name: 'Western & Central Europe', continent: 'Europe', countries: ['GBR', 'IRL', 'FRA', 'ESP', 'PRT', 'DEU', 'NLD', 'BEL', 'DNK', 'CHE', 'ITA', 'AUT'] },
  { id: 'small-countries-europe', name: 'Small Countries of Europe', continent: 'Europe', countries: ['MLT', 'VAT', 'SMR', 'MCO', 'AND', 'LUX', 'LIE'] },
  { id: 'nordics-baltics', name: 'Nordics & Baltics', continent: 'Europe', countries: ['NOR', 'SWE', 'FIN', 'ISL', 'EST', 'LVA', 'LTU'] },
  { id: 'eastern-europe', name: 'Eastern Europe', continent: 'Europe', countries: ['POL', 'CZE', 'BLR', 'UKR', 'RUS', 'SVN', 'SVK', 'HRV', 'BIH', 'HUN'] },
  { id: 'southeastern-europe', name: 'Southeastern Europe', continent: 'Europe', countries: ['ROU', 'SRB', 'BGR', 'MDA', 'ALB', 'MNE', 'XKX', 'MKD', 'GRC'] },
  { id: 'turkey-middle-east', name: 'Turkey & the Middle East', continent: 'Asia', countries: ['TUR', 'CYP', 'GEO', 'AZE', 'ARM', 'ISR', 'PSE', 'LBN', 'SYR', 'JOR', 'IRQ', 'IRN'] },
  { id: 'arabian-peninsula', name: 'Arabian Peninsula', continent: 'Asia', countries: ['SAU', 'KWT', 'BHR', 'QAT', 'ARE', 'YEM', 'OMN'] },
  { id: 'the-stans', name: 'The Stans', continent: 'Asia', countries: ['KAZ', 'UZB', 'KGZ', 'TKM', 'TJK', 'AFG'] },
  { id: 'indian-subcontinent', name: 'South Asia', continent: 'Asia', countries: ['IND', 'PAK', 'NPL', 'BTN', 'BGD', 'LKA', 'MDV'] },
  { id: 'east-asia', name: 'East Asia', continent: 'Asia', countries: ['CHN', 'MNG', 'PRK', 'KOR', 'TWN', 'JPN'] },
  { id: 'southeast-asia', name: 'Southeast Asia', continent: 'Asia', countries: ['MMR', 'THA', 'LAO', 'VNM', 'KHM', 'MYS', 'IDN', 'PHL', 'SGP', 'BRN', 'TLS'] },
  { id: 'oceania', name: 'Oceania', continent: 'Oceania', countries: ['AUS', 'NZL', 'PNG', 'PLW', 'FSM', 'MHL', 'SLB', 'KIR', 'TUV', 'NRU', 'VUT', 'FJI', 'WSM', 'TON'] },
  { id: 'north-africa-sahara', name: 'North Africa', continent: 'Africa', countries: ['MAR', 'DZA', 'TUN', 'LBY', 'EGY', 'MRT', 'MLI'] },
  { id: 'west-africa', name: 'West Africa', continent: 'Africa', countries: ['SEN', 'GMB', 'CPV', 'GNB', 'GIN', 'SLE', 'LBR', 'CIV', 'BFA', 'GHA', 'TGO', 'BEN', 'NER', 'NGA'] },
  { id: 'central-africa-horn', name: 'Central Africa & the Horn', continent: 'Africa', countries: ['TCD', 'CMR', 'SDN', 'SSD', 'CAF', 'ERI', 'ETH', 'DJI', 'SOM'] },
  { id: 'congos-east-africa', name: 'The Congos & East Africa', continent: 'Africa', countries: ['STP', 'GNQ', 'GAB', 'COG', 'COD', 'KEN', 'UGA', 'RWA', 'BDI'] },
  { id: 'southern-africa-islands', name: 'Southern Africa & the Islands', continent: 'Africa', countries: ['ZMB', 'ZWE', 'MOZ', 'TZA', 'MWI', 'AGO', 'NAM', 'BWA', 'ZAF', 'LSO', 'SWZ', 'MDG', 'COM', 'SYC', 'MUS'] },
];

/** The default route for a first-time learner: the order of the owner's course script. */
export const LEARNING_PATH: readonly string[] = REGIONS.map((r) => r.id);

/** Regions that face each other across water, so "next to" still means something for islands. */
export const ACROSS_WATER: readonly (readonly [string, string])[] = [
  ['caribbean', 'north-central-america'],
  ['caribbean', 'south-america'],
  ['western-central-europe', 'north-africa-sahara'],
  ['nordics-baltics', 'western-central-europe'],
  ['southeast-asia', 'oceania'],
  ['central-africa-horn', 'arabian-peninsula'],
];

/** Continents in the order the course card lists them. */
export const CONTINENT_ORDER: readonly LearnContinent[] = ['S. America', 'N. America', 'Europe', 'Asia', 'Oceania', 'Africa'];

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
export const FOCUS_WHOLE = new Set(['IDN', 'PHL', 'JPN', 'MYS', 'NZL', 'PNG', 'SLB', 'VUT', 'FJI', 'CPV', 'BHS', 'GRC']);

/** Map labels moved off the label point (screen pixels), where the neighbors crowd them. */
export const LABEL_NUDGE: Record<string, [number, number]> = {
  CHL: [-30, -34],
  ARG: [8, 6],
  GUY: [-14, -8],
  SUR: [14, 8],
};
