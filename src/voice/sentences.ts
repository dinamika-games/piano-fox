// All which the fox can say aloud, `SAYS` in `../texts.ts`, and which of it each screen needs. The name of a phrase is that of its file in
// `public/voice/`. `tools/voice/make.py` makes the files from this list, and `test/voice.test.ts` tells which are missing or old. Knows no
// browser. See docs/VOICE.md.

import { CONCERT_TEXTS, GAME_TEXTS, HELLO_TEXTS, HIDE_TEXTS, HURDLES_TEXTS, LEVEL_TEXTS, LISTEN_TEXTS, RUN_TEXTS, SAYS, STONES_TEXTS, WHO_TEXTS } from "../texts.ts";

type Texts = string | readonly Texts[] | { readonly [name: string]: Texts };

export interface Sentence {
  /** Of the file, without its ending. */
  name: string;
  text: string;
}
export const SENTENCES: readonly Sentence[] = Object.entries(SAYS).map(([name, text]) => ({ name, text }));

const names = new Map(SENTENCES.map(({ name, text }) => [text, name]));
/** The file for a text on the screen; `undefined`: it is only shown. */
export const fileOf = (text: string): string | undefined => names.get(text);

const { again: _button, ...hide } = HIDE_TEXTS;
/** What each screen may say. */
const PARTS = {
  level: LEVEL_TEXTS.says,
  who: WHO_TEXTS.says,
  hello: HELLO_TEXTS.says,
  card: [GAME_TEXTS.offer, GAME_TEXTS.asksAgain, GAME_TEXTS.done],
  song: RUN_TEXTS,
  concert: CONCERT_TEXTS,
  listen: LISTEN_TEXTS,
  reading: STONES_TEXTS,
  ear: hide,
  clapping: [HURDLES_TEXTS, GAME_TEXTS.ready, GAME_TEXTS.readyByKey],
} satisfies Record<string, Texts>;
export type Part = keyof typeof PARTS;

const textsIn = (texts: Texts): string[] => (typeof texts === "string" ? [texts] : Object.values(texts).flatMap(textsIn));

/** For loading them before. */
export const filesFor = (...parts: readonly Part[]): readonly string[] => [...new Set(parts.flatMap((part) => textsIn(PARTS[part]).flatMap((text) => names.get(text) ?? [])))];

/** `kind` of `RulesChoice`; what has no words of its own has only the cards. */
export const filesForGame = (kind: string): readonly string[] => filesFor(...(kind in PARTS ? [kind as Part] : []), "card");
