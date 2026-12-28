import { describe, expect, it } from "vitest";
import type { Played } from "../src/input/played.ts";
import { Echo } from "../src/judge/echo.ts";
import { Free } from "../src/judge/free.ts";
import { InTime } from "../src/judge/intime.ts";
import { Judge } from "../src/judge/judge.ts";
import { type Passage, passageOf, passageOfKeys } from "../src/judge/passage.ts";
import { PLAIN_TIME } from "../src/judge/timing.ts";
import type { Ending, News, NoteVerdict, Try } from "../src/judge/try.ts";
import { Waiting } from "../src/judge/waiting.ts";
import { loadSong } from "../src/music/songs.ts";

const song = await loadSong(1, 1);
const SLOW = 80;
const BEAT = 60 / SLOW;
const [E, D, C] = [64, 62, 60];

/** Struck at this moment, and told by the microphone some tenths of a second later. */
const strike = (what: Played["what"], seconds: number, certainty = 0.99): Played => ({ what, seconds, certainty, source: "microphone" });

interface Heard {
  played?: Played[];
  unclear?: number[];
  /** How often the time is told, in seconds. */
  step?: number;
  /** How much later than struck a strike is told; the microphone is complete up to there. */
  late?: number;
  until?: number;
}

/** Runs one try from the moment 0 on, and gives all its news. */
function run(one: Try, { played = [], unclear = [], step = 0.032, late = 0.3, until = 60 }: Heard, onNews: (news: News, judge: Judge) => void = () => {}): News[] {
  const news: News[] = [];
  const judge: Judge = new Judge((item) => {
    news.push(item);
    onNews(item, judge);
  });
  judge.begin(one, 0);
  let before = -Infinity;
  for (let now = step; now < until + step; now += step) {
    const isNew = (seconds: number) => seconds + late > before && seconds + late <= now;
    played.filter(({ seconds }) => isNew(seconds)).forEach((one) => judge.add(one));
    unclear.filter(isNew).forEach((seconds) => judge.addUnclear(seconds));
    judge.setTime(now, now - late);
    before = now;
  }
  return news;
}
const verdictsOf = (news: News[]) => news.flatMap((item): NoteVerdict[] => (item.what === "verdict" ? [item.verdict] : []));
const resultsOf = (news: News[]) => verdictsOf(news).map(({ result }) => result);
function endOf(news: News[]): Ending {
  const ends = news.flatMap((item) => (item.what === "end" ? [item.ending] : []));
  expect(ends).toHaveLength(1);
  expect(news.at(-1)?.what).toBe("end");
  return ends[0];
}

/** Plays all without a mistake, at the tempo SLOW, where beat 0 is at `from`. */
const perfect = ({ notes }: Passage, from: number) =>
  notes.flatMap(({ keys, start }) => (keys === "clap" ? ["clap" as const] : keys).map((what) => strike(what, from + start * BEAT)));

describe("a passage", () => {
  it("is made of phrases, one after the other", () => {
    const passage = passageOf(song, song.phrases);
    expect(passage).toMatchObject({ length: 32, beatsPerBar: 4, upbeat: 0 });
    expect(passage.notes).toHaveLength(17);
    expect(passage.notes.slice(0, 4).map(({ keys, start, length, phrase }) => [keys, start, length, phrase])).toEqual([
      [[E], 0, 2, 0],
      [[D], 2, 2, 0],
      [[C], 4, 2, 0],
      [[E], 8, 2, 1],
    ]);
    expect(passage.notes[0].notes[0]).toBe(song.phrases[0].notes[0]);
    expect(new Set(passageOf(song, song.phrases, "claps").notes.map(({ keys }) => keys))).toEqual(new Set(["clap"]));
  });
});

describe("waiting", () => {
  const passage = passageOf(song, [song.phrases[0]]);

  it("asks for one note after the other, at any speed", () => {
    const news = run(new Waiting(passage), { played: [strike(E, 1), strike(D, 9), strike(C, 9.4)] });
    expect(news.map(({ what }) => what)).toEqual(["ask", "verdict", "ask", "verdict", "ask", "verdict", "end"]);
    expect(resultsOf(news)).toEqual(["right", "right", "right"]);
    expect(endOf(news)).toMatchObject({ won: true, mistakes: [], open: [] });
  });

  it("never moves on without the right note", () => {
    expect(run(new Waiting(passage), {}).map(({ what }) => what)).toEqual(["ask"]);
    const news = run(new Waiting(passage), { played: [strike(E, 1), strike(67, 2), strike(67, 3), strike(E, 4)] });
    expect(verdictsOf(news).map(({ result, note }) => [result, note?.index])).toEqual([["right", 0], ["wrong", 1], ["wrong", 1]]);
    expect(news.at(-1)).toMatchObject({ what: "ask", note: { index: 1 } });
  });

  it("goes on after a mistake, tells what was heard, and has not won", () => {
    const news = run(new Waiting(passage), { played: [strike(67, 1), strike(E, 2), strike(D, 3), strike(C, 4)] });
    expect(verdictsOf(news)[0]).toMatchObject({ result: "wrong", seconds: 1, played: [{ what: 67 }], note: { keys: [E] } });
    expect(endOf(news)).toMatchObject({ won: false, open: [], mistakes: [{ result: "wrong" }] });
  });

  it("excuses the next note after a missed one also if its octave was clearer than itself", () => {
    // As a Yamaha was heard: C4 with 0.68, and C5 with 0.99.
    const news = run(new Waiting(passage), { unclear: [1], played: [strike(D, 2, 0.68), strike(D + 12, 2.01)] });
    expect(verdictsOf(news)).toMatchObject([{ result: "not sure" }, { result: "not sure", doubt: { why: "missed one" } }]);
  });

  it("does not count as a mistake what was not clear", () => {
    const news = run(new Waiting(passage), { unclear: [1], played: [strike(E, 3), strike(D, 4), strike(C, 5)] });
    expect(resultsOf(news)).toEqual(["not sure", "right", "right", "right"]);
    expect(endOf(news).won).toBe(true);
  });

  it("wants all the keys of a chord", () => {
    const chord: Passage = { ...passage, notes: [{ ...passage.notes[0], keys: [C, E] }] };
    expect(endOf(run(new Waiting(chord), { played: [strike(C, 1), strike(E, 1.1)] })).won).toBe(true);
    expect(resultsOf(run(new Waiting(chord), { played: [strike(C, 1)] }))).toEqual(["not sure"]);
  });
});

describe("in time, a song", () => {
  // The count-in of four beats begins at 0.
  const from = 4 * BEAT;
  const passage = passageOf(song, song.phrases);
  const start = () => new InTime(passage, { tempo: SLOW });

  it("counts in, and is won if all is right and in time", () => {
    const news = run(start(), { played: perfect(passage, from) });
    expect(news[0]).toMatchObject({ what: "beat", countIn: 4, beat: { start: from, perMinute: SLOW } });
    expect(resultsOf(news)).toEqual(Array(17).fill("right"));
    expect(endOf(news).won).toBe(true);
  });

  it("allows for a verdict which comes after the next note was due", () => {
    // At this tempo, a beat is shorter than the answer is late.
    const tempo = 240;
    const played = passage.notes.map(({ keys, start }) => strike(keys[0] as number, 1 + (start * 60) / tempo));
    const news = run(new InTime(passage, { tempo }), { played, late: 0.7 });
    expect(endOf(news).won).toBe(true);
  });

  it("stops at a missing note, never moves on, and tells when it was due", () => {
    const played = perfect(passage, from).filter((_, i) => i !== 1);
    const news = run(start(), { played });
    expect(resultsOf(news)).toEqual(["right", "missing"]);
    expect(verdictsOf(news)[1]).toMatchObject({ seconds: from + 2 * BEAT, played: [], note: { index: 1 } });
    const ending = endOf(news);
    expect(ending.won).toBe(false);
    expect(ending.open).toHaveLength(16);
  });

  it("stops at once if nobody plays", () => {
    expect(resultsOf(run(start(), {}))).toEqual(["missing"]);
  });

  it("stops at a wrong key", () => {
    const played = perfect(passage, from).map((one, i) => (i === 2 ? { ...one, what: 67 } : one));
    const news = run(start(), { played });
    expect(resultsOf(news)).toEqual(["right", "right", "wrong"]);
    expect(verdictsOf(news)[2]).toMatchObject({ offset: 0, played: [{ what: 67 }], note: { keys: [C] } });
  });

  it("does not tell the key before from one which rings on, but does not move on, either", () => {
    const again = perfect(passage, from).map((one, i) => (i === 2 ? { ...one, what: D } : one));
    expect(resultsOf(run(start(), { played: again }))).toEqual(["right", "right", "missing"]);
    const onScreen = again.map((one) => ({ ...one, source: "screen" as const }));
    expect(resultsOf(run(start(), { played: onScreen }))).toEqual(["right", "right", "wrong"]);
  });

  it("tells how much the right key was too early or too late", () => {
    for (const [beats, result] of [[-0.4, "too early"], [0.4, "too late"], [0.2, undefined]] as const) {
      const played = perfect(passage, from).map((one, i) => (i === 1 ? { ...one, seconds: one.seconds + beats * BEAT } : one));
      const [mistake] = endOf(run(start(), { played })).mistakes;
      expect(mistake?.result).toBe(result);
      if (result !== undefined) expect(mistake.offset).toBeCloseTo(beats * BEAT);
    }
  });

  it("is not sure rather than calling an unclear note missing", () => {
    const played = perfect(passage, from).map((one, i) => (i === 1 ? { ...one, certainty: 0.15 } : one));
    const ending = endOf(run(start(), { played }));
    expect(ending.verdicts.map(({ result }) => result)).toEqual(["right", "not sure"]);
    expect(ending).toMatchObject({ won: false, mistakes: [] });
  });

  it("does not mind keys during the count-in", () => {
    const played = [0, 1, 2, 3].map((beat) => strike(C, beat * BEAT));
    expect(endOf(run(start(), { played: [...played, ...perfect(passage, from)] })).won).toBe(true);
  });

  it("calls nothing missing as long as the microphone has not told all", () => {
    const news: News[] = [];
    const judge = new Judge((item) => news.push(item));
    judge.begin(start(), 0);
    judge.setTime(from + 5, from - 0.1);
    expect(resultsOf(news)).toEqual([]);
    judge.setTime(from + 5.1, from + 5);
    expect(resultsOf(news)).toEqual(["missing"]);
  });

  it("counts in the beats before an upbeat", () => {
    const counted = (upbeat: number) => {
      const [first] = run(new InTime({ ...passage, upbeat }, { tempo: SLOW }), { until: 0.1 });
      return first.what === "beat" ? first.countIn : undefined;
    };
    expect([0, 1, 2, 3].map(counted)).toEqual([4, 3, 2, 5]);
  });
});

describe("in time, a rhythm", () => {
  const from = 4 * BEAT;
  const passage = passageOf(song, [song.phrases[2], song.phrases[3]], "claps");
  const start = () => new InTime(passage, { tempo: SLOW });
  const claps = perfect(passage, from);

  it("is won with claps, with taps, and with any one key", () => {
    expect(claps).toHaveLength(11);
    for (const what of ["clap", C, 71] as const) {
      expect(endOf(run(start(), { played: claps.map((one) => ({ ...one, what })) })).won).toBe(true);
    }
  });

  it("goes on after a missing clap", () => {
    const ending = endOf(run(start(), { played: claps.filter((_, i) => i !== 3) }));
    expect(ending.verdicts.map(({ result }) => result)).toEqual([...Array(3).fill("right"), "missing", ...Array(7).fill("right")]);
    expect(ending.open.map(({ index }) => index)).toEqual([3]);
  });

  it("tells a clap in a rest as one too many, also after the last note", () => {
    // Beats 8 and 10 have half notes; the last note is on 12, and a rest from 14 to 16.
    for (const [beat, next] of [[9, 9], [14, undefined]] as const) {
      const ending = endOf(run(start(), { played: [...claps, strike("clap", from + beat * BEAT)] }));
      expect(ending.open).toEqual([]);
      expect(ending.mistakes.map(({ result, note }) => [result, note?.index])).toEqual([["too many", next]]);
    }
  });

  it("tells too early and too late, and goes on", () => {
    const played = claps.map((one, i) => ({ ...one, seconds: one.seconds + (i === 2 ? -0.4 : i === 5 ? 0.4 : 0) * BEAT }));
    const { mistakes, open } = endOf(run(start(), { played }));
    expect(mistakes.map(({ result, note }) => [result, note?.index])).toEqual([["too early", 2], ["too late", 5]]);
    expect(open).toHaveLength(2);
  });

  it("can be told where to stop, and how to compare the time", () => {
    const played = claps.filter((_, i) => i !== 3);
    const stopsAt = ({ result }: NoteVerdict) => result === "missing";
    expect(resultsOf(run(new InTime(passage, { tempo: SLOW, stopsAt }), { played }))).toEqual(["right", "right", "right", "missing"]);
    const late = claps.map((one) => ({ ...one, seconds: one.seconds + 0.05 }));
    const time = { ...PLAIN_TIME, tolerance: () => 0.04 };
    expect(new Set(resultsOf(run(new InTime(passage, { tempo: SLOW, time }), { played: late })))).toEqual(new Set(["too late"]));
  });
});

describe("echo", () => {
  it("lets the game sound first, and counts only what comes after it", () => {
    // Hide and seek: the animal calls, and the child finds the tone.
    const tone = passageOfKeys(C);
    const one = new Echo({ sounds: tone, answer: tone, tempo: SLOW, answered: "waiting" });
    let judge: Judge | undefined;
    const news: News[] = [];
    judge = new Judge((item) => news.push(item));
    judge.begin(one, 0);
    expect(news).toMatchObject([{ what: "play", passage: tone, beat: { start: 0 } }]);
    // The microphone hears the game itself.
    judge.add(strike(C, 0.01));
    judge.setTime(1.5);
    expect(news).toHaveLength(1);
    // Struck after it was quiet, but told before we know that.
    judge.add(strike(C, 1.45));
    judge.setQuiet(1.4);
    judge.setTime(2);
    expect(news.map(({ what }) => what)).toEqual(["play", "ask", "verdict", "end"]);
    expect(verdictsOf(news)[0]).toMatchObject({ result: "right", seconds: 1.45 });
  });

  it("may want another tone than what sounded", () => {
    const one = new Echo({ sounds: passageOfKeys(E, C, C), answer: passageOfKeys(D), tempo: SLOW, answered: "waiting" });
    const news = run(one, { played: [strike(C, 4), strike(D, 5)] }, ({ what }, judge) => what === "play" && judge.setQuiet(3));
    expect(resultsOf(news)).toEqual(["wrong", "right"]);
  });

  it("goes on with the beat for an answer by clapping", () => {
    const passage = passageOf(song, [song.phrases[2]], "claps");
    // It sounds for 8 beats, and is quiet a little later: so three beats are left of the third bar.
    const from = 12 * BEAT;
    const one = () => new Echo({ sounds: passage, answer: passage, tempo: SLOW, answered: "in time" });
    const quiet = (news: News, judge: Judge) => {
      if (news.what === "play") judge.setQuiet(news.beat.secondsAt(news.passage.length) + 0.4);
    };
    const news = run(one(), { played: perfect(passage, from) }, quiet);
    expect(news[1]).toMatchObject({ what: "beat", countIn: 3 });
    expect(news[1].what === "beat" && news[1].beat.start).toBeCloseTo(from);
    expect(endOf(news).won).toBe(true);
    expect(endOf(run(one(), { played: perfect(passage, from).slice(1) }, quiet)).won).toBe(false);
  });

  it("can be given up while the game sounds", () => {
    const news: News[] = [];
    const judge = new Judge((item) => news.push(item));
    judge.begin(new Echo({ sounds: passageOfKeys(C), answer: passageOfKeys(C), tempo: SLOW, answered: "waiting" }), 0);
    judge.stop();
    judge.setQuiet(1);
    expect(endOf(news)).toMatchObject({ won: false, open: [{ keys: [C] }] });
  });
});

describe("free", () => {
  it("keeps all, in the order of time, and judges nothing", () => {
    const played = [strike(E, 1), strike(66, 1.2, 0.3), strike(C, 2)];
    const news = run(new Free(3), { played: [played[2], strike(C, 3.5), played[0], played[1]] });
    expect(news.map(({ what }) => what)).toEqual(["played", "played", "played", "end"]);
    expect(endOf(news)).toMatchObject({ played, verdicts: [], mistakes: [], until: 3 });
  });

  it("goes on until it is stopped, and then keeps also the last strike", () => {
    const news: News[] = [];
    const judge = new Judge((item) => news.push(item));
    judge.begin(new Free(), 0);
    judge.setTime(100);
    judge.add(strike(C, 100.1));
    judge.stop();
    expect(endOf(news).played).toEqual([strike(C, 100.1)]);
  });
});

describe("the events and the time", () => {
  const phrases = song.phrases.map((phrase) => passageOf(song, [phrase]));
  const claps = passageOf(song, song.phrases, "claps");

  it("can come in small steps or in one leap", () => {
    const from = 4 * BEAT;
    const melody = passageOf(song, song.phrases);
    const tries: [() => Try, Played[]][] = [
      [() => new Waiting(melody), [strike(D, 1), ...perfect(melody, from)]],
      [() => new InTime(melody, { tempo: SLOW }), perfect(melody, from).filter((_, i) => i !== 12)],
      [() => new InTime(claps, { tempo: SLOW }), [strike("clap", from + 7 * BEAT), ...perfect(claps, from).filter((_, i) => i % 5 !== 4)]],
      [() => new Free(20), perfect(melody, 1)],
    ];
    for (const [create, played] of tries) {
      const fine = run(create(), { played, step: 0.01 });
      for (const step of [0.032, 0.5, 60]) expect(run(create(), { played, step })).toEqual(fine);
    }
  });

  it("can come in any order, and from several sources", () => {
    const mixed = perfect(claps, 4 * BEAT).map((one, i): Played => (i % 2 === 0 ? one : { ...one, certainty: 1, source: i % 4 === 1 ? "screen" : "computer keys" }));
    const news: News[] = [];
    const judge = new Judge((item) => news.push(item));
    judge.begin(new InTime(claps, { tempo: SLOW }), 0);
    for (const one of [...mixed].reverse()) judge.add(one);
    judge.setTime(60);
    expect(endOf(news).won).toBe(true);
    expect(endOf(news).played.map(({ source }) => source)).toEqual(mixed.map(({ source }) => source));
  });

  it("loses no strike between two phrases, although the end is known late", () => {
    for (const step of [0.032, 60]) {
      const endings: Ending[] = [];
      // Fast, so that the next phrase has begun when the last verdict comes.
      const played = phrases.flatMap(({ notes }) => notes).map(({ keys }, i) => strike(keys[0] as number, 1 + 0.2 * i));
      run(new Waiting(phrases[0]), { played, step }, (news, judge) => {
        if (news.what !== "end") return;
        endings.push(news.ending);
        const next = phrases.at(endings.length);
        if (next !== undefined) judge.begin(new Waiting(next), news.ending.until);
      });
      expect(endings.map(({ won }) => won)).toEqual([true, true, true, true]);
    }
  });

  it("belong to the new try only, when it takes the place of another one", () => {
    const news: News[] = [];
    const judge = new Judge((item) => news.push(item));
    judge.begin(new Waiting(phrases[0]), 0);
    judge.begin(new Waiting(phrases[2]), 1);
    news.length = 0;
    judge.add(strike(E, 0.5));
    judge.add(strike(C, 2));
    judge.setTime(3);
    expect(verdictsOf(news)).toMatchObject([{ result: "right", note: { keys: [C] } }]);
  });
});
