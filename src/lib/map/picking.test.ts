import { describe, expect, it } from 'vitest';
import { resolvePick } from './picking';

const ITALY = 1;
const VATICAN = 2;
const vaticanDot = { index: VATICAN, x: 100, y: 100 };

describe('resolvePick', () => {
  it('returns the country under the pointer', () => {
    expect(resolvePick({ under: ITALY, underPlayable: true, underIsSmall: false, pointer: { x: 0, y: 0 }, snapPoints: [vaticanDot] })).toBe(ITALY);
  });

  it('lets a tiny country win when the pointer is right on it', () => {
    expect(resolvePick({ under: ITALY, underPlayable: true, underIsSmall: false, pointer: { x: 103, y: 102 }, snapPoints: [vaticanDot] })).toBe(VATICAN);
  });

  it('snaps to a nearby small country over water', () => {
    expect(resolvePick({ under: null, underPlayable: false, underIsSmall: false, pointer: { x: 110, y: 100 }, snapPoints: [vaticanDot] })).toBe(VATICAN);
    expect(resolvePick({ under: null, underPlayable: false, underIsSmall: false, pointer: { x: 120, y: 100 }, snapPoints: [vaticanDot] })).toBe(null);
  });

  it('returns nothing for territories', () => {
    expect(resolvePick({ under: 9, underPlayable: false, underIsSmall: false, pointer: { x: 0, y: 0 }, snapPoints: [] })).toBe(null);
  });
});
