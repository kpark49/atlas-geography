import { describe, expect, it } from 'vitest';
import { quizStatsSchema } from './settings.ts';

describe('quiz stats', () => {
  it('drops best times saved before only perfect rounds counted, keeping the rest', () => {
    const old = { bestStreak: 7, roundsCompleted: 12, bestTimes: { 'Africa|All|click||1x|move': 61000 } };
    expect(quizStatsSchema.migrate?.(old, 1)).toEqual({ bestStreak: 7, roundsCompleted: 12, bestTimes: {} });
  });
});
