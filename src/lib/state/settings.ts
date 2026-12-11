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

export const quizSettingsSchema: Schema<QuizSettings> = {
  key: 'quiz-settings',
  version: 1,
  defaults: () => ({
    view: 'map',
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
