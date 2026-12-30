import { describe, expect, it } from "vitest";
import { STEP_SIZE } from "../src/hearing/soundstream.ts";
import { describeBrowser } from "../src/speed/browser.ts";
import { type Clock, clockResolution, runAtFullSpeed, runAtLivePace, type StepTime } from "../src/speed/pace.ts";
import { type Setup, writeReport } from "../src/speed/report.ts";
import { generateSteps } from "../src/speed/sound.ts";
import { figuresOf, judge, type Measurement, minutesOf, percentile } from "../src/speed/statistics.ts";
import { fill } from "../src/developertexts.ts";

// A clock which goes on only when somebody waits or computes.
function fakeClock(lateMs = 0) {
  let time = 1000;
  const clock: Clock = {
    now: () => time,
    async waitUntil(until) {
      if (until > time) time = until + lateMs;
    },
  };
  return { clock, compute: (ms: (step: number) => number) => async (step: number) => void (time += ms(step)) };
}

async function live(durationMs: number, ms: (step: number) => number, lateMs = 0): Promise<StepTime[]> {
  const { clock, compute } = fakeClock(lateMs);
  const steps: StepTime[] = [];
  await runAtLivePace(compute(ms), clock, durationMs, (step) => steps.push(step));
  return steps;
}

const MINUTE = 60_000;
const measured = (steps: StepTime[], plannedMs: number, more: Partial<Measurement> = {}): Measurement => ({
  steps,
  plannedMs,
  threads: 1,
  ending: "done",
  ...more,
});

describe("the pace", () => {
  it("is one step each 32 ms, and late timers do not add up", async () => {
    const steps = await live(320, () => 10, 3);
    expect(steps.map(({ startMs }) => startMs)).toEqual([0, 35, 67, 99, 131, 163, 195, 227, 259, 291]);
    expect(steps[9]).toEqual({ startMs: 291, computeMs: 10, waitedMs: 3 });
  });

  it("catches up after a slow step", async () => {
    const steps = await live(200, (step) => (step === 1 ? 70 : 10));
    expect(steps.map(({ waitedMs }) => waitedMs)).toEqual([0, 0, 38, 16, 0, 0, 0]);
  });

  it("falls behind on a slow device, and still ends in time", async () => {
    const steps = await live(1000, () => 40);
    expect(steps).toHaveLength(25);
    expect(steps[24]).toEqual({ startMs: 960, computeMs: 40, waitedMs: 24 * 8 });
  });

  it("has no pauses at full speed", async () => {
    const { clock, compute } = fakeClock(5);
    expect(await runAtFullSpeed(compute((step) => step + 1), clock, 4)).toEqual({
      computeMs: [1, 2, 3, 4],
      totalMs: 10,
    });
  });

  it("finds how coarse the clock is", () => {
    let calls = 0;
    expect(clockResolution(() => Math.floor(calls++ / 7) / 8)).toBe(0.125);
  });
});

describe("the figures", () => {
  it("takes percentiles by the nearest rank", () => {
    const hundred = Array.from({ length: 100 }, (_, i) => i + 1);
    expect([50, 95, 99, 100].map((percent) => percentile(hundred, percent))).toEqual([50, 95, 99, 100]);
    expect(percentile([1, 2, 3], 50)).toBe(2);
    expect(percentile([7], 99)).toBe(7);
  });

  it("sorts by size, not as text, and counts only what is over the limits", () => {
    expect(figuresOf([100, 9, 20, 32])).toEqual({
      count: 4,
      medianMs: 20,
      p95Ms: 100,
      p99Ms: 100,
      maxMs: 100,
      overGoal: 0.5,
      overStep: 0.25,
    });
  });

  it("are for each minute, with the largest backlog", async () => {
    const slowSecond = await live(2 * MINUTE, (step) => (step === 0 ? 100 : step < 1875 ? 10 : 12));
    const [first, second, ...others] = minutesOf(measured(slowSecond, 2 * MINUTE));
    expect(others).toEqual([]);
    expect(first).toMatchObject({ minute: 1, seconds: 60, count: 1875, medianMs: 10, p95Ms: 10, maxMs: 100 });
    expect(first.largestBacklogMs).toBe(68);
    expect(first.overStep).toBeCloseTo(1 / 1875);
    expect(second).toMatchObject({ minute: 2, count: 1875, medianMs: 12, maxMs: 12, largestBacklogMs: 0 });
  });

  it("tells how much there is of a minute which was cut off", async () => {
    const steps = (await live(2 * MINUTE, () => 16)).slice(0, 2500);
    const minutes = minutesOf(measured(steps, 10 * MINUTE, { ending: "stopped" }));
    expect(minutes.map(({ seconds }) => Math.round(seconds))).toEqual([60, 20]);
  });
});

describe("the verdict", () => {
  it("is decided by the 95th percentile of the slowest full minute", async () => {
    const warm = await live(10 * MINUTE, (step) => (step >= 9 * 1875 && step % 10 === 0 ? 21 : 12));
    expect(judge(measured(warm, 10 * MINUTE))).toMatchObject({
      outcome: "missed",
      slowest: { minute: 10, p95Ms: 21 },
      minutes: 10,
      decisive: true,
    });
    const rarelySlow = await live(10 * MINUTE, (step) => (step % 25 === 0 ? 60 : 12));
    expect(judge(measured(rarelySlow, 10 * MINUTE))).toMatchObject({ outcome: "met", decisive: true });
  });

  it("does not take exactly 20 ms for below 20 ms", async () => {
    expect(judge(measured(await live(MINUTE, () => 20), MINUTE)).outcome).toBe("missed");
  });

  it("tells when live sound would have been lost", async () => {
    expect(judge(measured(await live(MINUTE, () => 40), MINUTE)).outcome).toBe("behind");
  });

  it("is only a trial when short, or with several threads", async () => {
    const steps = await live(10 * MINUTE, () => 12);
    expect(judge(measured(steps, 10 * MINUTE, { threads: 4 }))).toMatchObject({ outcome: "met", decisive: false });
    const stopped = measured(steps.slice(0, 4000), 10 * MINUTE, { ending: "stopped" });
    expect(judge(stopped)).toMatchObject({ outcome: "met", minutes: 2, decisive: false });
    expect(judge(measured(steps.slice(0, 100), 10 * MINUTE, { ending: "stopped" })).outcome).toBe("tooShort");
    expect(judge(measured([], 10 * MINUTE, { ending: "failed" })).outcome).toBe("tooShort");
  });

  it("is not valid when the page was in the background", async () => {
    const steps = await live(MINUTE, () => 12);
    expect(judge(measured(steps, MINUTE, { ending: "hidden" }))).toMatchObject({ outcome: "invalid", decisive: false });
  });
});

describe("the result as text", () => {
  const setup: Setup = {
    processorThreads: 8,
    browser: "Chrome 140; Android 15; SM-A155F",
    modelName: "network/piano.onnx",
    modelBytes: 54820859,
    modelHash: "8cf7a7d701d89c5a3a9a7a93d44adca0b2f125ce7bed0d80a452fd819931609f",
    runtimeVersion: "1.31.1",
    clockMs: 0.1,
  };

  it("has the verdict, the device and each minute, and leaves nothing to fill in", async () => {
    const text = writeReport(measured(await live(2 * MINUTE, () => 12), 2 * MINUTE), setup, {
      computeMs: [8, 9, 10],
      totalMs: 27,
    });
    expect(text).toContain("goal of 20 ms is met");
    expect(text).toContain("12.0 ms in minute 1. It has to be below 20 ms");
    expect(text).toContain("Only a trial (full minutes: 2, threads: 1)");
    expect(text).toContain("SM-A155F\nProcessor threads: 8, used: 1\nNetwork: network/piano.onnx, 54820859 bytes, SHA-256 8cf7a7d701d8…");
    expect(text).toContain("Full speed, 3 steps: mean 9.0, median 9.0");
    expect(text).toContain("Minute 2: median 12.0, 95% 12.0, 99% 12.0, max 12.0 ms; over 20 ms 0.0%");
    expect(text).not.toMatch(/[{}]|undefined|NaN/);
  });

  it("fills in what it knows", () => {
    expect(fill("{a} of {b}, {c}", { a: 0, b: "ten" })).toBe("0 of ten, {c}");
  });

  it("names the phone where the browser tells it", async () => {
    const values = {
      model: "SM-A155F",
      platform: "Android",
      platformVersion: "15.0.0",
      fullVersionList: [
        { brand: "Not;A=Brand", version: "8.0.0.0" },
        { brand: "Google Chrome", version: "140.0.1.2" },
      ],
    };
    const chrome = { userAgent: "K", userAgentData: { getHighEntropyValues: async () => values } };
    expect(await describeBrowser(chrome as unknown as Navigator)).toBe("Google Chrome 140.0.1.2; Android 15.0.0; SM-A155F");
    expect(await describeBrowser({ userAgent: "Firefox" } as Navigator)).toBe("Firefox");
  });
});

describe("the generated sound", () => {
  it("is loud enough, never too loud, and in whole steps", () => {
    const steps = generateSteps();
    expect(steps).toHaveLength(128);
    for (const step of steps) {
      expect(step).toHaveLength(STEP_SIZE);
      const loudest = step.reduce((largest, sample) => Math.max(largest, Math.abs(sample)), 0);
      expect(loudest).toBeGreaterThan(0.01);
      expect(loudest).toBeLessThanOrEqual(1);
    }
  });
});
