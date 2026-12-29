// Browsers let a page sound only after a tap or a key. And a call, or switching to another app, may silence it again, so that the
// next tap has to start it once more. What counts as a tap, and where that is written: docs/LEVEL.md, "The screen and the sound".

/**
 * One of these comes with each tap which counts (HTML Standard, "activation triggering input event"): for a finger only when it is
 * lifted, and never the key Escape. "click" is for what is pressed without either, as by a screen reader.
 */
export const TAPS = ["pointerup", "touchend", "keydown", "click"] as const;

/** In milliseconds. A clock which stands still for so long, though the sound "runs", does not run. */
const STUCK = 1000;
/** Most often, it has moved by then, so a game goes on without a wait which one would notice. */
const LOOK = 5;

type Startable = Pick<AudioContext, "currentTime" | "state" | "resume" | "suspend">;
type Page = EventTarget & { readonly hidden?: boolean };

const looking = new WeakMap<Startable, Promise<void>>();

/**
 * Resolves as soon as the sound really runs. To be called by a tap; before one, or during a call, it may take for ever or fail.
 *
 * NOTE: After a page of Safari was in the background, the state may be "running" while the clock stands still, until it is suspended
 * and resumed (WebKit bug 263627). So we look at the clock and not only at the state.
 */
export async function startSound(context: Startable): Promise<void> {
  // NOTE: Nothing may be awaited before this, or the tap does not count any more.
  if (context.state !== "running") await context.resume();
  let look = looking.get(context);
  if (look === undefined) {
    look = unfreeze(context).finally(() => looking.delete(context));
    looking.set(context, look);
  }
  await look;
}

async function unfreeze(context: Startable): Promise<void> {
  const before = context.currentTime;
  for (const began = performance.now(); performance.now() - began < STUCK; ) {
    await new Promise((resolve) => setTimeout(resolve, LOOK));
    if (context.currentTime !== before || context.state !== "running") return;
  }
  await context.suspend();
  await context.resume();
}

/** Starts the sound at the first tap, and again whenever it was interrupted. Returns how to end that. */
export function startWithTap(context: Startable, page: Page = document): () => void {
  const start = () => {
    if (context.state === "closed") return;
    // NOTE: Not awaited by anybody: without a tap which counts, some browsers never answer, and during a call they refuse.
    startSound(context).catch(() => {});
  };
  const onVisibility = () => {
    // Once it was allowed, most browsers need no further tap.
    if (page.hidden === false) start();
  };
  for (const tap of TAPS) page.addEventListener(tap, start, { capture: true });
  page.addEventListener("visibilitychange", onVisibility);
  start();
  return () => {
    for (const tap of TAPS) page.removeEventListener(tap, start, { capture: true });
    page.removeEventListener("visibilitychange", onVisibility);
  };
}
