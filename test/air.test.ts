// Who has the turn, the tick and the visible beat, all without a browser: a made-up AudioContext, of which the test moves the time.

import { describe, expect, it } from "vitest";
import { beatPictureAt, hopAt } from "../src/game/beatpicture.ts";
import type { ClapFeatures } from "../src/hearing/clapfeatures.ts";
import { ClapFinder } from "../src/hearing/clapfinder.ts";
import type { Span } from "../src/hearing/deaf.ts";
import { Evidence, type Tick } from "../src/hearing/evidence.ts";
import { KEY_COUNT, LOWEST_KEY } from "../src/hearing/keys.ts";
import { HIGHEST_PLAYED, type Played } from "../src/input/played.ts";
import { InTime } from "../src/judge/intime.ts";
import { Judge } from "../src/judge/judge.ts";
import { type Passage, passageOfKeys } from "../src/judge/passage.ts";
import type { News } from "../src/judge/try.ts";
import { Air, RINGS, type SoundClock, UNKNOWN } from "../src/sound/air.ts";
import { TICK_HZ, TICK_KEY, tickSamples } from "../src/sound/tick.ts";
import { AHEAD } from "../src/sound/ticker.ts";
import { rhythm } from "./game.ts";

const FRAME = 1 / 60;

/** A page which looks 60 times a second, and all ticks which it asked for. */
function setUp(told: Partial<SoundClock> = {}) {
  const clock = { currentTime: 0, state: "running" as AudioContextState, outputLatency: 0.02, ...told };
  const asked: { seconds: number; kind: string; takenBackAt?: number }[] = [];
  const ticks: Tick[] = [];
  let spans: readonly Span[] = [];
  const hearing: { tick?: number } = {};
  const air = new Air(
    clock,
    (seconds, kind) => {
      expect(seconds).toBeGreaterThan(clock.currentTime);
      const one: (typeof asked)[number] = { seconds, kind };
      asked.push(one);
      return () => (one.takenBackAt = clock.currentTime);
    },
    { onDeaf: (told) => (spans = told), onTick: (tick) => ticks.push(tick), onTicking: (hertz) => (hearing.tick = hertz) },
  );
  const news: News[] = [];
  const judge = new Judge((one) => {
    news.push(one);
    air.hear(one);
  });
  let sent = 0;
  return {
    clock, air, judge, news, asked, ticks, hearing,
    get spans() {
      return spans;
    },
    /** Those which were heard, or still will be. */
    sounding: () => asked.filter(({ takenBackAt }) => takenBackAt === undefined).map(({ seconds }) => Number(seconds.toFixed(3))),
    /** `delay`: so much later the microphone hears our ticks. */
    run(until: number, { step = FRAME, delay = undefined as number | undefined, hides = (_: number): boolean => false } = {}) {
      while (clock.currentTime < until - 1e-9) {
        clock.currentTime = Math.min(until, clock.currentTime + step);
        if (delay !== undefined) {
          for (; sent < asked.length && asked[sent].seconds + delay + 0.06 <= clock.currentTime; sent++) {
            if (asked[sent].takenBackAt === undefined && !hides(sent)) air.addOnset({ range: "keys", seconds: asked[sent].seconds + delay + 0.002 * ((sent % 3) - 1) });
          }
        }
        judge.setTime(clock.currentTime);
        air.update();
      }
    },
  };
}

/** At 60 beats a minute, the eighths would be counted, too. Without them, each beat is one second and one tick. */
const plain = (passage: Passage): Passage => ({ ...passage, partsPerBeat: 1 as unknown as 2 });
const beats = (count: number) => plain(rhythm(...Array.from({ length: count }, () => 1)));
/** Four tones at 60 beats a minute, after a count-in of four. */
const song = (waits = false) => new InTime(plain(passageOfKeys(60, 62, 64, 65)), { tempo: 60, waits });
const press = (what: number, seconds: number): Played => ({ what, seconds, certainty: 1, source: "computer keys" });

describe("the tick", () => {
  it("comes on each beat of the count-in and of the music, planned ahead", () => {
    const { judge, run, asked, sounding, ticks, air } = setUp();
    judge.begin(song(), 1);
    for (const [i, key] of [60, 62, 64, 65].entries()) judge.add(press(key, 5 + i));
    run(1.5);
    expect(asked.map(({ seconds }) => seconds)).toEqual([1]);
    run(9);
    expect(sounding().slice(0, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(asked[0].kind).toBe("bar");
    expect(asked[1].kind).toBe("beat");
    // The recognition is told when they are heard.
    expect(ticks[0]).toEqual({ seconds: 1 + air.delay, key: TICK_KEY });
  });

  it("can be switched off, and the beat is still seen", () => {
    const { judge, run, asked, air, clock, hearing } = setUp();
    air.update();
    expect(hearing.tick).toBe(TICK_HZ);
    air.ticks = false;
    judge.begin(new InTime(beats(4), { tempo: 60 }), 1);
    run(3.5);
    expect(asked).toEqual([]);
    expect(hearing.tick).toBeUndefined();
    expect(beatPictureAt(air.pulse, air.audible(clock.currentTime))).toMatchObject({ place: 2, says: 3 });
  });

  it("is taken back when the beat waits, and goes on from the late tone", () => {
    const { judge, run, sounding, news, asked } = setUp();
    judge.begin(song(true), 1);
    judge.add(press(60, 5));
    run(7.9);
    expect(news.some(({ what }) => what === "wait")).toBe(true);
    // The one at 6 is that of the late tone itself; that at 7 would already be too much.
    expect(sounding()).toEqual([1, 2, 3, 4, 5, 6]);
    judge.add(press(62, 8));
    run(8.5);
    judge.add(press(64, 9));
    run(9.2);
    expect(sounding().slice(6)).toEqual([9]);
    expect(asked.every(({ takenBackAt, seconds }) => takenBackAt === undefined || takenBackAt < seconds)).toBe(true);
  });

  it("which is already planned is taken back at the news itself, not at the next picture", () => {
    const { judge, run, asked, air, clock } = setUp();
    judge.begin(song(), 1);
    run(2 - AHEAD / 2);
    expect(asked).toHaveLength(2);
    judge.stop();
    expect(asked[1].takenBackAt).toBe(clock.currentTime);
    run(6);
    expect(asked).toHaveLength(2);
    expect(air.pulse.shownAt(6)).toBeUndefined();
  });

  it("leaves nothing behind when it is paused, and comes back", () => {
    const { judge, run, asked, sounding, air } = setUp();
    judge.begin(new InTime(beats(8), { tempo: 60 }), 1);
    run(1.9);
    air.pause();
    expect(asked.at(-1)!.takenBackAt).toBeDefined();
    run(4.5);
    expect(sounding()).toEqual([1]);
    air.resume();
    run(5.5);
    expect(sounding()).toEqual([1, 5]);
  });

  it("does not come in a heap after the page was in the background", () => {
    const { judge, run, sounding } = setUp();
    judge.begin(new InTime(beats(8), { tempo: 60 }), 1);
    run(1.9);
    // The timers stood still, but not the sound: only what was planned before is heard.
    run(6.5, { step: 4.6 });
    run(7.5);
    expect(sounding()).toEqual([1, 2, 7]);
  });

  it("does not wait in a sound which the browser holds, as during a call", () => {
    const { judge, run, sounding, clock, air } = setUp();
    judge.begin(new InTime(beats(4), { tempo: 60 }), 1);
    run(1.9);
    clock.state = "suspended";
    air.update();
    expect(sounding()).toEqual([1]);
  });

  it("is short, starts and ends softly, and lies above the keys of the songs", () => {
    const samples = tickSamples(48000);
    expect(samples.length / 48000).toBeCloseTo(0.04, 3);
    expect(Math.abs(samples[1])).toBeLessThan(0.001);
    expect(Math.abs(samples.at(-1)!)).toBeLessThan(0.001);
    expect(Math.max(...samples)).toBeGreaterThan(0.95);
    const pitch = 69 + 12 * Math.log2(TICK_HZ / 440);
    expect(Math.abs(TICK_KEY - pitch)).toBeLessThan(1);
    // `Evidence` minds one key on each side.
    expect(TICK_KEY - 1).toBeGreaterThan(HIGHEST_PLAYED);
  });
});

describe("how late the game hears itself", () => {
  const long = () => new InTime(rhythm(...Array.from({ length: 16 }, () => 1)), { tempo: 80 });

  it.each([0.01, 0.12, 0.35, 0.5])("is learned from our own ticks within the count-in: %d s", (delay) => {
    const { judge, run, air, ticks } = setUp();
    judge.begin(long(), 1);
    // The fourth tick comes after 2.25 s, the first note after 3 s.
    run(1 + 2.25 + delay + 0.4, { delay });
    expect(air.measuredDelay).toBeCloseTo(delay, 2);
    run(8, { delay });
    expect(ticks.at(-1)!.seconds % 0.75).toBeCloseTo((1 + delay) % 0.75, 2);
  });

  it("is not that to the next tick, also when more than a tick lies between", () => {
    const { judge, run, air } = setUp();
    judge.begin(new InTime(rhythm(...Array.from({ length: 16 }, () => 1)), { tempo: 70 }), 1);
    // Below 80, the eighths tick as well: every 0.43 s.
    run(12, { delay: 0.55 });
    expect(air.measuredDelay).toBeCloseTo(0.55, 2);
  });

  it("stays when the notes of the child hide some ticks, and follows other loudspeakers", () => {
    const { judge, run, air } = setUp();
    judge.begin(new InTime(rhythm(...Array.from({ length: 32 }, () => 1)), { tempo: 80 }), 1);
    run(6, { delay: 0.1 });
    run(12, { delay: 0.1, hides: (i) => i % 2 === 0 });
    expect(air.measuredDelay).toBeCloseTo(0.1, 2);
    run(24, { delay: 0.28 });
    expect(air.measuredDelay).toBeCloseTo(0.28, 2);
  });

  it("is not learned from somebody who talks or plays", () => {
    const { judge, run, air } = setUp();
    judge.begin(long(), 1);
    for (let i = 0; i < 60; i++) air.addOnset({ range: "keys", seconds: 1 + 0.21 * i + 0.05 * Math.sin(7 * i * i) });
    run(13);
    expect(air.measuredDelay).toBeUndefined();
  });

  it("corrects what the browser says of the loudspeaker, for the picture", () => {
    const { judge, run, air } = setUp({ outputLatency: 0.02 });
    expect(air.output).toBe(0.02);
    judge.begin(long(), 1);
    run(6, { delay: 0.06 });
    expect(air.output).toBe(0.02);
    const bluetooth = setUp({ outputLatency: 0.02 });
    bluetooth.judge.begin(long(), 1);
    bluetooth.run(6, { delay: 0.3 });
    expect(bluetooth.air.output).toBeCloseTo(0.3 - UNKNOWN, 2);
  });

  it.each([[{ outputLatency: 0, baseLatency: 0.01 }, 0.01], [{ outputLatency: undefined, baseLatency: undefined }, 0], [{ outputLatency: NaN, baseLatency: 0.03 }, 0.03], [{ outputLatency: 70, baseLatency: -1 }, 0]])("does without a number of the browser, or with a wrong one: %o", (told, output) => {
    expect(setUp(told as Partial<SoundClock>).air.output).toBe(output);
  });
});

describe("the turns", () => {
  it("close the ear while the game sounds, and until its sound was heard", () => {
    const game = setUp({ outputLatency: 0.05 });
    game.air.add({ start: 1, end: 3 });
    expect(game.spans).toHaveLength(1);
    expect(game.spans[0].until).toBeCloseTo(3 + 0.05 + UNKNOWN + RINGS, 5);
    expect(game.spans[0].from).toBeLessThan(1);
    expect(game.air.isSounding).toBe(true);
    // The keys of the computer do not mind the microphone.
    expect(game.air.quietAt).toBeCloseTo(3.05, 5);
    game.run(3.06);
    expect(game.air.isSounding).toBe(false);
    // What was heard then may still be told of.
    expect(game.spans).toHaveLength(1);
    game.run(9);
    expect(game.spans).toEqual([]);
  });

  it("end sooner if the game is stopped, and if we know how late it hears itself", () => {
    const game = setUp();
    const playing = { start: 1, end: 30 };
    game.air.add(playing);
    game.judge.begin(new InTime(rhythm(1, 1, 1, 1, 1, 1, 1, 1), { tempo: 80 }), 1);
    game.run(6, { delay: 0.08 });
    playing.end = 6;
    game.air.update();
    expect(game.spans[0].until).toBeCloseTo(6 + 0.08 + RINGS, 2);
  });

  it("do not begin with the ticks: a child who strikes with the first beat is heard", () => {
    const game = setUp();
    game.judge.begin(song(), 1);
    game.run(6, { delay: 0.1 });
    expect(game.spans).toEqual([]);
  });

  /** Two tones, told of by the network 0.3 s after they were struck. */
  function hear(deaf: readonly Span[], ...strikes: number[]) {
    const played: number[] = [];
    const unclear: number[] = [];
    const evidence = new Evidence({ onPlayed: ({ seconds }) => played.push(seconds), onUnclear: (seconds) => unclear.push(seconds), onComplete() {} });
    evidence.setDeaf(deaf);
    for (const seconds of [...strikes, 0.5]) evidence.addOnset({ range: "keys", seconds, strength: 8 });
    for (let step = 0; step < 80; step++) {
      const struck = new Float32Array(KEY_COUNT);
      const sounding = new Float32Array(KEY_COUNT).fill(1);
      strikes.forEach((at, i) => {
        if (step === Math.round(at / 0.032)) struck[60 + 5 * i - LOWEST_KEY] = 0.95;
      });
      evidence.add({ seconds: step * 0.032, struck, sounding, computeMs: 0 });
    }
    return { played, unclear };
  }

  it("go by when a key was struck, not by when we hear of it", () => {
    expect(hear([], 1, 1.5)).toEqual({ played: [1, 1.5], unclear: [0.5] });
    expect(hear([{ from: 0, until: 1.45 }], 1, 1.5)).toEqual({ played: [1.5], unclear: [] });
  });

  it("hide a knock of the woodpecker from the claps, which then swallows no clap either", () => {
    const heard: number[] = [];
    const finder = new ClapFinder(({ seconds }) => heard.push(seconds));
    const features = { jump: 20, early: 0.4, fade: -10, middle: 0.8, brightness: 1, peak: 5, pitch: 0.2, before: -30, brightBefore: -30, after: -20, level: -30, highest: 0.3 } as ClapFeatures;
    finder.setDeaf([{ from: 0, until: 1 }]);
    finder.add(features, { strength: 15, seconds: 0.98 });
    finder.add(features, { strength: 15, seconds: 1.03 });
    expect(heard).toEqual([1.03]);
  });
});

describe("the visible beat", () => {
  it("follows what is heard, not what is planned", () => {
    const { judge, run, air, clock } = setUp({ outputLatency: 0.2 });
    judge.begin(new InTime(beats(4), { tempo: 60 }), 1);
    run(3.1);
    expect(beatPictureAt(air.pulse, air.audible(clock.currentTime))).toMatchObject({ place: 1, says: 2 });
    run(3.21);
    expect(beatPictureAt(air.pulse, air.audible(clock.currentTime))).toMatchObject({ place: 2, says: 3, places: 4, isWaiting: false });
  });

  it("stands at a note which is late", () => {
    const { judge, run, air, clock } = setUp();
    judge.begin(song(true), 1);
    judge.add(press(60, 5));
    run(7.5);
    expect(beatPictureAt(air.pulse, air.audible(clock.currentTime))).toMatchObject({ place: 1, part: 0, isWaiting: true });
  });

  it("has a place for each eighth when it is slow", () => {
    const { judge, air } = setUp();
    judge.begin(new InTime(rhythm(1, 1, 1, 1), { tempo: 60 }), 0);
    expect(beatPictureAt(air.pulse, 1.6)).toMatchObject({ places: 8, parts: 2, place: 3, says: "and" });
    expect(beatPictureAt(air.pulse, 3.5)).toMatchObject({ place: 7, says: "and" });
    expect(beatPictureAt(air.pulse, 4)).toMatchObject({ place: 0, says: 1 });
  });

  it("lands on the beat, and does not move for who asked for less motion", () => {
    expect(hopAt(0, false)).toEqual({ gone: 0, height: 0 });
    expect(hopAt(0.999, false).gone).toBeGreaterThan(0.99);
    expect(hopAt(0.999, false).height).toBeLessThan(0.01);
    for (const part of [0, 0.5, 0.999]) expect(hopAt(part, true)).toEqual({ gone: 0, height: 0 });
  });
});
