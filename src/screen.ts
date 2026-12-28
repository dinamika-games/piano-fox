// Keeps the screen on, as nobody touches it at the piano or during the measurement.

/** Returns how to let the screen turn off again. */
export function keepScreenOn(onRefused: () => void = () => {}): () => void {
  let lock: WakeLockSentinel | undefined;
  let released = false;
  const request = async () => {
    // NOTE: Older browsers do not have it, and one with a low battery refuses.
    const got = await navigator.wakeLock.request("screen");
    if (released) {
      void got.release();
      return;
    }
    lock = got;
    got.addEventListener("release", () => {
      if (!released) onRefused();
    });
  };
  const ask = () => {
    request().catch(() => {
      if (!released) onRefused();
    });
  };
  // The browser takes it back when the page goes to the background.
  const onVisibility = () => {
    if (!document.hidden) ask();
  };
  ask();
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    released = true;
    document.removeEventListener("visibilitychange", onVisibility);
    void lock?.release();
  };
}
