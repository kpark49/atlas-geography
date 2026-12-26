import { describe, expect, it } from 'vitest';
import { REGION_BY_ID } from './course.ts';
import { REGIONS } from './regions.ts';
import { SCRIPTS, TERRITORIES, type Practice } from './scripts.ts';

it('every region has a script, and lessons are numbered straight through each continent', () => {
  expect(Object.keys(SCRIPTS)).toEqual(REGIONS.map((r) => r.id));
  const next = new Map<string, number>();
  for (const { id, continent } of REGIONS) {
    const { numbering, lessons } = SCRIPTS[id];
    const first = next.get(continent) ?? 1;
    if (numbering) expect(numbering.first, id).toBe(first);
    next.set(continent, first + lessons.length);
  }
  for (const { id, continent } of REGIONS) if (SCRIPTS[id].numbering) expect(SCRIPTS[id].numbering!.of, id).toBe(next.get(continent)! - 1);
});

describe.each(Object.entries(SCRIPTS))('the %s script', (regionId, script) => {
  const countries = REGION_BY_ID.get(regionId)!.countries;
  const asked = [...countries, ...(script.territory ? [script.territory] : [])].sort();
  const steps = script.lessons.flatMap((l) => l.steps);
  const practices = steps.filter((s): s is Practice => s.kind === 'practice');

  it('introduces every country once, in the region’s order, before asking about it', () => {
    expect(script.lessons.flatMap((l) => l.meet)).toEqual([...countries]);
    expect(steps.flatMap((s) => (s.kind === 'narrate' && s.teaches ? [s.teaches] : []))).toEqual([...countries]);
    const met = new Set<string>();
    for (const step of steps) {
      if (step.kind === 'narrate') for (const id of [step.teaches, ...(step.lit ?? [])]) if (id && (id === step.teaches || id in TERRITORIES)) met.add(id);
      if (step.kind === 'recall') expect(met).toContain(step.id);
      if (step.kind === 'order') for (const id of step.ids) expect(met).toContain(id);
      if (step.kind === 'practice') for (const q of [...step.questions, ...(step.extra ?? [])]) expect(met).toContain(q.id);
    }
  });

  it('ends its lessons by asking for every country', () => {
    expect(practices.at(-1)!.questions.map((q) => q.id).sort()).toEqual(asked);
  });

  it('has a reminder for everything it asks', () => {
    expect(Object.keys(script.feedback.reminders).sort()).toEqual(asked);
  });

  it('puts at most one thing beside the map at a time', () => {
    for (const step of steps) {
      const beats = step.kind === 'narrate' ? step.beats.map((b) => b.drawings ?? []) : step.kind === 'recall' ? [step.recap] : [];
      for (const drawings of beats) expect(drawings.filter((d) => d.draw === 'picture' || d.draw === 'sign').length).toBeLessThanOrEqual(1);
    }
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
