/**
 * Spoken country names: one short MP3 per playable country, recorded ahead
 * of time with ElevenLabs (scripts/record-names.ts) and bundled with the
 * site, so nothing is fetched from a third party at runtime. Each clip is
 * loaded only when it is first played.
 */

const CLIPS = import.meta.glob<string>('../../data/audio/names/*.mp3', { query: '?url', import: 'default' });

/** Clip loaders by country id. */
const LOADERS = new Map(Object.entries(CLIPS).map(([path, load]) => [path.slice(path.lastIndexOf('/') + 1, -4), load]));

let playing: HTMLAudioElement | null = null;
/** The latest request, so a slow load never plays over a newer name. */
let latest = 0;

/** Whether a country has a recorded name. */
export const hasSpokenName = (id: string): boolean => LOADERS.has(id);

/** Say a country's name, cutting off any name still playing. Silently does nothing without a clip or before the page may play sound. */
export async function speakName(id: string): Promise<void> {
  const load = LOADERS.get(id);
  const request = ++latest;
  stopName();
  if (!load) return;
  const url = await load();
  if (request !== latest) return;
  const audio = new Audio(url);
  playing = audio;
  // Browsers refuse sound until the visitor has clicked or tapped once; that's fine to skip.
  await audio.play().catch(() => {});
}

export function stopName(): void {
  playing?.pause();
  playing = null;
}
