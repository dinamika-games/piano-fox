// Which digital piano an adult has connected: for the device, as `../hearing/pianostore.ts`. As long as it is there, the piano is heard over
// its cable and not by the microphone.

import { type DeviceStorage, isNumber } from "../hearing/pianostore.ts";

export interface StoredMidi {
  /** As the browser gives it. */
  name: string;
  /** So many semitones it sends too high. */
  shift: number;
}

export const MIDI_STORAGE_KEY = "piano-fox-midi";
const VERSION = 1;
/** MIDI has 128 keys. */
const MOST_SHIFT = 127;

export function loadMidi(storage: DeviceStorage | undefined): StoredMidi | undefined {
  try {
    const data: unknown = JSON.parse(storage?.getItem(MIDI_STORAGE_KEY) ?? "null");
    if (typeof data !== "object" || data === null) return undefined;
    const { version, name, shift } = data as Record<string, unknown>;
    if (version !== VERSION || typeof name !== "string" || !isNumber(shift) || !Number.isInteger(shift) || Math.abs(shift) > MOST_SHIFT) return undefined;
    return { name, shift };
  } catch {
    return undefined;
  }
}

export const saveMidi = (storage: DeviceStorage, midi: StoredMidi): void => storage.setItem(MIDI_STORAGE_KEY, JSON.stringify({ version: VERSION, ...midi }));

/** The microphone hears the piano from now on. */
export const forgetMidi = (storage: DeviceStorage): void => storage.removeItem(MIDI_STORAGE_KEY);
