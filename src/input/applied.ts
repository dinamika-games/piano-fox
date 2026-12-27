// Reads back what the browser really made of our wishes for the microphone
// (DESIGN.md, section 9).
//
// NOTE: This is what the browser says about itself. The device may still filter
// the sound before the browser gets it, and only a recording can show that.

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

const UNKNOWN = "the browser does not say";

const FILTER_TEXT: Record<FilterState, string> = {
  off: "✅ off",
  on: "❌ on",
  unknown: `❓ ${UNKNOWN}`,
};

/** The settings as pairs of a name and a value, to be shown on the page. */
export function describeApplied(applied: AppliedSettings): [string, string][] {
  const { device, sampleRate, channelCount } = applied;
  return [
    ["Device", device ?? UNKNOWN],
    ["Echo cancellation", FILTER_TEXT[applied.echoCancellation]],
    ["Noise suppression", FILTER_TEXT[applied.noiseSuppression]],
    ["Automatic gain", FILTER_TEXT[applied.autoGainControl]],
    ["Sample rate", sampleRate === undefined ? UNKNOWN : `${sampleRate} Hz`],
    ["Channels", channelCount === undefined ? UNKNOWN : String(channelCount)],
  ];
}
