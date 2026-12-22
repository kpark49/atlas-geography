/**
 * How Learn teaches: which region to suggest, which country to ask next, and
 * how each answer moves a country between weak, getting there and solid.
 * Pure functions over LearnProgress (they change the progress passed in), with
 * the map facts they need passed in too, so everything here is testable.
 *
 * The loop, per region: a first check finds what is already known; new
 * countries are met one at a time; then questions get harder as a country
 * gets stronger (pick from three, find it on the map, type its name), spaced
 * further apart each time it is right. Once every country is solid, a final
 * check completes the region.
 */
import { ACROSS_WATER, FIXED_ORDER, LEARNING_PATH, REGIONS, type LearnContinent, type LearnRegion } from './regions.ts';
import type { CountryRecord, LearnProgress, Level, RegionRecord } from './progress.ts';

/** The map facts the course needs about each country. */
export interface LearnGeo {
  /** Neighbors that are in the course (land borders). */
  neighbors(id: string): readonly string[];
  /** Size, for picking a region's anchor country. */
  area(id: string): number;
  /** Middle of the country in map units (y grows downward). */
  center(id: string): readonly [number, number];
}

const DAY = 86_400_000;
/** Steps until a country comes back, by its streak of right answers. */
const GAPS = [2, 4, 8, 16, 32];
/** A solid country not asked for this long (by streak) comes back first, so it isn't forgotten. */
const STALE_AFTER = [1, 3, 7, 14, 30].map((days) => days * DAY);
/** New countries wait while this many are still weak. */
const MAX_WEAK = 3;

export const REGION_BY_ID: ReadonlyMap<string, LearnRegion> = new Map(REGIONS.map((r) => [r.id, r]));
export const REGION_OF: ReadonlyMap<string, LearnRegion> = new Map(REGIONS.flatMap((r) => r.countries.map((id) => [id, r] as const)));
export const COURSE_COUNTRIES: readonly string[] = REGIONS.flatMap((r) => r.countries);

/* ---------- reading progress ---------- */

export function record(p: LearnProgress, id: string, now = Date.now()): CountryRecord {
  return (p.countries[id] ??= { level: 0, due: 0, streak: 0, misses: 0, seen: now, named: false });
}

export function regionRecord(p: LearnProgress, id: string): RegionRecord {
  return (p.regions[id] ??= { tested: false, done: false, offered: false, lesson: 0 });
}

export const levelOf = (p: LearnProgress, id: string): Level => p.countries[id]?.level ?? 0;

/** A solid country that hasn't come up for a while. */
export function isStale(p: LearnProgress, id: string, now: number): boolean {
  const r = p.countries[id];
  if (!r || r.level < 3) return false;
  return now - r.seen > staleAfter(r);
}

const staleAfter = (r: CountryRecord) => STALE_AFTER[Math.min(Math.max(r.streak - 2, 0), STALE_AFTER.length - 1)];

/** Countries started but not solid, or solid but stale: what Review covers. */
export function slipping(p: LearnProgress, now: number, ids: readonly string[] = COURSE_COUNTRIES): string[] {
  return ids.filter((id) => {
    const level = levelOf(p, id);
    return level > 0 && (level < 3 || isStale(p, id, now));
  });
}

/** How many countries are at each level: [not started, weak, getting there, solid]. */
export function levelCounts(p: LearnProgress, ids: readonly string[]): [number, number, number, number] {
  const counts: [number, number, number, number] = [0, 0, 0, 0];
  for (const id of ids) counts[levelOf(p, id)]++;
  return counts;
}

export const isStarted = (p: LearnProgress, region: LearnRegion) => region.countries.some((id) => levelOf(p, id) > 0);
export const continentCountries = (continent: LearnContinent) => REGIONS.filter((r) => r.continent === continent).flatMap((r) => r.countries);

/** The final check needs all but one right in a small region, about 90% in a large one. */
export const passMark = (size: number) => Math.max(size - (size <= 10 ? 1 : Math.round(size * 0.1)), 1);

/* ---------- regions ---------- */

/** Regions that share a land border or face each other across water. */
export function regionNeighbors(geo: LearnGeo): Map<string, Set<string>> {
  const near = new Map(REGIONS.map((r) => [r.id, new Set<string>()]));
  for (const region of REGIONS) {
    for (const id of region.countries) {
      for (const other of geo.neighbors(id)) {
        const otherRegion = REGION_OF.get(other);
        if (otherRegion && otherRegion.id !== region.id) near.get(region.id)!.add(otherRegion.id);
      }
    }
  }
  for (const [a, b] of ACROSS_WATER) {
    near.get(a)!.add(b);
    near.get(b)!.add(a);
  }
  return near;
}

/**
 * The region to learn next, within a continent or anywhere: finish the one
 * in progress first, then grow outward from what is known, along the default
 * path. Null when every region (in the continent) is complete.
 */
export function suggestRegion(p: LearnProgress, near: Map<string, Set<string>>, continent: LearnContinent | null = null): LearnRegion | null {
  const open = REGIONS.filter((r) => !p.regions[r.id]?.done && (!continent || r.continent === continent));
  if (!open.length) return null;
  const current = p.current ? REGION_BY_ID.get(p.current) : undefined;
  if (current && !p.regions[current.id]?.done && isStarted(p, current) && (!continent || current.continent === continent)) return current;
  const known = new Set(
    REGIONS.filter((r) => p.regions[r.id]?.done || levelCounts(p, r.countries)[3] >= r.countries.length * 0.6).map((r) => r.id),
  );
  if (current) known.add(current.id);
  const touchesKnown = (r: LearnRegion) => [...(near.get(r.id) ?? [])].some((id) => known.has(id));
  const score = (r: LearnRegion) => LEARNING_PATH.indexOf(r.id) - 4 * Number(touchesKnown(r)) - 3 * Number(isStarted(p, r));
  return open.reduce((best, r) => (score(r) < score(best) ? r : best));
}

/**
 * The order a region's countries are taught in: the biggest first, then
 * neighbor to neighbor (the biggest available each time); islands join by
 * whatever is nearest.
 */
export function teachingOrder(region: LearnRegion, geo: LearnGeo): string[] {
  if (FIXED_ORDER.has(region.id)) return [...region.countries];
  const left = new Set(region.countries);
  const bigger = (a: string, b: string) => (geo.area(b) > geo.area(a) ? b : a);
  const distance = (a: string, b: string) => Math.hypot(geo.center(a)[0] - geo.center(b)[0], geo.center(a)[1] - geo.center(b)[1]);
  let current = region.countries.reduce(bigger);
  const order = [current];
  left.delete(current);
  while (left.size) {
    const remaining = [...left];
    const touching = remaining.filter((id) => geo.neighbors(current).includes(id));
    const touchingAny = remaining.filter((id) => order.some((o) => geo.neighbors(o).includes(id)));
    const next = touching.length
      ? touching.reduce(bigger)
      : touchingAny.length
        ? touchingAny.reduce(bigger)
        : remaining.reduce((a, b) => (distance(b, current) < distance(a, current) ? b : a));
    order.push(next);
    left.delete(next);
    current = next;
  }
  return order;
}

/* ---------- the practice loop ---------- */

/** The kind of question a country gets, by how well it is known. */
export type QuestionKind = 'meet' | 'pick' | 'find' | 'type';
export const questionFor = (level: Level): QuestionKind => (['meet', 'pick', 'find', 'type'] as const)[level];

/**
 * The next country to ask, from `pool`: a just-confused country first, then
 * the longest-forgotten stale one, then whatever is due, then a new one
 * (while few are weak), then the soonest due.
 */
export function chooseNext(p: LearnProgress, pool: readonly string[], now: number): string {
  const seen = pool.filter((id) => levelOf(p, id) > 0 && id !== p.last);
  const fresh = pool.find((id) => levelOf(p, id) === 0);
  const soonest = (ids: string[]) => ids.reduce((a, b) => (record(p, b, now).due < record(p, a, now).due ? b : a));
  if (p.contrast && seen.includes(p.contrast.ask)) return p.contrast.ask;
  const stale = seen.filter((id) => isStale(p, id, now));
  if (stale.length) {
    const overdue = (id: string) => (now - record(p, id, now).seen) / staleAfter(record(p, id, now));
    return stale.reduce((a, b) => (overdue(b) > overdue(a) ? b : a));
  }
  const due = seen.filter((id) => record(p, id, now).due <= p.steps);
  if (due.length) return soonest(due);
  if (fresh && pool.filter((id) => levelOf(p, id) === 1).length < MAX_WEAK) return fresh;
  if (seen.length) return soonest(seen);
  return fresh ?? p.last ?? pool[0];
}

/** A new country has been shown: it starts weak and comes back soon. */
export function meet(p: LearnProgress, id: string, now: number): void {
  Object.assign(record(p, id, now), { level: 1, due: p.steps + 1, streak: 0, seen: now });
  p.steps++;
}

export interface Answer {
  right: boolean;
  /** The country clicked or typed instead, if any. */
  picked?: string | null;
  /** A hint was used: right still counts, but doesn't raise the level. */
  helped?: boolean;
  /** Answered by typing the name. */
  typed?: boolean;
}

/** Score an answer: right moves a country up and spaces it out; wrong moves it down and brings it back soon. */
export function markAnswer(p: LearnProgress, id: string, answer: Answer, now: number): void {
  const r = record(p, id, now);
  p.steps++;
  r.seen = now;
  if (answer.right) {
    if (!answer.helped) {
      r.level = Math.min(3, r.level + 1) as Level;
      r.streak++;
      if (answer.typed) r.named = true;
    }
    r.due = p.steps + (answer.helped ? 2 : GAPS[Math.min(r.streak, GAPS.length - 1)]);
  } else {
    r.level = Math.max(1, r.level - 1) as Level;
    r.streak = 0;
    r.misses++;
    r.due = p.steps + 2;
    // Confusing two known countries puts them side by side next time.
    const picked = answer.picked;
    if (picked && picked !== id && levelOf(p, picked) > 0) p.contrast = { ask: picked, with: id };
  }
}

/* ---------- revisiting finished regions ---------- */

/** While learning a region, every this many questions one comes from a finished region of the same continent. */
export const REVISIT_EVERY = 10;

/** The countries of a continent's finished regions, other than `region`: what revisits draw on. */
export function finishedAround(p: LearnProgress, region: LearnRegion): string[] {
  return REGIONS.filter((r) => r.continent === region.continent && r.id !== region.id && p.regions[r.id]?.done).flatMap((r) => r.countries);
}

/**
 * The finished-region country to revisit: the longest-forgotten stale one,
 * else the most overdue, else the one due soonest (so a revisit always has
 * something to ask). Null when there is nothing finished to revisit.
 */
export function pickRevisit(p: LearnProgress, pool: readonly string[], now: number): string | null {
  const known = pool.filter((id) => levelOf(p, id) > 0 && id !== p.last);
  if (!known.length) return null;
  const stale = known.filter((id) => isStale(p, id, now));
  if (stale.length) {
    const overdue = (id: string) => (now - record(p, id, now).seen) / staleAfter(record(p, id, now));
    return stale.reduce((a, b) => (overdue(b) > overdue(a) ? b : a));
  }
  return known.reduce((a, b) => (record(p, b, now).due < record(p, a, now).due ? b : a));
}

/* ---------- checks ---------- */

/** A country found in a region's first check starts as getting there. */
export function firstCheckHit(p: LearnProgress, id: string, hits: number, now: number): void {
  Object.assign(record(p, id, now), { level: 2, streak: 1, seen: now, due: p.steps + 6 + hits });
}

/**
 * Grade a region's final check. Passing completes the region and makes every
 * country found solid; misses go back to weak either way. A written lesson's
 * assessment decides for itself whether it was `passed`.
 */
export function gradeFinal(p: LearnProgress, region: LearnRegion, missed: readonly string[], now: number, random = Math.random, passed = region.countries.length - missed.length >= passMark(region.countries.length)): boolean {
  for (const id of region.countries) {
    const r = record(p, id, now);
    r.seen = now;
    if (missed.includes(id)) Object.assign(r, { level: 1, streak: 0, misses: r.misses + 1, due: p.steps });
    else if (passed) Object.assign(r, { level: 3, streak: Math.max(r.streak, 2), due: p.steps + 4 + Math.floor(random() * 12) });
    else if (r.level < 2) Object.assign(r, { level: 2, streak: 1, due: p.steps + 8 });
  }
  if (passed) Object.assign(regionRecord(p, region.id), { done: true, offered: true });
  return passed;
}

/** When a region is next worth reviewing: as its first country goes stale, or tomorrow while any is still shaky. */
export function reviewDate(p: LearnProgress, ids: readonly string[], now: number): number {
  return Math.min(...ids.map((id) => {
    const r = p.countries[id];
    return r?.level === 3 ? r.seen + staleAfter(r) : now + DAY;
  }));
}

/** Up to 12 countries for a review: the longest-unseen stale ones first, then the weakest. */
export function reviewPool(p: LearnProgress, now: number): string[] {
  const all = slipping(p, now);
  const seenAt = (id: string) => p.countries[id]?.seen ?? 0;
  const stale = all.filter((id) => isStale(p, id, now)).sort((a, b) => seenAt(a) - seenAt(b)).slice(0, 4);
  const rest = all.filter((id) => !stale.includes(id)).sort((a, b) => levelOf(p, a) - levelOf(p, b) || seenAt(a) - seenAt(b));
  return [...stale, ...rest].slice(0, 12);
}
