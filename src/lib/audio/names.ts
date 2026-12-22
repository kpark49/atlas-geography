/**
 * Spoken country names: one short MP3 per playable country, recorded ahead
 * of time with ElevenLabs (scripts/record-names.ts) and bundled with the
 * site, so nothing is fetched from a third party at runtime. Call prepareName
 * ahead of time to have a name ready.
 */
import { ClipPlayer } from './clips.ts';

const names = new ClipPlayer(import.meta.glob<string>('../../data/audio/names/*.mp3', { query: '?url', import: 'default' }));

/** Whether a country has a recorded name. */
export const hasSpokenName = (id: string): boolean => names.has(id);

/** Start fetching a name, so a later speakName plays it at once. */
export const prepareName = (id: string): void => void names.load(id);

/** Say a country's name, cutting off any name still playing. Silently does nothing without a clip or before the page may play sound. */
export async function speakName(id: string): Promise<void> {
  await names.play(id);
}

export const stopName = (): void => names.stop();
