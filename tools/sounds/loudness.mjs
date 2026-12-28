// How loud a sound is, to people and through the small loudspeaker of a phone: for
// make.mjs and check.mjs. All at 48 kHz.
//
// The loudness follows ITU-R BS.1770-5 (2023) for one channel, over one block of 0.4 s:
// two filters which imitate the ear ("K-weighting"), then the mean square. See
// docs/REFERENCES.md.

export const RATE = 48000;
const BLOCK = 0.4 * RATE;

function biquad(sound, [b0, b1, b2], [a1, a2]) {
  const filtered = new Float32Array(sound.length);
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  for (let i = 0; i < sound.length; i++) {
    const y = b0 * sound[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    [x2, x1, y2, y1] = [x1, sound[i], y1, y];
    filtered[i] = y;
  }
  return filtered;
}

// The coefficients of BS.1770 for 48 kHz.
const weighted = (sound) =>
  biquad(
    biquad(sound, [1.53512485958697, -2.69169618940638, 1.19839281085285], [-1.69065929318241, 0.73248077421585]),
    [1, -2, 1],
    [-1.99004745483398, 0.99007225036621],
  );

/** Of its first 0.4 s, in LUFS. */
export function loudnessOf(sound) {
  const block = weighted(sound.subarray(0, BLOCK));
  return -0.691 + 10 * Math.log10(block.reduce((sum, value) => sum + value * value, 0) / block.length + 1e-12);
}

// The closed box behind a tiny loudspeaker lets it fall by 12 dB per octave below its resonance.
// NOTE: 800 Hz is our assumption; each phone is different, and nobody measured the Galaxy A15.
export const PHONE_RESONANCE = 800;

/** What such a loudspeaker lets through: Butterworth's high-pass of the second order. */
export function throughPhone(sound, resonance = PHONE_RESONANCE) {
  const angle = (2 * Math.PI * resonance) / RATE;
  const alpha = Math.sin(angle) / Math.SQRT2;
  const [cos, a0] = [Math.cos(angle), 1 + alpha];
  const b = (1 + cos) / 2 / a0;
  return biquad(sound, [b, -2 * b, b], [(-2 * cos) / a0, (1 - alpha) / a0]);
}

/** Makes all below about `frequency` louder or, with less than 0 dB, softer. */
export function lowShelf(sound, frequency, decibels) {
  // The digital form of the analogue filter (s + k w) / (s + w), by the bilinear transform.
  const k = 10 ** (decibels / 20);
  const w = Math.tan((Math.PI * frequency) / RATE);
  // Placed so that half of the decibels are reached at `frequency`.
  const pole = w / Math.sqrt(k);
  const a0 = 1 + pole;
  return biquad(sound, [(1 + k * pole) / a0, (k * pole - 1) / a0, 0], [(pole - 1) / a0, 0]);
}

export const peakOf = (sound) => sound.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
