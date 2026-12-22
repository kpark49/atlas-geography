import { describe, expect, it } from 'vitest';
import { REGION_BY_ID } from './course.ts';
import { FRENCH_GUIANA, SCRIPTS, type Practice } from './scripts.ts';

describe.each(Object.entries(SCRIPTS))('the %s script', (regionId, script) => {
  const countries = REGION_BY_ID.get(regionId)!.countries;
  const steps = script.lessons.flatMap((l) => l.steps);
  const practices = steps.filter((s): s is Practice => s.kind === 'practice');

  it('introduces every country once, in the region’s order, before asking about it', () => {
    expect(script.lessons.flatMap((l) => l.meet)).toEqual([...countries]);
    expect(steps.flatMap((s) => (s.kind === 'narrate' && s.teaches ? [s.teaches] : []))).toEqual([...countries]);
    const met = new Set<string>([FRENCH_GUIANA]);
    for (const step of steps) {
      if (step.kind === 'narrate' && step.teaches) met.add(step.teaches);
      if (step.kind === 'recall') expect(met).toContain(step.id);
      if (step.kind === 'practice') for (const q of [...step.questions, ...(step.extra ?? [])]) expect(met).toContain(q.id);
    }
  });

  it('ends its lessons by asking for every country', () => {
    expect(practices.at(-1)!.questions.map((q) => q.id).sort()).toEqual([...countries, FRENCH_GUIANA].sort());
  });

  it('has a reminder for everything it asks', () => {
    expect(Object.keys(script.feedback.reminders).sort()).toEqual([...countries, FRENCH_GUIANA].sort());
  });

  it('has at least three other countries to choose from for each', () => {
    for (const id of countries) {
      const others = script.final.lookalikes[id];
      expect(new Set(others).size, id).toBeGreaterThanOrEqual(3);
      expect(others, id).not.toContain(id);
      for (const other of others) expect(countries).toContain(other);
    }
  });
});
