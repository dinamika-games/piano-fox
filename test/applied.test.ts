import { describe, expect, it } from "vitest";
import { describeApplied, filtersOn, readApplied } from "../src/input/applied.ts";

// NOTE: `settings` is loose, as browsers give values which the types do not know.
const track = (settings: Record<string, unknown>, label = "Built-in") => ({
  label,
  getSettings: () => settings as MediaTrackSettings,
});

const shown = (settings: Record<string, unknown>, label?: string) =>
  Object.fromEntries(describeApplied(readApplied(track(settings, label))));

describe("the applied settings", () => {
  it("tells off, on and unknown apart", () => {
    const applied = readApplied(track({ echoCancellation: false, noiseSuppression: true }));
    expect(applied).toMatchObject({ echoCancellation: "off", noiseSuppression: "on", autoGainControl: "unknown" });
  });

  it.each(["all", "remote-only"])("takes the echo cancellation %j for on", (kind) => {
    expect(readApplied(track({ echoCancellation: kind })).echoCancellation).toBe("on");
  });

  it.each([undefined, null, ""])("does not guess what %j means", (value) => {
    expect(readApplied(track({ noiseSuppression: value })).noiseSuppression).toBe("unknown");
  });

  it("shows everything which the browser says", () => {
    const settings = {
      echoCancellation: false,
      noiseSuppression: true,
      autoGainControl: false,
      sampleRate: 48000,
      channelCount: 1,
    };
    expect(shown(settings)).toEqual({
      Device: "Built-in",
      "Echo cancellation": "✅ off",
      "Noise suppression": "❌ on",
      "Automatic gain": "✅ off",
      "Sample rate": "48000 Hz",
      Channels: "1",
    });
  });

  it("says so for each setting which the browser keeps to itself", () => {
    const values = Object.values(shown({}, ""));
    expect(values).toHaveLength(6);
    for (const value of values) expect(value).toMatch(/the browser does not say$/);
  });

  it("names only the filters which are surely on", () => {
    const applied = readApplied(track({ echoCancellation: "all", noiseSuppression: false }));
    expect(filtersOn(applied)).toEqual(["Echo cancellation"]);
  });
});
