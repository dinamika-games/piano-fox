// The game and the child take turns (DESIGN.md, section 8): what the microphone heard while the game
// itself sounded does not count. Which times these are, `src/sound/air.ts` knows.

/** From one moment on and before the other, on the clock of what the microphone hears. */
export interface Span {
  from: number;
  until: number;
  /** It is only the voice of the game. A clear strike or clap of the child is told even then, as `isOverVoice`. */
  isVoice?: true;
}

/**
 * Whether a strike at this moment may be the game itself. It goes by when it was struck, not by when
 * we hear of it: that is up to 0.3 s later, and the child may have begun by then.
 */
export const isWithin = (spans: readonly Span[], seconds: number): boolean => spans.some(({ from, until }) => seconds >= from && seconds < until);

/** Whether only the voice of the game sounded then: it is seldom taken for a clear strike, and hardly ever for a clear clap (docs/VOICE.md). */
export function isOnlyVoice(spans: readonly Span[], seconds: number): boolean {
  const all = spans.filter((span) => isWithin([span], seconds));
  return all.length > 0 && all.every(({ isVoice }) => isVoice);
}
