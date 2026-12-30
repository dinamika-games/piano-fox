import { describe, expect, it } from "vitest";
import type { Beat } from "../src/judge/beat.ts";
import { distanceOf } from "../src/judge/distance.ts";
import { Judge } from "../src/judge/judge.ts";
import { type Expected, halvesOf, passageOf, passageOfKeys } from "../src/judge/passage.ts";
import { type Change, Repetition, type RepetitionOptions, type RepetitionState, STAGES, type Step, STUCK } from "../src/judge/repetition.ts";
import { type RoundChange, Rounds } from "../src/judge/rounds.ts";
import { Timekeeper } from "../src/judge/timekeeper.ts";
import { PLAIN_TIME, type TimeRule } from "../src/judge/timing.ts";
import { endingOf, type News, type NoteVerdict } from "../src/judge/try.ts";
import { Waiting } from "../src/judge/waiting.ts";
import { readSong, type Song } from "../src/music/song.ts";
import { loadSong } from "../src/music/songs.ts";
import { randomNumbers } from "./sounds.ts";

const song = await loadSong(1, 1);
const [E, D, C] = [64, 62, 60];

const made = (music: string, meter = "4/4") =>
  readSong(
    "made-up.abc",
    `%abc-2.1\nX:101\nT:Made up\nC:Trad.\nO:Nowhere\nB:Nothing\nZ:abc-copyright CC0 1.0\n%%piano-fox:world 1\n%%piano-fox:level 1\n%%piano-fox:slow-tempo 80\nM:${meter}\nL:1/4\nQ:1/4=108\nV:RH clef=treble\nK:C\n${music}`,
  );

/** What a made-up child strikes for a note: a key and how late, or nothing. */
type Child = (note: Expected, step: Step) => { key?: number; late?: number } | undefined;
const right: Child = () => ({});
const wrongAt = (index: number): Child => ({ index: own }, step) => (step.do === "play" && own === index ? { key: 71 } : {});
/** Right without the beat, but the first note of each try in time is wrong. */
const wrong: Child = ({ index }, step) => (step.do === "play" && index === 0 ? { key: 71 } : {});

/** The whole way from the strikes over the judge to the next step, with a made-up clock. */
class Lesson {
  readonly keeper: Timekeeper;
  readonly verdicts: NoteVerdict[] = [];
  readonly changes: Change[] = [];
  repetition: Repetition;
  private now = 0;

  constructor(song: Song, options: RepetitionOptions = {}, private readonly rule?: TimeRule) {
    this.repetition = new Repetition(song, options);
    this.keeper = new Timekeeper();
  }

  get step(): Step {
    return this.repetition.step;
  }

  /** One step. In a try, the child plays until it ends, or gives up after a minute. */
  go(child: Child): Change | undefined {
    const { repetition, keeper } = this;
    const { step } = repetition;
    const time = this.rule ?? keeper.rule();
    const next = repetition.newTry(time);
    if (next === undefined) throw new Error(`Nothing to play: ${step.do}`);
    let last: Change | undefined;
    let beat: Beat | undefined;
    let isOver = false;
    const strike = (note: Expected, at: number) => {
      const does = child(note, step);
      if (does === undefined || note.keys === "clap") return;
      const seconds = at + (does.late ?? 0);
      const keys = does.key === undefined ? note.keys : [does.key];
      for (const what of keys) judge.add({ what, seconds, certainty: 0.99, source: "microphone" });
    };
    const judge: Judge = new Judge((news: News) => {
      if (news.what === "verdict") this.verdicts.push(news.verdict);
      if (news.what === "play") judge.setQuiet(news.beat.secondsAt(news.passage.length));
      if (news.what === "beat") {
        ({ beat } = news);
        if (step.do === "play") for (const note of step.passage.notes) strike(note, beat.secondsAt(note.start));
      }
      if (news.what === "ask" && beat === undefined) strike(news.note, this.now + 0.5);
      const change = repetition.hear(news);
      if (change !== undefined) {
        this.changes.push(change);
        last = change;
      }
      if (news.what !== "end") return;
      isOver = true;
      keeper.learn(news.ending);
    });
    judge.begin(next, this.now);
    for (let i = 0; i < 1200 && !isOver; i++) judge.setTime((this.now += 0.1), this.now - 0.3);
    if (!isOver) judge.stop();
    return last;
  }

  /** Until this phrase is finished; gives the plays which it took. */
  winPhrase(child: Child = right): number {
    const { phrase } = this.step;
    for (let plays = 0, i = 0; i < 30; i++) {
      if (this.step.phrase !== phrase || this.step.do === "done") return plays;
      if (this.step.do === "offer") this.repetition.choose("again");
      if (this.step.do === "play") plays++;
      this.go(child);
    }
    throw new Error("The phrase was never won.");
  }
}

const TRUSTED = PLAIN_TIME;
const lesson = (options?: RepetitionOptions, of = song) => new Lesson(of, options, TRUSTED);
const playOf = ({ step }: { step: Step }) => {
  if (step.do !== "play") throw new Error(`It is ${step.do}`);
  return step;
};
/** Makes one mistake and finds the notes, so that the next step is to play again. */
function fail(one: Lesson, child: Child = wrong): void {
  one.go(child);
  if (one.step.do === "offer") one.repetition.choose("again");
  expect(one.step.do).toBe("notes");
  one.go(right);
  expect(one.step.do).toBe("play");
}

describe("the halves of a phrase", () => {
  const halves = (music: string, meter?: string) =>
    halvesOf(passageOf({ beatsPerBar: 4 }, [made(music, meter).phrases[0]]))?.map(({ notes, length, upbeat }) => ({ keys: notes.map(({ keys }) => keys[0]), starts: notes.map(({ start }) => start), length, upbeat }));

  it("are cut at the bar line in the middle", () => {
    expect(halves("[V:RH] E2 D2 | C2 z2 |]")).toEqual([
      { keys: [E, D], starts: [0, 2], length: 4, upbeat: 0 },
      { keys: [C], starts: [0], length: 4, upbeat: 0 },
    ]);
  });

  it("are cut within the bar if there is only one", () => {
    expect(halves("[V:RH] E D C D |]")).toMatchObject([{ keys: [E, D], upbeat: 0 }, { keys: [C, D], starts: [0, 1], upbeat: 2 }]);
  });

  it("do not leave an upbeat alone", () => {
    expect(halves("[V:RH] E | C D E D | C3 |]")).toMatchObject([{ keys: [E, C, D, E, D], upbeat: 1 }, { keys: [C], upbeat: 0 }]);
  });

  it("keep a rest at the bar line", () => {
    expect(halves("[V:RH] E2 D2 | z2 C2 |]")).toMatchObject([{ length: 4 }, { keys: [C], starts: [2] }]);
  });

  it("do not exist for one note", () => {
    expect(halves("[V:RH] E4 |]")).toBeUndefined();
  });
});

describe("a song, phrase by phrase", () => {
  it("is won by who plays all right, each phrase once at the slow tempo", () => {
    const one = lesson();
    expect(playOf(one)).toMatchObject({ phrase: 0, tempo: 80, part: "whole", showKeys: false, foxFirst: false, wins: true });
    expect([1, 2, 3, 4].map(() => one.go(right))).toEqual(["phrase won", "phrase won", "phrase won", "all won"]);
    expect(one.step).toEqual({ do: "done", phrase: 4 });
    expect(one.repetition.newTry(TRUSTED)).toBeUndefined();
    expect(one.repetition.state.finished).toEqual(Array(4).fill({ mistakes: 0 }));
  });

  it("asks for the missed note and the one before it, without the beat, and then for the same phrase", () => {
    const one = lesson();
    const before = playOf(one);
    expect(one.go(wrongAt(1))).toBe("same again");
    expect(one.step).toMatchObject({ do: "notes", phrase: 0, missed: { keys: [D], index: 1 }, showKeys: false });
    expect(one.step.do === "notes" && one.step.passage.notes.map(({ keys }) => keys[0])).toEqual([E, D]);
    expect(one.repetition.newTry(TRUSTED)).toBeInstanceOf(Waiting);
    expect(one.go(right)).toBe("to the phrase");
    expect(playOf(one)).toEqual({ ...before, missed: before.passage.notes[1] });
  });

  it("asks for the first note alone, as there is none before it", () => {
    const one = lesson();
    one.go(wrongAt(0));
    expect(one.step).toMatchObject({ do: "notes", passage: { notes: [{ keys: [E] }] }, missed: { keys: [E] } });
  });

  it("follows the table of the design", () => {
    const one = lesson();
    const tries = [playOf(one)];
    for (let i = 0; i < 5; i++) {
      fail(one);
      tries.push(playOf(one));
    }
    expect(tries.map(({ tempo, part, showKeys, foxFirst }) => [Math.round(tempo), part, showKeys, foxFirst])).toEqual([
      [80, "whole", false, false],
      [80, "whole", false, false],
      [64, "whole", false, false],
      [52, "whole", false, false],
      [52, "first half", false, false],
      [52, "first half", true, true],
    ]);
    expect(one.go(wrong)).toBe("offer");
    expect(one.step).toMatchObject({ do: "offer", phrase: 0 });
  });

  it("takes the help away one by one, and is won only without any", () => {
    const one = lesson();
    for (let i = 0; i < 5; i++) fail(one);
    const steps: unknown[] = [];
    while (one.step.phrase === 0) {
      const { stage, part, showKeys, foxFirst, wins } = playOf(one);
      steps.push([stage, part, showKeys, foxFirst, wins, one.go(right)]);
    }
    expect(steps).toEqual([
      ["fox first", "first half", true, true, false, "other half"],
      ["fox first", "second half", true, true, false, "less help"],
      ["keys shown", "whole", true, false, false, "less help"],
      ["slowest", "whole", false, false, false, "less help"],
      ["slower", "whole", false, false, false, "less help"],
      ["as written", "whole", false, false, true, "phrase won"],
    ]);
    expect(one.repetition.state.finished).toEqual([{ mistakes: 5 }]);
    expect(playOf(one)).toMatchObject({ phrase: 1, stage: "as written", missed: undefined });
  });

  it("begins with the half in which the note was missed, then the other, then both", () => {
    const one = lesson();
    for (let i = 0; i < 4; i++) fail(one, wrongAt(2));
    expect(playOf(one)).toMatchObject({ part: "second half", missed: { keys: [C], index: 0 } });
    expect(one.go(right)).toBe("other half");
    expect(playOf(one)).toMatchObject({ part: "first half", missed: undefined });
    expect(one.go(right)).toBe("less help");
    expect(playOf(one)).toMatchObject({ part: "whole", stage: "slowest" });
  });

  it("stays at the half which was missed, and does not ask again for the one which was right", () => {
    const one = lesson();
    for (let i = 0; i < 4; i++) fail(one);
    one.go(right);
    fail(one);
    expect(playOf(one)).toMatchObject({ part: "second half", stage: "fox first" });
    expect(one.go(right)).toBe("less help");
  });

  it("takes back only one step of the help after a mistake, wherever the child is on the way down", () => {
    const seen: string[][] = [];
    for (let clean = 1; clean <= 5; clean++) {
      const one = lesson();
      for (let i = 0; i < 5; i++) fail(one);
      for (let i = 0; i < clean; i++) one.go(right);
      const before = playOf(one).stage;
      fail(one);
      seen.push([before, playOf(one).stage]);
    }
    expect(seen).toEqual([["fox first", "fox first"], ["keys shown", "fox first"], ["slowest", "halves"], ["slower", "slowest"], ["as written", "slower"]]);
  });

  it("leads up to the most help again if several tries in a row go wrong", () => {
    const one = lesson();
    for (let i = 0; i < 2; i++) fail(one);
    one.go(right);
    expect(playOf(one).stage).toBe("as written");
    const stages = [1, 2, 3].map(() => {
      fail(one);
      return playOf(one).stage;
    });
    expect(stages).toEqual(["slower", "slowest", "halves"]);
    // The offer still goes by all mistakes of the phrase, and the help stays where it is.
    expect(one.go(wrong)).toBe("offer");
    one.repetition.choose("again");
    one.go(right);
    expect(playOf(one)).toMatchObject({ stage: "fox first", part: "first half" });
  });

  it("asks for both halves again if they come back", () => {
    const one = lesson();
    for (let i = 0; i < 4; i++) fail(one);
    one.go(right);
    one.go(right);
    expect(playOf(one)).toMatchObject({ stage: "slowest", part: "whole" });
    fail(one, wrongAt(2));
    expect(playOf(one)).toMatchObject({ stage: "halves", part: "second half" });
    expect([one.go(right), one.go(right)]).toEqual(["other half", "less help"]);
  });

  it("goes on from the step which an older version has kept, however many mistakes there were", () => {
    for (const [stage, next] of [["as written", "slower"], ["slower", "slowest"], ["slowest", "halves"], ["halves", "fox first"], ["keys shown", "fox first"], ["fox first", "fox first"]]) {
      const one = lesson({ state: { finished: [], mistakes: 9, hesitated: 0, stage, half: 0, otherHalf: false, excused: 0, at: "play" } });
      expect(playOf(one).stage).toBe(stage);
      fail(one);
      expect(playOf(one).stage).toBe(next);
    }
  });

  it("leaves out the halves if there is only one note", () => {
    const one = lesson({}, made("[V:RH] E4 |]"));
    for (let i = 0; i < 4; i++) fail(one);
    expect(playOf(one)).toMatchObject({ part: "whole", foxFirst: true });
    for (let i = 0; i < 2; i++) one.go(right);
    expect(playOf(one).stage).toBe("slowest");
    // One step from there is the same as on the way up.
    fail(one);
    expect(playOf(one)).toMatchObject({ part: "whole", stage: "fox first" });
    // Fox first, keys shown, slowest, slower, as written.
    expect(one.winPhrase()).toBe(5);
  });

  it("comes back to the same phrase after a game, a break, and no to both, and offers it again", () => {
    for (const choice of ["game", "break", "again"] as const) {
      const one = lesson();
      for (let i = 0; i < 5; i++) fail(one);
      one.go(wrong);
      one.repetition.choose(choice);
      if (choice === "game") {
        expect(one.step).toMatchObject({ do: "game", passage: { notes: [{ keys: [E] }, { keys: [D] }, { keys: [C] }] } });
        one.go(right);
      }
      expect(one.step).toMatchObject({ do: "notes", phrase: 0 });
      one.go(right);
      expect(playOf(one)).toMatchObject({ phrase: 0, stage: "fox first" });
      const changes = [1, 2, 3].map(() => {
        const change = one.go(wrong);
        if (one.step.do === "notes") one.go(right);
        return change;
      });
      expect(changes).toEqual(["same again", "same again", "offer"]);
    }
  });

  it("shows the keys to who looks in vain for a note without the beat, but not for the phrase", () => {
    const one = lesson();
    one.go(wrong);
    const { repetition } = one;
    const judge = new Judge((news) => repetition.hear(news));
    judge.begin(repetition.newTry(TRUSTED)!, 0);
    for (let i = 0; i < STUCK; i++) {
      expect(repetition.step).toMatchObject({ do: "notes", showKeys: false });
      judge.add({ what: 71, seconds: i + 1, certainty: 0.99, source: "microphone" });
      judge.setTime(i + 1.9);
    }
    expect(repetition.step).toMatchObject({ do: "notes", showKeys: true });
    judge.add({ what: E, seconds: 6, certainty: 0.99, source: "microphone" });
    judge.setTime(7);
    expect(repetition.step).toMatchObject({ do: "play", showKeys: false });
  });

  it("does not count what was not clear, nor a pause", () => {
    const one = lesson();
    const { repetition } = one;
    const before = repetition.step;
    const [first, second] = playOf(one).passage.notes;
    const verdicts: NoteVerdict[] = [{ result: "right", note: first, played: [], seconds: 1 }, { result: "not sure", note: second, played: [], seconds: 2 }];
    repetition.newTry(TRUSTED);
    verdicts.forEach((verdict) => repetition.hear({ what: "verdict", verdict }));
    expect(repetition.hear({ what: "end", ending: endingOf(playOf(one).passage.notes, verdicts, 3) })).toBe("not sure");
    expect(repetition.step).toEqual({ ...before, trouble: "unclear" });

    const judge = new Judge((news) => one.changes.push(...[repetition.hear(news) ?? []].flat()));
    judge.begin(repetition.newTry(TRUSTED)!, 0);
    judge.setTime(1);
    judge.stop();
    expect(one.changes).toEqual(["stopped"]);
    expect(repetition.step).toEqual({ ...before, trouble: "unclear" });
    expect(repetition.state.mistakes).toBe(0);
  });

  it("goes past a phrase only if an adult skips it", () => {
    const one = lesson();
    fail(one);
    one.repetition.skip();
    expect(playOf(one)).toMatchObject({ phrase: 1, stage: "as written", missed: undefined });
    expect(one.repetition.state.finished).toEqual([{ mistakes: 1, skipped: true }]);
    for (let i = 0; i < 5; i++) one.repetition.skip();
    expect(one.step).toEqual({ do: "done", phrase: 4 });
  });
});

describe("while the delay is not known", () => {
  const late = (seconds: number): Child => () => ({ late: seconds });

  it("being off the beat is no mistake, and the music goes on", () => {
    // At the tempo of the song, so late is off the beat until the delay is learned.
    const one = new Lesson(song, { concert: true });
    expect(one.go(late(0.22))).toBe("getting to know");
    expect(one.verdicts.length).toBe(17);
    expect(one.verdicts.some(({ result }) => result === "too late")).toBe(true);
    expect(one.repetition.state).toMatchObject({ mistakes: 0, excused: 1 });
    expect(one.step).toMatchObject({ do: "play", phrase: 0 });
    // More than a third of a beat: the timekeeper wants to see it twice before it believes it.
    expect(one.go(late(0.22))).toBe("getting to know");
    expect(one.go(late(0.22))).toBe("all won");
    expect(one.repetition.state.finished).toEqual(Array(4).fill({ mistakes: 0 }));
  });

  it("a wrong tone is one, and stops the music", () => {
    const one = new Lesson(song);
    expect(one.go(({ index }) => (index === 1 ? { key: 71 } : {}))).toBe("same again");
    expect(one.verdicts.map(({ result }) => result)).toEqual(["right", "wrong"]);
  });

  it("is excused only three times", () => {
    const one = new Lesson(song);
    const early = late(-0.3);
    const changes = [1, 2, 3, 4].map(() => one.go(early));
    expect(changes).toEqual(["getting to know", "getting to know", "getting to know", "same again"]);
    expect(one.step.do).toBe("notes");
  });

  it("is over once the delay is learned", () => {
    const keeper = new Timekeeper();
    expect(keeper.rule().learning).toContain("piano");
    const one = new Lesson(song);
    for (let i = 0; i < 3; i++) one.go(right);
    expect(one.keeper.rule().learning).not.toContain("piano");
    expect(one.keeper.rule().learning).toContain("claps");
  });
});

describe("the concert", () => {
  it("is one try over the whole song, at its tempo", () => {
    const one = lesson({ concert: true });
    expect(playOf(one)).toMatchObject({ tempo: 108, wins: true, passage: { length: 32 } });
    expect(one.go(right)).toBe("all won");
    expect(one.changes).toEqual(["phrase won", "phrase won", "phrase won", "all won"]);
  });

  it("goes on from the phrase with the mistake, which gets the same help as always", () => {
    const one = lesson({ concert: true });
    // The second note of the third phrase.
    expect(one.go(wrongAt(7))).toBe("same again");
    expect(one.repetition.state.finished).toHaveLength(2);
    expect(one.step).toMatchObject({ do: "notes", phrase: 2, missed: { keys: [C] } });
    one.go(right);
    expect(playOf(one)).toMatchObject({ phrase: 2, tempo: 108, passage: { length: 16 } });
    fail(one);
    expect(playOf(one)).toMatchObject({ phrase: 2, stage: "slower", passage: { length: 8 } });
    expect(playOf(one).tempo).toBeCloseTo(86.4);
    one.go(right);
    expect(one.go(right)).toBe("all won");
    expect(one.repetition.state.finished).toEqual([0, 0, 2, 0].map((mistakes) => ({ mistakes })));
  });

  it("keeps each finished phrase at once, also if the page is closed in the midst of it", () => {
    const one = lesson({ concert: true });
    const { repetition } = one;
    const states: RepetitionState[] = [];
    const judge = new Judge((news) => {
      if (news.what === "beat") {
        for (const { keys, start } of playOf(one).passage.notes.slice(0, 4)) {
          judge.add({ what: keys[0] as number, seconds: news.beat.secondsAt(start), certainty: 0.99, source: "microphone" });
        }
      }
      if (repetition.hear(news) !== undefined) states.push(repetition.state);
    });
    judge.begin(repetition.newTry(TRUSTED)!, 0);
    judge.setTime(7);
    expect(states).toHaveLength(1);
    const again = lesson({ concert: true, state: JSON.parse(JSON.stringify(states[0])) });
    expect(playOf(again)).toMatchObject({ phrase: 1, passage: { length: 24 } });
    judge.stop();
    expect(repetition.step).toMatchObject({ do: "play", phrase: 1 });
  });

  it("counts in again where the tempo of the song changes", () => {
    const one = lesson({ concert: true }, made("[V:RH] E2 D2 | C4 |\nQ:1/4=120\n[V:RH] E2 D2 | C4 |]"));
    expect(playOf(one)).toMatchObject({ tempo: 108, passage: { length: 8 } });
    expect(one.go(right)).toBe("phrase won");
    expect(playOf(one)).toMatchObject({ phrase: 1, tempo: 120 });
    expect(one.go(right)).toBe("all won");
  });
});

/** Tells the verdicts of a whole try, as if a judge had made them. */
function feed(repetition: Repetition, notes: readonly Expected[], verdicts: readonly NoteVerdict[]): void {
  repetition.newTry(TRUSTED);
  verdicts.forEach((verdict) => repetition.hear({ what: "verdict", verdict }));
  repetition.hear({ what: "end", ending: endingOf(notes, verdicts, 0) });
}

describe("every state", () => {
  /** All states which can be reached with up to 13 mistakes in the first phrase, with an outcome made up for each step. */
  function reach(options: RepetitionOptions): Map<string, RepetitionState> {
    const found = new Map<string, RepetitionState>();
    const open: RepetitionState[] = [new Repetition(song, options).state];
    const visit = (repetition: Repetition) => {
      const { state } = repetition;
      const text = JSON.stringify(state);
      if (found.has(text) || state.mistakes > 13 || state.finished.length > 0) return;
      found.set(text, state);
      open.push(state);
    };
    for (let state = open.pop(); state !== undefined; state = open.pop()) {
      const start = () => new Repetition(song, { ...options, state: JSON.parse(JSON.stringify(state)) });
      const { step } = start();
      if (step.do === "done") continue;
      if (step.do === "offer") {
        for (const choice of ["game", "break", "again"] as const) {
          const repetition = start();
          repetition.choose(choice);
          expect(repetition.step.phrase).toBe(0);
          visit(repetition);
        }
        continue;
      }
      const { notes } = step.passage;
      const rights = notes.map((note): NoteVerdict => ({ result: "right", note, played: [], seconds: note.start }));
      const tries: NoteVerdict[][] = [rights, []];
      // What was not clear is in the next test, as it multiplies the states.
      if (step.do === "play") for (const { index } of notes) tries.push([...rights.slice(0, index), { ...rights[index], result: "wrong" }]);
      if (step.do === "play" && step.waits) {
        for (const { index } of notes) tries.push(rights.map((verdict, i) => (i === index ? { ...verdict, result: "hesitated" } : verdict)));
      }
      for (const verdicts of tries) {
        const repetition = start();
        expect(repetition.step).toEqual(step);
        feed(repetition, notes, verdicts);
        // A missed tone never moves on, and neither does a phrase won with help.
        const isWon = verdicts === rights && step.do === "play" && step.wins;
        const reached = verdicts.findIndex(({ result }) => result !== "right");
        const phrase = isWon ? (options.concert ? 4 : 1) : step.do === "play" && reached > 0 ? notes[reached].phrase : 0;
        expect(repetition.step.phrase).toBe(phrase);
        visit(repetition);
      }
    }
    return found;
  }

  it.each([false, true])("can be kept and read again, and leads who then plays all right to a won phrase (concert: %s)", (concert) => {
    const states = [...reach({ concert }).values()];
    expect(states.length).toBeGreaterThan(100);
    expect(new Set(states.map(({ stage }) => stage))).toEqual(new Set(STAGES));
    expect(new Set(states.map(({ at }) => at))).toEqual(new Set(["play", "notes", "offer", "game"]));
    let most = 0;
    for (const state of states) {
      const one = lesson({ concert, state: JSON.parse(JSON.stringify(state)) });
      expect(one.repetition.state).toEqual(state);
      most = Math.max(most, one.winPhrase());
    }
    expect(most).toBe(6);
  });

  it.each([false, true])("moves on only if each tone was clearly right, also if not all was clear at once (concert: %s)", (concert) => {
    const numbers = new Map(passageOf(song, song.phrases).notes.map(({ notes: [note] }, i) => [note, i]));
    const kinds: Pick<NoteVerdict, "result" | "doubt">[] = [
      { result: "wrong" },
      { result: "missing" },
      { result: "not sure", doubt: { why: "unclear", inTime: true } },
      { result: "not sure", doubt: { why: "unclear", inTime: true } },
      { result: "not sure", doubt: { why: "unclear", inTime: false } },
      { result: "not sure", doubt: { why: "other key", inTime: true } },
    ];
    const seen = new Set<string>();
    for (let seed = 1; seed <= 150; seed++) {
      const random = randomNumbers(seed);
      let repetition = new Repetition(song, { concert });
      // The tones which were clearly right since the music stopped the last time.
      let clear = new Set<number>();
      let isFair = false;
      for (let i = 0; i < 40 && repetition.step.do !== "done"; i++) {
        const { step } = repetition;
        seen.add(step.do);
        if (step.do === "offer") {
          seen.add(step.why);
          repetition.choose((["game", "break", "again"] as const)[i % 3]);
          continue;
        }
        const verdicts: NoteVerdict[] = [];
        for (const note of step.passage.notes) {
          const isRight = step.do !== "play" || random() < 0.8;
          const kind = isRight ? { result: "right" as const } : kinds[Math.floor(random() * kinds.length)];
          verdicts.push({ ...kind, note, played: [], seconds: note.start });
          if (kind.result !== "right" && !(kind.doubt?.inTime && kind.doubt.why === "unclear")) break;
        }
        const last = verdicts.at(-1)!;
        const goesOn = (one: NoteVerdict) => one.result === "right" || (one.doubt?.inTime === true && one.doubt.why === "unclear");
        if (step.do === "play") {
          const number = ({ note }: NoteVerdict) => numbers.get(note!.notes[0])!;
          for (const one of verdicts) if (one.result === "right") clear.add(number(one));
          const before = step.phrase;
          feed(repetition, step.passage.notes, verdicts);
          const needed = [...numbers].filter(([note]) => song.phrases.slice(before, repetition.step.phrase).some(({ notes }) => notes.includes(note)));
          // Whatever was won had each tone clear, and without help.
          expect(needed.every(([, one]) => clear.has(one))).toBe(true);
          if (repetition.step.phrase > before) expect(step.wins).toBe(true);
          isFair ||= needed.length > 0 && !verdicts.every(({ result }) => result === "right");
          // Where the music stopped, the whole phrase has to be clear anew, and what was right with help does not count for the win.
          const phraseOf = (one: number) => song.phrases.findIndex(({ notes }) => notes.includes([...numbers.keys()][one]));
          clear = new Set([...clear].filter((one) => step.wins && !(!goesOn(last) && phraseOf(one) >= phraseOf(number(last)))));
        } else feed(repetition, step.passage.notes, verdicts);
        const again = new Repetition(song, { concert, state: JSON.parse(JSON.stringify(repetition.state)) });
        expect(again.step).toEqual(repetition.step);
        expect(again.state).toEqual(repetition.state);
        repetition = again;
      }
      if (isFair) seen.add("not all at once");
      // Whoever then plays all right wins the phrase.
      const one = lesson({ concert, state: repetition.state });
      if (one.step.do !== "done") expect(one.winPhrase()).toBeLessThanOrEqual(6);
    }
    expect(seen).toEqual(new Set(["play", "notes", "offer", "game", "mistakes", "not sure", "not all at once"]));
  });

  it("is mended if it was damaged", () => {
    const { step } = new Repetition(song);
    for (const state of [undefined, null, 7, "x", [], {}, { finished: 3 }, { mistakes: -1 }, { stage: "halves" }, { at: "notes", missed: 99 }]) {
      expect(new Repetition(song, { state }).step).toEqual(step);
    }
    const odd = lesson({ state: { finished: [null], mistakes: 5.5, at: "nowhere" } });
    expect(odd.step).toMatchObject({ do: "play", phrase: 1 });
    const mended = lesson({ state: { finished: [], mistakes: 4, stage: "?", at: "notes", missed: 99, half: 8 } });
    expect(mended.step).toMatchObject({ do: "play", stage: "halves", part: "first half" });
    expect(new Repetition(song, { state: { finished: Array(9).fill({ mistakes: 1 }) } }).step.do).toBe("done");
  });
});

describe("made-up children", () => {
  it("who err now and then come through the song, and who always miss a note never do", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const random = randomNumbers(seed);
      const one = lesson({ concert: seed % 2 === 0 });
      const errs: Child = (_, step) => {
        const chance = step.do !== "play" ? 0 : step.foxFirst ? 0.02 : step.tempo < 70 ? 0.05 : 0.1;
        if (random() >= chance) return { late: 0.1 * (random() - 0.5) };
        return random() < 0.5 ? undefined : { key: 71 };
      };
      let steps = 0;
      for (; one.step.do !== "done" && steps < 400; steps++) {
        if (one.step.do === "offer") one.repetition.choose((["game", "break", "again"] as const)[steps % 3]);
        else one.go(errs);
        // Each step may be the last before dinner.
        one.repetition = new Repetition(song, { concert: seed % 2 === 0, state: JSON.parse(JSON.stringify(one.repetition.state)) });
      }
      expect(one.step.do).toBe("done");
    }

    const never = lesson();
    for (let i = 0; i < 100; i++) {
      if (never.step.do === "offer") never.repetition.choose("again");
      else never.go((note, step) => (step.do === "play" && note.keys[0] === D ? undefined : {}));
      expect(never.step.phrase).toBe(0);
    }
  });

  it("who went away find the same note waiting, without a mistake", () => {
    const one = lesson();
    const away: Child = () => undefined;
    one.go(away);
    for (let i = 0; i < 5; i++) expect(one.go(away)).toBe("stopped");
    expect(one.step).toMatchObject({ do: "notes", phrase: 0 });
    expect(one.repetition.state.mistakes).toBe(0);
  });
});

describe("the rounds of reading and ear games", () => {
  const passages = [passageOfKeys(E, D), passageOfKeys(C), passageOfKeys(D, C)];

  /** One round, with so many wrong tones before the first right one. */
  function play(rounds: Rounds, wrongs = 0): RoundChange | undefined {
    const { step } = rounds;
    if (step.do !== "ask") throw new Error(`It is ${step.do}`);
    let last: RoundChange | undefined;
    const judge = new Judge((news) => (last = rounds.hear(news) ?? last));
    judge.begin(new Waiting(step.passage), 0);
    const played = [...Array<number>(wrongs).fill(71), ...step.passage.notes.map(({ keys }) => keys[0] as number)];
    played.forEach((what, i) => judge.add({ what, seconds: i + 1, certainty: 0.99, source: "microphone" }));
    judge.setTime(played.length + 2);
    return last;
  }

  it("ask for a helped phrase again after the others, until it is right", () => {
    const rounds = new Rounds(passages);
    const order: number[] = [];
    const next = (wrongs = 0) => {
      if (rounds.step.do === "ask") order.push(rounds.step.phrase);
      return play(rounds, wrongs);
    };
    expect([next(1), next(), next(), next(1), next()]).toEqual(["helped", "won", "won", "helped", "less help"]);
    expect(rounds.step).toMatchObject({ do: "ask", phrase: 0, showKeys: false, again: true });
    expect(next()).toBe("all won");
    expect(order).toEqual([0, 1, 2, 0, 0, 0]);
    expect(rounds.step).toEqual({ do: "done" });
  });

  it("show the keys when needed, offer a break, and go on after it", () => {
    const rounds = new Rounds([passages[0]]);
    const news: (RoundChange | undefined)[] = [play(rounds, 1), play(rounds, 1)];
    expect(rounds.step).toMatchObject({ showKeys: true });
    news.push(play(rounds, 1), play(rounds, 1));
    expect(news).toEqual(["helped", "helped", "helped", "offer"]);
    expect(rounds.step).toEqual({ do: "offer", phrase: 0 });
    const again = new Rounds([passages[0]], JSON.parse(JSON.stringify(rounds.state)));
    again.goOn();
    expect(play(again)).toBe("less help");
    expect(play(again)).toBe("all won");
  });

  it("show the keys within a round to who is stuck", () => {
    const rounds = new Rounds(passages);
    const seen: unknown[] = [];
    const judge = new Judge((news) => rounds.hear(news) === "show keys" && seen.push(rounds.step));
    judge.begin(new Waiting(passages[0]), 0);
    for (let i = 1; i <= STUCK; i++) judge.add({ what: 71, seconds: i, certainty: 0.99, source: "microphone" });
    judge.setTime(9);
    expect(seen).toMatchObject([{ phrase: 0, showKeys: true }]);
    judge.stop();
    // A pause, or the page was closed: nothing counted, and the help stays.
    for (const one of [rounds, new Rounds(passages, rounds.state)]) {
      expect(one.step).toMatchObject({ phrase: 0, showKeys: true, again: false });
      // With it, the round is not won yet, and then comes without it.
      expect(play(one)).toBe("less help");
    }
  });

  it("lead from every state to the end, and let only an adult skip", () => {
    const random = randomNumbers(3);
    for (let i = 0; i < 200; i++) {
      let rounds = new Rounds(passages);
      for (let n = 0; n < i % 12 && rounds.step.do !== "done"; n++) {
        if (rounds.step.do === "offer") rounds.goOn();
        else play(rounds, random() < 0.7 ? 1 : 0);
        rounds = new Rounds(passages, JSON.parse(JSON.stringify(rounds.state)));
      }
      let left = 0;
      for (; rounds.step.do !== "done"; left++) {
        if (rounds.step.do === "offer") rounds.goOn();
        else play(rounds);
      }
      expect(left).toBeLessThanOrEqual(2 * passages.length + 1);
    }
    const rounds = new Rounds(passages);
    rounds.skip();
    expect(rounds.step).toMatchObject({ phrase: 1 });
  });

  it("begin anew if the state is damaged", () => {
    for (const state of [null, 3, {}, { open: [7], helped: [0, 0, 0], keys: [false, false, false] }, { open: [0, 0], helped: [], keys: [] }]) {
      expect(new Rounds(passages, state).step).toMatchObject({ do: "ask", phrase: 0, again: false });
    }
  });
});

describe("how far off a tone was", () => {
  const verdict = (heard: number, note: Expected): NoteVerdict => ({ result: "wrong", note, played: [{ what: heard, seconds: 0, certainty: 1, source: "microphone" }], seconds: 0 });
  const plain = (heard: number, wanted: number) => distanceOf(verdict(heard, passageOfKeys(wanted).notes[0]));

  it("is told in steps of the staff", () => {
    expect(plain(E, D)).toEqual({ heard: E, wanted: D, steps: -1, semitones: -2 });
    expect(plain(C, 72)).toMatchObject({ steps: 7, semitones: 12 });
    expect(plain(59, C)).toMatchObject({ steps: 1, semitones: 1 });
    // F sharp instead of F stands on the same line.
    expect(plain(66, 65)).toMatchObject({ steps: 0, semitones: -1 });
  });

  it("goes by how the song writes its black keys", () => {
    const flat = made("[V:RH] _B2 A2 | G4 |]");
    const [note] = passageOf(flat, flat.phrases).notes;
    expect(distanceOf(verdict(69, note), flat.written)).toMatchObject({ wanted: 70, steps: 1, semitones: 1 });
  });

  it("means the closest key of a chord, and nothing if no key was wrong", () => {
    const chord = { ...passageOfKeys(C).notes[0], keys: [C, 67] };
    expect(distanceOf(verdict(69, chord))).toMatchObject({ wanted: 67, steps: -1 });
    expect(distanceOf({ ...verdict(E, chord), result: "missing", played: [] })).toBeUndefined();
  });
});
