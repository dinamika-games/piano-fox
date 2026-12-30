// The page for recordings without a browser: the plan, the files and the labels.

import { describe, expect, it } from "vitest";
import type { Block } from "../src/hearing/blocks.ts";
import { casesNeeded, highestMean, highestShare } from "../src/recording/cases.ts";
import { folderOf, idOf, type Label, readLabel, settingsToTell, troublesOf } from "../src/recording/label.ts";
import { rangeFor } from "../src/recording/picture.ts";
import { casesOf, HIGHEST, LEAD, lengthOf, LOWEST, PARTS, TAIL, TASKS, tasksOf, timesOf } from "../src/recording/plan.ts";
import { nextTask, stateOf } from "../src/recording/progress.ts";
import { HEADER_SIZE, type TakeFile, TakeWriter } from "../src/recording/take.ts";
import { crc32, zip } from "../src/recording/zip.ts";
import { TASK_TEXTS } from "../src/developertexts.ts";

describe("how many cases are needed", () => {
  it("is as docs/RECORDINGS.md says", () => {
    expect([200, 50, 30, 20, 10].map((goal) => casesNeeded(1 / goal))).toEqual([765, 189, 112, 73, 35]);
    expect(casesNeeded(1 / 200, 1)).toBe(1130);
  });

  it("gives the known ends of the intervals", () => {
    // As in docs/DECISION.md: 8 of 2560 may be 1 in 162.
    expect(1 / highestShare(8, 2560)).toBeCloseTo(162, 0);
    // The table of Garwood (1936), as in any textbook: 0, 1 and 10 events.
    expect([0, 1, 10].map((count) => +highestMean(count).toFixed(2))).toEqual([3.69, 5.57, 18.39]);
  });
});

describe("the plan", () => {
  it("describes each task, once", () => {
    expect(new Set(TASKS.map(({ id }) => id)).size).toBe(TASKS.length);
    for (const { text } of TASKS) expect(TASK_TEXTS[text], text).toBeDefined();
  });

  it("asks for each key of the worlds", () => {
    const keys = tasksOf("keys").filter(({ id }) => id === "keys-low" || id === "keys-high");
    const played = new Set(keys.flatMap(({ cues }) => cues.flatMap(({ play }) => play)));
    expect(played.size).toBe(HIGHEST - LOWEST + 1);
    for (const { cues } of TASKS) {
      for (const key of cues.flatMap(({ play }) => play)) {
        if (typeof key === "number") expect(key >= LOWEST && key <= HIGHEST).toBe(true);
      }
    }
  });

  it("asks for a mistake only where the text says so", () => {
    for (const { id, text, cues, mode } of TASKS) {
      const hasMistakes = cues.some(({ play, expected }) => play.join() !== expected.join());
      expect(hasMistakes, id).toBe(mode === "piano" ? text.includes("mistakes") : id === "knocking");
    }
  });

  it("has enough cases for the goals of single tones and claps, and says so in the documentation", () => {
    const cases = casesOf(TASKS);
    expect(cases.rightTones).toBeGreaterThanOrEqual(casesNeeded(1 / 200));
    expect(cases.claps).toBeGreaterThanOrEqual(casesNeeded(1 / 50));
    expect(cases.clapsCounting).toBeGreaterThanOrEqual(casesNeeded(1 / 50));
    expect(cases.countingMinutes).toBeGreaterThan(highestMean(0));
  });

  it("takes no more than half an hour without the last part, and five minutes for the first", () => {
    expect(lengthOf(tasksOf(PARTS[0])).all).toBeLessThan(5 * 60);
    expect(lengthOf(TASKS.filter(({ part }) => part !== "moreClaps")).all).toBeLessThan(30 * 60);
  });

  it("lights up one after the other", () => {
    const task = TASKS.find(({ id }) => id === "claps-rhythm")!;
    const { cues, end } = timesOf(task);
    expect(cues.slice(0, 5).map((at) => +(at - LEAD).toFixed(3))).toEqual([0, 0.6, 1.2, 1.5, 1.8]);
    expect(end).toBeCloseTo(LEAD + 24 * 0.6 + TAIL);
    expect(timesOf(task, 2).cues[1] - LEAD).toBeCloseTo(1.2);
  });
});

describe("the picture of the keys", () => {
  it("always has the middle C, and never too many keys for a phone", () => {
    for (const { cues, id } of TASKS) {
      const keys = cues.flatMap(({ play }) => play).filter((action) => typeof action === "number");
      for (const key of keys) {
        const [low, high] = rangeFor(keys, [key]);
        expect(low <= 60 && high >= 60 && low <= key && key <= high, `${id}, ${key}`).toBe(true);
        expect(high - low, id).toBeLessThanOrEqual(26);
      }
    }
  });
});

class MemoryFile implements TakeFile {
  bytes = new Uint8Array(0);
  /** What would be there if the page were closed now. */
  flushed = this.bytes;
  isClosed = false;
  private readonly space: number;

  constructor(space = Infinity) {
    this.space = space;
  }

  write(bytes: Uint8Array, { at }: { at: number }): number {
    const count = Math.min(bytes.length, this.space - at);
    const all = new Uint8Array(Math.max(this.bytes.length, at + count));
    all.set(this.bytes);
    all.set(bytes.subarray(0, count), at);
    this.bytes = all;
    return count;
  }

  flush(): void {
    this.flushed = this.bytes.slice();
  }

  close(): void {
    this.isClosed = true;
  }
}

function readWav(bytes: Uint8Array): { sampleRate: number; samples: Float32Array } {
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  const text = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  expect([text(0), text(8), text(12), text(38), text(50)]).toEqual(["RIFF", "WAVE", "fmt ", "fact", "data"]);
  expect(view.getUint32(4, true)).toBe(bytes.length - 8);
  expect(view.getUint32(54, true)).toBe(bytes.length - HEADER_SIZE);
  return { sampleRate: view.getUint32(24, true), samples: new Float32Array(bytes.slice(HEADER_SIZE).buffer) };
}

describe("TakeWriter", () => {
  const RATE = 1000;
  const sound = Float32Array.from({ length: 30000 }, (_, i) => Math.fround(Math.sin(i * i) / 3));
  /** Buffers of 512 samples, as the worklet sends them. */
  const block = (frame: number, length = 512): Block => {
    const samples = new Float32Array(512);
    samples.set(sound.subarray(frame, frame + length));
    return { frame, length, samples };
  };

  it("saves exactly the samples between two frames", () => {
    const file = new MemoryFile();
    const take = new TakeWriter(file, RATE, 1000, 25001);
    let frame = 0;
    while (!take.add(block(frame))) frame += 512;
    const { startFrame, frames, gaps } = take.close();
    expect({ startFrame, frames, gaps }).toEqual({ startFrame: 1000, frames: 24001, gaps: [] });
    const saved = readWav(file.bytes);
    expect(saved.sampleRate).toBe(RATE);
    expect(saved.samples).toEqual(sound.slice(1000, 25001));
    expect(file.isClosed).toBe(true);
  });

  it("puts zeros where sound was lost, and tells of it", () => {
    const file = new MemoryFile();
    const take = new TakeWriter(file, RATE, 100, 20000);
    take.add(block(0));
    take.add(block(10000, 300));
    expect(take.add(block(20480))).toBe(true);
    const { gaps, frames } = take.close();
    expect(gaps).toEqual([{ at: 412, frames: 9488 }, { at: 10200, frames: 9700 }]);
    expect(frames).toBe(19900);
    const { samples } = readWav(file.bytes);
    expect(samples.subarray(9900, 10200)).toEqual(sound.subarray(10000, 10300));
    expect(samples.subarray(412, 9900).every((sample) => sample === 0)).toBe(true);
  });

  it("begins later if the first sound was lost", () => {
    const take = new TakeWriter(new MemoryFile(), RATE, 100, 2000);
    take.add(block(1024));
    expect(take.close()).toMatchObject({ startFrame: 1024, frames: 512, gaps: [] });
  });

  it("can end earlier, but not later", () => {
    const take = new TakeWriter(new MemoryFile(), RATE, 0, 1000);
    take.endAt(5000);
    take.endAt(700);
    take.add(block(0));
    expect(take.add(block(512))).toBe(true);
    expect(take.close().frames).toBe(700);
  });

  it("has a complete file each second, in case the page is closed", () => {
    const file = new MemoryFile();
    const take = new TakeWriter(file, RATE, 0, 1e6);
    for (let frame = 0; frame < 25 * 512; frame += 512) take.add(block(frame));
    const { samples } = readWav(file.flushed);
    expect(samples.length).toBeGreaterThan(25 * 512 - 9000);
    expect(samples).toEqual(sound.slice(0, samples.length));
  });

  it("tells when there is no space left, also if the browser writes only a part", () => {
    const take = new TakeWriter(new MemoryFile(50000), RATE, 0, 1e6);
    expect(() => {
      for (let frame = 0; frame < 40 * 512; frame += 512) take.add(block(frame));
    }).toThrow("No space left");
    // What was safe before is a complete file.
    const errors: unknown[] = [];
    const { frames } = take.close((error) => void errors.push(error));
    expect(errors.length).toBe(1);
    expect(frames).toBeGreaterThanOrEqual(RATE);
  });

  it("tells it also if only the end does not fit", () => {
    const file = new MemoryFile(5000);
    const take = new TakeWriter(file, RATE, 0, 1e6);
    for (let frame = 0; frame < 3 * 512; frame += 512) take.add(block(frame));
    const errors: unknown[] = [];
    expect(take.close((error) => void errors.push(error)).frames).toBe(0);
    expect(errors.length).toBe(1);
    expect(file.isClosed).toBe(true);
  });

  it("tells how loud it was, and how often too loud", () => {
    const take = new TakeWriter(new MemoryFile(), RATE, 0, 512);
    take.add({ frame: 0, length: 512, samples: new Float32Array(512).fill(1) });
    expect(take.close()).toMatchObject({ level: 0, clipped: 512 });
    const silent = new TakeWriter(new MemoryFile(), RATE, 0, 512);
    silent.add({ frame: 0, length: 512, samples: new Float32Array(512) });
    expect(silent.close().level).toBeNull();
  });
});

describe("zip", () => {
  it("has the CRC-32 which everybody uses to check it, also in pieces", () => {
    const bytes = new TextEncoder().encode("123456789");
    expect(crc32(bytes)).toBe(0xcbf43926);
    expect(crc32(bytes.subarray(4), crc32(bytes.subarray(0, 4)))).toBe(0xcbf43926);
  });

  it("finds each file again over the directory at the end", async () => {
    const contents = [new Uint8Array([1, 2, 3]), new Uint8Array(0), new Uint8Array(2_500_000).fill(7)];
    const names = ["a/README.txt", "a/voices/ä.wav", "a/no-voices/b.wav"];
    const shares: number[] = [];
    const entries = contents.map((content, i) => ({ name: names[i], content: new Blob([content]) }));
    const archive = new Uint8Array(await (await zip(entries, new Date(2026, 11, 28, 15, 30), (s) => shares.push(s))).arrayBuffer());
    expect(shares.at(-1)).toBe(1);

    const view = new DataView(archive.buffer);
    const end = archive.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 10, true)).toBe(3);
    let at = view.getUint32(end + 16, true);
    expect(at + view.getUint32(end + 12, true)).toBe(end);
    for (let i = 0; i < 3; i++) {
      expect(view.getUint32(at, true)).toBe(0x02014b50);
      const nameLength = view.getUint16(at + 28, true);
      expect(new TextDecoder().decode(archive.subarray(at + 46, at + 46 + nameLength))).toBe(names[i]);
      expect(view.getUint32(at + 16, true)).toBe(crc32(contents[i]));
      const local = view.getUint32(at + 42, true);
      expect(view.getUint32(local, true)).toBe(0x04034b50);
      const start = local + 30 + nameLength;
      const saved = archive.subarray(start, start + view.getUint32(at + 24, true));
      expect(Buffer.compare(saved, contents[i])).toBe(0);
      at += 46 + nameLength;
    }
  });
});

describe("the labels", () => {
  const task = TASKS[0];
  const label = { format: "piano-fox-recording", version: 1, task, asAsked: true, sound: null } as unknown as Label;

  it("are named after the time and the task", () => {
    expect(idOf(task, new Date(2026, 0, 2, 3, 4, 5))).toBe("20260102-030405-silence");
  });

  it("do not tell what identifies the device", () => {
    expect(settingsToTell({ deviceId: "x", groupId: "y", sampleRate: 48000 })).toEqual({ sampleRate: 48000 });
  });

  it("are read only if we know the format", () => {
    expect(readLabel(JSON.stringify(label))?.task.id).toBe("silence");
    for (const text of ["", "{", "null", '{"format":"x"}', '{"format":"piano-fox-recording","version":2}']) {
      expect(readLabel(text)).toBeNull();
    }
  });

  it("keep voices apart", () => {
    expect([true, false].map((voices) => folderOf({ voices }))).toEqual(["voices", "no-voices"]);
  });

  it("warn of lost, distorted and missing sound", () => {
    const sound = { startFrame: 0, frames: 9, gaps: [], level: -40, clipped: 0, sampleRate: 9 };
    expect(troublesOf({ sound })).toEqual([]);
    expect(troublesOf({ sound: { ...sound, gaps: [{ at: 1, frames: 2 }], clipped: 99, level: null } })).toEqual([
      ...["lost", "tooLoud", "silent"],
    ]);
  });

  it("make a task done only when somebody said how it went", () => {
    const skipped = new Set(["five-keys"]);
    expect(stateOf(task, [{ ...label, asAsked: null }], skipped)).toBe("open");
    expect(stateOf(task, [{ ...label, asAsked: false }], skipped)).toBe("recorded");
    expect(nextTask("keys", [label], skipped)?.id).toBe("keys-high");
    // After the last one, those which were left out before.
    expect(nextTask("keys", [label], skipped, tasksOf("keys").at(-1))?.id).toBe("keys-high");
    expect(nextTask("keys", [], new Set(tasksOf("keys").map(({ id }) => id)))).toBeUndefined();
  });
});
