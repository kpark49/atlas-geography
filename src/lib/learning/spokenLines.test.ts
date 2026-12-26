import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SCRIPTS } from './scripts.ts';
import { clipName, forVoice, spokenLines, withoutLead } from './spokenLines.ts';
import { nameOf } from './teaching.ts';

const name = (id: string) => (id === 'GUF' ? 'French Guiana' : nameOf(id));

/** Regions read aloud so far. The rest are shown at reading pace; add them here once recorded. */
const RECORDED = ['south-america', 'north-central-america', 'caribbean'];

describe('spoken lines', () => {
  // If this fails, a script was reworded: run `npm run record:narration`.
  it('has a recording for every line of the recorded scripts', () => {
    const lines = RECORDED.flatMap((id) => spokenLines(SCRIPTS[id], name));
    const missing = lines.filter((l) => !existsSync(new URL(`../../data/audio/narration/${clipName(l)}.mp3`, import.meta.url)));
    expect(missing).toEqual([]);
  });

  it('gives different lines different clips, whatever their emphasis marks', () => {
    expect(clipName('Think <b>BIG</b>!')).toBe(clipName('Think BIG!'));
    expect(clipName('Find Peru.')).not.toBe(clipName('Find Chile.'));
  });

  it('spells the memory words so they are read as words', () => {
    expect(forVoice('Think <b>BOWL-ivia</b>! LARGE-entINA is BIG.')).toBe('Think Bowlivia! Large-en-teena is big.');
  });

  it('drops only an opening exclamation', () => {
    expect(withoutLead('Not quite! Remember this.')).toBe('Remember this.');
    expect(withoutLead('Remember this! Now.')).toBe('Now.');
    expect(withoutLead('Where is Brazil?')).toBe('Where is Brazil?');
  });
});
