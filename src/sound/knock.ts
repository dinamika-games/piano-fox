// The knock of the woodpecker on its tree: what the game sounds where the child is to clap. Computed, so nothing has to be loaded.
// While it sounds, the microphone does not count (`air.ts`), so nobody takes it for a clap.

import type { Sounding } from "./air.ts";

/** In seconds. */
const LENGTH = 0.12;
/** What a hollow piece of wood sounds like: a few tones which die away quickly. In Hz, how loud, and in seconds until it is 8.7 dB softer. */
const TONES = [[420, 1, 0.022], [910, 0.6, 0.013], [1650, 0.3, 0.007]] as const;
/** About as loud as a tone of the piano of the game. */
const PEAK = 0.45;
/** In seconds: it begins so softly that it does not click. */
const SWELLS = 0.0015;

/** One knock with a peak of about 1. */
export function knockSamples(sampleRate: number): Float32Array<ArrayBuffer> {
  const all = TONES.reduce((sum, [, loud]) => sum + loud, 0);
  return Float32Array.from({ length: Math.round(LENGTH * sampleRate) }, (_, i) => {
    const t = i / sampleRate;
    const sound = TONES.reduce((sum, [hertz, loud, fades]) => sum + loud * Math.sin(2 * Math.PI * hertz * t) * Math.exp(-t / fades), 0);
    return (Math.min(1, t / SWELLS, (LENGTH - t) / 0.01) * sound) / all * 1.3;
  });
}

const buffers = new WeakMap<BaseAudioContext, AudioBuffer>();

/** Knocks at these moments of the clock of the context, in their order. */
export function playKnocks(context: BaseAudioContext, times: readonly number[]): Sounding & { stop(): void } {
  let buffer = buffers.get(context);
  if (buffer === undefined) {
    const samples = knockSamples(context.sampleRate);
    buffer = context.createBuffer(1, samples.length, context.sampleRate);
    buffer.copyToChannel(samples, 0);
    buffers.set(context, buffer);
  }
  const gain = context.createGain();
  gain.gain.value = PEAK;
  gain.connect(context.destination);
  const sources = times.map((seconds) => {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(gain);
    source.start(seconds);
    return source;
  });
  sources.at(-1)?.addEventListener("ended", () => gain.disconnect(), { once: true });
  let end = (times.at(-1) ?? context.currentTime) + LENGTH;
  return {
    start: times[0] ?? context.currentTime,
    get end() {
      return end;
    },
    stop() {
      if (context.currentTime >= end) return;
      end = context.currentTime;
      gain.disconnect();
    },
  };
}
