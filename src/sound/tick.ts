// The tick of the game (DESIGN.md, section 8): short, soft, and a single tone, so that the microphone
// takes it neither for a key of the songs nor for a clap. Why this pitch: docs/BEAT.md.

/**
 * In Hz: between A♯5 and B5, so above the keys of the songs, which end at A5. The network is sure of neither of the two,
 * and `Evidence` then counts both for little.
 */
export const TICK_HZ = 960;
/**
 * What the network may take it for, as a MIDI number, for `Evidence.addTick`: B5. That covers A♯5 as well, but not A5,
 * which the child may play.
 */
export const TICK_KEY = 83;
/** In seconds. */
export const TICK_LENGTH = 0.04;
/** It swells and fades so slowly that nothing above 2 kHz is heard of it, where the claps are. In seconds. */
const SWELLS = 0.005;
const FADES = 0.02;

const smooth = (part: number) => (part >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, part)));

/** One tick with a peak of 1. */
export function tickSamples(sampleRate: number, hertz = TICK_HZ): Float32Array<ArrayBuffer> {
  return Float32Array.from({ length: Math.round(TICK_LENGTH * sampleRate) }, (_, i) => {
    const t = i / sampleRate;
    return Math.sin(2 * Math.PI * hertz * t) * smooth(t / SWELLS) * smooth((TICK_LENGTH - t) / FADES);
  });
}
