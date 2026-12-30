// What can go wrong with the microphone, and how we notice it. The words for
// it are in `src/texts/en.ts`.

import { PROBLEM_TEXTS } from "../texts.ts";
import { MicrophoneError } from "./microphone.ts";

export type Problem =
  /** The page has no microphone, as it came without HTTPS. */
  | "insecure"
  /** The page has no microphone, although it is secure. */
  | "unsupported"
  /** The question of the browser was closed without an answer. */
  | "dismissed"
  | "denied"
  /** Not the page, but the whole browser may not use the microphone. */
  | "deniedBySystem"
  | "missing"
  | "busy"
  /** It ended while it was on: unplugged, or the permission was taken back. */
  | "lost"
  /** It is on, but the browser gets no sound from it, as during a call. */
  | "silent"
  /** The microphone opened, but our own listening failed. */
  | "broken"
  | "unknown";

/** Where the settings are differs between these. */
export type Platform = "android" | "apple" | "computer";

export function platformOf({ userAgent, maxTouchPoints }: Pick<Navigator, "userAgent" | "maxTouchPoints">): Platform {
  if (/Android/.test(userAgent)) return "android";
  // NOTE: An iPad calls itself a Mac, but no Mac has a touch screen.
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) return "apple";
  return "computer";
}

/** Finds out why the microphone could not be turned on. */
export function problemOf(error: unknown, secure: boolean): Problem {
  if (!(error instanceof MicrophoneError)) return "broken";
  if (error.cause === undefined) return secure ? "unsupported" : "insecure";

  const { name, message } = (error.cause ?? {}) as { name?: string; message?: string };
  switch (name) {
    case "NotAllowedError":
      // NOTE: Only Chrome tells these apart, and only in its message. If it
      // changes the words, we are back to "denied", which is still true.
      if (/dismissed/i.test(message ?? "")) return "dismissed";
      if (/by system/i.test(message ?? "")) return "deniedBySystem";
      return "denied";
    case "SecurityError":
      return "denied";
    case "NotFoundError":
      return "missing";
    // NOTE: No browser says for sure that the microphone is in use; these two
    // come for any microphone which does not start.
    case "NotReadableError":
    case "AbortError":
      return "busy";
    default:
      return "unknown";
  }
}

export function describeProblem(problem: Problem, platform: Platform): { title: string; steps: readonly string[] } {
  const { title, steps } = PROBLEM_TEXTS[problem];
  return { title, steps: "computer" in steps ? steps[platform] : steps };
}

/** The error with all its causes in one line, for bug reports. */
export function detailsOf(error: unknown): string {
  const parts: string[] = [];
  // NOTE: Limited, as an error can be its own cause.
  for (let current = error; current !== undefined && parts.length < 5; current = (current as Error | null)?.cause) {
    parts.push(String(current));
  }
  return parts.join(" ← ");
}

export interface MicrophoneHandlers {
  /** The microphone is gone for good and has to be opened again. */
  onLost(): void;
  onSilent(): void;
  /** The sound is back after `onSilent`. */
  onSoundAgain(): void;
}

// NOTE: Some browsers mute the microphone for a moment, e.g., at the start or
// when a headset is plugged in. That is no reason to alarm anybody.
export const SILENCE_MS = 1000;

/**
 * Watches the microphone while it is on, as the game would otherwise wait for
 * ever for a tone. Returns how to stop watching.
 */
export function watchMicrophone(
  track: Pick<MediaStreamTrack, "muted" | "readyState" | "addEventListener" | "removeEventListener">,
  { onLost, onSilent, onSoundAgain }: MicrophoneHandlers,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let silent = false;

  const onMute = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      silent = true;
      onSilent();
    }, SILENCE_MS);
  };
  const onUnmute = () => {
    clearTimeout(timer);
    if (silent) onSoundAgain();
    silent = false;
  };
  const stop = () => {
    clearTimeout(timer);
    track.removeEventListener("mute", onMute);
    track.removeEventListener("unmute", onUnmute);
    track.removeEventListener("ended", onEnded);
  };
  const onEnded = () => {
    stop();
    onLost();
  };

  track.addEventListener("mute", onMute);
  track.addEventListener("unmute", onUnmute);
  track.addEventListener("ended", onEnded);
  // The events may have come before we listened.
  if (track.readyState === "ended") onEnded();
  else if (track.muted) onMute();

  return stop;
}
