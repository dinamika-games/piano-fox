import { describe, expect, it } from "vitest";
import type { Source } from "../src/input/played.ts";
import { Judge } from "../src/judge/judge.ts";
import { type Passage, passageOf } from "../src/judge/passage.ts";
import { type RhythmChange, type RhythmOptions, RhythmRepetition, type RhythmState, type RhythmStep, RHYTHM_STAGES } from "../src/judge/rhythm.ts";
import { Timekeeper } from "../src/judge/timekeeper.ts";
import { PLAIN_TIME, type TimeRule } from "../src/judge/timing.ts";
import type { News } from "../src/judge/try.ts";
import { loadSong } from "../src/music/songs.ts";
import { randomNumbers } from "./sounds.ts";

/** From the lengths in beats; a rest is negative. */
function rhythm(...lengths: number[]): Passage {
  const notes: Passage["notes"][number][] = [];
  let start = 0;
  for (const length of lengths) {
    if (length > 0) notes.push({ index: notes.length, keys: "clap", start, length, notes: [], phrase: 0 });
    start += Math.abs(length);
  }
  return { notes, length: start, beatsPerBar: 4, upbeat: 0 };
}
const QUARTERS = rhythm(1, 1, 1, 1, 1, 1, 1, 1);
const BEAR = rhythm(1, 1, 1, -1, 1, 1, 1, -1);

/** On which beats of the passage the child claps. */
type Child = (step: Extract<RhythmStep, { do: "play" }>) => number[];
const right: Child = ({ passage }) => passage.notes.map(({ start }) => start);
const without = (...left: number[]): Child => (step) => right(step).filter((_, i) => !left.includes(i));
const plus = (...more: number[]): Child => (step) => [...right(step), ...more];
const nobody: Child = () => [];
/** Two mistakes, which are not forgiven. */
const wrong: Child = without(0, 1);

class Lesson {
  readonly stumbles: string[] = [];
  readonly keeper = new Timekeeper();
  repetition: RhythmRepetition;
  source: Source = "microphone";
  certainty = 0.9;
  /** In seconds. */
  late = 0;
  private now = 0;

  constructor(passages: Passage[], options: RhythmOptions = {}, private readonly rule: TimeRule | "learned" = PLAIN_TIME) {
    this.repetition = new RhythmRepetition(passages.map((passage) => ({ passage, tempo: 80 })), options);
  }

  get step(): RhythmStep {
    return this.repetition.step;
  }

  get play(): Extract<RhythmStep, { do: "play" }> {
    const { step } = this;
    if (step.do !== "play") throw new Error(`It is ${step.do}`);
    return step;
  }

  go(child: Child, during: (judge: Judge) => void = () => {}): RhythmChange | undefined {
    const { repetition, keeper, source, certainty } = this;
    const { step } = repetition;
    const next = repetition.newTry(this.rule === "learned" ? keeper.rule() : this.rule);
    if (next === undefined) throw new Error(`Nothing to clap: ${step.do}`);
    let last: RhythmChange | undefined;
    let isOver = false;
    const judge: Judge = new Judge((news: News) => {
      if (news.what === "play") judge.setQuiet(news.beat.secondsAt(news.passage.length));
      if (news.what === "beat" && step.do === "play") {
        for (const beat of child(step)) judge.add({ what: "clap", seconds: news.beat.secondsAt(beat) + this.late, certainty, source });
      }
      if (news.what === "ask" && step.do === "ready" && child !== nobody) judge.add({ what: "clap", seconds: this.now + 1, certainty, source });
      if (news.what === "verdict" && news.verdict.result !== "right" && !repetition.isForgiven(news.verdict)) this.stumbles.push(news.verdict.result);
      last = repetition.hear(news) ?? last;
      if (news.what !== "end") return;
      isOver = true;
      keeper.learn(news.ending);
    });
    judge.begin(next, this.now);
    during(judge);
    for (let i = 0; i < 400 && !isOver; i++) judge.setTime((this.now += 0.1), this.now - 0.3);
    if (!isOver) judge.stop();
    return last;
  }

  all(...children: Child[]): (RhythmChange | undefined)[] {
    return children.map((child) => this.go(child));
  }
}

describe("a rhythm which is clapped", () => {
  it("is won by who claps it right, phrase by phrase", async () => {
    const song = await loadSong(1, 1);
    const one = new Lesson(song.phrases.map((phrase) => passageOf(song, [phrase], "claps")));
    expect(one.play).toMatchObject({ phrase: 0, tempo: 80, part: "whole", shownFirst: false, countAlong: false, wins: true });
    expect(one.all(right, right, right, right)).toEqual(["phrase won", "phrase won", "phrase won", "all won"]);
    expect(one.step).toEqual({ do: "done", phrase: 4 });
    expect(one.stumbles).toEqual([]);
  });

  it("comes again after a mistake, with what was wrong and where", () => {
    const one = new Lesson([QUARTERS]);
    const late: Child = (step) => right(step).map((beat, i) => (i === 3 ? beat + 0.4 : beat));
    expect(one.go(late)).toBe("same again");
    expect(one.play).toMatchObject({ stage: "as written", missed: { index: 3 }, how: "too late" });
    expect(one.stumbles).toEqual(["too late"]);
    one.go((step) => right(step).map((beat, i) => (i === 5 ? beat - 0.4 : beat)));
    expect(one.play).toMatchObject({ stage: "shown first", missed: { index: 5 }, how: "too early" });
  });

  it("gets help step by step, which is taken away again, and is won only without any", () => {
    const one = new Lesson([QUARTERS]);
    const seen = () => {
      const { stage, tempo, part, shownFirst, countAlong, wins } = one.play;
      return [stage, tempo, part, shownFirst, countAlong, wins];
    };
    const steps = [seen()];
    for (let i = 0; i < 4; i++) {
      one.go(wrong);
      steps.push(seen());
    }
    expect(steps).toEqual([
      ["as written", 80, "whole", false, false, true],
      ["as written", 80, "whole", false, false, true],
      ["shown first", 80, "whole", true, true, false],
      ["slower", 64, "whole", true, true, false],
      ["halves", 64, "first half", true, true, false],
    ]);
    expect(one.all(right, right, right, right, right)).toEqual(["other half", "less help", "less help", "less help", "all won"]);
  });

  it("takes back only one step of the help after a mistake", () => {
    const seen: string[][] = [];
    for (let clean = 2; clean <= 4; clean++) {
      const one = new Lesson([QUARTERS]);
      one.all(...Array<Child>(5).fill(wrong), ...Array<Child>(clean).fill(right));
      const before = one.play.stage;
      one.go(wrong);
      if (one.step.do === "offer") one.repetition.goOn();
      seen.push([before, one.play.stage]);
    }
    expect(seen).toEqual([["slower", "halves"], ["shown first", "slower"], ["as written", "shown first"]]);
  });

  it("offers a break after six mistakes, and then goes on with the same", () => {
    const one = new Lesson([QUARTERS]);
    expect(one.all(...Array<Child>(6).fill(wrong)).at(-1)).toBe("offer");
    expect(one.step).toEqual({ do: "offer", phrase: 0, why: "mistakes" });
    one.repetition.goOn();
    expect(one.play).toMatchObject({ phrase: 0, stage: "halves" });
    expect(one.all(wrong, wrong, wrong).at(-1)).toBe("offer");
  });

  it("is not halved if it has one clap", () => {
    const one = new Lesson([rhythm(4)]);
    for (let i = 0; i < 5; i++) one.go(plus(1, 2));
    expect(one.play).toMatchObject({ stage: "slower", part: "whole" });
  });

  it("always sounds first in the echo game, where the help is to count and to see it", () => {
    const one = new Lesson([QUARTERS], { echo: true });
    expect(one.play).toMatchObject({ shownFirst: true, countAlong: false, wins: true });
    one.all(wrong, wrong);
    expect(one.play).toMatchObject({ shownFirst: true, countAlong: true, wins: false });
    expect(one.all(right, right)).toEqual(["less help", "all won"]);
  });

  it("goes past a phrase only if an adult skips it", () => {
    const one = new Lesson([QUARTERS, BEAR]);
    one.go(wrong);
    one.repetition.skip();
    expect(one.play).toMatchObject({ phrase: 1, stage: "as written", missed: undefined });
    expect(one.repetition.state.finished).toEqual([{ mistakes: 1, skipped: true }]);
  });

  it("takes only claps", async () => {
    const song = await loadSong(1, 1);
    expect(() => new Lesson([passageOf(song, song.phrases)])).toThrow("Only claps");
  });
});

describe("a single clap", () => {
  it("missing or too many is forgiven, and the fox does not stumble, but only a try without a flaw wins", () => {
    for (const flaw of [without(2), without(0), without(7), plus(2.5), plus(7.45)]) {
      const one = new Lesson([QUARTERS]);
      const before = one.step;
      expect(one.go(flaw)).toBe("forgiven");
      expect(one.stumbles).toEqual([]);
      expect(one.step).toEqual(before);
      expect(one.repetition.state.mistakes).toBe(0);
      expect(one.go(right)).toBe("all won");
    }
  });

  it("is a mistake if it is the same one again, as in the rest", () => {
    for (const [passage, flaw] of [[BEAR, plus(3)], [BEAR, plus(7)], [QUARTERS, without(4)]] as const) {
      const one = new Lesson([passage]);
      expect(one.all(flaw, flaw, flaw)).toEqual(["forgiven", "same again", "more help"]);
      expect(one.stumbles).toHaveLength(2);
    }
  });

  it("is forgiven at another place once more, but not a third time", () => {
    const one = new Lesson([QUARTERS]);
    expect(one.all(without(1), without(4), without(6))).toEqual(["forgiven", "forgiven", "same again"]);
    expect(one.stumbles).toEqual(["missing"]);
  });

  it("is not forgiven together with another mistake, nor at the wrong moment", () => {
    const one = new Lesson([QUARTERS]);
    expect(one.go(without(1, 5))).toBe("same again");
    expect(one.stumbles).toEqual(["missing"]);
    expect(new Lesson([QUARTERS]).go((step) => right(step).map((beat, i) => (i === 3 ? beat + 0.4 : beat)))).toBe("same again");
  });

  it("is found again in the half of a phrase", () => {
    const one = new Lesson([QUARTERS]);
    for (let i = 0; i < 4; i++) one.go(without(5, 6));
    expect(one.play).toMatchObject({ part: "second half", missed: { index: 1 } });
    // The sixth clap, which was missing before.
    expect(one.go(without(1))).toBe("same again");
  });

  it("is not forgiven on keys and the screen, which cannot be misheard", () => {
    for (const source of ["screen", "computer keys"] as const) {
      for (const flaw of [without(2), plus(2.5)]) {
        const one = new Lesson([QUARTERS]);
        one.source = source;
        expect(one.go(flaw)).toBe("same again");
      }
    }
  });
});

describe("when we do not hear the child well", () => {
  it("a clap which was not clear is no mistake, and after three such tries we ask how to go on", () => {
    const one = new Lesson([QUARTERS]);
    one.certainty = 0.4;
    expect(one.all(right, right, right)).toEqual(["not sure", "not sure", "not sure"]);
    expect(one.stumbles).toEqual([]);
    expect(one.step).toEqual({ do: "offer", phrase: 0, why: "not sure", trouble: "unclear" });
    one.repetition.goOn();
    one.certainty = 0.9;
    expect(one.go(right)).toBe("all won");
  });

  it("nothing counts in a phrase in which the level was lowered, unless it went well", () => {
    const soft = (child: Child) => {
      const one = new Lesson([QUARTERS]);
      const change = one.go(child, () => one.repetition.setTooSoft());
      return [change, one.repetition.state.mistakes, one.step.do];
    };
    expect(soft(without(0, 1, 2, 3))).toEqual(["too soft", 0, "play"]);
    expect(soft(right)).toEqual(["all won", 0, "done"]);
    const one = new Lesson([QUARTERS]);
    one.go(wrong, () => one.repetition.setTooSoft());
    expect(one.go(wrong)).toBe("same again");
  });

  it("silence is no mistake until we know that the child is there", () => {
    const one = new Lesson([QUARTERS]);
    expect(one.go(nobody)).toBe("not heard");
    expect(one.step).toMatchObject({ do: "ready", phrase: 0 });
    for (let i = 0; i < 3; i++) expect(one.go(nobody)).toBe("stopped");
    expect(one.go(right)).toBe("ready");
    expect(one.go(nobody)).toBe("same again");
    expect(one.step.do).toBe("ready");
    expect(one.all(right, right)).toEqual(["ready", "all won"]);
  });

  it("a pause counts nothing, also in the last rest", () => {
    for (const beats of [0, 3, 7]) {
      const one = new Lesson([BEAR]);
      const { repetition } = one;
      const changes: (RhythmChange | undefined)[] = [];
      const judge = new Judge((news) => {
        if (news.what === "beat") for (const beat of right(one.play)) judge.add({ what: "clap", seconds: news.beat.secondsAt(beat), certainty: 0.9, source: "microphone" });
        changes.push(repetition.hear(news));
      });
      judge.begin(repetition.newTry(PLAIN_TIME)!, 0);
      judge.setTime((4 + beats) * 0.75);
      judge.stop();
      expect(changes.at(-1)).toBe("stopped");
      expect(repetition.step).toMatchObject({ do: "play", phrase: 0 });
    }
  });

  it("being off the beat is excused while the delay is learned, but not for ever", () => {
    const one = new Lesson([QUARTERS], {}, "learned");
    one.late = 0.3;
    expect(one.go(right)).toBe("getting to know");
    expect(one.stumbles).toEqual([]);
    expect(one.repetition.state).toMatchObject({ mistakes: 0, excused: 1 });

    // Too late to be believed.
    const never = new Lesson([QUARTERS], {}, { ...PLAIN_TIME, learning: ["claps"] });
    never.late = 0.3;
    expect(never.all(right, right, right, right)).toEqual(["getting to know", "getting to know", "getting to know", "same again"]);
  });
});

describe("the state", () => {
  it("leads from everywhere to a won phrase, and no flaw ever moves on", () => {
    const random = randomNumbers(5);
    const children = [right, wrong, wrong, wrong, nobody, without(1), without(2), plus(0.5), plus(3)];
    const seen = new Set<string>();
    for (let round = 0; round < 60; round++) {
      const one = new Lesson([BEAR]);
      for (let i = 0; i < 16 && one.step.do !== "done"; i++) {
        const state = JSON.parse(JSON.stringify(one.repetition.state)) as RhythmState;
        seen.add(state.stage).add(state.at);
        const again = new RhythmRepetition([{ passage: BEAR, tempo: 80 }], { state });
        expect(again.step).toEqual(one.step);
        expect(again.state).toEqual(one.repetition.state);
        one.repetition = again;
        if (one.step.do === "offer") {
          one.repetition.goOn();
          continue;
        }
        const child = children[Math.floor(random() * children.length)];
        const wins = one.step.do === "play" && one.step.wins;
        one.go(child);
        if (child !== right || !wins) expect(one.step.phrase).toBe(0);
      }
      // Ready, two halves, slower, shown first, as written.
      let steps = 0;
      for (; one.step.do !== "done"; steps++) {
        if (one.step.do === "offer") one.repetition.goOn();
        one.go(right);
      }
      expect(steps).toBeLessThanOrEqual(6);
    }
    expect(seen).toEqual(new Set([...RHYTHM_STAGES, "play", "ready", "offer"]));
  });

  it("is mended if it was damaged", () => {
    const { step } = new Lesson([QUARTERS]);
    for (const state of [undefined, null, 7, "x", [], { flaws: 3 }, { flaws: [null, { beat: "x" }] }, { missed: 99, how: "?" }, { at: "nowhere", unsure: -1 }]) {
      expect(new Lesson([QUARTERS], { state }).step).toEqual(step);
    }
  });
});

describe("a child who always makes the same mistake", () => {
  it("never wins, although the microphone errs now and then", () => {
    const random = randomNumbers(11);
    let wins = 0;
    for (let i = 0; i < 40; i++) {
      const one = new Lesson([BEAR]);
      for (let k = 0; k < 15 && one.step.do !== "done"; k++) {
        if (one.step.do === "offer") one.repetition.goOn();
        // In the rest, while each clap is missed in one of 50 cases.
        one.go((step) => [...right(step), 3].filter(() => random() >= 0.02));
      }
      if (one.step.do === "done") wins++;
    }
    expect(wins).toBeLessThanOrEqual(6);
  });
});
