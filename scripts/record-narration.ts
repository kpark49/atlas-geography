/**
 * Records the written lessons' narration with ElevenLabs text-to-speech, in
 * the same voice as the quiz's country names (record-names.ts), one MP3 per
 * line in src/data/audio/narration/. Run it by hand after changing a script;
 * the site never calls ElevenLabs itself.
 *
 *   npm run record:narration              record lines that have no clip, and remove clips no line uses
 *   npm run record:narration -- --dry     only say what would be recorded
 *   npm run record:narration -- caribbean the-stans   record only these regions
 *   npm run record:narration -- --max-credits=5000    stop before spending more than this
 *
 * The API key is read from the ELEVENLABS_API_KEY environment variable and
 * is never printed or written anywhere.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCRIPTS, TERRITORIES } from '../src/lib/learning/scripts.ts';
import { clipName, forVoice, PRAISE, spokenLines } from '../src/lib/learning/spokenLines.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src/data/audio/narration');
/** As in record-names.ts: Eric, read as English, in small MP3s. */
const VOICE = 'cjVigY5qzO86Huf0OWal';
const MODEL = 'eleven_turbo_v2_5';
const FORMAT = 'mp3_44100_64';

const names = new Map((JSON.parse(readFileSync(join(ROOT, 'src/data/generated/countries.json'), 'utf8')) as { id: string; name: string }[]).map((c) => [c.id, c.name]));
for (const [id, { name }] of Object.entries(TERRITORIES)) names.set(id, name);

const lines = [...new Set([...PRAISE, ...Object.values(SCRIPTS).flatMap((script) => spokenLines(script, (id) => names.get(id)!))])];
mkdirSync(OUT, { recursive: true });
const chosen = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const unknown = chosen.filter((id) => !(id in SCRIPTS));
if (unknown.length) {
  console.error(`No such region: ${unknown.join(', ')}. Regions: ${Object.keys(SCRIPTS).join(', ')}`);
  process.exit(1);
}
const wanted = new Set([...PRAISE, ...(chosen.length ? chosen : Object.keys(SCRIPTS)).flatMap((id) => spokenLines(SCRIPTS[id], (x) => names.get(x)!))]);
const missing = lines.filter((line) => wanted.has(line) && !existsSync(join(OUT, `${clipName(line)}.mp3`)));
console.log(`${wanted.size} lines; ${missing.length} to record, ${missing.reduce((n, l) => n + forVoice(l).length, 0)} characters.`);
if (process.argv.includes('--dry')) process.exit();

const key = process.env.ELEVENLABS_API_KEY;
if (missing.length && !key) {
  console.error('Set ELEVENLABS_API_KEY in your environment first.');
  process.exit(1);
}
/** 64 kbps, so 8000 bytes a second. */
const seconds = (clip: Buffer) => clip.length / 8000;
/** The voice sometimes babbles on after a very short line: longer than any sensible reading of the text. */
const tooLong = (clip: Buffer, text: string) => seconds(clip) > 1.2 + text.length / 10;

/** What ElevenLabs says the clips have cost so far. */
let credits = 0;

async function record(text: string, before?: string): Promise<Buffer> {
  const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=${FORMAT}`, {
    method: 'POST',
    headers: { 'xi-api-key': key!, 'content-type': 'application/json' },
    // The line before is context for the voice, not spoken.
    body: JSON.stringify({ text, model_id: MODEL, language_code: 'en', ...(before ? { previous_text: before } : {}) }),
  });
  if (!response.ok) throw new Error(`"${text}": ${response.status} ${await response.text()}`);
  credits += Number(response.headers.get('character-cost') ?? 0);
  return Buffer.from(await response.arrayBuffer());
}

const limit = Number(process.argv.find((arg) => arg.startsWith('--max-credits='))?.split('=')[1] ?? Infinity);
/** Clips made at once: within what every paid plan allows. */
const AT_ONCE = 3;
const queue = [...missing];

async function recordQueue(): Promise<void> {
  for (let line = queue.shift(); line !== undefined; line = queue.shift()) {
    const text = forVoice(line);
    // Allow for the full rate of a credit a character, on every line under way.
    if (credits + text.length * AT_ONCE > limit) {
      queue.length = 0;
      console.error('  Stopped at the credit limit; the rest are still to record.');
      process.exitCode = 1;
      return;
    }
    let clip = await record(text);
    for (let tries = 0; tooLong(clip, text) && tries < 4; tries++) clip = await record(text, forVoice(lines[lines.indexOf(line) - 1] ?? ''));
    if (tooLong(clip, text)) {
      console.error(`  Still garbled, not saved: ${text}`);
      process.exitCode = 1;
      continue;
    }
    writeFileSync(join(OUT, `${clipName(line)}.mp3`), clip);
    console.log(`  ${seconds(clip).toFixed(1)}s ${text}`);
  }
}
await Promise.all(Array.from({ length: AT_ONCE }, recordQueue));
if (missing.length) console.log(`${credits} credits used.`);
const used = new Set(lines.map((line) => `${clipName(line)}.mp3`));
for (const file of readdirSync(OUT)) if (file.endsWith('.mp3') && !used.has(file)) rmSync(join(OUT, file));
