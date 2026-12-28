import { describe, expect, it } from "vitest";
import { InTime, type InTimeOptions, PATIENCE } from "../src/judge/intime.ts";
import { EVENT_DELAY, Judge } from "../src/judge/judge.ts";
import { type Expected, type Passage, passageOf, passageOfKeys } from "../src/judge/passage.ts";
import { Pulse } from "../src/judge/pulse.ts";
import { type Change, Repetition, type Step } from "../src/judge/repetition.ts";
import { Timekeeper } from "../src/judge/timekeeper.ts";
import { PLAIN_TIME, type TimeRule } from "../src/judge/timing.ts";
import type { Ending, News, NoteVerdict } from "../src/judge/try.ts";
import { loadSong } from "../src/music/songs.ts";
import { randomNumbers } from "./sounds.ts";

const song = await loadSong(1, 1);
const TEMPO = 80;
const BEAT = 60 / TEMPO;
/** After a count-in of four beats. */
const FROM = 4 * BEAT;
const [E, D, C] = [64, 62, 60];
/** So much later the microphone tells of a strike. */
const LATE = 0.3;

/** Keys with the beat on which each is struck. Gives the news, with the moment at which each was told. */
function run(passage: Passage, strikes: readonly [number, number][], { step = 0.01, unclear = [], ...options }: Partial<InTimeOptions> & { step?: number; unclear?: number[] } = {}) {
  const told: { news: News; now: number }[] = [];
  let now = 0;
  const judge = new Judge((news) => told.push({ news, now }));
  judge.begin(new InTime(passage, { tempo: TEMPO, waits: true, ...options }), 0);
  for (const [what, beat] of strikes) judge.add({ what, seconds: FROM + beat * BEAT, certainty: 0.99, source: "microphone" });
  for (const beat of unclear) judge.addUnclear(FROM + beat * BEAT);
  while (now < 60) judge.setTime((now += step), now - LATE);
  const news = told.map((one) => one.news);
  const verdicts = news.flatMap((one): NoteVerdict[] => (one.what === "verdict" ? [one.verdict] : []));
  const end = news.at(-1);
  if (end?.what !== "end") throw new Error("It did not end.");
  return { told, news, verdicts, results: verdicts.map(({ result }) => result), ending: end.ending };
}
const FOUR = passageOfKeys(E, D, C, D);

describe("a late tone", () => {
  it("lets the beat wait, which goes on from there, and is no mistake", () => {
    const { news, results, ending } = run(FOUR, [[E, 0], [D, 3.5], [C, 4.5], [D, 5.6]]);
    expect(results).toEqual(["right", "hesitated", "right", "right"]);
    expect(news.map(({ what }) => what)).toEqual(["beat", "ask", "verdict", "ask", "wait", "verdict", "beat", "ask", "verdict", "ask", "verdict", "end"]);
    expect(news[4]).toMatchObject({ note: { index: 1 } });
    expect(news[6]).toMatchObject({ from: 1, countIn: 0 });
    expect(news[6].what === "beat" && news[6].beat.secondsAt(1)).toBeCloseTo(FROM + 3.5 * BEAT);
    expect(ending).toMatchObject({ won: false, mistakes: [], open: [{ index: 1 }] });
    expect(ending.verdicts[1].offset).toBeCloseTo(2.5 * BEAT);
  });

  it("may be any, also the first and the last, and several of them", () => {
    expect(run(FOUR, [[E, 1], [D, 2], [C, 5], [D, 8]]).results).toEqual(["hesitated", "right", "hesitated", "hesitated"]);
  });

  it("is missing if it does not come at all, and the music stops", () => {
    const { results, told } = run(FOUR, [[E, 0]]);
    expect(results).toEqual(["right", "missing"]);
    const end = told.at(-1)!.now - LATE - (FROM + BEAT);
    expect(end).toBeGreaterThanOrEqual(PATIENCE);
    expect(end).toBeLessThan(PATIENCE + 0.2);
    const beats = PATIENCE / BEAT;
    expect(run(FOUR, [[E, 0], [D, 1 + beats - 0.1]]).results.slice(0, 2)).toEqual(["right", "hesitated"]);
    expect(run(FOUR, [[E, 0], [D, 1 + beats + 0.3]]).results).toEqual(["right", "missing"]);
  });

  it("is not sure rather than missing if something unclear was heard while the beat waited", () => {
    // Long before the end of the waiting.
    const { results, ending } = run(FOUR, [[E, 0]], { unclear: [1.6] });
    expect(results).toEqual(["right", "not sure"]);
    expect(ending.mistakes).toEqual([]);
  });

  it("does not come with a wrong one: that stops the music, also while the beat waits", () => {
    expect(run(FOUR, [[E, 0], [71, 2.9], [D, 4]]).results).toEqual(["right", "wrong"]);
    // Who leaves the note out and plays the next one in time is told so.
    expect(run(FOUR, [[E, 0], [C, 2], [D, 3]]).results).toEqual(["right", "missing"]);
    // At another moment, too: perhaps we missed the note itself, and then the next one must not be called wrong.
    expect(run(FOUR, [[E, 0], [C, 4], [D, 5]]).results).toEqual(["right", "missing"]);
  });

  it("may be followed by one which catches up with the old beat", () => {
    const { results, news } = run(FOUR, [[E, 0], [D, 1.4], [C, 2], [D, 3]]);
    expect(results).toEqual(["right", "hesitated", "hesitated", "right"]);
    const beats = news.flatMap((one) => (one.what === "beat" ? [one.beat.start] : []));
    expect(beats[2]).toBeCloseTo(beats[0]);
    // But a key which is struck twice is no answer to the note after it.
    expect(run(passageOfKeys(E, D, D), [[E, 0], [D, 1.5], [D, 1.7]]).results).toEqual(["right", "hesitated", "too early"]);
  });

  it("still is a mistake if too early, or where the beat does not wait", () => {
    expect(run(FOUR, [[E, 0], [D, 0.6]]).results).toEqual(["right", "too early"]);
    expect(run(FOUR, [[E, 0], [D, 1.4]], { waits: false }).results).toEqual(["right", "too late"]);
    const claps = { ...FOUR, notes: FOUR.notes.map((note): Expected => ({ ...note, keys: "clap" })) };
    const { results, news } = run(claps, [[E, 0], [E, 1.4], [E, 2], [E, 3]]);
    expect(results).toEqual(["right", "too late", "right", "right"]);
    expect(news[0]).toMatchObject({ what: "beat", waits: false });
  });

  it("does not make the beat wait if the delay of the device may be the reason", () => {
    const stopsAt = ({ result }: NoteVerdict) => result !== "right" && result !== "too late";
    const { results, news } = run(FOUR, [[E, 0.4], [D, 1.4], [C, 2.4], [D, 4.2]], { stopsAt });
    expect(results).toEqual(["too late", "too late", "too late", "hesitated"]);
    const beats = news.flatMap((one) => (one.what === "beat" ? [one.beat.start] : []));
    expect(new Set(beats)).toEqual(new Set([FROM]));
  });

  it("gives the same whether the time comes in small steps or in one leap", () => {
    for (const strikes of [[[E, 0], [D, 3.5], [C, 4.5], [D, 5.6]], [[E, 1], [D, 1.6], [C, 5]], [[E, 0], [D, 1.4], [C, 2], [71, 4]]] as [number, number][][]) {
      const fine = run(FOUR, strikes).news;
      for (const step of [0.032, 0.5, 60]) expect(run(FOUR, strikes, { step }).news).toEqual(fine);
    }
  });

  it("does not hide a missing one, wherever it is", () => {
    // All equal, so that the next one may be taken for the missing one.
    for (const passage of [FOUR, passageOfKeys(E, E, E, E, E), passageOf(song, song.phrases)]) {
      for (const { index } of passage.notes) {
        for (const late of [0, 0.4, 1, 2]) {
          const strikes = passage.notes.flatMap(({ keys, start, index: own }): [number, number][] => (own === index ? [] : [[keys[0] as number, start + (own > 0 ? late : 0)]]));
          const { ending } = run(passage, strikes, { step: 60 });
          expect(ending.won).toBe(false);
          expect(ending.mistakes.length).toBe(1);
        }
      }
    }
  });
});

describe("the pulse", () => {
  /** Runs a try and looks at the pulse all the time. */
  function watch(strikes: readonly [number, number][], tempo = TEMPO) {
    const pulse = new Pulse();
    const from = (4 * 60) / tempo;
    const shown: number[] = [];
    const ticks: { seconds: number; says: number | "and" }[] = [];
    const waiting: number[] = [];
    let now = 0;
    const judge = new Judge((news) => pulse.hear(news));
    judge.begin(new InTime(FOUR, { tempo, waits: true }), 0);
    for (const [what, beat] of strikes) judge.add({ what, seconds: from + (beat * 60) / tempo, certainty: 0.99, source: "microphone" });
    for (; now < 30; now += 0.01) {
      judge.setTime(now, now - LATE);
      const beat = pulse.shownAt(now);
      if (beat !== undefined) shown.push(beat);
      ticks.push(...pulse.ticks(now, now + 0.01));
      if (pulse.isWaiting) waiting.push(now);
    }
    return { shown, ticks, waiting, from };
  }

  it("never shows more than the note which was not answered yet, and never goes back", () => {
    const { shown, waiting, from } = watch([[E, 0], [D, 3.5], [C, 4.5], [D, 5.5]]);
    expect(shown[0]).toBeCloseTo(-4);
    for (let i = 1; i < shown.length; i++) expect(shown[i]).toBeGreaterThanOrEqual(shown[i - 1] - 1e-9);
    // While it waits, the fox stands on its note.
    expect(shown.filter((beat) => beat === 1).length).toBeGreaterThan(150);
    expect(waiting[0]).toBeCloseTo(from + BEAT + 0.25 * BEAT + 0.06 + LATE, 1);
    expect(waiting.at(-1)).toBeCloseTo(from + 3.5 * BEAT + 0.06 + LATE, 1);
  });

  it("is silent while it waits, and at most one tick comes too late to be held back", () => {
    for (const tempo of [60, 80, 100]) {
      const { ticks, from } = watch([[E, 0], [D, 3.5], [C, 4.5], [D, 5.5]], tempo);
      const at = ticks.map(({ seconds }) => ((seconds - from) * tempo) / 60);
      expect(at.filter((beat) => beat > 1.01 && beat < 3.51).length).toBeLessThanOrEqual(1);
      expect(ticks.some(({ seconds }) => Math.abs(seconds - from - (4.5 * 60) / tempo) < 1e-6)).toBe(true);
    }
  });

  it("counts on after the waiting with the numbers of the bar", () => {
    const { ticks } = watch([[E, 0], [D, 3.5], [C, 4.5], [D, 5.5]], 60);
    expect(ticks.map(({ says }) => says).join(" ")).toBe("1 and 2 and 3 and 4 and 1 and 2 and and 3 and 4");
  });
});

describe("the timekeeper", () => {
  const learned = (strikes: [number, number][]) => {
    const keeper = new Timekeeper();
    for (let i = 0; i < 10; i++) keeper.learn(run(passageOfKeys(E, D, C, D, E, D), strikes, { time: keeper.rule(), step: 60 }).ending);
    return keeper;
  };

  it("learns the delay before the first hesitation, and nothing after it", () => {
    // 120 ms late, then two beats late, and in time again with a beat which follows the child.
    const delay = 0.12 / BEAT;
    const late = learned([[E, delay], [D, 1 + delay], [C, 2 + delay], [D, 5 + delay], [E, 6 + delay], [D, 7 + delay]]);
    expect(late.delayOf("piano")).toBeGreaterThan(0.11);
    expect(late.delayOf("piano")).toBeLessThan(0.125);
    // Nothing is known from who hesitates at once.
    const never = learned([[E, 2], [D, 3], [C, 4], [D, 5], [E, 6], [D, 7]]);
    expect(never.state.strikes).toEqual({});
  });
});

/** Seconds which the child needs from the last strike to this one; `undefined`: it never plays it. */
type Need = (note: Expected, step: Step) => number | undefined;

/**
 * A child who listens to the beat, but cannot always follow: it strikes when the note is due, or later, as soon as it
 * has found the key. After a late one, it goes on in its own time until it hears the beat again.
 */
class Child {
  readonly changes: (Change | undefined)[] = [];
  readonly results: string[][] = [];
  readonly keeper = new Timekeeper();
  private now = 0;

  constructor(readonly repetition: Repetition, private readonly need: Need, private readonly rule?: TimeRule, private readonly delay = 0) {}

  go(): Change | undefined {
    const { repetition, need, delay } = this;
    const { step } = repetition;
    if (step.do === "done" || step.do === "offer") throw new Error(step.do);
    const { notes } = step.passage;
    const results: string[] = [];
    let beat: Extract<News, { what: "beat" }>["beat"] | undefined;
    let ending: Ending | undefined;
    let change: Change | undefined;
    const judge: Judge = new Judge((news) => {
      if (news.what === "beat") ({ beat } = news);
      if (news.what === "play") judge.setQuiet(news.beat.secondsAt(news.passage.length));
      if (news.what === "verdict") results.push(news.verdict.result);
      if (news.what === "end") ({ ending } = news);
      change = repetition.hear(news) ?? change;
    });
    const begin = this.now;
    judge.begin(repetition.newTry(this.rule ?? this.keeper.rule())!, begin);
    let index = 0;
    let last = begin;
    let isLate = false;
    while (ending === undefined && this.now < begin + 90) {
      this.now += 0.01;
      const note = notes.at(index);
      if (note !== undefined && (step.do !== "play" || beat !== undefined)) {
        const seconds = need(note, step);
        const due = beat === undefined ? begin + 0.5 : beat.secondsAt(note.start);
        const length = beat === undefined || index === 0 ? 0 : (note.start - notes[index - 1].start) * beat.length;
        const wanted: number = isLate ? last + length : due;
        if (seconds !== undefined && this.now >= Math.max(wanted, last + seconds)) {
          isLate = beat !== undefined && this.now > wanted + 0.25 * beat.length;
          for (const what of note.keys as number[]) judge.add({ what, seconds: this.now + delay, certainty: 0.99, source: "microphone" });
          last = this.now;
          index++;
        }
      }
      judge.setTime(this.now, this.now - LATE);
    }
    if (ending === undefined) judge.stop();
    else this.keeper.learn(ending);
    this.now += EVENT_DELAY;
    this.results.push(results);
    this.changes.push(change);
    return change;
  }

  /** So many steps, or until all is won. Gives how many it took. */
  goOn(most: number): number {
    for (let steps = 0; steps < most; steps++) {
      if (this.repetition.step.do === "done") return steps;
      if (this.repetition.step.do === "offer") this.repetition.choose("again");
      else this.go();
    }
    return most;
  }
}

describe("the first tries of a phrase", () => {
  /** Two seconds too long for the second note. */
  const slow: Need = ({ index }) => (index === 1 ? 3.5 : 0.2);

  it("come again after hesitating, the second time slower, without a mistake", () => {
    const child = new Child(new Repetition(song), slow, PLAIN_TIME);
    expect(child.repetition.step).toMatchObject({ waits: true });
    expect(child.go()).toBe("hesitated");
    expect(child.repetition.step).toMatchObject({ do: "play", stage: "as written", waits: true, missed: { index: 1 } });
    expect(child.go()).toBe("hesitated");
    expect(child.repetition.step).toMatchObject({ do: "play", stage: "slower", tempo: 64, waits: false, missed: { index: 1 } });
    expect(child.repetition.state).toMatchObject({ mistakes: 0, hesitated: 2, finished: [] });
    // From now on, it is in time or a mistake.
    expect(child.go()).toBe("not heard");
    child.go();
    expect(child.go()).toBe("more help");
    expect(child.results).toEqual([["right", "hesitated", "right"], ["right", "hesitated", "right"], ["right", "missing"], ["right", "right"], ["right", "missing"]]);
    expect(child.repetition.step).toMatchObject({ do: "notes", missed: { index: 1 } });
  });

  it("are two, whether with a mistake or with hesitating", () => {
    let isFirst = true;
    const child = new Child(new Repetition(song), (note, step) => (isFirst && step.do === "play" && note.index === 1 ? undefined : slow(note, step)), PLAIN_TIME);
    expect([child.go(), child.go(), child.go()]).toEqual(["not heard", "to the phrase", "same again"]);
    isFirst = false;
    child.go();
    expect(child.repetition.step).toMatchObject({ do: "play", waits: true });
    expect(child.go()).toBe("hesitated");
    expect(child.repetition.step).toMatchObject({ stage: "slower", waits: false });
    // The next phrase begins anew.
    child.repetition.skip();
    expect(child.repetition.step).toMatchObject({ phrase: 1, waits: true });
    expect(child.repetition.state).toMatchObject({ hesitated: 0 });
  });

  it("are not in the concert", () => {
    expect(new Repetition(song, { concert: true }).step).toMatchObject({ waits: false });
  });

  it("count nothing when paused after hesitating", () => {
    const repetition = new Repetition(song);
    let change: Change | undefined;
    const judge = new Judge((news) => (change = repetition.hear(news)));
    judge.begin(repetition.newTry(PLAIN_TIME)!, 0);
    judge.add({ what: E, seconds: FROM + 1, certainty: 0.99, source: "microphone" });
    judge.setTime(FROM + 1.5);
    judge.stop();
    expect(change).toBe("stopped");
    expect(repetition.state).toEqual(new Repetition(song).state);
  });

  it("are kept with the state", () => {
    const child = new Child(new Repetition(song), slow, PLAIN_TIME);
    for (let i = 0; i < 2; i++) {
      child.go();
      const again = new Repetition(song, { state: JSON.parse(JSON.stringify(child.repetition.state)) });
      expect(again.step).toEqual(child.repetition.step);
      expect(again.state).toEqual(child.repetition.state);
    }
    expect(new Repetition(song, { state: { hesitated: 99 } }).step).toMatchObject({ stage: "slower", waits: false });
  });
});

describe("made-up children who hesitate", () => {
  it("win in the end if they play all right, only slowly at first", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const random = randomNumbers(seed);
      // Some notes need up to 4 s at first, and each time a little less.
      const seconds = new Map<unknown, number>();
      const need: Need = ({ notes: [note], index }, { do: what }) => {
        const own = seconds.get(note) ?? (random() < 0.3 ? 4 * random() : 0.2);
        seconds.set(note, own);
        return what === "play" && index === 0 ? Math.min(own, 1) : own;
      };
      const child = new Child(new Repetition(song), need, undefined, 0.1);
      let steps = 0;
      for (; child.repetition.step.do !== "done" && steps < 60; steps++) {
        child.goOn(1);
        for (const [note, own] of seconds) seconds.set(note, own * 0.8);
      }
      expect(child.repetition.step.do).toBe("done");
      expect(child.results.flat()).not.toContain("wrong");
    }
  }, 60_000);

  it("are not caught in a loop if they never get quicker: they get more help, and the offer, but no win", () => {
    const child = new Child(new Repetition(song), ({ index }) => (index === 1 ? 4 : 0.2), PLAIN_TIME);
    const stages = new Set<unknown>();
    let offers = 0;
    for (let i = 0; i < 60; i++) {
      const { step } = child.repetition;
      if (step.do === "play") stages.add(step.stage);
      if (step.do === "offer") offers++;
      child.goOn(1);
      expect(child.repetition.step.phrase).toBe(0);
    }
    expect(child.changes.filter((change) => change === "hesitated")).toHaveLength(2);
    expect(offers).toBeGreaterThan(1);
    expect(stages).toContain("fox first");
  }, 60_000);

  it("never get past a tone which they leave out", () => {
    for (const left of [0, 1, 2]) {
      const child = new Child(new Repetition(song), ({ index }, { do: what }) => (what === "play" && index === left ? undefined : 1.2), PLAIN_TIME);
      for (let i = 0; i < 25; i++) {
        child.goOn(1);
        expect(child.repetition.step.phrase).toBe(0);
      }
    }
  }, 60_000);
});
