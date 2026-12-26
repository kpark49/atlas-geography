/**
 * Decides which country a click or hover means, given what lies under the
 * pointer and where the small countries are on screen. Pure: no DOM.
 */

export interface SnapPoint {
  /** Country index. */
  index: number;
  /** Screen position of one of its parts. */
  x: number;
  y: number;
}

/** On the drawn dot itself (px): always that country. */
export const DOT_HIT_RADIUS = 3;

export interface PickInput {
  /** Country whose shape contains the pointer, or null for ocean. */
  under: number | null;
  /** Whether `under` is a playable country (not a territory). */
  underPlayable: boolean;
  /** Whether `under` is itself small enough to have snap points. */
  underIsSmall: boolean;
  pointer: { x: number; y: number };
  snapPoints: readonly SnapPoint[];
  /** Countries drawn as a dot. */
  dots?: readonly SnapPoint[];
  /** How far (px) from a small country's point a click still counts, over water and over another country. */
  reach(index: number): { water: number; land: number };
}

export function resolvePick({ under, underPlayable, underIsSmall, pointer, snapPoints, dots = [], reach }: PickInput): number | null {
  if (underPlayable && underIsSmall) return under;
  // Of the small countries within reach, the nearest wins.
  let nearest: number | null = null;
  let nearestDistance = Infinity;
  const consider = (points: readonly SnapPoint[]) => {
    for (const point of points) {
      const distance = Math.hypot(point.x - pointer.x, point.y - pointer.y);
      if (distance < nearestDistance && distance <= reach(point.index)[under === null ? 'water' : 'land']) {
        nearestDistance = distance;
        nearest = point.index;
      }
    }
  };
  consider(dots);
  consider(snapPoints);
  return nearest ?? (underPlayable ? under : null);
}

/** A click on open water this close (px) to a country's coast counts as that country (chosen by the owner). */
export const COAST_REACH = 2;

/** The dot nearest the pointer within the hit radius, or null. */
export function dotAt(dots: readonly SnapPoint[], pointer: { x: number; y: number }, radius = DOT_HIT_RADIUS): number | null {
  let nearest: number | null = null;
  let nearestDistance = radius;
  for (const dot of dots) {
    const distance = Math.hypot(dot.x - pointer.x, dot.y - pointer.y);
    if (distance <= nearestDistance) {
      nearestDistance = distance;
      nearest = dot.index;
    }
  }
  return nearest;
}
