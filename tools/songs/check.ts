// Checks a song against the design: what its world allows (worlds.ts), whether a child can play
// it with the written fingers (fingers.ts), its rights, and whether it can be read on a phone.
//
// The messages are for people who know music, but do not program. All problems are told, not
// only the first one. Whole bars, and that the fields are there, are checked by the parser.

import { SongText, type WrittenItem, type WrittenNote } from "../../src/music/abc.ts";
import { extentOf, planScreen, SMALLEST } from "../../src/music/layout.ts";
import { barsOf } from "../../src/music/notation.ts";
import { type Note, readSong, type Song, SongError } from "../../src/music/song.ts";
import { fingerProblems } from "./fingers.ts";
import { WORLDS, type World } from "./worlds.ts";

/** Rules for which a song may have an exception, and what they are about. */
export const EXCUSABLE: Readonly<Record<string, string>> = {
  meter: "the meter",
  key: "the key signature",
  tempo: "the tempos",
  phrase: "phrases of two to four bars",
  notes: "the lengths of notes and rests",
  "black-keys": "black keys and accidentals",
  upbeat: "beginning before the bar line",
  repeat: "repeat signs",
  tie: "ties",
  syncope: "syncopes",
  together: "how both hands go together",
  chord: "how many keys one hand strikes at once",
  position: "which finger is on which key in world 1",
  "one-finger": "one finger on two keys at once",
  order: "crossed fingers in a chord",
  span: "how far the fingers are apart",
  move: "the time to move the hand",
};

export interface Problem {
  /** One of `EXCUSABLE`, or another one, for which there are no exceptions. */
  rule: string;
  message: string;
  /** Where it is in the text. */
  at: number;
  /** As written, from 1; 0 is an upbeat. */
  bar?: number;
}

/** What the rules find out about a part of the music. */
export type Report = (rule: string, at: number, message: string) => void;

/** The Galaxy A15 sideways, in CSS pixels, as in docs/ENGRAVING.md. */
const PHONE = { width: 854, height: 385 };
const NEAR = 1e-6;

/** All that is wrong in one song, as lines to be printed. `year` is that of today. */
export function checkSong(file: string, text: string, year: number): string[] {
  let song: Song;
  try {
    song = readSong(file, text);
  } catch (error) {
    // The parser stops at the first mistake.
    if (error instanceof SongError) return [error.message];
    throw error;
  }
  const bars = barNumbers(song);
  const found: Problem[] = [];
  const report: Report = (rule, at, message) => {
    // A repeated phrase would tell everything twice.
    if (!found.some((problem) => problem.rule === rule && problem.at === at && problem.message === message)) {
      found.push({ rule, at, message, bar: bars.get(at) });
    }
  };
  const world = WORLDS[song.written.world];
  checkName(song, text, report);
  checkRights(song, text, year, report);
  checkTop(song, text, world, report);
  checkNotes(song, world, report);
  checkHands(song, world, report);
  fingerProblems(song, world, nameIn(song), report);
  checkPhone(song, report);

  const left = withoutExceptions(song, found);
  const source = new SongText(file, text);
  left.sort((a, b) => a.at - b.at);
  // What is wrong many times is told once, with all its bars.
  const same = new Map<string, Problem[]>();
  for (const problem of left) {
    const what = `${problem.rule} ${problem.message}`;
    same.set(what, [...(same.get(what) ?? []), problem]);
  }
  return [...same.values()].map(([first, ...others]) => {
    const more = [...new Set(others.map(({ bar }) => bar))].filter((bar) => bar !== undefined && bar !== first.bar);
    const also = more.length === 0 ? "" : ` The same in ${more.length === 1 ? "bar" : "bars"} ${list(more.map(String))}.`;
    return print(source, { ...first, message: first.message + also });
  });
}

/** What cannot be seen in one song alone. The names are those of all files in the folder. */
export function checkFolder(names: readonly string[]): string[] {
  const problems: string[] = [];
  const levels = new Map<string, string>();
  for (const name of [...names].sort()) {
    if (name === "README.md") continue;
    const match = NAME.exec(name);
    if (match === null) {
      problems.push(`songs/${name}: This is not the name of a song, so the game would not find it. ${NAME_HELP}`);
      continue;
    }
    const level = `${match[1]}-${match[2]}`;
    const other = levels.get(level);
    if (other !== undefined) problems.push(`songs/${name}: World ${match[1]}, level ${Number(match[2])} is already in songs/${other}. Each level has one song.`);
    levels.set(level, name);
  }
  return problems;
}

/** What no program can check. */
export function forAPerson(file: string, text: string): string[] {
  const { written } = readSong(file, text);
  const { composers, sources, exceptions } = written;
  const authors = composers.map(({ name, died }) => (died === undefined ? "nobody known" : `${name}, died ${died}`)).join("; ");
  return [
    `Is it true who wrote the melody (${authors}), and is nobody missing, such as who changed the melody later?`,
    `Is the melody really in the old edition, and did you look at it there? ${sources.join("; ")}`,
    "Is the arrangement your own, and not taken from a newer book, recording or website? It is given away under CC0.",
    ...(needsCare(written.titles) ? ["This melody has well-known later versions. Is ours the old one, note by note, as the rights line says?"] : []),
    ...(exceptions.length > 0 ? [`Are the exceptions good reasons? ${exceptions.map(({ rule, bar, reason }) => `${rule}${bar === undefined ? "" : ` in bar ${bar}`}: ${reason}`).join("; ")}`] : []),
    "Can a child play it with these fingers? The limits are estimates: try it on a real piano.",
    "Does it bring what is new in this level, and nothing which comes later (DESIGN.md, section 6)?",
  ];
}

/** From "%%piano-fox:exception". One which is not needed, or not understood, is a problem, too. */
function withoutExceptions(song: Song, found: readonly Problem[]): Problem[] {
  const used = new Set<number>();
  const problems: Problem[] = [];
  const { exceptions } = song.written;
  for (const problem of found) {
    const excuses = exceptions.filter(({ rule, bar }) => Object.hasOwn(EXCUSABLE, rule) && rule === problem.rule && bar === problem.bar);
    for (const { at } of excuses) used.add(at);
    if (excuses.length === 0) problems.push(problem);
  }
  for (const { rule, bar, reason, at } of exceptions) {
    const say = (message: string) => problems.push({ rule: "exception", at, message });
    if (!Object.hasOwn(EXCUSABLE, rule)) say(`There are no exceptions for "${rule}", only for: ${Object.keys(EXCUSABLE).join(", ")}.`);
    else if (!used.has(at)) say(`Nothing in ${bar === undefined ? "the song as a whole" : `bar ${bar}`} needs this exception for "${rule}". Take it out, or correct the bar.`);
    if (reason.split(/\s+/).length < 4) say("Give the reason for this exception in a sentence, so that others can judge it.");
  }
  return problems;
}

function print(source: SongText, { rule, at, bar, message }: Problem): string {
  const where = bar === undefined ? "" : bar === 0 ? "Upbeat: " : `Bar ${bar}: `;
  const hint = Object.hasOwn(EXCUSABLE, rule) ? ` [${rule}]` : "";
  try {
    source.fail(at, `${where}${message}${hint}`);
  } catch (error) {
    if (error instanceof SongError) return error.message;
    throw error;
  }
}

/** The number of the bar in which each note and each rest is written. */
function barNumbers({ written, phrases }: Song): Map<number, number> {
  const full = written.meter.count / written.meter.unit;
  const numbers = new Map<number, number>();
  for (const { hand } of written.hands) {
    let bar = phrases[0].upbeat > 0 ? 0 : 1;
    let inBar = 0;
    const next = () => {
      bar++;
      inBar = 0;
    };
    for (const item of written.phrases.flatMap(({ items }) => items[hand] ?? [])) {
      if (item.kind === "bar") {
        // A repeat may cut a bar into two parts, which count as one.
        if (inBar >= full || (bar === 0 && inBar > 0)) next();
      } else if (item.kind === "ending") {
        // The second ending is a bar of its own, also if both are not complete.
        if (item.number === 2 && inBar > 0) next();
      } else {
        for (const { from } of placesOf(item)) numbers.set(from, bar);
        inBar += item.length;
      }
    }
  }
  return numbers;
}

const placesOf = (item: WrittenItem) => (item.kind === "notes" ? item.notes.map(({ place }) => place) : [item.place]);

/** Where the field of the top begins; `value` tells one of several apart. */
function fieldAt(text: string, name: string, value = ""): number {
  let at = 0;
  let first: number | undefined;
  for (const line of text.split("\n")) {
    if (line.startsWith(name)) {
      if (line.includes(value)) return at;
      first ??= at;
    }
    at += line.length + 1;
  }
  return first ?? 0;
}

// The name of the file.

const NAME = /^([1-5])-(0[1-9]|10)-([a-z0-9]+(?:-[a-z0-9]+)*)\.abc$/;
const NAME_HELP = 'Name it with the world, the level in two digits and the title, in small letters without accents: "1-01-hot-cross-buns.abc".';

/** Letters as in the name of a file: "Für Elise!" becomes "fur elise". */
function plain(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .toLowerCase()
    .replaceAll("ß", "ss")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function checkName({ file, written }: Song, text: string, report: Report): void {
  const { world, level, titles } = written;
  const name = file.split(/[/\\]/).at(-1) ?? "";
  const match = NAME.exec(name);
  if (match === null) return report("name", 0, `The name of the file does not fit. ${NAME_HELP}`);
  if (Number(match[1]) !== world || Number(match[2]) !== level) {
    report("name", fieldAt(text, "%%piano-fox:world"), `The file is named for world ${match[1]}, level ${Number(match[2])}, but inside it says world ${world}, level ${level}.`);
  }
  // Also "fuer" for "für".
  const german = (title: string) => title.toLowerCase().replaceAll("ä", "ae").replaceAll("ö", "oe").replaceAll("ü", "ue");
  const wanted = match[3].replaceAll("-", " ");
  const fits = titles.flatMap((title) => [plain(title), plain(german(title.normalize("NFC")))]).some((title) => `${title} `.startsWith(`${wanted} `));
  if (!fits) report("name", fieldAt(text, "T:"), `The file is named "${match[3]}", but no title (T:) begins like this: ${titles.join(", ")}.`);
}

// The rights: DESIGN.md, section 12.

/**
 * In the European Union, the rights end 70 years after the death of the last author, at the
 * end of that year (directive 2006/116/EC, articles 1 and 8).
 */
const AFTER_DEATH = 70;
/**
 * In the USA, what was published before 1978 is protected for 95 years, until the end of the
 * year (U.S. Copyright Office, circular 15a). The page can be opened there, too. For a melody
 * whose author nobody knows, this is the only date we have.
 */
const AFTER_PRINTING = 95;

/** ⚠ in TODO.md: well-known later versions, or disputes. */
const CARE = ["happy birthday", "geburtstag", "saints", "we wish you a merry christmas", "scarborough fair"];
const needsCare = (titles: readonly string[]): boolean => titles.some((title) => CARE.some((name) => plain(title).includes(name)));

function checkRights({ written }: Song, text: string, year: number, report: Report): void {
  const { composers, sources, titles, rights } = written;
  for (const { name, died } of composers) {
    if (died === undefined) continue;
    const at = fieldAt(text, "C:", name);
    if (died > year) report("rights", at, `${name} cannot have died in ${died}, as it is ${year}.`);
    else if (year - died <= AFTER_DEATH) {
      report("rights", at, `${name} died in ${died}. The melody is free only when ${AFTER_DEATH} years have passed, from ${died + AFTER_DEATH + 1} on, so we cannot use it.`);
    }
  }
  const latest = year - AFTER_PRINTING - 1;
  const years = sources.flatMap((source) => source.match(/(?<!\d)1[4-9]\d\d(?!\d)|(?<!\d)20\d\d(?!\d)/g) ?? []).map(Number);
  const at = fieldAt(text, "B:");
  if (years.length === 0) report("rights", at, "The year of the printed edition is missing: B:Author, Title (place, year), page.");
  else if (Math.min(...years) > latest) {
    report("rights", at, `The edition of ${Math.min(...years)} is too new. Compare the melody with one which was printed in ${latest} or before, and name it here.`);
  }
  if (needsCare(titles) && !rights.some((note) => note.split(/\s+/).length >= 8)) {
    report(
      "rights",
      fieldAt(text, "T:"),
      'This song has well-known later versions, so its rights need special care. Write what you looked at, and what came out, in one or two sentences: "%%piano-fox:rights …".',
    );
  }
}

// What the world allows.

function checkTop({ written, phrases }: Song, text: string, world: World, report: Report): void {
  const { meter, sharps, hands, slowTempo } = written;
  const here = `World ${written.world}`;
  const both = { right: "the right hand", left: "the left hand" };
  const wanted = world.hands.map(({ hand }) => hand);
  if (hands.map(({ hand }) => hand).join() !== wanted.join()) {
    report("hands", fieldAt(text, "V:"), `${here} is for ${wanted.map((hand) => both[hand]).join(" and ")}, but the song is for ${hands.map(({ hand }) => both[hand]).join(" and ")}.`);
  }
  for (const { hand, clef } of hands) {
    const clefs = world.hands.find((other) => other.hand === hand)?.clefs ?? [clef];
    if (!clefs.includes(clef)) report("hands", fieldAt(text, hand === "right" ? "V:RH" : "V:LH"), `In world ${written.world}, ${both[hand]} is written in the ${clefs[0]} clef.`);
  }
  const signature = `${meter.count}/${meter.unit}`;
  if (!world.meters.includes(signature)) report("meter", fieldAt(text, "M:"), `${here} does not have ${signature}, only ${list(world.meters)}.`);
  const { flats, sharps: most } = world.signature;
  if (sharps > most || -sharps > flats) {
    const allowed = most + flats === 0 ? "no sharps or flats" : `at most ${count(most, "sharp")} or ${count(flats, "flat")}`;
    report("key", fieldAt(text, "K:"), `This key has ${sharps > 0 ? count(sharps, "sharp") : count(-sharps, "flat")}, but world ${written.world} has ${allowed} at the clef.`);
  }

  const [low, high] = world.tempo;
  for (const { tempo } of phrases) {
    if (tempo.song < low || tempo.song > high) report("tempo", fieldAt(text, "Q:", `=${tempo.song}`), `${tempo.song} beats a minute are too ${tempo.song < low ? "slow" : "fast"}: ${here.toLowerCase()} has ${low} to ${high}.`);
  }
  // Ours: much slower than half, one does not recognize the song. DESIGN.md, section 4, makes it
  // still slower after mistakes.
  if (slowTempo >= written.tempo || slowTempo < written.tempo / 2) {
    report("tempo", fieldAt(text, "%%piano-fox:slow-tempo"), `The slow tempo must be below that of the song, but not less than half of it: from ${Math.ceil(written.tempo / 2)} to ${written.tempo - 1}, not ${slowTempo}.`);
  }
}

function checkNotes(song: Song, world: World, report: Report): void {
  const { written, phrases, beatsPerBar } = song;
  const number = written.world;
  const bar = written.meter.count / written.meter.unit;
  const upbeat = phrases[0].upbeat;

  for (const { hand } of written.hands) {
    for (const { items } of written.phrases) {
      for (const item of items[hand] ?? []) {
        const at = item.place.from;
        if (item.kind === "ending") continue;
        if (item.kind === "bar") {
          if (!world.repeats && item.sign.includes(":")) report("repeat", at, "Repeat signs come in world 2. Write the part out again.");
          continue;
        }
        const wholeBar = item.kind === "rest" && item.length === bar;
        if (!wholeBar && !world.lengths.includes(item.length)) {
          report("notes", placesOf(item)[0].from, `World ${number} has no ${lengthName(item.length)}${item.kind === "rest" ? " rest" : ""}, only ${list(world.lengths.map(lengthName))}.`);
        }
        if (item.kind === "notes") for (const note of item.notes) checkNote(note, number, world, report);
      }
    }
  }

  for (const phrase of phrases) {
    const start = startOf(phrase);
    if (phrase.upbeat > 0 && !world.upbeat) report("upbeat", start, "This begins before the bar line. Upbeats come in world 3; begin the bar with rests instead.");
    const bars = phrase.length / beatsPerBar;
    // With an upbeat, its phrase is longer by it, and the last one shorter.
    const more = Math.max(upbeat, phrase.upbeat) / beatsPerBar + NEAR;
    if (bars < 2 - more || bars > 4 + more) {
      report("phrase", start, `This phrase, number ${phrase.written + 1}, has ${count(round(bars), "bar")}. Each line of music is one phrase of two to four bars.`);
    }
    if (phrase.notes.length === 0) report("empty", start, `In phrase ${phrase.written + 1}, there is nothing to play.`);
    for (const { start: when, length, places } of phrase.notes) {
      // Where between two beats it begins; bar lines are always on a beat.
      const after = fraction(when - phrase.upbeat);
      if (!world.syncopes && after > 0 && after + length > 1 + NEAR) {
        report("syncope", places[0].from, "This note begins between two beats and is held over the next beat. Such syncopes come in world 5.");
      }
    }
  }
}

function checkNote(note: WrittenNote, number: number, world: World, report: Report): void {
  const { key, tied, place } = note;
  const name = nameOf(note);
  const [low, high] = world.range;
  if (key < low || key > high) {
    report("range", place.from, `${name} is too ${key < low ? "low" : "high"}: world ${number} goes from ${keyName(low)} to ${keyName(high)} (C4 is the middle C).`);
  }
  if (tied && !world.ties) report("tie", place.from, "Ties come in world 4. Write one longer note, or strike it again.");
  const altered = name.replace(/\d+$/, "");
  if (world.blackKeys !== undefined && altered.length > 1 && !world.blackKeys.includes(altered)) {
    report("black-keys", place.from, `World ${number} has no ${altered}, ${world.blackKeys.length === 0 ? "only white keys" : `only ${list(world.blackKeys)} and the white keys`}.`);
  } else if (world.blackKeys?.length === 0 && note.accidental !== undefined) {
    report("black-keys", place.from, `World ${number} has no accidentals, also no ♮.`);
  }
}

function checkHands(song: Song, world: World, report: Report): void {
  const { phrases, written, beatsPerBar } = song;
  const name = nameIn(song);
  if (written.hands.length < 2) return;
  for (const { notes, upbeat } of phrases) {
    const [right, left] = (["right", "left"] as const).map((hand) => notes.filter((note) => note.hand === hand));
    for (const a of right) {
      for (const b of left) {
        if (a.start + a.length < b.start + NEAR || b.start + b.length < a.start + NEAR) continue;
        const later = a.start > b.start ? a : b;
        const at = later.places[0].from;
        if (world.together === "turns") report("together", at, `Both hands play here. In world ${written.world} they take turns: one rests while the other one plays.`);
        else if (a.key === b.key) report("together", at, `Both hands need the key ${name(a)} here: one holds it while the other one strikes it.`);
        else if (a.key < b.key) report("together", at, `The hands cross: the left one plays ${name(b)}, above ${name(a)} in the right one.`);
      }
    }
    if (world.together !== "simple") continue;
    /** In each bar of the phrase, the first note of each hand which is not on a beat. */
    const quick = new Map<number, Partial<Record<"right" | "left", Note>>>();
    for (const note of notes) {
      if (fraction(note.start - upbeat) === 0) continue;
      const bar = Math.floor((note.start - upbeat) / beatsPerBar + NEAR);
      quick.set(bar, { [note.hand]: note, ...quick.get(bar) });
    }
    for (const { right, left } of quick.values()) {
      if (right === undefined || left === undefined) continue;
      report("together", left.places[0].from, `Both hands play notes between the beats in this bar. In world ${written.world}, one of them is simple, and strikes only on the beats.`);
    }
  }
}

/**
 * Whether two bars at once can be read on the smallest screen: next to each other, with the
 * smallest notes, and without fingers and the room for the fox, which `planLayout` leaves out
 * first. It may still choose larger notes and show a single bar; that is not up to the song.
 */
function checkPhone(song: Song, report: Report): void {
  const { written } = song;
  const { width, height } = planScreen(PHONE.width, PHONE.height).music;
  written.phrases.forEach((_, phrase) => {
    // NOTE: An upbeat and a short last bar belong to the bar next to them here.
    const bars = barsOf(written, phrase).length;
    for (let from = 0; from < Math.max(1, bars - 1); from++) {
      const line = { phrase, from, to: Math.min(from + 2, bars) };
      const need = extentOf(written, line, { fingers: false, fox: false });
      const staffs = written.hands.length === 2 ? 8 + need.gap : 4;
      const first = barsOf(written, phrase)[from].find((item) => item.kind === "notes" || item.kind === "rest");
      const at = first === undefined ? 0 : placesOf(first)[0].from;
      if (need.width * SMALLEST > width) {
        report("phone", at, "This bar and the next one do not fit next to each other on a phone, even with the smallest notes. Fewer short notes, accidentals or signs at the clef take less space.");
      }
      if ((need.above + staffs + need.below) * SMALLEST > height) {
        report("phone", at, "From here, the notes are too high for a phone, even the smallest ones. Avoid very high and very low notes close together, or dynamics there.");
      }
    }
  });
}

// Names and numbers for people.

const SHARP_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const NATURAL: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function keyName(key: number): string {
  return `${SHARP_NAMES[key % 12]}${Math.floor(key / 12) - 1}`;
}

/** As it is written: G♯4 and A♭4 are the same key. */
function nameOf({ letter, octave, key }: WrittenNote): string {
  const alter = key - NATURAL[letter] - 12 * (octave + 1);
  return `${letter}${["♭♭", "♭", "", "♯", "♯♯"][alter + 2]}${octave}`;
}

function nameIn({ written }: Song): (note: Note) => string {
  const names = new Map<number, string>();
  for (const { items } of written.phrases) {
    for (const item of [...(items.right ?? []), ...(items.left ?? [])]) {
      if (item.kind === "notes") for (const note of item.notes) names.set(note.place.from, nameOf(note));
    }
  }
  return ({ places, key }) => names.get(places[0].from) ?? keyName(key);
}

const LENGTHS: readonly (readonly [number, string])[] = [[1, "whole"], [1 / 2, "half"], [1 / 4, "quarter"], [1 / 8, "eighth"], [1 / 16, "sixteenth"], [1 / 32, "thirty-second"], [1 / 64, "sixty-fourth"]];

function lengthName(length: number): string {
  for (const [value, name] of LENGTHS) {
    if (length === value) return name;
    if (length === value * 1.5) return `dotted ${name}`;
  }
  return `${length * 4} quarters`;
}

function startOf({ notes, rests }: Song["phrases"][number]): number {
  return Math.min(...notes.map(({ places }) => places[0].from), ...rests.map(({ place }) => place.from));
}

function list(words: readonly string[]): string {
  return words.length < 2 ? words.join() : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

const count = (number: number, word: string): string => `${number === 0 ? "no" : number} ${word}${number === 1 ? "" : "s"}`;
const round = (number: number): number => Math.round(number * 100) / 100;

/** After the beat, with thirds of a beat in 6/8 in mind, which a number does not hold exactly. */
function fraction(beats: number): number {
  const after = beats - Math.floor(beats + NEAR);
  return after < NEAR ? 0 : after;
}
