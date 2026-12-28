// Passes the sound of the microphone to a web worker, over an AudioWorklet. The game and the
// page for recordings share it, so both get the very same samples.

import captureUrl from "./capture.worklet.ts?worker&url";

export interface Capture {
  /** The clock of all times: `currentTime`, and what the game itself plays. */
  context: AudioContext;
  /** Ends it; the microphone itself stays open. */
  stop(): void;
}

/**
 * `connect` gets the port over which the blocks come (see `Block`), and has to pass it on to
 * the worker. The worker sends each buffer back over it.
 */
export async function startCapture(
  { stream, track }: { stream: MediaStream; track: MediaStreamTrack },
  connect: (port: MessagePort, sampleRate: number) => void,
  /** The worklet broke down, so no sound comes any more. */
  onFailure: (message: string) => void,
): Promise<Capture> {
  const context = openContext(track.getSettings().sampleRate);
  const stop = () => void context.close();
  try {
    await context.audioWorklet.addModule(captureUrl);
    const capture = new AudioWorkletNode(context, "capture");
    capture.onprocessorerror = () => onFailure("The worklet broke down.");

    const { port1, port2 } = new MessageChannel();
    connect(port1, context.sampleRate);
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
