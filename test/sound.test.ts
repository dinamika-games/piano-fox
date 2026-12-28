// The piano of the game, without a browser: what is asked of the Web Audio API, and the
// computed tones. How it sounds in a real browser, tools/sounds/check.mjs measures.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { frequencyOfKey, measureKey, samplesNeeded } from "../src/hearing/tuning.ts";
import { readSong } from "../src/music/song.ts";
import { EXAMPLES } from "../src/notes/examples.ts";
import { computeTones } from "../src/sound/computedtones.ts";
import { GamePiano, limiterCurve } from "../src/sound/piano.ts";
import { loadPianoSound, type PianoSound } from "../src/sound/pianofile.ts";
import { LEAD, TONES } from "../src/sound/pianotones.ts";
import { HIGHEST_SOUNDED, LOWEST_SOUNDED, planStrikes, strikesOf } from "../src/sound/strike.ts";

describe("the strikes of a phrase", () => {
  it("come at the tempo, with the length of each note", () => {
    const [phrase] = readSong("a", EXAMPLES["World 1: five notes and rests"]).phrases;
    const strikes = strikesOf(phrase, 120);
    expect(strikes.slice(0, 4)).toEqual([
      { key: 64, seconds: 0, length: 0.5 },
      { key: 62, seconds: 0.5, length: 0.5 },
      { key: 60, seconds: 1, length: 1 },
      { key: 64, seconds: 2, length: 0.5 },
    ]);
    expect(() => strikesOf(phrase, 0)).toThrow(RangeError);
  });

  it("let a key go before it is struck again", () => {
    const [first, , second] = planStrikes([
      { key: 60, seconds: 0, length: 1 },
      { key: 64, seconds: 0.5, length: 1 },
      { key: 60, seconds: 1, length: 1 },
    ]);
    expect(first.length).toBeCloseTo(0.94);
    expect(second.length).toBe(1);
    // Also a very fast one still sounds.
    expect(planStrikes([{ key: 60, seconds: 0, length: 1 }, { key: 60, seconds: 0.09, length: 1 }])[0].length).toBeCloseTo(0.06);
  });

  it("are softer in a chord, so that all of it fits", () => {
    const chord = [48, 60, 64, 67].map((key, i) => ({ key, seconds: 0.01 * i, length: 1 }));
    expect(planStrikes(chord).map(({ gain }) => gain)).toEqual([0.5, 0.5, 0.5, 0.5]);
  });

  it("cannot leave the range of the songs", () => {
    for (const key of [LOWEST_SOUNDED - 1, HIGHEST_SOUNDED + 1, 60.5, NaN]) {
      expect(() => planStrikes([{ key, seconds: 0, length: 1 }])).toThrow(RangeError);
    }
    expect(() => planStrikes([{ key: 60, seconds: 0, length: 0 }])).toThrow(RangeError);
  });
});

describe("the tones", () => {
  it("lie one after the other, and are near to each key", () => {
    TONES.forEach(({ start, length }, i) => {
      if (i > 0) expect(start).toBeGreaterThan(TONES[i - 1].start + TONES[i - 1].length);
      expect(length).toBeGreaterThan(3);
    });
    for (let key = LOWEST_SOUNDED; key <= HIGHEST_SOUNDED; key++) {
      expect(Math.min(...TONES.map((tone) => Math.abs(tone.key - key)))).toBeLessThanOrEqual(3);
    }
  });

  it("are all in the file", ({ skip }) => {
    const bytes = readFileSync(fileURLToPath(new URL("../public/sounds/piano.flac", import.meta.url)));
    // Without Git LFS, there is only a pointer.
    if (bytes.length < 1000 && process.env.NEEDS_NETWORK === undefined) skip();
    // The first block of FLAC (RFC 9639, section 8.2): rate, channels, bits and number of samples.
    expect(bytes.toString("latin1", 0, 4)).toBe("fLaC");
    const rate = bytes.readUIntBE(18, 3) >> 4;
    const samples = (bytes[21] & 15) * 2 ** 32 + bytes.readUInt32BE(22);
    expect([rate, (bytes[20] >> 1) & 7]).toEqual([32000, 0]);
    const { start, length } = TONES[TONES.length - 1];
    expect(samples / rate - (start + length)).toBeGreaterThan(0);
    expect(samples / rate - (start + length)).toBeLessThan(0.05);
  });

  it("can be computed instead, in tune and at the same places", () => {
    const { samples, rate } = computeTones();
    expect(samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0)).toBeLessThan(0.6);
    for (const { key, start } of TONES) {
      const strike = Math.round((start + LEAD) * rate);
      const measured = measureKey(samples.slice(strike, strike + samplesNeeded(rate)), rate, key);
      expect(measured).toMatchObject({ key });
      expect(Math.abs((measured as { cents: number }).cents)).toBeLessThan(1);
      expect(Math.abs(samples[strike - 1])).toBe(0);
    }
  });
});

describe("the limiter", () => {
  it("leaves usual sound as it is, and keeps the rest below 1", () => {
    const curve = limiterCurve();
    const at = (value: number) => curve[Math.round(((value / 4 + 1) / 2) * (curve.length - 1))];
    for (const value of [-0.8, -0.3, 0, 0.5, 0.8]) expect(at(value)).toBeCloseTo(value, 3);
    expect(at(1)).toBeGreaterThan(at(0.9));
    expect(Math.max(...curve)).toBeLessThanOrEqual(1);
    expect(Math.min(...curve)).toBeGreaterThanOrEqual(-1);
  });
});

/** Just enough of an AudioContext to see what is asked of it. */
class FakeContext extends EventTarget {
  currentTime = 10;
  state = "running";
  outputLatency = 0;
  destination = {};
  sources: FakeSource[] = [];
  timers: FakeSource[] = [];

  createGain = () => fakeNode();
  createWaveShaper = () => fakeNode();
  createBufferSource = () => this.add(this.sources);
  createConstantSource = () => this.add(this.timers);
  private add(list: FakeSource[]) {
    const source = new FakeSource();
    list.push(source);
    return source;
  }
}
const fakeNode = () => ({
  gain: { value: 1, setValueAtTime: vi.fn(), setTargetAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
  connect: (other: unknown) => other,
  disconnect: vi.fn(),
});
class FakeSource extends EventTarget {
  playbackRate = { value: 1 };
  offset = { value: 1 };
  start = vi.fn();
  stop = vi.fn();
  connect = (other: unknown) => other;
}
function fakePiano(cents?: number) {
  const context = new FakeContext();
  const piano = new GamePiano(context as unknown as BaseAudioContext, { buffer: {} } as PianoSound, cents);
  return { context, piano };
}
const isDone = async (promise: Promise<void>) => {
  let done = false;
  void promise.then(() => (done = true));
  await new Promise((resolve) => setTimeout(resolve));
  return done;
};

describe("the piano of the game", () => {
  it("strikes at the asked moment, and later only if that is over", () => {
    const { context, piano } = fakePiano();
    const strikes = [{ key: 62, seconds: 0.5, length: 1 }];
    expect(piano.play(strikes, 12).start).toBe(12);
    const [when, from] = context.sources[0].start.mock.calls[0];
    expect(when).toBeCloseTo(12.5 - LEAD);
    expect(from).toBe(TONES.find(({ key }) => key === 62)!.start);
    expect(piano.play(strikes, 9).start).toBeCloseTo(10.03);
    expect(piano.play(strikes).start).toBeCloseTo(10.03);
  });

  it("is as flat or sharp as the child's piano", () => {
    const { context, piano } = fakePiano(-40);
    piano.play([{ key: 60, seconds: 0, length: 1 }]);
    piano.setTuning(undefined);
    piano.play([{ key: 60, seconds: 0, length: 1 }]);
    const [flat, tuned] = context.sources.map(({ playbackRate }) => playbackRate.value);
    const nearest = TONES.reduce((a, b) => (Math.abs(b.key - 60) < Math.abs(a.key - 60) ? b : a)).key;
    expect(frequencyOfKey(nearest) * tuned).toBeCloseTo(frequencyOfKey(60), 6);
    expect(1200 * Math.log2(flat / tuned)).toBeCloseTo(-40, 6);
  });

  it("is quiet only when the last tone has died away", async () => {
    const { context, piano } = fakePiano();
    const { quiet, end, silentAt } = piano.play([{ key: 60, seconds: 0, length: 1 }, { key: 64, seconds: 1, length: 1 }], 11);
    expect(end).toBe(13);
    expect(silentAt).toBeGreaterThan(13.2);
    expect(silentAt).toBeLessThan(13.7);
    expect(context.timers[0].stop).toHaveBeenLastCalledWith(silentAt);
    expect([piano.isSounding, await isDone(quiet), await isDone(piano.quiet())]).toEqual([true, false, false]);
    context.timers[0].dispatchEvent(new Event("ended"));
    await piano.quiet();
    expect([piano.isSounding, await isDone(quiet)]).toEqual([false, true]);
  });

  it("waits for the loudspeaker, which is later", async () => {
    const { context, piano } = fakePiano();
    context.outputLatency = 0.1;
    const { quiet } = piano.play([{ key: 60, seconds: 0, length: 1 }]);
    context.timers[0].dispatchEvent(new Event("ended"));
    expect(await isDone(quiet)).toBe(false);
    await quiet;
    expect(piano.isSounding).toBe(false);
  });

  it("stops all at once, also what is still to come", () => {
    const { context, piano } = fakePiano();
    piano.play([{ key: 60, seconds: 0, length: 1 }, { key: 64, seconds: 5, length: 1 }]);
    context.currentTime = 10.5;
    piano.stop();
    for (const { stop } of [...context.sources, ...context.timers]) expect(stop.mock.lastCall![0]).toBeCloseTo(10.52);
  });

  it("is quiet when the AudioContext is closed, as with the microphone", async () => {
    const { context, piano } = fakePiano();
    piano.play([{ key: 60, seconds: 0, length: 1 }]);
    context.state = "closed";
    context.dispatchEvent(new Event("statechange"));
    await piano.quiet();
    expect(piano.isSounding).toBe(false);
  });
});

describe("loading the tones", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("computes them if the file cannot be had, and tries again the next time", async () => {
    const decoded = {};
    const context = {
      createBuffer: (_: number, length: number, sampleRate: number) => ({ length, sampleRate, copyToChannel: () => {} }),
      decodeAudioData: vi.fn(async () => decoded),
    } as unknown as BaseAudioContext;
    vi.stubGlobal("document", { baseURI: "http://localhost/x/" });
    const fetched = vi.fn(async () => new Response("", { status: 404 }));
    vi.stubGlobal("fetch", fetched);
    expect((await loadPianoSound(context)).problem).toContain("404");
    fetched.mockRejectedValueOnce(new TypeError("offline"));
    expect(await loadPianoSound(context)).toMatchObject({ problem: "offline", buffer: { sampleRate: 24000 } });
    fetched.mockResolvedValue(new Response("tones"));
    expect(await loadPianoSound(context)).toEqual({ buffer: decoded });
    expect(String((fetched.mock.lastCall as unknown[])[0])).toBe("http://localhost/x/sounds/piano.flac");
    // Kept from then on.
    await loadPianoSound(context);
    expect(fetched).toHaveBeenCalledTimes(3);
  });
});
