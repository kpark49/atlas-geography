/**
 * Builds the land mask behind the footer's ASCII globe: one bit per 1° cell,
 * 360 columns from 180°W and 180 rows from 90°N, true where the cell's centre is land.
 *
 * Run with: npm run build:land  (writes src/data/generated/land-mask.json, which is committed)
 */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { geoContains } from 'd3-geo';
import type { Topology } from 'topojson-specification';

const require = createRequire(import.meta.url);
const topojson = require('topojson-client') as typeof import('topojson-client');
const topology = require('world-atlas/land-110m.json') as Topology;
const land = topojson.feature(topology, topology.objects.land);

const WIDTH = 360;
const HEIGHT = 180;
const bits = new Uint8Array((WIDTH * HEIGHT) / 8);
for (let row = 0; row < HEIGHT; row++) {
  for (let col = 0; col < WIDTH; col++) {
    if (!geoContains(land, [-179.5 + col, 89.5 - row])) continue;
    const i = row * WIDTH + col;
    bits[i >> 3] |= 1 << (i & 7);
  }
}

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'generated', 'land-mask.json');
writeFileSync(out, JSON.stringify({ width: WIDTH, height: HEIGHT, bits: Buffer.from(bits).toString('base64') }) + '\n');
console.log(`Wrote ${out}`);
