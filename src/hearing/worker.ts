// The web worker which listens. It gives the sound to the onset detector, and then, for
// the piano, to the network, or, for clapping, to the classifier of the claps. That
// one needs no network, so it is loaded only when the piano is wanted for the first time.

import type { Block } from "./blocks.ts";
import type { Mode } from "../input/played.ts";
import { ClapListener } from "./clapfeatures.ts";
import { ClapFinder, type ClapLevel, type SoundHeard } from "./clapfinder.ts";
import { isWithin, type Span } from "./deaf.ts";
import { type KeyMeasured, KeyListener } from "./keylistener.ts";
import { Level } from "./level.ts";
import { type KeysHeard, Listener } from "./listener.ts";
import { NETWORK_DELAY } from "./network.ts";
import { type Onset, OnsetDetector } from "./onsets.ts";
import type { DownloadProgress } from "./download.ts";
import { type AfterModel, loadNetwork, NetworkMissing } from "./runtime.ts";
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
  mode: Mode;
  clapLevel: ClapLevel | undefined;
}

/** What the page tells the worker, `StartMessage` first and only once. */
export type PageMessage =
  | StartMessage
  /** It was measured anew, or forgotten. */
  | { type: "piano"; piano: PianoHeard }
  /** Measure the next strike as this key, and those after it, until told otherwise. */
  | { type: "measure"; key: number | undefined }
  /** From now on, listen for the piano or for claps. */
  | { type: "mode"; mode: Mode }
  /** How loud the child claps was measured; `undefined`: not known. */
  | { type: "clapLevel"; clapLevel: ClapLevel | undefined }
  /** When the game itself sounds: all such times which still matter, instead of those told before. */
  | { type: "deaf"; spans: readonly Span[] }
  /** The game ticks at this frequency, in Hz; `undefined`: not now. */
  | { type: "tick"; hertz: number | undefined };

/** Without the network, the rest still works. */
export type NetworkState =
  /** So much of the file is here; once it is all, the network is still made ready, which takes some seconds. */
  | { state: "loading"; progress?: DownloadProgress; then?: AfterModel }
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
  /** Only for clapping, about 0.12 s after each onset of the range "claps": whether it was a clap. */
  | { type: "sound"; sound: SoundHeard }
  /** Only after `measure`; about 0.8 s after the strike. */
  | { type: "measured"; measured: KeyMeasured };

/** How the listening goes, about ten times a second. */
export interface Report {
  /** On the clock of the AudioContext: up to when the sound was heard. */
  seconds: number;
  /** In dB, at the original rate, and at 16 kHz before the gain for the network; see `Level`. */
  level: number;
  networkLevel: number;
  /** How many samples were at the limit of the microphone since the last report. */
  clipped: number;
  /** How long all but the network computed for each 32 ms, on average since the last report. */
  computeMs: number;
  /** How much sound was lost since the start, e.g., as the network was too slow. */
  lostSeconds: number;
}

// Three steps of the network, about 0.1 s.
const STEPS_PER_REPORT = 3;

const tell = (message: WorkerMessage, transfer: Transferable[] = []) => postMessage(message, { transfer });

let onPiano: ((piano: PianoHeard) => void) | undefined;
let onMeasure: ((key: number | undefined) => void) | undefined;
let onMode: ((mode: Mode) => void) | undefined;
let onClapLevel: ((level: ClapLevel | undefined) => void) | undefined;
let onDeaf: ((spans: readonly Span[]) => void) | undefined;
let onTick: ((hertz: number | undefined) => void) | undefined;

addEventListener("message", ({ data }: MessageEvent<PageMessage>) => {
  if (data.type === "start") start(data);
  else if (data.type === "piano") onPiano?.(data.piano);
  else if (data.type === "measure") onMeasure?.(data.key);
  else if (data.type === "mode") onMode?.(data.mode);
  else if (data.type === "clapLevel") onClapLevel?.(data.clapLevel);
  else if (data.type === "deaf") onDeaf?.(data.spans);
  else onTick?.(data.hertz);
});

function start({ port, sampleRate, networkUrl, piano, mode: firstMode, clapLevel }: StartMessage): void {
  let mode = firstMode;
  const level = new Level();
  const networkLevel = new Level();
  let end = 0;
  let steps = 0;
  let lost = 0;
  let gain = 1;
  let deaf: readonly Span[] = [];
  // How long the network computed for this block, and all else since the last report.
  let networkMs = 0;
  let otherMs = 0;
  let listener: Listener | undefined;
  const keyListener = new KeyListener(sampleRate, (measured) => tell({ type: "measured", measured }));
  const onsets = new OnsetDetector(sampleRate, (onset) => {
    tell({ type: "onset", onset });
    if (!isWithin(deaf, onset.seconds)) keyListener.addOnset(onset);
    if (onset.range === "claps" && mode === "clapping") claps.addOnset(onset);
  });
  const finder = new ClapFinder((sound) => tell({ type: "sound", sound }));
  finder.setLevel(clapLevel);
  onClapLevel = (level) => finder.setLevel(level);
  onDeaf = (spans) => {
    deaf = spans;
    finder.setDeaf(spans);
  };
  const claps = new ClapListener(sampleRate, onsets.sound, (features, onset) => finder.add(features, onset));
  onTick = (hertz) => claps.setTick(hertz);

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
      if (mode === "piano") {
        const start = performance.now();
        // NOTE: Most of the computing may happen within this call, see `Listener`.
        listener?.add(samples, moment / sampleRate);
        networkMs += performance.now() - start;
      }

      if (++steps % STEPS_PER_REPORT !== 0) return;
      const report: Report = {
        seconds: end / sampleRate,
        ...level.take(),
        networkLevel: networkLevel.take().level,
        lostSeconds: lost / sampleRate,
        computeMs: otherMs / STEPS_PER_REPORT,
      };
      otherMs = 0;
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
    const start = performance.now();
    stream.accept(block);
    otherMs += performance.now() - start - networkMs;
    networkMs = 0;
    port.postMessage(block.samples, [block.samples.buffer]);
  };

  const breakDown = (error: unknown) =>
    tell({ type: "network", network: { state: "broken", message: String(error) } });

  let isLoaded = false;
  const load = () => {
    if (isLoaded) return;
    isLoaded = true;
    tell({ type: "network", network: { state: "loading" } });
    const onProgress = (progress: DownloadProgress, then?: AfterModel) => tell({ type: "network", network: { state: "loading", progress, then } });
    loadNetwork(networkUrl, undefined, onProgress).then(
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
  };
  onMode = (newMode) => {
    // The network must not take the sound after the pause for the continuation of that before.
    if (newMode !== mode) listener?.gap();
    mode = newMode;
    if (mode === "piano") load();
  };
  onMode(mode);
}
