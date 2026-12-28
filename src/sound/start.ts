// Browsers let a page sound only after a tap or a key. And a call, or switching to another app,
// may silence it again, so that the next tap has to start it once more.

/** NOTE: What counts as a tap differs: for a finger, only when it is lifted. */
const TAPS = ["pointerup", "touchend", "keydown", "click"] as const;

/** Starts the sound at the first tap, and again whenever it was interrupted. Returns how to end that. */
export function startWithTap(context: AudioContext, page: EventTarget = document): () => void {
  const start = () => {
    if (context.state === "running" || context.state === "closed") return;
    // NOTE: Not awaited by anybody: without a tap which counts, some browsers never answer.
    context.resume().catch(() => {});
  };
  for (const tap of TAPS) page.addEventListener(tap, start, { capture: true });
  start();
  return () => {
    for (const tap of TAPS) page.removeEventListener(tap, start, { capture: true });
  };
}
