// Connects the microphone with the worker which listens (DESIGN.md, section 9):
//
//   microphone -> AudioWorklet -> web worker -> page
//
// NOTE: We send the sound in messages, not over a SharedArrayBuffer: the latter
// needs special headers, which GitHub Pages cannot send.

import captureUrl from "./capture.worklet.ts?worker&url";
import type { Report, StartMessage } from "./worker.ts";

export interface Hearing {
  /** The clock of all times: `currentTime`, and what the game itself plays. */
  context: AudioContext;
  /** Stops listening; the microphone itself stays open. */
  stop(): void;
}

export interface HearingHandlers {
  onReport(report: Report): void;
  /** The worker or the worklet broke down, so nothing is heard any more. */
  onFailure(message: string): void;
}

export async function startHearing(
  { stream, track }: { stream: MediaStream; track: MediaStreamTrack },
  { onReport, onFailure }: HearingHandlers,
): Promise<Hearing> {
  const context = openContext(track.getSettings().sampleRate);
  let worker: Worker | undefined;
  const stop = () => {
    worker?.terminate();
    void context.close();
  };

  try {
    await context.audioWorklet.addModule(captureUrl);

    worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<Report>) => onReport(data);
    worker.onerror = ({ message }) => onFailure(message || "The worker could not be loaded.");

    const capture = new AudioWorkletNode(context, "capture");
    capture.onprocessorerror = () => onFailure("The worklet broke down.");

    const { port1, port2 } = new MessageChannel();
    const start: StartMessage = { port: port1, sampleRate: context.sampleRate };
    worker.postMessage(start, [port1]);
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

  return { context, stop };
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
