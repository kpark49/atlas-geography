/**
 * The question side of written lessons (scripts.ts): the order practice is
 * asked in, how a miss comes back, and scoring the three-part final
 * assessment. Pure functions, so all of it is testable.
 */
import { shuffle } from '#lib/games/quiz.ts';
import type { Practice, PracticeQuestion } from './scripts/types.ts';

/**
 * A practice's questions in random order, never the same country twice
 * running where that can be avoided. `justShown` doesn't open it either.
 */
export function practiceOrder({ questions, extra = [] }: Pick<Practice, 'questions' | 'extra'>, justShown: string | null = null, random = Math.random): PracticeQuestion[] {
  const spread = (items: readonly PracticeQuestion[], before: string | null): PracticeQuestion[] => {
    let best: PracticeQuestion[] = [];
    let fewest = Infinity;
    for (let tries = 0; tries < 60 && fewest > 0; tries++) {
      const order = shuffle(items, random);
      const repeats = order.filter((q, i) => q.id === (i ? order[i - 1].id : before)).length;
      if (repeats < fewest) [best, fewest] = [order, repeats];
    }
    return best;
  };
  const first = spread(questions, justShown);
  return [...first, ...spread(extra, first.at(-1)?.id ?? justShown)];
}

/**
 * Bring a missed question back two questions later. When none are left to go
 * in between, another country fills the gap, so the answer isn't simply
 * repeated straight away.
 */
export function requeue(queue: readonly PracticeQuestion[], missed: PracticeQuestion, others: readonly string[], random = Math.random): PracticeQuestion[] {
  if (queue.length) return [queue[0], missed, ...queue.slice(1)];
  const filler = shuffle(others.filter((id) => id !== missed.id), random)[0];
  return filler ? [{ id: filler }, missed] : [missed];
}

/** Four names to choose from: the country and three it is easily mistaken for, the likeliest always among them. */
export function nameChoices(id: string, lookalikes: readonly string[], random = Math.random): string[] {
  const [closest, ...rest] = lookalikes;
  return shuffle([id, closest, ...shuffle(rest, random).slice(0, 2)], random);
}

/* ---------- the final assessment ---------- */

/** Click the named country; choose the highlighted country's name; fill in the whole map unaided. */
export type Part = 'locate' | 'name' | 'complete';
export const PARTS: readonly Part[] = ['locate', 'name', 'complete'];

/** First answers only. `ms` is how long it took (not timed when filling in the map, where typing would swamp it). */
export interface PartAnswer {
  part: Part;
  id: string;
  right: boolean;
  ms?: number;
}

export interface AssessmentResult {
  /** Right first answers over all questions, 0 to 1. */
  accuracy: number;
  right: number;
  asked: number;
  /** Right in all three parts. */
  known: string[];
  /** Missed in at least one part, with which. */
  missed: { id: string; parts: Part[] }[];
  /** Mean time over the two timed parts (ms), or null if nothing was timed. */
  averageMs: number | null;
  /** Missed, plus those answered right but at least twice as slowly as the average. */
  practice: string[];
  passed: boolean;
  /** The region's territory in the last part, scored apart; `right` is null when it was left blank. */
  territory: { id: string; right: boolean | null } | null;
}

/** Share of first answers that must be right to complete the region. */
export const PASS_ACCURACY = 0.9;
const SLOW = 2;

export function scoreAssessment(countries: readonly string[], answers: readonly PartAnswer[], territory?: string): AssessmentResult {
  const find = (part: Part, id: string) => answers.find((a) => a.part === part && a.id === id);
  const missed = countries.flatMap((id) => {
    const parts = PARTS.filter((part) => !find(part, id)?.right);
    return parts.length ? [{ id, parts }] : [];
  });
  const asked = countries.length * PARTS.length;
  const right = asked - missed.reduce((sum, m) => sum + m.parts.length, 0);
  const missedIds = new Set(missed.map((m) => m.id));
  const known = countries.filter((id) => !missedIds.has(id));
  const mean = (list: readonly PartAnswer[]) => {
    const times = list.flatMap((a) => (a.ms === undefined ? [] : [a.ms]));
    return times.length ? times.reduce((a, b) => a + b, 0) / times.length : null;
  };
  const averageMs = mean(answers.filter((a) => countries.includes(a.id)));
  const slow = (id: string) => averageMs !== null && (mean(answers.filter((a) => a.id === id)) ?? 0) >= SLOW * averageMs;
  return {
    accuracy: right / asked,
    right,
    asked,
    known,
    missed,
    averageMs,
    practice: countries.filter((id) => missedIds.has(id) || slow(id)),
    passed: right / asked >= PASS_ACCURACY,
    territory: territory ? { id: territory, right: find('complete', territory)?.right ?? null } : null,
  };
}

/** How often a right answer gets a word of praise. */
const PRAISE_CHANCE = 0.3;

/** A word of praise, or null for most answers. Never twice running, and never the same word as last time. */
export class Praise {
  private readonly words: readonly string[];
  private last = '';
  private justSaid = false;

  constructor(words: readonly string[]) {
    this.words = words;
  }

  next(random: () => number = Math.random): string | null {
    this.justSaid = !this.justSaid && random() < PRAISE_CHANCE;
    if (!this.justSaid) return null;
    const fresh = this.words.filter((word) => word !== this.last);
    return (this.last = fresh[Math.floor(random() * fresh.length)]);
  }
}
