// Takes a single tone out of the sound: a notch filter of second order, with the formulas of
// Bristow-Johnson (2021), see `docs/REFERENCES.md`. For the tick of the game, which would otherwise lie under a clap.

/** What lies at `frequency` is gone; within `frequency / quality` around it, it is at least 3 dB softer. */
export function withoutTone(samples: Float32Array, frequency: number, quality: number, sampleRate: number): Float32Array {
  const angle = (2 * Math.PI * frequency) / sampleRate;
  const alpha = Math.sin(angle) / (2 * quality);
  const a0 = 1 + alpha;
  const middle = (-2 * Math.cos(angle)) / a0;
  const a2 = (1 - alpha) / a0;
  const output = new Float32Array(samples.length);
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  for (let i = 0; i < samples.length; i++) {
    const x = samples[i];
    const y = (x + x2) / a0 + middle * (x1 - y1) - a2 * y2;
    [x2, x1, y2, y1] = [x1, x, y1, y];
    output[i] = y;
  }
  return output;
}
