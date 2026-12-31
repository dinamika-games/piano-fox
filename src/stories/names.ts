// What a story is called. Knows no browser. See `stories.ts`.

export type Moment = "before" | "after";
/** By `nameOfLevel`. */
export type Stories = Readonly<Record<string, Readonly<Record<Moment, string>>>>;

/** The name of its file, in the folder of the voice. */
export const fileNameOf = (level: string, moment: Moment): string => `story-${level}-${moment}`;
