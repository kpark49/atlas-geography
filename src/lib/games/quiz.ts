/**
 * The map quiz as pure functions. No DOM, timers or audio: the page calls
 * these and renders the result. The same rules serve both question types
 * (click the country, type the name).
 */
import type { Continent } from '#lib/countries.ts';
import { inLevel, type Level } from './fame';
import { inRegions, type RegionChip } from './regions';

export { LEVELS, type Level } from './fame';

export interface QuizCountry {
  index: number;
  id: string;
  name: string;
  continent: Continent | null;
  playable: boolean;
  area: number;
}

export interface LogEntry {
  text: string;
  correct: boolean;
}

/** How a scored question went: right first time, right after a wrong try, or missed. */
export type Outcome = 'first' | 'retry' | 'miss';

export interface Question {
  country: QuizCountry;
  /** A missed country asked again at the end of the round: practice, not scored. */
  review: boolean;
}

export interface RoundRules {
  /** Tries per question: 1, 2 or 3. */
  attempts: number;
  /** Ask each missed country once more at the end of the round. */
  reask: boolean;
  /** The name used in the log and labels (the full name when typing). */
  nameOf: (country: QuizCountry) => string;
}

export interface RoundState {
  rules: RoundRules;
  /** Questions still to ask, last one next. */
  queue: Question[];
  question: Question | null;
  /** The current question's country (null once the round is over). */
  target: QuizCountry | null;
  /** Question number (1-based) and round size, review questions included. */
  number: number;
  size: number;
  /** Scored questions only. */
  correct: number;
  answered: number;
  streak: number;
  best: number;
  /** The longest streak in this round alone. */
  longest: number;
  /** Scored questions answered right on the first try. */
  firstTry: number;
  /** Scored questions missed, in the order they were asked. */
  missed: QuizCountry[];
  /** Each scored question's outcome, in the order asked. */
  outcomes: Outcome[];
  /** Review questions asked, and how many were right. */
  reviewAsked: number;
  reviewCorrect: number;
  /** Wrong tries used on the current question. */
  wrongTries: number;
  /** Country index -> mark. Targets you found are correct; targets you missed are wrong. */
  marks: Map<number, 'correct' | 'wrong'>;
  /** Newest first. */
  log: LogEntry[];
  /** True between the end of a question and the next one. */
  locked: boolean;
}

export const DEFAULT_RULES: RoundRules = { attempts: 1, reask: false, nameOf: (c) => c.name };

/**
 * The country list: the 50 or 100 best-known countries from anywhere, or
 * (with level All) the chosen regions. The two never combine.
 */
export function inCountryList(
  country: { id: string; continent: Continent | null; playable: boolean },
  regions: readonly RegionChip[],
  level: Level,
): boolean {
  if (!country.playable) return false;
  return level === 'All' ? inRegions(country, regions) : inLevel(country.id, level);
}

/** Nothing picked: no best-known list and no regions. */
export function countryListEmpty(regions: readonly RegionChip[], level: Level): boolean {
  return level === 'All' && regions.length === 0;
}

export function buildPool(countries: readonly QuizCountry[], regions: readonly RegionChip[], level: Level): QuizCountry[] {
  return countries.filter((c) => inCountryList(c, regions, level));
}

export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Start a round. `best` carries over between rounds. */
export function startRound(
  pool: readonly QuizCountry[],
  best: number,
  rules: RoundRules = DEFAULT_RULES,
  random: () => number = Math.random,
): RoundState {
  const round: RoundState = {
    rules,
    queue: shuffle(pool, random).map((country) => ({ country, review: false })),
    question: null,
    target: null,
    number: 0,
    size: pool.length,
    correct: 0,
    answered: 0,
    streak: 0,
    best,
    longest: 0,
    firstTry: 0,
    missed: [],
    outcomes: [],
    reviewAsked: 0,
    reviewCorrect: 0,
    wrongTries: 0,
    marks: new Map(),
    log: [],
    locked: false,
  };
  return nextQuestion(round);
}

export function nextQuestion(round: RoundState): RoundState {
  const queue = round.queue.slice();
  const question = queue.pop() ?? null;
  return {
    ...round,
    queue,
    question,
    target: question?.country ?? null,
    number: question ? round.number + 1 : round.number,
    wrongTries: 0,
    locked: false,
  };
}

export function isComplete(round: RoundState): boolean {
  return round.target === null;
}

/** What the player gave: a country, or typed text that names no country. */
export type Guess = { kind: 'country'; country: QuizCountry } | { kind: 'unknown'; text: string };

export type AnswerResult =
  /** Ocean, a territory, or input while locked: nothing counted. */
  | { kind: 'ignored' }
  | { kind: 'correct'; target: QuizCountry; review: boolean; firstTry: boolean }
  /** Wrong, with tries left: nothing revealed yet. */
  | { kind: 'retry'; target: QuizCountry; guess: Guess; triesLeft: number }
  /** Wrong on the last try: the answer is revealed. */
  | { kind: 'miss'; target: QuizCountry; guess: Guess; review: boolean };

function guessName(round: RoundState, guess: Guess): string {
  return guess.kind === 'country' ? round.rules.nameOf(guess.country) : `“${guess.text.trim()}”`;
}

/** Answer the current question. */
export function answer(round: RoundState, guess: Guess | null): { round: RoundState; result: AnswerResult } {
  const question = round.question;
  if (!question || round.locked || !guess || (guess.kind === 'country' && !guess.country.playable)) {
    return { round, result: { kind: 'ignored' } };
  }
  const target = question.country;
  const name = round.rules.nameOf(target);
  if (guess.kind === 'country' && guess.country.index === target.index) {
    const marks = new Map(round.marks).set(target.index, 'correct');
    const log = [{ text: `✓ ${name}`, correct: true }, ...round.log];
    const firstTry = round.wrongTries === 0;
    if (question.review) {
      const next = { ...round, marks, log, reviewAsked: round.reviewAsked + 1, reviewCorrect: round.reviewCorrect + 1, locked: true };
      return { round: next, result: { kind: 'correct', target, review: true, firstTry } };
    }
    // Only a first-try answer grows the streak; a wrong try has already reset it.
    const streak = firstTry ? round.streak + 1 : round.streak;
    const best = Math.max(round.best, streak);
    const longest = Math.max(round.longest, streak);
    const next = {
      ...round,
      marks,
      log,
      correct: round.correct + 1,
      answered: round.answered + 1,
      streak,
      best,
      longest,
      firstTry: round.firstTry + (firstTry ? 1 : 0),
      outcomes: [...round.outcomes, firstTry ? 'first' : 'retry'] as Outcome[],
      locked: true,
    };
    return { round: next, result: { kind: 'correct', target, review: false, firstTry } };
  }

  const wrongTries = round.wrongTries + 1;
  const streak = question.review ? round.streak : 0;
  if (wrongTries < round.rules.attempts) {
    const log = [{ text: `✗ ${guessName(round, guess)}`, correct: false }, ...round.log];
    return {
      round: { ...round, wrongTries, streak, log },
      result: { kind: 'retry', target, guess, triesLeft: round.rules.attempts - wrongTries },
    };
  }
  return miss({ ...round, wrongTries, streak }, guess);
}

function miss(round: RoundState, guess: Guess): { round: RoundState; result: AnswerResult } {
  const question = round.question!;
  const target = question.country;
  const name = round.rules.nameOf(target);
  const marks = new Map(round.marks).set(target.index, 'wrong');
  const text = `✗ ${guessName(round, guess)} → ${name}`;
  const log = [{ text, correct: false }, ...round.log];
  if (question.review) {
    // A review miss is not asked again.
    const next = { ...round, marks, log, reviewAsked: round.reviewAsked + 1, locked: true };
    return { round: next, result: { kind: 'miss', target, guess, review: true } };
  }
  let { queue, size } = round;
  if (round.rules.reask) {
    // Asked again at the very end (the queue is popped from its end).
    queue = [{ country: target, review: true }, ...queue];
    size += 1;
  }
  const next = { ...round, marks, log, queue, size, answered: round.answered + 1, missed: [...round.missed, target], outcomes: [...round.outcomes, 'miss'] as Outcome[], locked: true };
  return { round: next, result: { kind: 'miss', target, guess, review: false } };
}
