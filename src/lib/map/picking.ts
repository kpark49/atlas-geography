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

export interface PickInput {
  /** Country whose shape contains the pointer, or null for ocean. */
  under: number | null;
  /** Whether `under` is a playable country (not a territory). */
  underPlayable: boolean;
  /** Whether `under` is itself small enough to have snap points. */
  underIsSmall: boolean;
  pointer: { x: number; y: number };
  snapPoints: readonly SnapPoint[];
}

/** Over open water or a territory, a small country this close (px) still counts. */
export const SNAP_RADIUS = 14;
/** Over a larger country, a small country this close (px) wins: Vatican City inside Italy, for example. */
export const PRIORITY_RADIUS = 6;

export function resolvePick({ under, underPlayable, underIsSmall, pointer, snapPoints }: PickInput): number | null {
  let nearest: number | null = null;
  let nearestDistance = SNAP_RADIUS;
  for (const point of snapPoints) {
    const distance = Math.hypot(point.x - pointer.x, point.y - pointer.y);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearest = point.index;
    }
  }
  if (under === null) return nearest;
  if (underPlayable && underIsSmall) return under;
  if (nearest !== null && nearestDistance <= PRIORITY_RADIUS) return nearest;
  return underPlayable ? under : null;
}

/** A click on open water this close (px) to a country's coast counts as that country (chosen by the owner). */
export const COAST_REACH = 2;

/** A map dot this close (px) to the pointer is picked before anything else. */
export const DOT_HIT_RADIUS = 3;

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
