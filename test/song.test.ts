import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type Note, readSong, type Song, SongError, struckTogether } from "../src/music/song.ts";

/** The top of a made-up song; `more` replaces fields, or takes them away with "". */
function top(hands: "RH" | "LH" | "both", more: Record<string, string> = {}): string {
  const { K = "K:C", ...others } = more;
  const fields: Record<string, string> = {
    "%abc": "%abc-2.1",
    X: "X:101",
    T: "T:Made up",
    C: "C:Trad.",
    B: "B:Somebody, Some Songs (London, 1850), p. 1",
    Z: "Z:abc-copyright CC0 1.0",
    world: "%%piano-fox:world 1",
    level: "%%piano-fox:level 1",
    slow: "%%piano-fox:slow-tempo 60",
    M: "M:4/4",
    L: "L:1/4",
    Q: "Q:1/4=100",
    score: hands === "both" ? "%%score {RH | LH}" : "",
    RH: hands === "LH" ? "" : "V:RH clef=treble",
    LH: hands === "RH" ? "" : "V:LH clef=bass",
    ...others,
    // The last one, as ABC wants it.
    K,
  };
  return Object.values(fields).filter((line) => line !== "").map((line) => `${line}\n`).join("");
}

/** A song for the right hand, one phrase for each line. */
const right = (lines: string[], more?: Record<string, string>): string => top("RH", more) + lines.map((line) => `[V:RH] ${line}\n`).join("");
/** One phrase for each pair of lines. */
const both = (pairs: [string, string][], more?: Record<string, string>): string =>
  top("both", more) + pairs.map(([rh, lh]) => `[V:RH] ${rh}\n[V:LH] ${lh}\n`).join("");

const read = (text: string): Song => readSong("songs/made-up.abc", text);
const keys = (notes: Note[]) => notes.map(({ key }) => key);
const times = (notes: Note[]) => notes.map(({ start, length }) => [start, length]);

function problem(text: string): { message: string; line: number; column: number; at: string } {
  try {
    read(text);
  } catch (error) {
    if (!(error instanceof SongError)) throw error;
    const { message, line, column } = error;
    return { message, line, column, at: (text.split("\n")[line - 1] ?? "").slice(column - 1) };
  }
  throw new Error("There was no error.");
}

describe("a song", () => {
  it("gives the notes of each phrase with key, hand, finger, start and length", () => {
    const { phrases, beatsPerBar } = read(right(["!3!E !2!D !1!C2 |", "C/D/ z E2 |]"]));
    expect(beatsPerBar).toBe(4);
    expect(phrases.map(({ start, length, upbeat }) => [start, length, upbeat])).toEqual([[0, 4, 0], [4, 4, 0]]);
    expect(phrases[0].notes).toMatchObject([
      { key: 64, hand: "right", finger: 3, start: 0, length: 1 },
      { key: 62, hand: "right", finger: 2, start: 1, length: 1 },
      { key: 60, hand: "right", finger: 1, start: 2, length: 2 },
    ]);
    expect(times(phrases[1].notes)).toEqual([[0, 0.5], [0.5, 0.5], [2, 2]]);
    expect(phrases[1].rests).toMatchObject([{ hand: "right", start: 1, length: 1 }]);
  });

  it("links each note with its place in the text", () => {
    const text = right(["!3!^F, [!1!C!5!g'] z2 |]"]);
    const { notes, rests } = read(text).phrases[0];
    expect(notes.map(({ places }) => places.map(({ from, to }) => text.slice(from, to)))).toEqual([["^F,"], ["C"], ["g'"]]);
    expect(text.slice(rests[0].place.from, rests[0].place.to)).toBe("z2");
  });

  it("reads all octaves", () => {
    expect(keys(read(right(["E,, G,, C, B, | C B c a |]"])).phrases[0].notes)).toEqual([40, 43, 48, 59, 60, 71, 72, 81]);
  });

  it("reads all lengths, down to sixteenths", () => {
    expect(times(read(right(["C3/2D/E//F//G/C |]"])).phrases[0].notes)).toEqual([[0, 1.5], [1.5, 0.5], [2, 0.25], [2.25, 0.25], [2.5, 0.5], [3, 1]]);
    expect(times(read(right(["C3D/4E3/4 |]"])).phrases[0].notes)).toEqual([[0, 3], [3, 0.25], [3.25, 0.75]]);
  });

  it("knows the sharps and flats of the keys", () => {
    const inKey = (key: string) => keys(read(right(["F B C2 |]"], { K: `K:${key}` })).phrases[0].notes).slice(0, 2);
    expect(inKey("C")).toEqual([65, 71]);
    expect(inKey("G")).toEqual([66, 71]);
    expect(inKey("F")).toEqual([65, 70]);
    expect(inKey("Am")).toEqual([65, 71]);
    expect(inKey("E minor")).toEqual([66, 71]);
    expect(inKey("D dorian")).toEqual([65, 71]);
    expect(inKey("D")).toEqual([66, 71]);
    expect(read(right(["C4 |]"], { K: "K:Bb" })).written.sharps).toBe(-2);
    expect(read(right(["C4 |]"], { K: "K:F#m" })).written.sharps).toBe(3);
  });

  it("lets an accidental count until the end of the bar", () => {
    expect(keys(read(right(["^F F =F F | F _B B2 |]"], { K: "K:G" })).phrases[0].notes)).toEqual([66, 66, 65, 65, 66, 70, 70]);
  });

  it("strikes a tied note once, also over the bar line", () => {
    const text = right(["C2 ^F2-|F2-F G |]"]);
    const { notes } = read(text).phrases[0];
    expect(notes).toMatchObject([{ key: 60 }, { key: 66, start: 2, length: 5 }, { key: 67, start: 7 }]);
    expect(notes[1].places.map(({ from, to }) => text.slice(from, to))).toEqual(["^F", "F", "F"]);
  });

  it("strikes chords together, and holds only the tied keys of them", () => {
    const { notes } = read(right(["[!1!C!3!E]2-[CE] z | [C-E]2 [CF]2 |]"])).phrases[0];
    expect(notes.map(({ key, finger, start, length }) => [key, finger, start, length])).toEqual([
      [60, 1, 0, 3], [64, 3, 0, 3], [60, undefined, 4, 4], [64, undefined, 4, 2], [65, undefined, 6, 2],
    ]);
    expect(struckTogether(notes).map(keys)).toEqual([[60, 64], [60, 64], [65]]);
  });

  it("puts both hands together", () => {
    const { phrases, written } = read(both([["C2 z2 | E4", "!5!C,4 | Z"], ["| G4 |]", "| [C,G,]4 |]"]]));
    expect(phrases[0].notes).toMatchObject([
      { key: 48, hand: "left", finger: 5, start: 0, length: 4 },
      { key: 60, hand: "right", start: 0 },
      { key: 64, hand: "right", start: 4 },
    ]);
    expect(phrases[0].rests).toMatchObject([{ hand: "right", start: 2 }, { hand: "left", start: 4, length: 4 }]);
    expect(struckTogether(phrases[1].notes).map(keys)).toEqual([[48, 55, 67]]);
    expect(written.hands).toEqual([{ hand: "right", clef: "treble" }, { hand: "left", clef: "bass" }]);
  });

  it("may be for the left hand alone", () => {
    const text = `${top("LH", { X: "X:201", world: "%%piano-fox:world 2" })}[V:LH] !5!C,4 |]\n`;
    expect(read(text).phrases[0].notes).toMatchObject([{ key: 48, hand: "left", finger: 5 }]);
  });

  it("begins with an upbeat, also in the middle of the song", () => {
    const { phrases } = read(right(["G | c2", "G | c2 |]"], { M: "M:3/4" }));
    expect(phrases.map(({ start, length, upbeat }) => [start, length, upbeat])).toEqual([[0, 3, 1], [3, 3, 1]]);
  });

  it("counts dotted quarters in 6/8", () => {
    const { phrases, beatsPerBar } = read(right(["C2D E3 | C6 |]"], { M: "M:6/8", L: "L:1/8", Q: "Q:3/8=60", slow: "%%piano-fox:slow-tempo 40" }));
    expect(beatsPerBar).toBe(2);
    expect(times(phrases[0].notes)).toEqual([[0, 2 / 3], [2 / 3, 1 / 3], [1, 1], [2, 2]]);
  });

  it("writes repeats out", () => {
    const order = (lines: string[]) => read(right(lines)).phrases.map(({ written, notes }) => [written, ...keys(notes)]);
    expect(order(["C4 :|", "D4 |]"])).toEqual([[0, 60], [0, 60], [1, 62]]);
    expect(order(["|: C4 |", "D4 :|", "|: E4 :|"])).toEqual([[0, 60], [1, 62], [0, 60], [1, 62], [2, 64], [2, 64]]);
    expect(order(["|: C4 :: D4 :|"])).toEqual([[0, 60], [0, 60], [0, 62], [0, 62]]);
    expect(order(["|: C4 |1 D4 :|2 E4 |]"])).toEqual([[0, 60, 62], [0, 60, 64]]);
    expect(order(["|: C4 |", "F4 | [1 D4 :|", "[2 E4 |]"])).toEqual([[0, 60], [1, 65, 62], [0, 60], [1, 65], [2, 64]]);
  });

  it("puts the bar together which a repeat cuts", () => {
    const { phrases } = read(right(["|: G | c3 | c2 :|"], { M: "M:3/4" }));
    expect(phrases.map(({ start, upbeat }) => [start, upbeat])).toEqual([[0, 1], [6, 1]]);
  });

  it("goes on in the next line after a backslash", () => {
    const text = `${top("both")}[V:RH] C4 |\\\n  % a remark\n  D4 |]\n[V:LH] Z |\\\n Z |]\n`;
    const { phrases } = read(text);
    expect(phrases).toHaveLength(1);
    expect(phrases[0].notes.map(({ places }) => text.slice(places[0].from, places[0].to))).toEqual(["C", "D"]);
  });

  it("has a slow tempo and its own, which may change between phrases", () => {
    const text = `${right(["C4 |"])}Q:1/4=150\n[V:RH] D4 |]\n`;
    expect(read(text).phrases.map(({ tempo }) => tempo)).toEqual([{ slow: 60, song: 100 }, { slow: 90, song: 150 }]);
  });

  it("keeps what is only shown: dynamics, slurs, beams, accidentals", () => {
    const items = read(right(["!pp! !<(! (C/D/ .^E) !<)! | C2 |]"], { M: "M:2/4", Q: "Q:1/4=100" })).written.phrases[0].items.right;
    expect(items).toMatchObject([
      { kind: "notes", marks: ["pp", "<("], beamed: true, slursOpened: 1, length: 1 / 8 },
      { kind: "notes", beamed: false },
      { kind: "notes", marks: ["staccato"], slursClosed: 1, notes: [{ letter: "E", octave: 4, accidental: 1, key: 65 }] },
      { kind: "bar", sign: "|", marks: ["<)"] },
      { kind: "notes" },
      { kind: "bar", sign: "|]" },
    ]);
  });

  it("tells where it comes from", () => {
    const { written } = read(right(["C4 |]"], {
      T: "T:First\nT:Zweiter",
      C: "C:Mildred J. Hill (1859-1916)\nC:Patty Hill (died 1946)",
      B: "B:Somebody, Some Songs\n+:(London, 1850)",
      O: "O:USA",
      N: "N:100\\% made up % not this",
    }));
    expect(written).toMatchObject({
      world: 1,
      level: 1,
      titles: ["First", "Zweiter"],
      composers: [{ name: "Mildred J. Hill", died: 1916 }, { name: "Patty Hill", died: 1946 }],
      sources: ["Somebody, Some Songs (London, 1850)"],
      origin: "USA",
    });
  });

  it("may have the line ends of Windows", () => {
    const text = right(["C2 D2 |]"]).replaceAll("\n", "\r\n");
    expect(read(text).phrases[0].notes.map(({ places }) => text.slice(places[0].from, places[0].to))).toEqual(["C", "D"]);
  });

  it("may be the example of songs/README.md", () => {
    const example = /```abc\n(.*?)```/s.exec(readFileSync(new URL("../songs/README.md", import.meta.url), "utf8"))?.[1];
    const { phrases } = read(example ?? "");
    expect(phrases.map(({ upbeat, length }) => [upbeat, length])).toEqual([[1, 12], [1, 6]]);
    expect(phrases[0].notes.filter(({ finger }) => finger === undefined)).toEqual([]);
  });
});

describe("a mistake in a song", () => {
  it("is told with the file, the line and the column", () => {
    const { message, line, column } = problem(right(["C4 |", "C2 H2 |]"]));
    expect([line, column]).toEqual([16, 11]);
    expect(message).toMatch(/^songs\/made-up\.abc:16:11: We cannot read "H2 \|\]" here\./);
  });

  it.each([
    ["a short bar", ["C4 | C3 | C4 |]"], "| C4", /too short: it has 3 quarter notes/],
    ["a long bar", ["C4 | C4 D | C4 |]"], "| C4 |]", /too long: it has 5 quarter notes/],
    ["a last bar which does not fit the upbeat", ["C | C4 | C2 |]"], "|]", /too short/],
    ["a short last bar without an upbeat", ["C4 | C3 |]"], "|]", /too short/],
    ["an upbeat which does not fit when it is repeated", ["|: C | C4 :|"], "| C4", /when it is repeated/],
    ["a tie to another note", ["C2-D2 |]"], "C2-", /the same note must follow/],
    ["a tie to a rest", ["C2-z2 |]"], "C2-", /a rest/],
    ["a tie into the next phrase", ["C4- |", "C4 |]"], "C4-", /into the next phrase/],
    ["a tie at the end", ["C4-|]"], "C4-", /the song ends/],
    ["a finger on a held note", ["C2-!1!C2 |]"], "C2 |]", /no finger/],
    ["a finger before a rest", ["!1!z4 |]"], "z4", /before a note/],
    ["a sixth finger", ["!6!C4 |]"], "!6!", /!1! to !5!/],
    ["one finger for a chord", ["!1![CE]4 |]"], "[CE]", /its own finger/],
    ["lengths in a chord", ["[C2E2]2 |]"], "C2E2", /behind it/],
    ["a key twice in a chord", ["[CC]4 |]"], "C]4", /twice/],
    ["a length which no note has", ["C5/2D3/2 |]"], "C5", /tie/],
    ["a repeat which begins nowhere", ["C4 :| D4 :|"], ":|", /Where does this repeat begin/],
    ["a repeat which does not end", ["|: C4 |]"], "|: C4", /does not end/],
    ["a first ending alone", ["|: C4 |1 D4 :| E4 |]"], "|1", /the second one must follow/],
    ["a second ending alone", ["|: C4 :|2 D4 |]"], ":|2", /right after/],
    ["another octave after an accidental", ["^F f C2 |]"], "f C2", /another octave/],
    ["an accidental in the phrase before", ["C | ^F2 z", "F | C3 |]"], "F | C3", /phrase before/],
    ["a triplet", ["(3CDE C2 |]"], "(3", /Triplets/],
    ["a dotted rhythm with >", ["C>D C2 |]"], ">D", /c3\/2 d/],
    ["a loose mark", ["C4 | !p!"], "", /missing after the last mark/],
    ["a field in the music", ["[M:3/4] C3 |]"], "[M:", /field/],
  ])("may be %s", (_, lines, at, message) => {
    const found = problem(right(lines));
    expect(found.message).toMatch(message);
    expect(found.at.startsWith(at)).toBe(true);
  });

  it.each([
    ["no year of death", { C: "C:Ludwig van Beethoven" }, 4, /year of death/],
    ["no source", { B: "" }, 13, /"B:/],
    ["no CC0", { Z: "Z:Somebody" }, 14, /CC0/],
    ["another number", { X: "X:7" }, 2, /X:101/],
    ["no key", { K: "" }, 15, /key is missing/],
    ["an unknown field", { N: "w:la la" }, 14, /not used/],
    ["an unknown instruction", { slow: "%%piano-fox:slowly 60" }, 9, /not used/],
    ["a slow tempo which is not slow", { slow: "%%piano-fox:slow-tempo 120" }, 9, /must not be above/],
    ["quarters as beats in 6/8", { M: "M:6/8" }, 12, /Q:3\/8=60/],
    ["an unknown key", { K: "K:H" }, 14, /do not know the key/],
    ["another version", { "%abc": "%abc" }, 1, /abc-2\.1/],
    ["an empty line", { N: "\nN:more" }, 14, /empty line/],
  ])("may be, at the top, %s", (_, more, line, message) => {
    const found = problem(right(["C4 |]"], more as Record<string, string>));
    expect(found.message).toMatch(message);
    expect(found.line).toBe(line);
  });

  it("may be a wrong order or number of the hands", () => {
    expect(problem(`${top("both")}[V:LH] C4 |]\n`).message).toMatch(/begin with "\[V:RH\]"/);
    expect(problem(`${top("both")}[V:RH] C4 |]\n`).message).toMatch(/no line for the left hand/);
    expect(problem(both([["C4 |]", "C,4 |]"]], { score: "" })).message).toMatch(/%%score/);
  });

  it("may be hands which do not fit together", () => {
    const bars = problem(both([["C4 | D4 |]", "C,4 D,4 |]"]]));
    expect(bars.message).toMatch(/here is "\|\]" after 8 quarter notes, but in the line of the right hand "\|" after 4 quarter notes/);
    expect(bars.at).toBe("|]");
    expect(problem(both([["C4 | D4", "C,4 |"]])).message).toMatch(/end of the line/);
    expect(problem(both([["C4 |]", "C4 |]"]])).message).toMatch(/Both hands strike this key/);
  });
});
