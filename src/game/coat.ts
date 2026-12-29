// How the fox of a child looks: the colour of its fur and that of its scarf (DESIGN.md §11). Both are exchanged when a picture is
// loaded: the shades of the wash stay, and the ink, the cream and the paws do too. So all poses need no second picture, also
// the painted ones. Which colours there are, and how they were chosen: docs/FOX.md.

type Colour = readonly [red: number, green: number, blue: number];

/** The painted fox has the first one. They differ in lightness, not only in hue, for whoever sees colours differently. */
export const FURS = {
  orange: [246, 110, 40],
  gold: [252, 200, 104],
  silver: [212, 218, 226],
  brown: [158, 100, 66],
  night: [80, 86, 118],
} as const satisfies Record<string, Colour>;

/** Each scarf has a sign of its own, too: see `../who/signs.ts`. */
export const SCARVES = {
  blue: [14, 78, 173],
  red: [178, 22, 42],
  yellow: [252, 204, 50],
  green: [104, 186, 84],
  pink: [238, 134, 184],
} as const satisfies Record<string, Colour>;

export type Fur = keyof typeof FURS;
export type Scarf = keyof typeof SCARVES;

/** What a child has chosen. */
export interface Coat {
  readonly fur: Fur;
  readonly scarf: Scarf;
}

export const PAINTED: Coat = { fur: "orange", scarf: "blue" };

export const isSameCoat = (one: Coat, other: Coat): boolean => one.fur === other.fur && one.scarf === other.scarf;

/** Checks what was stored: what we do not know, e.g., of a later version, is as in `other`. */
export function coatOr({ fur, scarf }: { readonly fur?: unknown; readonly scarf?: unknown }, other: Coat): Coat {
  const known = <Name extends string>(names: Record<Name, unknown>, value: unknown) => (Object.keys(names) as Name[]).find((name) => name === value);
  return { fur: known(FURS, fur) ?? other.fur, scarf: known(SCARVES, scarf) ?? other.scarf };
}

/** The first one which nobody has: of another fur and with another scarf, as long as there are such. */
export function freeCoat(taken: readonly Coat[]): Coat {
  const furs = Object.keys(FURS) as Fur[];
  const scarves = Object.keys(SCARVES) as Scarf[];
  // The same step to and fro, so that five children differ in both.
  const all = scarves.flatMap((_, by) => furs.map((fur, i): Coat => ({ fur, scarf: scarves[(i + by) % scarves.length] })));
  const used = (coat: Coat) => taken.reduce((sum, one) => sum + (one.fur === coat.fur ? 1 : 0) + (one.scarf === coat.scarf ? 1 : 0) + (isSameCoat(one, coat) ? 100 : 0), 0);
  return all.reduce((best, one) => (used(one) < used(best) ? one : best));
}

const soft = (value: number, from: number, to: number): number => {
  const share = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return share * share * (3 - 2 * share);
};

/** In degrees around the circle of colours; -60 to 300, so that the reds lie together. */
function hueOf(red: number, green: number, blue: number, most: number, spread: number): number {
  if (most === red) return (60 * (green - blue)) / spread;
  return most === green ? 120 + (60 * (blue - red)) / spread : 240 + (60 * (red - green)) / spread;
}

/** How much of a colour is fur, from 0 to 1. Red, green and blue go from 0 to 255. */
export function furIn(red: number, green: number, blue: number): number {
  const most = Math.max(red, green, blue);
  const spread = most - Math.min(red, green, blue);
  if (most !== red || spread === 0) return 0;
  const hue = hueOf(red, green, blue, most, spread);
  // The ink and the paws are too dark, the cream is too pale, and the open mouth is redder.
  return soft(spread / most, 0.45, 0.68) * soft(most, 105, 175) * soft(hue, 8, 12) * (1 - soft(hue, 34, 46));
}

/** How much of a colour is the blue of the scarf. Its white stripes stay, and so does the pale glass of the detective. */
export function scarfIn(red: number, green: number, blue: number): number {
  const most = Math.max(red, green, blue);
  const spread = most - Math.min(red, green, blue);
  if (most !== blue || spread === 0) return 0;
  const hue = hueOf(red, green, blue, most, spread);
  return soft(spread / most, 0.25, 0.6) * soft(most, 40, 85) * soft(hue, 185, 200) * (1 - soft(hue, 235, 250));
}

const lightOf = (red: number, green: number, blue: number) => 0.299 * red + 0.587 * green + 0.114 * blue;

/** So many steps each of red, green and blue has in the table of the shares. */
const STEPS = 64;
/** How much of each colour is fur (up to 127) or scarf (128 more). Counted once, as pictures have millions of pixels, and a phone little time. */
let shares: Uint8Array | undefined;

function countShares(): Uint8Array {
  const table = new Uint8Array(STEPS ** 3);
  const valueOf = (step: number) => (255 * step) / (STEPS - 1);
  for (let i = 0; i < table.length; i++) {
    const red = valueOf(i >> 12);
    const green = valueOf((i >> 6) & 63);
    const blue = valueOf(i & 63);
    const fur = Math.round(127 * furIn(red, green, blue));
    table[i] = fur > 0 ? fur : 128 + Math.round(127 * scarfIn(red, green, blue));
  }
  return table;
}

/** Beside the cream, the paint is lighter as it is thin, and would be glaring in a pale colour. */
const LIGHTEST = 1.1;
/** In the shade, red goes last: so a dark gold is brown and not olive, as if the same brown ink lay over all. */
const SHADES = [0.8, 1.05, 1.15] as const;

/** For each lightness from 0 to 255 which the paint had: the new colour, one after the other. */
function shadesOf(from: Colour, to: Colour): Uint8ClampedArray {
  const table = new Uint8ClampedArray(3 * 256);
  for (let light = 0; light < 256; light++) {
    const shade = Math.min(light / lightOf(...from), LIGHTEST);
    for (const [j, value] of to.entries()) table[3 * light + j] = value * shade ** SHADES[j];
  }
  return table;
}

/** Changes the pixels (red, green, blue, alpha, …, as in `ImageData`) in place. */
export function dye(pixels: Uint8ClampedArray, { fur, scarf }: Coat): void {
  shares ??= countShares();
  const ofFur = fur === PAINTED.fur ? undefined : shadesOf(FURS[PAINTED.fur], FURS[fur]);
  const ofScarf = scarf === PAINTED.scarf ? undefined : shadesOf(SCARVES[PAINTED.scarf], SCARVES[scarf]);
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] === 0) continue;
    const red = pixels[i];
    const green = pixels[i + 1];
    const blue = pixels[i + 2];
    const share = shares[((red >> 2) << 12) | ((green >> 2) << 6) | (blue >> 2)];
    const shades = share < 128 ? ofFur : ofScarf;
    if ((share & 127) === 0 || shades === undefined) continue;
    const part = (share & 127) / 127;
    const at = 3 * ((lightOf(red, green, blue) + 0.5) | 0);
    pixels[i] = red + (shades[at] - red) * part;
    pixels[i + 1] = green + (shades[at + 1] - green) * part;
    pixels[i + 2] = blue + (shades[at + 2] - blue) * part;
  }
}
