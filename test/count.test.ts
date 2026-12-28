import { describe, expect, it } from "vitest";
import { Count } from "../src/judge/count.ts";
import { InTime } from "../src/judge/intime.ts";
import { Echo } from "../src/judge/echo.ts";
import { halvesOf, type Passage, passageOf } from "../src/judge/passage.ts";
import { Repetition } from "../src/judge/repetition.ts";
import { PLAIN_TIME } from "../src/judge/timing.ts";
import type { News, Try } from "../src/judge/try.ts";
import { readSong } from "../src/music/song.ts";
import { loadSong } from "../src/music/songs.ts";

const made = (music: string, meter = "4/4", tempo = "1/4=108", slow = 80) =>
  readSong(
    "made-up.abc",
    `%abc-2.1\nX:101\nT:Made up\nC:Trad.\nO:Nowhere\nB:Nothing\nZ:abc-copyright CC0 1.0\n%%piano-fox:world 1\n%%piano-fox:level 1\n%%piano-fox:slow-tempo ${slow}\nM:${meter}\nL:1/8\nQ:${tempo}\nV:RH clef=treble\nK:C\n${music}`,
  );
const passageIn = (...of: Parameters<typeof made>) => {
  const song = made(...of);
  return passageOf(song, song.phrases);
};

/** The first news of a try. */
function firstOf(one: Try): News {
  const news: News[] = [];
  one.start(0, (item) => news.push(item));
  return news[0];
}
/** What is said in the count-in, then from the first note on. */
function counted(passage: Passage, tempo: number): string {
  const news = firstOf(new InTime(passage, { tempo }));
  if (news.what !== "beat") throw new Error(news.what);
  const say = (from: number, to: number) => news.count.ticks(from, to).map(({ says }) => says).join(" ");
  return `${say(news.from, 0)} | ${say(0, passage.length)}`;
}

describe("what one counts", () => {
  it("is the beats, and below 80 a minute also the eighths, in the count-in as well", () => {
    const passage = passageIn("[V:RH] E4 D4 |]");
    expect(counted(passage, 80)).toBe("1 2 3 4 | 1 2 3 4");
    expect(counted(passage, 79)).toBe("1 and 2 and 3 and 4 and | 1 and 2 and 3 and 4 and");
  });

  it("fits to other meters", () => {
    expect(counted(passageIn("[V:RH] E4 D2 |]", "3/4"), 60)).toBe("1 and 2 and 3 and | 1 and 2 and 3 and");
    const six = passageIn("[V:RH] E3 D2 C |]", "6/8", "3/8=90", 60);
    expect(counted(six, 90)).toBe("1 2 | 1 2");
    expect(counted(six, 60)).toBe("1 2 3 4 5 6 | 1 2 3 4 5 6");
  });

  it("fits to an upbeat, also one of an eighth", () => {
    expect(counted(passageIn("[V:RH] E2 | D4 C2 |]", "3/4"), 60)).toBe("1 and 2 and | 3 and 1 and 2 and 3 and");
    expect(counted(passageIn("[V:RH] E | D4 C3 |]"), 100)).toBe("1 2 3 4 | 1 2 3 4");
    expect(counted(passageIn("[V:RH] E | D4 C3 |]"), 60)).toBe("1 and 2 and 3 and 4 | and 1 and 2 and 3 and 4");
    const six = passageIn("[V:RH] E | D3 C2 |]", "6/8", "3/8=90", 60);
    expect(counted(six, 60)).toBe("1 2 3 4 5 6 1 2 3 4 5 | 6 1 2 3 4 5");
  });

  it("falls on the eighths which are written, and knows the first of the bar", () => {
    for (const passage of [passageIn("[V:RH] E D C2 D E C2 |]"), passageIn("[V:RH] E D C D2 E |]", "6/8", "3/8=90", 60)]) {
      const ticks = new Count(passage, 60).ticks(0, passage.length);
      for (const { start } of passage.notes) expect(ticks.some(({ beat }) => Math.abs(beat - start) < 1e-6)).toBe(true);
    }
    const kinds = new Count({ beatsPerBar: 2, upbeat: 0 }, 60).ticks(-1, 1).map(({ kind }) => kind);
    expect(kinds).toEqual(["beat", "between", "bar", "between"]);
  });

  it("goes on in the second half of a phrase, wherever it is cut", () => {
    for (const [meter, tempo, music] of [["4/4", "1/4=108", "[V:RH] E D C D E2 D C |]"], ["6/8", "3/8=90", "[V:RH] E D C D E C |]"]] as const) {
      const whole = passageIn(music, meter, tempo, 60);
      const [first, second] = halvesOf(whole)!;
      const says = (passage: Passage) => new Count(passage, 50).ticks(0, passage.length).map((tick) => tick.says);
      expect([...says(first), ...says(second)]).toEqual(says(whole));
    }
  });

  it("gives no tick twice when asked for piece by piece", () => {
    const count = new Count({ beatsPerBar: 2, upbeat: 1 / 3, partsPerBeat: 3 }, 60);
    const all = count.ticks(-3, 9);
    const pieces = Array.from({ length: 36 }, (_, i) => count.ticks(-3 + i / 3, -3 + (i + 1) / 3)).flat();
    expect(pieces).toEqual(all);
    expect(all).toHaveLength(36);
  });

  it("changes when the help makes it slower, and back again", async () => {
    const hotCrossBuns = await loadSong(1, 1);
    const parts = (mistakes: number, stage: string) => {
      const repetition = new Repetition(hotCrossBuns, { state: { mistakes, stage } });
      const news = firstOf(repetition.newTry(PLAIN_TIME)!);
      return news.what === "beat" || news.what === "play" ? news.count.parts : undefined;
    };
    expect([parts(0, "as written"), parts(2, "slower"), parts(3, "slowest"), parts(5, "fox first"), parts(3, "as written")]).toEqual([1, 2, 2, 2, 1]);
  });

  it("is told for what sounds first, too", () => {
    const passage = passageIn("[V:RH] E4 D4 |]");
    const news = firstOf(new Echo({ sounds: passage, answer: passage, tempo: 60, answered: "in time" }));
    expect(news.what === "play" && news.count.parts).toBe(2);
  });
});
