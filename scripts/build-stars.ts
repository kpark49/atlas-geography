/**
 * Turns the Yale Bright Star Catalog into the star data for the dark-mode sky
 * behind the quiz map.
 *
 * The catalog (5th revised edition, Hoffleit & Warren 1991, public domain) is
 * not committed. Get `ybsc5.gz` from http://tdc-www.harvard.edu/catalogs/bsc5.html,
 * unzip it, then:
 *
 *   npm run build:stars -- path/to/ybsc5
 *
 * Writes src/data/generated/stars.json (committed): one flat array of
 * [right ascension°, declination°, visual magnitude, B−V color] per star,
 * J2000, brightest first, down to MAG_LIMIT.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** About the faintest a sharp eye sees under a dark sky: some 5,000 stars. */
const MAG_LIMIT = 6;

const source = process.argv[2];
if (!source) throw new Error('Usage: npm run build:stars -- path/to/ybsc5');

/** Fixed-width columns from the catalog's ReadMe, 1-based and inclusive. */
const field = (line: string, from: number, to: number) => line.slice(from - 1, to).trim();

const stars: [number, number, number, number][] = [];
for (const line of readFileSync(source, 'latin1').split('\n')) {
  const raH = field(line, 76, 77);
  const vmag = field(line, 103, 107);
  // A few entries are novae, clusters or galaxies with no J2000 position or magnitude.
  if (!raH || !vmag) continue;
  const mag = Number(vmag);
  if (mag > MAG_LIMIT) continue;
  const ra = (Number(raH) + Number(field(line, 78, 79)) / 60 + Number(field(line, 80, 83)) / 3600) * 15;
  const sign = field(line, 84, 84) === '-' ? -1 : 1;
  const dec = sign * (Number(field(line, 85, 86)) + Number(field(line, 87, 88)) / 60 + Number(field(line, 89, 90)) / 3600);
  // Stars with no measured color are drawn white (B−V about 0.6 reads as neutral here).
  const bv = field(line, 110, 114);
  stars.push([ra, dec, mag, bv ? Number(bv) : 0.6]);
}
stars.sort((a, b) => a[2] - b[2]);

const round = (value: number, places: number) => Math.round(value * 10 ** places) / 10 ** places;
const flat = stars.flatMap(([ra, dec, mag, bv]) => [round(ra, 2), round(dec, 2), round(mag, 2), round(bv, 2)]);
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'generated', 'stars.json');
writeFileSync(out, JSON.stringify(flat));
console.log(`Wrote ${stars.length} stars to ${out}`);
