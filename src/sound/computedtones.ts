// Simple piano tones, computed, for when the recorded ones cannot be loaded. They lie at the
// same places as in the file, so the rest of the game need not know. Knows no browser.
//
// Each tone is a sum of fading partials, a little sharp as those of a stiff string
// (Fletcher, 1964; see docs/REFERENCES.md).

import { frequencyOfKey } from "../hearing/tuning.ts";
import { LEAD, TONES } from "./pianotones.ts";

const RATE = 24000;
const INHARMONICITY = 0.0003;
const HIGHEST = 5000;
/** How strong all partials of a tone are together, chosen to be about as loud as the recorded ones. */
const STRENGTH = 0.115;
const ATTACK = 0.004;
/** The end of each tone, as in the file: nothing may break off. */
const FADE = 1;
/** After so many time constants, a partial is 80 dB softer, and left out. */
const GONE = 9.2;

/** Between nothing and all, what the loudspeaker of a phone lets through; as in tools/sounds/loudness.mjs. */
const throughPhone = (frequency: number) => 1 / (1 + (800 / frequency) ** 4);

export function computeTones(): { samples: Float32Array<ArrayBuffer>; rate: number } {
  const { start, length } = TONES[TONES.length - 1];
  const samples = new Float32Array(Math.ceil((start + length) * RATE));
  for (const tone of TONES) addTone(samples, tone);
  return { samples, rate: RATE };
}

function addTone(samples: Float32Array, { key, start, length }: (typeof TONES)[number]): void {
  const lowest = frequencyOfKey(key) / Math.sqrt(1 + INHARMONICITY);
  const partials: { frequency: number; amplitude: number; decay: number }[] = [];
  let power = 0;
  for (let n = 1; ; n++) {
    const frequency = lowest * n * Math.sqrt(1 + INHARMONICITY * n * n);
    if (frequency > HIGHEST) break;
    // The high ones are weaker, and gone sooner; so are high keys.
    const amplitude = 1 / (1 + (frequency / 700) ** 2);
    partials.push({ frequency, amplitude, decay: 0.8 + frequency / 500 });
    // NOTE: Low keys must be heard on a phone, too, so this counts for a half.
    power += amplitude ** 2 * (0.5 + 0.5 * throughPhone(frequency));
  }
  const first = Math.round((start + LEAD) * RATE);
  const count = Math.floor((length - LEAD) * RATE);
  for (const { frequency, amplitude, decay } of partials) {
    // Each sample of a fading sine follows from the two before it, which is much faster than Math.sin.
    const angle = (2 * Math.PI * frequency) / RATE;
    const fall = Math.exp(-decay / RATE);
    const [a, b] = [2 * fall * Math.cos(angle), -fall * fall];
    let before = 0;
    let now = fall * Math.sin(angle) * ((STRENGTH * amplitude) / Math.sqrt(power));
    // The high partials are over soon.
    const heard = Math.min(count, Math.ceil((GONE / decay) * RATE));
    for (let i = 1; i < heard; i++) {
      samples[first + i] += now;
      const next = a * now + b * before;
      before = now;
      now = next;
    }
  }
  for (let i = 0; i < ATTACK * RATE; i++) samples[first + i] *= i / (ATTACK * RATE);
  for (let left = 0; left < FADE * RATE; left++) samples[first + count - left] *= left / (FADE * RATE);
}
