// Asks for the microphone, with the sound as raw as the browser gives it
// (DESIGN.md, section 9).

// The filters are made for speech: they take a ringing piano for noise, and
// may remove the claps.
//
// NOTE: These are wishes, not `exact` demands. If a browser cannot switch off
// one of the filters, it still switches off the others, instead of refusing
// all. So what we got can differ from what we asked for, without any error.
export const RAW_SOUND: MediaTrackConstraints = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
};

// The errors after which the microphone may still open with the filters on.
//
// NOTE: `NotAllowedError` must never be here: whoever said no is not asked a
// second time. `NotReadableError` can also mean that the microphone is in use;
// then the second attempt fails in the same way.
const WORTH_ANOTHER_TRY = new Set(["OverconstrainedError", "NotReadableError", "AbortError"]);

export interface Microphone {
  stream: MediaStream;
  track: MediaStreamTrack;
  /** The browser refused our wishes, so the filters are as it likes them. */
  fellBack: boolean;
  /** Releases the microphone. */
  stop(): void;
}

/**
 * The microphone could not be opened.
 *
 * `cause` is the error of the browser, whose `name` tells why. There is no
 * cause if the browser offers no microphone at all, as on a page without HTTPS.
 */
export class MicrophoneError extends Error {
  override name = "MicrophoneError";
}

/** Opens the microphone; the browser may ask the user for the permission. */
export async function openMicrophone(
  devices: Pick<MediaDevices, "getUserMedia"> | undefined = globalThis.navigator?.mediaDevices,
): Promise<Microphone> {
  if (devices?.getUserMedia === undefined) {
    throw new MicrophoneError("The browser offers no microphone to this page.");
  }

  let stream: MediaStream;
  let fellBack = false;
  try {
    try {
      stream = await devices.getUserMedia({ audio: RAW_SOUND });
    } catch (error) {
      if (!WORTH_ANOTHER_TRY.has(nameOf(error))) throw error;
      fellBack = true;
      stream = await devices.getUserMedia({ audio: true });
    }
  } catch (cause) {
    throw new MicrophoneError("The microphone could not be opened.", { cause });
  }

  return {
    stream,
    track: stream.getAudioTracks()[0],
    fellBack,
    stop: () => stream.getTracks().forEach((track) => track.stop()),
  };
}

// NOTE: We compare names, as `OverconstrainedError` is not a `DOMException` in
// every browser.
function nameOf(error: unknown): string {
  return (error as { name?: string } | null)?.name ?? "";
}
