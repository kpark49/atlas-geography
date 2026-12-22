/**
 * Plays recorded speech bundled with the site. Clips are decoded into Web
 * Audio buffers, which start instantly (an <audio> element takes a noticeable
 * moment), and play from the first sound, skipping the silence the recordings
 * begin with. Each is fetched only when first needed.
 */
import { context } from './tones.ts';

/** Where speech starts: the first sample louder than this, less a moment so the first consonant isn't clipped. */
const SILENCE = 0.02;
const LEAD_IN = 0.01;
/** How long to wait for a browser that is still holding audio back. */
const RESUME_WAIT = 1000;

interface Clip {
  buffer: AudioBuffer;
  /** Seconds of silence to skip at the start. */
  start: number;
}

function firstSound(buffer: AudioBuffer): number {
  const samples = buffer.getChannelData(0);
  let i = 0;
  while (i < samples.length && Math.abs(samples[i]) < SILENCE) i++;
  return i >= samples.length ? 0 : Math.max(0, i / buffer.sampleRate - LEAD_IN);
}

export class ClipPlayer {
  private readonly urls: ReadonlyMap<string, () => Promise<string>>;
  private readonly clips = new Map<string, Promise<Clip | null>>();
  private playing: AudioBufferSourceNode | null = null;
  /** The latest request, so a slow load never plays over a newer clip. */
  private latest = 0;

  /** `files` is an import.meta.glob of clip URLs; each clip is known by its file name. */
  constructor(files: Record<string, () => Promise<string>>) {
    this.urls = new Map(Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -4), url]));
  }

  has(name: string): boolean {
    return this.urls.has(name);
  }

  /** Fetch a clip, so a later play starts at once. */
  load(name: string): Promise<Clip | null> {
    let clip = this.clips.get(name);
    if (!clip) {
      const url = this.urls.get(name);
      const ctx = context();
      clip =
        url && ctx
          ? url()
              .then((href) => fetch(href))
              .then((response) => response.arrayBuffer())
              .then((data) => ctx.decodeAudioData(data))
              .then((buffer) => ({ buffer, start: firstSound(buffer) }))
              .catch(() => {
                this.clips.delete(name); // Perhaps only offline for a moment: try again next time.
                return null;
              })
          : Promise.resolve(null);
      this.clips.set(name, clip);
    }
    return clip;
  }

  /**
   * Play a clip, cutting off any still playing. Resolves once it has been
   * heard to the end ('ended'), was cut off ('stopped'), or could not be
   * played: no clip, or the page may not make sound yet ('silent').
   */
  async play(name: string): Promise<'ended' | 'stopped' | 'silent'> {
    this.stop();
    const request = this.latest;
    const clip = await this.load(name);
    if (request !== this.latest) return 'stopped';
    const ctx = context();
    if (!clip || !ctx) return 'silent';
    // Browsers hold audio until the visitor has clicked or tapped once; then this resumes it.
    if (ctx.state !== 'running') {
      await Promise.race([ctx.resume().catch(() => {}), new Promise((done) => setTimeout(done, RESUME_WAIT))]);
      if (request !== this.latest) return 'stopped';
      if ((ctx.state as AudioContextState) !== 'running') return 'silent';
    }
    const source = ctx.createBufferSource();
    source.buffer = clip.buffer;
    source.connect(ctx.destination);
    this.playing = source;
    return new Promise((resolve) => {
      source.onended = () => resolve(request === this.latest ? 'ended' : 'stopped');
      source.start(0, clip.start);
    });
  }

  stop(): void {
    this.latest++;
    try {
      this.playing?.stop();
    } catch {
      // Already finished.
    }
    this.playing = null;
  }
}
