import { describe, expect, it } from 'vitest';
import { quizSettingsSchema, quizStatsSchema } from './settings.ts';

describe('quiz stats', () => {
  it('drops best times saved before only perfect rounds counted, keeping the rest', () => {
    const old = { bestStreak: 7, roundsCompleted: 12, bestTimes: { 'Africa|All|click||1x|move': 61000 } };
    expect(quizStatsSchema.migrate?.(old, 1)).toEqual({ bestStreak: 7, roundsCompleted: 12, bestTimes: {} });
  });
});

describe('quiz settings', () => {
  it('turns the old "hide island panels" into both panels closed', () => {
    expect(quizSettingsSchema.migrate?.({ sound: true, panels: false, panelsOpen: [true, false] }, 2)).toEqual({
      sound: true,
      panelsOpen: [false, false],
    });
  });

  it('keeps which panels were open when they were shown', () => {
    expect(quizSettingsSchema.migrate?.({ panels: true, panelsOpen: [true, false] }, 2)).toEqual({ panelsOpen: [true, false] });
  });
});
