/** Finding the shape nearest a point, for clicks that land just off a coast. */

/**
 * Index of the shape nearest (mapX, mapY) within `reach` map units, found by
 * stroking candidate outlines with ever wider pens. Used by the flat map and the globe.
 */
export function nearestShape(
  context: CanvasRenderingContext2D,
  shapes: readonly Path2D[],
  /** Bounding boxes to skip far shapes by, or null when the caller already did. */
  bboxes: readonly (readonly number[])[] | null,
  mapX: number,
  mapY: number,
  reach: number,
): number | null {
  const candidates: number[] = [];
  for (let i = 0; i < shapes.length; i++) {
    if (!bboxes) {
      candidates.push(i);
      continue;
    }
    const [x0, y0, x1, y1] = bboxes[i];
    if (mapX >= x0 - reach && mapX <= x1 + reach && mapY >= y0 - reach && mapY <= y1 + reach) candidates.push(i);
  }
  if (candidates.length === 0) return null;
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.lineJoin = 'round';
  try {
    // Four steps tell a near coast from a farther one well enough at this scale.
    for (const step of [0.25, 0.5, 0.75, 1]) {
      context.lineWidth = 2 * reach * step;
      for (const i of candidates) if (context.isPointInStroke(shapes[i], mapX, mapY)) return i;
    }
    return null;
  } finally {
    context.restore();
  }
}
