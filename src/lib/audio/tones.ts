/** Synthesized answer sounds (Web Audio, no files). */

let audioContext: AudioContext | null = null;

/** The page's one audio context, shared with the spoken names. */
export function context(): AudioContext | null {
  if (audioContext) return audioContext;
  const Constructor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Constructor) return null;
  audioContext = new Constructor();
  return audioContext;
}

function tone(frequency: number, delay: number, duration: number, type: OscillatorType = 'sine', volume = 0.07): void {
  const ctx = context();
  if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume();
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  const start = ctx.currentTime + delay;
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.05);
}

export function playCorrect(): void {
  tone(784, 0, 0.55);
  tone(1175, 0.09, 0.8, 'sine', 0.05);
}

export function playWrong(): void {
  tone(196, 0, 0.35, 'triangle', 0.07);
  tone(147, 0.11, 0.5, 'triangle', 0.06);
}
