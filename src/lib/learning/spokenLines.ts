/**
 * The lines a written lesson says aloud, and the clip each one is recorded
 * as. scripts/record-narration.ts records them; lib/audio/narration.ts plays
 * them. A clip is named after its exact text, so a reworded line has no clip
 * (and is only shown, not heard) until it is recorded again.
 */
import { FRENCH_GUIANA, type Narration, type RegionScript } from './scripts/types.ts';

/** Openings said together with the line under them. */
const LEAD = /^[^.!?<]{1,24}!$/;

const plain = (text: string) => text.replace(/<[^>]+>/g, '');

/** What is said for one line of a narration: its text, after the title when that is an exclamation ("Great work!"). */
export const narrationLine = ({ title, beats }: Narration, at: number): string => (at === 0 && LEAD.test(title) ? `${title} ${beats[at].text}` : beats[at].text);

/** A line without its opening "Not quite!", which only suits an answer that was wrong. */
export const withoutLead = (text: string): string => text.replace(/^[^.!?<]{1,24}! /, '');

/** How a line is given to the voice, where the way it is written would be misread. */
export const forVoice = (text: string): string =>
  plain(text)
    .replace(/LARGE-entINA/g, 'Large-en-teena')
    .replace(/BOWL-ivia/g, 'Bowlivia')
    .replace(/\b(BIG|LARGE|UNDER|GATEWAY|COLD|STONE|OVER)\b/g, (word) => word.toLowerCase())
    .replace(/World War II/g, 'World War Two')
    .replace(/0-0/g, 'nil-nil')
    .replace(/’/g, "'");

/** The clip's file name, without its extension: the first words, and a checksum of the whole line. */
export function clipName(text: string): string {
  const line = plain(text);
  let sum = 0x811c9dc5;
  for (let i = 0; i < line.length; i++) sum = Math.imul(sum ^ line.charCodeAt(i), 0x01000193) >>> 0;
  const words = line.toLowerCase().replace(/’/g, '').replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '').slice(0, 32).replace(/-$/, '');
  return `${words}-${sum.toString(16).padStart(8, '0')}`;
}

/** Every line a script says, once each, in the order they come up. */
export function spokenLines(script: RegionScript, nameOf: (id: string) => string): string[] {
  const lines = new Set<string>();
  const narrate = (narration: Narration) => narration.beats.forEach((_, i) => lines.add(narrationLine(narration, i)));
  narrate(script.intro);
  narrate(script.assessment);
  lines.add(script.assessed);
  for (const { steps } of script.lessons) {
    for (const step of steps) {
      if (step.kind === 'narrate') narrate(step);
      else if (step.kind === 'recall') [step.prompt, step.right, withoutLead(step.wrong)].forEach((l) => lines.add(l));
      else if (step.kind === 'order') lines.add(step.prompt);
      else for (const q of [...step.questions, ...(step.extra ?? [])]) lines.add(q.prompt ?? findPrompt(nameOf(q.id)));
    }
  }
  for (const id of Object.keys(script.feedback.reminders)) {
    if (id !== FRENCH_GUIANA) lines.add(findPrompt(nameOf(id)));
    lines.add(script.feedback.reminders[id]);
  }
  const { locate, complete, passed, notYet } = script.final;
  [locate.join(' '), WHICH, complete.join(' '), passed, notYet].forEach((l) => lines.add(l));
  return [...lines];
}

/** Said now and then after a right answer; most of the time the chime is enough. */
export const PRAISE = ['Nice job!', 'Great!', 'Good!', 'Well done!', 'Nice one!', 'You got it!'];

export const findPrompt = (name: string): string => `Find ${name}.`;
export const WHICH = 'Which country is this?';
