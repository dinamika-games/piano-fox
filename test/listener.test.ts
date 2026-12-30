import { describe, expect, it } from "vitest";
import { type KeysHeard, Listener } from "../src/hearing/listener.ts";
import { splitStates } from "../src/hearing/network.ts";
import { StrikeFinder, soundingKeys } from "../src/hearing/strikes.ts";
import { keyName } from "../src/developertexts.ts";

// Lets everything which is waiting run.
const settle = () => new Promise((resolve) => setTimeout(resolve));

const nothing = () => ({ struck: new Float32Array(88), sounding: new Float32Array(88) });

describe("Listener", () => {
  // A network which only writes down what it is asked, and answers on demand.
  function listen({ slow = false, broken = false } = {}) {
    const calls: (number | string)[] = [];
    const heard: number[] = [];
    const afterGaps: number[] = [];
    const failures: unknown[] = [];
    const answers: (() => void)[] = [];
    const listener = new Listener(
      {
        async step(samples) {
          calls.push(samples[0]);
          if (broken) throw new Error("no memory");
          if (slow) await new Promise<void>((resolve) => answers.push(resolve));
          return nothing();
        },
        reset: () => calls.push("reset"),
      },
      {
        onHeard({ seconds, isAfterGap }) {
          heard.push(seconds);
          if (isAfterGap) afterGaps.push(seconds);
        },
        onFailure: (error) => failures.push(error),
      },
    );
    const add = (n: number) => listener.add(Float32Array.of(n), n / 10);
    return { listener, add, calls, heard, afterGaps, failures, answers };
  }

  it("gives the steps in order, each with its time", async () => {
    const { add, calls, heard } = listen();
    for (const n of [1, 2, 3]) add(n);
    await settle();
    expect(calls).toEqual([1, 2, 3]);
    expect(heard).toEqual([0.1, 0.2, 0.3]);
  });

  it("tells which step is the first one after a gap", async () => {
    const { listener, add, afterGaps } = listen();
    for (const n of [1, 2, 3, 4]) {
      if (n === 3) listener.gap();
      add(n);
    }
    await settle();
    expect(afterGaps).toEqual([0.3]);
  });

  it("never asks for two steps at once, and forgets the state exactly at the gap", async () => {
    const { listener, add, calls, answers } = listen({ slow: true });
    add(1);
    add(2);
    listener.gap();
    add(3);
    await settle();
    expect(calls).toEqual([1]);
    answers.shift()!();
    await settle();
    expect(calls).toEqual([1, 2]);
    answers.shift()!();
    await settle();
    expect(calls).toEqual([1, 2, "reset", 3]);
  });

  it("tells once when the network breaks down, and then stays quiet", async () => {
    const { add, calls, failures } = listen({ broken: true });
    add(1);
    await settle();
    add(2);
    await settle();
    expect(calls).toEqual([1]);
    expect(failures).toEqual([new Error("no memory")]);
  });
});

describe("what is heard", () => {
  it("counts both kinds of strikes as struck, and everything but silence as sounding", () => {
    const states = new Float32Array(88 * 5);
    states.set([0.125, 0.125, 0.25, 0.375, 0.125], 39 * 5);
    const { struck, sounding } = splitStates(states);
    expect([struck[39], sounding[39]]).toEqual([0.5, 0.75]);
    expect([struck[38], sounding[40]]).toEqual([0, 0]);
  });

  it("finds a strike once, even if it takes two steps", () => {
    const finder = new StrikeFinder();
    const at = (seconds: number, probability: number): KeysHeard => {
      const heard = { ...nothing(), seconds, computeMs: 5 };
      heard.struck[43] = heard.sounding[43] = probability;
      return heard;
    };
    expect(finder.find(at(1, 0.4))).toEqual([]);
    expect(finder.find(at(2, 0.75))).toEqual([{ key: 64, seconds: 2, certainty: 0.75 }]);
    expect(finder.find(at(3, 0.9))).toEqual([]);
    expect(finder.find(at(4, 0))).toEqual([]);
    expect(finder.find(at(5, 0.75))).toHaveLength(1);
    expect(soundingKeys(at(6, 0.75))).toEqual([64]);
  });

  it("names the keys", () => {
    expect([21, 60, 66, 108].map(keyName)).toEqual(["A0", "C4", "F♯4", "C8"]);
  });
});
