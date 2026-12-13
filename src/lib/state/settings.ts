/** Saved settings and stats, each with a versioned schema. */
import type { Level, Region } from '#lib/games/quiz.ts';
import type { ThemeName } from '#lib/map/palette.ts';
import type { Schema } from './storage';

/** Shared by every mode. */
export interface AppSettings {
  theme: ThemeName;
}

export const appSettingsSchema: Schema<AppSettings> = {
  key: 'app',
  version: 1,
  defaults: () => ({ theme: 'light' }),
};

export interface QuizSettings {
  view: 'map' | 'globe';
  region: Region;
  level: Level;
  hints: boolean;
  sound: boolean;
  panels: boolean;
  /** Which island panels are expanded (Caribbean, Pacific). Empty means "use the screen-size default". */
  panelsOpen: boolean[];
}

/** Tall screens (phones, portrait tablets) start on the globe, which fits them better than the wide flat map. */
export function defaultView(): QuizSettings['view'] {
  if (typeof window === 'undefined' || !window.matchMedia) return 'map';
  return window.matchMedia('(orientation: portrait), (max-width: 640px)').matches ? 'globe' : 'map';
}

export const quizSettingsSchema: Schema<QuizSettings> = {
  key: 'quiz-settings',
  version: 1,
  // A view the player chose is saved and kept; this only decides where a first visit starts.
  defaults: () => ({
    view: defaultView(),
    region: 'All',
    level: 'Normal',
    hints: false,
    sound: true,
    panels: true,
    panelsOpen: [],
  }),
};

export interface QuizStats {
  bestStreak: number;
  roundsCompleted: number;
}

export const quizStatsSchema: Schema<QuizStats> = {
  key: 'quiz-stats',
  version: 1,
  defaults: () => ({ bestStreak: 0, roundsCompleted: 0 }),
};
