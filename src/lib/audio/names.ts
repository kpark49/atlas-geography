/**
 * Spoken country names: one short MP3 per playable country, recorded ahead
 * of time with ElevenLabs (scripts/record-names.ts) and bundled with the
 * site, so nothing is fetched from a third party at runtime.
 *
 * Clips are decoded into Web Audio buffers, which start instantly (an
 * <audio> element takes a noticeable moment), and play from the first
 * sound, skipping the silence the recordings begin with. Each is fetched
 * only when first needed; call prepareName ahead of time to have it ready.
 */
import { context } from './tones.ts';

const CLIPS = import.meta.glob<string>('../../data/audio/names/*.mp3', { query: '?url', import: 'default' });

/** Clip URL loaders by country id. */
const LOADERS = new Map(Object.entries(CLIPS).map(([path, load]) => [path.slice(path.lastIndexOf('/') + 1, -4), load]));

/** Where speech starts: the first sample louder than this, less a moment so the first consonant isn't clipped. */
const SILENCE = 0.02;
const LEAD_IN = 0.01;

interface Clip {
  buffer: AudioBuffer;
  /** Seconds of silence to skip at the start. */
  start: number;
}

const clips = new Map<string, Promise<Clip | null>>();
let playing: AudioBufferSourceNode | null = null;
/** The latest request, so a slow load never plays over a newer name. */
let latest = 0;

function firstSound(buffer: AudioBuffer): number {
  const samples = buffer.getChannelData(0);
  let i = 0;
  while (i < samples.length && Math.abs(samples[i]) < SILENCE) i++;
  return i >= samples.length ? 0 : Math.max(0, i / buffer.sampleRate - LEAD_IN);
}

function load(id: string): Promise<Clip | null> {
  let clip = clips.get(id);
  if (!clip) {
    const url = LOADERS.get(id);
    const ctx = context();
    clip =
      url && ctx
        ? url()
            .then((href) => fetch(href))
            .then((response) => response.arrayBuffer())
            .then((data) => ctx.decodeAudioData(data))
            .then((buffer) => ({ buffer, start: firstSound(buffer) }))
            .catch(() => null)
        : Promise.resolve(null);
    clips.set(id, clip);
  }
  return clip;
}

/** Whether a country has a recorded name. */
export const hasSpokenName = (id: string): boolean => LOADERS.has(id);

/** Start fetching a name, so a later speakName plays it at once. */
export function prepareName(id: string): void {
  void load(id);
}

/** Say a country's name, cutting off any name still playing. Silently does nothing without a clip or before the page may play sound. */
export async function speakName(id: string): Promise<void> {
  const request = ++latest;
  stopName();
  const clip = await load(id);
  const ctx = context();
  if (!clip || !ctx || request !== latest) return;
  // Browsers hold audio until the visitor has clicked or tapped once; then this resumes it.
  if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
  if (request !== latest) return;
  const source = ctx.createBufferSource();
  source.buffer = clip.buffer;
  source.connect(ctx.destination);
  source.start(0, clip.start);
  playing = source;
}

export function stopName(): void {
  try {
    playing?.stop();
  } catch {
    // Already finished.
  }
  playing = null;
}
