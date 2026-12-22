/** The written lessons' narration, recorded ahead of time (scripts/record-narration.ts) in the voice of the country names. */
import { clipName } from '#lib/learning/spokenLines.ts';
import { ClipPlayer } from './clips.ts';

const lines = new ClipPlayer(import.meta.glob<string>('../../data/audio/narration/*.mp3', { query: '?url', import: 'default' }));

/** Say a line, cutting off the one before. Resolves as ClipPlayer.play does. */
export const speakLine = (text: string) => lines.play(clipName(text));
export const prepareLine = (text: string): void => void lines.load(clipName(text));
export const stopLine = (): void => lines.stop();
