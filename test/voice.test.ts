// The voice of the fox (docs/VOICE.md): which files there have to be, when it speaks, and what the game hears meanwhile.

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { Frame, type Voice } from "../src/game/frame.ts";
import type { GameEvent } from "../src/game/game.ts";
import { type RulesChoice, rulesOf } from "../src/game/rules.ts";
import { ClapFinder, playedOf } from "../src/hearing/clapfinder.ts";
import { isOnlyVoice, type Span } from "../src/hearing/deaf.ts";
import { passageOfKeys } from "../src/judge/passage.ts";
import { Timekeeper } from "../src/judge/timekeeper.ts";
import type { Texts as LanguageTexts } from "../src/language/current.ts";
import { Air, RINGS } from "../src/sound/air.ts";
import { offerOf, WRITTEN } from "../src/level/offers.ts";
import { CONCERT_TEXTS, GAME_TEXTS, HELLO_TEXTS, HIDE_TEXTS, HURDLES_TEXTS, LEVEL_TEXTS, MAP_TEXTS, LISTEN_TEXTS, RUN_TEXTS, SAYS, STONES_TEXTS, STORIES, TROUBLE_TEXTS, WHO_TEXTS } from "../src/texts.ts";
import { fileOf, filesFor, filesForGame, filesIn, SENTENCES } from "../src/voice/sentences.ts";
import { sentencesOf } from "../src/voice/spoken.ts";
import { isVoiceOn, setVoiceOn } from "../src/voice/setting.ts";
import { BREATH, Memory, type Mouth, Speaker, type Spoken } from "../src/voice/speaker.ts";
import { COMPUTED_VOICES, pointerIn } from "../tools/recordings/rules.mjs";
import { SONGS } from "./game.ts";

const VOICES = new URL("../public/voice/", import.meta.url);
const LANGUAGES_WITH_VOICE = readdirSync(VOICES).filter((code) => existsSync(new URL(`${code}/index.json`, VOICES)));

describe.each(LANGUAGES_WITH_VOICE)("the files of the voice for %s", (code) => {
  const FOLDER = new URL(`${code}/`, VOICES);
  const INDEX = JSON.parse(readFileSync(new URL("index.json", FOLDER), "utf8")) as { voice: string; sentences: Record<string, { text: string; seconds: number; sha256: string }> };
  let SENTENCES: { name: string; text: string }[];
  beforeAll(async () => {
    SENTENCES = sentencesOf(((await import(`../src/texts/${code}.ts`)) as { default: LanguageTexts }).default);
  });

  // If one of these fails: `npm run voice -- --language …`, see docs/VOICE.md.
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
    for (const name of names) expect(name).toMatch(/^[a-z0-9-]{3,20}$/);
  });

  it("are described: their voice, what it would misread, and who has to be named", () => {
    const { voice, reads = {}, hiss = {} } = JSON.parse(readFileSync(new URL(`../tools/voice/models/${code}.json`, import.meta.url), "utf8")) as { voice: string; reads?: Record<string, string>; hiss?: Record<string, string> };
    expect(INDEX.voice).toContain(voice);
    // Otherwise the hook of git refuses the files.
    expect(COMPUTED_VOICES).toContain(INDEX.voice);
    // What is left of a former text would never be found again.
    for (const word of [...Object.keys(reads), ...Object.keys(hiss)]) expect(SENTENCES.some(({ text }) => text.includes(word)), word).toBe(true);
    expect(readFileSync(new URL("NOTICE.md", VOICES), "utf8")).toMatch(new RegExp(`^\\| \`${code}/\` \\| .*\`${voice}\``, "m"));
  });

  it("are very short, as a child hears them again and again; those of a story a little less, as it comes once", () => {
    const isStory = (name: string) => name.startsWith("story-");
    for (const { name, text } of SENTENCES) expect(text.split(" ").length, name).toBeLessThanOrEqual(isStory(name) ? 6 : 4);
    for (const [name, { seconds }] of Object.entries(INDEX.sentences)) expect(seconds, name).toBeLessThan(isStory(name) ? 3 : 1.5);
  });
});

type Texts = string | readonly Texts[] | { readonly [name: string]: Texts };
const all = (texts: Texts): string[] => (typeof texts === "string" ? [texts] : Object.values(texts).flatMap(all));

describe("what the fox can say", () => {
  const { again: _label, ...hide } = HIDE_TEXTS;
  // On a digital piano, the same is another word.
  const { beginByKey: _byKey, ...hurdles } = HURDLES_TEXTS;
  it.each(Object.entries({
    level: LEVEL_TEXTS.says, "the map": [LEVEL_TEXTS.says.go, MAP_TEXTS.round, MAP_TEXTS.yawns], who: WHO_TEXTS.says, hello: HELLO_TEXTS.says, stones: STONES_TEXTS, hurdles: [hurdles, GAME_TEXTS.ready], run: RUN_TEXTS, listen: LISTEN_TEXTS, concert: CONCERT_TEXTS, hide,
  }) as [string, Texts][])("is at most four phrases for %s, all spoken", (name, texts) => {
    const phrases = new Set(all(texts).filter((text) => text !== ""));
    for (const text of phrases) expect(fileOf(text), text).toBeDefined();
    // "Listen" takes over all words of the run, but can come to none of these: nothing is judged.
    if (name === "listen") for (const text of [SAYS.turn, SAYS.again]) phrases.delete(text);
    expect(phrases.size).toBeLessThanOrEqual(4);
  });

  it("is each phrase somewhere, so that no file is there for nothing", () => {
    const inGames = filesIn(WRITTEN.map((name) => offerOf(name).says));
    expect([...new Set([...filesFor("level", "map", "who", "hello", "card", "song", "concert", "listen", "reading", "ear", "clapping"), ...inGames, ...filesIn(STORIES)])].sort()).toEqual(SENTENCES.map(({ name }) => name).sort());
  });

  it("is nothing for an adult", () => {
    for (const text of [...Object.values(TROUBLE_TEXTS), GAME_TEXTS.late, GAME_TEXTS.lateHint, GAME_TEXTS.noPiano, MAP_TEXTS.opening, ""]) expect(fileOf(text)).toBeUndefined();
  });

  it("is loaded for each game before it begins", () => {
    expect(filesForGame("ear")).toEqual(expect.arrayContaining(["who", "empty", "found", "all"]));
    expect(filesForGame("concert")).toEqual(expect.arrayContaining(["turn", "again", "bravo", "offer"]));
    expect(filesForGame("free")).toEqual(filesFor("card"));
  });
});

/** Each phrase takes a second. */
function open({ rests = 60, waits = 1, isOn = true } = {}) {
  const world = { now: 0, isOn, isLoaded: true, said: [] as string[], onSpeak: [] as Spoken[] };
  const mouth: Mouth = {
    now: () => world.now,
    lengthOf: () => (world.isLoaded ? 1 : undefined),
    play(file) {
      world.said.push(file);
      const start = world.now;
      let end = start + 1;
      return { start, get end() { return end; }, get left() { return end - world.now; }, stop: () => void (end = Math.min(end, world.now)) };
    },
  };
  const memory = new Memory(() => world.now);
  const options = { mouth, memory, rests, waits, isOn: () => world.isOn, onSpeak: (spoken: Spoken) => void world.onSpeak.push(spoken) };
  return { world, options, speaker: new Speaker(options) };
}
const [FOUND, NOW] = [SAYS.found, SAYS.turn];
/** With the breath. */
const OVER = 1 + BREATH;

describe("the speaker", () => {
  it("says what is shown once, however often it is told", () => {
    const { world, speaker } = open();
    for (; world.now < 5; world.now += 0.03) speaker.follow(FOUND);
    expect(world.said).toEqual(["found"]);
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

  it("says some each time they are shown anew, as that a tone was wrong", () => {
    const { world, options } = open();
    const speaker = new Speaker({ ...options, always: [FOUND] });
    for (const now of [0, 3, 6]) {
      world.now = now;
      for (const text of [FOUND, FOUND, "", NOW, ""]) speaker.follow(text);
    }
    expect(world.said.filter((name) => name === "found")).toHaveLength(3);
    expect(world.said.filter((name) => name === "turn").length).toBeLessThan(2);
  });

  it("finishes a phrase whose words have gone, and also if others came; these wait for a breath", () => {
    const { world, speaker } = open();
    speaker.follow(FOUND);
    world.now = 0.4;
    speaker.follow("");
    speaker.follow(NOW);
    expect(world.said).toEqual(["found"]);
    world.now = 1.1;
    speaker.follow(NOW);
    expect(world.said).toEqual(["found"]);
    expect(speaker.isBusy).toBe(true);
    world.now = OVER;
    // Still, as it is just going to say the next one.
    expect(speaker.isBusy).toBe(true);
    speaker.follow(NOW);
    expect(world.said).toEqual(["found", "turn"]);
    expect(world.onSpeak[0].end).toBe(1);
    world.now += OVER;
    expect(speaker.isBusy).toBe(false);
  });

  it("lets only one phrase wait, and forgets it when something else is shown", () => {
    const { world, speaker } = open();
    speaker.follow(FOUND);
    for (const text of [SAYS.again, SAYS.well, NOW]) speaker.follow(text);
    world.now = 2;
    speaker.follow(NOW);
    world.now = 5;
    speaker.follow(NOW);
    expect(world.said).toEqual(["found", "turn"]);
    speaker.follow(SAYS.again);
    speaker.follow(SAYS.well);
    speaker.follow("");
    world.now = 9;
    speaker.follow("");
    expect(world.said).toEqual(["found", "turn", "again"]);
  });

  it("finishes also when the screen changes, and the next screen waits", () => {
    const { world, speaker, options } = open();
    speaker.follow(FOUND);
    speaker.leave();
    const next = new Speaker(options);
    world.now = 0.5;
    next.follow(NOW);
    expect(next.isBusy).toBe(true);
    expect(world.said).toEqual(["found"]);
    // Nor can the next one cut it.
    speaker.stop();
    world.now = OVER;
    next.follow(NOW);
    expect(world.said).toEqual(["found", "turn"]);
    expect(world.onSpeak[0].end).toBe(1);
  });

  it("is silent if it would not be over in time, also later", () => {
    const { world, speaker } = open();
    speaker.follow(FOUND, 0.9);
    speaker.follow(FOUND);
    speaker.follow(NOW, -Infinity);
    expect(world.said).toEqual([]);
    world.now = 2;
    speaker.follow(FOUND, 3.1);
    expect(world.said).toEqual(["found"]);
  });

  it("says a phrase whose file comes a little late, but not much later, and lets nobody wait for it", () => {
    const { world, speaker } = open();
    world.isLoaded = false;
    speaker.follow(FOUND);
    expect(speaker.isBusy).toBe(false);
    world.now = 0.5;
    world.isLoaded = true;
    speaker.follow(FOUND);
    expect(world.said).toEqual(["found"]);
    world.now = 3;
    world.isLoaded = false;
    speaker.follow(NOW);
    world.now = 4.5;
    world.isLoaded = true;
    speaker.follow(NOW);
    expect(world.said).toHaveLength(1);
    expect(speaker.isBusy).toBe(false);
  });

  it("lets nobody wait if it is switched off", () => {
    const { world, speaker } = open({ isOn: false });
    speaker.follow(FOUND);
    expect(speaker.isBusy).toBe(false);
    expect(world.said).toEqual([]);
  });

  it("says it again when somebody taps, also if it has just been said, or the voice is off", () => {
    const { world, speaker } = open({ isOn: false });
    expect(speaker.canRepeat).toBe(false);
    expect(speaker.again()).toBe(false);
    speaker.follow(FOUND);
    expect(world.said).toEqual([]);
    expect(speaker.again()).toBe(true);
    // Whoever taps many times hears it once.
    world.now = 0.5;
    expect(speaker.again()).toBe(true);
    world.now = 3;
    speaker.follow("");
    expect(world.said).toEqual(["found"]);
    expect(speaker.again()).toBe(true);
    expect(world.said).toEqual(["found", "found"]);
    // But not in the midst of a phrase.
    world.now = 6;
    expect(speaker.again(FOUND, -Infinity)).toBe(false);
  });

  it("lets also what was asked for wait, and says it once when it then comes to the screen", () => {
    const { world, speaker } = open();
    speaker.follow(NOW);
    speaker.again(FOUND);
    for (world.now = 0.2; world.now < 6; world.now += 0.05) speaker.follow(FOUND);
    expect(world.said).toEqual(["turn", "found"]);
    expect(world.onSpeak[0].end).toBe(1);
  });

  it("stops at once in a pause, and does not begin again by itself, but when it is shown anew", () => {
    const { world, speaker } = open();
    speaker.follow(FOUND);
    world.now = 0.2;
    speaker.stop();
    expect(speaker.isBusy).toBe(false);
    speaker.follow(FOUND);
    expect(world.said).toHaveLength(1);
    // Nobody has heard it yet.
    speaker.follow("");
    speaker.follow(FOUND);
    expect(world.said).toHaveLength(2);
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
  /** The child does what `acts` says. `text`: what the game shows from the beginning of a try on; `after`: at its end. */
  function play(choice: RulesChoice, { text = "", seconds = 3, after = "" } = {}) {
    const clock = { currentTime: 0, state: "running" as AudioContextState, outputLatency: 0 };
    const events: (GameEvent & { at: number })[] = [];
    const air = new Air(clock, () => () => {}, { onDeaf() {}, onTick() {}, onTicking() {} });
    let shown = "";
    const said: { text: string; at: number }[] = [];
    let end = 0;
    let last = "";
    const voice: Voice = {
      get isBusy() {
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
    const statuses: { is: string; at: number }[] = [];
    const frame = new Frame({
      rules: rulesOf(choice), air, voice,
      games: [{ begin: () => void (shown = text), hear: (event) => void events.push({ ...event, at: clock.currentTime }), over: () => void (shown = after) }],
      onStatus: ({ is }) => void statuses.push({ is, at: clock.currentTime }),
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
    return { frame, air, events, said, sounds, statuses, clock, run, show: (now: string) => void (shown = now), get isSpeaking() { return voice.isBusy; } };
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

  it.each(["song", "clapping"] as const)("%s: is over when the first strike begins to count, half a beat before the first note", (kind) => {
    const spoken: number[] = [];
    for (let shownAt = 0.3; shownAt < 3.2; shownAt += 0.1) {
      const one = play({ kind, song: SONGS["Hot Cross Buns"] }, { seconds: 0.6 });
      one.frame.start();
      one.run(shownAt);
      one.show("clap along");
      one.run(5);
      const [{ beat }] = one.events.filter((event) => event.what === "beat");
      const { spans } = one.air;
      expect(spans.filter(({ until }) => until > beat.secondsAt(-0.5))).toEqual([]);
      spoken.push(one.said.length);
    }
    // Early in the count-in it is said, and late it is only shown.
    expect(spoken[0]).toBe(1);
    expect(spoken.at(-1)).toBe(0);
  });

  it("is not cut when the child plays, and the count-in still waits for it", () => {
    for (const over of [undefined, true] as const) {
      const one = play(SONG, { text: "begin" });
      one.frame.start();
      one.run(1);
      one.frame.add(key(60, 1, over));
      one.run(2.9);
      expect(one.isSpeaking).toBe(true);
      expect(one.events.filter(({ what }) => what === "beat")).toEqual([]);
      one.run(3.2);
      expect(one.isSpeaking).toBe(false);
      expect(one.events.filter(({ what }) => what === "beat")).toHaveLength(1);
      expect(one.events.filter(({ what }) => what === "verdict")).toEqual([]);
    }
  });

  it("lets the next phrase come only after the words", () => {
    const one = play(READING, { after: "well done" });
    one.frame.start();
    one.run(0.1);
    for (let i = 0; i < 9 && one.said.length === 0; i++) {
      const asked = one.events.filter((event) => event.what === "ask").at(-1)!;
      one.frame.add(key((asked.note.keys as number[])[0], one.clock.currentTime));
      one.run(one.clock.currentTime + 0.3);
    }
    const [{ at }] = one.said;
    one.run(at + 5);
    const [begun, again] = one.statuses.filter(({ is }) => is === "playing" || is === "done");
    expect(begun.at).toBe(0);
    expect(again.at).toBeGreaterThanOrEqual(at + 3);
    expect(again.at).toBeLessThan(at + 3.2);
  });

  it("lets the end of the game come only after the words", () => {
    const end = play({ kind: "listen", song: SONGS["Hot Cross Buns"] }, { after: "heard" });
    end.frame.start();
    end.run(200);
    const done = end.statuses.find(({ is }) => is === "done")!;
    expect(done.at).toBeGreaterThanOrEqual(end.said.at(-1)!.at + 3);
  });

  it("is not cut when the hearing is too late", () => {
    const one = play(READING, { text: "begin" });
    one.frame.setHeardUntil(0);
    one.frame.start();
    one.run(1.8);
    expect(one.frame.status.is).toBe("late");
    expect(one.isSpeaking).toBe(true);
  });

  it("lets the call come again only after the words", () => {
    const one = play(EAR);
    one.frame.start();
    one.run(3);
    one.frame.add(key(62, 3));
    one.run(3.3);
    one.show("not here");
    one.run(6.2);
    // The call, and the key of the computer.
    expect(one.sounds).toHaveLength(2);
    one.run(7);
    expect(one.sounds).toHaveLength(3);
    expect(one.sounds[2]).toBeGreaterThan(6.3);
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
    expect(one.isSpeaking).toBe(true);
    expect(one.events.filter(({ what }) => what === "verdict")).toEqual([]);
    one.frame.add(key(wanted, 1.5, true));
    one.run(2);
    expect(one.events.filter(({ what }) => what === "verdict")).toMatchObject([{ how: "right" }]);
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
