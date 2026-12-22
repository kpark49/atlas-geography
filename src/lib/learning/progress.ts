/**
 * What a learner knows, one record per country, saved through the storage
 * module like every other setting. Pure data and small helpers; the course
 * logic that changes it lives in course.ts.
 */
import type { Schema } from '#lib/state/storage.ts';

/** 0 not started, 1 weak, 2 getting there, 3 solid. A level never fades with time; staleness is tracked separately. */
export type Level = 0 | 1 | 2 | 3;

export interface CountryRecord {
  level: Level;
  /** The step (see `steps`) at which this country is due again. */
  due: number;
  /** Right answers in a row without a hint. */
  streak: number;
  misses: number;
  /** When it was last asked or taught (ms since 1970). */
  seen: number;
  /** Named correctly by typing, without a hint, at least once. */
  named: boolean;
}

export interface RegionRecord {
  /** The first check was taken or skipped. */
  tested: boolean;
  /** The final check was passed. */
  done: boolean;
  /** The final check was offered once all its countries turned solid. */
  offered: boolean;
  /** Lessons finished, in a region with a written script (scripts.ts). */
  lesson: number;
  /** First answers in the initial assessment, by country, before any teaching. */
  before?: Record<string, boolean>;
}

export interface LearnProgress {
  countries: Record<string, CountryRecord>;
  regions: Record<string, RegionRecord>;
  /** Questions answered so far: the clock that `due` counts in. */
  steps: number;
  /** The last country asked, so it isn't asked twice running. */
  last: string | null;
  /** A country just confused with another: `ask` comes next, with `with` among the choices. */
  contrast: { ask: string; with: string } | null;
  /** The one-time note about mixed questions was shown. */
  mixedNoteShown: boolean;
  /** The region being learned, so the hub can suggest finishing it. */
  current: string | null;
}

export const emptyProgress = (): LearnProgress => ({
  countries: {},
  regions: {},
  steps: 0,
  last: null,
  contrast: null,
  mixedNoteShown: false,
  current: null,
});

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const count = (value: unknown, fallback = 0) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);

export const learnProgressSchema: Schema<LearnProgress> = {
  key: 'learn-progress',
  version: 1,
  defaults: emptyProgress,
  // Anything malformed is dropped record by record, so one bad entry never costs the rest.
  validate: (p) => ({
    ...emptyProgress(),
    steps: count(p.steps),
    last: typeof p.last === 'string' ? p.last : null,
    contrast: isObject(p.contrast) && typeof p.contrast.ask === 'string' && typeof p.contrast.with === 'string' ? p.contrast : null,
    mixedNoteShown: p.mixedNoteShown === true,
    current: typeof p.current === 'string' ? p.current : null,
    countries: Object.fromEntries(
      Object.entries(isObject(p.countries) ? p.countries : {})
        .filter(([, r]) => isObject(r))
        .map(([id, r]) => [
          id,
          {
            level: Math.max(0, Math.min(3, Math.round(count(r.level)))) as Level,
            due: count(r.due),
            streak: count(r.streak),
            misses: count(r.misses),
            seen: count(r.seen, Date.now()),
            named: r.named === true,
          },
        ]),
    ),
    regions: Object.fromEntries(
      Object.entries(isObject(p.regions) ? p.regions : {})
        .filter(([, r]) => isObject(r))
        .map(([id, r]) => [id, { tested: r.tested === true, done: r.done === true, offered: r.offered === true, lesson: Math.max(0, Math.round(count(r.lesson))), ...(isObject(r.before) ? { before: Object.fromEntries(Object.entries(r.before).map(([country, known]) => [country, known === true])) } : {}) }]),
    ),
  }),
};

export interface LearnSettings {
  /** Lessons are read aloud. */
  sound: boolean;
}

export const learnSettingsSchema: Schema<LearnSettings> = {
  key: 'learn-settings',
  version: 1,
  defaults: () => ({ sound: true }),
};
