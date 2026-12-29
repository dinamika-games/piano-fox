// The help and the corner with the tone heard last, without a browser. On the page, `tools/game/help.mjs` looks at them.

import { describe, expect, it } from "vitest";
import { GAP, HELP_WISHES, LEAST_TAPPED, planHelp } from "../src/game/helpplan.ts";
import { fingersOf, handsShown, helpFor, keysOf, keysShown } from "../src/game/helpsteps.ts";
import { LastHeard } from "../src/game/lastheard.ts";
import { groupsAround, HIGHEST_KEY, isBlack, layKeys, LOWEST_KEY } from "../src/game/pianokeys.ts";
import { planStage } from "../src/game/stageplan.ts";
import type { Played } from "../src/input/played.ts";
import { passageOf } from "../src/judge/passage.ts";
import { planLayout } from "../src/music/layout.ts";
import { LEVELS, loadSong } from "../src/music/songs.ts";
import { SONGS, TWO_HANDS } from "./game.ts";

const real = await Promise.all(LEVELS.map(({ world, level }) => loadSong(world, level)));

describe("the keys of a piano", () => {
  it("are 52 white and 36 black ones, and each black one lies between two white ones", () => {
    const { keys, whites } = layKeys(LOWEST_KEY, HIGHEST_KEY);
    expect([keys.length, whites]).toEqual([88, 52]);
    for (const { black, left, width } of keys) if (black) expect(left + width / 2).toBeCloseTo(Math.round(left + width / 2), 9);
  });

  it.each([[[60]], [[60, 62, 64]], [[60, 67]], [[66]], [[43, 72]], [[21, 23]], [[106, 108]]])("around %j: whole groups of black keys, and more than an octave", (asked) => {
    const { from, to } = groupsAround(asked);
    expect(from).toBeLessThanOrEqual(Math.min(...asked));
    expect(to).toBeGreaterThanOrEqual(Math.max(...asked));
    expect(isBlack(from) || isBlack(to)).toBe(false);
    if (from > LOWEST_KEY && to < HIGHEST_KEY) expect(to - from).toBeGreaterThanOrEqual(12);
  });
});

describe("where the help stands", () => {
  const SIZES = { computer: [1256, 800], tablet: [1156, 820], "tablet, upright": [796, 1180], phone: [830, 385], "phone with bars": [786, 330], "phone, upright": [361, 760] };
  const cases = Object.entries(SIZES).flatMap(([name, [width, height]]) => [40, 60, 96, 160, 200].flatMap((ground) => [true, false].map((tapped) => ({ name, width, height, ground, tapped }))));

  it.each(cases)("$name, ground $ground, tapped $tapped: on the screen, and nothing on anything else", ({ width, height, ground, tapped }) => {
    for (const whites of [3, 8, 15, 28]) {
      const { keys, piano, hands, height: tall } = planHelp({ width, height, ground, keys: { whites, tapped }, piano: true, hands: true });
      const all = [keys, piano, hands?.left, hands?.right].flatMap((box) => (box === undefined ? [] : [box]));
      for (const box of all) {
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width + 1e-6);
        expect(box.y + box.height).toBeLessThanOrEqual(height + 1e-6);
        // Only keys for a finger may be higher than the ground: there, the stage makes room (`least`).
        if (!tapped) expect(box.y).toBeGreaterThanOrEqual(height - ground - 1e-6);
      }
      all.forEach((a, i) => all.slice(i + 1).forEach((b) => {
        expect(a.x >= b.x + b.width || b.x >= a.x + a.width || a.y >= b.y + b.height || b.y >= a.y + a.height).toBe(true);
      }));
      if (tapped) expect(keys!.height).toBeGreaterThanOrEqual(LEAST_TAPPED);
      if (keys !== undefined && piano !== undefined) {
        expect(keys.y - piano.y - piano.height).toBeCloseTo(GAP, 6);
        expect(tall).toBeCloseTo(height - piano.y, 6);
      }
    }
  });

  it("shows no hands which are too small to see a finger", () => {
    expect(planHelp({ width: 830, height: 385, ground: 60, piano: false, hands: true }).hands).toBeUndefined();
    expect(planHelp({ width: 1256, height: 800, ground: 160, piano: false, hands: true }).hands).toBeDefined();
  });

  it("gets more ground only if the notes stay the same", () => {
    let more = 0;
    for (const song of [SONGS["Hot Cross Buns"], SONGS["in 6/8"], TWO_HANDS]) for (const [width, height] of Object.values(SIZES)) for (const whole of [false, true]) {
      const options = { song, phrases: song.phrases.map((_, i) => i), phrase: 0, whole, fingers: true, upright: true };
      const usual = planStage(width, height, options);
      const plan = planStage(width, height, { ...options, wishes: HELP_WISHES });
      const layoutOf = ({ shown, device, music }: typeof plan) => {
        const { lineDistance, lines, ahead, fingers, tooLarge } = planLayout(song, { phrases: shown, fingers: true, device, ...music });
        return { lineDistance, lines: lines.length, ahead, fingers, tooLarge };
      };
      expect(plan.ground).toBeGreaterThanOrEqual(usual.ground);
      expect(layoutOf(plan)).toEqual(layoutOf(usual));
      if (plan.ground > usual.ground) more++;
    }
    // Else nothing would be tested.
    expect(more).toBeGreaterThan(0);
  }, 60000);
});

describe("how much help is shown", () => {
  it("first the next key, then only the keys of the phrase, then none", () => {
    expect(keysShown({ do: "play", showKeys: true, soundsFirst: true })).toBe("next");
    expect(keysShown({ do: "play", showKeys: true, soundsFirst: false })).toBe("all");
    expect(keysShown({ do: "play", showKeys: false, soundsFirst: false })).toBe("none");
    expect(keysShown({ do: "find", showKeys: true, soundsFirst: false })).toBe("next");
    expect(keysShown({ do: "hear", showKeys: true, soundsFirst: true })).toBe("none");
  });

  it("the hands fade out from phrase to phrase, and come back with the keys", () => {
    const at = (phrase: number, showKeys = false, isConcert = false) => handsShown({ do: "play", phrase, showKeys }, 6, isConcert);
    expect([0, 1, 2, 3, 4, 5].map((phrase) => at(phrase))).toEqual(["clear", "clear", "pale", "pale", "gone", "gone"]);
    expect(at(5, true)).toBe("clear");
    expect(at(0, false, true)).toBe("gone");
  });

  it("only where keys are played, and hands only for a song with fingers", () => {
    const song = SONGS["Hot Cross Buns"];
    expect(helpFor("song", song, true)).toEqual({ piano: true, hands: true });
    expect(helpFor("song", song, false)).toEqual({ piano: true, hands: false });
    expect(helpFor("reading", undefined, true)).toEqual({ piano: true, hands: false });
    expect(helpFor("ear", undefined, true)).toEqual({ piano: false, hands: false });
  });

  it("each hand gets its own fingers from the song, also for a chord", () => {
    for (const song of [...Object.values(SONGS), TWO_HANDS, ...real]) {
      for (const phrase of song.phrases) {
        const { notes } = passageOf(song, [phrase]);
        for (const note of notes) {
          const { left, right, keys } = fingersOf(note);
          expect(left.length + right.length).toBe(note.notes.filter(({ finger }) => finger !== undefined).length);
          expect(keys.map(({ key }) => key)).toEqual(note.keys);
        }
        const all = keysOf(notes);
        expect(all).toEqual([...new Set(all)].sort((a, b) => a - b));
      }
    }
  });
});

describe("the tone heard last", () => {
  const played = (what: number | "clap", seconds: number, certainty = 1): Played => ({ what, seconds, certainty, source: "microphone" }) as Played;

  it("waits, shows the key, and says when nobody listens", () => {
    const last = new LastHeard();
    expect(last.shownAt(0, true)).toEqual({ is: "listening" });
    last.add(played(62, 1), 1.1);
    expect(last.shownAt(1.1, true)).toEqual({ is: "keys", keys: [62] });
    expect(last.shownAt(1.2, false)).toEqual({ is: "not listening" });
    expect(last.shownAt(1.3, true)).toEqual({ is: "keys", keys: [62] });
  });

  it("shows keys struck together from the lowest on, and tells of the same key again", () => {
    const last = new LastHeard();
    last.add(played(67, 1), 1.1);
    last.add(played(60, 1.02), 1.1);
    expect(last.shownAt(1.1, true)).toEqual({ is: "keys", keys: [60, 67] });
    const before = last.number;
    last.add(played(60, 2), 2.1);
    expect(last.shownAt(2.1, true)).toEqual({ is: "keys", keys: [60] });
    expect(last.number).toBe(before + 1);
  });

  it("calls a sound which is not clear a sound, never a key, and only if no clear key comes with it", () => {
    const last = new LastHeard();
    last.add(played(62, 1, 0.4), 1.1);
    expect(last.shownAt(1.2, true)).toEqual({ is: "listening" });
    expect(last.shownAt(1.8, true)).toEqual({ is: "a sound" });
    last.add(played(62, 3, 0.4), 3.1);
    last.add(played(64, 3.02), 3.2);
    expect(last.shownAt(4, true)).toEqual({ is: "keys", keys: [64] });
  });

  it("does not contradict the rules, which know what was asked for", () => {
    const last = new LastHeard();
    last.add(played(62, 1, 0.5), 1.1);
    last.accept([62], 1);
    expect(last.shownAt(2, true)).toEqual({ is: "keys", keys: [62] });
    last.add(played(64, 3), 3.1);
    last.accept([62], 1);
    expect(last.shownAt(3.2, true)).toEqual({ is: "keys", keys: [64] });
  });
});
