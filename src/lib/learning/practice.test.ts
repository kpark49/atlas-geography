import { describe, expect, it } from 'vitest';
import { emptyProgress } from './progress.ts';
import { gradeFinal, record, REGION_BY_ID, reviewDate } from './course.ts';
import { Praise, nameChoices, PARTS, practiceOrder, requeue, scoreAssessment, type PartAnswer } from './practice.ts';
import { FRENCH_GUIANA } from './scripts.ts';

const ask = (...ids: string[]) => ids.map((id) => ({ id }));
const DAY = 86_400_000;

describe('practice order', () => {
  it('never asks the same country twice running, or opens with the one just shown', () => {
    for (let i = 0; i < 100; i++) {
      const order = practiceOrder({ questions: ask('URY', 'PRY', 'BRA', 'PRY', 'ARG', 'URY') }, 'URY').map((q) => q.id);
      expect([...order].sort()).toEqual(['ARG', 'BRA', 'PRY', 'PRY', 'URY', 'URY']);
      expect(order[0]).not.toBe('URY');
      order.forEach((id, j) => j && expect(id).not.toBe(order[j - 1]));
    }
  });

  it('asks the extra questions after the others', () => {
    const order = practiceOrder({ questions: ask('GUY', 'SUR'), extra: [{ id: 'SUR', prompt: 'Identify the former Dutch Guiana.' }] });
    expect(order).toHaveLength(3);
    expect(order[2].prompt).toBeDefined();
  });

  it('still orders a single question', () => expect(practiceOrder({ questions: ask('BRA') }, 'BRA')).toEqual(ask('BRA')));
});

describe('a missed question', () => {
  it('comes back two questions later', () => expect(requeue(ask('ARG', 'PRY'), { id: 'BRA' }, []).map((q) => q.id)).toEqual(['ARG', 'BRA', 'PRY']));
  it('has another in between when it was the last', () => {
    expect(requeue([], { id: 'BRA' }, ['BRA', 'ARG'])).toEqual(ask('ARG', 'BRA'));
    expect(requeue([], { id: 'BRA' }, ['BRA'])).toEqual(ask('BRA'));
  });
});

it('offers four different names, always with the likeliest mix-up', () => {
  for (let i = 0; i < 50; i++) {
    const names = nameChoices('ARG', ['CHL', 'URY', 'PRY', 'BRA']);
    expect(new Set(names).size).toBe(4);
    expect(names).toContain('ARG');
    expect(names).toContain('CHL');
  }
});

describe('scoring the assessment', () => {
  const countries = ['BRA', 'ARG', 'PRY', 'URY'];
  const all = (ms = 1000): PartAnswer[] => PARTS.flatMap((part) => countries.map((id) => ({ part, id, right: true, ...(part === 'complete' ? {} : { ms }) })));

  it('passes a clean run', () => {
    expect(scoreAssessment(countries, all())).toMatchObject({ accuracy: 1, known: countries, missed: [], practice: [], averageMs: 1000, passed: true, territory: null });
  });

  it('counts misses and blanks, and says which part they were in', () => {
    const answers = all().filter((a) => !(a.id === 'URY' && a.part === 'complete')).map((a) => (a.id === 'PRY' && a.part === 'locate' ? { ...a, right: false } : a));
    const result = scoreAssessment(countries, answers);
    expect(result.right).toBe(10);
    expect(result.missed).toEqual([{ id: 'PRY', parts: ['locate'] }, { id: 'URY', parts: ['complete'] }]);
    expect(result.practice).toEqual(['PRY', 'URY']);
    expect(result.passed).toBe(false);
  });

  it('suggests practice for a country found right but slowly', () => {
    const result = scoreAssessment(countries, all().map((a) => (a.id === 'ARG' && a.ms ? { ...a, ms: 9000 } : a)));
    expect(result.known).toContain('ARG');
    expect(result.practice).toEqual(['ARG']);
  });

  it('scores a territory apart', () => {
    const result = scoreAssessment(countries, [...all(), { part: 'complete', id: FRENCH_GUIANA, right: false }], FRENCH_GUIANA);
    expect(result).toMatchObject({ territory: { id: FRENCH_GUIANA, right: false }, accuracy: 1, asked: 12 });
  });
});

it('sets a review as soon as the first country goes stale, or tomorrow while one is shaky', () => {
  const region = REGION_BY_ID.get('south-america')!;
  const p = emptyProgress();
  for (const id of region.countries) Object.assign(record(p, id, 0), { level: 3, streak: 4 });
  gradeFinal(p, region, [], 0, Math.random, true);
  expect(reviewDate(p, region.countries, 0)).toBe(7 * DAY);
  gradeFinal(p, region, ['SUR'], 0, Math.random, true);
  expect(reviewDate(p, region.countries, 0)).toBe(DAY);
});

describe('praise', () => {
  it('comes only sometimes, never twice running, and never repeats the last word', () => {
    const praise = new Praise(['a', 'b', 'c']);
    const said = Array.from({ length: 2000 }, () => praise.next());
    const words = said.filter((w) => w !== null);
    expect(words.length).toBeGreaterThan(300);
    expect(words.length).toBeLessThan(700);
    said.forEach((w, i) => i && expect(w === null || said[i - 1] === null).toBe(true));
    words.forEach((w, i) => i && expect(w).not.toBe(words[i - 1]));
  });
});
