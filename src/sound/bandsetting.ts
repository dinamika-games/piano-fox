// How loud the band plays along in the concert, and whether it does, kept in the browser of this device, as `../voice/setting.ts`. A tap in the pause changes it; at first,
// it does.

import type { DeviceStorage } from "../hearing/pianostore.ts";

/** So much softer than usual the band plays along with the child, so that its own tune stays clearly the loudest: docs/SOUNDS.md, "The band beside the child". */
export const ALONG = 0.25;

export const BAND_STORAGE_KEY = "piano-fox-band";

export const isBandOn = (storage: DeviceStorage): boolean => storage.getItem(BAND_STORAGE_KEY) !== "off";

export function setBandOn(storage: DeviceStorage, isOn: boolean): void {
  storage.setItem(BAND_STORAGE_KEY, isOn ? "on" : "off");
}
