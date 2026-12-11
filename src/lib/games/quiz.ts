/**
 * The click-the-country quiz as pure functions. No DOM, timers or audio:
 * the page calls these and renders the result.
 */
import type { Continent } from '#lib/countries.ts';

export type Region = 'All' | Continent;
export type Level = 'Easy' | 'Normal' | 'Hard';

export const REGIONS: readonly Region[] = ['All', 'Africa', 'Asia', 'Europe', 'N. America', 'S. America', 'Oceania'];
export const LEVELS: readonly Level[] = ['Easy', 'Normal', 'Hard'];

/** Minimum country area (steradians) per level. Hard includes everything. */
const LEVEL_MIN_AREA: Record<Level, number> = { Easy: 0.004, Normal: 0.0005, Hard: 0 };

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

export interface RoundState {
  /** Countries still to ask, last one next. */
  queue: QuizCountry[];
  target: QuizCountry | null;
  /** Question number (1-based) and round size. */
  number: number;
  size: number;
  correct: number;
  answered: number;
  streak: number;
  best: number;
  /** Country index -> mark. Targets you found are correct; targets you missed are wrong. */
  marks: Map<number, 'correct' | 'wrong'>;
  /** Newest first. */
  log: LogEntry[];
  /** True between an answer and the next question. */
  locked: boolean;
}

export function buildPool(countries: readonly QuizCountry[], region: Region, level: Level): QuizCountry[] {
  const minArea = LEVEL_MIN_AREA[level];
  return countries.filter(
    (c) => c.playable && (region === 'All' || c.continent === region) && (level === 'Hard' || c.area > minArea),
  );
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
export function startRound(pool: readonly QuizCountry[], best: number, random: () => number = Math.random): RoundState {
  const round: RoundState = {
    queue: shuffle(pool, random),
    target: null,
    number: 0,
    size: pool.length,
    correct: 0,
    answered: 0,
    streak: 0,
    best,
    marks: new Map(),
    log: [],
    locked: false,
  };
  return nextQuestion(round);
}

export function nextQuestion(round: RoundState): RoundState {
  const queue = round.queue.slice();
  const target = queue.pop() ?? null;
  return { ...round, queue, target, number: target ? round.number + 1 : round.number, locked: false };
}

export function isComplete(round: RoundState): boolean {
  return round.target === null;
}

export type AnswerResult =
  /** Ocean, a territory, or input while locked: nothing counted. */
  | { kind: 'ignored' }
  | { kind: 'correct'; target: QuizCountry }
  | { kind: 'wrong'; target: QuizCountry; clicked: QuizCountry };

/** Answer the current question with the clicked country (or null for nothing). */
export function answer(round: RoundState, clicked: QuizCountry | null): { round: RoundState; result: AnswerResult } {
  const target = round.target;
  if (!target || round.locked || !clicked || !clicked.playable) return { round, result: { kind: 'ignored' } };
  const marks = new Map(round.marks);
  if (clicked.index === target.index) {
    const streak = round.streak + 1;
    marks.set(target.index, 'correct');
    return {
      round: {
        ...round,
        correct: round.correct + 1,
        answered: round.answered + 1,
        streak,
        best: Math.max(round.best, streak),
        marks,
        log: [{ text: `✓ ${target.name}`, correct: true }, ...round.log],
        locked: true,
      },
      result: { kind: 'correct', target },
    };
  }
  marks.set(target.index, 'wrong');
  return {
    round: {
      ...round,
      answered: round.answered + 1,
      streak: 0,
      marks,
      log: [{ text: `✗ ${clicked.name} → ${target.name}`, correct: false }, ...round.log],
      locked: true,
    },
    result: { kind: 'wrong', target, clicked },
  };
}

/**
 * Hint text: the first letter, then a blank for every other letter. Spaces,
 * hyphens and apostrophes stay visible; accented letters are hidden too.
 */
export function letterHint(name: string): string {
  const [first, ...rest] = Array.from(name);
  return (first + rest.map((ch) => (/\p{L}/u.test(ch) ? ' _' : ch)).join('')).toUpperCase();
}
