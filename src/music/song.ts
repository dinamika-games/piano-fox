// What the child plays, phrase by phrase, made of the text of a song: repeats written out,
// ties joined, all in beats. Knows no browser. How a song is written: songs/README.md.

import {
  type BarLine,
  type Ending,
  type Hand,
  type Place,
  readAbc,
  SongText,
  type WrittenItem,
  type WrittenNotes,
  type WrittenPhrase,
  type WrittenRest,
  type WrittenSong,
} from "./abc.ts";
import { loudnessOf } from "./dynamics.ts";

export { SongError } from "./abc.ts";

/** One key, struck once. */
export interface Note {
  /** The key of the piano as a MIDI number (60 is the middle C), as in `Played`. */
  key: number;
  hand: Hand;
  /** From 1, the thumb, to 5. */
  finger?: number;
  /** In beats from the start of its phrase. Equal for all that is struck together. */
  start: number;
  /** In beats, with all that is tied to it. */
  length: number;
  /** Where it is written: its note head first, then those which are tied to it. */
  places: Place[];
  /** How loud the game plays it, if not as usual, which is 1: `dynamics.ts`. */
  loudness?: number;
}

export interface Rest {
  hand: Hand;
  start: number;
  length: number;
  place: Place;
}

/** A phrase, as often as it is played: one which is repeated is there twice. */
export interface Phrase {
  /** Which of `written.phrases` it is. */
  written: number;
  /** In beats from the start of the song. */
  start: number;
  length: number;
  /** The beats before its first bar line, if it begins with an upbeat; otherwise 0. */
  upbeat: number;
  /** Beats per minute: slow for the first star, that of the song for the second. */
  tempo: { slow: number; song: number };
  /** By start, then from the lowest key up. */
  notes: Note[];
  rests: Rest[];
  /** Only in "The mill": the rests which are clapped, each once, where it begins. They have the place of the rest, and no key. */
  claps?: Note[];
  /** Only this hand plays, and the notes of the other one are only to be seen; without it, both. See `eachHandFirst`. */
  plays?: Hand;
  /** With `plays`, in beats from the start of the phrase: from here on, it is the turn of the other hand. See `turnsFirst`. */
  turnsAt?: number;
}

/** Whether rests are clapped between the keys, by the same child or by somebody beside it. */
export const hasClaps = ({ phrases }: Pick<Song, "phrases">): boolean => phrases.some(({ claps = [] }) => claps.length > 0);

/** Which notes of a phrase are to be played. */
export function playedIn({ notes, plays, turnsAt = Infinity }: Pick<Phrase, "notes" | "plays" | "turnsAt">): Note[] {
  return plays === undefined ? notes : notes.filter(({ hand, start }) => (hand === plays) === (start < turnsAt - 1e-6));
}

export interface Song {
  file: string;
  beatsPerBar: number;
  /** What lies between two beats when one counts slowly: halves, or thirds where a beat is a dotted note, as in 6/8. */
  partsPerBeat: 2 | 3;
  /** In the order in which they are played. */
  phrases: Phrase[];
  /** The text as it is written, for drawing it; also the titles, the world and the rights. */
  written: WrittenSong;
}

/** Reads a song. `file` is only for the messages of the `SongError`, which it throws. */
export function readSong(file: string, text: string): Song {
  const source = new SongText(file, text);
  const written = readAbc(source);
  compareHands(source, written);
  const [first, second] = written.hands.map(({ hand }) => play(source, written, hand));
  const beats = (length: number) => length / written.beat;
  const loudness = loudnessOf(written);
  const loud = ({ places: [{ from }] }: Note) => (loudness.has(from) ? { loudness: loudness.get(from) } : {});
  const phrases = first.map((phrase, i): Phrase => {
    const parts = second === undefined ? [phrase] : [phrase, second[i]];
    const notes = parts.flatMap((part) => part.notes).sort((a, b) => a.start - b.start || a.key - b.key);
    notes.forEach((note, n) => {
      const other = notes[n + 1];
      if (other?.start === note.start && other.key === note.key) source.fail(other.places[0].from, "Both hands strike this key at the same time.");
    });
    const tempo = written.phrases[phrase.written].tempo;
    return {
      written: phrase.written,
      start: beats(phrase.start),
      length: beats(phrase.length),
      upbeat: beats(phrase.upbeat),
      tempo: { slow: (written.slowTempo * tempo) / written.tempo, song: tempo },
      notes: notes.map((note) => ({ ...note, start: beats(note.start), length: beats(note.length), ...loud(note) })),
      rests: parts
        .flatMap((part) => part.rests)
        .sort((a, b) => a.start - b.start)
        .map((rest) => ({ ...rest, start: beats(rest.start), length: beats(rest.length) })),
    };
  });
  const partsPerBeat = Number.isInteger(Math.log2(written.beat)) ? 2 : 3;
  return { file, beatsPerBar: beats(written.meter.count / written.meter.unit), partsPerBeat, phrases, written };
}

/** The notes which are struck at the same moment, with one hand or both, by their start. */
export function struckTogether(notes: readonly Note[]): Note[][] {
  const groups = new Map<number, Note[]>();
  for (const note of notes) groups.set(note.start, [...(groups.get(note.start) ?? []), note]);
  return [...groups.values()];
}

/** Both lines of a phrase must have their bar lines at the same moments, and end together. */
function compareHands(source: SongText, { phrases, hands }: WrittenSong): void {
  if (hands.length < 2) return;
  const signsOf = ({ items }: WrittenPhrase, hand: Hand) => {
    let time = 0;
    const signs: { time: number; what: string; at: number }[] = [];
    let end = 0;
    for (const item of items[hand] ?? []) {
      if (item.kind === "bar") signs.push({ time, what: item.sign, at: item.place.from });
      else if (item.kind === "ending") signs.push({ time, what: `ending ${item.number}`, at: item.place.from });
      else time += item.length;
      end = item.place.to;
    }
    return [...signs, { time, what: "the end of the line", at: end }];
  };
  for (const phrase of phrases) {
    const right = signsOf(phrase, "right");
    const left = signsOf(phrase, "left");
    left.forEach((sign, i) => {
      // One of them is the end of its line, so there is a difference before either runs out.
      const other = right[i];
      if (sign.time === other.time && sign.what === other.what) return;
      const [here, there] = [sign, other].map(({ time, what }) => `${what === "the end of the line" ? what : `"${what}"`} after ${quarters(time)}`);
      source.fail(sign.at, `The two hands do not fit together: here is ${here}, but in the line of the right hand ${there}.`);
    });
  }
}

/** For the messages. */
function quarters(length: number): string {
  return `${length * 4} quarter note${length * 4 === 1 ? "" : "s"}`;
}

/** Of one hand; the times are in whole notes. */
interface PlayedPhrase {
  written: number;
  start: number;
  length: number;
  upbeat: number;
  notes: Note[];
  rests: Rest[];
}

type Step = { item: WrittenItem; phrase: number };

function play(source: SongText, written: WrittenSong, hand: Hand): PlayedPhrase[] {
  const steps = written.phrases.flatMap(({ items }, phrase) => (items[hand] ?? []).map((item): Step => ({ item, phrase })));
  const player = new Player(source, hand, written.meter);
  for (const { item, phrase, fresh } of inOrder(source, steps)) {
    if (item.kind === "bar") player.bar(item);
    else player.sound(item, phrase, fresh);
  }
  return player.finish();
}

/**
 * The steps in the order in which they are played, with the repeats; `fresh` marks the first
 * one after a ":|", where a new phrase begins even within a line.
 */
function* inOrder(source: SongText, steps: Step[]): Generator<{ item: Exclude<WrittenItem, Ending>; phrase: number; fresh: boolean }> {
  /** Where a repeat goes back to. Without "|:", that is the beginning, but only once. */
  let from: number | undefined = 0;
  let opened: BarLine | undefined;
  let second = false;
  let fresh = false;
  /** An ending 2 may only follow here. */
  let afterFirstEnding = -1;
  for (let i = 0; i < steps.length; i++) {
    const { item, phrase } = steps[i];
    if (item.kind === "ending") {
      if (item.number === 2) {
        if (i !== afterFirstEnding) source.fail(item.place.from, 'A second ending must follow right after the ":|" of the first one.');
      } else {
        if (from === undefined) source.fail(item.place.from, 'This ending belongs to no repeat: "|:" is missing.');
        const close = steps.findIndex((step, n) => n > i && step.item.kind === "bar" && [":|", "::"].includes(step.item.sign));
        const sign = steps[close]?.item;
        const next = steps[close + 1]?.item;
        if (sign?.kind !== "bar" || sign.sign !== ":|" || next?.kind !== "ending" || next.number !== 2) {
          source.fail(item.place.from, 'After the first ending, ":|2" with the second one must follow.');
        }
        afterFirstEnding = close + 1;
        if (second) {
          i = close;
          second = false;
          from = undefined;
          opened = undefined;
        }
      }
      continue;
    }
    yield { item, phrase, fresh: fresh && item.kind !== "bar" };
    if (item.kind !== "bar") {
      fresh = false;
      continue;
    }
    if (item.sign === ":|" || item.sign === "::") {
      if (from === undefined) source.fail(item.place.from, 'Where does this repeat begin? "|:" is missing.');
      fresh = true;
      if (!second) {
        second = true;
        i = from - 1;
        continue;
      }
      second = false;
      from = undefined;
      opened = undefined;
    }
    if (item.sign === "|:" || item.sign === "::") {
      if (opened !== undefined) source.fail(item.place.from, 'The repeat before this one does not end: ":|" is missing.');
      from = i + 1;
      opened = item;
    }
  }
  if (opened !== undefined) source.fail(opened.place.from, 'This repeat does not end: ":|" is missing.');
}

interface WrongBar {
  /** Where its bar line is. */
  at: number;
  length: number;
  /** It was right the first time, but not when repeated. */
  repeated: boolean;
}

/** Puts the notes of one hand one after the other, and checks the bars and ties. */
class Player {
  private readonly source: SongText;
  private readonly hand: Hand;
  private readonly full: number;
  private readonly meter: string;

  private readonly phrases: PlayedPhrase[] = [];
  private now = 0;
  /** Since the last bar line. */
  private inBar = 0;
  /** The length of the first bar if it is not complete; `undefined` during the first bar. */
  private upbeat: number | undefined;
  /** A bar which is too short: only the last one may be. */
  private short: WrongBar | undefined;
  /** Where the bar lines were which have been played, to notice a repetition. */
  private readonly passed = new Set<number>();
  /** The notes held on into what comes next, by key. */
  private held = new Map<number, Note>();

  constructor(source: SongText, hand: Hand, meter: { count: number; unit: number }) {
    this.source = source;
    this.hand = hand;
    this.full = meter.count / meter.unit;
    this.meter = `M:${meter.count}/${meter.unit}`;
  }

  sound(item: WrittenNotes | WrittenRest, written: number, fresh: boolean): void {
    if (this.short !== undefined) this.failBar(this.short);
    let phrase = this.phrases.at(-1);
    if (phrase === undefined || phrase.written !== written || fresh) {
      this.expectNothingHeld("A tie cannot go on into the next phrase, as each phrase is also played alone.");
      phrase = { written, start: this.now, length: 0, upbeat: this.inBar === 0 ? 0 : this.full - this.inBar, notes: [], rests: [] };
      this.phrases.push(phrase);
    }
    const start = this.now - phrase.start;
    const { length } = item;
    if (item.kind === "rest") {
      this.expectNothingHeld("After this tie comes a rest instead of the same note.");
      phrase.rests.push({ hand: this.hand, start, length, place: item.place });
    } else {
      const held = new Map<number, Note>();
      for (const { key, finger, tied, place } of item.notes) {
        let note = this.held.get(key);
        if (note === undefined) {
          note = { key, hand: this.hand, finger, start, length, places: [place] };
          phrase.notes.push(note);
        } else {
          if (finger !== undefined) this.source.fail(place.from, "This note is held by a tie and not struck again, so it needs no finger.");
          note.length += length;
          note.places.push(place);
          this.held.delete(key);
        }
        if (tied) held.set(key, note);
      }
      this.expectNothingHeld("After this tie, the same note must follow.");
      this.held = held;
    }
    phrase.length += length;
    this.now += length;
    this.inBar += length;
  }

  bar({ sign, place }: BarLine): void {
    const repeated = this.passed.has(place.from);
    this.passed.add(place.from);
    // As between a line which ends with a bar line, and one which begins with "|:".
    if (this.inBar === 0) return;
    if (this.inBar > this.full) this.failBar({ at: place.from, length: this.inBar, repeated });
    if (this.upbeat === undefined) {
      this.upbeat = this.inBar < this.full ? this.inBar : 0;
      this.phrases[0].upbeat = this.upbeat;
    } else if (this.inBar < this.full) {
      // Around a repeat, a bar may be cut into two parts, which the jump puts together.
      if (sign.includes(":")) return;
      this.short = { at: place.from, length: this.inBar, repeated };
      return;
    }
    this.inBar = 0;
  }

  finish(): PlayedPhrase[] {
    this.expectNothingHeld("After this tie, the song ends.");
    if (this.phrases.length === 0) this.source.fail(this.source.text.length, "There are no notes.");
    // The last bar and the upbeat make one full bar together.
    if (this.inBar !== 0 && this.inBar + (this.upbeat ?? 0) !== this.full) {
      this.failBar(this.short ?? { at: this.source.text.trimEnd().length, length: this.inBar, repeated: false });
    }
    return this.phrases;
  }

  private expectNothingHeld(problem: string): void {
    for (const note of this.held.values()) this.source.fail(note.places[note.places.length - 1].from, problem);
  }

  private failBar({ at, length, repeated }: WrongBar): never {
    const much = length > this.full ? "long" : "short";
    this.source.fail(
      at,
      `The bar which ends here is too ${much}: it has ${quarters(length)}, but ${this.meter} needs ${quarters(this.full)}. ` +
        (repeated
          ? "It is so when it is repeated: the end of the repeated part and its beginning must fit together."
          : "Only the first bar may be shorter, as an upbeat, and then the last one by as much."),
    );
  }
}
