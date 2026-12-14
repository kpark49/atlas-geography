import { describe, expect, it } from 'vitest';
import { COUNTRIES, COUNTRY_BY_ID } from '#lib/countries.ts';
import {
  COURSE_COUNTRIES,
  REGION_BY_ID,
  chooseNext,
  finishedAround,
  pickRevisit,
  gradeFinal,
  isStale,
  markAnswer,
  meet,
  passMark,
  record,
  regionNeighbors,
  suggestRegion,
  teachingOrder,
  type LearnGeo,
} from './course.ts';
import { emptyProgress, learnProgressSchema } from './progress.ts';
import { CUES, PAIRS } from './notes.ts';
import { LEARNING_PATH, REGIONS } from './regions.ts';
import { compass, cueFor, pairNote } from './teaching.ts';

const course = new Set(COURSE_COUNTRIES);
/** Real neighbors from the country table; sizes and positions are made up, as the tests only need their order. */
const geo: LearnGeo = {
  neighbors: (id) => (COUNTRY_BY_ID.get(id)?.neighbors ?? []).filter((n) => course.has(n)),
  area: (id) => ({ CAN: 10, USA: 9, MEX: 5 })[id as 'CAN'] ?? 1,
  center: (id) => [COUNTRY_BY_ID.get(id)!.index, 0],
};
const NOW = 1_800_000_000_000;
const region = (id: string) => REGION_BY_ID.get(id)!;

describe('the course', () => {
  it('puts every playable country in exactly one region', () => {
    const playable = COUNTRIES.filter((c) => c.playable).map((c) => c.id);
    expect([...COURSE_COUNTRIES].sort()).toEqual(playable.sort());
    expect(new Set(COURSE_COUNTRIES).size).toBe(COURSE_COUNTRIES.length);
  });

  it('needs all but one right in a small region and about 90% in a big one', () => {
    expect(passMark(8)).toBe(7);
    expect(passMark(10)).toBe(9);
    expect(passMark(14)).toBe(13);
    expect(passMark(1)).toBe(1);
  });
});

describe('suggesting a region', () => {
  const near = regionNeighbors(geo);

  it('starts a first-time learner in South America', () => {
    expect(suggestRegion(emptyProgress(), near)?.id).toBe('south-america');
  });

  it('finishes the region in progress before anything else', () => {
    const p = emptyProgress();
    p.current = 'balkans';
    meet(p, 'SRB', NOW);
    expect(suggestRegion(p, near)?.id).toBe('balkans');
  });

  it('grows outward from a finished region', () => {
    const p = emptyProgress();
    p.regions['south-america'] = { tested: true, done: true, offered: true };
    expect(suggestRegion(p, near)?.id).toBe('north-central-america');
  });

  it('stays within a chosen continent', () => {
    expect(suggestRegion(emptyProgress(), near, 'Africa')?.continent).toBe('Africa');
  });

  it('has nothing to suggest once every region is done', () => {
    const p = emptyProgress();
    for (const r of REGIONS) p.regions[r.id] = { tested: true, done: true, offered: true };
    expect(suggestRegion(p, near)).toBeNull();
  });
});

describe('teaching order', () => {
  it('follows each group\'s story, in the written order', () => {
    expect(teachingOrder(region('south-america'))).toEqual(region('south-america').countries);
    expect(teachingOrder(region('north-central-america')).slice(0, 3)).toEqual(['CAN', 'USA', 'MEX']);
  });

  it('gives every group a story', () => {
    for (const r of REGIONS) expect(r.story.length, r.id).toBeGreaterThan(40);
  });

  it('has a cue for every country, and well-formed look-alike pairs', () => {
    for (const id of REGIONS.flatMap((r) => r.countries)) expect(CUES[id], id).toBeTruthy();
    for (const key of Object.keys(PAIRS)) expect(key).toBe(key.split('|').sort().join('|'));
  });

  it('routes through every group once', () => {
    expect([...LEARNING_PATH].sort()).toEqual(REGIONS.map((r) => r.id).sort());
  });
});

describe('the practice loop', () => {
  const pool = region('south-america').countries;

  it('meets new countries until three are weak, then practises', () => {
    const p = emptyProgress();
    for (const id of ['BRA', 'ARG', 'CHL']) meet(p, id, NOW);
    p.last = 'CHL';
    const next = chooseNext(p, pool, NOW);
    expect(['BRA', 'ARG']).toContain(next);
  });

  it('moves a country up on a right answer and spaces it further out', () => {
    const p = emptyProgress();
    meet(p, 'BRA', NOW);
    markAnswer(p, 'BRA', { right: true }, NOW);
    expect(record(p, 'BRA').level).toBe(2);
    const firstGap = record(p, 'BRA').due - p.steps;
    markAnswer(p, 'BRA', { right: true }, NOW);
    expect(record(p, 'BRA').level).toBe(3);
    expect(record(p, 'BRA').due - p.steps).toBeGreaterThan(firstGap);
  });

  it('does not raise the level when a hint was used', () => {
    const p = emptyProgress();
    meet(p, 'BRA', NOW);
    markAnswer(p, 'BRA', { right: true, helped: true }, NOW);
    expect(record(p, 'BRA').level).toBe(1);
  });

  it('marks a typed name only when typed without help', () => {
    const p = emptyProgress();
    meet(p, 'BRA', NOW);
    markAnswer(p, 'BRA', { right: true, typed: true, helped: true }, NOW);
    expect(record(p, 'BRA').named).toBe(false);
    markAnswer(p, 'BRA', { right: true, typed: true }, NOW);
    expect(record(p, 'BRA').named).toBe(true);
  });

  it('asks a confused country next, never below weak', () => {
    const p = emptyProgress();
    for (const id of ['PRY', 'URY']) meet(p, id, NOW);
    markAnswer(p, 'PRY', { right: false, picked: 'URY' }, NOW);
    expect(record(p, 'PRY').level).toBe(1);
    expect(p.contrast).toEqual({ ask: 'URY', with: 'PRY' });
    p.last = 'PRY';
    expect(chooseNext(p, pool, NOW)).toBe('URY');
  });

  it('brings back a solid country not seen for a long time', () => {
    const p = emptyProgress();
    for (const id of pool) Object.assign(record(p, id, NOW), { level: 3, streak: 3, due: 999, seen: NOW });
    record(p, 'PER').seen = NOW - 30 * 86_400_000;
    expect(isStale(p, 'PER', NOW)).toBe(true);
    expect(chooseNext(p, pool, NOW)).toBe('PER');
  });
});

describe('the final check', () => {
  it('completes the region with at most one miss in a small region', () => {
    const p = emptyProgress();
    expect(gradeFinal(p, region('balkans'), ['XKX'], NOW, () => 0)).toBe(true);
    expect(p.regions.balkans.done).toBe(true);
    expect(record(p, 'XKX').level).toBe(1);
    expect(record(p, 'SRB').level).toBe(3);
  });

  it('does not pass with two misses in a small region', () => {
    const p = emptyProgress();
    expect(gradeFinal(p, region('balkans'), ['XKX', 'MKD'], NOW, () => 0)).toBe(false);
    expect(p.regions.balkans?.done).toBeFalsy();
  });
});

describe('saved progress', () => {
  it('drops malformed records and keeps the rest', () => {
    const saved = {
      ...emptyProgress(),
      countries: { BRA: { level: 9, due: 3, streak: 1, misses: 0, seen: NOW, named: true }, ARG: 'nonsense' },
    } as never;
    const valid = learnProgressSchema.validate!(saved);
    expect(valid.countries.BRA.level).toBe(3);
    expect(valid.countries.ARG).toBeUndefined();
  });
});

describe('teaching text', () => {
  it('reads compass directions with y growing downward', () => {
    expect(compass(0, -10, 1)).toBe('north');
    expect(compass(10, 10, 1)).toBe('southeast');
    expect(compass(0, 0.5, 1)).toBe('');
  });

  it('uses the written cue and pair notes where there are some', () => {
    expect(cueFor('CHL', geo)).toContain('chili pepper');
    expect(pairNote('URY', 'PRY', geo)).toContain('penned in');
  });

  it('has a cue for every country in the course', () => {
    for (const id of COURSE_COUNTRIES) expect(cueFor(id, geo).length, id).toBeGreaterThan(10);
  });
});

describe('revisiting finished regions', () => {
  it('draws on the finished regions of the same continent only', () => {
    const p = emptyProgress();
    p.regions['north-africa'] = { tested: true, done: true, offered: true };
    p.regions['south-america'] = { tested: true, done: true, offered: true };
    const pool = finishedAround(p, region('east-africa'));
    expect(pool).toEqual([...region('north-africa').countries]);
    expect(finishedAround(p, region('north-africa'))).toEqual([]);
  });

  it('asks the country due soonest, or a forgotten one first', () => {
    const p = emptyProgress();
    for (const [id, due] of [['EGY', 40], ['LBY', 12], ['MAR', 30]] as const) {
      Object.assign(record(p, id, NOW), { level: 3, streak: 2, due, seen: NOW });
    }
    expect(pickRevisit(p, ['EGY', 'LBY', 'MAR'], NOW)).toBe('LBY');
    record(p, 'MAR').seen = NOW - 10 * 86_400_000;
    expect(pickRevisit(p, ['EGY', 'LBY', 'MAR'], NOW)).toBe('MAR');
  });

  it('has nothing to revisit before a region is finished', () => {
    expect(pickRevisit(emptyProgress(), [], NOW)).toBeNull();
  });
});
