// The frame of the games without a browser: all kinds of rules, driven by a made-up AudioContext and a child who looks
// only at what a game is told.

import { describe, expect, it } from "vitest";
import { Frame, type Status } from "../src/game/frame.ts";
import type { Game, GameEvent, Moment } from "../src/game/game.ts";
import { type Part, type RulesChoice, rulesOf } from "../src/game/rules.ts";
import type { Played } from "../src/input/played.ts";
import { passageOfKeys } from "../src/judge/passage.ts";
import { Timekeeper } from "../src/judge/timekeeper.ts";
import { pieceOf } from "../src/progress/morning.ts";
import { Air } from "../src/sound/air.ts";
import { madeUpSong, SONGS } from "./game.ts";

const SONG = SONGS["Hot Cross Buns"];
const EAR: RulesChoice = { kind: "ear", passages: [passageOfKeys(64, 62), passageOfKeys(60)], tempo: 90 };
const CHOICES: Record<RulesChoice["kind"], RulesChoice> = {
  song: { kind: "song", song: SONG },
  concert: { kind: "concert", song: SONG },
  reading: { kind: "reading", song: SONG, phrases: [0, 1] },
  clapping: { kind: "clapping", song: SONG },
  woodpecker: { kind: "woodpecker", song: SONG },
  ear: EAR,
  free: { kind: "free", seconds: 10 },
  listen: { kind: "listen", song: SONG },
  morning: { kind: "morning", pieces: [pieceOf(SONG, 0), pieceOf(SONGS["in 6/8"], 1)] },
};
type Ask = GameEvent & { what: "ask" };

/** `plays`: what the child does at an "ask", and how much later than it is due. */
function open(choice: RulesChoice, { plays = right, state, step = 1 / 60 }: { plays?: (ask: Ask, count: number) => { what: Played["what"]; late?: number }[]; state?: unknown; step?: number } = {}) {
  const clock = { currentTime: 0, state: "running" as AudioContextState, outputLatency: 0 };
  const events: GameEvent[] = [];
  const parts: Part[] = [];
  const statuses: Status["is"][] = [];
  const moments: Moment[] = [];
  const kept: unknown[] = [];
  const sounded: { stopped: boolean }[] = [];
  let ended = 0;
  let asks = 0;
  let coming: Played[] = [];
  const air = new Air(clock, () => () => {}, { onDeaf() {}, onTick() {}, onTicking() {} });
  const rules = rulesOf(choice, state);
  const game: Game = {
    begin: (part) => {
      parts.push(part);
      coming = [];
    },
    hear(event) {
      events.push(event);
      if (event.what !== "ask") return;
      const due = event.due ?? clock.currentTime + 0.5;
      coming = plays(event, asks++).map(({ what, late = 0 }) => ({ what, seconds: Math.max(clock.currentTime, due + late), certainty: 1, source: "computer keys" as const }));
    },
    draw: (moment) => moments.push(moment),
    end: () => ended++,
  };
  const frame: Frame = new Frame({
    rules, air,
    games: [game],
    keeper: new Timekeeper(),
    now: () => clock.currentTime,
    sound({ length }, beat) {
      const one = { stopped: false };
      sounded.push(one);
      const until = beat.secondsAt(length);
      return { from: beat.start, until, keys: [60], stop: () => (one.stopped = true) } as never;
    },
    written: "song" in choice ? choice.song.written : undefined,
    onStatus: ({ is }) => statuses.push(is),
    onChange: () => kept.push(structuredClone(rules.state)),
  });
  return {
    frame, rules, clock, events, parts, statuses, moments, kept, sounded,
    get ended() {
      return ended;
    },
    of: <What extends GameEvent["what"]>(what: What) => events.filter((event): event is GameEvent & { what: What } => event.what === what),
    /** Until then, or until `isOver`. */
    run(seconds: number, isOver = () => false) {
      const until = clock.currentTime + seconds;
      while (clock.currentTime < until && !isOver()) {
        clock.currentTime += step;
        const now = coming.filter(({ seconds }) => seconds <= clock.currentTime);
        coming = coming.filter((one) => !now.includes(one));
        for (const played of now) frame.add(played);
        frame.update();
      }
    },
  };
}
const right = ({ note: { keys } }: Ask) => (keys === "clap" ? [{ what: "clap" as const }] : keys.map((what) => ({ what })));
/** With the beat, another key or no clap; without it, all is found. */
const wrong = (ask: Ask) => (ask.due === undefined ? right(ask) : ask.note.keys === "clap" ? [] : [{ what: ask.note.keys[0] + 1 }]);

describe("the frame", () => {
  it.each(Object.entries(CHOICES))("plays %s to its end, if all is right", (kind, choice) => {
    const one = open(choice);
    one.frame.start();
    one.run(400, () => one.frame.status.is === "done");
    expect(one.frame.status.is).toBe("done");
    expect(one.of("verdict").filter(({ how }) => how !== "right")).toEqual([]);
    // The fox was sent to each note, and only there.
    if (kind !== "free") expect(one.of("verdict").length).toBe(one.of("ask").length);
    expect(one.kept.length).toBeGreaterThan(0);
  });

  it("lets claps be further off the beat in the first level, but not half a beat", () => {
    const later = { ...SONG, written: { ...SONG.written, level: 2 } };
    const howFar = (song: typeof SONG, off: number) => {
      // The first ones in time, as the delay is not known yet; then early and late in turn, so that no delay is learned.
      const one = open({ kind: "clapping", song }, { plays: (_, count) => [{ what: "clap", late: count < 6 ? 0.03 : 0.03 + (count % 2 === 0 ? off : -off) }] });
      one.frame.start();
      one.run(60, () => one.of("verdict").length >= 14);
      return new Set(one.of("verdict").slice(6).map(({ verdict }) => verdict.result));
    };
    expect(howFar(SONG, 0.24)).toEqual(new Set(["right"]));
    expect(howFar(later, 0.24)).not.toContain("right");
    expect(howFar(SONG, 0.32)).not.toContain("right");
  });

  it.each([0.08, 0.3, 0.45])("takes the first claps as right although the device is %f s late, as the count-in tells it, and whoever claps along with it does no harm", (late) => {
    // NOTE: At 0.45 s, the delay is known only after the clap on the last tick was already judged.
    for (const alongWithCountIn of late < 0.4 ? [false, true] : [false]) {
      const clock = { currentTime: 0, state: "running" as AudioContextState, outputLatency: 0.03 };
      const verdicts: string[] = [];
      let onsets: number[] = [];
      let claps: number[] = [];
      let part: Part;
      const air = new Air(clock, (seconds) => {
        onsets.push(seconds + late);
        return () => void (onsets = onsets.filter((one) => one !== seconds + late));
      }, { onDeaf() {}, onTick() {}, onTicking() {} });
      const frame = new Frame({
        rules: rulesOf(CHOICES.clapping), air, keeper: new Timekeeper(), now: () => clock.currentTime,
        sound: () => { throw new Error("The game shows how it goes"); },
        games: [{
          begin: (next) => void (part = next),
          hear(event) {
            if (event.what === "verdict") verdicts.push(event.verdict.result);
            if (event.what !== "beat") return;
            const beats = [...(alongWithCountIn ? [-4, -3, -2, -1] : []), ...part.passage.notes.map(({ start }) => start)];
            claps = beats.map((beat) => event.beat.secondsAt(beat) + late - 0.02);
          },
        }],
      });
      frame.setHeardUntil(0);
      frame.start();
      while (verdicts.length < 3) {
        clock.currentTime += 1 / 60;
        const heardUntil = clock.currentTime - 0.15;
        for (const seconds of onsets.filter((one) => one <= heardUntil)) air.addOnset({ range: "keys", seconds });
        for (const seconds of claps.filter((one) => one <= heardUntil)) frame.add({ what: "clap", seconds, certainty: 1, source: "microphone" });
        onsets = onsets.filter((one) => one > heardUntil);
        claps = claps.filter((one) => one > heardUntil);
        frame.setHeardUntil(heardUntil);
        frame.update();
      }
      expect(verdicts).toEqual(["right", "right", "right"]);
    }
  });

  it("tells when a note is due before it is, and only with a beat", () => {
    const one = open(CHOICES.song);
    one.frame.start();
    one.run(10);
    const [{ beat, countIn }] = one.of("beat");
    expect(countIn).toBe(4);
    const [first, second] = one.of("ask");
    expect(first.due).toBeCloseTo(beat.start, 5);
    expect(second.due! - first.due!).toBeCloseTo(2 * beat.length, 5);
    const reading = open(CHOICES.reading);
    reading.frame.start();
    reading.run(5);
    expect(reading.of("ask").every(({ due }) => due === undefined)).toBe(true);
    expect(reading.of("beat")).toEqual([]);
  });

  it.each(["song", "reading", "clapping"] as const)("%s: gives up the try when the hearing is far behind, blames nobody, and goes on by itself", (kind) => {
    const one = open(CHOICES[kind]);
    // Until the hearing has caught up with the loading, nothing begins.
    one.frame.setHeardUntil(-Infinity);
    one.frame.start();
    expect(one.frame.status.is).toBe("late");
    const listen = (seconds: number, behind: number) => {
      for (let i = 0; i < seconds * 10; i++) {
        one.frame.setHeardUntil(one.clock.currentTime - behind);
        one.run(0.1);
      }
    };
    listen(1, 0.3);
    expect(one.frame.status.is).toBe("playing");
    listen(3, 0.9);
    expect(one.frame.status.is).not.toBe("late");
    const before = JSON.stringify(one.rules.state);
    listen(5, 1.5);
    expect(one.frame.status.is).toBe("late");
    const verdicts = one.of("verdict").length;
    listen(20, 2.5);
    expect(one.frame.status.is).toBe("late");
    expect(one.of("verdict")).toHaveLength(verdicts);
    expect(one.of("verdict").filter(({ how }) => how === "mistake")).toEqual([]);
    expect(JSON.stringify(one.rules.state)).toBe(before);
    // A pause and its end change nothing.
    one.frame.pause();
    one.frame.resume();
    expect(one.frame.status.is).toBe("late");
    listen(1, 0.3);
    expect(one.frame.status.is).toBe("playing");
    expect(JSON.stringify(one.rules.state)).toBe(before);
  });

  it("blames nobody who plays on while it gives up the try and begins again", () => {
    const one = open({ kind: "reading", song: madeUpSong("[V:RH] C D E F | G A B2 |]"), phrases: [0] }, { plays: () => [] });
    const listen = (seconds: number, behind: number) => {
      for (let i = 0; i < seconds * 10; i++) {
        one.frame.setHeardUntil(one.clock.currentTime - behind);
        one.run(0.1);
      }
    };
    listen(0.1, 0.3);
    one.frame.start();
    // The first one is heard, and the others while the hearing is behind; from the fourth on, it hears again.
    one.parts[0].passage.notes.forEach(({ keys }, i) => {
      listen(1, i > 0 && i < 4 ? 1.5 : 0.1);
      const seconds = one.clock.currentTime;
      for (const what of keys as readonly number[]) one.frame.add({ what, seconds, certainty: 1, source: "microphone" });
      listen(0.4, i > 0 && i < 4 ? 1.5 : 0.1);
    });
    listen(3, 0.1);
    expect(one.statuses).toContain("late");
    expect(one.parts.length).toBe(2);
    const verdicts = one.of("verdict");
    expect(verdicts.length).toBeGreaterThan(1);
    expect(verdicts.filter(({ how }) => how === "mistake")).toEqual([]);
  });

  it("blames nobody who began before the game listened", () => {
    const one = open({ kind: "reading", song: madeUpSong("[V:RH] C D E F | G A B2 |]"), phrases: [0] }, { plays: () => [] });
    one.frame.start();
    for (const { keys } of one.parts[0].passage.notes.slice(3)) {
      for (const what of keys as readonly number[]) one.frame.add({ what, seconds: one.clock.currentTime + 0.1, certainty: 1, source: "microphone" });
      one.run(1);
    }
    expect(one.of("verdict").map(({ how }) => how)).toEqual(["unsure", "unsure", "unsure", "unsure"]);
  });

  it("does not mind a page which stood still for a moment", () => {
    const one = open(CHOICES.reading);
    one.frame.setHeardUntil(0);
    one.frame.start();
    one.frame.setHeardUntil(0.1);
    one.run(0.5);
    // The clock leaps, and what was heard meanwhile is told only after the first picture.
    one.clock.currentTime += 2;
    one.frame.update();
    one.frame.setHeardUntil(one.clock.currentTime - 0.3);
    one.run(0.3);
    expect(one.frame.status.is).toBe("playing");
  });

  it.each(["song", "woodpecker"] as const)("%s: after mistakes the same comes again, and later it asks what to do", (kind) => {
    const one = open(CHOICES[kind], { plays: wrong });
    one.frame.start();
    one.run(600, () => one.frame.status.is === "offer");
    // Whoever claps nothing at all may be away: then it waits for a clap.
    if (kind === "woodpecker" && one.frame.status.is !== "offer") {
      expect(one.parts.at(-1)?.do).toBe("ready");
      return;
    }
    expect(one.frame.status.is).toBe("offer");
    expect(one.of("verdict").some(({ how }) => how === "mistake")).toBe(true);
    expect(one.parts.length).toBeGreaterThan(3);
    const before = one.parts.length;
    one.run(5);
    expect(one.parts.length).toBe(before);
    // For a rhythm, there is no such game.
    one.frame.answer(kind === "song" ? "game" : "again");
    if (kind !== "song") return expect(one.parts.at(-1)?.do).toBe("play");
    expect(one.parts.at(-1)?.do).toBe("find");
    expect(one.parts.at(-1)?.tempo).toBeUndefined();
  });

  it("says how far a wrong key was from the right one", () => {
    const one = open(CHOICES.reading, { plays: (ask, count) => (count === 0 ? [{ what: 65 }] : right(ask)) });
    one.frame.start();
    one.run(3);
    const mistake = one.of("verdict").find(({ how }) => how === "mistake");
    expect(mistake?.distance).toBeDefined();
  });

  it("tells the time of a strike apart from its key, and by the same rules", () => {
    /** The first note always comes in time. `known`: so many notes before it, so that the delay has been learnt. */
    const timeOf = (known: number, played: { what: Played["what"]; late: number }) => {
      const one = open(CHOICES.song, { plays: (ask, count) => (count === known ? [played] : right(ask)) });
      one.frame.start();
      one.run(120, () => one.of("verdict").length > known);
      const { how, time, verdict } = one.of("verdict")[known];
      return [how, verdict.result, time];
    };
    // The first phrase is E D C, and the third one C C C C D D D D.
    expect(timeOf(1, { what: 62, late: 0 })).toEqual(["right", "right", "in time"]);
    expect(timeOf(1, { what: 65, late: 0 })).toEqual(["mistake", "wrong", "in time"]);
    expect(timeOf(1, { what: 62, late: 0.5 })).toEqual(["right", "hesitated", "waited"]);
    // Too early, before we know the delay, may be our fault.
    expect(timeOf(1, { what: 62, late: -0.3 })).toEqual(["unsure", "too early", "unsure"]);
    expect(timeOf(10, { what: 62, late: -0.3 })).toEqual(["mistake", "too early", "too early"]);
    expect(timeOf(11, { what: 64, late: -0.3 })).toEqual(["mistake", "wrong", "too early"]);
  });

  it("a break after the offer is a pause, and then the same goes on", () => {
    const one = open(CHOICES.song, { plays: wrong });
    one.frame.start();
    one.run(600, () => one.frame.status.is === "offer");
    one.frame.answer("break");
    expect(one.frame.status.is).toBe("paused");
    one.frame.resume();
    expect(one.frame.status.is).toBe("playing");
  });

  it("a pause counts nothing, stops what sounds, and the same try comes again", () => {
    for (const choice of [CHOICES.song, CHOICES.woodpecker, CHOICES.ear]) {
      const one = open(choice);
      one.frame.start();
      one.run(1.2);
      const [part] = one.parts;
      const state = JSON.stringify(one.rules.state);
      one.frame.pause();
      expect(one.sounded.every(({ stopped }) => stopped)).toBe(true);
      const heard = one.events.length;
      one.run(30);
      one.frame.add({ what: 61, seconds: one.clock.currentTime, certainty: 1, source: "computer keys" });
      expect(one.events.length).toBe(heard);
      expect(JSON.stringify(one.rules.state)).toBe(state);
      one.frame.resume();
      expect(one.parts.length).toBe(2);
      expect(one.parts[1].passage.notes.map(({ start }) => start)).toEqual(part.passage.notes.map(({ start }) => start));
      one.run(400, () => one.frame.status.is === "done");
      expect(one.frame.status.is).toBe("done");
    }
  });

  it("a pause at the offer comes back to the offer", () => {
    const one = open(CHOICES.song, { plays: wrong });
    one.frame.start();
    one.run(600, () => one.frame.status.is === "offer");
    one.frame.pause();
    one.frame.resume();
    expect(one.frame.status.is).toBe("offer");
  });

  it("goes on from what was kept", () => {
    const one = open(CHOICES.song);
    one.frame.start();
    one.run(400, () => one.parts.at(-1)?.phrase === 1);
    const again = open(CHOICES.song, { state: one.kept.at(-1) });
    again.frame.start();
    expect(again.parts[0].phrase).toBe(1);
  });

  it("the picture never goes past a note which may still be late", () => {
    const one = open(CHOICES.song, { plays: (ask) => right(ask).map((played) => ({ ...played, late: 0.12 })) });
    one.frame.start();
    one.run(20);
    let last = -Infinity;
    for (const { beat, now } of one.moments) {
      if (beat === undefined) last = -Infinity;
      else {
        expect(beat, `at ${now} s`).toBeGreaterThanOrEqual(last - 1e-6);
        last = beat;
      }
    }
  });

  it("the reader comes to each note, in order", () => {
    const one = open(CHOICES.concert);
    one.frame.start();
    one.run(400, () => one.frame.status.is === "done");
    const starts = one.of("at").map(({ note }) => note.start);
    expect(starts).toEqual(one.parts[0].passage.notes.map(({ start }) => start));
  });

  it("whatever the pace of the pictures, the game is told the same", () => {
    const told = [1 / 90, 1 / 60, 1 / 15].map((step) => {
      const one = open(CHOICES.song, { step });
      one.frame.start();
      one.run(400, () => one.frame.status.is === "done");
      return one.of("verdict").map(({ how, note }) => `${how} ${note?.index}`);
    });
    expect(told[1]).toEqual(told[0]);
    expect(told[2]).toEqual(told[0]);
  });

  it("free: a pause keeps it, and it can be finished", () => {
    const one = open({ kind: "free" });
    one.frame.start();
    one.run(1);
    one.frame.add({ what: 60, seconds: one.clock.currentTime, certainty: 1, source: "computer keys" });
    one.run(1);
    expect(one.of("played")).toHaveLength(1);
    one.frame.pause();
    one.frame.resume();
    expect(one.frame.status.is).toBe("playing");
    one.frame.finish();
    one.run(10);
    expect(one.frame.status.is).toBe("done");
  });

  it("only one clap is waited for, if nobody seemed to be there", () => {
    const one = open(CHOICES.clapping, { plays: () => [] });
    one.frame.start();
    one.run(600, () => one.parts.at(-1)?.do === "ready" || one.frame.status.is === "offer");
    expect(one.parts.at(-1)?.do).toBe("ready");
    expect(one.of("verdict").filter(({ how, note }) => how === "mistake" && note === undefined)).toEqual([]);
  });

  it("is closed once, and then does nothing more", () => {
    const one = open(CHOICES.song);
    one.frame.start();
    one.run(3);
    one.frame.stop();
    one.frame.stop();
    expect(one.ended).toBe(1);
    const { length } = one.events;
    one.run(5);
    one.frame.resume();
    expect(one.events.length).toBe(length);
    expect(one.frame.status.is).toBe("stopped");
  });

  it("an adult may skip, also in the pause", () => {
    const one = open({ kind: "song", song: madeUpSong("[V:RH] C D E2 |\n[V:RH] E D C2 |]") });
    one.frame.start();
    one.frame.pause();
    one.frame.skip();
    expect(one.frame.status.is).toBe("paused");
    one.frame.resume();
    expect(one.parts.at(-1)?.phrase).toBe(1);
  });

  it("tells the page of the help which comes in the midst of a try", () => {
    const one = open({ kind: "reading", song: SONG, phrases: [0] }, { plays: () => [] });
    one.frame.start();
    one.run(1);
    const before = one.statuses.length;
    for (let i = 0; i < 4; i++) {
      one.frame.addUnclear(one.clock.currentTime);
      one.run(4);
    }
    expect(one.of("verdict").map(({ how }) => how)).toEqual(["unsure", "unsure", "unsure", "unsure"]);
    expect(one.of("changed").at(-1)?.part.trouble).toBe("unclear");
    expect(one.statuses.slice(before)).toContain("playing");
  });
});
