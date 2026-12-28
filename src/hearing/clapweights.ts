// Written by tools/claps/train.mjs, do not change it by hand. What the numbers mean is in
// clapclassifier.ts; the recordings behind them are listed in docs/CLAPS.md.

import type { ClapWeights } from "./clapclassifier.ts";

export const CLAP_WEIGHTS: ClapWeights = {
  clap: {
    offset: 1.1674,
    numbers: [
      { name: "early", usual: 0.3216, spread: 0.3196, weight: 1.6776, squareWeight: -0.4438 },
      { name: "brightness", usual: 0.5503, spread: 1.1816, weight: -1.0206, squareWeight: -1.4091 },
      { name: "peak", usual: 9.6736, spread: 2.5739, weight: -0.9235, squareWeight: 0.1286 },
      { name: "before", usual: -10.7047, spread: 14.909, weight: -1.5837, squareWeight: -0.6025 },
      { name: "after", usual: -4.8855, spread: 11.5132, weight: -1.1258, squareWeight: -0.2939 },
      { name: "brightBefore", usual: -14.0406, spread: 12.3034, weight: 1.0938, squareWeight: -0.2841 },
      { name: "strength", usual: 13.4624, spread: 8.7371, weight: 2.6145, squareWeight: -0.3214 },
    ],
  },
  piano: {
    offset: -4.0285,
    numbers: [
      { name: "early", usual: 0.195, spread: 0.2659, weight: -1.8336, squareWeight: 0.8402 },
      { name: "fade", usual: -2.2761, spread: 9.5274, weight: -1.4728, squareWeight: -0.5209 },
      { name: "middle", usual: 0.2635, spread: 0.2617, weight: 0.7095, squareWeight: -0.286 },
      { name: "brightness", usual: 0.6221, spread: 1.3398, weight: -0.7244, squareWeight: 0.4337 },
      { name: "peak", usual: 10.5064, spread: 2.3787, weight: -0.0714, squareWeight: -0.0631 },
      { name: "pitch", usual: 0.4475, spread: 0.3545, weight: 0.5685, squareWeight: 1.0201 },
      { name: "after", usual: -0.6477, spread: 10.1442, weight: -0.6818, squareWeight: -0.4172 },
    ],
  },
};
