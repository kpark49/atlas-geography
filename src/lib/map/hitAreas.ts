/**
 * How close a click or tap must come to a small country to count as it. The
 * owner chose every number by trying them out (/hit-areas on the development
 * server, where they can be tuned again).
 */
import { COUNTRIES } from '#lib/countries.ts';
import type { CountryGeometry } from './mapData';

/** Small countries, sorted by where they are. The Caribbean and the Pacific are those in the island close-ups. */
export type SmallGroup = 'caribbean' | 'pacific' | 'islands' | 'landlocked' | 'coastal';

export interface Reach {
  /** Over open water, and over another country (px), from the country's dot or the middle of each of its parts. */
  water: number;
  land: number;
  /** From its dot in an island close-up (px). */
  closeUp?: number;
}

export type HitSettings = Record<SmallGroup, Reach> & {
  /** How far a press may wander (px) before it is a drag instead of a click. */
  wobble: number;
};

/** For a mouse or pen, and for a finger. */
export type HitAreas = Readonly<Record<'mouse' | 'touch', HitSettings>>;

export const HIT_AREAS: HitAreas = {
  mouse: {
    caribbean: { water: 7, land: 3, closeUp: 8 },
    pacific: { water: 14, land: 5, closeUp: 8 },
    islands: { water: 8, land: 3 },
    landlocked: { water: 3, land: 3 },
    coastal: { water: 6, land: 4 },
    wobble: 5,
  },
  touch: {
    caribbean: { water: 10, land: 3, closeUp: 14 },
    pacific: { water: 14, land: 4, closeUp: 14 },
    islands: { water: 8, land: 4 },
    landlocked: { water: 5, land: 5 },
    coastal: { water: 7, land: 5 },
    wobble: 10,
  },
};

const LANDLOCKED = new Set(['VAT', 'SMR', 'LIE', 'LUX', 'AND', 'SWZ', 'LSO', 'XKX']);

/** Which group a country is in, or null if it is big enough to click without help. */
export function smallGroup(index: number, { snap, dot, globeDot }: Pick<CountryGeometry, 'snap' | 'dot' | 'globeDot'>): SmallGroup | null {
  const { id, continent, neighbors, playable } = COUNTRIES[index];
  if (!playable || !(snap || dot || globeDot)) return null;
  if (globeDot) return continent === 'Oceania' ? 'pacific' : 'caribbean';
  if (LANDLOCKED.has(id)) return 'landlocked';
  return neighbors.length ? 'coastal' : 'islands';
}
