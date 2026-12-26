/** Small builders shared by the written lessons, so every continent's script has the same shape and wording. */
import type { PictureName } from '../pictures.ts';
import type { Beat, Drawing, Narration, Practice, PracticeQuestion, Recall, RegionScript, ScriptLesson, Side } from './types.ts';

export const finds = (...ids: string[]): PracticeQuestion[] => ids.map((id) => ({ id }));
export const done = (title: string, text: string): Narration => ({ kind: 'narrate', title, beats: [{ text }] });

/** One line, with what is drawn while it is said. */
export const line = (text: string, ...drawings: Drawing[]): Beat => (drawings.length ? { text, drawings } : { text });
/** Several countries lit together, before each is met. */
export const group = (title: string, lit: readonly string[], ...beats: Beat[]): Narration => ({ kind: 'narrate', title, lit, beats });
/** Meet one country. */
export const meet = (id: string, title: string, ...beats: Beat[]): Narration => ({ kind: 'narrate', title, teaches: id, lit: [id], beats });

export const trace = (id: string): Drawing => ({ draw: 'trace', id });
export const beside = (...ids: string[]): Drawing[] => ids.map((id) => ({ draw: 'beside', id, stay: true }));
/** From a country already known to this one. */
export const from = (known: string, id: string): Drawing[] => [...beside(known), { draw: 'arrow', from: known, to: id }];

export const picture = (name: PictureName, of: string, caption: string, side?: Side): Drawing => ({ draw: 'picture', name, of, caption, side });
export const sign = (of: string, big: string, small?: string, side?: Side): Drawing => ({ draw: 'sign', of, big, small, side });
/** The same line, seen from closer in or further out. */
export const seeing = (view: readonly string[], beat: Beat): Beat => ({ ...beat, view });

export const recall = (id: string, prompt: string, right: string, clue: string, ...recap: Drawing[]): Recall => ({ kind: 'recall', id, prompt, right, wrong: `Not quite! ${clue}`, recap });
export const ask = (id: string, prompt: string): PracticeQuestion => ({ id, prompt });
/** Find the lesson's countries, then answer its own questions. */
export const practice = (ids: readonly string[], ...extra: PracticeQuestion[]): Practice => ({ kind: 'practice', name: 'Practice', questions: finds(...ids), extra });
/** Find everything in the region so far, with all of it in view. */
export const review = (name: string, ids: readonly string[]): Practice => ({ kind: 'practice', name, questions: finds(...ids), view: ids });

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen'];
export const numberWord = (n: number): string => NUMBERS[n] ?? String(n);

interface RegionParts {
  /** As it reads in a sentence: "the Caribbean". */
  name: string;
  title: string;
  intro: readonly Beat[];
  numbering: RegionScript['numbering'];
  territory?: string;
  lessons: readonly ScriptLesson[];
  reminders: Readonly<Record<string, string>>;
  /** The mix-ups worth offering first when naming a country; its lesson and then the region fill the rest. */
  mixups?: Readonly<Record<string, readonly string[]>>;
}

/** A whole region, with the assessments worded as South America's are. */
export function region({ name, title, intro, numbering, territory, lessons, reminders, mixups = {} }: RegionParts): RegionScript {
  const all = lessons.flatMap((l) => l.meet);
  const count = numberWord(all.length);
  const lookalikes = (id: string) => {
    const mates = lessons.find((l) => l.meet.includes(id))!.meet;
    return [...new Set([...(mixups[id] ?? []), ...mates, ...all])].filter((other) => other !== id).slice(0, 4);
  };
  return {
    numbering,
    territory,
    intro: { kind: 'narrate', title, lit: all, beats: [...intro, { text: 'Let’s learn where each country is located.' }] },
    assessment: {
      kind: 'narrate',
      title: 'What do you know?',
      beats: [
        { text: 'Before we begin, let’s see how many countries you already recognize. You’ll be given the names of countries to locate on the map.' },
        { text: 'Don’t worry if you aren’t familiar with all of them. This is simply an opportunity to see what you already know.' },
        { text: 'If you’d prefer to skip the assessment, you can go straight to the lessons.' },
      ],
    },
    assessed: `Great! Let’s begin learning the countries of ${name}.`,
    lessons,
    feedback: { right: 'Exactly! You found it.', reminders },
    final: {
      locate: [
        'You’ve reached the final assessment!',
        'You’ll now be asked to locate each country on the map. There will be no hints, labels, or memory images. Take your time and see how many you can identify.',
      ],
      complete: [
        'One last challenge!',
        `This time, you’ll identify all ${count} countries without being given their names. There are no hints and no word bank. See if you can complete the entire map from memory.`,
      ],
      passed: `Excellent work! You’ve completed ${name}. Your geographical knowledge has improved, and you’re ready to move on.`,
      notYet: 'You’re making progress! A few countries still need reinforcement. Let’s review those locations before your next assessment.',
      lookalikes: Object.fromEntries(all.map((id) => [id, lookalikes(id)])),
    },
  };
}
