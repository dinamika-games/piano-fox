// Reads back what the browser really made of our wishes for the microphone
// (DESIGN.md, section 9).
//
// NOTE: This is what the browser says about itself. The device may still filter
// the sound before the browser gets it, and only a recording can show that.

import { APPLIED_TEXTS, fill } from "../developertexts.ts";

const FILTERS = ["echoCancellation", "noiseSuppression", "autoGainControl"] as const;

/** "unknown" means that the browser does not say; never take it for "off". */
export type FilterState = "off" | "on" | "unknown";

export interface AppliedSettings {
  /** The name of the device; undefined if the browser does not say. */
  device: string | undefined;
  echoCancellation: FilterState;
  noiseSuppression: FilterState;
  autoGainControl: FilterState;
  /** In Hz; undefined if the browser does not say. */
  sampleRate: number | undefined;
  channelCount: number | undefined;
}

export function readApplied(track: Pick<MediaStreamTrack, "getSettings" | "label">): AppliedSettings {
  const settings = track.getSettings();
  return {
    device: track.label || undefined,
    echoCancellation: filterState(settings.echoCancellation),
    noiseSuppression: filterState(settings.noiseSuppression),
    autoGainControl: filterState(settings.autoGainControl),
    sampleRate: settings.sampleRate || undefined,
    channelCount: settings.channelCount || undefined,
  };
}

// NOTE: Newer browsers may name the kind of echo cancellation, e.g., "all" or
// "remote-only", instead of `true`.
function filterState(value: unknown): FilterState {
  if (value === false) return "off";
  if (value === true || (typeof value === "string" && value !== "")) return "on";
  return "unknown";
}

/** The settings as pairs of a name and a value, to be shown on the page. */
export function describeApplied(applied: AppliedSettings): [string, string][] {
  const { device, sampleRate, channelCount } = applied;
  return [
    [APPLIED_TEXTS.device, device ?? APPLIED_TEXTS.unknown],
    ...FILTERS.map((name): [string, string] => [APPLIED_TEXTS[name], APPLIED_TEXTS.filter[applied[name]]]),
    [APPLIED_TEXTS.sampleRate, sampleRate === undefined ? APPLIED_TEXTS.unknown : fill(APPLIED_TEXTS.hertz, { rate: sampleRate })],
    [APPLIED_TEXTS.channelCount, channelCount === undefined ? APPLIED_TEXTS.unknown : String(channelCount)],
  ];
}

/** The names of the filters which are still on, although we did not want them. */
export function filtersOn(applied: AppliedSettings): string[] {
  return FILTERS.filter((name) => applied[name] === "on").map((name) => APPLIED_TEXTS[name]);
}
