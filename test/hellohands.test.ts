import { describe, expect, it } from "vitest";
import type { ClapFeatures } from "../src/hearing/clapfeatures.ts";
import { ClapListener } from "../src/hearing/clapfeatures.ts";
import { ClapFinder, SOFTER, type SoundHeard } from "../src/hearing/clapfinder.ts";
import { CLAPS_STORAGE_KEY, forgetClaps, loadClaps, saveClaps, SITTING } from "../src/hearing/clapstore.ts";
import { ClapLevelFollower, type HandsProblem, HelloHands, type HelloHandsState } from "../src/hearing/hellohands.ts";
import { OnsetDetector } from "../src/hearing/onsets.ts";
import { addClap, addNoise, addVoice, randomNumbers, silence } from "./sounds.ts";

const USUAL: ClapFeatures = {
  jump: 20, early: 0.6, fade: -12, middle: 0.6, brightness: 0.5, peak: 7, pitch: 0.2, before: -30, after: -20, brightBefore: -30, level: -25, highest: 0.3,
};
const clap = (seconds: number, features: Partial<ClapFeatures> = {}): SoundHeard => ({
  what: "clap", seconds, certainty: 0.9, tooSoft: false, features: { ...USUAL, ...features },
});
const word = (seconds: number, level = -25): SoundHeard => ({ ...clap(seconds, { level }), what: "something else", certainty: 0.05 });
const softClap = (seconds: number, level = -45): SoundHeard => ({ ...clap(seconds, { level }), what: "something else", certainty: 0.01, tooSoft: true });

/** Four claps from `start` on, of these levels. */
const four = (start: number, levels = [-25, -25, -25, -25], features: Partial<ClapFeatures> = {}) =>
  levels.map((level, i) => clap(start + 0.5 * i, { ...features, level }));

/** A new one, which knows that it is 0 s now. */
function begin(): HelloHands {
  const hello = new HelloHands();
  hello.setHeardUntil(0);
  return hello;
}
function addAll(hello: HelloHands, sounds: SoundHeard[]): HelloHandsState {
  for (const sound of sounds) hello.add(sound);
  return hello.state;
}

describe("HelloHands", () => {
  it("takes the median of four claps, and tells how many it has", () => {
    const hello = begin();
    const [first, second, ...rest] = four(1, [-20, -24, -26, -33]);
    expect(hello.add(first)).toEqual({ state: "asking", claps: 1 });
    expect(hello.add(second)).toEqual({ state: "asking", claps: 2 });
    expect(addAll(hello, rest)).toEqual({ state: "done", level: { level: -25 } });
    expect(hello.add(clap(4, { level: -60 }))).toMatchObject({ level: { level: -25 } });
  });

  it("finds the claps also when an old level would hide them", () => {
    expect(addAll(begin(), [1, 1.5, 2, 2.5].map((at) => softClap(at)))).toMatchObject({ state: "done", level: { level: -45 } });
  });

  it("does not count the echo of a clap which is not accepted", () => {
    expect(addAll(begin(), [softClap(1), softClap(1.05), softClap(2), softClap(2.05)])).toMatchObject({ claps: 2 });
  });

  it.each<[HandsProblem, SoundHeard[]]>([
    ["uneven", four(1, [-20, -22, -24, -40])],
    ["soft", four(1, undefined, { before: -6 })],
    ["loud", four(1, undefined, { highest: 1 })],
    // Somebody talks, and some consonants sound like claps.
    ["other", [clap(1), word(1.2), clap(2), word(2.3), clap(3), clap(4)]],
  ])("asks again when the claps are %s", (again, sounds) => {
    const hello = begin();
    expect(addAll(hello, sounds)).toEqual({ state: "asking", claps: 0, again });
    expect(addAll(hello, four(6))).toMatchObject({ state: "done" });
  });

  it("does not mind what is much softer than the claps, or came before them", () => {
    expect(addAll(begin(), [word(0.5), clap(1), word(1.2, -40), clap(1.5), clap(2), clap(2.5)])).toMatchObject({ state: "done" });
  });

  it("does not put claps together which are far apart", () => {
    const hello = begin();
    expect(addAll(hello, [1, 3.5, 6].map((at) => clap(at)))).toEqual({ state: "asking", claps: 1 });
    expect(hello.setHeardUntil(8.1)).toEqual({ state: "asking", claps: 0 });
  });

  it("is content with three, as one may have been missed, but not with two", () => {
    const hello = begin();
    addAll(hello, four(1).slice(0, 2));
    expect(hello.setHeardUntil(3.6)).toEqual({ state: "asking", claps: 0, again: "few" });
    expect(addAll(hello, four(4).slice(0, 3))).toMatchObject({ state: "asking", claps: 3 });
    expect(hello.setHeardUntil(7.1)).toEqual({ state: "done", level: { level: -25 } });
  });

  it("ignores what was heard before it asked", () => {
    const hello = new HelloHands();
    hello.setHeardUntil(10);
    expect(addAll(hello, four(8))).toEqual({ state: "asking", claps: 0 });
  });

  it.each<[HandsProblem, (at: number) => SoundHeard[]]>([
    ["nothing", () => []],
    ["few", (at) => [clap(at)]],
    ["other", (at) => [word(at), clap(at + 3), word(at + 5)]],
    ["uneven", (at) => four(at, [-20, -20, -40, -40])],
  ])("goes on without a level after three times %s", (problem, sounds) => {
    const hello = begin();
    let asked = 0;
    for (let now = 0; now < 60 && hello.state.state === "asking"; now += 0.1) {
      // Always one second after it was asked.
      if (Math.abs((now % 10) - 1) < 0.05) addAll(hello, sounds(now));
      const before = hello.state;
      hello.setHeardUntil(now);
      if (hello.state !== before) asked = now;
    }
    expect(hello.state).toEqual({ state: "failed", problem });
    expect(asked).toBeLessThan(31);
  });

  it("does not interrupt four claps because the time is over", () => {
    const hello = begin();
    const [first, ...rest] = four(9.8);
    hello.add(first);
    expect(hello.setHeardUntil(10.1)).toEqual({ state: "asking", claps: 1 });
    expect(addAll(hello, rest)).toMatchObject({ state: "done" });
  });

  it.each<["loud" | "soft", Partial<ClapFeatures>]>([["loud", { highest: 1 }], ["soft", { before: -8 }]])("takes claps which are always too %s, but says so", (but, features) => {
    const hello = begin();
    for (const at of [1, 4]) expect(addAll(hello, four(at, undefined, features))).toMatchObject({ again: but });
    expect(addAll(hello, four(7, undefined, features))).toEqual({ state: "done", level: { level: -25, but } });
  });
});

describe("ClapLevelFollower", () => {
  const follow = (sounds: SoundHeard[]) => {
    const follower = new ClapLevelFollower();
    return sounds.map((sound) => follower.add(sound)).filter((level) => level !== undefined);
  };

  it("lowers the level after four claps which were too soft, also while somebody talks", () => {
    const sounds = [1, 2, 3, 4].flatMap((at) => [softClap(at, -40 - at), word(at + 0.5)]);
    expect(follow(sounds)).toEqual([{ level: -42.5 }]);
  });

  it("lowers it also when some of the claps still count", () => {
    expect(follow([1, 2, 3, 4].flatMap((at) => [softClap(at), clap(at + 0.5)]))).toEqual([{ level: -45 }]);
  });

  it("leaves it when nearly all claps count, or the soft ones are rare", () => {
    expect(follow([1, 2, 3, 4].flatMap((at) => [0, 0.15, 0.3, 0.45, 0.6].map((later) => clap(at + later)).concat(softClap(at + 0.8))))).toEqual([]);
    // A voice, of which now and then a consonant sounds like a clap.
    const words = [0.15, 0.3, 0.45, 0.6, 0.75];
    expect(follow([1, 2, 3, 4, 5, 6].flatMap((at) => [softClap(at), ...words.map((later) => word(at + later, -45))]))).toEqual([]);
    expect(follow([0, 8, 16, 24, 32, 40].map((at) => softClap(at)))).toEqual([]);
  });
});

// NOTE: Computed sounds, which only show that the parts fit together, see docs/CLAPS.md.
describe("all together", { timeout: 60_000 }, () => {
  const RATE = 48000;
  /** All that the finder tells; the peaks are of the claps, one each half a second. */
  function heard(peaks: number[], level?: number): SoundHeard[] {
    const sound = silence(1.2 + 0.5 * peaks.length, RATE);
    peaks.forEach((peak, i) => addClap(sound, RATE, 0.6 + 0.5 * i, peak, randomNumbers(i + 1)));
    addVoice(sound, RATE, 0.7, 1, 0.07 * Math.min(...peaks));
    addNoise(sound, 0.0001, randomNumbers(20));
    const found: SoundHeard[] = [];
    const finder = new ClapFinder((one) => found.push(one));
    finder.setLevel(level === undefined ? undefined : { level });
    const detector = new OnsetDetector(RATE, (onset) => {
      if (onset.range === "claps") claps.addOnset(onset);
    });
    const claps = new ClapListener(RATE, detector.sound, (features, onset) => finder.add(features, onset));
    for (let at = 0; at < sound.length; at += 512) {
      detector.add(sound.subarray(at, at + 512), at);
      claps.update();
    }
    return found;
  }

  it("measures four claps, and lets softer ones count after a while", () => {
    const state = addAll(begin(), heard([0.3, 0.25, 0.35, 0.3]));
    expect(state.state).toBe("done");
    const { level } = (state as Extract<HelloHandsState, { state: "done" }>).level;

    const soft = Array.from({ length: 5 }, () => 0.3 * 10 ** (-(SOFTER + 12) / 20));
    const ignored = heard(soft, level);
    expect(ignored.map(({ what, tooSoft }) => [what, tooSoft])).toEqual(soft.map(() => ["something else", true]));
    const follower = new ClapLevelFollower();
    const lower = ignored.map((sound) => follower.add(sound)).find((one) => one !== undefined);
    expect(heard(soft, lower!.level).map(({ what }) => what)).toEqual(soft.map(() => "clap"));
  });
});

describe("keeping it for one sitting", () => {
  const whose = { child: "1", microphone: "built-in" };
  const now = 1.8e12;
  function memory(content?: string) {
    const items = new Map<string, string>(content === undefined ? [] : [[CLAPS_STORAGE_KEY, content]]);
    return {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
      removeItem: (key: string) => void items.delete(key),
    };
  }

  it("gives it back until it is forgotten or two hours have passed, to the same child and microphone", () => {
    const storage = memory();
    const claps = { level: -27.5, measuredAt: now };
    expect(saveClaps(storage, whose, claps)).toBe(true);
    expect(loadClaps(storage, whose, now + SITTING)).toEqual(claps);
    expect(loadClaps(storage, whose, now + SITTING + 1)).toBeUndefined();
    expect(loadClaps(storage, whose, now - 1)).toBeUndefined();
    expect(loadClaps(storage, { ...whose, child: "2" }, now)).toBeUndefined();
    expect(loadClaps(storage, { ...whose, microphone: "headset" }, now)).toBeUndefined();
    forgetClaps(storage, whose.child, now);
    expect(loadClaps(storage, whose, now)).toBeUndefined();
  });

  it("keeps those of two children who take turns apart", () => {
    const storage = memory();
    const other = { ...whose, child: "2" };
    const claps = { level: -27.5, measuredAt: now };
    saveClaps(storage, whose, claps, now);
    saveClaps(storage, other, { level: -40, measuredAt: now + 1000 }, now + 1000);
    expect(loadClaps(storage, whose, now + 2000)).toEqual(claps);
    expect(loadClaps(storage, other, now + 2000)?.level).toBe(-40);
    saveClaps(storage, whose, { level: -20, measuredAt: now + 3000 }, now + 3000);
    expect([whose, other].map((one) => loadClaps(storage, one, now + 4000)?.level)).toEqual([-20, -40]);
    forgetClaps(storage, "2", now + 4000);
    expect([whose, other].map((one) => loadClaps(storage, one, now + 5000)?.level)).toEqual([-20, undefined]);
  });

  // As before there were several children.
  const good = { version: 1, ...whose, level: -27, measuredAt: now };
  it.each(["", "{", "null", "7", "[]", '{"version":1}', ...[{ version: 3 }, { level: "-27" }, { level: 5 }, { level: -400 }, { measuredAt: null }].map((bad) => JSON.stringify({ ...good, ...bad }))])(
    "knows no level when it finds %j",
    (content) => {
      expect(loadClaps(memory(JSON.stringify(good)), whose, now)).toBeDefined();
      expect(loadClaps(memory(content), whose, now)).toBeUndefined();
    },
  );

  it("works without a storage, or with a broken one", () => {
    const no = () => {
      throw new Error("no");
    };
    for (const storage of [undefined, { getItem: no, setItem: no, removeItem: no }]) {
      expect(loadClaps(storage, whose, now)).toBeUndefined();
      expect(saveClaps(storage, whose, { level: -27, measuredAt: now })).toBe(false);
      expect(() => forgetClaps(storage, whose.child)).not.toThrow();
    }
  });
});
