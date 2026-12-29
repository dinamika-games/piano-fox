// Whether the fox speaks, kept in the browser of this device. A tap on the button changes it; at first, it does.

import type { DeviceStorage } from "../hearing/pianostore.ts";

export const VOICE_STORAGE_KEY = "piano-fox-voice";

export const isVoiceOn = (storage: DeviceStorage): boolean => storage.getItem(VOICE_STORAGE_KEY) !== "off";

export function setVoiceOn(storage: DeviceStorage, isOn: boolean): void {
  storage.setItem(VOICE_STORAGE_KEY, isOn ? "on" : "off");
}
