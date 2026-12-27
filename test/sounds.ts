// Sounds whose strikes are known to the sample, as they are computed: for the
// tests, and for `tools/onsets/measure.ts`. All times are in seconds.
//
// NOTE: They are simple pictures of the real thing. A real strike is less clean,
// and only recordings can tell how well the real ones are heard.

/** Numbers from 0 to 1 which are the same in each run (Mulberry32 by Tommy Ettinger). */
export function randomNumbers(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

export const frequencyOf = (key: number) => 440 * 2 ** ((key - 69) / 12);

/** What sounds `seconds` after its start; 0 before it. */
type Sound = (seconds: number) => number;

export function silence(seconds: number, rate: number): Float32Array {
  return new Float32Array(Math.round(seconds * rate));
}

/** Adds a sound which starts exactly at `start`, also between two samples. */
export function add(target: Float32Array, rate: number, start: number, length: number, sound: Sound): void {
  const from = Math.max(0, Math.ceil(start * rate));
  const to = Math.min(target.length, Math.ceil((start + length) * rate));
  for (let i = from; i < to; i++) target[i] += sound(i / rate - start);
}

export function addNoise(target: Float32Array, effective: number, random: () => number): void {
  // Even noise from -a to a has an effective level of a / sqrt(3).
  for (let i = 0; i < target.length; i++) target[i] += effective * Math.sqrt(3) * (2 * random() - 1);
}

const fadeIn = (seconds: number, length: number) => (seconds >= length ? 1 : 0.5 - 0.5 * Math.cos((Math.PI * seconds) / length));

/** A struck string: partials which start within 4 ms and fade away, the high ones sooner. */
export function addTone(target: Float32Array, rate: number, start: number, key: number, peak: number, held = 1.5): void {
  const partials: { angle: number; amplitude: number; decay: number }[] = [];
  let sum = 0;
  for (let n = 1; n <= 12; n++) {
    // A stiff string is slightly sharper in its high partials.
    const frequency = frequencyOf(key) * n * Math.sqrt(1 + 0.0004 * n * n);
    if (frequency > 0.45 * rate) break;
    partials.push({ angle: 2 * Math.PI * frequency, amplitude: 1 / n ** 1.3, decay: 1 + 0.5 * n });
    sum += 1 / n ** 1.3;
  }
  add(target, rate, start, held + 0.35, (t) => {
    let value = 0;
    for (const { angle, amplitude, decay } of partials) value += amplitude * Math.exp(-decay * t) * Math.sin(angle * t);
    // The damper falls on the string, without a jolt.
    const damped = t > held ? Math.exp(-(((t - held) / 0.08) ** 2)) : 1;
    return (value / sum) * peak * 1.5 * fadeIn(t, 0.004) * damped;
  });
}

/** A clap: a burst of noise, brightest around 2 kHz, which starts within 1 ms and is gone after some 30 ms. */
export function addClap(target: Float32Array, rate: number, start: number, peak: number, random: () => number): void {
  // Noise as many sines of random frequency and phase, so that it is the same at each rate.
  const sines = Array.from({ length: 80 }, () => ({
    angle: 2 * Math.PI * 700 * 10 ** (random() * 1.05),
    phase: 2 * Math.PI * random(),
  })).filter(({ angle }) => angle < 0.9 * Math.PI * rate);
  add(target, rate, start, 0.1, (t) => {
    let value = 0;
    for (const { angle, phase } of sines) value += Math.sin(angle * t + phase);
    return (value / 18) * peak * fadeIn(t, 0.001) * Math.exp(-t / 0.008);
  });
}

/** A sung vowel which swells slowly, with vibrato. */
export function addVoice(target: Float32Array, rate: number, start: number, length: number, peak: number, key = 64, swell = 0.3): void {
  add(target, rate, start, length, (t) => {
    const angle = 2 * Math.PI * frequencyOf(key) * t + 1.5 * Math.sin(2 * Math.PI * 5.5 * t);
    let value = 0;
    // The partials are strongest around 700 and 1200 Hz, as in an "a".
    for (let n = 1; n <= 14; n++) {
      const f = frequencyOf(key) * n;
      if (f > 0.45 * rate) break;
      value += Math.sin(n * angle) * (0.15 / n + Math.exp(-(((f - 700) / 200) ** 2)) + 0.6 * Math.exp(-(((f - 1200) / 250) ** 2)) + 0.05);
    }
    return 0.45 * value * peak * fadeIn(t, swell) * fadeIn(length - t, 0.2);
  });
}

/** The soft, low tick of the game (section 8 of DESIGN.md): below 1 kHz, 40 ms long. */
export function addTick(target: Float32Array, rate: number, start: number, peak: number): void {
  add(target, rate, start, 0.04, (t) => peak * Math.sin(2 * Math.PI * 600 * t) * fadeIn(t, 0.005) * fadeIn(0.04 - t, 0.02));
}

/** The echo of a room: noise which fades away by 60 dB in `length` seconds, after Moorer (1979). */
export function inRoom(sound: Float32Array, rate: number, length: number, strength: number, random: () => number): Float32Array {
  // NOTE: Few single echoes instead of dense noise, as that would take long.
  const echoes = Array.from({ length: 400 }, () => {
    const t = 0.004 + random() * length;
    return { frames: Math.round(t * rate), amount: (random() < 0.5 ? -1 : 1) * 10 ** ((-3 * t) / length) };
  });
  const scale = strength / Math.sqrt(echoes.reduce((sum, { amount }) => sum + amount * amount, 0));
  const result = sound.slice();
  for (const { frames, amount } of echoes) {
    for (let i = frames; i < result.length; i++) result[i] += sound[i - frames] * amount * scale;
  }
  return result;
}
