// How late the game hears itself, from its own ticks, and what must not be taken for them.

import { describe, expect, it } from "vitest";
import { InTime } from "../src/judge/intime.ts";
import { Judge } from "../src/judge/judge.ts";
import { passageOfKeys } from "../src/judge/passage.ts";
import { Timekeeper } from "../src/judge/timekeeper.ts";
import type { NoteVerdict } from "../src/judge/try.ts";
import { RoundTrip } from "../src/sound/roundtrip.ts";
import { randomNumbers } from "./sounds.ts";

/** Four beats of count-in, and then the child strikes at each of the next `beats`, by so much late, or early if below 0. */
function learned(tempo: number, { child, echo, beats = 8 }: { child?: number; echo?: number; beats?: number }): number | undefined {
  const trip = new RoundTrip();
  const random = randomNumbers(3);
  const waver = () => 0.01 * (random() - 0.5);
  const beat = 60 / tempo;
  const events: { at: number; run(): void }[] = [];
  for (let i = 0; i < 4 + beats; i++) {
    const tick = 1 + i * beat;
    events.push({ at: tick - 0.05, run: () => trip.addTick(tick) });
    if (echo !== undefined) events.push({ at: tick + echo + 0.06, run: () => trip.addOnset(tick + echo) });
    if (child !== undefined && i >= 4) events.push({ at: tick + child + 0.06, run: () => trip.addOnset(tick + child + waver()) });
  }
  events.sort((a, b) => a.at - b.at);
  for (let now = 0; now < 1 + (5 + beats) * beat; now += 0.03) {
    while (events.length > 0 && events[0].at <= now) events.shift()!.run();
    trip.update(now);
  }
  return trip.seconds;
}

describe("the delay of the device, from its own ticks", () => {
  it("is found, with a child who plays along or without", () => {
    for (const tempo of [60, 80, 108]) for (const echo of [0.04, 0.1, 0.3]) for (const child of [undefined, -0.05, 0.02]) {
      expect(learned(tempo, { child, echo })).toBeCloseTo(echo, 1);
    }
  });

  it("is not taken from a child who strikes just before each tick, when nobody hears the ticks, as with headphones", () => {
    for (const tempo of [80, 90, 108, 120]) for (const child of [-0.12, -0.09, -0.06, -0.03]) {
      expect([tempo, child, learned(tempo, { child })]).toEqual([tempo, child, undefined]);
    }
  });

  it("so that its next right tone is not called wrong", () => {
    const tempo = 80;
    const keeper = new Timekeeper();
    const microphone = learned(tempo, { child: -0.06 });
    if (microphone !== undefined) keeper.setDevice({ microphone, output: 0.1 });
    const verdicts: NoteVerdict[] = [];
    const judge = new Judge((news) => {
      if (news.what === "verdict") verdicts.push(news.verdict);
    });
    judge.begin(new InTime(passageOfKeys(64, 62, 60), { tempo, time: keeper.rule(), waits: true }), 0);
    const first = (4 * 60) / tempo;
    [64, 62, 60].forEach((what, i) => judge.add({ what, seconds: first + (i * 60) / tempo - 0.06, certainty: 0.99, source: "microphone" }));
    judge.setTime(20);
    expect(verdicts.map(({ result }) => result)).toEqual(["right", "right", "right"]);
  });
});
