// A sound for the measurement: chords of piano-like tones, each with partials
// which fade away.
//
// NOTE: Not silence, as processors can be slow, or quick, with numbers which are
// zero or almost zero.

import { NETWORK_RATE, STEP_SIZE } from "../hearing/soundstream.ts";

// As MIDI numbers.
const CHORDS = [
  [48, 64, 67, 72],
  [53, 65, 69, 72],
  [55, 62, 67, 71],
  [48, 60, 64, 67],
];
const STEPS_PER_CHORD = 32;
const PARTIALS = 6;

/** About four seconds at 16 kHz, in steps of 32 ms, to be repeated. */
export function generateSteps(): Float32Array[] {
  const chordLength = STEPS_PER_CHORD * STEP_SIZE;
  const steps: Float32Array[] = [];
  for (const chord of CHORDS) {
    const sound = new Float32Array(chordLength);
    for (const key of chord) {
      const frequency = 440 * 2 ** ((key - 69) / 12);
      for (let partial = 1; partial <= PARTIALS; partial++) {
        const turn = (2 * Math.PI * frequency * partial) / NETWORK_RATE;
        const fade = (-1.5 * partial) / NETWORK_RATE;
        const loudness = 0.1 / partial ** 1.5;
        for (let i = 0; i < chordLength; i++) sound[i] += loudness * Math.exp(fade * i) * Math.sin(turn * i);
      }
    }
    for (let at = 0; at < chordLength; at += STEP_SIZE) steps.push(sound.slice(at, at + STEP_SIZE));
  }
  return steps;
}
