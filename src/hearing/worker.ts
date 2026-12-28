// The web worker which listens. It gives the sound to the network, and to the
// onset detector, which also works without the network, and so do the features of
// the claps. Their classifier will get these here, too.

import type { Block } from "./blocks.ts";
import { type ClapFeatures, ClapListener } from "./clapfeatures.ts";
import { type KeyMeasured, KeyListener } from "./keylistener.ts";
import { Level } from "./level.ts";
import { type KeysHeard, Listener } from "./listener.ts";
import { NETWORK_DELAY } from "./network.ts";
import { type Onset, OnsetDetector } from "./onsets.ts";
import { loadNetwork, NetworkMissing } from "./runtime.ts";
import { SoundStream, STEP_SIZE } from "./soundstream.ts";
import { correctionOf, gainFor, type PianoTuning } from "./tuning.ts";

/** What the network has to know about the piano; `undefined`: it is tuned, and loud enough. */
export type PianoHeard = Pick<PianoTuning, "cents" | "level"> | undefined;

/** The first message to the worker; the blocks then come over `port`. */
export interface StartMessage {
  type: "start";
  port: MessagePort;
  sampleRate: number;
  /** Where the ONNX model of the network is. */
  networkUrl: string;
  piano: PianoHeard;
}

/** What the page tells the worker, `StartMessage` first and only once. */
export type PageMessage =
  | StartMessage
  /** It was measured anew, or forgotten. */
  | { type: "piano"; piano: PianoHeard }
  /** Measure the next strike as this key, and those after it, until told otherwise. */
  | { type: "measure"; key: number | undefined };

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
  | { type: "onset"; onset: Onset }
  /** Right after its onset, which has the same `seconds`: what may be a clap, or something else. */
  | { type: "features"; features: ClapFeatures; seconds: number }
  /** Only after `measure`; about 0.8 s after the strike. */
  | { type: "measured"; measured: KeyMeasured };

/** How the listening goes, about ten times a second. */
export interface Report {
  /** On the clock of the AudioContext: up to when the sound was heard. */
  seconds: number;
  /** In dB, at the original rate, and at 16 kHz before the gain for the network; see `Level`. */
  level: number;
  networkLevel: number;
  /** How much sound was lost since the start, e.g., as the network was too slow. */
  lostSeconds: number;
}

// Three steps of the network, about 0.1 s.
const STEPS_PER_REPORT = 3;

const tell = (message: WorkerMessage, transfer: Transferable[] = []) => postMessage(message, { transfer });

let onPiano: ((piano: PianoHeard) => void) | undefined;
let onMeasure: ((key: number | undefined) => void) | undefined;

addEventListener("message", ({ data }: MessageEvent<PageMessage>) => {
  if (data.type === "start") start(data);
  else if (data.type === "piano") onPiano?.(data.piano);
  else onMeasure?.(data.key);
});

function start({ port, sampleRate, networkUrl, piano }: StartMessage): void {
  const level = new Level();
  const networkLevel = new Level();
  let end = 0;
  let steps = 0;
  let lost = 0;
  let gain = 1;
  let listener: Listener | undefined;
  const keyListener = new KeyListener(sampleRate, (measured) => tell({ type: "measured", measured }));
  const onsets = new OnsetDetector(sampleRate, (onset) => {
    tell({ type: "onset", onset });
    keyListener.addOnset(onset);
    if (onset.range === "claps") claps.addOnset(onset.seconds);
  });
  const claps = new ClapListener(sampleRate, onsets.sound, (features, seconds) =>
    tell({ type: "features", features, seconds }),
  );

  const stream = new SoundStream(sampleRate, {
    onSound(samples, frame) {
      level.add(samples);
      // NOTE: It sees by itself from the frame when sound was lost.
      onsets.add(samples, frame);
      claps.update();
      keyListener.addSound(samples, frame);
      end = frame + samples.length;
    },
    onStep(samples, frame) {
      const moment = frame + (STEP_SIZE - NETWORK_DELAY) * stream.resampler.framesPerSample;
      networkLevel.add(samples);
      if (gain !== 1) for (let i = 0; i < samples.length; i++) samples[i] *= gain;
      listener?.add(samples, moment / sampleRate);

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

  // NOTE: Only the sound for the network is changed; the onsets and their times
  // come from the original sound.
  onPiano = (piano) => {
    stream.resampler.setSpeed(correctionOf(piano?.cents ?? 0));
    gain = piano === undefined ? 1 : gainFor(piano.level);
  };
  onPiano(piano);
  onMeasure = (key) => keyListener.expect(key);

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
}
