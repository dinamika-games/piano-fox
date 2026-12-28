// Connects the microphone with the worker which listens (DESIGN.md, section 9):
//
//   microphone -> AudioWorklet -> web worker -> page
//
// NOTE: We send the sound in messages, not over a SharedArrayBuffer: the latter
// needs special headers, which GitHub Pages cannot send.

import captureUrl from "./capture.worklet.ts?worker&url";
import type { Mode } from "../input/played.ts";
import type { ClapLevel, SoundHeard } from "./clapfinder.ts";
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
  { stream, track }: { stream: MediaStream; track: MediaStreamTrack },
  { onReport, onNetwork, onHeard, onOnset, onSound, onMeasured, onFailure }: HearingHandlers,
  /** As last measured. */
  piano: PianoHeard,
  mode: Mode,
  clapLevel?: ClapLevel,
): Promise<Hearing> {
  const context = openContext(track.getSettings().sampleRate);
  let worker: Worker | undefined;
  const tell = (message: PageMessage, transfer: Transferable[] = []) => worker?.postMessage(message, transfer);
  const stop = () => {
    worker?.terminate();
    void context.close();
  };

  try {
    await context.audioWorklet.addModule(captureUrl);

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

    const capture = new AudioWorkletNode(context, "capture");
    capture.onprocessorerror = () => onFailure("The worklet broke down.");

    const { port1, port2 } = new MessageChannel();
    const networkUrl = new URL(NETWORK_FILE, document.baseURI).href;
    tell({ type: "start", port: port1, sampleRate: context.sampleRate, networkUrl, piano, mode, clapLevel }, [port1]);
    capture.port.postMessage(port2, [port2]);

    // NOTE: The worklet plays only silence, but browsers may leave out a node
    // which leads nowhere.
    context.createMediaStreamSource(stream).connect(capture).connect(context.destination);

    // NOTE: Not awaited, as it waits for ever where the browser wants a tap
    // first.
    void context.resume();
  } catch (error) {
    stop();
    throw error;
  }

  return {
    context,
    correctPiano: (newPiano) => tell({ type: "piano", piano: newPiano }),
    measureKey: (key) => tell({ type: "measure", key }),
    setMode: (newMode) => tell({ type: "mode", mode: newMode }),
    setClapLevel: (level) => tell({ type: "clapLevel", clapLevel: level }),
    stop,
  };
}

// NOTE: Without a wish, the context takes the rate of the loudspeaker, and the
// browser resamples the microphone to it, or refuses to connect the two.
function openContext(sampleRate: number | undefined): AudioContext {
  try {
    return new AudioContext({ latencyHint: "interactive", sampleRate });
  } catch {
    return new AudioContext({ latencyHint: "interactive" });
  }
}
