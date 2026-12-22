/**
 * Written lessons: regions taught in a set order, a pair of countries at a
 * time, with a quiz after each pair that brings earlier countries back at
 * growing gaps. A region without a script is taught by the adaptive loop in
 * course.ts alone; one with a script moves to that loop once it is finished.
 *
 * The words for each country are its cue in notes.ts. This file holds what is
 * taught when, plus the engine that builds each quiz (pure, so it is testable).
 */
import { shuffle } from '#lib/games/quiz.ts';

/** Something drawn on the map while a line is on screen (see scenes.ts). */
export type SceneName = 'andes' | 'amazon' | 'chili' | 'machu-picchu' | 'equator' | 'french-guiana';

export interface ScriptLesson {
  /** New countries, in order. Each is shown, then clicked on the blank map. */
  meet: readonly string[];
  /** A last word after the new countries, before the quiz. */
  aside?: { title: string; text: string; scene?: SceneName };
  /** The quiz: countries to click, and highlighted countries to name by typing. Asked in random order. */
  click: readonly string[];
  type: readonly string[];
}

export interface RegionScript {
  /** Shown once, to someone who has learned nothing yet. */
  welcome: { title: string; text: string };
  /** Said one line at a time over the whole region. */
  intro: readonly { text: string; scene?: SceneName }[];
  /** What to draw while a country is introduced. */
  scenes: Readonly<Record<string, SceneName>>;
  /** The few words that bring a country back after a miss. */
  reminders: Readonly<Record<string, string>>;
  lessons: readonly ScriptLesson[];
}

export const SCRIPTS: Readonly<Record<string, RegionScript>> = {
  'south-america': {
    welcome: {
      title: 'Welcome to Atlas',
      text: 'We’ll learn the world one small region at a time, starting with South America.',
    },
    intro: [
      { text: '12 countries.' },
      { text: 'The <b>Andes</b> run down the west.', scene: 'andes' },
      { text: 'The <b>Amazon rainforest</b> fills much of the north.', scene: 'amazon' },
    ],
    scenes: { CHL: 'chili', PER: 'machu-picchu', ECU: 'equator', SUR: 'french-guiana' },
    reminders: {
      BRA: '<b>Big Brazil</b> is the biggest one.',
      ARG: 'Argentina narrows to the south like an <b>ice cream cone</b>.',
      PRY: '<b>P for penned in:</b> Paraguay has no coast.',
      URY: '<b>U for under</b> Brazil, on the Atlantic.',
      CHL: 'Chile is long and thin like a <b>chili pepper</b>.',
      BOL: '<b>Bowl-ivia</b> is the bowl in the middle.',
      PER: 'Peru is on the Pacific, with <b>Machu Picchu</b> high in its Andes.',
      ECU: 'Ecuador sits on the <b>equator</b>.',
      COL: 'Colombia is the <b>gateway</b> to Central America.',
      VEN: 'Venezuela is <b>just east of Colombia</b>, on the Caribbean.',
      GUY: 'Guyana is <b>next to Venezuela</b>.',
      SUR: '<b>S for sandwiched</b>, between Guyana and French Guiana.',
    },
    // Each country is clicked in its own lesson, typed in the next, and clicked again in the one after.
    lessons: [
      { meet: ['BRA', 'ARG'], click: ['BRA', 'ARG'], type: [] },
      { meet: ['PRY', 'URY'], click: ['PRY', 'URY'], type: ['BRA', 'ARG'] },
      { meet: ['CHL', 'BOL'], click: ['CHL', 'BOL', 'BRA', 'ARG'], type: ['PRY', 'URY'] },
      { meet: ['PER', 'ECU'], click: ['PER', 'ECU', 'PRY', 'URY'], type: ['CHL', 'BOL'] },
      { meet: ['COL', 'VEN'], click: ['COL', 'VEN', 'CHL', 'BOL'], type: ['PER', 'ECU'] },
      {
        meet: ['GUY', 'SUR'],
        aside: { title: 'French Guiana', text: 'It is part of France, so we won’t quiz you on it.', scene: 'french-guiana' },
        click: ['GUY', 'SUR', 'PER', 'ECU'],
        type: ['COL', 'VEN'],
      },
      { meet: [], click: ['COL', 'VEN'], type: ['GUY', 'SUR'] },
    ],
  },
};

/* ---------- the quiz ---------- */

/** Click it on the blank map, type its name, or choose its name from three (after a missed typed name). */
export interface ScriptQuestion {
  id: string;
  kind: 'click' | 'type' | 'choose';
}

/** A country missed this often in one quiz is let go until it next comes up. */
export const MAX_RETRIES = 2;

/** A lesson's questions, shuffled, not opening with the country just shown. */
export function quizFor(lesson: ScriptLesson, justShown: string | null, random = Math.random): ScriptQuestion[] {
  const queue = shuffle(
    [...lesson.click.map((id) => ({ id, kind: 'click' as const })), ...lesson.type.map((id) => ({ id, kind: 'type' as const }))],
    random,
  );
  if (queue.length > 1 && queue[0].id === justShown) queue.push(queue.shift()!);
  return queue;
}

/**
 * Bring a missed question back two questions later. When none are left to go
 * in between, a country already met fills the gap, so the answer isn't simply
 * repeated straight away.
 */
export function requeue(queue: readonly ScriptQuestion[], missed: ScriptQuestion, met: readonly string[], random = Math.random): ScriptQuestion[] {
  const again: ScriptQuestion = { id: missed.id, kind: missed.kind === 'click' ? 'click' : 'choose' };
  if (queue.length) return [queue[0], again, ...queue.slice(1)];
  const others = shuffle(met.filter((id) => id !== missed.id), random);
  return others.length ? [{ id: others[0], kind: 'click' }, again] : [again];
}
