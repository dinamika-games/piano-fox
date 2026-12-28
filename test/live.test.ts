// What the live view shows, without a browser.

import { describe, expect, it } from "vitest";
import { KEY_COUNT, LOWEST_KEY } from "../src/hearing/keys.ts";
import { Level } from "../src/hearing/level.ts";
import type { KeysHeard } from "../src/hearing/listener.ts";
import { LoadMeter } from "../src/hearing/load.ts";
import { StrikeTimes } from "../src/hearing/striketimes.ts";
import { HeardLog, REMEMBERED_TONES } from "../src/live/heard.ts";
import { CLIPPING_SHOWN, NO_SOUND_AFTER, type SoundState, SoundWatch } from "../src/live/sound.ts";

const STEP = 0.032;

describe("Level", () => {
  it("counts the samples at the limit, also negative ones, since the last call", () => {
    const level = new Level();
    level.add(Float32Array.of(0.5, 1, -1, -0.98, 0.9));
    expect(level.take().clipped).toBe(3);
    expect(level.take()).toEqual({ level: -Infinity, clipped: 0 });
  });
});

describe("SoundWatch", () => {
  /** The state after each report, one each 0.1 s from `from` on. */
  function watch(watcher: SoundWatch, from: number, seconds: number, level: number, clipped = 0): SoundState[] {
    const count = Math.round(seconds * 10);
    return Array.from({ length: count }, (_, i) => watcher.add({ seconds: from + i / 10, level, clipped }));
  }

  it.each([-Infinity, -90.3])("notices a microphone which sends only %d dB, but not at once", (level) => {
    const states = watch(new SoundWatch(), 5, NO_SOUND_AFTER + 1, level);
    expect(states[0]).toBe("fine");
    expect(states.indexOf("no sound") / 10).toBeCloseTo(NO_SOUND_AFTER, 0);
    expect(states.at(-1)).toBe("no sound");
  });

  it("takes a quiet room for sound, and notices at once when the sound is back", () => {
    const watcher = new SoundWatch();
    expect(new Set(watch(watcher, 0, 20, -75))).toEqual(new Set(["fine"]));
    expect(watch(watcher, 20, 5, -Infinity).at(-1)).toBe("no sound");
    expect(watch(watcher, 25, 0.1, -75)).toEqual(["fine"]);
  });

  it("keeps the warning for a while when it is too loud", () => {
    const watcher = new SoundWatch();
    expect(watch(watcher, 0, 1, -20, 2)).not.toContain("too loud");
    expect(watcher.add({ seconds: 1, level: -3, clipped: 40 })).toBe("too loud");
    const after = watch(watcher, 1.1, CLIPPING_SHOWN + 1, -20);
    expect(after[0]).toBe("too loud");
    expect(after.at(-1)).toBe("fine");
  });
});

describe("HeardLog", () => {
  const key = (key: number, seconds: number, certainty = 0.9) => ({ key, seconds, certainty });

  it("shows the newest first, and keys struck together as one, from the lowest on", () => {
    const log = new HeardLog();
    log.addKey(key(60, 1), 1.3);
    log.addKey(key(67, 2), 2.3);
    log.addKey(key(64, 2.03, 0.6), 2.3);
    expect(log.tones.map(({ keys }) => keys.map(({ key }) => key))).toEqual([[64, 67], [60]]);
    expect(log.tones[0].certainty).toBe(0.6);
  });

  it("shows the same key again as a new tone", () => {
    const log = new HeardLog();
    log.addKey(key(60, 1), 1.3);
    log.addKey(key(60, 1.09), 1.4);
    expect(log.tones).toHaveLength(2);
  });

  it("counts all claps, but remembers only the last ones", () => {
    const log = new HeardLog();
    for (let i = 0; i < 20; i++) log.addClap({ seconds: i, certainty: 0.8 }, i + 0.15);
    expect(log.claps).toBe(20);
    expect(log.tones).toHaveLength(REMEMBERED_TONES);
    expect(log.tones[0]).toEqual({ seconds: 19, keys: [], certainty: 0.8 });
  });

  it("tells the last delay and the usual one, which a single late answer hardly moves", () => {
    const log = new HeardLog();
    expect(log.delay).toBeUndefined();
    for (let i = 0; i < 9; i++) log.addClap({ seconds: i, certainty: 1 }, i + 0.2);
    log.addClap({ seconds: 9, certainty: 1 }, 11);
    expect(log.delay?.last).toBeCloseTo(2);
    expect(log.delay?.median).toBeCloseTo(0.2);
  });
});

describe("LoadMeter", () => {
  /** Listens for so long, with a report after each three steps as from the worker. */
  function listen(
    meter: LoadMeter,
    { from = 0, seconds, computeMs, otherMs = 1, lost = 0, late = 0.05 }: {
      from?: number;
      seconds: number;
      computeMs: ((step: number) => number) | undefined;
      otherMs?: number;
      lost?: number;
      late?: number;
    },
  ) {
    for (let step = 1; step * STEP <= seconds; step++) {
      const at = from + step * STEP;
      if (step % 3 === 0) meter.addReport({ seconds: at, lostSeconds: lost, computeMs: otherMs }, at + late);
      if (computeMs !== undefined) meter.addHeard({ seconds: at - 0.16, computeMs: computeMs(step) });
    }
    return meter.read();
  }

  it("adds the rest to the time of the network", () => {
    const load = listen(new LoadMeter(), { seconds: 12, computeMs: () => 10, otherMs: 2 });
    expect(load).toMatchObject({ state: "keeps up", over: 0, lostSeconds: 0 });
    expect(load.meanMs).toBeCloseTo(12);
    expect(load.maxMs).toBeCloseTo(12);
    expect(load.waitingSeconds).toBeCloseTo(0.05);
  });

  it("knows the time of the rest alone, as for clapping", () => {
    const load = listen(new LoadMeter(), { seconds: 12, computeMs: undefined, otherMs: 0.7 });
    expect(load).toMatchObject({ state: "keeps up" });
    expect(load.meanMs).toBeCloseTo(0.7);
  });

  it("says nothing before there is enough", () => {
    expect(new LoadMeter().read()).toMatchObject({ state: "starting", meanMs: undefined, maxMs: undefined });
    expect(listen(new LoadMeter(), { seconds: 2, computeMs: () => 10 }).state).toBe("starting");
  });

  it("allows only 5 of 100 steps above the goal", () => {
    const every = (n: number) => (step: number) => (step % n === 0 ? 28 : 10);
    const few = listen(new LoadMeter(), { seconds: 12, computeMs: every(25) });
    expect(few.state).toBe("keeps up");
    expect(few.over).toBeCloseTo(0.04, 2);
    expect(listen(new LoadMeter(), { seconds: 12, computeMs: every(10) }).state).toBe("tight");
  });

  it("notices sound which waits, and sound which was lost, for some time", () => {
    expect(listen(new LoadMeter(), { seconds: 12, computeMs: () => 10, late: 1 }).state).toBe("too slow");
    const meter = new LoadMeter();
    listen(meter, { seconds: 5, computeMs: () => 10 });
    const lost = listen(meter, { from: 5, seconds: 5, computeMs: () => 10, lost: 0.4 });
    expect(lost).toMatchObject({ state: "too slow", lostSeconds: 0.4 });
    const later = listen(meter, { from: 10, seconds: 12, computeMs: () => 10, lost: 0.4 });
    expect(later).toMatchObject({ state: "keeps up", lostSeconds: 0.4 });
  });

  it("does not count what was lost right after the start, or while the network was loaded", () => {
    const meter = new LoadMeter();
    listen(meter, { seconds: 0.9, computeMs: undefined, lost: 0.02 });
    expect(listen(meter, { from: 0.9, seconds: 9, computeMs: undefined, lost: 0.02 })).toMatchObject({ state: "keeps up", lostSeconds: 0 });
    meter.restart(15);
    // It still catches up with what waited.
    listen(meter, { from: 12, seconds: 3, computeMs: () => 30, lost: 2, late: 2 });
    const load = listen(meter, { from: 15, seconds: 5, computeMs: () => 10, lost: 2 });
    expect(load).toMatchObject({ state: "keeps up", lostSeconds: 0, over: 0 });
  });
});

describe("StrikeTimes", () => {
  const heard = (seconds: number, ...keys: number[]): KeysHeard => {
    const struck = new Float32Array(KEY_COUNT);
    for (const key of keys) struck[key - LOWEST_KEY] = 0.9;
    return { seconds, struck, sounding: struck, computeMs: 10 };
  };

  it("gives a strike the exact time of its onset, or else that of the network", () => {
    const times = new StrikeTimes();
    times.addOnset({ range: "claps", seconds: 1.005, strength: 9 });
    times.addOnset({ range: "keys", seconds: 1.01, strength: 9 });
    expect(times.add(heard(1.024, 60, 64))).toMatchObject([
      { key: 60, seconds: 1.01, exact: true },
      { key: 64, seconds: 1.01, exact: true },
    ]);
    // It is the same strike still.
    expect(times.add(heard(1.056, 60))).toEqual([]);
    expect(times.add(heard(2, 62))).toMatchObject([{ key: 62, seconds: 2, exact: false }]);
  });
});
