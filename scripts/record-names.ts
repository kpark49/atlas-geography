/**
 * Records every playable country's name with ElevenLabs text-to-speech, as
 * the short MP3s in src/data/audio/names/ that the quiz plays (see
 * src/lib/audio/names.ts). Run it by hand when names or the voice change;
 * the site never calls ElevenLabs itself.
 *
 *   npm run record:names                       record missing clips, in Eric's voice
 *   npm run record:names -- --only ARG,BRA    re-record a few (with --force)
 *   npm run record:names -- --force            re-record everything
 *   npm run record:names -- --voice "Name"    use another voice from your account
 *
 * The API key is read from the ELEVENLABS_API_KEY environment variable and
 * is never printed or written anywhere.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src/data/audio/names');
const API = 'https://api.elevenlabs.io';
/** Told the language is English, so names are read the English way, not a French one. */
const MODEL = 'eleven_turbo_v2_5';
const LANGUAGE = 'en';
/** The site's voice: Eric, one of ElevenLabs' built-in voices (usable on the free plan). */
const ERIC = { id: 'cjVigY5qzO86Huf0OWal', name: 'Eric' };
/** 64 kbps mono-quality MP3: a name is a second or two, so a clip is a few kilobytes. */
const FORMAT = 'mp3_44100_64';

/** How a name is said where its written form reads badly aloud. */
const SPOKEN: Record<string, string> = {};

const key = process.env.ELEVENLABS_API_KEY;
if (!key) {
  console.error('Set ELEVENLABS_API_KEY in your environment first.');
  process.exit(1);
}
const headers = { 'xi-api-key': key, 'content-type': 'application/json' };

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}
const force = process.argv.includes('--force');
const only = arg('only')?.split(',').map((id) => id.trim().toUpperCase());

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(API + path, { ...init, headers });
  if (!response.ok) throw new Error(`${init?.method ?? 'GET'} ${path.split('?')[0]}: ${response.status} ${await response.text()}`);
  return (await response.json()) as T;
}

/** The voice to use: an id as given, or one of the account's voices found by name. */
async function findVoice(): Promise<{ id: string; name: string }> {
  const id = arg('voice-id');
  if (id) return { id, name: id };
  const name = arg('voice');
  if (!name) return ERIC;
  const mine = await api<{ voices: { voice_id: string; name: string }[] }>(`/v2/voices?search=${encodeURIComponent(name)}&page_size=20`);
  const match = mine.voices.find((v) => v.name.toLowerCase() === name.toLowerCase()) ?? mine.voices[0];
  if (match) return { id: match.voice_id, name: match.name };
  // Not in the account: list Voice Library matches, which must be added to the account (My Voices) to be used.
  const shared = await api<{ voices: { voice_id: string; name: string; public_owner_id: string; description?: string }[] }>(
    `/v1/shared-voices?search=${encodeURIComponent(name)}&page_size=10`,
  );
  console.error(`No voice called "${name}" in your account. Voice Library matches:`);
  for (const v of shared.voices) console.error(`  ${v.name}  voice_id=${v.voice_id}  owner=${v.public_owner_id}`);
  console.error('Add the one you want to My Voices on elevenlabs.io, then run this again.');
  process.exit(1);
}

const countries = (JSON.parse(readFileSync(join(ROOT, 'src/data/generated/countries.json'), 'utf8')) as { id: string; name: string; playable: boolean }[]).filter(
  (c) => c.playable && (!only || only.includes(c.id)),
);

const voice = await findVoice();
console.log(`Voice: ${voice.name}. ${countries.length} names.`);
mkdirSync(OUT, { recursive: true });
let made = 0;
for (const country of countries) {
  const file = join(OUT, `${country.id}.mp3`);
  if (existsSync(file) && !force) continue;
  const response = await fetch(`${API}/v1/text-to-speech/${voice.id}?output_format=${FORMAT}`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ text: SPOKEN[country.id] ?? country.name, model_id: MODEL, language_code: LANGUAGE }),
  });
  if (!response.ok) throw new Error(`${country.name}: ${response.status} ${await response.text()}`);
  writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  made++;
  console.log(`  ${country.id} ${country.name}`);
}
console.log(`Recorded ${made}; ${countries.length - made} already there.`);
