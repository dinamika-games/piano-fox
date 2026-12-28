// The colour of the fur. A child can choose its own fox (DESIGN.md §11), so the orange of the
// painting is exchanged when the picture is loaded: the shades of the wash stay, and the ink, the cream,
// the paws and the scarf do too. No second picture is needed.

export interface Coat {
  /** The hue, in degrees around the circle of colours. */
  readonly hue: number;
  /** How colourful and how light, compared with the painted fur. */
  readonly saturation: number;
  readonly light: number;
}

export const COATS = {
  red: { hue: 6, saturation: 1, light: 0.88 },
  gold: { hue: 40, saturation: 0.95, light: 1 },
  brown: { hue: 22, saturation: 0.78, light: 0.7 },
  grey: { hue: 215, saturation: 0.16, light: 0.76 },
  violet: { hue: 275, saturation: 0.55, light: 0.85 },
  green: { hue: 130, saturation: 0.6, light: 0.72 },
} as const satisfies Record<string, Coat>;

/** The hue of the painted fur. */
const PAINTED_HUE = 20;

const soft = (value: number, from: number, to: number): number => {
  const share = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return share * share * (3 - 2 * share);
};

/** How much of a colour is fur, from 0 to 1. Red, green and blue go from 0 to 255. */
export function furIn(red: number, green: number, blue: number): number {
  const most = Math.max(red, green, blue);
  const spread = most - Math.min(red, green, blue);
  if (most !== red || spread === 0) return 0;
  const hue = (60 * (green - blue)) / spread;
  // The ink and the paws are too dark, the cream is too pale, and the scarf is blue.
  return soft(spread / most, 0.45, 0.68) * soft(most, 105, 175) * soft(hue, -12, 0) * (1 - soft(hue, 34, 46));
}

/** Changes the pixels (red, green, blue, alpha, …, as in `ImageData`) in place. */
export function dye(pixels: Uint8ClampedArray, coat: Coat): void {
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] === 0) continue;
    const [red, green, blue] = [pixels[i], pixels[i + 1], pixels[i + 2]];
    const fur = furIn(red, green, blue);
    if (fur === 0) continue;
    const spread = red - Math.min(green, blue);
    const hue = coat.hue + (60 * (green - blue)) / spread - PAINTED_HUE;
    const value = red * coat.light;
    const saturation = Math.min((spread / red) * coat.saturation, 1);
    for (const [offset, before] of [red, green, blue].entries()) {
      // From hue, saturation and value back to red, green and blue.
      const k = (((5 - 2 * offset + hue / 60) % 6) + 6) % 6;
      const after = value * (1 - saturation * Math.max(0, Math.min(k, 4 - k, 1)));
      pixels[i + offset] = before + (after - before) * fur;
    }
  }
}
