// The fox speaks while the robot of `robot.ts` plays: at each occasion at which a game may say something, another phrase, and none ever rests. So
// it speaks far more than on the page. Real are the speaker and the lengths of the files. It tells whenever a phrase is cut, or something begins over it.

import { readFileSync } from "node:fs";
import type { Voice } from "../src/game/frame.ts";
import type { Game } from "../src/game/game.ts";
import type { Air } from "../src/sound/air.ts";
import { SENTENCES } from "../src/voice/sentences.ts";
import { Memory, type Mouth, Speaker } from "../src/voice/speaker.ts";
import { pick, type Random } from "./children.ts";

const INDEX = JSON.parse(readFileSync(new URL("../public/voice/en/index.json", import.meta.url), "utf8")) as { sentences: Record<string, { seconds: number }> };

export class Talker {
  /** So many phrases were begun, and so many of them the pause or leaving has cut. */
  said = 0;
  hushed = 0;
  /** The robot pauses or leaves just now: only then the fox may be cut. */
  mayStop = false;
  readonly voice: Voice;
  readonly game: Game;

  constructor(random: Random, clock: { readonly currentTime: number }, air: Air, bad: (text: string) => void) {
    let shown = "";
    const now = () => clock.currentTime;
    const memory = new Memory(now);
    const mouth: Mouth = {
      now,
      lengthOf: (file) => INDEX.sentences[file].seconds,
      play: (file) => {
        if ((memory.spoken?.left ?? 0) > 0) bad(`"${file}" begins over another phrase`);
        this.said++;
        const start = now();
        let end = start + INDEX.sentences[file].seconds;
        return {
          start,
          get end() {
            return end;
          },
          get left() {
            return end - now();
          },
          stop: () => {
            if (now() >= end) return;
            end = now();
            this.hushed++;
            if (!this.mayStop) bad(`"${file}" was cut after ${(end - start).toFixed(2)} s`);
          },
        };
      },
    };
    const speaker = new Speaker({ mouth, memory, isOn: () => true, rests: 0, waits: 1, onSpeak: (spoken) => air.addVoice(spoken) });
    this.voice = {
      get isBusy() {
        return speaker.isBusy;
      },
      speak: (until) => speaker.follow(shown, until),
      again: (until) => void speaker.again(shown, until),
      stop: () => speaker.stop(),
    };
    const say = () => (shown = pick(random, SENTENCES).text);
    const goesOn = (what: string) => {
      if ((memory.spoken?.left ?? 0) > 0) bad(`${what} begins ${memory.spoken!.left.toFixed(2)} s before the end of a phrase`);
    };
    this.game = {
      begin() {
        goesOn("the next try");
        say();
      },
      hear(event) {
        if (event.what === "sounds") goesOn("the music");
        if (event.what === "beat" && event.countIn > 0) {
          goesOn("the count-in");
          say();
        }
        if (event.what === "verdict") say();
      },
      over() {
        say();
      },
    };
  }
}
