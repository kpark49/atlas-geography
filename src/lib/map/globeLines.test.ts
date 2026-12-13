import { describe, expect, it } from 'vitest';
import { parsePolylines, sphereSegments } from './globeLines';

describe('parsePolylines', () => {
  it('reads absolute moves, relative deltas, packed negatives and closed rings', () => {
    expect(parsePolylines('M10,20l5,0 0-5-.5,.5zM1,1l1,1')).toEqual([
      [[10, 20], [15, 20], [15, 15], [14.5, 15.5], [10, 20]],
      [[1, 1], [2, 2]],
    ]);
  });
});

describe('sphereSegments', () => {
  it('puts points on the sphere and splits long segments along the curve', () => {
    // From (lon -180, lat 0) to (lon 180, lat 0) in a 360×180 world: one long segment, split into many.
    const segments = sphereSegments('M0,90l360,0', 360, 180, 2);
    expect(segments.length / 6).toBe(480);
    for (let i = 0; i < segments.length; i += 3) {
      expect(Math.hypot(segments[i], segments[i + 1], segments[i + 2])).toBeCloseTo(2, 5);
    }
  });
});
