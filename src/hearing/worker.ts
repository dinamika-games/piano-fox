// The web worker which listens. For now, it only tells that sound arrives; the
// network and the detectors of onsets and claps get their sound here.

import type { Block } from "./blocks.ts";
import { Level } from "./level.ts";
import { SoundStream } from "./soundstream.ts";

/** The first message to the worker; the blocks then come over `port`. */
export interface StartMessage {
  port: MessagePort;
  sampleRate: number;
}

/** What the worker tells the page, about ten times a second. */
export interface Report {
  /** On the clock of the AudioContext: up to when the sound was heard. */
  seconds: number;
  /** In dB, at the original rate and at 16 kHz; see `Level`. */
  level: number;
  networkLevel: number;
  /** How much sound was lost since the start. */
  lostSeconds: number;
}

// Three steps of the network, about 0.1 s.
const STEPS_PER_REPORT = 3;

addEventListener("message", ({ data: { port, sampleRate } }: MessageEvent<StartMessage>) => {
  const level = new Level();
  const networkLevel = new Level();
  let end = 0;
  let steps = 0;
  let lost = 0;

  const stream = new SoundStream(sampleRate, {
    onSound(samples, frame) {
      level.add(samples);
      end = frame + samples.length;
    },
    onStep(samples) {
      networkLevel.add(samples);
      if (++steps % STEPS_PER_REPORT !== 0) return;
      const report: Report = {
        seconds: end / sampleRate,
        level: level.take(),
        networkLevel: networkLevel.take(),
        lostSeconds: lost / sampleRate,
      };
      postMessage(report);
    },
    onGap(lostFrames) {
      lost += lostFrames;
    },
  });

  port.onmessage = ({ data: block }: MessageEvent<Block>) => {
    stream.accept(block);
    port.postMessage(block.samples, [block.samples.buffer]);
  };
});
