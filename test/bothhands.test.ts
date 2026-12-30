// What the songs of the worlds 2 to 5 need beyond the first level: docs/GAMES.md, "Songs with both hands".

import { describe, expect, it } from "vitest";
import { planHelp } from "../src/game/helpplan.ts";
import { Decision, TOGETHER_AT_FIRST } from "../src/hearing/decision.ts";
import { Keys } from "../src/input/keys.ts";
import { LOWEST_PLAYED, type Played } from "../src/input/played.ts";
import { Beat } from "../src/judge/beat.ts";
import { LOW_OCTAVE, OCTAVE } from "../src/judge/drawncalls.ts";
import { DrawnNotes, drawPlace } from "../src/judge/drawnnotes.ts";
import { InTime } from "../src/judge/intime.ts";
import { Judge } from "../src/judge/judge.ts";
import { type Passage, passageOf } from "../src/judge/passage.ts";
import { type Change, Repetition } from "../src/judge/repetition.ts";
import { PLAIN_TIME } from "../src/judge/timing.ts";
import type { News } from "../src/judge/try.ts";
import { Waiting } from "../src/judge/waiting.ts";
import { octaveOf, tonesOf } from "../src/level/songparts.ts";
import { type Device, planLayout } from "../src/music/layout.ts";
import { eachHandFirst, isTogether, rhythmOf } from "../src/music/parts.ts";
import { readSong, type Song } from "../src/music/song.ts";
import { songOfKeys, spellingsOf } from "../src/music/songofkeys.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { randomNumbers } from "./sounds.ts";

const songs = await Promise.all(LEVELS.map(({ world, level }) => loadSong(world, level)));
const nameOf = ({ written: { world, level } }: Song) => `${world}-${level}`;
const both = songs.filter(({ written }) => written.hands.length > 1);

const made = (right: string, left: string, more = "") =>
  readSong(
    "made-up.abc",
    `%abc-2.1\nX:501\nT:Made up\nC:Trad.\nO:Nowhere\nB:Nothing\nZ:abc-copyright CC0 1.0\n%%piano-fox:world 5\n%%piano-fox:level 1\n%%piano-fox:slow-tempo 60\nM:4/4\nL:1/4\nQ:1/4=60\n%%score {RH | LH}\nV:RH clef=treble\nV:LH clef=bass\nK:C\n${more}[V:RH] ${right}\n[V:LH] ${left}`,
  );
const strike = (what: number, seconds: number, more: Partial<Played> = {}): Played => ({ what, seconds, certainty: 0.99, source: "microphone", ...more });

/** All news of a try for these strikes; `at` is given the start of the first beat. */
function play(one: InTime | Waiting, struck: (start: number) => Played[]): News[] {
  const news: News[] = [];
  let sounds: Played[] | undefined;
  const judge = new Judge((each) => {
    news.push(each);
    if (each.what === "beat" && each.countIn > 0) sounds ??= struck(each.beat.start);
  });
  judge.begin(one, 0);
  sounds ??= struck(0);
  for (let now = 0; now < 40; now += 0.05) {
    for (const sound of sounds) if (sound.seconds > now - 0.05 && sound.seconds <= now) judge.add(sound);
    judge.setTime(now);
  }
  return news;
}
const resultsOf = (news: readonly News[]) => news.flatMap((one) => (one.what === "verdict" ? [one.verdict.result] : []));

describe("each hand first", () => {
  it("brings a phrase for both hands three times, and leaves the others as they are", () => {
    const song = made("C D E F | G4 |", "C,4 | C,4 |");
    const once = eachHandFirst(song);
    expect(once.phrases.map(({ plays }) => plays).slice(0, 3)).toEqual(["right", "left", undefined]);
    const [right, left, all] = once.phrases.map((phrase) => passageOf(once, [phrase]).notes.map(({ keys }) => keys));
    expect(right).toEqual([[60], [62], [64], [65], [67]]);
    expect(left).toEqual([[48], [48]]);
    expect(all[0]).toEqual([48, 60]);
  });

  it("changes nothing where the hands take turns", () => {
    for (const song of songs.filter(({ written }) => written.world <= 3)) expect(eachHandFirst(song).phrases, nameOf(song)).toEqual(song.phrases);
  });

  it("asks in both together for exactly what each hand has played alone", () => {
    for (const song of both) {
      const { phrases } = eachHandFirst(song);
      phrases.forEach((phrase, i) => {
        if (phrase.plays !== "right") return;
        const [right, left, all] = [0, 1, 2].map((n) => passageOf(song, [phrases[i + n]]).notes.flatMap(({ keys, start }) => (keys as readonly number[]).map((key) => `${start} ${key}`)));
        expect(new Set([...right, ...left]), nameOf(song)).toEqual(new Set(all));
        expect(isTogether(phrases[i + 2])).toBe(true);
      });
    }
  });

  it("can be won in the rules: first the right hand, then the left one, then both", () => {
    const song = eachHandFirst(made("C D E F |", "C,2 G,2 |"));
    const repetition = new Repetition(song);
    const asked: string[] = [];
    for (let i = 0; i < 3; i++) {
      const passage = passageOf(song, [song.phrases[repetition.step.phrase]]);
      asked.push(passage.notes.map(({ keys }) => (keys as number[]).join("+")).join(" "));
      const news = play(repetition.newTry(PLAIN_TIME) as InTime, (start) => passage.notes.flatMap(({ keys, start: at }) => (keys as readonly number[]).map((key) => strike(key, start + at))));
      const changes = news.map((one) => repetition.hear(one)).filter((change): change is Change => change !== undefined);
      expect(changes.at(-1)).toBe(i < 2 ? "phrase won" : "all won");
    }
    expect(asked).toEqual(["60 62 64 65", "48 55", "48+60 62 55+64 65"]);
  });
});

describe("the rhythm of both hands", () => {
  it("is that of the right hand, and that of the left one where the right one rests", () => {
    const rhythm = rhythmOf(made("C C2 C | z4 |", "C,4 | C, C, C,2 |"));
    expect(rhythm.phrases[0].notes.map(({ start, length, hand }) => [start, length, hand])).toEqual([[0, 1, "right"], [1, 2, "right"], [3, 1, "right"], [4, 1, "right"], [5, 1, "right"], [6, 2, "right"]]);
    expect(rhythm.written.hands).toEqual([{ hand: "right", clef: "treble" }]);
  });

  it("asks for no two claps at once, and for no empty phrase, in any song", () => {
    for (const song of songs) {
      const rhythm = rhythmOf(song);
      for (const phrase of rhythm.phrases) {
        const { notes: claps } = passageOf(rhythm, [phrase], "claps");
        expect(claps.length, nameOf(song)).toBeGreaterThan(0);
        claps.slice(1).forEach(({ start }, i) => expect(start - claps[i].start, nameOf(song)).toBeGreaterThan(0.2));
      }
    }
  });
});

describe("several keys at once", () => {
  const results = (keys: number[], struck: readonly [number, number][], more = {}) => {
    const found: string[] = [];
    const decision = new Decision(({ result }) => found.push(result));
    decision.ask({ keys, since: 1, ...more });
    for (const [key, seconds] of struck) decision.addPlayed(strike(key, seconds));
    decision.setComplete(3.5);
    return found;
  };

  it("does not take the next quick note for a wrong key of a chord", () => {
    const struck: [number, number][] = [[48, 2], [64, 2.01], [62, 2.14]];
    expect(results([48, 64], struck)).toEqual(["wrong"]);
    expect(results([48, 64], struck, { next: [62] })).toEqual(["right"]);
    // Alone, it tells that the chord was left out.
    expect(results([48, 64], [[62, 2]], { next: [62] })).toEqual(["wrong"]);
    // And another one still is wrong.
    expect(results([48, 64], [...struck.slice(0, 2), [65, 2.14]], { next: [62] })).toEqual(["wrong"]);
  });

  it("gives more time at the start of world 4", async () => {
    const late: [number, number][] = [[48, 2], [64, 2.2]];
    expect(results([48, 64], late)).toEqual(["not sure"]);
    expect(results([48, 64], late, { together: TOGETHER_AT_FIRST })).toEqual(["right"]);
    const togetherOf = async (world: number, level: number) => {
      const song = await loadSong(world, level);
      return passageOf(song, song.phrases).together;
    };
    expect(await togetherOf(4, 1)).toBe(TOGETHER_AT_FIRST);
    expect([await togetherOf(4, 4), await togetherOf(3, 1), await togetherOf(5, 1)]).toEqual([undefined, undefined, undefined]);
  });

  it("knows for certain that a key is missing which cannot be missed", () => {
    const song = made("C2 E2 |", "C,2 C,2 |");
    const passage = passageOf(song, song.phrases);
    const only = (source: Played["source"]) => resultsOf(play(new InTime(passage, { tempo: 60 }), (start) => [strike(60, start, { source })]));
    expect(only("midi")[0]).toBe("missing");
    expect(only("microphone")[0]).toBe("not sure");
  });

  it("does not lose a quick note after a chord of which it heard only a part", () => {
    const song = made("C/4 E/4 z/ z3 |", "C,/4 z/4 z/ z3 |");
    const passage = passageOf(song, song.phrases);
    const goesOn = { tempo: 44, stopsAt: () => false };
    // The left hand was not heard, and the next note comes a little early.
    expect(resultsOf(play(new InTime(passage, goesOn), (start) => [strike(60, start + 0.03), strike(64, start + 0.3)]))).toEqual(["not sure", "right"]);
  });

  it("is right without a beat once each key was clearly heard, but not for one hand alone", () => {
    const passage: Passage = passageOf(made("C4 |", "C,4 |"), made("C4 |", "C,4 |").phrases);
    const heard = (keys: number[], source: Played["source"] = "microphone") => resultsOf(play(new Waiting(passage), () => keys.map((key, i) => strike(key, 1 + 4 * i, { source }))));
    expect(heard([60, 48])).toEqual(["not sure", "right"]);
    expect(heard([60, 60, 60])).not.toContain("right");
    // A digital piano misses nothing, so there the keys have to come together.
    expect(heard([60, 48], "midi")).not.toContain("right");
    // A wrong key begins it anew.
    expect(heard([60, 65, 48])).not.toContain("right");
  });
});

describe("the tones to read and to hear", () => {
  it("writes the black keys as in the song, with its signature", async () => {
    const song = await loadSong(5, 6);
    const keys = [...new Set(song.phrases.flatMap(({ notes }) => notes.map(({ key }) => key)))].sort((a, b) => a - b);
    for (const key of keys) {
      const { phrases } = songOfKeys([key, key, key, key], { hand: key < 60 ? "left" : "right", spellings: spellingsOf(song), sharps: song.written.sharps });
      expect(phrases[0].notes[0].key).toBe(key);
    }
    // The same letter in another octave of the bar has its own sign.
    const octaves = songOfKeys([56, 67, 56, 67], { hand: "right", spellings: new Map([[56, { letter: "G", octave: 3 }]]) });
    expect(octaves.phrases[0].notes.map(({ key }) => key)).toEqual([56, 67, 56, 67]);
  });

  it("lets the hands take turns, each on its own staff and with its own tones", () => {
    for (const song of both) {
      const { hands, ...options } = tonesOf(song);
      const drawn = new DrawnNotes({ ...options, hands, random: randomNumbers(3) });
      const { hand } = drawn.song.written.hands[0];
      expect(hand, nameOf(song)).toBe("right");
      for (const { key } of drawn.song.phrases[0].notes) expect(hands![0].tones, nameOf(song)).toContain(key);
    }
  });

  it("keeps the hand at its place in a phrase", () => {
    const tones = [48, 50, 52, 53, 55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72];
    for (let seed = 1; seed < 30; seed++) {
      const place = drawPlace(tones, tones.map(() => 0), randomNumbers(seed)).map((i) => tones[i]);
      expect(Math.max(...place) - Math.min(...place)).toBeLessThanOrEqual(12);
      expect(place.length).toBeGreaterThanOrEqual(4);
    }
  });

  it("calls in the octave of the hand", () => {
    const octave = (name: string) => octaveOf(songs.find((song) => nameOf(song) === name)!);
    expect([octave("1-1"), octave("2-1"), octave("3-1"), octave("3-2")]).toEqual([OCTAVE, LOW_OCTAVE, OCTAVE, LOW_OCTAVE]);
  });
});

describe("the beat and the keys", () => {
  it("follows the tempos of a song", () => {
    const beat = new Beat(10, 60, [{ beat: 4, perMinute: 120 }]);
    expect([beat.secondsAt(-1), beat.secondsAt(4), beat.secondsAt(6)]).toEqual([9, 14, 15]);
    for (const at of [-2, 0, 3.5, 4, 9]) expect(beat.beatAt(beat.secondsAt(at))).toBeCloseTo(at);
  });

  it("moves the keys of the computer to where the song is", () => {
    const keys = new Keys((ms) => ms, { onPlayed() {}, onChange() {} });
    keys.reach([60, 64, 67]);
    expect(keys.leftmost).toBe(60);
    keys.reach([48, 50, 52, 53, 55]);
    expect(keys.leftmost).toBe(48);
    keys.reach([40, 43, 45]);
    expect(keys.leftmost).toBe(36);
  });

  it("has every key of every song among those which we can hear", () => {
    const all = songs.flatMap(({ phrases }) => phrases.flatMap(({ notes }) => notes.map(({ key }) => key)));
    expect(Math.min(...all)).toBeGreaterThanOrEqual(LOWEST_PLAYED);
  });

  it("gives wide keys on the screen the place of the hands", () => {
    const wide = planHelp({ width: 854, height: 385, ground: 60, keys: { whites: 25, tapped: true }, piano: false, hands: true });
    expect(wide.keys!.width).toBeGreaterThan(800);
    expect(wide.hands).toBeUndefined();
    const usual = planHelp({ width: 1280, height: 800, ground: 160, keys: { whites: 5, tapped: true }, piano: false, hands: true });
    expect(usual.hands).toBeDefined();
  });
});

describe("the notes on the screen", () => {
  const sizeOf = (song: Song, device: Device, width: number, height: number, phrases: number[]) => planLayout(song, { phrases, fingers: true, device, width, height });

  it("are never too large on a computer and a tablet", () => {
    for (const song of songs) {
      const all = song.phrases.map((_, i) => i);
      for (const [device, width, height] of [["wide", 1280, 620], ["wide", 1180, 640]] as const) {
        const { tooLarge, ahead, lineDistance } = sizeOf(song, device, width, height, all);
        expect([tooLarge, ahead, lineDistance >= 12], `${nameOf(song)} on a ${device}`).toEqual([false, true, true]);
      }
    }
  });

  it("get smaller than 12 pixels rather than being cut off", async () => {
    const { tooLarge, lineDistance } = sizeOf(await loadSong(5, 10), "phone", 810, 230, [2]);
    expect(tooLarge).toBe(true);
    expect(lineDistance).toBeGreaterThanOrEqual(9);
    expect(lineDistance).toBeLessThan(12);
  });
});

