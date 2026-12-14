/**
 * Which countries each region chip covers. A round asks every country covered
 * by any selected chip.
 */
import type { Continent } from '#lib/countries.ts';

export const CONTINENTS: readonly Continent[] = ['Africa', 'Asia', 'Europe', 'N. America', 'S. America', 'Oceania'];

/** Countries that count as part of more than one continent. Everyone else uses their own continent. */
const EXTRA_CONTINENTS: Record<string, Continent[]> = {
  RUS: ['Asia'],
  TUR: ['Europe'],
  CYP: ['Europe'],
};

/** The second row of chips: smaller regions, by country id. */
export const SUBREGIONS = {
  Caribbean: ['ATG', 'BHS', 'BRB', 'CUB', 'DMA', 'DOM', 'GRD', 'HTI', 'JAM', 'KNA', 'LCA', 'VCT', 'TTO'],
  'Central America': ['BLZ', 'CRI', 'SLV', 'GTM', 'HND', 'NIC', 'PAN'],
  'Middle East': ['BHR', 'CYP', 'EGY', 'IRN', 'IRQ', 'ISR', 'JOR', 'KWT', 'LBN', 'OMN', 'PSE', 'QAT', 'SAU', 'SYR', 'TUR', 'ARE', 'YEM'],
  'Southeast Asia': ['BRN', 'KHM', 'IDN', 'LAO', 'MYS', 'MMR', 'PHL', 'SGP', 'THA', 'TLS', 'VNM'],
  'East Asia': ['CHN', 'JPN', 'MNG', 'PRK', 'KOR', 'TWN'],
  'South Asia': ['AFG', 'BGD', 'BTN', 'IND', 'MDV', 'NPL', 'PAK', 'LKA'],
  'Central Asia': ['KAZ', 'KGZ', 'TJK', 'TKM', 'UZB'],
  Balkans: ['ALB', 'BIH', 'BGR', 'HRV', 'GRC', 'XKX', 'MNE', 'MKD', 'SRB', 'SVN'],
  Nordic: ['DNK', 'FIN', 'ISL', 'NOR', 'SWE'],
  'West Africa': ['BEN', 'BFA', 'CPV', 'CIV', 'GMB', 'GHA', 'GIN', 'GNB', 'LBR', 'MLI', 'MRT', 'NER', 'NGA', 'SEN', 'SLE', 'TGO'],
  'East Africa': ['BDI', 'COM', 'DJI', 'ERI', 'ETH', 'KEN', 'MDG', 'MUS', 'RWA', 'SYC', 'SOM', 'SSD', 'TZA', 'UGA'],
  'Southern Africa': ['AGO', 'BWA', 'LSO', 'MWI', 'MOZ', 'NAM', 'ZAF', 'SWZ', 'ZMB', 'ZWE'],
  'Pacific Islands': ['FJI', 'KIR', 'MHL', 'FSM', 'NRU', 'PLW', 'PNG', 'WSM', 'SLB', 'TON', 'TUV', 'VUT'],
} as const satisfies Record<string, readonly string[]>;

export type Subregion = keyof typeof SUBREGIONS;
export type RegionChip = Continent | Subregion;

export const SUBREGION_NAMES = Object.keys(SUBREGIONS) as Subregion[];

/** Every continent a country belongs to. */
export function continentsOf(country: { id: string; continent: Continent | null }): Continent[] {
  if (!country.continent) return [];
  return [country.continent, ...(EXTRA_CONTINENTS[country.id] ?? [])];
}

/** Whether a country is covered by any of the selected chips. */
export function inRegions(country: { id: string; continent: Continent | null }, chips: readonly RegionChip[]): boolean {
  const continents = continentsOf(country);
  return chips.some((chip) =>
    chip in SUBREGIONS ? (SUBREGIONS[chip as Subregion] as readonly string[]).includes(country.id) : continents.includes(chip as Continent),
  );
}

export function isRegionChip(value: unknown): value is RegionChip {
  return typeof value === 'string' && (CONTINENTS.includes(value as Continent) || value in SUBREGIONS);
}
