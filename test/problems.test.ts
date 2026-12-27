import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MicrophoneError } from "../src/input/microphone.ts";
import {
  describeProblem,
  detailsOf,
  type Platform,
  type Problem,
  platformOf,
  problemOf,
  SILENCE_MS,
  watchMicrophone,
} from "../src/input/problems.ts";
import { PROBLEM_TEXTS } from "../src/texts.ts";

const refused = (name: string, message = "") =>
  new MicrophoneError("Not opened.", { cause: new DOMException(message, name) });

describe("problemOf", () => {
  it.each<[string, string, Problem]>([
    ["NotAllowedError", "Permission denied", "denied"],
    ["NotAllowedError", "Permission dismissed", "dismissed"],
    ["NotAllowedError", "Permission denied by system", "deniedBySystem"],
    ["SecurityError", "", "denied"],
    ["NotFoundError", "Requested device not found", "missing"],
    ["NotReadableError", "Could not start audio source", "busy"],
    ["AbortError", "", "busy"],
    ["TypeError", "", "unknown"],
  ])("takes %s (%s) for %s", (name, message, problem) => {
    expect(problemOf(refused(name, message), true)).toBe(problem);
  });

  it("tells an insecure page from a browser without a microphone", () => {
    expect(problemOf(new MicrophoneError("None."), false)).toBe("insecure");
    expect(problemOf(new MicrophoneError("None."), true)).toBe("unsupported");
  });

  it("does not blame the microphone for other errors", () => {
    expect(problemOf(new Error("No worklet."), true)).toBe("broken");
  });

  it("copes with a cause which is no error", () => {
    expect(problemOf(new MicrophoneError("Odd.", { cause: "why not" }), true)).toBe("unknown");
  });
});

describe("platformOf", () => {
  it.each<[string, number, Platform]>([
    ["Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/150.0.0.0 Mobile Safari/537.36", 5, "android"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", 5, "apple"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5, "apple"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0, "computer"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64)", 10, "computer"],
  ])("%s with %i touch points", (userAgent, maxTouchPoints, platform) => {
    expect(platformOf({ userAgent, maxTouchPoints })).toBe(platform);
  });
});

describe("describeProblem", () => {
  it("says for each problem on each platform what to do", () => {
    for (const problem of Object.keys(PROBLEM_TEXTS) as Problem[]) {
      for (const platform of ["android", "apple", "computer"] as const) {
        const { title, steps } = describeProblem(problem, platform);
        expect(title).not.toBe("");
        expect(steps.length).toBeGreaterThan(0);
      }
    }
  });
});

describe("detailsOf", () => {
  it("gives the error with its causes", () => {
    expect(detailsOf(refused("NotFoundError", "Not found"))).toBe(
      "MicrophoneError: Not opened. ← NotFoundError: Not found",
    );
  });

  it("copes with null and with an error which is its own cause", () => {
    expect(detailsOf(null)).toBe("null");
    const error = new Error("Round.");
    error.cause = error;
    expect(detailsOf(error)).toContain("Round.");
  });
});

describe("watchMicrophone", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  function watch(state: { muted?: boolean; readyState?: MediaStreamTrackState } = {}) {
    const track = Object.assign(new EventTarget(), { muted: false, readyState: "live" as const, ...state });
    const heard: string[] = [];
    const stop = watchMicrophone(track, {
      onLost: () => heard.push("lost"),
      onSilent: () => heard.push("silent"),
      onSoundAgain: () => heard.push("sound"),
    });
    return { heard, stop, fire: (type: string) => track.dispatchEvent(new Event(type)) };
  }

  it("tells when the microphone ends, also if it ended before", () => {
    const { heard, fire } = watch();
    fire("ended");
    expect(heard).toEqual(["lost"]);
    expect(watch({ readyState: "ended" }).heard).toEqual(["lost"]);
  });

  it("tells when the sound stops and comes back", () => {
    const { heard, fire } = watch();
    fire("mute");
    vi.advanceTimersByTime(SILENCE_MS);
    expect(heard).toEqual(["silent"]);
    fire("unmute");
    expect(heard).toEqual(["silent", "sound"]);
  });

  it("notices a microphone which is silent from the start", () => {
    const { heard } = watch({ muted: true });
    vi.advanceTimersByTime(SILENCE_MS);
    expect(heard).toEqual(["silent"]);
  });

  it("ignores a short silence", () => {
    const { heard, fire } = watch();
    fire("mute");
    vi.advanceTimersByTime(SILENCE_MS - 1);
    fire("unmute");
    vi.advanceTimersByTime(SILENCE_MS);
    expect(heard).toEqual([]);
  });

  it("does not report silence after the end, nor anything once stopped", () => {
    const ended = watch();
    ended.fire("mute");
    ended.fire("ended");
    vi.advanceTimersByTime(SILENCE_MS);
    expect(ended.heard).toEqual(["lost"]);

    const stopped = watch();
    stopped.fire("mute");
    stopped.stop();
    stopped.fire("ended");
    vi.advanceTimersByTime(SILENCE_MS);
    expect(stopped.heard).toEqual([]);
  });
});
