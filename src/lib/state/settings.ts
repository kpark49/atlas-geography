/** Saved settings and stats, each with a versioned schema. */
import type { Level } from '#lib/games/fame.ts';
import { LEVELS } from '#lib/games/fame.ts';
import { TYPINGS, type Typing } from '#lib/games/names.ts';
import { CONTINENTS, normalizeRegions, type RegionChip } from '#lib/games/regions.ts';
import type { Schema } from './storage';

export type ThemeChoice = 'light' | 'dark' | 'auto';

/** Shared by every mode. */
export interface AppSettings {
  theme: ThemeChoice;
}

export const appSettingsSchema: Schema<AppSettings> = {
  key: 'app',
  version: 1,
  // New visitors follow their device; a saved light or dark choice is kept.
  defaults: () => ({ theme: 'auto' }),
  validate: (data) => (['light', 'dark', 'auto'].includes(data.theme) ? data : { theme: 'auto' }),
};

export type QuestionType = 'click' | 'type';
/** Off, or a stopwatch on the whole round. */
export type TimerMode = 'off' | 'round';
export type AfterMiss = 'move' | 'reask';
export type AnsweredStyle = 'keep' | 'fade';

export const ATTEMPTS = [1, 2, 3] as const;

export interface QuizSettings {
  view: 'map' | 'globe';
  regions: RegionChip[];
  level: Level;
  questionType: QuestionType;
  attempts: number;
  timer: TimerMode;
  afterMiss: AfterMiss;
  typing: Typing;
  answered: AnsweredStyle;
  sound: boolean;
  /** Which island panels are expanded (Caribbean, Pacific). Empty means "use the screen-size default". */
  panelsOpen: boolean[];
}

/** Tall screens (phones, portrait tablets) start on the globe, which fits them better than the wide flat map. */
export function defaultView(): QuizSettings['view'] {
  if (typeof window === 'undefined' || !window.matchMedia) return 'map';
  return window.matchMedia('(orientation: portrait), (max-width: 640px)').matches ? 'globe' : 'map';
}

const oneOf = <T>(value: T, allowed: readonly T[], fallback: T): T => (allowed.includes(value) ? value : fallback);

export const quizSettingsSchema: Schema<QuizSettings> = {
  key: 'quiz-settings',
  version: 3,
  // A view the player chose is saved and kept; this only decides where a first visit starts.
  defaults: () => ({
    view: defaultView(),
    regions: [...CONTINENTS],
    level: 'All',
    questionType: 'click',
    attempts: 1,
    timer: 'off',
    afterMiss: 'move',
    typing: 'Forgiving',
    answered: 'keep',
    sound: true,
    panelsOpen: [],
  }),
  migrate: (data, fromVersion) => {
    if (typeof data !== 'object' || data === null) return data;
    let next = data as Record<string, unknown>;
    // Version 1 had one Region dropdown and Easy / Normal / Hard levels.
    if (fromVersion === 1) {
      const old = next as { region?: string; level?: string };
      const levels: Record<string, Level> = { Easy: 'Top50', Normal: 'Top100', Hard: 'All' };
      next = {
        ...next,
        regions: !old.region || old.region === 'All' ? [...CONTINENTS] : [old.region],
        level: levels[old.level ?? ''] ?? 'All',
      };
    }
    // Version 2's "Island panels: Hide" removed the panels; now hiding only closes them.
    if (fromVersion <= 2) {
      const { panels, ...rest } = next;
      next = panels === false ? { ...rest, panelsOpen: [false, false] } : rest;
    }
    return next;
  },
  validate: (s) => ({
    ...s,
    view: oneOf(s.view, ['map', 'globe'], 'map'),
    // The best-known lists and regions are one choice: a Top 50 or Top 100 list has no regions.
    regions: oneOf(s.level, LEVELS, 'All') === 'All' ? normalizeRegions(s.regions) : [],
    level: oneOf(s.level, LEVELS, 'All'),
    questionType: oneOf(s.questionType, ['click', 'type'], 'click'),
    attempts: oneOf(s.attempts, ATTEMPTS, 1),
    // The per-question countdown is gone; anyone who used it keeps a timer, as the round stopwatch.
    timer: (s.timer as string) === 'question' ? 'round' : oneOf(s.timer, ['off', 'round'], 'off'),
    afterMiss: oneOf(s.afterMiss, ['move', 'reask'], 'move'),
    typing: oneOf(s.typing, TYPINGS, 'Forgiving'),
    answered: oneOf(s.answered, ['keep', 'fade'], 'keep'),
  }),
};

export interface QuizStats {
  bestStreak: number;
  roundsCompleted: number;
  /** Fastest perfect whole-round times (ms), by the settings that shape a round. */
  bestTimes: Record<string, number>;
}

export const quizStatsSchema: Schema<QuizStats> = {
  key: 'quiz-stats',
  version: 2,
  defaults: () => ({ bestStreak: 0, roundsCompleted: 0, bestTimes: {} }),
  // Version 1 counted best times from any finished round; now only perfect rounds count, so old times are dropped.
  migrate: (data, fromVersion) =>
    fromVersion === 1 && typeof data === 'object' && data !== null ? { ...data, bestTimes: {} } : data,
};

/** Which best time a round competes with: rounds with the same regions, level and rules. */
export function bestTimeKey(s: QuizSettings): string {
  return [
    [...s.regions].sort().join('+'),
    s.level,
    s.questionType,
    s.questionType === 'type' ? s.typing : '',
    `${s.attempts}x`,
    s.afterMiss,
  ].join('|');
}

/** The flag quiz: see a flag, type the country. Its own settings, kept apart from the map quiz's. */
export interface FlagQuizSettings {
  regions: RegionChip[];
  level: Level;
  attempts: number;
  timer: TimerMode;
  afterMiss: AfterMiss;
  typing: Typing;
  sound: boolean;
}

export const flagQuizSettingsSchema: Schema<FlagQuizSettings> = {
  key: 'flag-quiz-settings',
  version: 1,
  defaults: () => ({
    regions: [...CONTINENTS],
    level: 'All',
    attempts: 1,
    timer: 'off',
    afterMiss: 'move',
    typing: 'Forgiving',
    sound: true,
  }),
  validate: (s) => ({
    regions: oneOf(s.level, LEVELS, 'All') === 'All' ? normalizeRegions(s.regions) : [],
    level: oneOf(s.level, LEVELS, 'All'),
    attempts: oneOf(s.attempts, ATTEMPTS, 1),
    timer: oneOf(s.timer, ['off', 'round'], 'off'),
    afterMiss: oneOf(s.afterMiss, ['move', 'reask'], 'move'),
    typing: oneOf(s.typing, TYPINGS, 'Forgiving'),
    sound: typeof s.sound === 'boolean' ? s.sound : true,
  }),
};

/** The flag quiz's streak and best times, kept apart from the map quiz's. */
export const flagQuizStatsSchema: Schema<QuizStats> = {
  key: 'flag-quiz-stats',
  version: 1,
  defaults: () => ({ bestStreak: 0, roundsCompleted: 0, bestTimes: {} }),
};

/** Which best time a flag round competes with: rounds with the same countries and rules. */
export function flagBestTimeKey(s: FlagQuizSettings): string {
  return [[...s.regions].sort().join('+'), s.level, s.typing, `${s.attempts}x`, s.afterMiss].join('|');
}
