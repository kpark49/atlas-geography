import { describe, expect, it } from 'vitest';
import { REGION_BY_ID } from './course.ts';
import { SCRIPTS, quizFor, requeue, type ScriptQuestion } from './scripts.ts';

const click = (id: string): ScriptQuestion => ({ id, kind: 'click' });

describe.each(Object.entries(SCRIPTS))('the %s script', (regionId, script) => {
  const countries = REGION_BY_ID.get(regionId)!.countries;

  it('introduces every country once, in the region’s order', () => {
    expect(script.lessons.flatMap((l) => l.meet)).toEqual([...countries]);
  });

  it('clicks each country when new, types it a lesson later, and clicks it again after that', () => {
    for (const id of countries) {
      const met = script.lessons.findIndex((l) => l.meet.includes(id));
      const typed = script.lessons.flatMap((l, i) => (l.type.includes(id) ? [i] : []));
      const clicked = script.lessons.flatMap((l, i) => (l.click.includes(id) ? [i] : []));
      expect(typed, id).toEqual([met + 1]);
      // The last pair has no lesson left for a second click before the final check.
      expect(clicked, id).toEqual(met + 2 < script.lessons.length ? [met, met + 2] : [met]);
    }
  });

  it('has a reminder for every country', () => {
    expect(Object.keys(script.reminders).sort()).toEqual([...countries].sort());
  });
});

describe('a lesson quiz', () => {
  const lesson = SCRIPTS['south-america'].lessons[0];

  it('never opens with the country just shown', () => {
    for (let i = 0; i < 40; i++) expect(quizFor(lesson, 'ARG')[0].id).toBe('BRA');
  });

  it('brings a miss back two questions later', () => {
    expect(requeue([click('ARG'), click('PRY')], click('BRA'), []).map((q) => q.id)).toEqual(['ARG', 'BRA', 'PRY']);
  });

  it('puts another country in between when a miss was the last question', () => {
    expect(requeue([], click('BRA'), ['BRA', 'ARG'])).toEqual([click('ARG'), click('BRA')]);
    expect(requeue([], click('BRA'), ['BRA'])).toEqual([click('BRA')]);
  });

  it('offers names to choose from after a missed typed name', () => {
    expect(requeue([], { id: 'BRA', kind: 'type' }, [])).toEqual([{ id: 'BRA', kind: 'choose' }]);
  });
});
