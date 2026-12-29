import { describe, expect, it } from "vitest";
import { waitingText } from "../src/game/waiting.ts";
import { WAITING_TEXTS } from "../src/texts.ts";
import { filesOf } from "../src/voice/sentences.ts";

describe("what one reads while waiting", () => {
  it("tells how much of the network is here", () => {
    expect(waitingText({ state: "loading" })).toBe("Loading the piano model");
    expect(waitingText({ state: "loading", progress: { loaded: 12_700_000, total: 27_911_254 } })).toBe("Loading the piano model, 12 of 28 MB");
    expect(waitingText({ state: "loading", progress: { loaded: 3_100_000 } })).toBe("Loading the piano model, 3 MB so far");
  });

  it("tells what comes after that", () => {
    const progress = { loaded: 27_911_254, total: 27_911_254 };
    expect(waitingText({ state: "loading", progress, then: "program" })).toBe(WAITING_TEXTS.program);
    expect(waitingText({ state: "loading", progress, then: "start" })).toBe("Starting the piano model");
    expect(waitingText("pictures")).toBe("Loading the pictures");
  });

  it("is never spoken", () => {
    for (const text of Object.values(WAITING_TEXTS)) expect(filesOf(text)).toBeUndefined();
  });
});
