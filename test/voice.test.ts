// The voice of the fox (docs/VOICE.md): which files there have to be, when it speaks, and what the game hears meanwhile.

import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Frame, type Voice } from "../src/game/frame.ts";
import type { GameEvent } from "../src/game/game.ts";
import { type RulesChoice, rulesOf } from "../src/game/rules.ts";
import { wrongToneText } from "../src/games/wrongtone.ts";
import { ClapFinder, playedOf } from "../src/hearing/clapfinder.ts";
import { isOnlyVoice, type Span } from "../src/hearing/deaf.ts";
import { passageOfKeys } from "../src/judge/passage.ts";
import { Timekeeper } from "../src/judge/timekeeper.ts";
import { Air, RINGS } from "../src/sound/air.ts";
import { CONCERT_TEXTS, GAME_TEXTS, HELLO_TEXTS, HELP_TEXTS, HIDE_TEXTS, HURDLES_TEXTS, LEVEL_TEXTS, LISTEN_TEXTS, RUN_TEXTS, STONES_TEXTS, TROUBLE_OFFER_TEXTS, TROUBLE_TEXTS } from "../src/texts.ts";
import { filesFor, filesForGame, filesOf, SENTENCES } from "../src/voice/sentences.ts";
import { isVoiceOn, setVoiceOn } from "../src/voice/setting.ts";
import { Memory, type Mouth, Speaker, type Spoken } from "../src/voice/speaker.ts";
import { pointerIn } from "../tools/recordings/rules.mjs";
import { SONGS } from "./game.ts";

const FOLDER = new URL("../public/voice/en/", import.meta.url);
const INDEX = JSON.parse(readFileSync(new URL("index.json", FOLDER), "utf8")) as { voice: string; sentences: Record<string, { text: string; seconds: number; sha256: string }> };

describe("the files of the voice", () => {
  // If one of these fails: `npm run voice`, see docs/VOICE.md.
  it("are there for all texts as they are now, and no others", () => {
    expect(Object.fromEntries(Object.entries(INDEX.sentences).map(([name, { text }]) => [name, text]))).toEqual(Object.fromEntries(SENTENCES.map(({ name, text }) => [name, text])));
    expect(readdirSync(FOLDER).sort()).toEqual([...SENTENCES.map(({ name }) => `${name}.mp3`), "index.json"].sort());
  });

  it("are those which were made from these texts", () => {
    for (const [name, { sha256 }] of Object.entries(INDEX.sentences)) {
      const bytes = readFileSync(new URL(`${name}.mp3`, FOLDER));
      // In CI, there are only the pointers of Git LFS.
      expect(pointerIn(bytes) ?? createHash("sha256").update(bytes).digest("hex"), name).toBe(sha256);
    }
  });

  it("have short names which every server and disk can tell apart", () => {
    const names = SENTENCES.map(({ name }) => name);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^[a-z0-9.-]{3,50}$/);
  });

  it("are not too long for a child", () => {
    for (const [name, { seconds }] of Object.entries(INDEX.sentences)) expect(seconds, name).toBeLessThan(8.5);
  });
});

type Texts = string | readonly Texts[] | { readonly [name: string]: Texts };
const all = (texts: Texts): string[] => (typeof texts === "string" ? [texts] : Object.values(texts).flatMap(all));

describe("what the fox can say", () => {
  const { again: _label, ...hide } = HIDE_TEXTS;
  it.each(Object.entries({
    level: LEVEL_TEXTS.says, hello: HELLO_TEXTS.says, stones: STONES_TEXTS, hurdles: HURDLES_TEXTS, run: RUN_TEXTS, listen: LISTEN_TEXTS, concert: CONCERT_TEXTS, hide, trouble: TROUBLE_TEXTS,
    help: [HELP_TEXTS.showKeys, HELP_TEXTS.showButton, HELP_TEXTS.title], cards: [GAME_TEXTS.offer, GAME_TEXTS.late, GAME_TEXTS.ready, GAME_TEXTS.readyByKey, GAME_TEXTS.noPiano, GAME_TEXTS.turn, GAME_TEXTS.asksAgain, GAME_TEXTS.done],
  }) as [string, Texts][])("is all of %s", (_, texts) => {
    for (const text of all(texts).filter((text) => text !== "")) expect(filesOf(text), text).toBeDefined();
  });

  it("is two sentences one after the other, as after a mistake", () => {
    expect(filesOf(`${HURDLES_TEXTS.mistakes.missing} ${HURDLES_TEXTS.again}`)).toEqual(["hurdles.mistakes.missing", "hurdles.again"]);
    expect(filesOf(`${TROUBLE_OFFER_TEXTS.title} ${TROUBLE_TEXTS.talking}`)).toHaveLength(2);
  });

  it("is each wrong tone, whatever was heard and wanted", () => {
    for (let heard = 21; heard <= 108; heard++) {
      for (let wanted = 43; wanted <= 81; wanted++) {
        if (heard === wanted) continue;
        const semitones = wanted - heard;
        for (const steps of [Math.round((semitones * 7) / 12), Math.trunc((semitones * 7) / 12)]) {
          const text = wrongToneText({ heard, wanted, steps, semitones });
          expect(filesOf(text), text).toBeDefined();
          expect(text).not.toContain("|");
        }
      }
    }
    expect(wrongToneText({ heard: 64, wanted: 62, steps: -1, semitones: -2 })).toBe("That was E. We need D, one step down.");
    expect(filesOf("That was E. We need D, one step down.")).toEqual(["tone.one-up.1.e", "tone.one-up.2.d", "tone.one-down.3"]);
  });

  it("is nothing for an adult", () => {
    expect(filesOf(GAME_TEXTS.lateHint)).toBeUndefined();
    expect(filesOf("")).toBeUndefined();
  });

  it("is loaded for each game before it begins", () => {
    expect(filesForGame("ear")).toContain(filesOf(HIDE_TEXTS.listen)![0]);
    // Another game has the same text, whose file has its name from there.
    expect(filesForGame("reading")).toContain(filesOf(STONES_TEXTS.unsure)![0]);
    expect(filesForGame("concert")).toEqual(expect.arrayContaining([...filesFor("tone"), filesOf(CONCERT_TEXTS.begin)![0]]));
    expect(filesForGame("free")).toEqual(filesFor("card"));
  });
});

/** Each file takes a second. */
function open({ rests = 60, waits = 1, isOn = true } = {}) {
  const world = { now: 0, isOn, isLoaded: true, said: [] as string[], onSpeak: [] as Spoken[] };
  const mouth: Mouth = {
    now: () => world.now,
    lengthOf: (files) => (world.isLoaded ? files.length : undefined),
    play(files) {
      world.said.push(files.join(" "));
      const start = world.now;
      let end = start + files.length;
      return { start, get end() { return end; }, stop: () => void (end = Math.min(end, world.now)) };
    },
  };
  const memory = new Memory(() => world.now);
  const speaker = new Speaker({ mouth, memory, rests, waits, isOn: () => world.isOn, onSpeak: (spoken) => world.onSpeak.push(spoken) });
  return { world, speaker, mouth, memory };
}
const [FOUND, NOW] = [HIDE_TEXTS.won, RUN_TEXTS.now];

describe("the speaker", () => {
  it("says what is shown once, however often it is told", () => {
    const { world, speaker } = open();
    for (; world.now < 5; world.now += 0.03) speaker.follow(FOUND);
    expect(world.said).toEqual(["hide.won"]);
    expect(world.onSpeak).toHaveLength(1);
  });

  it("does not say the same at every try, but again after a while", () => {
    const { world, speaker } = open();
    for (const now of [0, 10, 30, 59, 61, 90]) {
      world.now = now;
      speaker.follow(FOUND);
      speaker.follow("");
    }
    expect(world.said).toHaveLength(2);
  });

  it("finishes a sentence whose words have gone, but not one after which others came", () => {
    const { world, speaker } = open();
    speaker.follow(FOUND);
    world.now = 0.4;
    speaker.follow("");
    expect(speaker.isSpeaking).toBe(true);
    speaker.follow(NOW);
    expect(world.onSpeak[0].end).toBe(0.4);
    expect(world.said).toEqual(["hide.won", "run.now"]);
  });

  it("is silent if it would not be over in time, also later", () => {
    const { world, speaker } = open();
    speaker.follow(FOUND, 0.9);
    speaker.follow(FOUND);
    speaker.follow(NOW, -Infinity);
    expect(world.said).toEqual([]);
    world.now = 2;
    speaker.follow(FOUND, 3.1);
    expect(world.said).toEqual(["hide.won"]);
  });

  it("says a sentence whose file comes a little late, but not much later", () => {
    const { world, speaker } = open();
    world.isLoaded = false;
    speaker.follow(FOUND);
    world.now = 0.5;
    world.isLoaded = true;
    speaker.follow(FOUND);
    expect(world.said).toEqual(["hide.won"]);
    world.isLoaded = false;
    speaker.follow(NOW);
    world.now = 2;
    world.isLoaded = true;
    speaker.follow(NOW);
    expect(world.said).toHaveLength(1);
  });

  it("says it again when somebody taps, also if it has just been said, or the voice is off", () => {
    const { world, speaker } = open({ isOn: false });
    expect(speaker.canRepeat).toBe(false);
    expect(speaker.again()).toBe(false);
    speaker.follow(FOUND);
    expect(world.said).toEqual([]);
    expect(speaker.again()).toBe(true);
    speaker.follow("");
    expect(speaker.again()).toBe(true);
    expect(world.said).toEqual(["hide.won", "hide.won"]);
    // But not in the midst of a phrase.
    expect(speaker.again(FOUND, -Infinity)).toBe(false);
  });

  it("does not cut what was asked for when it then comes to the screen", () => {
    const { world, speaker } = open();
    speaker.follow(NOW);
    speaker.again(FOUND);
    world.now = 0.2;
    speaker.follow(FOUND);
    expect(speaker.isSpeaking).toBe(true);
    expect(world.said).toEqual(["run.now", "hide.won"]);
  });

  it("stops at once, and does not begin again by itself", () => {
    const { world, speaker } = open();
    speaker.follow(FOUND);
    world.now = 0.2;
    speaker.stop();
    expect(speaker.isSpeaking).toBe(false);
    speaker.follow(FOUND);
    expect(world.said).toHaveLength(1);
  });

  it("is on until somebody switches it off", () => {
    const kept = new Map<string, string>();
    const storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) } as never;
    expect(isVoiceOn(storage)).toBe(true);
    setVoiceOn(storage, false);
    expect(isVoiceOn(storage)).toBe(false);
    setVoiceOn(storage, true);
    expect(isVoiceOn(storage)).toBe(true);
  });
});

describe("the hearing while the fox speaks", () => {
  const VOICE: Span = { from: 1, until: 3, isVoice: true };
  it("tells the voice from the other sounds of the game", () => {
    expect(isOnlyVoice([VOICE], 2)).toBe(true);
    expect(isOnlyVoice([VOICE], 4)).toBe(false);
    expect(isOnlyVoice([VOICE, { from: 1.5, until: 2.5 }], 2)).toBe(false);
  });

  it("takes only a clear clap", () => {
    // The features of a clap, and then less and less of them.
    const heard: { certainty: number; isOverVoice?: true }[] = [];
    const CLAP = { jump: 20, early: 0.5, fade: -20, middle: 0.7, brightness: 0.6, peak: 4, pitch: 0.1, before: -40, highest: 0.3, level: -20, after: -30, brightBefore: -40 };
    const run = (spans: Span[]) => {
      heard.length = 0;
      const finder = new ClapFinder((sound) => {
        const played = playedOf(sound);
        if (played !== undefined) heard.push(played);
      });
      finder.setDeaf(spans);
      for (let i = 0; i <= 10; i++) finder.add({ ...CLAP, fade: -20 + 3 * i, pitch: 0.1 + 0.08 * i, before: -40 + 5 * i }, { strength: 20, seconds: 1.05 + 0.15 * i });
      return heard.map(({ certainty, isOverVoice }) => ({ certainty, isOverVoice }));
    };
    const free = run([]);
    const over = run([VOICE]);
    expect(free.some(({ certainty }) => certainty > 0.1 && certainty < 0.9)).toBe(true);
    expect(over).toEqual(free.filter(({ certainty }) => certainty >= 0.9).map(({ certainty }) => ({ certainty, isOverVoice: true })));
    expect(over.length).toBeGreaterThan(0);
    expect(run([{ from: 1, until: 3 }])).toEqual([]);
  });

  it("does not learn the delay of the device from syllables", () => {
    const clock = { currentTime: 0, state: "running" as AudioContextState };
    const deaf: (readonly Span[])[] = [];
    const air = new Air(clock, () => () => {}, { onDeaf: (spans) => deaf.push(spans), onTick() {}, onTicking() {} });
    air.addVoice({ start: 0, end: 5 });
    expect(deaf.at(-1)).toEqual([{ from: expect.closeTo(-0.03), until: expect.closeTo(5 + air.latest + RINGS), isVoice: true }]);
    // Something of the voice always comes 0.2 s after a tone of the game.
    air.add({ start: 0.5, end: 3 }, [0.5, 1, 1.5, 2, 2.5]);
    for (const seconds of [0.7, 1.2, 1.7, 2.2, 2.7]) air.addOnset({ range: "keys", seconds });
    clock.currentTime = 4;
    air.update();
    expect(air.measuredDelay).toBeUndefined();
  });
});

describe("the frame with a voice", () => {
  /** The child does what `acts` says. `text`: what the game shows from the beginning of a try on. */
  function play(choice: RulesChoice, { text = "", seconds = 3 } = {}) {
    const clock = { currentTime: 0, state: "running" as AudioContextState, outputLatency: 0 };
    const events: (GameEvent & { at: number })[] = [];
    const air = new Air(clock, () => () => {}, { onDeaf() {}, onTick() {}, onTicking() {} });
    let shown = "";
    const said: { text: string; at: number }[] = [];
    let end = 0;
    let last = "";
    const voice: Voice = {
      get isSpeaking() {
        return clock.currentTime < end;
      },
      speak(until) {
        if (shown === last) return;
        last = shown;
        if (shown === "" || clock.currentTime + seconds > until) return;
        said.push({ text: shown, at: clock.currentTime });
        const start = clock.currentTime;
        end = start + seconds;
        air.addVoice({ start, get end() { return end; } });
      },
      again() {},
      stop: () => void (end = Math.min(end, clock.currentTime)),
    };
    const sounds: number[] = [];
    const frame = new Frame({
      rules: rulesOf(choice), air, voice,
      games: [{ begin: () => void (shown = text), hear: (event) => void events.push({ ...event, at: clock.currentTime }) }],
      keeper: new Timekeeper(),
      now: () => clock.currentTime,
      sound({ length }, beat) {
        sounds.push(beat.start);
        return { start: beat.start, end: beat.secondsAt(length), stop() {} };
      },
    });
    const run = (until: number) => {
      for (; clock.currentTime < until; clock.currentTime += 1 / 60) frame.update();
    };
    return { frame, events, said, sounds, clock, run, show: (now: string) => void (shown = now), get isSpeaking() { return voice.isSpeaking; } };
  }
  const SONG: RulesChoice = { kind: "song", song: SONGS["Hot Cross Buns"] };
  const EAR: RulesChoice = { kind: "ear", passages: [passageOfKeys(64)], tempo: 90 };
  const READING: RulesChoice = { kind: "reading", song: SONGS["Hot Cross Buns"], phrases: [0] };
  const key = (what: number, seconds: number, isOverVoice?: true) => ({ what, seconds, certainty: 1, source: isOverVoice ? ("microphone" as const) : ("computer keys" as const), isOverVoice });

  it("counts in only after the words, and is then silent", () => {
    const one = play(SONG, { text: "begin" });
    one.frame.start();
    one.run(2.9);
    expect(one.events.filter(({ what }) => what === "beat")).toEqual([]);
    one.run(3.5);
    const [beat] = one.events.filter((event) => event.what === "beat");
    expect(beat.at).toBeCloseTo(3, 1);
    // Three seconds do not fit into the rest of the count-in, nor into the phrase.
    one.show("too long");
    one.run(beat.beat.secondsAt(1));
    one.show("in the midst");
    one.run(beat.beat.secondsAt(2));
    expect(one.said.map(({ text }) => text)).toEqual(["begin"]);
  });

  it("says something short within the count-in, over well before the first beat", () => {
    const one = play(SONG, { seconds: 0.6 });
    one.frame.start();
    one.run(0.5);
    one.show("now you");
    one.run(4);
    const [beat] = one.events.filter((event) => event.what === "beat");
    expect(one.said).toHaveLength(1);
    expect(one.said[0].at + 0.6).toBeLessThan(beat.beat.start - 0.2);
  });

  it("counts in at once when the child taps or strikes a key", () => {
    for (const act of ["tap", "key", "strike"] as const) {
      const one = play(SONG, { text: "begin" });
      one.frame.start();
      one.run(1);
      if (act === "tap") one.frame.hush();
      else one.frame.add(key(60, 1, act === "strike" ? true : undefined));
      one.run(1.2);
      expect(one.events.filter(({ what }) => what === "beat"), act).toHaveLength(1);
      expect(one.events.filter(({ what }) => what === "verdict"), act).toEqual([]);
    }
  });

  it("lets the call come only after the words, and the child answer while the next ones are said", () => {
    const one = play(EAR, { text: "listen" });
    one.frame.start();
    one.run(2.9);
    expect(one.sounds).toEqual([]);
    one.run(5);
    expect(one.sounds[0]).toBeGreaterThan(3);
    one.show("where is it");
    one.run(6);
    expect(one.isSpeaking).toBe(true);
    one.frame.add(key(64, 6));
    one.run(6.2);
    expect(one.isSpeaking).toBe(false);
    expect(one.events.filter(({ what }) => what === "verdict")).toMatchObject([{ how: "right" }]);
  });

  it("asks at once where there is no beat, and takes the right key also over the voice", () => {
    const one = play(READING, { text: "begin" });
    one.frame.start();
    one.run(1);
    const [ask] = one.events.filter((event) => event.what === "ask");
    expect(ask.at).toBe(0);
    const [wanted] = ask.note.keys as number[];
    // Perhaps it was the voice, perhaps the child: nobody is told that it was wrong.
    one.frame.add(key(wanted + 1, 1, true));
    one.run(1.5);
    expect(one.isSpeaking).toBe(false);
    expect(one.events.filter(({ what }) => what === "verdict")).toEqual([]);
    one.frame.add(key(wanted, 1.5, true));
    one.run(2);
    expect(one.events.filter(({ what }) => what === "verdict")).toMatchObject([{ how: "right" }]);
  });

  it("does not stop the voice for what was struck before it began", () => {
    const one = play(READING, { text: "begin" });
    one.frame.start();
    one.frame.add({ what: 90, seconds: -0.1, certainty: 0.2, source: "microphone" });
    one.run(1);
    expect(one.isSpeaking).toBe(true);
  });

  it("begins to play the song not much later than without words", () => {
    const silent = play({ kind: "listen", song: SONGS["Hot Cross Buns"] });
    const spoken = play({ kind: "listen", song: SONGS["Hot Cross Buns"] }, { text: "begin" });
    for (const one of [silent, spoken]) {
      one.frame.start();
      one.run(8);
    }
    expect(silent.sounds[0]).toBeLessThan(3);
    // One second after the last word.
    expect(spoken.sounds[0] - 3).toBeGreaterThan(0.8);
    expect(spoken.sounds[0] - 3).toBeLessThan(1.6);
  });

  it("is silent in the pause, and says it again only if it is new", () => {
    const one = play(SONG, { text: "begin" });
    one.frame.start();
    one.run(1);
    one.frame.pause();
    expect(one.isSpeaking).toBe(false);
    one.run(2);
    one.frame.resume();
    one.run(3);
    expect(one.said).toHaveLength(1);
    expect(one.events.filter(({ what }) => what === "beat")).toHaveLength(1);
  });
});
