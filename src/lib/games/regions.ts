/**
 * The regions a round can ask about, as a tree: each continent splits into
 * smaller regions, plus a "Rest of …" group for the countries none of those
 * cover. A round asks every country covered by any selected region.
 *
 * A selection is a list of chips: a continent means all of it; otherwise its
 * smaller regions are listed one by one. `normalizeRegions` keeps it in that
 * shape, so the same countries are always saved the same way.
 */
import { COUNTRIES, type Continent } from '#lib/countries.ts';
import { FAME_RANKING } from './fame.ts';

export const CONTINENTS: readonly Continent[] = ['Africa', 'Asia', 'Europe', 'N. America', 'S. America', 'Oceania'];

/** Countries that count as part of more than one continent. Everyone else uses their own continent. */
const EXTRA_CONTINENTS: Record<string, Continent[]> = {
  RUS: ['Asia'],
  TUR: ['Europe'],
  CYP: ['Europe'],
};

/**
 * Smaller regions, by country id. Each sits under one continent and only
 * covers that continent's countries (so Egypt counts as Africa, not as part
 * of the Middle East under Asia).
 */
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
export type RestRegion = `Rest of ${Continent}`;
export type RegionChip = Continent | Subregion | RestRegion;

export const SUBREGION_NAMES = Object.keys(SUBREGIONS) as Subregion[];

const PARENT: Record<Subregion, Continent> = {
  Caribbean: 'N. America',
  'Central America': 'N. America',
  'Middle East': 'Asia',
  'Southeast Asia': 'Asia',
  'East Asia': 'Asia',
  'South Asia': 'Asia',
  'Central Asia': 'Asia',
  Balkans: 'Europe',
  Nordic: 'Europe',
  'West Africa': 'Africa',
  'East Africa': 'Africa',
  'Southern Africa': 'Africa',
  'Pacific Islands': 'Oceania',
};

type Place = { id: string; continent: Continent | null };

/** Every continent a country belongs to. */
export function continentsOf(country: Place): Continent[] {
  if (!country.continent) return [];
  return [country.continent, ...(EXTRA_CONTINENTS[country.id] ?? [])];
}

const subregionsOf = (continent: Continent) => SUBREGION_NAMES.filter((s) => PARENT[s] === continent);
const restOf = (continent: Continent): RestRegion => `Rest of ${continent}`;
const isContinent = (chip: string): chip is Continent => CONTINENTS.includes(chip as Continent);
const isSubregion = (chip: string): chip is Subregion => chip in SUBREGIONS;
const restContinent = (chip: string): Continent | null =>
  chip.startsWith('Rest of ') && isContinent(chip.slice(8)) ? (chip.slice(8) as Continent) : null;

/** Whether a country is in one region (continent, smaller region or "Rest of …"). */
function inRegion(country: Place, chip: RegionChip): boolean {
  const continents = continentsOf(country);
  if (isContinent(chip)) return continents.includes(chip);
  if (isSubregion(chip)) return continents.includes(PARENT[chip]) && (SUBREGIONS[chip] as readonly string[]).includes(country.id);
  const continent = restContinent(chip)!;
  return continents.includes(continent) && !subregionsOf(continent).some((s) => inRegion(country, s));
}

/** Whether the regions are every continent: the whole world. */
export function isWholeWorld(chips: readonly RegionChip[]): boolean {
  return CONTINENTS.every((c) => chips.includes(c));
}

/** Whether a country is covered by any of the selected regions. */
export function inRegions(country: Place, chips: readonly RegionChip[]): boolean {
  return chips.some((chip) => inRegion(country, chip));
}

const PLAYABLE = COUNTRIES.filter((c) => c.playable);

/** How many playable countries a region covers. */
export function regionSize(chip: RegionChip): number {
  return PLAYABLE.filter((c) => inRegion(c, chip)).length;
}

const fame = (id: string) => {
  const rank = FAME_RANKING.indexOf(id);
  return rank === -1 ? FAME_RANKING.length : rank;
};

/** The countries a region covers, by name, best known first. */
export function regionCountries(chip: RegionChip): string[] {
  return PLAYABLE.filter((c) => inRegion(c, chip))
    .sort((a, b) => fame(a.id) - fame(b.id) || a.name.localeCompare(b.name))
    .map((c) => c.name);
}

export interface ContinentNode {
  continent: Continent;
  /** The smaller regions that together cover the continent; empty when it has none. */
  parts: RegionChip[];
}

/** The tree the settings show: each continent with the parts it splits into. */
export const REGION_TREE: readonly ContinentNode[] = CONTINENTS.map((continent) => {
  const subs = subregionsOf(continent);
  if (subs.length === 0) return { continent, parts: [] };
  const rest = restOf(continent);
  return { continent, parts: regionSize(rest) > 0 ? [...subs, rest] : subs };
});

const NODE = new Map(REGION_TREE.map((n) => [n.continent, n]));

/** The continent a part belongs to. */
function parentOf(chip: RegionChip): Continent {
  if (isContinent(chip)) return chip;
  if (isSubregion(chip)) return PARENT[chip];
  return restContinent(chip)!;
}

export type Tick = 'all' | 'some' | 'none';

/** How much of a continent is selected, for its checkbox. */
export function continentTick(chips: readonly RegionChip[], continent: Continent): Tick {
  if (chips.includes(continent)) return 'all';
  return NODE.get(continent)!.parts.some((p) => chips.includes(p)) ? 'some' : 'none';
}

/** Whether one part is selected (directly, or through its whole continent). */
export function partTicked(chips: readonly RegionChip[], part: RegionChip): boolean {
  return chips.includes(part) || chips.includes(parentOf(part));
}

/** A continent whose parts are all selected is saved as the continent; duplicates and unknown chips go. */
export function normalizeRegions(chips: readonly RegionChip[]): RegionChip[] {
  const known = [...new Set(chips.filter(isRegionChip))];
  const result: RegionChip[] = [];
  for (const { continent, parts } of REGION_TREE) {
    const whole = known.includes(continent) || (parts.length > 0 && parts.every((p) => known.includes(p)));
    if (whole) result.push(continent);
    else result.push(...parts.filter((p) => known.includes(p)));
  }
  return result;
}

/** Ticks or unticks a whole continent: a partly ticked one becomes fully ticked. */
export function toggleContinent(chips: readonly RegionChip[], continent: Continent): RegionChip[] {
  const others = chips.filter((c) => parentOf(c) !== continent);
  return normalizeRegions(continentTick(chips, continent) === 'all' ? others : [...others, continent]);
}

/** Ticks or unticks one part of a continent. */
export function togglePart(chips: readonly RegionChip[], part: RegionChip): RegionChip[] {
  const continent = parentOf(part);
  // Spell a whole continent out as its parts, so one of them can be taken away.
  const expanded = chips.flatMap((c) => (c === continent ? NODE.get(continent)!.parts : [c]));
  return normalizeRegions(expanded.includes(part) ? expanded.filter((c) => c !== part) : [...expanded, part]);
}

export function isRegionChip(value: unknown): value is RegionChip {
  return typeof value === 'string' && (isContinent(value) || isSubregion(value) || restContinent(value) !== null);
}
