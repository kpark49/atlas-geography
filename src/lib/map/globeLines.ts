/**
 * Turns the globe data's encoded paths into line segments on a sphere, so
 * borders and coastlines can be drawn as real 3D lines that stay sharp at
 * every zoom, instead of being painted into the (pixelated) texture.
 */

/** Longest stretch of a segment, in degrees. Longer ones are split, so lines follow the curve instead of cutting through the ball. */
const MAX_STEP_DEGREES = 0.75;

const DEG = Math.PI / 180;

/**
 * Parse an encoded path ("Mx,y" then relative "l" deltas, optional "z") into
 * polylines of [x, y] points. Closed rings repeat their first point at the end.
 */
export function parsePolylines(path: string): [number, number][][] {
  const tokens = path.match(/[MLlz]|-?(?:\d+\.?\d*|\.\d+)/g) ?? [];
  const lines: [number, number][][] = [];
  let current: [number, number][] | null = null;
  let relative = false;
  let x = 0;
  let y = 0;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token === 'M') {
      x = Number(tokens[++i]);
      y = Number(tokens[++i]);
      current = [[x, y]];
      lines.push(current);
      relative = false;
    } else if (token === 'l') {
      relative = true;
    } else if (token === 'L') {
      relative = false;
    } else if (token === 'z') {
      if (current && current.length > 1) current.push([current[0][0], current[0][1]]);
    } else if (current) {
      const a = Number(token);
      const b = Number(tokens[++i]);
      x = relative ? x + a : a;
      y = relative ? y + b : b;
      current.push([x, y]);
    }
  }
  return lines.filter((line) => line.length > 1);
}

/**
 * Line segments on a sphere of `radius` for an encoded equirectangular path
 * (`width` × `height` covering the whole world): flat [x0,y0,z0, x1,y1,z1, ...]
 * in the globe's local space, using the same axes as GlobeView.project.
 */
export function sphereSegments(path: string, width: number, height: number, radius: number): Float32Array {
  const out: number[] = [];
  const toLonLat = (p: [number, number]): [number, number] => [(p[0] / width) * 360 - 180, 90 - (p[1] / height) * 180];
  const push = (lon: number, lat: number) => {
    const a = lon * DEG;
    const b = lat * DEG;
    out.push(radius * Math.cos(b) * Math.cos(a), radius * Math.sin(b), -radius * Math.cos(b) * Math.sin(a));
  };
  for (const line of parsePolylines(path)) {
    for (let i = 1; i < line.length; i++) {
      const [lon0, lat0] = toLonLat(line[i - 1]);
      const [lon1, lat1] = toLonLat(line[i]);
      // The map draws segments straight in longitude and latitude, so split them evenly in those.
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(lon1 - lon0), Math.abs(lat1 - lat0)) / MAX_STEP_DEGREES));
      for (let s = 0; s < steps; s++) {
        const t0 = s / steps;
        const t1 = (s + 1) / steps;
        push(lon0 + (lon1 - lon0) * t0, lat0 + (lat1 - lat0) * t0);
        push(lon0 + (lon1 - lon0) * t1, lat0 + (lat1 - lat0) * t1);
      }
    }
  }
  return new Float32Array(out);
}
