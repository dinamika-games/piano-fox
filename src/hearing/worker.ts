// The web worker which listens. It gives the sound to the network, and to the
// onset detector, which also works without the network. The classifier of claps
// will get the onsets and the sound around them (`OnsetDetector.sound`) here, too.

import type { Block } from "./blocks.ts";
import { Level } from "./level.ts";
import { type KeysHeard, Listener } from "./listener.ts";
import { NETWORK_DELAY } from "./network.ts";
import { type Onset, OnsetDetector } from "./onsets.ts";
import { loadNetwork, NetworkMissing } from "./runtime.ts";
import { SoundStream, STEP_SIZE } from "./soundstream.ts";

/** The first message to the worker; the blocks then come over `port`. */
export interface StartMessage {
  port: MessagePort;
  sampleRate: number;
  /** Where the ONNX model of the network is. */
  networkUrl: string;
}

/** Without the network, the rest still works. */
export type NetworkState =
  | { state: "loading" }
  | { state: "ready"; threads: number }
  /** This site does not have the file. */
  | { state: "missing" }
  | { state: "broken"; message: string };

/** What the worker tells the page. */
export type WorkerMessage =
  | { type: "report"; report: Report }
  | { type: "network"; network: NetworkState }
  /** Every 32 ms, as soon as the network is ready. */
  | { type: "heard"; heard: KeysHeard }
  /** About 60 ms after each strike, or later if the network keeps the worker busy. */
  | { type: "onset"; onset: Onset };

/** How the listening goes, about ten times a second. */
export interface Report {
  /** On the clock of the AudioContext: up to when the sound was heard. */
  seconds: number;
  /** In dB, at the original rate and at 16 kHz; see `Level`. */
  level: number;
  networkLevel: number;
  /** How much sound was lost since the start, e.g., as the network was too slow. */
  lostSeconds: number;
}

// Three steps of the network, about 0.1 s.
const STEPS_PER_REPORT = 3;

const tell = (message: WorkerMessage, transfer: Transferable[] = []) => postMessage(message, { transfer });

addEventListener("message", ({ data: { port, sampleRate, networkUrl } }: MessageEvent<StartMessage>) => {
  const level = new Level();
  const networkLevel = new Level();
  let end = 0;
  let steps = 0;
  let lost = 0;
  let listener: Listener | undefined;
  const onsets = new OnsetDetector(sampleRate, (onset) => tell({ type: "onset", onset }));

  const stream = new SoundStream(sampleRate, {
    onSound(samples, frame) {
      level.add(samples);
      // NOTE: It sees by itself from the frame when sound was lost.
      onsets.add(samples, frame);
      end = frame + samples.length;
    },
    onStep(samples, frame) {
      const moment = frame + (STEP_SIZE - NETWORK_DELAY) * stream.resampler.framesPerSample;
      listener?.add(samples, moment / sampleRate);

      networkLevel.add(samples);
      if (++steps % STEPS_PER_REPORT !== 0) return;
      const report: Report = {
        seconds: end / sampleRate,
        level: level.take(),
        networkLevel: networkLevel.take(),
        lostSeconds: lost / sampleRate,
      };
      tell({ type: "report", report });
    },
    onGap(lostFrames) {
      lost += lostFrames;
      listener?.gap();
    },
  });

  port.onmessage = ({ data: block }: MessageEvent<Block>) => {
    stream.accept(block);
    port.postMessage(block.samples, [block.samples.buffer]);
  };

  const breakDown = (error: unknown) =>
    tell({ type: "network", network: { state: "broken", message: String(error) } });

  tell({ type: "network", network: { state: "loading" } });
  loadNetwork(networkUrl).then(
    ({ network, threads }) => {
      listener = new Listener(network, {
        onHeard: (heard) => tell({ type: "heard", heard }, [heard.struck.buffer, heard.sounding.buffer]),
        onFailure: breakDown,
      });
      tell({ type: "network", network: { state: "ready", threads } });
    },
    (error) =>
      error instanceof NetworkMissing ? tell({ type: "network", network: { state: "missing" } }) : breakDown(error),
  );
});
