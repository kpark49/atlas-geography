import { describe, expect, it } from 'vitest';
import { MAP_QUIZZES, QUIZ_GROUPS, quizBySlug } from './mapQuizzes.ts';

describe('QUIZ_GROUPS', () => {
  it('lists every map quiz exactly once', () => {
    const listed = QUIZ_GROUPS.flatMap((g) => [g.slug, ...g.within]);
    expect([...listed].sort()).toEqual(MAP_QUIZZES.map((q) => q.slug).sort());
  });

  it('only names quizzes that exist', () => {
    for (const slug of QUIZ_GROUPS.flatMap((g) => [g.slug, ...g.within])) expect(() => quizBySlug(slug)).not.toThrow();
  });
});
