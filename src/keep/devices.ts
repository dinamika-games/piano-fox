// Which browser this is, only for what `navigator.storage` cannot tell: whether it would ask the person, and whether the home screen helps.
// See docs/KEEPING.md.

export interface Browser {
  userAgent: string;
  maxTouchPoints: number;
  /** Only Safari has it. */
  standalone?: boolean;
}

/** An iPhone or iPad, with any browser. NOTE: The iPad calls itself a Mac, but no Mac has a touchscreen. */
export const isAppleTouch = ({ userAgent, maxTouchPoints }: Browser): boolean =>
  /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);

/** Opened from the home screen of an iPhone or iPad. */
export const isOnAppleHomeScreen = ({ standalone }: Browser): boolean => standalone === true;

/** Firefox shows a question; all others decide by themselves. On iPhone and iPad it is called "FxiOS", and is Safari inside. */
export const asksThePerson = ({ userAgent }: Browser): boolean => /Firefox\//.test(userAgent);
