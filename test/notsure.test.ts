import { describe, expect, it } from "vitest";
import type { Played } from "../src/input/played.ts";
import { Beat } from "../src/judge/beat.ts";
import { type Sound, TROUBLES, whyOf } from "../src/judge/doubt.ts";
import { InTime, type InTimeOptions } from "../src/judge/intime.ts";
import { Judge } from "../src/judge/judge.ts";
import { type Passage, passageOfKeys } from "../src/judge/passage.ts";
import { type Change, Repetition, type RepetitionOptions, type Step } from "../src/judge/repetition.ts";
import { type RoundChange, Rounds } from "../src/judge/rounds.ts";
import { PLAIN_TIME } from "../src/judge/timing.ts";
import type { News, NoteVerdict } from "../src/judge/try.ts";
import { Waiting } from "../src/judge/waiting.ts";
import { loadSong } from "../src/music/songs.ts";
import { TROUBLE_TEXTS } from "../src/texts.ts";

const song = await loadSong(1, 1);
const BEAT = 60 / 80;
const [E, D, C] = [64, 62, 60];

/** What the microphone tells of one strike: a key with its certainty, or only that something sounded; `later` in beats. */
type Heard = { key?: number; certainty?: number; unclear?: true; octave?: true; later?: number };
const CLEAR: Heard = {};
const UNCLEAR: Heard = { unclear: true };
const LOW: Heard = { certainty: 0.12 };
const OTHER: Heard = { key: 71, certainty: 0.6 };
const WRONG: Heard = { key: 71 };
const OCTAVE: Heard = { octave: true };
const NOTHING = undefined;

const strike = (what: number, seconds: number, certainty = 0.99, source: Played["source"] = "microphone"): Played => ({ what, seconds, certainty, source });

describe("why we are not sure", () => {
  const sounds = (...all: [number, number?, number?][]): Sound[] =>
    all.map(([seconds, key, certainty]) => ({ seconds, played: key === undefined ? undefined : strike(key, seconds, certainty) }));

  it("is told from what was heard", () => {
    expect(whyOf([E], sounds([1]))).toBe("unclear");
    expect(whyOf([E], sounds([1, E, 0.12]))).toBe("unclear");
    expect(whyOf([E], sounds([1, D, 0.6]))).toBe("other key");
    expect(whyOf([E], sounds([1, E + 12, 0.95]))).toBe("octave");
    expect(whyOf([E], sounds([1, E - 12, 0.95], [1, D, 0.6]))).toBe("other key");
    expect(whyOf([E, 48], sounds([1, E, 0.9]))).toBe("some keys");
    expect(whyOf([E], sounds([1], [1.2], [1.4, D, 0.6]))).toBe("talking");
    // Together, they are one sound.
    expect(whyOf([E], sounds([1], [1.02], [1.05]))).toBe("unclear");
    expect(whyOf("clap", sounds([1], [1.05]))).toBe("unclear");
  });

  it("has a text for each reason, with what may help", () => {
    for (const trouble of TROUBLES) expect(TROUBLE_TEXTS[trouble].length).toBeGreaterThan(10);
  });
});

/** The strike of each note, at its moment. */
function tell(judge: Judge, { notes }: Passage, beat: Beat, heard: readonly (Heard | undefined)[], source?: Played["source"]): void {
  notes.forEach((note, i) => {
    const one = i < heard.length ? heard[i] : CLEAR;
    if (one === undefined) return;
    const seconds = beat.secondsAt(note.start + (one.later ?? 0));
    if (one.unclear) judge.addUnclear(seconds);
    else for (const key of one.key === undefined ? (note.keys as readonly number[]) : [one.key]) judge.add(strike(key + (one.octave ? 12 : 0), seconds, one.certainty, source));
  });
}

describe("a try with a beat", () => {
  const FOUR = passageOfKeys(E, D, C, D);
  function run(heard: (Heard | undefined)[], options: Partial<InTimeOptions> = {}, passage = FOUR) {
    const news: News[] = [];
    const judge = new Judge((one) => news.push(one));
    judge.begin(new InTime(passage, { tempo: 80, stopsAt: ({ result, doubt }) => result !== "right" && doubt?.inTime !== true, ...options }), 0);
    tell(judge, passage, new Beat(4 * BEAT, 80), heard);
    for (let now = 0; now < 40; now += 0.02) judge.setTime(now, now - 0.3);
    return news;
  }
  const verdictsOf = (news: News[]) => news.flatMap((one): NoteVerdict[] => (one.what === "verdict" ? [one.verdict] : []));

  it("can go on over a tone which was not clear, if something sounded when it was due", () => {
    const verdicts = verdictsOf(run([CLEAR, UNCLEAR]));
    expect(verdicts.map(({ result }) => result)).toEqual(["right", "not sure", "right", "right"]);
    expect(verdicts[1].doubt).toEqual({ why: "unclear", inTime: true });
    const late = verdictsOf(run([CLEAR, { unclear: true, later: 0.4 }]));
    expect(late.map(({ result }) => result)).toEqual(["right", "not sure"]);
    expect(late[1].doubt).toEqual({ why: "unclear", inTime: false });
  });

  it("does not let the beat wait for a tone which may have been there", () => {
    const news = run([CLEAR, UNCLEAR], { waits: true });
    expect(news.some(({ what }) => what === "wait")).toBe(false);
    expect(verdictsOf(news).map(({ result }) => result)).toEqual(["right", "not sure", "right", "right"]);
  });

  it("still takes the tone if it comes only after a noise", () => {
    const judge: Judge = new Judge((one) => news.push(one));
    const news: News[] = [];
    judge.begin(new InTime(FOUR, { tempo: 80, waits: true }), 0);
    judge.add(strike(E, 4 * BEAT));
    judge.addUnclear(5 * BEAT);
    judge.add(strike(D, 5.4 * BEAT));
    judge.add(strike(C, 6.4 * BEAT));
    judge.add(strike(D, 7.4 * BEAT));
    judge.setTime(20);
    expect(verdictsOf(news).map(({ result }) => result)).toEqual(["right", "hesitated", "right", "right"]);
  });
});

/** Plays step after step. What is not given is clear and right. */
class Lesson {
  repetition: Repetition;
  readonly verdicts: NoteVerdict[] = [];
  source: Played["source"] = "microphone";
  /** The verdicts at which the fox would stumble. */
  readonly stumbles: string[] = [];
  private now = 0;

  constructor(options: RepetitionOptions = {}) {
    this.repetition = new Repetition(song, options);
  }

  get step(): Step {
    return this.repetition.step;
  }

  go(...heard: (Heard | undefined)[]): Change | undefined {
    const { repetition, step } = this;
    if (!("passage" in step)) throw new Error(step.do);
    let change: Change | undefined;
    let isOver = false;
    const judge: Judge = new Judge((news) => {
      if (news.what === "beat" && news.countIn > 0) tell(judge, step.passage, news.beat, heard, this.source);
      if (news.what === "ask" && step.do !== "play") judge.add(strike((news.note.keys as number[])[0], this.now + 0.5));
      if (news.what === "verdict" && news.verdict.result !== "right" && !repetition.isExcused(news.verdict)) this.stumbles.push(news.verdict.result);
      change = repetition.hear(news) ?? change;
      isOver ||= news.what === "end";
    });
    judge.begin(repetition.newTry(PLAIN_TIME)!, this.now);
    for (let i = 0; i < 1000 && !isOver; i++) judge.setTime((this.now += 0.1), this.now - 0.3);
    // The state is all which is needed.
    this.repetition = new Repetition(song, { concert: step.do === "play" && step.passage.notes.length > 5, state: JSON.parse(JSON.stringify(repetition.state)) });
    expect(this.repetition.step).toEqual(repetition.step);
    return change;
  }
}

describe("a song in which not all is clear", () => {
  it("asks once more, and then only the tones which were not clear have to be so", () => {
    const one = new Lesson();
    expect(one.go(CLEAR, UNCLEAR, CLEAR)).toBe("not sure");
    expect(one.step).toMatchObject({ do: "play", phrase: 0, trouble: "unclear", stage: "as written", unclear: [{ index: 1 }] });
    expect(one.go(LOW, CLEAR, LOW)).toBe("phrase won");
    expect(one.step).toMatchObject({ do: "play", phrase: 1, unclear: [], trouble: undefined });
    expect(one.stumbles).toEqual([]);
    expect(one.repetition.state.finished).toEqual([{ mistakes: 0 }]);
  });

  it("never wins without having heard each tone", () => {
    const one = new Lesson();
    for (let i = 0; i < 12; i++) {
      if (one.step.do === "offer") one.repetition.choose("again");
      one.go(CLEAR, UNCLEAR, CLEAR);
      expect(one.step.phrase).toBe(0);
    }
    expect(one.repetition.state.mistakes).toBe(0);
  });

  it("begins anew after a mistake, and after what tells against the tone", () => {
    for (const other of [WRONG, OTHER, OCTAVE, NOTHING, { later: 0.4 }]) {
      const one = new Lesson();
      one.go(CLEAR, UNCLEAR, CLEAR);
      one.go(CLEAR, CLEAR, other);
      while (one.step.do === "notes") one.go();
      expect(one.step.phrase).toBe(0);
      // The last tone was clear in the first try, but that no longer counts.
      one.go(CLEAR, CLEAR, UNCLEAR);
      expect(one.step.phrase).toBe(0);
    }
  });

  it("stops where another key was heard, even if not clearly, but counts nothing", () => {
    for (const [heard, trouble] of [[OTHER, "other key"], [OCTAVE, "octave"]] as const) {
      const one = new Lesson();
      expect(one.go(CLEAR, heard, CLEAR)).toBe("not sure");
      expect(one.step).toMatchObject({ do: "play", trouble, unclear: [] });
      expect(one.stumbles).toEqual([]);
      expect(one.repetition.state.mistakes).toBe(0);
    }
  });

  it("tells after three tries what may help, and keeps the place", () => {
    const one = new Lesson();
    expect([one.go(UNCLEAR), one.go(UNCLEAR), one.go(UNCLEAR)]).toEqual(["not sure", "not sure", "not sure"]);
    expect(one.step).toMatchObject({ do: "offer", why: "not sure", trouble: "unclear", phrase: 0 });
    one.repetition.choose("break");
    expect(one.step).toMatchObject({ do: "play", phrase: 0, unclear: [{ index: 0 }] });
    expect(one.go()).toBe("phrase won");
  });

  it("does not count a tone which only came late after a noise, and was taken for the next one", () => {
    const one = new Lesson();
    // The noise when D was due, D itself when C was due.
    expect(one.go(CLEAR, UNCLEAR, { key: D })).toBe("not sure");
    expect(one.stumbles).toEqual([]);
    expect(one.repetition.state.mistakes).toBe(0);
  });

  it("goes back in the concert only to the phrases which were not clear", () => {
    const one = new Lesson({ concert: true });
    expect(one.go(CLEAR, CLEAR, CLEAR, CLEAR, UNCLEAR)).toBe("not sure");
    expect(one.step).toMatchObject({ do: "play", phrase: 1, unclear: [{ index: 1 }] });
    expect(one.step.do === "play" && one.step.passage.notes).toHaveLength(3);
  });
});

describe("a tone which was not heard at all", () => {
  it("is asked for without the beat, and no mistake the first time", () => {
    const one = new Lesson();
    expect(one.go(CLEAR, NOTHING, CLEAR)).toBe("not heard");
    expect(one.step).toMatchObject({ do: "notes", missed: { keys: [D] }, trouble: "not heard" });
    expect(one.stumbles).toEqual([]);
    expect(one.go()).toBe("to the phrase");
    // The same one again: now it counts, but we still say that we did not hear it.
    expect(one.go(CLEAR, NOTHING, CLEAR)).toBe("same again");
    expect(one.step).toMatchObject({ do: "notes", trouble: "not heard" });
    expect(one.stumbles).toEqual(["missing"]);
    expect(one.repetition.state.mistakes).toBe(1);
  });

  it("is asked for three times if it is another one each time; then we tell what may help, and only then it counts", () => {
    const one = new Lesson();
    const without = (index: number) => {
      const change = one.go(...[0, 1, 2].map((i) => (i === index ? NOTHING : CLEAR)));
      while (one.step.do === "notes") one.go();
      return change;
    };
    expect([without(0), without(1), without(2)]).toEqual(["not heard", "not heard", "not heard"]);
    expect(one.step).toMatchObject({ do: "offer", why: "not sure", trouble: "not heard" });
    one.repetition.choose("again");
    expect(without(0)).toBe("same again");
    expect(one.repetition.state).toMatchObject({ mistakes: 1, forgiven: 0, unsure: 0 });
  });

  it("counts at once if it was played on keys which cannot be too soft", () => {
    const one = new Lesson();
    one.source = "computer keys";
    expect(one.go(CLEAR, NOTHING, CLEAR)).toBe("same again");
  });
});

describe("reading and ear games", () => {
  function play(rounds: Rounds, add: (judge: Judge) => void) {
    const changes: (RoundChange | undefined)[] = [];
    const judge = new Judge((news) => changes.push(rounds.hear(news)));
    if (rounds.step.do !== "ask") throw new Error(rounds.step.do);
    judge.begin(new Waiting(rounds.step.passage), 0);
    add(judge);
    judge.setTime(30);
    const { step } = rounds;
    judge.stop();
    return { changes: changes.filter((change) => change !== undefined), step };
  }

  it("tell after three times what may help, until the tone is right, and it is still won", () => {
    const rounds = new Rounds([passageOfKeys(E, D)]);
    const unclear = (judge: Judge) => [1, 3, 5, 7, 9].forEach((seconds) => judge.addUnclear(seconds));
    const { changes, step } = play(rounds, unclear);
    expect(changes).toEqual(["hard to hear", "stopped"]);
    expect(step).toMatchObject({ do: "ask", trouble: "unclear", showKeys: false });
    // After a break, the same phrase.
    expect(rounds.step).toMatchObject({ do: "ask", phrase: 0, trouble: undefined });
    const after = play(rounds, (judge) => {
      unclear(judge);
      judge.add(strike(E, 11));
      judge.add(strike(D, 12));
    });
    expect(after.changes).toEqual(["hard to hear", "all won"]);
    expect(rounds.state.helped).toEqual([0]);
  });

  it("tell apart whether somebody talks", () => {
    const rounds = new Rounds([passageOfKeys(E)]);
    const { step } = play(rounds, (judge) => {
      for (let at = 1; at < 12; at += 0.25) judge.addUnclear(at);
    });
    expect(step).toMatchObject({ trouble: "talking" });
  });
});
