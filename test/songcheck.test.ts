// The checks of the songs, with small made-up songs, good and bad.

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { planLayout, planScreen } from "../src/music/layout.ts";
import { readSong } from "../src/music/song.ts";
import { checkFolder, checkSong, EXCUSABLE, forAPerson } from "../tools/songs/check.ts";
import { LARGER_CHILD, SMALL_CHILD } from "../tools/songs/reach.ts";

const YEAR = 2026;

interface Wish {
  /** Fields instead of the usual ones, or besides them; "" takes one away. */
  [field: string]: string;
}

/** A good top for each world; the title fits to the name of the file. */
function top(world: number, wish: Wish = {}): string {
  const { K = "K:C", ...others } = wish;
  const fields: Record<string, string> = {
    abc: "%abc-2.1",
    X: `X:${world}03`,
    T: "T:Made up",
    C: "C:Trad.",
    B: "B:Somebody, Some Songs (London, 1850), p. 1",
    Z: "Z:abc-copyright CC0 1.0",
    world: `%%piano-fox:world ${world}`,
    level: "%%piano-fox:level 3",
    slow: "%%piano-fox:slow-tempo 60",
    M: "M:4/4",
    L: "L:1/4",
    Q: "Q:1/4=100",
    score: world > 2 ? "%%score {RH | LH}" : "",
    RH: world === 2 ? "" : "V:RH clef=treble",
    LH: world === 1 ? "" : "V:LH clef=bass",
    ...others,
    K,
  };
  return Object.values(fields).filter((line) => line !== "").map((line) => `${line}\n`).join("");
}

/** Each phrase is one line, or one for each hand. */
function song(world: number, phrases: (string | [string, string])[], wish?: Wish): string {
  const lines = phrases.map((phrase) => {
    if (typeof phrase === "string") return `[V:${world === 2 ? "LH" : "RH"}] ${phrase}\n`;
    return `[V:RH] ${phrase[0]}\n[V:LH] ${phrase[1]}\n`;
  });
  return top(world, wish) + lines.join("");
}

const nameFor = (world: number) => `songs/${world}-03-made-up.abc`;
const check = (world: number, phrases: (string | [string, string])[], wish?: Wish): string[] => checkSong(nameFor(world), song(world, phrases, wish), YEAR);

const GOOD: Record<number, (string | [string, string])[]> = {
  1: ["!1!C !2!D !3!E2 | !4!F !5!G z2 |", "!3!E4 | Z | !2!D2 z !5!G | !1!C4 |]"],
  2: ["|: !5!C, !4!D, !3!E,2 | !1!A,2 !2!G,2 :|", "!5!C,2 !1!G,2 | !2!C,2 !5!G,,2 | !2!C,4 |]"],
  3: [
    ["!2!G | !3!B !4!c !5!d/!4!c/ | !3!B3/2 !2!A/ !1!G | z3 | z2", "z | z3 | z3 | !5!G,, !4!A,, !3!B,, | !1!D,2"],
    ["!1!D | !2!G !1!^F !2!G | !3!A2 z | !2!G2 |]", "z | Z | Z | z2 |]"],
  ],
  4: [
    ["!1!C/!2!D/ !3!E- E2 | !5!G4 | [!1!C!3!E!5!G]4 | !4!F/!3!E/ !2!D !1!C2 |]", "[!5!C,!1!G,]4 | !5!C,!2!G,!1!A,!2!G, | !5!C,4 | [!5!G,,!1!D,]2 [!5!C,!1!G,]2 |]"],
  ],
  5: [["!1!C/4!2!D/4!3!E/4!4!F/4 !5!G/!3!E!4!F/ !2!^D | !3!E4 |]", "!5!C,/!3!E,/!1!G, [!5!_B,,!1!A,]2 | [!5!C,!3!E,!2!G,!1!B,]4 |]"]],
};
const WISH: Record<number, Wish> = { 3: { M: "M:3/4", K: "K:G" } };

describe("a good song", () => {
  it.each([1, 2, 3, 4, 5])("of world %i has no problems", (world) => {
    expect(check(world, GOOD[world], WISH[world])).toEqual([]);
  });

  it("may be the example of songs/README.md", () => {
    const example = /```abc\n(.*?)```/s.exec(readFileSync(new URL("../songs/README.md", import.meta.url), "utf8"))?.[1] ?? "";
    expect(checkSong("songs/4-01-the-made-up-song.abc", example, YEAR)).toEqual([]);
  });
});

/** Exactly one problem, with this rule in brackets if it may be excused, and these words. */
function expectOne(problems: string[], rule: string, message: RegExp): void {
  expect(problems).toHaveLength(1);
  if (Object.hasOwn(EXCUSABLE, rule)) expect(problems[0]).toContain(`[${rule}]`);
  else expect(problems[0]).not.toMatch(/\[[a-z-]+\]$/);
  expect(problems[0]).toMatch(message);
}

describe("a message", () => {
  it("tells file, line, column and bar, what is wrong, and what is allowed", () => {
    expect(check(1, ["!1!C4 | !5!G4 |", "!1!C4 | !5!A4 |]"])).toEqual([
      "songs/1-03-made-up.abc:16:19: Bar 4: A4 is too high: world 1 goes from C4 to G4 (C4 is the middle C).",
    ]);
  });

  it("is there for each problem, and only once if the phrase is repeated", () => {
    const problems = check(2, ["|: !5!C,4 | !1!^F,4 | !1!B,4 :|"]);
    expect(problems).toHaveLength(2);
    expect(problems[0]).toMatch(/Bar 2: World 2 has no F♯, only white keys\. \[black-keys\]$/);
    expect(problems[1]).toMatch(/Bar 3: B3 is too high/);
  });

  it("is that of the parser if the song cannot be read", () => {
    expectOne(check(1, ["!1!C4 | !1!C3 | !1!C4 |]"]), "text", /too long|too short/);
  });

  it("counts an upbeat as bar 0, and the two parts of a bar around a repeat as one", () => {
    const wish = { M: "M:3/4" };
    const rests = "z | Z | z2";
    const problems = check(3, [["|: !1!^C | !1!D3 | !1!D2 :|", `|: ${rests} :|`], ["!1!D | !1!D3 | !2!^G2 |]", `${rests} |]`]], wish).filter((problem) => problem.includes("black-keys"));
    expect(problems.map((problem) => /: (Upbeat|Bar \d+):/.exec(problem)?.[1])).toEqual(["Upbeat", "Bar 4"]);
  });
});

describe("the world", () => {
  const TWO = "!1!C4 | !1!C4 |]";
  const low = "!5!C,4 | !5!C,4 |]";

  it.each<[string, number, (string | [string, string])[], Wish, string, RegExp]>([
    ["too low a key", 1, ["!1!B,4 | !1!C4 |]"], {}, "range", /B3 is too low: world 1 goes from C4 to G4/],
    ["too high a key", 5, [["!4!a4 | !5!b4 |]", "Z | Z |]"]], {}, "range", /B5 is too high: world 5 goes from E2 to A5/],
    ["another hand", 1, [low], { RH: "", LH: "V:LH clef=bass" }, "hands", /./],
    ["one hand only", 3, [TWO], { score: "", LH: "" }, "hands", /for the right hand and the left hand, but the song is for the right hand/],
    ["another clef", 1, [TWO], { RH: "V:RH clef=bass" }, "hands", /in the treble clef/],
    ["another meter", 1, ["!1!C2 | !1!C2 |]"], { M: "M:2/4" }, "meter", /does not have 2\/4, only 4\/4 and 3\/4/],
    ["too many signs at the clef", 2, [low], { K: "K:Bb" }, "key", /has 2 flats, but world 2 has at most no sharps or 1 flat/],
    ["an eighth", 1, ["!1!C/!2!D/ !3!E z2 | !1!C4 |]"], {}, "notes", /no eighth, only quarter, half, dotted half and whole/],
    ["an eighth rest", 2, ["!5!C,3 z/ z/ | !5!C,4 |]"], {}, "notes", /no eighth rest/],
    ["a sixteenth", 4, [["!1!C/4!2!D/4!1!C/ !1!C z2 | !1!C4 |]", "Z | Z |]"]], {}, "notes", /no sixteenth/],
    ["another black key", 3, [["!2!^G4 | !1!A4 |]", "Z | Z |]"]], {}, "black-keys", /no G♯, only F♯ and B♭ and the white keys/],
    ["the same key with another name", 4, [["!2!_A4 | !1!G4 |]", "Z | Z |]"]], {}, "black-keys", /no A♭/],
    ["a natural sign", 1, ["!4!=F4 | !1!C4 |]"], {}, "black-keys", /no accidentals/],
    ["an upbeat", 2, ["!5!C, | !5!C,4 | !5!C,3 |]"], {}, "upbeat", /Upbeats come in world 3/],
    ["a tie", 3, [["!1!C4- | C4 |]", "Z | Z |]"]], {}, "tie", /Ties come in world 4/],
    ["a syncope", 4, [["!1!C/!2!D!1!C/ z2 | !1!C4 |]", "Z | Z |]"]], {}, "syncope", /between two beats/],
    ["too short a phrase", 1, ["!1!C4 |", "!1!C4 | !1!C4 |]"], {}, "phrase", /number 1, has 1 bar\./],
    ["too long a phrase", 1, ["!1!C4 | C4 | C4 | C4 | C4 |]".replaceAll(" C4", " !1!C4")], {}, "phrase", /has 5 bars.*two to four/],
    ["a phrase without notes", 1, ["Z | Z |", TWO], {}, "empty", /nothing to play/],
    ["too fast a tempo", 1, [TWO], { Q: "Q:1/4=130", slow: "%%piano-fox:slow-tempo 80" }, "tempo", /130 beats a minute are too fast: world 1 has 80 to 120/],
    ["too slow a tempo", 2, [low], { Q: "Q:1/4=70" }, "tempo", /too slow/],
    ["no slower tempo for the first star", 1, [TWO], { slow: "%%piano-fox:slow-tempo 100" }, "tempo", /from 50 to 99, not 100/],
    ["both hands in turns together", 3, [["!1!C4 | !1!C4 |]", "Z | !5!C,4 |]"]], {}, "together", /they take turns/],
    ["hands which cross", 4, [["!1!C4 | !1!C4 |]", "Z | !1!D4 |]"]], {}, "together", /hands cross.*D4, above C4/],
    ["both hands on one key", 4, [["!1!C4 | !1!C4 |]", "Z | z2 !1!C2 |]"]], {}, "together", /Both hands need the key C4/],
    ["no simple hand", 4, [["!1!C/!2!D/ !3!E3 | !1!C4 |]", "!5!C,3 !4!D,/!3!E,/ | !5!C,4 |]"]], {}, "together", /between the beats in this bar/],
    ["chords", 3, [["Z | !1!C4 |]", "[!5!C,!1!G,]4 | Z |]"]], {}, "chord", /has 2 keys here, but in world 3 it has one key/],
  ])("does not allow %s", (_, world, phrases, wish, rule, message) => {
    expectOne(check(world, phrases, wish), rule, message);
  });

  it("does not have repeat signs in world 1", () => {
    expectOne(check(1, ["|: !1!C4 | !1!C4 :|"]), "repeat", /Write the part out again\. \[repeat\]$/);
  });

  it("counts dotted quarters in 6/8, where a quarter after an eighth is no syncope", () => {
    const wish = { M: "M:6/8", L: "L:1/8", Q: "Q:3/8=60", slow: "%%piano-fox:slow-tempo 40" };
    expect(check(4, [["!1!C !2!D2 !3!E3 | !1!C6 |]", "!5!C,3 !5!C,3 | !5!C,6 |]"]], wish)).toEqual([]);
    expectOne(check(4, [["!1!C2 !2!D2 !3!E2 | !1!C6 |]", "Z | Z |]"]], wish), "syncope", /./);
  });

  it("allows a changed tempo only within its limits", () => {
    const text = `${song(1, ["!1!C4 | !1!C4 |"])}Q:1/4=140\n[V:RH] !1!C4 | !1!C4 |]\n`;
    expect(checkSong(nameFor(1), text, YEAR)).toEqual([expect.stringMatching(/^songs\/1-03-made-up\.abc:16:1: 140 beats.*too fast/)]);
  });
});

describe("the fingers", () => {
  const right = (bars: string, world = 4) => check(world, [[bars, "Z | Z |]"]]);

  it("are at each note", () => {
    expectOne(check(1, ["!1!C2 D2 | !1!C4 |]"]), "finger", /no finger/);
    expectOne(right("[!1!CE]4 | !1!C4 |]"), "finger", /no finger/);
  });

  it("stay on their keys in world 1", () => {
    expectOne(check(1, ["!2!C4 | !1!C4 |]"]), "position", /C4 has finger 2.*C 1, D 2, E 3, F 4, G 5/);
  });

  it("are the estimated size of the hands of children", () => {
    expect(SMALL_CHILD.spans).toEqual({ "1-2": 6, "1-3": 7, "1-4": 9, "1-5": 9, "2-3": 3, "2-4": 4, "2-5": 6, "3-4": 2, "3-5": 4, "4-5": 3 });
    expect(SMALL_CHILD.passing).toEqual({ "1-2": 3, "1-3": 2, "1-4": 2 });
    expect(LARGER_CHILD.spans).toEqual({ "1-2": 7, "1-3": 9, "1-4": 11, "1-5": 11, "2-3": 3, "2-4": 5, "2-5": 7, "3-4": 3, "3-5": 5, "4-5": 3 });
    expect(LARGER_CHILD.passing).toEqual({ "1-2": 3, "1-3": 3, "1-4": 2 });
  });

  it.each([
    ["one finger on two keys", "[!1!C!1!E]4 | !1!C4 |]", "one-finger", /C4 \(finger 1\) and E4 \(finger 1\)/],
    ["crossed fingers", "[!2!C!1!E]4 | !1!C4 |]", "order", /higher keys have higher fingers/],
    ["an octave", "[!1!C!5!c]4 | !1!C4 |]", "span", /12 keys apart.*reaches 9 with fingers 1 and 5 in world 4/],
    ["a third with 3 and 4", "[!3!D!4!F]4 | !3!D4 |]", "span", /reaches 2/],
    ["too wide a grip while another key is held", "[!1!C-!4!F]2 [C!5!c]2 | !1!C4 |]", "span", /C4 \(finger 1\) and C5 \(finger 5\)/],
    ["a finger which still holds another key", "[!1!C-!4!F]2 [C!1!D]2 | !1!C4 |]", "one-finger", /./],
  ])("cannot strike together: %s", (_, bars, rule, message) => {
    expectOne(right(bars), rule, message);
  });

  it("go the other way in the left hand", () => {
    const left = (bars: string) => check(4, [["Z | Z |]", bars]]);
    expect(left("[!5!C,!3!E,!1!G,]4 | !5!C,4 |]")).toEqual([]);
    expectOne(left("[!1!C,!5!G,]4 | !1!C,4 |]"), "order", /higher keys have lower fingers/);
  });

  it("need time to move to another place, more if it is far", () => {
    const eighths = (notes: string) => right(`${notes} z3 | !1!C4 |]`);
    expect(right("!1!C !1!G z2 | !1!C4 |]")).toEqual([]);
    expectOne(eighths("!1!C/ !1!G/"), "move", /From C4 \(finger 1\) to G4 \(finger 1\).*has 0\.30 seconds.*needs 0\.35/);
    expectOne(eighths("!3!C/ !4!C/"), "move", /changes on the same key/);
    expectOne(eighths("!2!C/ !4!G/"), "move", /7 keys, and these fingers reach 4/);
    expect(right("!1!C !5!c z2 | !1!C4 |]")).toEqual([]);
    expectOne(right("!1!C !5!d z2 | !1!C4 |]"), "move", /needs 0\.70/);
  });

  it("may be passed by the thumb, but not by each other, and not yet in world 2", () => {
    expect(right("!1!C/ !2!D/ !3!E/ !1!F/ z2 | !1!C4 |]")).toEqual([]);
    expect(right("!4!F/ !1!G/ !3!F/ z/ z2 | !1!C4 |]")).toEqual([]);
    expectOne(right("!3!C/ !1!F/ z3 | !1!C4 |]"), "move", /thumb passes too far/);
    expectOne(right("!3!E/ !2!F/ z3 | !1!C4 |]"), "move", /fingers cross/);
    // At this tempo, a quarter is too short for a move in world 2.
    const fast = { Q: "Q:1/4=121", slow: "%%piano-fox:slow-tempo 80" };
    expect(check(2, ["!3!C, !1!D, !3!E,2 | !5!C,4 |]"], fast).join("\n")).toMatch(/\[move\]/);
  });

  it("are also looked at from one phrase to the next", () => {
    const problems = check(4, [["!1!C4 | z3 z/ !1!C/ |", "Z | Z |"], ["!1!c4 | !1!c4 |]", "Z | Z |]"]]);
    expectOne(problems, "move", /^songs\/4-03-made-up\.abc:19:11: Bar 3: From C4/);
  });

  it("reach farther in world 5", () => {
    const seventh = "[!1!C!5!B]4 | !1!C4 |]";
    expectOne(right(seventh), "span", /11 keys/);
    expect(right(seventh, 5)).toEqual([]);
    expectOne(right("[!1!C!5!c]4 | !1!C4 |]", 5), "span", /reaches 11/);
  });
});

describe("an exception", () => {
  const octave: [string, string][] = [["[!1!C!5!c]4 | [!1!C!5!c]4 |]", "Z | Z |]"]];
  const exception = (what: string) => ({ exception: `%%piano-fox:exception ${what}` });

  it("counts for its rule in its bar only", () => {
    expectOne(check(4, octave, exception("span bar 2: The lower key may be left out")), "span", /Bar 1/);
    const both = exception("span bar 1: The lower key may be left out\n%%piano-fox:exception span bar 2:\n+:The same as in bar 1");
    expect(check(4, octave, both)).toEqual([]);
  });

  it("without a bar counts only for the song as a whole", () => {
    expect(check(1, ["!1!C4 | !1!C4 |]"], { Q: "Q:1/4=76", ...exception("tempo: A lullaby must not be faster") })).toEqual([]);
    expect(check(4, octave, exception("span: The lower key may be left out"))).toEqual([expect.stringMatching(/song as a whole/), expect.stringMatching(/Bar 1: .* The same in bar 2\. \[span\]$/)]);
  });

  it("must be needed, known and explained", () => {
    const good = "!1!C4 | !1!C4 |]";
    expectOne(check(1, [good], exception("span bar 1: The lower key may be left out")), "exception", /Nothing in bar 1 needs/);
    expectOne(check(1, [good], exception("rights: I am sure that it is free")), "exception", /no exceptions for "rights"/);
    expectOne(check(1, [good], exception("constructor: I am sure that it is free")), "exception", /no exceptions for "constructor"/);
    expectOne(check(1, [good], exception("just because")), "text", /Write an exception with its rule/);
    expect(check(4, [["[!1!C!5!c]4 | !1!C4 |]", "Z | Z |]"]], exception("span bar 1: sorry"))).toEqual([expect.stringMatching(/Give the reason/)]);
  });

  it("does not exist for the range", () => {
    expect(check(1, ["!1!C4 | !5!A4 |]"], exception("range bar 2: It is only one key more"))).toHaveLength(2);
  });
});

describe("the rights", () => {
  const TWO = ["!1!C4 | !1!C4 |]"];
  const died = (year: number, today = YEAR) => checkSong(nameFor(1), song(1, TWO, { C: `C:Somebody (died ${year})` }), today);

  it("end 70 years after the year of death, by today", () => {
    expect(died(1955)).toEqual([]);
    expectOne(died(1956), "rights", /from 2027 on/);
    expect(died(1956, 2027)).toEqual([]);
    expectOne(died(2030), "rights", /cannot have died/);
  });

  it("are looked at for each author", () => {
    expectOne(check(1, TWO, { C: "C:First (1800-1850)\nC:Second (1900-1990)" }), "rights", /:5:1: Second died in 1990/);
  });

  it("need an edition with an old year", () => {
    expectOne(check(1, TWO, { B: "B:Somebody, Some Songs" }), "rights", /year of the printed edition is missing/);
    expectOne(check(1, TWO, { B: "B:Somebody, Some Songs (London, 1931), p. 1850000" }), "rights", /1931 is too new.*in 1930 or before/);
    expect(check(1, TWO, { B: "B:Somebody, Some Songs (London, 1930)" })).toEqual([]);
    expect(check(1, TWO, { B: "B:New edition (2001)\nB:Old edition (1901)" })).toEqual([]);
  });

  it.each(["Happy Birthday", "When the Saints Go Marching In", "We Wish You a Merry Christmas", "Scarborough Fair"])("need a note for %s", (title) => {
    const file = `songs/1-03-${title.toLowerCase().replaceAll(" ", "-")}.abc`;
    const with_ = (rights: string) => checkSong(file, song(1, TWO, { T: `T:${title}`, rights }), YEAR);
    expectOne(with_(""), "rights", /special care/);
    expectOne(with_("%%piano-fox:rights Checked."), "rights", /special care/);
    expect(with_("%%piano-fox:rights Compared with the edition of 1850, note by note; made up for this test.")).toEqual([]);
  });

  it("are left to a person in the end", () => {
    const text = song(1, TWO, { C: "C:Somebody (died 1900)" });
    expect(forAPerson(nameFor(1), text).join("\n")).toMatch(/Somebody, died 1900.*Some Songs.*CC0/s);
  });
});

describe("the name of the file", () => {
  const text = (title: string) => song(1, ["!1!C4 | !1!C4 |]"], { T: `T:${title}` });

  it("has the world, the level and the beginning of a title", () => {
    const problems = (name: string, title = "Made up") => checkSong(`songs/${name}`, text(title), YEAR);
    expect(problems("1-03-made.abc")).toEqual([]);
    expect(problems("1-03-fur-elise.abc", "Für Elise (first part)")).toEqual([]);
    expect(problems("1-03-fuer-elise.abc", "Für Elise")).toEqual([]);
    expect(problems("1-03-sur-le-pont-davignon.abc", "First\nT:Sur le pont d'Avignon")).toEqual([]);
    expectOne(problems("1-03-mad.abc"), "name", /no title/);
    expectOne(problems("1-04-made-up.abc"), "name", /:7:1: The file is named for world 1, level 4, but inside it says world 1, level 3/);
    expectOne(problems("made-up.abc"), "name", /does not fit/);
  });

  it("is there once for each level, and nothing else is in the folder", () => {
    expect(checkFolder([])).toEqual([]);
    expect(checkFolder(["README.md", "1-01-one.abc", "1-02-two.abc", "2-01-one.abc", "1-10-ten.abc"])).toEqual([]);
    expect(checkFolder(["1-01-two.abc", "1-01-one.abc"])).toEqual([expect.stringMatching(/1-01-two\.abc: World 1, level 1 is already in songs\/1-01-one\.abc/)]);
    for (const name of ["1-1-one.abc", "6-01-one.abc", "1-11-one.abc", "1-01-One.abc", "1-01-one.abc.txt", "1-01-one.ABC", "more"]) {
      expect(checkFolder([name])).toEqual([expect.stringContaining(`songs/${name}: This is not the name`)]);
    }
  });
});

describe("the phone", () => {
  it("shows what passes: the layout finds room for it", () => {
    const { device, music } = planScreen(854, 385);
    for (const world of [1, 2, 3, 4, 5]) {
      const read = readSong(nameFor(world), song(world, GOOD[world], WISH[world]));
      expect(planLayout(read, { phrases: read.phrases.map((_, i) => i), fingers: true, device, ...music }).tooLarge).toBe(false);
    }
  });

  it("must have room for two bars at once", () => {
    const run = "!1!C/4!2!D/4!3!E/4!4!F/4".repeat(4);
    const dense = check(5, [[`${run} | ${run} |]`, "Z | Z |]"]]);
    expect(dense.filter((problem) => /on a phone/.test(problem))).toEqual([expect.stringMatching(/Bar 1: This bar and the next one do not fit/)]);
  });

  it("must have room for the height", () => {
    const problems = check(5, [["!f! !fermata! !5!a !1!E,, z2 | Z |]", "!f! !5!E,, z !1!a z | Z |]"]], { RH: "V:RH clef=bass", LH: "V:LH clef=treble" });
    expectOne(problems, "phone", /too high for a phone/);
  });
});
