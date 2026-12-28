import { describe, expect, it } from "vitest";
import { type Block, BlockWriter } from "../src/hearing/blocks.ts";
import { Level } from "../src/hearing/level.ts";
import { SoundStream } from "../src/hearing/soundstream.ts";

// A sample tells its own frame, so that we see where it ends up.
const ramp = (from: number, length: number) => Float32Array.from({ length }, (_, i) => from + i);

describe("BlockWriter", () => {
  function writer(size: number, count: number) {
    const blocks: Block[] = [];
    return { blocks, writer: new BlockWriter(size, count, (block) => blocks.push(block)) };
  }

  it("collects the sound into blocks which know their time", () => {
    const { blocks, writer: w } = writer(256, 4);
    for (let frame = 1280; frame < 1280 + 512; frame += 128) w.write([ramp(frame, 128)], 128, frame);
    expect(blocks).toEqual([
      { frame: 1280, length: 256, samples: ramp(1280, 256) },
      { frame: 1536, length: 256, samples: ramp(1536, 256) },
    ]);
  });

  it("takes other sizes than 128", () => {
    const { blocks, writer: w } = writer(256, 4);
    w.write([ramp(0, 600)], 600, 0);
    expect(blocks.map(({ frame, samples }) => [frame, samples[0]])).toEqual([[0, 0], [256, 256]]);
  });

  it("takes the mean of the channels, and silence if there are none", () => {
    const { blocks, writer: w } = writer(2, 4);
    w.write([Float32Array.of(1, 0.5), Float32Array.of(0, -0.5)], 2, 0);
    w.write([], 2, 2);
    expect(blocks.map(({ samples }) => [...samples])).toEqual([[0.5, 0], [0, 0]]);
  });

  it("drops sound while the worker has all buffers, and then goes on at the right time", () => {
    const { blocks, writer: w } = writer(128, 2);
    for (let frame = 0; frame < 5 * 128; frame += 128) w.write([ramp(frame, 128)], 128, frame);
    expect(blocks.map(({ frame }) => frame)).toEqual([0, 128]);
    w.giveBack(blocks[0].samples);
    w.write([ramp(640, 128)], 128, 640);
    expect(blocks[2]).toEqual({ frame: 640, length: 128, samples: ramp(640, 128) });
  });

  it("ends a block early if the browser leaves something out", () => {
    const { blocks, writer: w } = writer(256, 4);
    w.write([ramp(0, 128)], 128, 0);
    w.write([ramp(512, 128)], 128, 512);
    w.write([ramp(640, 128)], 128, 640);
    expect(blocks.map(({ frame, length }) => [frame, length])).toEqual([[0, 128], [512, 256]]);
  });
});

describe("SoundStream", () => {
  function listen(rate: number) {
    const sound: [number, number][] = [];
    const steps: { frame: number; samples: Float32Array }[] = [];
    const gaps: number[] = [];
    const stream = new SoundStream(rate, {
      onSound: (samples, frame) => sound.push([frame, samples.length]),
      onStep: (samples, frame) => steps.push({ frame, samples }),
      onGap: (lost) => gaps.push(lost),
    });
    const hear = (from: number, to: number, signal: (frame: number) => number) => {
      for (let frame = from; frame < to; frame += 512) {
        const samples = Float32Array.from({ length: 512 }, (_, i) => signal(frame + i));
        stream.accept({ frame, length: 512, samples });
      }
    };
    return { sound, steps, gaps, stream, hear };
  }

  it.each([44100, 48000])("gives steps of 32 ms at 16 kHz, each with its time, from %d Hz", (rate) => {
    const { steps, gaps, hear } = listen(rate);
    // As in the browser, the first block does not start at 0.
    hear(1280, 1280 + 100 * 512, (frame) => Math.sin((2 * Math.PI * 440 * frame) / rate));
    expect(gaps).toEqual([]);
    expect(steps.length).toBe(Math.floor((((100 * 512) / rate) * 16000 - 60) / 512));
    steps.forEach(({ frame, samples }, n) => {
      expect(samples.length).toBe(512);
      expect(frame).toBeCloseTo(1280 + n * 0.032 * rate, 6);
      if (n === 0) return; // There, the tone starts suddenly.
      for (const i of [0, 100, 511]) {
        const seconds = frame / rate + i / 16000;
        expect(samples[i]).toBeCloseTo(Math.sin(2 * Math.PI * 440 * seconds), 3);
      }
    });
  });

  it("passes on the original sound, only as far as the block is filled", () => {
    const { sound, stream } = listen(48000);
    stream.accept({ frame: 0, length: 512, samples: new Float32Array(512) });
    stream.accept({ frame: 512, length: 100, samples: new Float32Array(512) });
    stream.accept({ frame: 612, length: 512, samples: new Float32Array(512) });
    expect(sound).toEqual([[0, 512], [512, 100], [612, 512]]);
  });

  it("tells about lost sound, and starts again at the right time", () => {
    const { steps, gaps, hear } = listen(48000);
    hear(0, 4 * 512, () => 1); // More than one step, so a part is waiting.
    hear(10 * 512, 20 * 512, () => 0);
    expect(gaps).toEqual([6 * 512]);
    expect(steps.map(({ frame }) => frame).slice(0, 3)).toEqual([0, 5120, 5120 + 1536]);
    // Nothing from before the gap is mixed into what comes after.
    expect(Math.max(...steps[1].samples.map(Math.abs))).toBe(0);
  });
});

describe("Level", () => {
  it("measures since the last call", () => {
    const level = new Level();
    level.add(Float32Array.of(1, -1));
    expect(level.take().level).toBe(0);
    level.add(Float32Array.of(0.1, -0.1));
    expect(level.take().level).toBeCloseTo(-20, 4);
    expect(level.take().level).toBe(-Infinity);
  });
});
