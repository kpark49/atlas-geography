import { describe, expect, it } from 'vitest';
import { COUNTRIES } from '#lib/countries.ts';
import { FAME_RANKING } from './fame';
import { answer, buildPool, isComplete, nextQuestion, startRound, type Guess, type QuizCountry, type RoundRules } from './quiz';
import { CONTINENTS, REGION_TREE, SUBREGIONS, continentTick, inRegions, normalizeRegions, partTicked, toggleContinent, togglePart } from './regions';

const country = (index: number, name: string, id = name.slice(0, 3).toUpperCase(), playable = true): QuizCountry => ({
  index,
  id,
  name,
  continent: 'Europe',
  playable,
  area: 0.01,
});

const france = country(0, 'France', 'FRA');
const spain = country(1, 'Spain', 'ESP');
const greenland = country(3, 'Greenland', 'GRL', false);
const pick = (c: QuizCountry): Guess => ({ kind: 'country', country: c });
const rules = (patch: Partial<RoundRules> = {}): RoundRules => ({ attempts: 1, reask: false, nameOf: (c) => c.name, ...patch });

describe('buildPool', () => {
  it('asks the best-known 50 or 100 from anywhere, ignoring regions', () => {
    const all = COUNTRIES.map((c) => ({ ...c, area: 1 }));
    expect(buildPool(all, [], 'Top50')).toHaveLength(50);
    expect(buildPool(all, ['Africa'], 'Top100')).toHaveLength(100);
    expect(buildPool(all, CONTINENTS, 'All')).toHaveLength(197);
    expect(buildPool(all, ['Africa'], 'All')).toHaveLength(54);
  });

  it('never includes territories, and nothing without a region', () => {
    expect(buildPool([greenland], CONTINENTS, 'All')).toEqual([]);
    expect(buildPool([france], [], 'All')).toEqual([]);
  });
});

describe('the real country list', () => {
  const find = (id: string) => COUNTRIES.find((c) => c.id === id)!;

  it('has 197 playable countries with explicit continents', () => {
    const playable = COUNTRIES.filter((c) => c.playable);
    expect(playable).toHaveLength(197);
    expect(playable.every((c) => c.continent !== null)).toBe(true);
  });

  it('ranks 100 distinct playable countries', () => {
    expect(new Set(FAME_RANKING).size).toBe(100);
    for (const id of FAME_RANKING) expect(find(id)?.playable, id).toBe(true);
  });

  it('puts Russia, Turkey and Cyprus in both Europe and Asia, and Palau in Oceania', () => {
    for (const id of ['RUS', 'TUR', 'CYP']) {
      expect(inRegions(find(id), ['Europe']), id).toBe(true);
      expect(inRegions(find(id), ['Asia']), id).toBe(true);
    }
    expect(inRegions(find('KAZ'), ['Europe'])).toBe(false);
    expect(inRegions(find('EGY'), ['Asia'])).toBe(false);
    expect(inRegions(find('PLW'), ['Oceania'])).toBe(true);
  });

  it('splits every continent into parts that cover exactly its countries', () => {
    const playable = COUNTRIES.filter((c) => c.playable);
    for (const { continent, parts } of REGION_TREE) {
      if (parts.length === 0) continue;
      const whole = playable.filter((c) => inRegions(c, [continent])).map((c) => c.id);
      const covered = playable.filter((c) => inRegions(c, parts)).map((c) => c.id);
      expect(covered, continent).toEqual(whole);
    }
  });

  it('keeps each smaller region inside its continent', () => {
    expect(inRegions(find('EGY'), ['Middle East'])).toBe(false);
    expect(inRegions(find('EGY'), ['Rest of Africa'])).toBe(true);
    expect(inRegions(find('TUR'), ['Middle East'])).toBe(true);
    expect(inRegions(find('RUS'), ['Rest of Asia'])).toBe(true);
    expect(inRegions(find('RUS'), ['Rest of Europe'])).toBe(true);
    expect(inRegions(find('FRA'), ['Rest of Europe'])).toBe(true);
    expect(inRegions(find('NOR'), ['Rest of Europe'])).toBe(false);
  });

  it('uses only real playable countries in the smaller regions', () => {
    for (const [name, ids] of Object.entries(SUBREGIONS)) {
      for (const id of ids) expect(find(id)?.playable, `${name}: ${id}`).toBe(true);
    }
  });
});

describe('a round', () => {
  const pool = [france, spain];
  const first = (patch: Partial<RoundRules> = {}) => startRound(pool, 3, rules(patch), () => 0);
  const other = (round: ReturnType<typeof first>) => (round.target === france ? spain : france);

  it('asks every country once, then completes', () => {
    let round = first();
    const asked: string[] = [];
    while (!isComplete(round)) {
      asked.push(round.target!.name);
      round = nextQuestion(answer(round, pick(round.target!)).round);
    }
    expect(asked.sort()).toEqual(['France', 'Spain']);
    expect(round.correct).toBe(2);
    expect(round.answered).toBe(2);
  });

  it('counts a correct answer and keeps the best streak', () => {
    const round = first();
    const { round: after, result } = answer(round, pick(round.target!));
    expect(result.kind).toBe('correct');
    expect(after.streak).toBe(1);
    expect(after.best).toBe(3);
    expect(after.marks.get(round.target!.index)).toBe('correct');
    expect(after.log[0]).toEqual({ text: `✓ ${round.target!.name}`, correct: true });
  });

  it('marks the target red on a miss and resets the streak', () => {
    const round = { ...first(), streak: 2 };
    const wrong = other(round);
    const { round: after, result } = answer(round, pick(wrong));
    expect(result.kind).toBe('miss');
    expect(after.streak).toBe(0);
    expect(after.marks.get(round.target!.index)).toBe('wrong');
    expect(after.marks.has(wrong.index)).toBe(false);
    expect(after.log[0].text).toBe(`✗ ${wrong.name} → ${round.target!.name}`);
  });

  it('ignores ocean, territories and clicks while locked', () => {
    const round = first();
    expect(answer(round, null).result.kind).toBe('ignored');
    expect(answer(round, pick(greenland)).result.kind).toBe('ignored');
    const locked = answer(round, pick(round.target!)).round;
    expect(answer(locked, pick(france)).result.kind).toBe('ignored');
  });

  it('starts fresh on restart, even mid-pause', () => {
    const paused = answer(first(), pick(france)).round;
    const restarted = startRound(pool, paused.best, rules(), () => 0);
    expect(restarted.number).toBe(1);
    expect(restarted.locked).toBe(false);
    expect(restarted.answered).toBe(0);
  });
});

describe('attempts', () => {
  const first = () => ({ ...startRound([france, spain], 0, rules({ attempts: 3 }), () => 0), streak: 4 });

  it('gives tries back without revealing, then misses on the last one', () => {
    const round = first();
    const target = round.target!;
    const wrong = target === france ? spain : france;
    let step = answer(round, pick(wrong));
    expect(step.result).toMatchObject({ kind: 'retry', triesLeft: 2 });
    expect(step.round.marks.size).toBe(0);
    expect(step.round.answered).toBe(0);
    expect(step.round.streak).toBe(0);
    step = answer(step.round, { kind: 'unknown', text: 'asdf' });
    expect(step.result).toMatchObject({ kind: 'retry', triesLeft: 1 });
    step = answer(step.round, pick(wrong));
    expect(step.result.kind).toBe('miss');
    expect(step.round.marks.get(target.index)).toBe('wrong');
    expect(step.round.answered).toBe(1);
    expect(step.round.locked).toBe(true);
  });

  it('scores a later-try answer but does not grow the streak', () => {
    const round = first();
    const wrong = round.target === france ? spain : france;
    const retry = answer(round, pick(wrong)).round;
    const { round: after, result } = answer(retry, pick(round.target!));
    expect(result).toMatchObject({ kind: 'correct', firstTry: false });
    expect(after.correct).toBe(1);
    expect(after.streak).toBe(0);
  });
});

describe('re-ask', () => {
  it('asks each missed country once more at the end, as unscored practice', () => {
    let round = startRound([france, spain], 0, rules({ reask: true }), () => 0);
    const missed = round.target!;
    const wrong = missed === france ? spain : france;
    round = answer(round, pick(wrong)).round;
    expect(round.size).toBe(3);
    round = nextQuestion(round);
    expect(round.question?.review).toBe(false);
    round = nextQuestion(answer(round, pick(round.target!)).round);
    expect(round.question).toMatchObject({ country: missed, review: true });
    expect(round.number).toBe(3);
    const before = { correct: round.correct, answered: round.answered, streak: round.streak, best: round.best };
    round = answer(round, pick(missed)).round;
    expect({ correct: round.correct, answered: round.answered, streak: round.streak, best: round.best }).toEqual(before);
    expect(round.reviewCorrect).toBe(1);
    expect(isComplete(nextQuestion(round))).toBe(true);
  });

  it('does not ask a review miss again', () => {
    let round = startRound([france], 0, rules({ reask: true }), () => 0);
    const nowhere: Guess = { kind: 'unknown', text: 'Atlantis' };
    round = nextQuestion(answer(round, nowhere).round);
    expect(round.question?.review).toBe(true);
    round = answer(round, nowhere).round;
    expect(round.size).toBe(2);
    expect(round.reviewAsked).toBe(1);
    expect(isComplete(nextQuestion(round))).toBe(true);
  });
});

describe('picking regions', () => {
  it('ticks a continent whole, then unticks one part of it', () => {
    let chips = toggleContinent([], 'Asia');
    expect(chips).toEqual(['Asia']);
    expect(partTicked(chips, 'Middle East')).toBe(true);
    chips = togglePart(chips, 'Middle East');
    expect(continentTick(chips, 'Asia')).toBe('some');
    expect(partTicked(chips, 'Middle East')).toBe(false);
    expect(partTicked(chips, 'East Asia')).toBe(true);
    chips = togglePart(chips, 'Middle East');
    expect(chips).toEqual(['Asia']);
  });

  it('fills a partly ticked continent, and empties a full one', () => {
    expect(toggleContinent(['Nordic'], 'Europe')).toEqual(['Europe']);
    expect(toggleContinent(['Europe', 'Asia'], 'Europe')).toEqual(['Asia']);
  });

  it('saves the same countries the same way', () => {
    const asia = REGION_TREE.find((n) => n.continent === 'Asia')!.parts;
    expect(normalizeRegions([...asia, 'Nordic', 'Nordic'])).toEqual(['Asia', 'Nordic']);
    expect(normalizeRegions(['S. America', 'Nonsense' as never])).toEqual(['S. America']);
  });
});

describe('round results', () => {
  it('records the longest streak, first-try answers and missed countries', () => {
    const portugal = country(2, 'Portugal', 'PRT');
    let round = startRound([france, spain, portugal], 0, rules({ attempts: 2 }), () => 0);
    const order: QuizCountry[] = [];
    // Right first time, then wrong twice (a miss), then right on the second try.
    order.push(round.target!);
    round = nextQuestion(answer(round, pick(round.target!)).round);
    order.push(round.target!);
    const wrong = order[0];
    round = answer(round, pick(wrong)).round;
    round = nextQuestion(answer(round, pick(wrong)).round);
    order.push(round.target!);
    round = answer(round, pick(order[1])).round;
    round = nextQuestion(answer(round, pick(round.target!)).round);
    expect(isComplete(round)).toBe(true);
    expect({ correct: round.correct, answered: round.answered, longest: round.longest, firstTry: round.firstTry }).toEqual({
      correct: 2,
      answered: 3,
      longest: 1,
      firstTry: 1,
    });
    expect(round.missed).toEqual([order[1]]);
    expect(round.outcomes).toEqual(['first', 'miss', 'retry']);
  });
});
