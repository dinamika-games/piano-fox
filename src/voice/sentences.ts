// All which the fox can say, each with a name: that of its file in `public/voice/`. The words are those which are shown, in
// `../texts.ts`, so they are written down only once. `tools/voice/make.py` makes the files from this list, and `test/voice.test.ts`
// tells which are missing or old. Knows no browser. See docs/VOICE.md.

import { OCTAVE, PIECES } from "../games/wrongtone.ts";
import {
  CONCERT_TEXTS, fill, GAME_TEXTS, HELLO_TEXTS, HELP_TEXTS, HIDE_TEXTS, HURDLES_TEXTS, LEVEL_TEXTS, LISTEN_TEXTS, NOTE_NAMES, RUN_TEXTS, STONES_TEXTS,
  TROUBLE_OFFER_TEXTS, TROUBLE_TEXTS, WHO_TEXTS, WRONG_TONE_TEXTS,
} from "../texts.ts";

type Texts = string | readonly Texts[] | { readonly [name: string]: Texts };

const { again: _button, ...hide } = HIDE_TEXTS;
/** In this order: a text which comes twice has the name of the first one, so it is spoken only once. */
const ALL: { readonly [name: string]: Texts } = {
  level: LEVEL_TEXTS.says,
  who: WHO_TEXTS.says,
  hello: HELLO_TEXTS.says,
  run: RUN_TEXTS,
  listen: LISTEN_TEXTS,
  concert: CONCERT_TEXTS,
  hide,
  stones: STONES_TEXTS,
  hurdles: HURDLES_TEXTS,
  trouble: TROUBLE_TEXTS,
  help: { keys: HELP_TEXTS.showKeys, button: HELP_TEXTS.showButton, hands: HELP_TEXTS.title },
  card: {
    unsure: TROUBLE_OFFER_TEXTS.title,
    offer: GAME_TEXTS.offer,
    late: GAME_TEXTS.late,
    ready: GAME_TEXTS.ready,
    readyByKey: GAME_TEXTS.readyByKey,
    noPiano: GAME_TEXTS.noPiano,
    turn: GAME_TEXTS.turn,
    asksAgain: GAME_TEXTS.asksAgain,
    done: GAME_TEXTS.done,
  },
};

/** What a `{…}` in a piece of `WRONG_TONE_TEXTS` can be. */
const VALUES: Readonly<Record<string, readonly (string | number)[]>> = {
  heard: NOTE_NAMES,
  wanted: NOTE_NAMES,
  count: Array.from({ length: OCTAVE - 1 }, (_, i) => i + 2),
};

export interface Sentence {
  /** Of the file, without its ending. */
  name: string;
  text: string;
}

/** Of small letters, numbers, dots and dashes, as some servers and disks mind the case. */
const nameOf = (parts: readonly string[]) =>
  parts.map((part) => part.replace("♯", "-sharp").replace(/([a-z])([A-Z])/g, "$1-$2").replaceAll(" ", "-").toLowerCase()).join(".");

function listAll(): Sentence[] {
  const found = new Map<string, string>();
  const add = (text: string, parts: readonly string[]) => {
    if (text !== "" && !found.has(text)) found.set(text, nameOf(parts));
  };
  const walk = (texts: Texts, parts: readonly string[]): void => {
    if (typeof texts === "string") add(texts, parts);
    else for (const [name, inner] of Object.entries(texts)) walk(inner, [...parts, name]);
  };
  walk(ALL, []);
  for (const [name, text] of Object.entries(WRONG_TONE_TEXTS)) {
    text.split(PIECES).forEach((piece, i) => {
      const gap = /\{(\w+)\}/.exec(piece)?.[1];
      if (gap === undefined) add(piece, ["tone", name, String(i + 1)]);
      else for (const value of VALUES[gap]) add(fill(piece, { [gap]: value }), ["tone", name, String(i + 1), String(value)]);
    });
  }
  return [...found].map(([text, name]) => ({ name, text }));
}

export const SENTENCES: readonly Sentence[] = listAll();
/** What a screen may say, for loading it before: these parts of the list above, and "tone" for the words about a wrong one. */
export type Part = "level" | "who" | "hello" | "run" | "listen" | "concert" | "hide" | "stones" | "hurdles" | "trouble" | "help" | "card" | "tone";
/** By the kind of its rules; what is not here has only the cards. */
const OF_GAMES: Readonly<Record<string, readonly Part[]>> = {
  song: ["run", "help", "tone", "trouble"],
  concert: ["concert", "run", "help", "tone", "trouble"],
  listen: ["listen"],
  reading: ["stones", "help", "tone", "trouble"],
  ear: ["hide", "trouble"],
  clapping: ["hurdles", "trouble"],
};

const names = new Map(SENTENCES.map(({ name, text }) => [text, name]));
const textsIn = (texts: Texts): string[] => (typeof texts === "string" ? [texts] : Object.values(texts).flatMap(textsIn));

/** NOTE: A text which is in several parts has its file under the name of the first one. */
export function filesFor(...parts: readonly Part[]): readonly string[] {
  const all = parts.flatMap((part) => (part === "tone" ? SENTENCES.filter(({ name }) => name.startsWith("tone.")).map(({ name }) => name) : textsIn(ALL[part]).flatMap((text) => names.get(text) ?? [])));
  return [...new Set(all)];
}

/** `kind` of `RulesChoice`. */
export const filesForGame = (kind: string): readonly string[] => filesFor(...(OF_GAMES[kind] ?? []), "card");

/** The longest first: "Listen!" may also begin a longer one. */
const byLength = [...SENTENCES].sort((one, other) => other.text.length - one.text.length);

/** The files to be played one after the other for a text on the screen; `undefined`: it cannot be spoken. */
export function filesOf(text: string): readonly string[] | undefined {
  const files: string[] = [];
  for (let rest = text; rest !== ""; ) {
    const whole = names.get(rest);
    if (whole !== undefined) return [...files, whole];
    const next = byLength.find((one) => rest.startsWith(`${one.text} `));
    if (next === undefined) return undefined;
    files.push(next.name);
    rest = rest.slice(next.text.length + 1);
  }
  return undefined;
}
