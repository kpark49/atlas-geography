/**
 * Draws static/share.png, the 1200×630 picture shown when a link to Atlas is
 * shared (Open Graph / Twitter card), from the home page's world map.
 * macOS only: it converts the SVG with the system's `sips`.
 *
 *   node scripts/make-share-image.ts
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const home = JSON.parse(readFileSync(join(ROOT, 'src/data/generated/home-map.json'), 'utf8')) as {
  width: number;
  height: number;
  countries: { id: string; d: string }[];
};

/** The light theme's colors (src/app.css). */
const C = { bg: '#fafafa', ink: '#0f172a', dim: '#475569', sky: '#0284c7', land: '#fff', coast: '#475569', ok: '#9ccfae', no: '#f0a8a8', pick: '#a8d4ec', divider: '#e2e8f0' };
/** A round in progress, as on the home page's Quiz card, plus the country being asked. */
const MARKS: Record<string, string> = { BRA: C.ok, EGY: C.ok, IND: C.ok, AUS: C.ok, CAN: C.ok, ARG: C.no, DEU: C.ok, KEN: C.pick };

const W = 1200;
const H = 630;
/** The map fills the space under the header rule, with a margin. */
const mapY = 150;
const scale = Math.min((W - 160) / home.width, (H - mapY - 24) / home.height);
const mapX = (W - home.width * scale) / 2;

const paths = home.countries
  .map((c) => `<path d="${c.d}" fill="${MARKS[c.id] ?? C.land}"/>`)
  .join('');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${C.bg}"/>
  <text x="80" y="96" font-family="Georgia, serif" font-size="64" fill="${C.ink}">Atlas</text>
  <text x="${W - 80}" y="76" text-anchor="end" font-family="Menlo, monospace" font-size="20" letter-spacing="2" fill="${C.sky}">LEARN THE MAP. MASTER THE MAP.</text>
  <text x="${W - 80}" y="106" text-anchor="end" font-family="Menlo, monospace" font-size="16" letter-spacing="1.5" fill="${C.dim}">FREE WORLD MAP QUIZ · 197 COUNTRIES</text>
  <line x1="80" y1="128" x2="${W - 80}" y2="128" stroke="${C.divider}" stroke-width="2"/>
  <g transform="translate(${mapX} ${mapY}) scale(${scale})" stroke="${C.coast}" stroke-width="${0.9 / scale}" stroke-linejoin="round">${paths}</g>
</svg>`;

const dir = mkdtempSync(join(tmpdir(), 'atlas-share-'));
const source = join(dir, 'share.svg');
writeFileSync(source, svg);
execFileSync('sips', ['-s', 'format', 'png', source, '--out', join(ROOT, 'static/share.png')], { stdio: 'ignore' });
console.log('Wrote static/share.png');
