// Written by tools/sounds/make.mjs: where each tone lies in public/sounds/piano.flac.

/** Kept before each strike, in seconds. */
export const LEAD = 0.005;

/** All in seconds. Each key is in tune, with A4 at 440 Hz. */
export const TONES = [
  { key: 42, start: 0.03, length: 5.505 },
  { key: 46, start: 5.565, length: 5.28275 },
  { key: 50, start: 10.87775, length: 5.0605625 },
  { key: 54, start: 15.9683125, length: 4.8383125 },
  { key: 58, start: 20.836625, length: 4.61609375 },
  { key: 62, start: 25.48271875, length: 4.393875 },
  { key: 66, start: 29.90659375, length: 4.17165625 },
  { key: 70, start: 34.10825, length: 3.9494375 },
  { key: 74, start: 38.0876875, length: 3.72721875 },
  { key: 78, start: 41.84490625, length: 3.505 },
] as const;
