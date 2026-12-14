import data from '#data/generated/countries.json';

export type Continent = 'Africa' | 'Asia' | 'Europe' | 'N. America' | 'S. America' | 'Oceania';

export interface Country {
  /** Position in every generated map array. */
  index: number;
  /** ISO 3166-1 alpha-3 code (or an `x-` code for a few territories). */
  id: string;
  name: string;
  continent: Continent | null;
  playable: boolean;
  aliases: string[];
  /** Full proper name (e.g. Democratic Republic of the Congo); the same as `name` unless that is shortened. */
  fullName: string;
  neighbors: string[];
}

export const COUNTRIES: readonly Country[] = data.map((entry, index) => ({
  index,
  id: entry.id,
  name: entry.name,
  continent: entry.continent as Continent | null,
  playable: entry.playable,
  aliases: 'aliases' in entry && entry.aliases ? entry.aliases : [],
  fullName: 'fullName' in entry && entry.fullName ? entry.fullName : entry.name,
  neighbors: entry.neighbors,
}));

export const COUNTRY_BY_ID: ReadonlyMap<string, Country> = new Map(COUNTRIES.map((c) => [c.id, c]));
