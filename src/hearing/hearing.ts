// Connects the microphone with the worker which listens (DESIGN.md, section 9):
//
//   microphone -> AudioWorklet -> web worker -> page
//
// NOTE: We send the sound in messages, not over a SharedArrayBuffer: the latter
// needs special headers, which GitHub Pages cannot send.

import type { Mode } from "../input/played.ts";
import { type Capture, startCapture } from "./capture.ts";
import type { ClapLevel, SoundHeard } from "./clapfinder.ts";
import type { Span } from "./deaf.ts";
import type { KeyMeasured } from "./keylistener.ts";
import type { KeysHeard } from "./listener.ts";
import type { Onset } from "./onsets.ts";
import type { NetworkState, PageMessage, PianoHeard, Report, WorkerMessage } from "./worker.ts";

// In `public/`, thus next to the page. It is in Git LFS, and made by the tools in
// `tools/network/`.
export const NETWORK_FILE = "network/piano.onnx";

export interface Hearing {
  /** The clock of all times: `currentTime`, and what the game itself plays. */
  context: AudioContext;
  /** The piano was measured anew; `undefined`: it counts as tuned and loud enough. */
  correctPiano(piano: PianoHeard): void;
  /** Expects this key, and measures how far it is off; `undefined`: no longer. */
  measureKey(key: number | undefined): void;
  /** Listens for the piano, or for claps, from now on. */
  setMode(mode: Mode): void;
  /** For "Hello, hands!": how loud this child claps; `undefined`: not known, so it does not count. */
  setClapLevel(level: ClapLevel | undefined): void;
  /**
   * When the game itself sounds, from `Air`: no clap and no measured key is told of these times. For the keys, tell
   * `Evidence` as well.
   */
  setDeaf(spans: readonly Span[]): void;
  /** From `Air` as well: the frequency of the tick while the game ticks, so that it hides no clap. */
  setTick(hertz: number | undefined): void;
  /** Stops listening; the microphone itself stays open. */
  stop(): void;
}

export interface HearingHandlers {
  onReport(report: Report): void;
  /** The network is being loaded, is ready, or cannot be used. */
  onNetwork(network: NetworkState): void;
  /** What the network hears, every 32 ms, about 0.2 s later. */
  onHeard(heard: KeysHeard): void;
  /** Something was struck: when exactly, but not what. Comes before `onHeard` tells of it. */
  onOnset(onset: Onset): void;
  /** Only for clapping: whether something sudden and bright was a clap; `playedOf` makes the event for the game. */
  onSound(sound: SoundHeard): void;
  /** What came of a strike after `measureKey`, about 0.8 s after it. */
  onMeasured(measured: KeyMeasured): void;
  /** The worker or the worklet broke down, so nothing is heard any more. */
  onFailure(message: string): void;
}

export async function startHearing(
  microphone: { stream: MediaStream; track: MediaStreamTrack },
  { onReport, onNetwork, onHeard, onOnset, onSound, onMeasured, onFailure }: HearingHandlers,
  /** As last measured. */
  piano: PianoHeard,
  mode: Mode,
  clapLevel?: ClapLevel,
): Promise<Hearing> {
  let worker: Worker | undefined;
  let capture: Capture;
  const tell = (message: PageMessage, transfer: Transferable[] = []) => worker?.postMessage(message, transfer);

  const connect = (port: MessagePort, sampleRate: number) => {
    worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
      if (data.type === "report") onReport(data.report);
      else if (data.type === "network") onNetwork(data.network);
      else if (data.type === "onset") onOnset(data.onset);
      else if (data.type === "sound") onSound(data.sound);
      else if (data.type === "measured") onMeasured(data.measured);
      else onHeard(data.heard);
    };
    worker.onerror = ({ message }) => onFailure(message || "The worker could not be loaded.");
    const networkUrl = new URL(NETWORK_FILE, document.baseURI).href;
    tell({ type: "start", port, sampleRate, networkUrl, piano, mode, clapLevel }, [port]);
  };
  try {
    capture = await startCapture(microphone, connect, onFailure);
  } catch (error) {
    worker?.terminate();
    throw error;
  }

  return {
    context: capture.context,
    correctPiano: (newPiano) => tell({ type: "piano", piano: newPiano }),
    measureKey: (key) => tell({ type: "measure", key }),
    setMode: (newMode) => tell({ type: "mode", mode: newMode }),
    setClapLevel: (level) => tell({ type: "clapLevel", clapLevel: level }),
    setDeaf: (spans) => tell({ type: "deaf", spans }),
    setTick: (hertz) => tell({ type: "tick", hertz }),
    stop() {
      worker?.terminate();
      capture.stop();
    },
  };
}
