// All which is spoken in a language, from its texts, and how each file is called. It needs no chosen language, so `tools/voice/list.mjs` and the tests
// take it, too. Knows no browser.

import type { Texts } from "../language/current.ts";
import { fileNameOf } from "../stories/names.ts";

export interface Sentence {
  /** Of the file, without its ending. */
  name: string;
  text: string;
}

export const sentencesOf = ({ says, stories = {} }: Pick<Texts, "says" | "stories">): Sentence[] => [
  ...Object.entries(says).map(([name, text]) => ({ name, text })),
  ...Object.entries(stories).flatMap(([level, { before, after }]) => [{ name: fileNameOf(level, "before"), text: before }, { name: fileNameOf(level, "after"), text: after }]),
];
