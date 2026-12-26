import { describe, expect, it } from 'vitest';
import { COUNTRIES } from '#lib/countries.ts';
import { smallGroup } from './hitAreas';
import { dotAt, resolvePick } from './picking';

const ITALY = 1;
const VATICAN = 2;
const vaticanDot = { index: VATICAN, x: 100, y: 100 };
const reach = () => ({ water: 14, land: 6 });

describe('resolvePick', () => {
  it('returns the country under the pointer', () => {
    expect(resolvePick({ under: ITALY, underPlayable: true, underIsSmall: false, pointer: { x: 0, y: 0 }, snapPoints: [vaticanDot], reach })).toBe(ITALY);
  });

  it('lets a tiny country win when the pointer is right on it', () => {
    expect(resolvePick({ under: ITALY, underPlayable: true, underIsSmall: false, pointer: { x: 103, y: 102 }, snapPoints: [vaticanDot], reach })).toBe(VATICAN);
  });

  it('snaps to a nearby small country over water', () => {
    expect(resolvePick({ under: null, underPlayable: false, underIsSmall: false, pointer: { x: 110, y: 100 }, snapPoints: [vaticanDot], reach })).toBe(VATICAN);
    expect(resolvePick({ under: null, underPlayable: false, underIsSmall: false, pointer: { x: 120, y: 100 }, snapPoints: [vaticanDot], reach })).toBe(null);
  });

  it('returns nothing for territories', () => {
    expect(resolvePick({ under: 9, underPlayable: false, underIsSmall: false, pointer: { x: 0, y: 0 }, snapPoints: [], reach })).toBe(null);
  });
});

describe('hit areas', () => {
  const MALTA = 3;
  const dots = [{ index: MALTA, x: 200, y: 100 }];
  const byCountry = (index: number) => (index === MALTA ? { water: 24, land: 8 } : reach());
  const at = (x: number, under: number | null, small = false) =>
    resolvePick({ under, underPlayable: under !== null, underIsSmall: small, pointer: { x, y: 100 }, snapPoints: [vaticanDot], dots, reach: byCountry });

  it('reach further over water than over another country', () => {
    expect(at(180, null)).toBe(MALTA);
    expect(at(180, ITALY)).toBe(ITALY);
    expect(at(193, ITALY)).toBe(MALTA);
  });
  it('never take a click from another small country', () => {
    expect(at(195, 7, true)).toBe(7);
  });
  it('go to the nearest when they overlap', () => {
    const near = (x: number) => resolvePick({ under: null, underPlayable: false, underIsSmall: false, pointer: { x, y: 100 }, snapPoints: [{ index: 8, x: 210, y: 100 }], dots, reach: byCountry });
    expect(near(203)).toBe(MALTA);
    expect(near(207)).toBe(8);
  });
});

describe('smallGroup', () => {
  const group = (id: string, parts: { dot?: boolean; panel?: boolean; snap?: boolean }) =>
    smallGroup(
      COUNTRIES.findIndex((c) => c.id === id),
      { dot: parts.dot ? [0, 0, 0, 0] : undefined, globeDot: parts.panel, snap: parts.snap ? [] : undefined },
    );
  it('sorts small countries by where they are', () => {
    expect(group('JAM', { panel: true })).toBe('caribbean');
    expect(group('FJI', { panel: true })).toBe('pacific');
    expect(group('MLT', { dot: true })).toBe('islands');
    expect(group('LSO', { snap: true })).toBe('landlocked');
    expect(group('MCO', { dot: true })).toBe('coastal');
    expect(group('BRA', {})).toBe(null);
  });
});

describe('dotAt', () => {
  const dots = [
    { index: 1, x: 100, y: 100 },
    { index: 2, x: 112, y: 100 },
  ];
  it('picks the nearest dot within reach', () => {
    expect(dotAt(dots, { x: 102, y: 100 })).toBe(1);
    expect(dotAt(dots, { x: 110, y: 100 })).toBe(2);
  });
  it('ignores dots out of reach', () => {
    expect(dotAt(dots, { x: 100, y: 104 })).toBe(null);
  });
});
