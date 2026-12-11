import { describe, expect, it } from 'vitest';
import { COUNTRIES } from '#lib/countries.ts';
import { answer, buildPool, isComplete, letterHint, nextQuestion, startRound, type QuizCountry } from './quiz';

const country = (index: number, name: string, area = 0.01, playable = true): QuizCountry => ({
  index,
  id: name.slice(0, 3).toUpperCase(),
  name,
  continent: 'Europe',
  playable,
  area,
});

const france = country(0, 'France');
const spain = country(1, 'Spain');
const monaco = country(2, 'Monaco', 0.0000001);
const greenland = country(3, 'Greenland', 0.05, false);

describe('buildPool', () => {
  it('filters by level using country area', () => {
    const all = [france, spain, monaco, greenland];
    expect(buildPool(all, 'All', 'Easy').map((c) => c.name)).toEqual(['France', 'Spain']);
    expect(buildPool(all, 'All', 'Hard').map((c) => c.name)).toEqual(['France', 'Spain', 'Monaco']);
  });

  it('never includes territories', () => {
    expect(buildPool([greenland], 'All', 'Hard')).toEqual([]);
  });
});

describe('the real country list', () => {
  it('has 197 playable countries with explicit continents', () => {
    const playable = COUNTRIES.filter((c) => c.playable);
    expect(playable).toHaveLength(197);
    expect(playable.every((c) => c.continent !== null)).toBe(true);
  });

  it('puts Palau in Oceania and Russia in Europe', () => {
    const find = (name: string) => COUNTRIES.find((c) => c.name === name);
    expect(find('Palau')?.continent).toBe('Oceania');
    expect(find('Russia')?.continent).toBe('Europe');
  });
});

describe('a round', () => {
  const pool = [france, spain];
  const first = () => startRound(pool, 3, () => 0);

  it('asks every country once, then completes', () => {
    let round = first();
    const asked: string[] = [];
    while (!isComplete(round)) {
      asked.push(round.target!.name);
      round = nextQuestion(answer(round, round.target).round);
    }
    expect(asked.sort()).toEqual(['France', 'Spain']);
    expect(round.correct).toBe(2);
    expect(round.answered).toBe(2);
  });

  it('counts a correct answer and keeps the best streak', () => {
    const round = first();
    const { round: after, result } = answer(round, round.target);
    expect(result.kind).toBe('correct');
    expect(after.streak).toBe(1);
    expect(after.best).toBe(3);
    expect(after.marks.get(round.target!.index)).toBe('correct');
    expect(after.log[0]).toEqual({ text: `✓ ${round.target!.name}`, correct: true });
  });

  it('marks the target red on a wrong answer and resets the streak', () => {
    const round = { ...first(), streak: 2 };
    const wrong = round.target === france ? spain : france;
    const { round: after, result } = answer(round, wrong);
    expect(result.kind).toBe('wrong');
    expect(after.streak).toBe(0);
    expect(after.marks.get(round.target!.index)).toBe('wrong');
    expect(after.marks.has(wrong.index)).toBe(false);
    expect(after.log[0].text).toBe(`✗ ${wrong.name} → ${round.target!.name}`);
  });

  it('ignores ocean, territories and clicks while locked', () => {
    const round = first();
    expect(answer(round, null).result.kind).toBe('ignored');
    expect(answer(round, greenland).result.kind).toBe('ignored');
    const locked = answer(round, round.target).round;
    expect(answer(locked, france).result.kind).toBe('ignored');
  });

  it('starts fresh on restart, even mid-pause', () => {
    const paused = answer(first(), france).round;
    const restarted = startRound(pool, paused.best, () => 0);
    expect(restarted.number).toBe(1);
    expect(restarted.locked).toBe(false);
    expect(restarted.answered).toBe(0);
  });
});

describe('letterHint', () => {
  it('shows the first letter and blanks for the rest', () => {
    expect(letterHint('Peru')).toBe('P _ _ _');
    expect(letterHint('New Zealand')).toBe('N _ _  _ _ _ _ _ _ _');
  });

  it('hides accented letters too', () => {
    expect(letterHint('Côte d’Ivoire')).not.toMatch(/Ô|ô/);
    expect(letterHint('São Tomé and Príncipe')).not.toMatch(/[ãéí]/i);
  });
});
