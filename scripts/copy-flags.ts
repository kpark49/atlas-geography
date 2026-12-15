/**
 * Copies the flag of every playable country from the flag-icons package
 * (MIT licence, a dev dependency) into src/data/flags/, named by our
 * country id (ARG.svg), so the site bundles exactly the flags it uses and
 * fetches nothing from a third party at runtime.
 *
 *   node scripts/copy-flags.ts
 */
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = join(ROOT, 'node_modules/flag-icons');
const OUT = join(ROOT, 'src/data/flags');

/** Our ids (ISO 3166-1 alpha-3, and XKX for Kosovo) to flag-icons' file names (alpha-2, and xk). */
const ALPHA2: Record<string, string> = {
  AFG: 'af', ALB: 'al', DZA: 'dz', AND: 'ad', AGO: 'ao', ATG: 'ag', ARG: 'ar', ARM: 'am', AUS: 'au', AUT: 'at',
  AZE: 'az', BHS: 'bs', BHR: 'bh', BGD: 'bd', BRB: 'bb', BLR: 'by', BEL: 'be', BLZ: 'bz', BEN: 'bj', BTN: 'bt',
  BOL: 'bo', BIH: 'ba', BWA: 'bw', BRA: 'br', BRN: 'bn', BGR: 'bg', BFA: 'bf', BDI: 'bi', CPV: 'cv', KHM: 'kh',
  CMR: 'cm', CAN: 'ca', CAF: 'cf', TCD: 'td', CHL: 'cl', CHN: 'cn', COL: 'co', COM: 'km', COG: 'cg', COD: 'cd',
  CRI: 'cr', CIV: 'ci', HRV: 'hr', CUB: 'cu', CYP: 'cy', CZE: 'cz', DNK: 'dk', DJI: 'dj', DMA: 'dm', DOM: 'do',
  ECU: 'ec', EGY: 'eg', SLV: 'sv', GNQ: 'gq', ERI: 'er', EST: 'ee', SWZ: 'sz', ETH: 'et', FJI: 'fj', FIN: 'fi',
  FRA: 'fr', GAB: 'ga', GMB: 'gm', GEO: 'ge', DEU: 'de', GHA: 'gh', GRC: 'gr', GRD: 'gd', GTM: 'gt', GIN: 'gn',
  GNB: 'gw', GUY: 'gy', HTI: 'ht', HND: 'hn', HUN: 'hu', ISL: 'is', IND: 'in', IDN: 'id', IRN: 'ir', IRQ: 'iq',
  IRL: 'ie', ISR: 'il', ITA: 'it', JAM: 'jm', JPN: 'jp', JOR: 'jo', KAZ: 'kz', KEN: 'ke', KIR: 'ki', PRK: 'kp',
  KOR: 'kr', KWT: 'kw', KGZ: 'kg', LAO: 'la', LVA: 'lv', LBN: 'lb', LSO: 'ls', LBR: 'lr', LBY: 'ly', LIE: 'li',
  LTU: 'lt', LUX: 'lu', MDG: 'mg', MWI: 'mw', MYS: 'my', MDV: 'mv', MLI: 'ml', MLT: 'mt', MHL: 'mh', MRT: 'mr',
  MUS: 'mu', MEX: 'mx', FSM: 'fm', MDA: 'md', MCO: 'mc', MNG: 'mn', MNE: 'me', MAR: 'ma', MOZ: 'mz', MMR: 'mm',
  NAM: 'na', NRU: 'nr', NPL: 'np', NLD: 'nl', NZL: 'nz', NIC: 'ni', NER: 'ne', NGA: 'ng', MKD: 'mk', NOR: 'no',
  OMN: 'om', PAK: 'pk', PLW: 'pw', PSE: 'ps', PAN: 'pa', PNG: 'pg', PRY: 'py', PER: 'pe', PHL: 'ph', POL: 'pl',
  PRT: 'pt', QAT: 'qa', ROU: 'ro', RUS: 'ru', RWA: 'rw', KNA: 'kn', LCA: 'lc', VCT: 'vc', WSM: 'ws', SMR: 'sm',
  STP: 'st', SAU: 'sa', SEN: 'sn', SRB: 'rs', SYC: 'sc', SLE: 'sl', SGP: 'sg', SVK: 'sk', SVN: 'si', SLB: 'sb',
  SOM: 'so', ZAF: 'za', SSD: 'ss', ESP: 'es', LKA: 'lk', SDN: 'sd', SUR: 'sr', SWE: 'se', CHE: 'ch', SYR: 'sy',
  TWN: 'tw', TJK: 'tj', TZA: 'tz', THA: 'th', TLS: 'tl', TGO: 'tg', TON: 'to', TTO: 'tt', TUN: 'tn', TUR: 'tr',
  TKM: 'tm', TUV: 'tv', UGA: 'ug', UKR: 'ua', ARE: 'ae', GBR: 'gb', USA: 'us', URY: 'uy', UZB: 'uz', VUT: 'vu',
  VAT: 'va', VEN: 've', VNM: 'vn', YEM: 'ye', ZMB: 'zm', ZWE: 'zw', XKX: 'xk',
};

const countries = (JSON.parse(readFileSync(join(ROOT, 'src/data/generated/countries.json'), 'utf8')) as { id: string; name: string; playable: boolean }[]).filter(
  (c) => c.playable,
);
const theirNames = new Map((JSON.parse(readFileSync(join(SOURCE, 'country.json'), 'utf8')) as { code: string; name: string }[]).map((c) => [c.code, c.name]));

const missing = countries.filter((c) => !ALPHA2[c.id]);
if (missing.length) throw new Error(`No flag code for ${missing.map((c) => c.id).join(', ')}`);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
for (const country of countries) {
  const code = ALPHA2[country.id];
  copyFileSync(join(SOURCE, 'flags/4x3', `${code}.svg`), join(OUT, `${country.id}.svg`));
  // Printed side by side, so a wrong pairing stands out when the names differ.
  const theirs = theirNames.get(code) ?? '?';
  if (theirs !== country.name) console.log(`  ${country.id} ${country.name.padEnd(34)} ← ${code} ${theirs}`);
}
writeFileSync(join(OUT, 'LICENSE'), readFileSync(join(SOURCE, 'LICENSE'), 'utf8'));
console.log(`Copied ${readdirSync(OUT).length - 1} flags (names that differ from flag-icons' are listed above).`);
