import { describe, expect, it, vi } from "vitest";
import { MicrophoneError, openMicrophone } from "../src/input/microphone.ts";

const RAW = { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } };

function fakeStream() {
  const track = { stop: vi.fn() };
  return { track, stream: { getAudioTracks: () => [track], getTracks: () => [track] } as unknown as MediaStream };
}

// A browser which answers each request with the next of `answers`.
function browser(...answers: (MediaStream | Error)[]) {
  const getUserMedia = vi.fn(async (_constraints?: MediaStreamConstraints) => {
    const answer = answers.shift();
    if (answer === undefined) throw new Error("Asked too often.");
    if (answer instanceof Error) throw answer;
    return answer;
  });
  return { getUserMedia };
}

const refusal = (name: string) => new DOMException("No.", name);

describe("openMicrophone", () => {
  it("asks once, with all three filters off", async () => {
    const { stream, track } = fakeStream();
    const devices = browser(stream);
    const microphone = await openMicrophone(devices);
    expect(devices.getUserMedia.mock.calls).toEqual([[RAW]]);
    expect(microphone).toMatchObject({ stream, track, fellBack: false });
  });

  it.each(["OverconstrainedError", "NotReadableError", "AbortError"])(
    "falls back to what the browser offers after %s",
    async (name) => {
      const { stream } = fakeStream();
      const devices = browser(refusal(name), stream);
      const microphone = await openMicrophone(devices);
      expect(devices.getUserMedia.mock.calls).toEqual([[RAW], [{ audio: true }]]);
      expect(microphone).toMatchObject({ stream, fellBack: true });
    },
  );

  it.each(["NotAllowedError", "SecurityError", "NotFoundError"])(
    "does not ask a second time after %s, and keeps the cause",
    async (name) => {
      const cause = refusal(name);
      const devices = browser(cause, fakeStream().stream);
      const error = await openMicrophone(devices).catch((error: unknown) => error);
      expect(error).toBeInstanceOf(MicrophoneError);
      expect((error as MicrophoneError).cause).toBe(cause);
      expect(devices.getUserMedia).toHaveBeenCalledTimes(1);
    },
  );

  it("gives the cause of the second refusal if the fallback fails too", async () => {
    const cause = refusal("NotAllowedError");
    const devices = browser(refusal("NotReadableError"), cause);
    await expect(openMicrophone(devices)).rejects.toMatchObject({ name: "MicrophoneError", cause });
    expect(devices.getUserMedia).toHaveBeenCalledTimes(2);
  });

  it("fails without a cause if the browser offers no microphone", async () => {
    const error = await openMicrophone({} as MediaDevices).catch((error: unknown) => error);
    expect(error).toBeInstanceOf(MicrophoneError);
    expect((error as MicrophoneError).cause).toBeUndefined();
  });

  it("releases the microphone", async () => {
    const { stream, track } = fakeStream();
    (await openMicrophone(browser(stream))).stop();
    expect(track.stop).toHaveBeenCalledOnce();
  });
});
