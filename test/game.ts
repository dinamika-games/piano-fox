// A made-up game around the rules, for tests which look at the whole way at once: events → decision → judge →
// repetition or rounds → what comes next. It uses the rules as docs/JUDGE.md tells a game to.
//
// `playedInTime` and `playedInOrder` are the other half: they look only at the events and at the beat, never at a verdict, and tell
// by themselves which notes were played. So a fault of the rules cannot hide itself.

import { THRESHOLDS } from "../src/hearing/decision.ts";
import type { Played, Source } from "../src/input/played.ts";
import type { Beat } from "../src/judge/beat.ts";
import { Echo } from "../src/judge/echo.ts";
import { Judge } from "../src/judge/judge.ts";
import { type Expected, type Passage, passageOf, passageOfKeys } from "../src/judge/passage.ts";
import { Repetition } from "../src/judge/repetition.ts";
import { type Rhythm, RhythmRepetition } from "../src/judge/rhythm.ts";
import { Rounds } from "../src/judge/rounds.ts";
import { PLAIN_TIME, type TimeRule, wayOf } from "../src/judge/timing.ts";
import type { Ending, News, Try } from "../src/judge/try.ts";
import { Waiting } from "../src/judge/waiting.ts";
import { readSong, type Song } from "../src/music/song.ts";
import { loadSong } from "../src/music/songs.ts";

export function madeUpSong(music: string, { meter = "4/4", slow = 80, tempo = "1/4=108", hands = 1 } = {}): Song {
  const voices = hands === 1 ? "V:RH clef=treble" : "%%score {RH | LH}\nV:RH clef=treble\nV:LH clef=bass";
  const top = "%abc-2.1\nX:101\nT:Made up\nC:Trad.\nO:Nowhere\nB:Nothing\nZ:abc-copyright CC0 1.0\n%%piano-fox:world 1\n%%piano-fox:level 1";
  return readSong("made-up.abc", `${top}\n%%piano-fox:slow-tempo ${slow}\nM:${meter}\nL:1/4\nQ:${tempo}\n${voices}\nK:C\n${music}`);
}

/** Songs with all which makes it hard to tell which note was meant. */
export const SONGS: Readonly<Record<string, Song>> = {
  "Hot Cross Buns": await loadSong(1, 1),
  "eighths on one key, with an upbeat": madeUpSong("[V:RH] G/G/ | C C/C/ D z | E3\n[V:RH] D | C2 z D/D/ | C3 |]"),
  "quick, in 3/4": madeUpSong("[V:RH] C E D | C3 |\n[V:RH] E E/D/ C | D3 |]", { meter: "3/4", slow: 120, tempo: "1/4=150" }),
  "in 6/8": madeUpSong("[V:RH] C/D/E/ D3/ | C3 |\n[V:RH] E E/ D D/ | C3 |]", { meter: "6/8", slow: 60, tempo: "3/8=80" }),
};
export const TWO_HANDS = madeUpSong("[V:RH] E2 D2 | C4 |\n[V:LH] C,2 G,,2 | C,4 |\n[V:RH] C2 D2 | E4 |]\n[V:LH] C,2 G,,2 | C,4 |]", { hands: 2 });

/** The same key again and again, so only the time tells which note was meant. */
export const ONE_KEY = madeUpSong("[V:RH] C C C C |]");

/** From the lengths in beats; a rest is negative. */
export function rhythm(...lengths: number[]): Passage {
  const notes: Expected[] = [];
  let start = 0;
  for (const length of lengths) {
    if (length > 0) notes.push({ index: notes.length, keys: "clap", start, length, notes: [], phrase: 0 });
    start += Math.abs(length);
  }
  return { notes, length: start, beatsPerBar: 4, upbeat: 0 };
}
export const RHYTHMS: readonly Rhythm[] = [
  { passage: rhythm(1, 1, 1, -1, 1, 1, 1, -1), tempo: 80 },
  { passage: rhythm(1, 0.5, 0.5, 2, -1, 1, 0.5, 0.5, 1), tempo: 100 },
];
const [G, E, D, C] = [67, 64, 62, 60];
/** The last one has a chord, and the same key again. */
export const TONES: readonly Passage[] = [passageOfKeys(E, D), passageOfKeys(C), withChord(passageOfKeys(D, D, C, G))];

function withChord(passage: Passage): Passage {
  return { ...passage, notes: passage.notes.map((note, i) => (i === 2 ? { ...note, keys: [C, E] } : note)) };
}

/** What comes to the game: a strike, or, without `what`, a sound which nobody knows. */
export interface Sound {
  seconds: number;
  what?: Played["what"];
  /** 0.99 if it is not given. */
  certainty?: number;
  source?: Source;
}

/** How a game is called here; `kind` tells which rules it has. */
export type Kind = "song" | "concert" | "reading" | "ear" | "clapping" | "woodpecker";
/** What all rules have in common for whoever plays. */
export interface Step {
  do: "play" | "notes" | "game" | "ask" | "ready" | "offer" | "done";
  phrase: number;
  passage?: Passage;
  wins?: boolean;
  showKeys?: boolean;
  part?: string;
}
type Rules = Repetition | RhythmRepetition | Rounds;

export class Game {
  readonly rules: Rules;

  constructor(
    readonly kind: Kind,
    readonly song: Song = SONGS["Hot Cross Buns"],
    state?: unknown,
    private readonly rhythms: readonly Rhythm[] = RHYTHMS,
  ) {
    if (kind === "song" || kind === "concert") this.rules = new Repetition(song, { concert: kind === "concert", state });
    else if (kind === "reading" || kind === "ear") this.rules = new Rounds(TONES, state);
    else this.rules = new RhythmRepetition(rhythms, { echo: kind === "woodpecker", state });
  }

  /** As if the page had been closed and opened again. */
  again(): Game {
    return new Game(this.kind, this.song, JSON.parse(JSON.stringify(this.rules.state)), this.rhythms);
  }

  get step(): Step {
    return this.rules.step as Step;
  }

  get state(): unknown {
    return this.rules.state;
  }

  /** The phrases which are won, by their number. */
  get won(): number[] {
    const { state } = this.rules;
    if ("finished" in state) return state.finished.map((_, i) => i);
    return TONES.map((_, i) => i).filter((i) => !state.open.includes(i));
  }

  /** All phrases, each as it has to be played in the end. */
  get phrases(): readonly Passage[] {
    if (this.kind === "song" || this.kind === "concert") return this.song.phrases.map((phrase) => passageOf(this.song, [phrase]));
    return this.kind === "reading" || this.kind === "ear" ? TONES : this.rhythms.map(({ passage }) => passage);
  }

  /** Any answer to the offer leads back to the same. */
  answer(number = 2): void {
    if (this.rules instanceof Repetition) this.rules.choose((["game", "break", "again"] as const)[number % 3]);
    else this.rules.goOn();
  }

  newTry(time: TimeRule): Try {
    const { rules, step } = this;
    if (!(rules instanceof Rounds)) return rules.newTry(time)!;
    const passage = step.passage!;
    return this.kind === "reading" ? new Waiting(passage) : new Echo({ sounds: passage, answer: passage, tempo: 90, answered: "waiting" });
  }
}

/** What the child does, and what the microphone makes of it. */
export interface Child {
  /** With a beat: all at once, on the clock of `beat`. */
  inTime(step: Step & { passage: Passage }, beat: Beat): Sound[];
  /** Without a beat: whenever this note is asked for, and again after "not sure"; the seconds are from now on. */
  asked(note: Expected, step: Step): Sound[];
}

/** How the events and the time come to the rules. Nothing of this may change what comes out. */
export interface Way {
  /** So much later the microphone tells of a strike; as long as nothing else is said, 0.3 s. */
  delay?: number;
  /** How far the clock goes each time, in seconds. */
  tick?: number;
  /** Changes the order in which the events arrive, or gives them twice. They then come long before their time. */
  mixed?: (sounds: Sound[]) => Sound[];
}

export interface Went {
  change: string | undefined;
  news: News[];
  ending: Ending;
  /** All which was told to the rules. */
  sounds: Sound[];
  /** Of the answer; `undefined` without a beat. */
  beat: Beat | undefined;
  /** It came to its end by itself. */
  isOver: boolean;
  /** When it was over on the clock of the page. */
  now: number;
}

/** Without a beat, nobody waits longer than this for a child. */
const MOST_SECONDS = 40;

/**
 * One step of the game. A child who does not come to its end is stopped, as if the page was closed; `most`: after so
 * many seconds. `lost`: the device was too slow, and what sounded between these moments never came.
 */
export function play(game: Game, child: Child, { from = 0, time = PLAIN_TIME, way = {}, most = MOST_SECONDS, lost }: { from?: number; time?: TimeRule; way?: Way; most?: number; lost?: readonly [from: number, to: number] } = {}): Went {
  const { delay = 0.3, tick = 0.25, mixed } = way;
  const { step } = game;
  const news: News[] = [];
  const sounds: Sound[] = [];
  let coming: Sound[] = [];
  let beat: Beat | undefined;
  let change: string | undefined;
  let ending: Ending | undefined;
  let now = from;
  let complete = from;
  /** The game sounds no more. */
  let quiet = from;

  const give = ({ seconds, what, certainty = 0.99, source = "microphone" }: Sound) => {
    if (what === undefined) judge.addUnclear(seconds);
    else judge.add({ what, seconds, certainty, source });
  };
  const take = (all: Sound[]) => {
    const more = lost === undefined ? all : all.filter(({ seconds }) => seconds < lost[0] || seconds > lost[1]);
    sounds.push(...more);
    if (mixed === undefined) coming = [...coming, ...more].sort((a, b) => a.seconds - b.seconds);
    else for (const sound of mixed(more)) give(sound);
  };
  const askChild = (note: Expected, seconds: number) => take(child.asked(note, step).map((sound) => ({ ...sound, seconds: seconds + sound.seconds })));
  const judge: Judge = new Judge((one) => {
    news.push(one);
    change = game.rules.hear(one) ?? change;
    if (one.what === "play") {
      quiet = one.beat.secondsAt(one.passage.length);
      judge.setQuiet(quiet);
    }
    if (one.what === "beat" && beat === undefined) {
      ({ beat } = one);
      take(child.inTime(step as Step & { passage: Passage }, beat));
    }
    // NOTE: It answers what it knows, so not before the microphone has told of the last strike.
    if (one.what === "ask" && beat === undefined) askChild(one.note, Math.max(complete, quiet));
    if (one.what === "verdict" && one.verdict.result === "not sure" && beat === undefined) askChild(one.verdict.note!, complete);
    if (one.what === "end") ({ ending } = one);
  });
  judge.begin(game.newTry(time), from);
  let isLossTold = lost === undefined;
  while (ending === undefined && now < from + most) {
    now += tick;
    // The microphone has told all until then. Whatever is asked in the midst of a leap was answered by then, too.
    for (complete = Math.min(complete + 0.1, now - delay); ; complete = Math.min(complete + 0.1, now - delay)) {
      const ready = coming.filter(({ seconds }) => seconds <= complete);
      coming = coming.filter(({ seconds }) => seconds > complete);
      if (!isLossTold && complete >= lost![0]) {
        isLossTold = true;
        judge.addLost(...lost!);
      }
      ready.forEach(give);
      if (beat === undefined || complete >= now - delay) judge.setTime(now, complete);
      if (complete >= now - delay || ending !== undefined) break;
    }
  }
  const isOver = ending !== undefined;
  if (!isOver) judge.stop();
  return { change, news, ending: ending!, sounds, beat, isOver, now };
}

/** Of a sound: whether it is clearly this key or a clap, as docs/DECISION.md asks for it. */
const isClear = ({ what, certainty = 0.99 }: Sound, key: Played["what"]) => what === key && certainty >= (key === "clap" ? THRESHOLDS.clap : THRESHOLDS.expected);

/** Keys which are struck together may come so far apart (DESIGN.md, section 9). */
const TOGETHER = 0.15;

/**
 * Which notes may count as played with this beat: each key was heard, and in time.
 *
 * `once`: each strike counts for one note only, so with fewer strikes than notes, some are not played.
 */
export function playedInTime(notes: readonly Expected[], sounds: readonly Sound[], beat: Beat, time: TimeRule, once: boolean): Set<Expected> {
  const tolerance = time.tolerance(beat.length) + 1e-6;
  const strikes = [...sounds].sort((a, b) => a.seconds - b.seconds);
  const used = new Set<Sound>();
  const played = new Set<Expected>();
  for (const note of notes) {
    const keys = note.keys === "clap" ? (["clap"] as const) : note.keys;
    const isFor = (sound: Sound, key: Played["what"]) => {
      // To clap, any key does as well.
      const isIt = key === "clap" && sound.source !== undefined && sound.source !== "microphone" ? sound.what !== undefined : isClear(sound, key);
      const delay = sound.what === undefined ? 0 : time.delay[wayOf({ what: sound.what, source: sound.source ?? "microphone" })];
      const late = sound.seconds - beat.secondsAt(note.start) - delay;
      return isIt && late >= -tolerance && late <= tolerance + (keys.length > 1 ? TOGETHER : 0);
    };
    const found = keys.map((key) => strikes.find((sound) => !used.has(sound) && isFor(sound, key)));
    if (found.includes(undefined)) continue;
    played.add(note);
    // The same strike told twice is still one.
    if (once) for (const sound of strikes) if (found.some((one) => one!.seconds === sound.seconds && one!.what === sound.what)) used.add(sound);
  }
  return played;
}

/**
 * Without a beat: how many of the notes were played one after the other, and how many clear wrong keys came before the last of
 * them. A key of one of the later notes does not count as wrong, as we may have missed what was between, nor does one struck twice.
 */
export function playedInOrder(notes: readonly Expected[], sounds: readonly Sound[]): { count: number; wrong: number } {
  const strikes = [...sounds].sort((a, b) => a.seconds - b.seconds);
  let count = 0;
  let wrong = 0;
  let since = -Infinity;
  for (const first of strikes) {
    if (count === notes.length) break;
    if (first.seconds < since || first.what === undefined) continue;
    const keys = notes[count].keys as readonly number[];
    const together = strikes.filter(({ seconds }) => seconds >= first.seconds && seconds <= first.seconds + (keys.length > 1 ? TOGETHER : 0));
    const found = keys.map((key) => together.find((sound) => isClear(sound, key)));
    if (!found.includes(undefined)) {
      count++;
      since = Math.max(...found.map((sound) => sound!.seconds)) + 0.01;
    } else if (first.what !== "clap" && (first.certainty ?? 0.99) >= THRESHOLDS.other && !keys.some((key) => ((first.what as number) - key) % 12 === 0)) {
      if (!notes.slice(Math.max(0, count - 1)).some((note) => (note.keys as readonly number[]).includes(first.what as number))) wrong++;
    }
  }
  return { count, wrong };
}

/** How many claps were heard while the rhythm lasted, from half a beat before the first one on. The echo of a clap is none. */
export function clapsHeard({ notes, length }: Passage, sounds: readonly Sound[], beat: Beat, time: TimeRule): number {
  const [from, to] = [beat.secondsAt(notes[0].start - 0.5) + time.delay.claps, beat.secondsAt(length - 0.5)];
  let last = -Infinity;
  let count = 0;
  for (const sound of [...sounds].sort((a, b) => a.seconds - b.seconds)) {
    if (!isClear(sound, "clap") || sound.seconds < from || sound.seconds > to || sound.seconds < last + 0.09) continue;
    count++;
    last = sound.seconds;
  }
  return count;
}

/** They play through many tries, and this computer may be busy: the longest time for a test, in milliseconds. */
export const LONG = 60_000;

/** All kinds of rules, with all the music above. */
export const GAMES: readonly [name: string, start: () => Game][] = [
  ...Object.entries({ ...SONGS, "two hands": TWO_HANDS }).flatMap(([name, song]): [string, () => Game][] => [
    [`a song: ${name}`, () => new Game("song", song)],
    [`the concert: ${name}`, () => new Game("concert", song)],
  ]),
  ...(["clapping", "woodpecker", "reading", "ear"] as const).map((kind: Kind): [string, () => Game] => [kind, () => new Game(kind)]),
];
export const isClapped = ({ kind }: Game) => kind === "clapping" || kind === "woodpecker";
export const hasNoBeat = ({ kind }: Game) => kind === "reading" || kind === "ear";
/** Without the notes and the short game after a mistake, which every child here finds. */
export const isTry = ({ step }: Game) => step.do === "play" || step.do === "ask";

/** One step with this child; the offer is always answered. */
export function go(game: Game, one: Child, number = 0): string | undefined {
  if (game.step.do !== "offer") return play(game, one).change;
  game.answer(number);
  return "answered";
}

