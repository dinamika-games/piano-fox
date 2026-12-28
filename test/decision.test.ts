import { describe, expect, it } from "vitest";
import { Decision, PATIENCE, QUIET, TOGETHER, type Verdict } from "../src/hearing/decision.ts";

type Struck = [what: number | "clap", seconds: number, certainty?: number];

/** The verdicts when these keys are expected from 1 s on, until 10 s. */
function decide(keys: number[] | "clap", struck: Struck[], unclear: number[] = []): Verdict[] {
  const verdicts: Verdict[] = [];
  const decision = new Decision((verdict) => verdicts.push(verdict));
  decision.ask({ keys, since: 1 });
  for (let now = 0; now < 10; now += 0.032) {
    for (const [what, seconds, certainty = 0.99] of struck) {
      if (seconds > now - 0.032 && seconds <= now) decision.addPlayed({ what, seconds, certainty, source: "microphone" });
    }
    for (const seconds of unclear) if (seconds > now - 0.032 && seconds <= now) decision.addUnclear(seconds);
    decision.setComplete(now);
  }
  return verdicts;
}
const results = (...parameters: Parameters<typeof decide>) => decide(...parameters).map(({ result }) => result);

describe("the decision about one key", () => {
  it("is right, with the time and the certainty of the strike", () => {
    const [verdict, ...others] = decide([60], [[60, 2.017, 0.97]]);
    expect(others).toEqual([]);
    expect(verdict).toMatchObject({ result: "right", seconds: 2.017, certainty: 0.97 });
    expect(verdict.played).toEqual([{ what: 60, seconds: 2.017, certainty: 0.97, source: "microphone" }]);
  });

  it("needs little evidence for the right key, and much for another", () => {
    expect(results([60], [[60, 2, 0.25]])).toEqual(["right"]);
    expect(results([60], [[62, 2, 0.25]])).toEqual(["not sure"]);
    expect(results([60], [[62, 2, 0.8]])).toEqual(["not sure"]);
    expect(results([60], [[62, 2]])).toEqual(["wrong"]);
  });

  it("says which wrong key was heard, and when", () => {
    expect(decide([60], [[62, 2]])[0]).toMatchObject({ seconds: 2, certainty: 0.99, played: [{ what: 62 }] });
  });

  it("says nothing as long as nothing is heard", () => {
    expect(results([60], [])).toEqual([]);
  });

  it("does not count what was struck before the question", () => {
    expect(results([60], [[60, 0.9]])).toEqual([]);
    expect(results([60], [[62, 0.9], [60, 2]])).toEqual(["right"]);
  });

  it("is wrong if another key was clearly struck with it, but not if it was only touched", () => {
    expect(results([60], [[60, 2], [62, 2.02]])).toEqual(["wrong"]);
    expect(results([60], [[62, 2], [60, 2.02]])).toEqual(["wrong"]);
    expect(results([60], [[60, 2], [62, 2.02, 0.6]])).toEqual(["right"]);
  });

  it("is not sure if the right key may be only an echo of a clear other one", () => {
    expect(results([60], [[60, 2, 0.25], [62, 2]])).toEqual(["not sure"]);
  });

  it("is not sure about an octave, and does not mind it beside the right key", () => {
    for (const other of [48, 72, 79]) {
      expect(results([60], [[other, 2]])).toEqual(["not sure"]);
      expect(results([60], [[60, 2], [other, 2]])).toEqual(["right"]);
    }
  });

  it("takes the correction of a wrong key as the answer to the next question", () => {
    const verdicts: Verdict[] = [];
    const decision = new Decision((verdict) => {
      verdicts.push(verdict);
      if (verdict.result === "wrong") decision.ask({ keys: [60], since: verdict.until });
    });
    decision.ask({ keys: [60], since: 1 });
    decision.addPlayed({ what: 62, seconds: 2, certainty: 0.99, source: "microphone" });
    decision.addPlayed({ what: 60, seconds: 2.15, certainty: 0.99, source: "microphone" });
    decision.setComplete(2.4);
    expect(verdicts.map(({ result, seconds }) => [result, seconds])).toEqual([["wrong", 2], ["right", 2.15]]);
  });

  it("wants the same key struck again for the next question", () => {
    const verdicts: Verdict[] = [];
    const decision = new Decision((verdict) => verdicts.push(verdict));
    decision.addPlayed({ what: 60, seconds: 2, certainty: 1, source: "microphone" });
    decision.setComplete(2.3);
    decision.ask({ keys: [60], since: 1 });
    expect(verdicts).toHaveLength(1);
    decision.ask({ keys: [60], since: verdicts[0].until });
    decision.setComplete(4);
    expect(verdicts).toHaveLength(1);
    decision.addPlayed({ what: 60, seconds: 4.1, certainty: 1, source: "microphone" });
    decision.setComplete(4.3);
    expect(verdicts.map(({ result }) => result)).toEqual(["right", "right"]);
  });
});

describe("not sure", () => {
  it("comes only when nothing clearer follows", () => {
    expect(results([60], [[62, 2, 0.4], [60, 2.4]])).toEqual(["right"]);
    expect(results([60], [], [2])).toEqual(["not sure"]);
    expect(decide([60], [], [2])[0]).toMatchObject({ seconds: 2, certainty: 0, played: [] });
  });

  it("leaves the question open", () => {
    expect(results([60], [[60, 4]], [2])).toEqual(["not sure", "right"]);
    expect(results([60], [[62, 4]], [2])).toEqual(["not sure", "wrong"]);
  });

  it("waits until somebody has finished talking, but not for ever", () => {
    const talking = (seconds: number) => Array.from({ length: Math.round(seconds / 0.3) }, (_, i) => 2 + 0.3 * i);
    expect(results([60], [], talking(PATIENCE - QUIET))).toEqual(["not sure"]);
    expect(results([60], [], talking(2 * PATIENCE)).length).toBeGreaterThan(1);
  });

  it("is what a clap gets", () => {
    expect(results([60], [["clap", 2, 1]])).toEqual(["not sure"]);
  });
});

describe("the decision about a clap", () => {
  it("is right if the clap is certain enough", () => {
    expect(decide("clap", [["clap", 2.01, 0.6]])).toMatchObject([{ result: "right", seconds: 2.01, certainty: 0.6 }]);
    expect(results("clap", [["clap", 2, 0.4]])).toEqual(["not sure"]);
  });

  it("does not mind what is hardly a clap, as whoever counts aloud", () => {
    expect(results("clap", Array.from({ length: 10 }, (_, i): Struck => ["clap", 2 + 0.6 * i, 0.15]))).toEqual([]);
  });

  it("is never wrong, not even for a key", () => {
    expect(results("clap", [[60, 2, 1]])).toEqual(["not sure"]);
  });

  it("is told at once, and counts each clap of a fast row", () => {
    const seconds: number[] = [];
    const decision = new Decision((verdict) => {
      seconds.push(verdict.seconds);
      decision.ask({ keys: "clap", since: verdict.until });
    });
    decision.ask({ keys: "clap", since: 1 });
    const times = Array.from({ length: 8 }, (_, i) => 2 + 0.125 * i);
    for (const time of times) decision.addPlayed({ what: "clap", seconds: time, certainty: 0.9, source: "microphone" });
    expect(seconds).toEqual(times);
  });
});

describe("the decision about several keys", () => {
  it("lets them come one after another", () => {
    expect(results([48, 64, 67], [[64, 2], [48, 2.06], [67, 2.14, 0.3]])).toEqual(["right"]);
    expect(results([48, 64], [[64, 2], [48, 2 + TOGETHER + 0.05]])).toEqual(["not sure"]);
  });

  it("never accepts a missing key", () => {
    expect(results([48, 64], [[64, 2]])).toEqual(["not sure"]);
    expect(results([48, 64], [[64, 2], [48, 2, 0.15]])).toEqual(["not sure"]);
  });

  it("is wrong only if another key was clear", () => {
    expect(results([48, 64], [[48, 2], [65, 2]])).toEqual(["wrong"]);
    expect(results([48, 64], [[48, 2], [65, 2, 0.7]])).toEqual(["not sure"]);
    expect(results([48, 64], [[48, 2], [64, 2], [65, 2]])).toEqual(["wrong"]);
  });
});
