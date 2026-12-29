// A recorded piano (tools/decision/fetch.mjs) as the microphone of Chrome, for listen.mjs and run.mjs.

import { load } from "../tuning/network.mjs";

const { measureKey, median, samplesNeeded } = await load("src/hearing/tuning.ts");
export const RATE = 48000;

/** What "Hello, piano!" would have stored of the five keys, as loud as in the file. */
export function helloPiano(piano, gain) {
  const levels = [60, 62, 64, 65, 67].map((key) => {
    const tone = new Float32Array(samplesNeeded(RATE));
    piano.play(tone, RATE, { seconds: 0.005, key, layer: Math.min(3, piano.layers), held: 1.2 });
    return measureKey(tone.map((value) => value * gain), RATE, key).level;
  });
  return { version: 1, cents: 0, certainty: 1, level: median(levels.filter((level) => level !== undefined)), measuredAt: 0 };
}

/** 16 bits, one channel, at a usual loudness. */
export function wavOf(samples, gain) {
  const bytes = Buffer.alloc(44 + 2 * samples.length);
  bytes.write("RIFF", 0);
  bytes.writeUInt32LE(36 + 2 * samples.length, 4);
  bytes.write("WAVEfmt ", 8);
  [[16, 4], [1, 2], [1, 2], [RATE, 4], [2 * RATE, 4], [2, 2], [16, 2]].reduce((at, [value, size]) => bytes.writeUIntLE(value, at, size), 16);
  bytes.write("data", 36);
  bytes.writeUInt32LE(2 * samples.length, 40);
  samples.forEach((value, i) => bytes.writeInt16LE(Math.round(32767 * gain * value), 44 + 2 * i));
  return bytes;
}
