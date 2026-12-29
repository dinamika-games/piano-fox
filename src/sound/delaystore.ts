// How late this device hears itself, kept in the browser: what `Air` measured from the game's own tones and ticks.
// It is the delay of the loudspeaker, the air and the microphone, so it belongs to the device and not to the child.
//
// Another loudspeaker, as one over Bluetooth, has another delay, and no browser tells which one it is. So this is only where a
// game starts from: `Timekeeper` stays patient until the delay is measured again, with the first count-in.

import { type DeviceStorage, isNumber } from "../hearing/pianostore.ts";
import type { DeviceDelay } from "../judge/timekeeper.ts";
import { LONGEST } from "./roundtrip.ts";

export const DELAY_STORAGE_KEY = "piano-fox-delay";
const VERSION = 1;

const isDelay = (value: unknown): value is number => isNumber(value) && value >= 0 && value <= LONGEST;

/** Undefined if nothing is known which makes sense for this microphone. */
export function loadDelay(storage: DeviceStorage | undefined, microphone: string): DeviceDelay | undefined {
  try {
    const data: unknown = JSON.parse(storage?.getItem(DELAY_STORAGE_KEY) ?? "null");
    if (typeof data !== "object" || data === null) return undefined;
    const { version, name, microphone: heard, output } = data as Record<string, unknown>;
    if (version !== VERSION || name !== microphone || !isDelay(heard) || !isDelay(output)) return undefined;
    return { microphone: heard, output };
  } catch {
    return undefined;
  }
}

/** `name` is that of the microphone, as the browser gives it. */
export function saveDelay(storage: DeviceStorage | undefined, name: string, { microphone, output }: DeviceDelay): void {
  if (!isDelay(microphone) || !isDelay(output)) return;
  try {
    storage?.setItem(DELAY_STORAGE_KEY, JSON.stringify({ version: VERSION, name, microphone, output }));
  } catch {
    // Then the games measure it anew each time.
  }
}
