/**
 * Matching typed answers to countries, for the "Type the name" question type.
 *
 * Strict: ignores capitals, accents and extra spaces; otherwise the name (or
 * full name) must be exact.
 * Forgiving: also ignores punctuation and small words, expands common
 * abbreviations, accepts alternate names, and accepts a small typo, but only
 * one that cannot be mistaken for another country.
 */

export type Typing = 'Strict' | 'Forgiving';
export const TYPINGS: readonly Typing[] = ['Strict', 'Forgiving'];

export interface NamedCountry {
  index: number;
  name: string;
  fullName: string;
  aliases: readonly string[];
}

export type TypedMatch = { kind: 'empty' } | { kind: 'country'; index: number } | { kind: 'unknown' };

/** Lower case, no accents, single spaces. */
export function normalizeStrict(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const SMALL_WORDS = new Set(['the', 'and', 'of']);
const ABBREVIATIONS: Record<string, string> = {
  st: 'saint',
  rep: 'republic',
  repub: 'republic',
  dem: 'democratic',
  is: 'islands',
  isl: 'islands',
  eq: 'equatorial',
  fed: 'federated',
  n: 'north',
  s: 'south',
  e: 'east',
};

/** Forgiving key: no punctuation, small words or spaces, abbreviations spelled out. */
export function normalizeForgiving(text: string): string {
  return normalizeStrict(text)
    .replace(/&/g, ' and ')
    .replace(/['’‘`.]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((word) => ABBREVIATIONS[word] ?? word)
    .filter((word) => !SMALL_WORDS.has(word))
    .join('');
}

/** Typos allowed for a name of this length (in its forgiving key): none for short names. */
function typoAllowance(length: number): number {
  return length <= 4 ? 0 : length <= 7 ? 1 : 2;
}

/** Edit distance counting a swap of two neighbouring letters as one edit; stops early above `cap`. */
export function editDistance(a: string, b: string, cap = 3): number {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  let previous2: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) value = Math.min(value, previous2[j - 2] + 1);
      current.push(value);
      rowMin = Math.min(rowMin, value);
    }
    if (rowMin > cap) return cap + 1;
    previous2 = previous;
    previous = current;
  }
  return previous[b.length];
}

/** How much closer the intended country must be than any other, for a typo to count. */
const TYPO_MARGIN = 2;

export class NameMatcher {
  private readonly strict = new Map<string, number>();
  private readonly forgiving = new Map<string, number>();
  /** Every forgiving key, with its country. */
  private readonly keys: { key: string; index: number }[] = [];

  constructor(countries: readonly NamedCountry[]) {
    for (const country of countries) {
      for (const name of new Set([country.name, country.fullName])) this.strict.set(normalizeStrict(name), country.index);
      for (const name of new Set([country.name, country.fullName, ...country.aliases])) {
        const key = normalizeForgiving(name);
        if (!key) continue;
        const owner = this.forgiving.get(key);
        if (owner !== undefined && owner !== country.index) throw new Error(`"${name}" would match two countries`);
        if (owner === undefined) this.keys.push({ key, index: country.index });
        this.forgiving.set(key, country.index);
      }
    }
  }

  match(text: string, typing: Typing): TypedMatch {
    if (!normalizeStrict(text)) return { kind: 'empty' };
    const strict = this.strict.get(normalizeStrict(text));
    if (strict !== undefined) return { kind: 'country', index: strict };
    if (typing === 'Strict') return { kind: 'unknown' };
    const key = normalizeForgiving(text);
    const exact = this.forgiving.get(key);
    if (exact !== undefined) return { kind: 'country', index: exact };
    const typo = this.typo(key);
    return typo === null ? { kind: 'unknown' } : { kind: 'country', index: typo };
  }

  /** The one country a misspelled key clearly means, or null when it is unclear. */
  private typo(guess: string): number | null {
    if (guess.length < 4) return null;
    // Closest distance to each country, and whether that is within its typo allowance.
    const best = new Map<number, { distance: number; allowed: boolean }>();
    for (const { key, index } of this.keys) {
      const distance = editDistance(guess, key);
      const allowed = distance <= typoAllowance(key.length);
      const current = best.get(index);
      if (!current || distance < current.distance || (distance === current.distance && allowed)) best.set(index, { distance, allowed });
    }
    let winner: number | null = null;
    let winnerDistance = Infinity;
    for (const [index, { distance, allowed }] of best) {
      if (allowed && distance < winnerDistance) {
        winner = index;
        winnerDistance = distance;
      }
    }
    if (winner === null) return null;
    for (const [index, { distance }] of best) {
      if (index !== winner && distance < winnerDistance + TYPO_MARGIN) return null;
    }
    // A guess that runs into another country's name ("Dominican", "Nigeri") is never a typo.
    for (const { key, index } of this.keys) {
      if (index !== winner && (key.startsWith(guess) || guess.startsWith(key))) return null;
    }
    return winner;
  }
}
