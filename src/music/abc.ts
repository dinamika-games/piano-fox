// Reads the text of a song as it is written: the fields at its top, and line by line the
// notes, rests and bar lines. `song.ts` makes of it what the child plays.
//
// The songs are in ABC notation; songs/README.md documents which part of it we use. We follow
// the ABC standard 2.1 (Walshaw, 2011; see docs/REFERENCES.md), but are stricter: what is
// unclear or not used in our songs is an error with its place, and never skipped. A song read
// wrongly would tell a child that right notes are wrong.

export type Hand = "right" | "left";
export type Clef = "treble" | "bass";

/** A part of the text of the file, by its characters; `to` is the first one after it. */
export interface Place {
  from: number;
  to: number;
}

// NOTE: All lengths in this file are in whole notes. They are multiples of 1/64, which a
// number in JavaScript holds exactly, so they can be added and compared.

export interface WrittenNote {
  /** The key of the piano as a MIDI number (60 is the middle C). */
  key: number;
  /** Where it stands on the staff: the letter, and the octave (that of the middle C is 4). */
  letter: string;
  octave: number;
  /** The sign written before it, if any: double flat to double sharp are -2 to 2, 0 is ♮. */
  accidental?: number;
  finger?: number;
  /** Held on into the next note. */
  tied: boolean;
  /** The note in the text with its accidental, without its finger. */
  place: Place;
}

interface Written {
  /** Dynamics and the like before it, as named by ABC: "p", "<(", "fermata". */
  marks: string[];
  place: Place;
}

/** One note, or several which one hand strikes together. */
export interface WrittenNotes extends Written {
  kind: "notes";
  notes: WrittenNote[];
  length: number;
  /** Written without a space before the next one, so short notes share a beam. */
  beamed: boolean;
  slursOpened: number;
  slursClosed: number;
}

export interface WrittenRest extends Written {
  kind: "rest";
  length: number;
}

export interface BarLine extends Written {
  kind: "bar";
  sign: "|" | "||" | "|]" | "|:" | ":|" | "::";
}

/** Here begins the first or the second ending of a repeated part. */
export interface Ending extends Written {
  kind: "ending";
  number: 1 | 2;
}

export type WrittenItem = WrittenNotes | WrittenRest | BarLine | Ending;

/** One phrase, as it stands in the text: one line for each hand. */
export interface WrittenPhrase {
  /** In beats per minute, for the second star. */
  tempo: number;
  /** For each hand of the song. */
  items: Partial<Record<Hand, WrittenItem[]>>;
}

/** Who wrote the melody. Without `died`, it is traditional. */
export interface Composer {
  name: string;
  died?: number;
}

/** One place where a rule for the songs (`tools/songs/`) does not count. */
export interface Exception {
  rule: string;
  /** The number of the bar as written, 0 for an upbeat; none if it is for the whole song. */
  bar?: number;
  reason: string;
  /** Where it is in the text. */
  at: number;
}

export interface WrittenSong {
  /** From 1 on, both. */
  world: number;
  level: number;
  /** The first is the main one. */
  titles: string[];
  composers: Composer[];
  origin?: string;
  /** The old editions with which the melody was compared. */
  sources: string[];
  /** What was looked at to be sure of the rights, for the songs which need special care. */
  rights: string[];
  /** Where the song may break a rule of its world, for the tests of the songs. */
  exceptions: Exception[];
  /** Sharps in the key signature; flats are negative. */
  sharps: number;
  /** As written: 6/8 is `{ count: 6, unit: 8 }`. */
  meter: { count: number; unit: number };
  /** The length of what one counts: a quarter, or a dotted quarter in 6/8. */
  beat: number;
  /** In beats per minute, for the first star. */
  slowTempo: number;
  /** In beats per minute, at the beginning, for the second star. */
  tempo: number;
  hands: { hand: Hand; clef: Clef }[];
  phrases: WrittenPhrase[];
}

/** What is wrong in the text of a song, for the person who writes it. */
export class SongError extends Error {
  readonly file: string;
  /** From 1 on, both. */
  readonly line: number;
  readonly column: number;

  constructor(problem: string, file: string, line: number, column: number) {
    super(`${file}:${line}:${column}: ${problem}`);
    this.name = "SongError";
    this.file = file;
    this.line = line;
    this.column = column;
  }
}

/** The text of a song, and how to complain about a part of it. */
export class SongText {
  readonly file: string;
  readonly text: string;

  constructor(file: string, text: string) {
    this.file = file;
    this.text = text;
  }

  fail(at: number, problem: string): never {
    const before = this.text.slice(0, at).split("\n");
    throw new SongError(problem, this.file, before.length, before[before.length - 1].length + 1);
  }
}

const VOICES: Record<string, Hand> = { RH: "right", LH: "left" };

const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** In this order, a key signature gets its sharps; its flats in the opposite one. */
const SHARPS = "FCGDAEB";
/** The sharps which a mode has more than major on the same first note. */
const MODES: Record<string, number> = {
  "": 0, maj: 0, ion: 0, lyd: 1, mix: -1, dor: -2, m: -3, min: -3, aeo: -3, phr: -4, loc: -5,
};
const ACCIDENTALS: Record<string, number> = { __: -2, _: -1, "=": 0, "^": 1, "^^": 2 };

/** What may stand between two "!", apart from the fingers. */
const MARKS = [
  "pp", "p", "mp", "mf", "f", "ff", "sfz",
  "<(", "<)", ">(", ">)", "crescendo(", "crescendo)", "diminuendo(", "diminuendo)",
  ">", "accent", "tenuto", "fermata",
];

interface Line {
  at: number;
  /** Without the comment and the spaces at its end. */
  text: string;
  /** Nothing at all is written there, not even a comment. */
  empty: boolean;
}

function linesOf(text: string): Line[] {
  let at = 0;
  return text.split("\n").map((whole) => {
    const line = {
      at,
      // NOTE: What begins with "%%" is an instruction, not a comment.
      text: whole.replace(/(?!^%%)(?<!\\|^%)%.*/s, "").trimEnd(),
      empty: whole.trim() === "",
    };
    at += whole.length + 1;
    return line;
  });
}

export function readAbc(source: SongText): WrittenSong {
  const lines = linesOf(source.text);
  if (!/^\uFEFF?%abc-2\.1\s*$/.test(source.text.split("\n")[0])) source.fail(0, 'The first line must be "%abc-2.1".');
  // An ABC program stops at the first empty line, so nothing may be lost behind it.
  const firstEmpty = lines.findIndex(({ empty }) => empty);
  if (firstEmpty >= 0 && lines.slice(firstEmpty).some(({ empty }) => !empty)) {
    source.fail(lines[firstEmpty].at, 'A song in ABC ends at an empty line. Write "%" to leave some space.');
  }
  const written = lines.filter(({ text }) => text !== "");
  const keyLine = written.findIndex(({ text }) => text.startsWith("K:"));
  if (keyLine < 0) source.fail(source.text.length, 'The key is missing, e.g., "K:C". It is the last field before the music.');
  const { song, unit } = readHeader(source, written.slice(0, keyLine + 1));
  song.phrases = readBody(source, written.slice(keyLine + 1), song, unit);
  return song;
}

interface Field {
  value: string;
  /** Where the line begins. */
  at: number;
}

function readHeader(source: SongText, lines: Line[]): { song: WrittenSong; unit: number } {
  const fields = new Map<string, Field[]>();
  let last: Field | undefined;
  for (const { at, text } of lines) {
    const match = /^(?:%%piano-fox:([\w-]+)|([A-Za-z+]):|%%(score)\b)\s*(.*)$/.exec(text);
    if (match === null) source.fail(at, 'Before "K:", each line must be a field, "%%score" or "%%piano-fox:", e.g., "T:Hot Cross Buns".');
    const name = match[1] ?? match[2] ?? match[3];
    const value = match[4].replaceAll("\\%", "%");
    if (name === "+") {
      if (last === undefined) source.fail(at, '"+:" continues the field above it, but there is none.');
      last.value += ` ${value}`;
      continue;
    }
    if (!KNOWN_FIELDS.includes(name)) source.fail(at, `"${text.slice(0, text.indexOf(":") + 1)}" is not used in our songs, see songs/README.md.`);
    if (value === "") source.fail(at, "Something is missing after the colon.");
    last = { value, at };
    fields.set(name, [...(fields.get(name) ?? []), last]);
  }

  const end = lines[lines.length - 1].at;
  const all = (name: string, example: string): Field[] =>
    fields.get(name) ?? source.fail(end, `A line is missing before "K:", e.g., "${example}".`);
  const one = (name: string, example: string): Field => {
    const found = all(name, example);
    if (found.length > 1) source.fail(found[1].at, "This may be there only once.");
    return found[0];
  };
  const numberOf = ({ value, at }: Field, low: number, high: number): number => {
    const number = /^\d+$/.test(value) ? Number(value) : Number.NaN;
    if (!(number >= low && number <= high)) source.fail(at, `"${value}" must be a number from ${low} to ${high}.`);
    return number;
  };

  const number = one("X", "X:101");
  const titles = all("T", "T:Hot Cross Buns");
  if (lines[0].at !== number.at || lines[1].at !== titles[0].at) {
    source.fail(lines[0].at, 'ABC wants "X:" first, then "T:" with the title.');
  }
  const world = numberOf(one("world", "%%piano-fox:world 1"), 1, 5);
  const level = numberOf(one("level", "%%piano-fox:level 1"), 1, 10);
  if (numberOf(number, 1, 999) !== world * 100 + level) {
    source.fail(number.at, `In world ${world}, level ${level} it must be "X:${world * 100 + level}".`);
  }

  if (!all("Z", "Z:abc-copyright CC0 1.0").some(({ value }) => /^abc-copyright\s+CC0\b/.test(value))) {
    source.fail(end, 'Our arrangement must be free for all: add "Z:abc-copyright CC0 1.0".');
  }

  const meterField = one("M", "M:4/4");
  const meterMatch = /^(\d+)\/([248]|16)$/.exec(meterField.value === "C" ? "4/4" : meterField.value === "C|" ? "2/2" : meterField.value);
  if (meterMatch === null || Number(meterMatch[1]) === 0) source.fail(meterField.at, `We do not know the meter "${meterField.value}"; write it like "M:3/4".`);
  const meter = { count: Number(meterMatch[1]), unit: Number(meterMatch[2]) };

  const unitField = one("L", "L:1/4");
  const unitMatch = /^1\/([1248]|16)$/.exec(unitField.value);
  if (unitMatch === null) source.fail(unitField.at, 'The length of a note without a number must be "L:1/4", "L:1/8" or "L:1/16".');

  const tempoField = one("Q", "Q:1/4=100");
  const { beat, tempo } = readTempo(source, tempoField);
  const bar = meter.count / meter.unit;
  const compound = meter.count > 3 && meter.count % 3 === 0 && meter.unit >= 8;
  if (!Number.isInteger(bar / beat) || (compound && beat === 1 / 4)) {
    source.fail(tempoField.at, `Such beats do not fit into M:${meter.count}/${meter.unit}${compound ? ', where one counts dotted quarters: "Q:3/8=60"' : ""}.`);
  }
  const slow = one("slow-tempo", "%%piano-fox:slow-tempo 60");
  const slowTempo = numberOf(slow, 20, 300);
  if (slowTempo > tempo) source.fail(slow.at, `The slow tempo of the first star must not be above that of "Q:", ${tempo}.`);

  const hands = all("V", "V:RH clef=treble").map(({ value, at }) => {
    const match = /^(RH|LH)\s+clef=(treble|bass)$/.exec(value);
    if (match === null) source.fail(at, 'Write "V:RH clef=treble" for the right hand, "V:LH clef=bass" for the left one.');
    return { hand: VOICES[match[1]], clef: match[2] as Clef };
  });
  const order = hands.map(({ hand }) => hand).join(" ");
  if (!["right", "left", "right left"].includes(order)) {
    source.fail(all("V", "")[1].at, 'Each hand is there only once, "V:RH" before "V:LH".');
  }
  const score = fields.get("score");
  if (hands.length === 2 && score === undefined) source.fail(end, 'For two hands, add "%%score {RH | LH}", which joins the two staffs.');
  if (score !== undefined && (hands.length === 1 || !/^\{\s*RH\s*\|\s*LH\s*\}$/.test(score[0].value))) {
    source.fail(score[0].at, 'With two hands, this must be "%%score {RH | LH}"; with one, leave it out.');
  }

  return {
    song: {
      world,
      level,
      titles: titles.map(({ value }) => value),
      composers: all("C", "C:Trad.").map((field) => readComposer(source, field)),
      origin: fields.get("O")?.map(({ value }) => value).join("; "),
      sources: all("B", "B:Author, Title (place, year), page").map(({ value }) => value),
      rights: fields.get("rights")?.map(({ value }) => value) ?? [],
      exceptions: fields.get("exception")?.map((field) => readException(source, field)) ?? [],
      sharps: readKey(source, one("K", "K:C")),
      meter,
      beat,
      slowTempo,
      tempo,
      hands,
      phrases: [],
    },
    unit: 1 / Number(unitMatch[1]),
  };
}

const KNOWN_FIELDS = [..."XTCOBSFZNHRMLQVK", "score", "world", "level", "slow-tempo", "rights", "exception"];

function readTempo(source: SongText, { value, at }: Field): { beat: number; tempo: number } {
  const match = /^(?:"[^"]*"\s*)?(1\/2|1\/4|1\/8|3\/8)\s*=\s*(\d+)(?:\s*"[^"]*")?$/.exec(value);
  if (match === null) source.fail(at, 'Write the tempo like "Q:1/4=100": 100 quarter notes a minute, or "Q:3/8=60" in 6/8.');
  const [count, unit] = match[1].split("/").map(Number);
  const tempo = Number(match[2]);
  if (tempo < 20 || tempo > 300) source.fail(at, `${tempo} beats a minute cannot be right.`);
  return { beat: count / unit, tempo };
}

function readComposer(source: SongText, { value, at }: Field): Composer {
  if (/^trad(\.|itional)?$/i.test(value)) return { name: "Trad." };
  const match = /^(.+?)\s*\((?:[^()]*[-–]\s*|died\s+)(\d{4})\)$/.exec(value);
  if (match === null) {
    source.fail(at, 'The year of death is missing: "C:Ludwig van Beethoven (1770-1827)", or "(died 1827)". If nobody knows who wrote it: "C:Trad."');
  }
  return { name: match[1], died: Number(match[2]) };
}

function readException(source: SongText, { value, at }: Field): Exception {
  const match = /^([a-z-]+)(?:\s+bar\s+(\d+))?\s*:\s*(.+)$/.exec(value);
  if (match === null) source.fail(at, 'Write an exception with its rule, its bar and the reason: "%%piano-fox:exception span bar 6: The C may be left early".');
  return { rule: match[1], bar: match[2] === undefined ? undefined : Number(match[2]), reason: match[3], at };
}

function readKey(source: SongText, { value, at }: Field): number {
  const match = /^([A-G])([#b]?)\s*([A-Za-z]*)$/.exec(value);
  // NOTE: Of a mode, only the first three letters count (standard, 3.1.14).
  const mode = match === null ? undefined : MODES[match[3].toLowerCase().slice(0, 3)];
  if (match === null || mode === undefined) source.fail(at, `We do not know the key "${value}"; write it like "K:G", "K:Bb", "K:Am" or "K:D dorian".`);
  const sharps = SHARPS.indexOf(match[1]) - 1 + (match[2] === "#" ? 7 : match[2] === "b" ? -7 : 0) + mode;
  if (Math.abs(sharps) > 7) source.fail(at, `"${value}" would need more than seven sharps or flats.`);
  return sharps;
}

function readBody(source: SongText, lines: Line[], song: WrittenSong, unit: number): WrittenPhrase[] {
  const phrases: WrittenPhrase[] = [];
  const readers = song.hands.map(({ hand }) => ({ hand, reader: new LineReader(source, song, unit) }));
  let tempo = song.tempo;
  /** Whose line comes next. */
  let turn = 0;
  /** The last line ended with "\", so this one belongs to it. */
  let open: WrittenItem[] | undefined;
  for (const { at, text } of lines) {
    if (text.startsWith("Q:")) {
      if (turn !== 0 || open !== undefined) source.fail(at, "The tempo can change only between two phrases.");
      const changed = readTempo(source, { value: text.slice(2).trim(), at });
      if (changed.beat !== song.beat) source.fail(at, 'The tempo must count the same notes as the "Q:" at the top.');
      tempo = changed.tempo;
      continue;
    }
    if (/^([A-Za-z+]:|%%)/.test(text)) source.fail(at, 'After "K:", only the music and "Q:" may follow.');

    const start = /^\s*\[V:\s*(\w+)\s*\]/.exec(text);
    let items = open;
    if (items === undefined) {
      const wanted = song.hands[turn].hand;
      const name = wanted === "right" ? "RH" : "LH";
      if (start === null || VOICES[start[1]] !== wanted) source.fail(at, `This line must begin with "[V:${name}]". Each phrase is one line for each hand.`);
      if (turn === 0) phrases.push({ tempo, items: {} });
      items = [];
      phrases[phrases.length - 1].items[wanted] = items;
      readers[turn].reader.startPhrase();
    } else if (start !== null) {
      source.fail(at, 'The line above ends with "\\", so this one continues it and must not begin with a hand.');
    }
    const continued = text.endsWith("\\");
    items.push(...readers[turn].reader.read(at, start?.[0].length ?? 0, continued ? text.slice(0, -1) : text));
    open = continued ? items : undefined;
    if (!continued) turn = (turn + 1) % song.hands.length;
  }
  if (open !== undefined) source.fail(source.text.length, 'The last line ends with "\\", but nothing follows.');
  if (turn !== 0) source.fail(source.text.length, "The last phrase has no line for the left hand.");
  if (phrases.length === 0) source.fail(source.text.length, "There are no notes.");
  return phrases;
}

/** Reads the music of one hand, line after line. */
class LineReader {
  private readonly source: SongText;
  private readonly signature: Record<string, number> = {};
  private readonly unit: number;
  private readonly bar: number;

  /** The accidentals in this bar, by letter and octave. */
  private altered = new Map<string, number>();
  /** Letters with an accidental in this bar, but on the line above. */
  private outOfSight = new Set<string>();
  /** The notes held on into the next ones, with their accidentals. */
  private held = new Map<string, number>();

  private line = "";
  private lineAt = 0;
  private at = 0;

  constructor(source: SongText, { sharps, meter }: WrittenSong, unit: number) {
    this.source = source;
    this.unit = unit;
    this.bar = meter.count / meter.unit;
    for (const letter of SHARPS) this.signature[letter] = 0;
    for (const letter of sharps > 0 ? SHARPS.slice(0, sharps) : SHARPS.slice(7 + sharps)) this.signature[letter] = Math.sign(sharps);
  }

  startPhrase(): void {
    for (const name of this.altered.keys()) this.outOfSight.add(name[0]);
    this.altered.clear();
  }

  read(lineAt: number, start: number, line: string): WrittenItem[] {
    this.line = line;
    this.lineAt = lineAt;
    this.at = start;
    const items: WrittenItem[] = [];
    let finger: number | undefined;
    let marks: string[] = [];
    let slursOpened = 0;
    for (;;) {
      const spaced = /\s/.test(this.take(/[\s`]+/y) ?? "");
      const last = items.at(-1);
      if (spaced && last?.kind === "notes") last.beamed = false;
      if (this.at >= this.line.length) break;
      const from = this.at;

      const mark = this.take(/![^!\s]*!|\./y);
      if (mark !== undefined) {
        const name = mark === "." ? "staccato" : mark.slice(1, -1);
        if (/^[1-5]$/.test(name)) finger = Number(name);
        else if (name === "staccato" || MARKS.includes(name)) marks.push(name);
        else this.fail(from, `We do not know the mark "${mark}". Fingers are !1! to !5!.`);
        continue;
      }
      if (this.take(/\((?!\d)/y) !== undefined) {
        slursOpened++;
        continue;
      }
      if (this.take(/\)/y) !== undefined) {
        if (last?.kind !== "notes") this.fail(from, "A slur must end right after a note.");
        last.slursClosed++;
        continue;
      }

      const item = this.bars(marks) ?? this.rest(marks) ?? this.notes(marks, finger, slursOpened);
      if (item === undefined) this.unknown();
      if (item[0].kind !== "notes" && (finger !== undefined || slursOpened > 0)) this.fail(from, "A finger or a slur must stand before a note.");
      if (item[0].kind !== "notes" && last?.kind === "notes") last.beamed = false;
      items.push(...item);
      finger = undefined;
      marks = [];
      slursOpened = 0;
    }
    if (finger !== undefined || marks.length > 0 || slursOpened > 0) this.fail(this.at, "A note is missing after the last mark.");
    const last = items.at(-1);
    if (last?.kind === "notes") last.beamed = false;
    return items;
  }

  private bars(marks: string[]): WrittenItem[] | undefined {
    const from = this.at;
    const sign = this.take(/::|:\|(?!:)|\|:|\|\||\|\]|\|/y);
    const number = this.take(sign === undefined ? /\[[12]/y : /\s*\[[12]|[12]/y);
    if (sign === undefined && number === undefined) return undefined;
    const items: WrittenItem[] = [];
    if (sign !== undefined) {
      items.push({ kind: "bar", sign: sign as BarLine["sign"], marks, place: this.place(from) });
      this.altered.clear();
      this.outOfSight.clear();
    }
    if (number !== undefined) {
      items.push({ kind: "ending", number: number.endsWith("1") ? 1 : 2, marks: sign === undefined ? marks : [], place: this.place(from) });
    }
    return items;
  }

  private rest(marks: string[]): WrittenItem[] | undefined {
    const from = this.at;
    const bars = this.take(/Z\d*/y);
    if (bars !== undefined) {
      // NOTE: As bars of their own, so that they can be compared with those of the other hand.
      const count = bars === "Z" ? 1 : Number(bars.slice(1));
      if (count !== 1) this.fail(from, 'Write one "Z" for each bar, with bar lines between them: "Z | Z |".');
      this.held.clear();
      return [{ kind: "rest", length: this.bar, marks, place: this.place(from) }];
    }
    if (this.take(/z/y) === undefined) return undefined;
    const length = this.length(from, this.unit);
    this.held.clear();
    return [{ kind: "rest", length, marks, place: this.place(from) }];
  }

  private notes(marks: string[], finger: number | undefined, slursOpened: number): WrittenItem[] | undefined {
    const from = this.at;
    const notes: WrittenNote[] = [];
    let length: number;
    let tied: boolean;
    if (this.take(/\[(?![A-Za-z]:)/y) === undefined) {
      const note = this.note(finger);
      if (note === undefined) return undefined;
      notes.push(note);
      length = this.length(from, this.unit);
      tied = this.take(/-/y) !== undefined;
    } else {
      if (finger !== undefined) this.fail(from, "In a chord, each note has its own finger: [!1!C!3!E].");
      for (;;) {
        this.take(/\s+/y);
        if (this.take(/\]/y) !== undefined) break;
        const at = this.at;
        const written = this.take(/!([1-5])!\s*/y);
        const note = this.note(written === undefined ? undefined : Number(written[1]));
        if (note === undefined) this.unknown();
        if (this.take(/\d|\//y) !== undefined) this.fail(at, 'All notes of a chord have the same length, which stands behind it: "[CE]2".');
        if (notes.some(({ key }) => key === note.key)) this.fail(at, "This key is twice in the chord.");
        note.tied = this.take(/-/y) !== undefined;
        notes.push(note);
      }
      if (notes.length === 0) this.fail(from, "This chord has no notes.");
      length = this.length(from, this.unit);
      tied = this.take(/-/y) !== undefined;
    }
    this.held.clear();
    for (const note of notes) {
      note.tied ||= tied;
      if (note.tied) this.held.set(note.letter + note.octave, note.key);
    }
    return [{ kind: "notes", notes, length, beamed: true, slursOpened, slursClosed: 0, marks, place: this.place(from) }];
  }

  /** One note without its length. */
  private note(finger: number | undefined): WrittenNote | undefined {
    const from = this.at;
    const sign = this.take(/\^\^|\^|__|_|=/y);
    const letter = this.take(/[A-Ga-g]/y);
    if (letter === undefined) {
      if (sign !== undefined) this.fail(from, "After an accidental, a note must follow.");
      return undefined;
    }
    let octave = letter === letter.toUpperCase() ? 4 : 5;
    for (const step of this.take(/[,']+/y) ?? "") octave += step === "'" ? 1 : -1;
    const place = this.place(from);
    const upper = letter.toUpperCase();
    const natural = 12 * (octave + 1) + LETTERS[upper];
    const accidental = sign === undefined ? undefined : ACCIDENTALS[sign];
    const name = upper + octave;
    let key: number;
    if (accidental !== undefined) {
      key = natural + accidental;
      this.altered.set(name, accidental);
    } else {
      // A tie carries the accidental over the bar line.
      key = this.held.get(name) ?? natural + (this.altered.get(name) ?? this.unalteredBy(from, upper));
    }
    return { key, letter: upper, octave, accidental, finger, tied: false, place };
  }

  /**
   * The accidental from the key signature.
   *
   * NOTE: By the standard, an accidental counts for all octaves of the bar; other programs, and
   * printed music, let it count for its own octave only. So we ask to write it.
   */
  private unalteredBy(from: number, letter: string): number {
    const elsewhere = [...this.altered].some(([name, alter]) => name[0] === letter && alter !== this.signature[letter]);
    if (elsewhere) this.fail(from, `In this bar, ${letter} has an accidental in another octave. Write ^, _ or = here too, to be clear.`);
    if (this.outOfSight.has(letter)) {
      this.fail(from, `In this bar, ${letter} has an accidental in the phrase before, which the child may not see. Write ^, _ or = here too.`);
    }
    return this.signature[letter];
  }

  /** The number behind a note, a chord or a rest: 2, 3/2, /2, / or nothing. */
  private length(from: number, unit: number): number {
    const written = this.take(/\d*\/+\d*|\d+/y) ?? "";
    const match = /^(\d*)(\/*)(\d*)$/.exec(written);
    const [, count, slashes, by] = match ?? this.unknown();
    if (slashes.length > 1 && by !== "") this.fail(from, `We cannot read the length "${written}".`);
    const length = (unit * (count === "" ? 1 : Number(count))) / (by === "" ? 2 ** slashes.length : Number(by));
    if (/[<>]/.test(this.line[this.at] ?? "")) this.fail(this.at, 'Write the lengths instead of "<" or ">": with L:1/4, "c>d" is "c3/2 d/".');
    // One note head, with one dot at most: 1 or 3, times a power of two.
    let odd = length * 64;
    while (odd > 0 && odd % 2 === 0) odd /= 2;
    if ((odd !== 1 && odd !== 3) || length > 3 / 2) {
      this.fail(from, "No single note is so long. Write two, joined by a tie: c4-c (or two rests).");
    }
    return length;
  }

  private unknown(): never {
    const rest = this.line.slice(this.at);
    const hints: [RegExp, string][] = [
      [/^\(\d/, "Triplets are not used in our songs."],
      [/^\{/, "Grace notes are not used in our songs."],
      [/^"/, "Text and chord symbols are not used in our songs."],
      [/^\[?[A-Za-z]:/, "A field cannot stand in the middle of the music."],
      [/^&/, "Two voices in one hand are not used in our songs."],
      [/^[xX]/, "Write rests as z, or Z for a whole bar."],
      [/^-/, 'A tie must stand right after its note: "c-", without a space.'],
      [/^[\d/]/, "A length must stand right after its note, without a space."],
    ];
    const hint = hints.find(([pattern]) => pattern.test(rest))?.[1];
    this.fail(this.at, `We cannot read "${rest.slice(0, 8)}" here. ${hint ?? "See songs/README.md for what a song may contain."}`);
  }

  private take(pattern: RegExp): string | undefined {
    pattern.lastIndex = this.at;
    const found = pattern.exec(this.line)?.[0];
    if (found !== undefined) this.at += found.length;
    return found;
  }

  private place(from: number): Place {
    return { from: this.lineAt + from, to: this.lineAt + this.at };
  }

  private fail(at: number, problem: string): never {
    this.source.fail(this.lineAt + at, problem);
  }
}
