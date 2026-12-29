// A robot which plays the whole level as a child does, without a browser: it sees what is open, opens the next sublevel, plays it, leaves
// it in the midst, and comes back another day. Real are the song, the rules, the frame of the games, the beat, the times, the stars and
// all which is stored; made up are the child, the microphone and the clock. The robot knows only what a game is told.
//
// While it plays, it looks for whatever breaks a promise to the child, and compares with its own notes of what was really struck, so a
// fault of the rules cannot hide itself. What it promises, and what it cannot see: docs/LEVEL.md, "The robot".

import { Frame } from "../src/game/frame.ts";
import type { GameEvent } from "../src/game/game.ts";
import { keeperOf } from "../src/game/keeping.ts";
import { type AnyChange, type Answer, type Part, progressOf, type Rules, type RulesChoice, rulesOf } from "../src/game/rules.ts";
import { type Day, dayOf, PerformanceWatcher, starCount, type Stars } from "../src/game/stars.ts";
import type { DeviceStorage } from "../src/hearing/pianostore.ts";
import type { Way } from "../src/hello/flow.ts";
import type { Played, Source } from "../src/input/played.ts";
import type { Expected } from "../src/judge/passage.ts";
import { Timekeeper } from "../src/judge/timekeeper.ts";
import type { TimeRule } from "../src/judge/timing.ts";
import { gameOf } from "../src/level/games.ts";
import { forget, keepingOf } from "../src/level/keeping.ts";
import { lineOf } from "../src/level/lines.ts";
import { loadSong } from "../src/music/songs.ts";
import { nameOfLevel, ProgressStore, reachedOf } from "../src/progress/store.ts";
import { isOpen, nextOf, type SublevelName, SUBLEVELS } from "../src/progress/sublevels.ts";
import { loadWay, saveWay } from "../src/progress/way.ts";
import { isOnlyVoice } from "../src/hearing/deaf.ts";
import { Air } from "../src/sound/air.ts";
import type { Random } from "./children.ts";
import { randomNumbers } from "./sounds.ts";
import { Talker } from "./talker.ts";

const SONG = await loadSong(1, 1);
const LEVEL = nameOfLevel(1, 1);

/** What is asked for, as a child sees it. */
export interface Asked {
  sublevel: SublevelName;
  note: Expected;
  part: Part;
  /** The length of a beat in seconds; `undefined`: there is none, and the child has all the time it likes. */
  beat: number | undefined;
  /** So many seconds after the first tone of the phrase, or after the beat has waited. */
  since: number;
  /** So many mistakes the child has already seen here: at this key, or, with a beat, in this phrase; and in the whole sublevel. */
  seen: number;
  seenInAll: number;
  random: Random;
}

/** `late`: in seconds, later than it should be. */
export type Stroke = { what: Played["what"]; late?: number };

export interface Robot {
  name: string;
  /** At first; the real piano if it is not given. */
  way?: Way;
  /** At a digital piano on a cable: the microphone is off, and any key is a clap. */
  midi?: boolean;
  /** How often its cable is pulled out in the midst of a try, for some seconds; as `draw` in `src/game/gamepage.ts` does it. */
  unplugged?: number;
  /** What it strikes for this note. Without it: the right key, in time. */
  strikes?(asked: Asked): Stroke[];
  /** Instead of all this, it strikes whatever it likes, whatever is asked: called every so many seconds. */
  nonsense?: { every: number; strike(random: Random, count: number): Played["what"] | undefined };
  /** Without a beat: how long it thinks at least and at most, in seconds. */
  thinks?: readonly [least: number, most: number];
  /** How often the microphone hears nothing at all of a strike, and how often only something unclear. */
  unheard?: number;
  unclear?: number;
  /** How often it gives up in the midst of a try. */
  leaves?: number;
}

export interface Sitting {
  sublevel: SublevelName;
  day: Day;
  /** How long it took, on the clock of the child. */
  seconds: number;
  isDone: boolean;
  tries: number;
  /** The most tries for one phrase of this sitting. */
  most: number;
  offers: number;
  mistakes: number;
  unsure: number;
}

export interface Report {
  sittings: Sitting[];
  /** Each names the child, the seed and the place. */
  problems: string[];
  done: SublevelName[];
  stars: Stars;
  /** What comes next in the end. */
  next: SublevelName | undefined;
  minutes: number;
  /** How often the help was seen. */
  unplugged: number;
  /** So many phrases the fox began, and so many of them a pause or leaving has cut. */
  said: number;
  hushed: number;
  help: { slower: number; halves: number; keys: number; foxFirst: number };
}

export interface RobotOptions {
  /** Won already, as if it was the day before. */
  won?: readonly SublevelName[];
  /** It stops after so many days, or minutes of playing. */
  days?: number;
  minutes?: number;
  /** When all is won for today, it plays the concert once more at once. */
  repeats?: boolean;
  /** Plays only this one, once. */
  only?: SublevelName;
  /** Between its games, another child plays on the same device, and nothing of the two may get mixed up. */
  sibling?: boolean;
  /** The fox speaks at each occasion, see `talker.ts`. */
  talks?: boolean;
}

/** For who claps on a digital piano. */
const ANY_KEY = 67;
/** In seconds: so long its cable is out. */
const UNPLUGGED = 4;
/** Between two pictures, as on the page. */
const PICTURE = 1 / 30;
/** The microphone tells of all so much later (docs/DECISION.md). */
const TOLD_AFTER = 0.3;
/** From the clock of the game to the ear. */
const TO_THE_EAR = 0.04;
/** Whoever hears the music stop still plays on for so long. */
const PLAYS_ON = 0.4;
/** The game answers a key which it was told of within so many seconds. */
const ANSWERS_WITHIN = 1;
/** Without an answer for so long, one tries again. */
const PATIENCE = 4;
/** What a child does off the beat by this much must never be called a mistake: DESIGN.md, section 9. */
const NEVER_A_MISTAKE = 0.12;
/** So much of what is always the same is taken for the delay of the child (`src/judge/timekeeper.ts`). */
const LEARNT = 0.2;
const FAILED: readonly (AnyChange | undefined)[] = ["same again", "more help", "offer", "hesitated"];

/** One strike as it really was. */
interface Struck {
  what: Played["what"];
  seconds: number;
  /** So much too late the child was, in seconds. */
  late: number;
  /** It was the asked key. */
  isRight: boolean;
  note?: Expected;
  /** By the microphone. */
  heard: "clearly" | "unclearly" | "not";
}

export function playLevel(robot: Robot, seed: number, { won = [], days = 60, minutes = 90, only, repeats = false, sibling = false, talks = false }: RobotOptions = {}): Report {
  const random = randomNumbers(seed);
  const all = new Map<string, string>();
  const storage: DeviceStorage = { getItem: (key) => all.get(key) ?? null, setItem: (key, value) => void all.set(key, value), removeItem: (key) => void all.delete(key) };
  /** In milliseconds: an afternoon in March. */
  let date = new Date(2026, 2, 1, 15).getTime();
  let store = new ProgressStore(storage, () => date);
  const today = () => dayOf(new Date(date));
  const report: Report = { unplugged: 0, said: 0, hushed: 0, sittings: [], problems: [], done: [], stars: {}, next: undefined, minutes: 0, help: { slower: 0, halves: 0, keys: 0, foxFirst: 0 } };
  /** So late the microphone hears the game, and the child is as late. */
  const loop = 0.06 + 0.12 * random();
  const habit = -0.03 + 0.05 * random();
  const seen = new Map<string, number>();
  /** By the sublevel and the phrase: how many tries went wrong until now. */
  const failures = new Map<string, number>();
  /** Whatever was begun and not won: so many phrases of it were won. */
  const unfinished = new Map<SublevelName, number>();
  const problem = (place: string, text: string) => {
    if (report.problems.length < 20) report.problems.push(`${robot.name}, seed ${seed}, ${place}: ${text}`);
  };
  const tomorrow = () => (date += 24 * 3600 * 1000);
  const minutesPlayed = () => report.sittings.reduce((sum, { seconds }) => sum + seconds, 0) / 60;

  if (won.length > 0) store.changeLevel(LEVEL, ({ done }) => void won.forEach((name) => (done[name] = "2026-02-28")));
  if (robot.way !== undefined) saveWay(storage, robot.way, date);

  if (sibling) store.keep();
  const own = store.session.id;
  /** What the other child has reached, as it left it. */
  let others = "";
  if (sibling) {
    store.add({ name: "Sibling" });
    others = JSON.stringify(store.session);
    store.play(own);
  }
  const firstDay = date;
  let hasRepeated = false;
  for (let round = 0; round < 200; round++) {
    if (sibling) takeTurns();
    const reached = reachedOf(store.level(LEVEL));
    const way = loadWay(storage, date);
    const next = nextOf(reached, way, today());
    const place = `on ${today()}, on the screen of the level`;
    for (const { name } of SUBLEVELS) {
      const isDone = reached.done[name] !== undefined;
      if (way === "claps" && !["listen", "beat"].includes(name)) continue;
      if (isOpen(reached, name, way) !== (isDone || name === next)) problem(place, `${name} is ${isDone ? "won, but not" : name === next ? "the next step, but not" : "already"} open`);
    }
    if (lineOf(reached, way, today()) === "") problem(place, "the fox says nothing");
    if (minutesPlayed() > minutes) break;
    const one = only ?? next;
    if (one === undefined) {
      // Whoever cannot wait for tomorrow.
      if (repeats && !hasRepeated) {
        hasRepeated = true;
        const sitting = play("concert", way);
        report.sittings.push(sitting);
        date += 1000 * sitting.seconds;
        checkKept("concert", reached, sitting);
        continue;
      }
      // Something may be left for another day.
      if (way !== "piano" || reached.stars.heart !== undefined || (date - firstDay) / (24 * 3600 * 1000) >= days) break;
      if (reached.stars.beat === undefined) {
        problem(place, "there is no next step, though a star is missing");
        break;
      }
      tomorrow();
      continue;
    }
    const sitting = play(one, way);
    report.sittings.push(sitting);
    date += 1000 * sitting.seconds;
    checkKept(one, reached, sitting);
    if (only !== undefined) break;
    if (!sitting.isDone && random() < 0.5) tomorrow();
  }
  const { done, stars } = store.level(LEVEL);
  return { ...report, done: SUBLEVELS.map(({ name }) => name).filter((name) => done[name] !== undefined), stars, next: nextOf({ done, stars }, loadWay(storage, date), today()), minutes: minutesPlayed() };

  /** The page is opened anew, the other child wins something, and then this one is back. */
  function takeTurns(): void {
    const place = `on ${today()}, between two children`;
    const before = JSON.stringify(store.session);
    const page = new ProgressStore(storage, () => date);
    const other = page.children.find(({ id }) => id !== own)!;
    if (JSON.stringify(other) !== others) problem(place, `the other child had ${others}, and now ${JSON.stringify(other)}`);
    page.play(other.id);
    const { name } = SUBLEVELS[report.sittings.length % SUBLEVELS.length];
    page.changeLevel(LEVEL, (level, session) => {
      level.done[name] = today();
      level.stars = { notes: today() };
      session.time = { wider: 1 + ((session.time?.wider ?? 1) % 3) };
    });
    others = JSON.stringify(page.session);
    store = new ProgressStore(storage, () => date);
    store.play(own);
    if (JSON.stringify(store.session) !== before) problem(place, `it had ${before}, and now ${JSON.stringify(store.session)}`);
  }

  /** After a game was closed, in whatever way. */
  function checkKept(one: SublevelName, before: { stars: Stars; done: object }, { isDone }: Sitting): void {
    const place = `after ${one}`;
    // As if the browser had been closed.
    const page = new ProgressStore(storage, () => date);
    if (sibling) page.play(own);
    const now = page.level(LEVEL);
    for (const [name, day] of Object.entries(before.done)) if (now.done[name as SublevelName] !== day) problem(place, `${name} was won, and is lost`);
    for (const [name, day] of Object.entries(before.stars)) if (now.stars[name as keyof Stars] !== day) problem(place, `the star "${name}" is lost`);
    if (isDone && now.done[one] === undefined) problem(place, "played to its end, but not won");
    if (now.stars.heart !== undefined && now.stars.heart === now.stars.beat) problem(place, "the third star came on the day of the second one");
    if (starCount(now.stars) > starCount(before.stars) && loadWay(storage, date) !== "piano") problem(place, "a star without a piano");
  }

  /** Opens a game, and plays it to its end, or until the child leaves. */
  function play(one: SublevelName, way: Way): Sitting {
    const [game] = SUBLEVELS.find(({ name }) => name === one)!.games;
    const { kept, ...keeping } = keepingOf(store, LEVEL, one, game, today);
    saveWay(storage, way, date);
    const { rules: plain } = gameOf(game, SONG);
    // The page draws by the lot of the browser, and we by the seed.
    const choice = ("drawn" in plain ? { ...plain, drawn: { ...plain.drawn, random } } : plain) as RulesChoice;
    const rules = rulesOf(choice, kept.rules);
    const song = "song" in choice ? choice.song : undefined;
    const watcher = choice.kind === "song" || choice.kind === "concert" ? new PerformanceWatcher(choice.kind, choice.song, kept.watched) : undefined;
    const keeper = new Timekeeper(kept.time);
    const listens = way !== "keys" && choice.kind !== "listen" && robot.midi !== true;
    const source: Source = way === "keys" ? "computer keys" : robot.midi === true ? "midi" : "microphone";
    const isWithBeat = choice.kind === "song" || choice.kind === "concert" || choice.kind === "clapping";
    const clock = { currentTime: 0, state: "running" as AudioContextState, outputLatency: TO_THE_EAR };
    const sitting: Sitting = { sublevel: one, day: today(), seconds: 0, isDone: false, tries: 0, most: 0, offers: 0, mistakes: 0, unsure: 0 };
    const now = () => clock.currentTime;

    /** The tones of the game itself, as the microphone hears them: from them, the delay is learnt. */
    let own: number[] = [];
    const air = new Air(
      clock,
      (seconds) => {
        const at = seconds + loop;
        own.push(at);
        return () => void (own = own.filter((other) => other !== at));
      },
      { onDeaf() {}, onTick() {}, onTicking() {} },
    );

    /** Without the band. */
    let isWon = false;
    let part: Part | undefined;
    let rule: TimeRule = keeper.rule();
    /** What the child wants to strike, and what the microphone will tell. */
    let wanted: { at: number; stroke: Stroke; note: Expected }[] = [];
    let coming: Struck[] = [];
    /** All since the beginning of the try, and shortly before it. */
    let struck: Struck[] = [];
    /** Since then, the child itself has made a mistake, so what comes after it may be taken for another note. */
    let hasErred = false;
    /** A mistake was told, so in a song the music has to stop. */
    let hasToStop = false;
    /** Without a beat: what is still to be found. */
    let open: { note: Expected; at: number } | undefined;
    /** Its right key was struck and clearly heard, so by then the game has to answer. */
    let answerBy: { note: Expected; at: number } | undefined;
    /** With a beat: when the first note was due, or that at which the beat waited, and the moments of the others, as the child has planned them. */
    let anchor = 0;
    const planned = new Map<Expected, number>();
    /** When something was due which it leaves out, or strikes only later. */
    const skipped = new Set<number>();
    /** Which notes of the phrase were really played well since the music had to stop. */
    let clean = new Set<string>();
    const tries = new Map<number, number>();
    let last: { part: Part; change: AnyChange | undefined } | undefined;
    /** Phrases of the concert which were won in the midst of this try. */
    let wonInTry = 0;
    let wrongEver = JSON.stringify(rules.state).match(/"(helped|missed)":\[[^\]]*[1-9]/) !== null;
    let count = 0;
    let nextNonsense = 1;
    let leavesAt = Infinity;
    let unplugAt = Infinity;

    const place = () => `${one} on ${sitting.day} after ${now().toFixed(1)} s, phrase ${part?.phrase}, ${part?.do}, ${part?.tempo ?? "no"} beats a minute, ${part?.passage.notes.map(({ keys }) => keys).join(" ")}`;
    const bad = (text: string) => problem(place(), text);
    const beat = () => (part?.tempo === undefined ? undefined : 60 / part.tempo);
    const nameOf = (note: Expected) => (isWithBeat && part?.do === "play" ? `${one} ${part.phrase + note.phrase}` : `${one} ${note.keys}`);
    /** The same note in the whole phrase and in its half. */
    const written = (note: Expected) => (note.notes.length > 0 ? `${SONG.phrases.findIndex(({ notes }) => notes.includes(note.notes[0]))} ${note.notes[0].start}` : `${note.index}`);
    const strokesFor = (note: Expected, since: number): Stroke[] => robot.strikes?.({ sublevel: one, note, part: part!, beat: beat(), since, seen: seen.get(nameOf(note)) ?? 0, seenInAll: seen.get(one) ?? 0, random }) ?? [{ what: note.keys === "clap" ? "clap" : note.keys[0] }];
    const thinks = () => {
      const [least, most] = robot.thinks ?? [0.5, 1.2];
      return least + (most - least) * random();
    };

    function plan(note: Expected, due: number): void {
      wanted = wanted.filter((other) => other.note !== note);
      planned.set(note, due);
      const strokes = strokesFor(note, due - anchor);
      if (strokes.length === 0 || strokes.some(({ late = 0 }) => late >= NEVER_A_MISTAKE)) skipped.add(due);
      for (const stroke of strokes) wanted.push({ at: due + (stroke.late ?? 0), stroke, note });
    }

    function strike(what: Played["what"], late: number, note: Expected | undefined, at = now()): void {
      const luck = source === "microphone" ? random() : 1;
      const heard = luck < (robot.unheard ?? 0) ? "not" : luck < (robot.unheard ?? 0) + (robot.unclear ?? 0) ? "unclearly" : "clearly";
      const isRight = note !== undefined && (note.keys === "clap" ? what === "clap" : note.keys.includes(what as number));
      const one: Struck = { what, seconds: at + (source === "microphone" ? loop : TO_THE_EAR) + habit, late, isRight, note, heard };
      struck.push(one);
      if (!isRight || Math.abs(late) >= NEVER_A_MISTAKE) hasErred = true;
      coming.push(one);
    }

    function hear(event: GameEvent): void {
      if (event.what === "beat") {
        // At first, the whole phrase is planned by the count-in; after a wait, all goes on from there.
        if (event.countIn > 0) anchor = event.beat.secondsAt(part!.passage.notes[0].start);
        for (const note of part!.passage.notes) if (event.countIn > 0) plan(note, event.beat.secondsAt(note.start));
      }
      if (event.what === "ask") {
        if (hasToStop) bad("the music goes on after a mistake");
        if (event.due === undefined) {
          if (open !== undefined && open.note !== event.note) bad(`it moves on, though ${open.note.keys} was not played`);
          open = { note: event.note, at: now() + thinks() };
          return;
        }
        // The beat has waited, so all which is still to come moves.
        const shift = event.due - (planned.get(event.note) ?? event.due);
        if (Math.abs(shift) > 0.01) {
          anchor = event.due;
          for (const note of part!.passage.notes.slice(event.note.index)) plan(note, planned.get(note)! + shift);
        }
      }
      if (event.what === "verdict") judge(event);
      if (event.what === "changed") {
        if (event.change === "phrase won") checkWon(part!.phrase + wonInTry++, part!);
        part = event.part;
      }
    }

    /** How far off the beat is still in time, in seconds. Claps have more in the first level, which is the one played here (docs/TIMING.md). */
    function allowed(): number {
      const usual = rule.tolerance(beat()!);
      return choice.kind === "clapping" ? Math.max(usual, 0.375 * beat()!) : usual;
    }

    function judge({ how, note, verdict }: GameEvent & { what: "verdict" }): void {
      const { result, played } = verdict;
      if ([...skipped].some((due) => due < now())) hasErred = true;
      const heard = struck.filter(({ seconds }) => played.some((one) => Math.abs(one.seconds - seconds) < 1e-6));
      if (how === "right") {
        if (open?.note === note) open = undefined;
        if (note !== undefined && !heard.some(({ what, heard: clearly }) => clearly === "clearly" && (note.keys === "clap" || note.keys.includes(what as number)))) bad(`${note.keys} was called right, but nobody has struck it`);
        if (note !== undefined && result === "right" && part?.do === "play") {
          if (heard.some(({ seconds, late }) => Math.abs(late) <= allowed() + LEARNT || Math.abs(seconds - planned.get(note)! - loop) <= allowed() + LEARNT)) clean.add(written(note));
          else bad(`${note.keys} was called in time, but it was ${heard.map(({ late }) => late.toFixed(2))} s late`);
        }
        return;
      }
      if (how === "unsure") {
        sitting.unsure++;
        if (open !== undefined) open.at = now() + 1 + thinks();
        return;
      }
      sitting.mistakes++;
      hasToStop = part?.do === "play" && choice.kind !== "clapping";
      wrongEver = true;
      for (const name of [one, ...(note === undefined ? [] : [nameOf(note)])]) seen.set(name, (seen.get(name) ?? 0) + 1);
      if (open !== undefined) open.at = now() + 2 + thinks();
      // The most important promise: DESIGN.md, sections 1 and 4. What was not heard at all may be asked for again, and counts at the second time.
      if (robot.nonsense !== undefined || hasErred) return;
      const isUnheard = result === "missing" && struck.some((one) => one.note === note && one.heard !== "clearly");
      if (!isUnheard) bad(`all was played right and in time, but ${note?.keys} was called ${result}; heard was ${played.map(({ what }) => what).join(" and ") || "nothing"}`);
    }

    /** A phrase is won only by whoever has really played each of its notes, without any help. */
    function checkWon(phrase: number, { tempo }: Part): void {
      if (!isWithBeat) return;
      const { tempo: tempos, notes } = SONG.phrases[phrase];
      const full = tempos[choice.kind === "concert" ? "song" : "slow"];
      if (part!.showKeys || part!.soundsFirst || part!.countAlong || (tempo !== undefined && tempo < full - 1e-6)) bad("won, but with help");
      const missing = notes.filter(({ start }) => !clean.has(`${phrase} ${start}`));
      if (missing.length > 0) bad(`won, but ${missing.length} of ${notes.length} notes were not played well`);
      for (const { start } of notes) clean.delete(`${phrase} ${start}`);
      failures.delete(`${one} ${phrase}`);
      tries.delete(phrase);
    }

    /** The help comes and goes as in the table of DESIGN.md, section 4. */
    function checkHelp(next: Part): void {
      const { showKeys, soundsFirst, passage } = next;
      if (one === "eye" || one === "ear") {
        if (showKeys && !wrongEver) bad("the keys are shown, though nothing was wrong");
        return;
      }
      if (next.do !== "play" || next.tempo === undefined) return;
      const { tempo: tempos, notes } = SONG.phrases[next.phrase];
      const share = next.tempo / tempos[choice.kind === "concert" ? "song" : "slow"];
      const isHalf = passage.notes.length < notes.length;
      if (share < 1 - 1e-6) report.help.slower++;
      if (isHalf) report.help.halves++;
      if (showKeys) report.help.keys++;
      if (soundsFirst) report.help.foxFirst++;
      const isSame = last?.part.phrase === next.phrase;
      const tried = failures.get(`${one} ${next.phrase}`) ?? 0;
      const hasHelp = share < 1 - 1e-6 || isHalf || showKeys || soundsFirst || next.countAlong;
      if (isSame && FAILED.includes(last!.change)) {
        const isClapped = choice.kind === "clapping";
        const isDue = isClapped
          ? (tried < 2 || soundsFirst) && (tried < 3 || share < 0.81) && (tried < 4 || isHalf)
          : (tried < 2 || share < 0.81) && (tried < 3 || share < 0.66) && (tried < 4 || isHalf) && (tried < 5 || (showKeys && soundsFirst));
        if (!isDue) bad(`after ${tried} tries which went wrong, too little help`);
        if (tried >= 6 && tried % 3 === 0 && last!.change !== "offer") bad(`after ${tried} tries which went wrong, no break is offered`);
        if (hasHelp && tried < 2) bad(`help after only ${tried} tries which went wrong`);
      }
      if (isSame && last!.change === "less help" && amountOf(next) >= amountOf(last!.part)) bad("it went well, but the help stays");
      if (next.wins === hasHelp) bad(hasHelp ? "with help, it could be won" : "without help, it could not be won");
    }
    const amountOf = ({ showKeys, soundsFirst, tempo = 0, passage }: Part) => (showKeys ? 1 : 0) + (soundsFirst ? 1 : 0) + (100 - tempo / 2) + (passage.notes.length < SONG.phrases[last!.part.phrase].notes.length ? 1 : 0);

    const onKept = keeperOf({ rules, time: keeper, watcher, phrases: song?.phrases.length, progress: kept.progress }, keeping);
    let answers = 0;
    let wonUntilNow = progressOf(rules, song?.phrases.length)?.won ?? 0;
    const talker = talks ? new Talker(randomNumbers(seed + 1000 * report.sittings.length), clock, air, bad) : undefined;
    const frame: Frame = new Frame({
      rules, air, keeper, now,
      voice: talker?.voice,
      games: [
        ...(talker === undefined ? [] : [talker.game]),
        {
          begin(next) {
            checkHelp(next);
            part = next;
            rule = keeper.rule();
            [wanted, open, wonInTry] = [[], undefined, 0];
            struck = struck.filter(({ seconds }) => seconds > now() - 2);
            answerBy = undefined;
            planned.clear();
            skipped.clear();
            [hasErred, hasToStop] = [false, false];
            if (next.do !== "hear") sitting.tries++;
            if (next.do === "play") {
              tries.set(next.phrase, (tries.get(next.phrase) ?? 0) + 1);
              sitting.most = Math.max(sitting.most, tries.get(next.phrase)!);
            }
            if (robot.leaves !== undefined && random() < robot.leaves) leavesAt = now() + 12 * random();
            unplugAt = robot.unplugged !== undefined && next.do !== "hear" && random() < robot.unplugged ? now() + 8 * random() : Infinity;
          },
          hear,
          over(change) {
            const { phrase } = part!;
            if (part!.do === "play") {
              const { phrase: lastPhrase } = part!.passage.notes.at(-1)!;
              if (change === "phrase won" || change === "all won") for (let i = phrase + wonInTry; i <= phrase + lastPhrase; i++) checkWon(i, part!);
              // In the concert, it may have gone wrong only after some phrases were won.
              const at = `${one} ${phrase + wonInTry}`;
              if (FAILED.includes(change)) failures.set(at, (failures.get(at) ?? 0) + 1);
              // The music goes on only over what was not clear; else, all has to be right anew.
              if (change !== "not sure") clean = new Set();
              last = { part: part!, change };
            }
            if ((change === "won" || change === "all won") && part!.do === "find" && part!.showKeys) bad("won, but with the keys shown");
            open = answerBy = undefined;
            wanted = wanted.filter(({ at }) => at < now() + PLAYS_ON);
            return 1.2;
          },
        },
        ...(watcher === undefined ? [] : [watcher]),
      ],
      sound({ notes }, beat) {
        const ends = notes.map(({ start, length }) => beat.secondsAt(start + length));
        const starts = notes.map(({ start }) => beat.secondsAt(start) + loop);
        own.push(...starts);
        const one = {
          start: beat.start,
          end: Math.max(beat.start, ...ends),
          stop() {
            one.end = Math.min(one.end, now());
            own = own.filter((at) => !starts.includes(at) || at <= now() + loop);
          },
        };
        return one;
      },
      written: song?.written,
      onChange(change) {
        onKept(change);
        if (change === "all won") isWon = true;
        const progress = progressOf(rules, song?.phrases.length);
        if (change === "phrase won" && (progress?.won ?? 0) <= wonUntilNow) bad(`a phrase was won, but there are still ${progress?.won}`);
        wonUntilNow = progress?.won ?? wonUntilNow;
        checkPlace(change);
        const stored = store.level(LEVEL).begun[one]?.state.progress;
        if (progress !== undefined && stored !== undefined && stored.won < progress.won) bad(`${progress.won} are won, but ${stored.won} are kept`);
      },
    });
    const wonBefore = wonUntilNow;
    if (wonBefore < (unfinished.get(one) ?? 0)) bad(`${unfinished.get(one)} were won the last time, but it begins with ${wonBefore}`);
    if (kept.rules === undefined) for (const phrase of SONG.phrases.keys()) failures.delete(`${one} ${phrase}`);
    else if (wonBefore > 0 && wonBefore === kept.progress?.of) isWon = true;
    if (listens) frame.setHeardUntil(0);
    frame.start();
    while (now() < 60 * minutes) {
      clock.currentTime += PICTURE;
      const { status } = frame;
      if (status.is === "done") {
        sitting.isDone = true;
        break;
      }
      if (status.is === "offer") {
        sitting.offers++;
        if (talker?.voice.isBusy === true) bad("the question comes before the fox has finished");
        if (talker !== undefined) talker.mayStop = true;
        const answer = (["again", "game", "break"] as const satisfies Answer[])[answers++ % 3];
        frame.answer(answer);
        // A break may be a short one, or for today.
        if (answer === "break") {
          if (robot.leaves !== undefined) break;
          frame.resume();
        }
        if (talker !== undefined) talker.mayStop = false;
      }
      if (now() >= leavesAt) break;
      if (now() >= unplugAt && ["playing", "between"].includes(frame.status.is)) {
        unplugAt = Infinity;
        report.unplugged++;
        if (talker !== undefined) talker.mayStop = true;
        frame.pause();
        if (talker !== undefined) talker.mayStop = false;
        [wanted, coming, open, answerBy] = [[], [], undefined, undefined];
        clock.currentTime += UNPLUGGED;
        frame.resume();
        continue;
      }
      if (robot.nonsense !== undefined) {
        if (now() >= nextNonsense) {
          nextNonsense = now() + robot.nonsense.every;
          const what = robot.nonsense.strike(random, count++);
          if (what !== undefined) strike(what, 0, undefined);
        }
      } else {
        for (const { stroke, note, at } of wanted.filter((one) => one.at <= now())) strike(stroke.what, stroke.late ?? 0, note, at);
        wanted = wanted.filter(({ at }) => at > now());
        // Nobody answers while the game still sounds.
        if (open !== undefined && air.isSounding) open.at = Math.max(open.at, now() + 0.5);
        if (open !== undefined && now() >= open.at) {
          for (const { what } of strokesFor(open.note, 0)) strike(what, 0, open.note);
          open.at = now() + PATIENCE;
        }
      }
      const told = now() - (listens ? TOLD_AFTER : 0);
      for (const at of own.filter((at) => at <= told)) {
        air.addOnset({ range: "keys", seconds: at });
        if (listens) frame.addOnset(at);
      }
      own = own.filter((at) => at > told);
      for (const sound of coming.filter(({ seconds }) => seconds <= told + (listens ? 0 : TO_THE_EAR + 0.1))) tell(sound);
      coming = coming.filter(({ seconds }) => seconds > told + (listens ? 0 : TO_THE_EAR + 0.1));
      if (listens) frame.setHeardUntil(told);
      frame.update();
      if (answerBy !== undefined && open?.note !== answerBy.note) answerBy = undefined;
      if (answerBy !== undefined && now() > answerBy.at) {
        bad(`${answerBy.note.keys} was struck and heard, but nothing happens`);
        answerBy = undefined;
      }
    }
    if (!sitting.isDone) checkPlace("left");
    if (!sitting.isDone && now() >= 60 * minutes && robot.nonsense === undefined) bad(`stuck for ${minutes} minutes`);
    sitting.seconds = now();
    if (talker !== undefined) {
      if (sitting.isDone && talker.voice.isBusy) bad("the game closes before the fox has finished");
      talker.mayStop = !sitting.isDone;
    }
    // The button, or the battery is empty.
    if (sitting.isDone || random() < 0.5) frame.stop();
    report.said += talker?.said ?? 0;
    report.hushed += talker?.hushed ?? 0;
    if (isWon || sitting.isDone) unfinished.delete(one);
    else unfinished.set(one, progressOf(rules, song?.phrases.length)?.won ?? 0);
    if (sitting.isDone) forget(store, LEVEL, one);
    return sitting;

    /** If the page were closed now: would it open at the same place, with the same help? */
    function checkPlace(when: string): void {
      const state = store.level(LEVEL).begun[one]?.state;
      // In the concert, a phrase is won in the midst of a try, and what comes next is known only at its end.
      if (state === undefined || rules.next.do === "offer" || (choice.kind === "concert" && (when === "phrase won" || when === "left"))) return;
      const told = ({ next }: Rules) => JSON.stringify("passage" in next ? [next.do, next.phrase, next.passage.notes.map(({ keys, start }) => [keys, start]), next.tempo, next.showKeys, next.countAlong, next.soundsFirst, next.wins, next.glows?.index, next.progress] : next.do);
      const [here, there] = [told(rules), told(rulesOf(choice, state.rules))];
      if (here !== there) bad(`at "${when}" the child is at ${here}, but would go on at ${there}`);
    }

    function tell({ what, seconds, heard, isRight, note }: Struck): void {
      if (listens && what !== "clap") frame.addOnset(seconds);
      const isDeaf = air.spans.some(({ from, until }) => seconds >= from && seconds <= until);
      // What is clear is also heard over the voice.
      const isOverVoice = source === "microphone" && isOnlyVoice(air.spans, seconds);
      if (heard === "not" || (source === "microphone" && isDeaf && !isOverVoice)) return;
      if (heard === "unclearly") frame.addUnclear(seconds);
      else frame.add({ what: what === "clap" && robot.midi === true ? ANY_KEY : what, seconds, certainty: 0.95, source, ...(isOverVoice ? { isOverVoice } : {}) });
      if (heard === "clearly" && isRight && note !== undefined && open?.note === note) answerBy ??= { note, at: now() + ANSWERS_WITHIN };
    }
  }
}
