/**
 * The words Learn shows about a country: its memory cue (or a generated line
 * about where it sits), how to tell it from a look-alike, and its neighbors.
 * Output may contain <b> for emphasis and nothing else.
 */
import { COUNTRY_BY_ID } from '#lib/countries.ts';
import type { LearnGeo } from './course.ts';
import { REGION_OF } from './course.ts';
import { CUES, LANDLOCKED, PAIRS } from './notes.ts';
import { LABEL_NAMES } from './regions.ts';

export const nameOf = (id: string) => COUNTRY_BY_ID.get(id)?.name ?? id;
/** The shorter name used on map labels. */
export const labelOf = (id: string) => LABEL_NAMES[id] ?? nameOf(id);

/** "A", "A and B", "A, B and C". */
export function listOf(items: readonly string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

const DIRECTIONS = ['east', 'northeast', 'north', 'northwest', 'west', 'southwest', 'south', 'southeast'];

/** The compass direction of an offset in map units, or '' when it is shorter than `min`. */
export function compass(dx: number, dy: number, min: number): string {
  if (Math.hypot(dx, dy) < min) return '';
  return DIRECTIONS[(Math.round((Math.atan2(-dy, dx) * 4) / Math.PI) + 8) % 8];
}

/** The memory cue for a country, or a line about where it is in its region. */
export function cueFor(id: string, geo: LearnGeo): string {
  const cue = CUES[id];
  if (cue) return cue;
  const region = REGION_OF.get(id);
  if (!region) return '';
  const centers = region.countries.map((c) => geo.center(c));
  const mean = (k: 0 | 1) => centers.reduce((sum, c) => sum + c[k], 0) / centers.length;
  const [x, y] = geo.center(id);
  const direction = compass(x - mean(0), y - mean(1), 10);
  const where = direction ? `in the ${direction} of ${region.name}` : `near the middle of ${region.name}`;
  if (!geo.neighbors(id).length) return `An island country ${where}.`;
  return `Lies ${where}${LANDLOCKED.has(id) ? ', with no ocean coast' : ''}.`;
}

/** How to tell `id` from `other`, the country picked instead. */
export function pairNote(id: string, other: string, geo: LearnGeo): string {
  const written = PAIRS[[id, other].sort().join('|')];
  if (written) return written;
  const [x, y] = geo.center(id);
  const [ox, oy] = geo.center(other);
  const direction = compass(x - ox, y - oy, 2);
  return direction ? `${nameOf(id)} lies ${direction} of ${nameOf(other)}.` : `${nameOf(id)} is right beside ${nameOf(other)}.`;
}

/** "Brazil, Peru and 3 more" style list of a country's neighbors. */
export function bordersText(id: string, geo: LearnGeo): string {
  const names = geo.neighbors(id).map(nameOf);
  return names.length > 7 ? `${names.slice(0, 6).join(', ')} and ${names.length - 6} more` : listOf(names);
}
