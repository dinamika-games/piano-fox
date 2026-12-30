// The rules of "Fox detective, case 5: the unknown song" (DESIGN.md, section 3): the child plays notes without knowing what they are, hears them once
// as a whole, and then tells which song it was, by one of several pictures. A tap on a picture plays its song, and costs nothing; only what the child
// takes then is its answer. The choices are in docs/GAMES.md, "Case 5: the unknown song". Knows no browser.

import type { Song } from "../music/song.ts";
import type { Clues } from "./cases.ts";
import { MOST_UNSURE, type Trouble } from "./doubt.ts";
import { Choosing } from "./lineups.ts";
import type { Passage } from "./passage.ts";
import { STUCK } from "./repetition.ts";
import type { RoundChange } from "./rounds.ts";
import { endingOf, type News, type Tell, type Try } from "./try.ts";
import { Waiting } from "./waiting.ts";

export interface SongRiddle {
  /** Its beginning, one phrase, and nothing else is on the screen. */
  song: Song;
  passage: Passage;
  /** The pictures to choose from, by their names, and what each of them sounds. */
  pictures: readonly string[];
  versions: readonly Passage[];
  /** Beats a minute, for each of them: as fast as one knows it. */
  tempos: readonly number[];
  /** Which one it is. */
  truth: number;
}

export interface UnknownSongsOptions {
  /** So many are to be found. */
  count: number;
  /** All keys which may be asked for. */
  keys: readonly number[];
  /** A riddle for the place `number`, from 0 on. `helped`: how often one was not solved here; `used`: the riddles of this game so far. Its name is plain text, to be kept. */
  draw(place: { number: number; helped: number; used: readonly string[] }, random: () => number): string;
  /** `undefined`: there is none of this name, e.g., as the songs have changed. */
  riddleOf(name: string): SongRiddle | undefined;
  /** From 0 to 1, as `Math.random`. */
  random?: () => number;
}

/** In seconds: if nothing is chosen for so long, the unknown song sounds again; at most so many times. */
const REMINDS_AFTER = 15;
const MOST_REMINDERS = 3;
/** Who comes to the same place so often again finds one wrong picture less there. */
const FEWER_AFTER = 2;

/** Plain data, to be kept with the session of the child. */
export interface UnknownSongsState {
  /** The places which are not solved yet, in the order in which they come. */
  open: number[];
  /** For each place, how often it was not solved. */
  helped: number[];
  /** All riddles until now; the last one is that of the first open place. */
  used: string[];
  /** The pictures whose songs were found. */
  found: string[];
  /** "play": the child plays; "hear": it hears what it has played; "choose": the game waits for it. */
  step: "play" | "hear" | "choose";
  /** The picture which was tapped. At "hear", its song sounds. */
  front?: number;
  /** The wrong pictures which are away: those which the child took, and `fewer` from the start. */
  gone: number[];
  fewer: number;
  /** The next key is shown. */
  keys: boolean;
}

export class UnknownSongs {
  private readonly options: UnknownSongsOptions;
  private readonly random: () => number;
  private now: UnknownSongsState;
  private current: Try | undefined;
  /** The picture in front was taken as the answer. */
  private isTaken = false;
  /** Wrong keys in a row at one note. */
  private wrong = 0;
  /** So many times in a row "not sure". */
  private doubts = 0;
  private doubt: Trouble | undefined;
  private reminders = 0;

  constructor(options: UnknownSongsOptions, state?: unknown) {
    this.options = options;
    this.random = options.random ?? Math.random;
    const open = Array.from({ length: options.count }, (_, i) => i);
    this.now = restored(state, options) ?? this.drawn({ open, helped: open.map(() => 0), used: [], found: [] });
  }

  /** `undefined`: all are found. */
  get riddle(): SongRiddle | undefined {
    const { open, used } = this.now;
    return open.length === 0 ? undefined : this.options.riddleOf(used[used.length - 1]);
  }

  get step(): UnknownSongsState["step"] {
    return this.now.step;
  }

  get front(): number | undefined {
    return this.now.front;
  }

  /** The pictures which may still be chosen. */
  get left(): readonly number[] {
    return (this.riddle?.pictures ?? []).map((_, i) => i).filter((i) => !this.now.gone.includes(i));
  }

  get found(): readonly string[] {
    return [...this.now.found];
  }

  get progress(): { won: number; of: number } {
    const { count } = this.options;
    return { won: count - this.now.open.length, of: count };
  }

  /** From 1 on, one sees where the tones of a picture lie beside the notes. What helped the last time is there from the start. */
  get clues(): Clues {
    return Math.min(1, this.helped + this.mistaken) as Clues;
  }

  get showKeys(): boolean {
    return this.now.keys;
  }

  /** If the right picture is taken now, the song is found. Wrong keys do not matter: whoever has played to the end has found them. */
  get wins(): boolean {
    return this.mistaken <= Math.max(0, this.helped - 1);
  }

  get trouble(): Trouble | undefined {
    return this.doubt;
  }

  get state(): UnknownSongsState {
    return structuredClone(this.now);
  }

  /**
   * This picture sounds, or, without a number, the unknown song once more. That costs nothing. `takes`: this picture is the answer. Returns whether it is
   * possible: never before the child has played.
   */
  choose(picture?: number, takes = false): boolean {
    const { now } = this;
    if (this.riddle === undefined || now.step === "play" || this.isTaken) return false;
    if (picture !== undefined && !this.left.includes(picture)) return false;
    if (takes && picture === undefined) return false;
    now.front = picture;
    now.step = takes ? "choose" : "hear";
    this.isTaken = takes;
    return true;
  }

  /** `listens`: a try in which the game plays this, and nobody is judged. */
  newTry(listens: (sounds: Passage, tempo: number) => Try): Try | undefined {
    const { riddle, now: { step, front } } = this;
    if (riddle === undefined) return (this.current = undefined);
    if (this.isTaken) return (this.current = new Taken());
    if (step === "play") return (this.current = new Waiting(riddle.passage));
    const sounds = front ?? riddle.truth;
    if (step === "hear") return (this.current = listens(riddle.versions[sounds], riddle.tempos[sounds]));
    return (this.current = new Choosing(front === undefined && this.reminders < MOST_REMINDERS ? REMINDS_AFTER : Infinity));
  }

  /** All news of the try. "Heard": it goes on, and nothing was judged. "More help": it was another song. */
  hear(news: News): RoundChange | "more help" | "heard" | undefined {
    if (news.what === "verdict") return this.now.step === "play" ? this.judge(news) : undefined;
    if (news.what !== "end") return undefined;
    const { current, now } = this;
    this.wrong = this.doubts = 0;
    this.doubt = undefined;
    if (news.ending.open.length > 0) return "stopped";
    if (current instanceof Taken) return current.isOver ? this.onTaken() : "stopped";
    if (current instanceof Choosing) {
      if (!current.isOver) return "stopped";
      this.reminders++;
      now.step = "hear";
      return "heard";
    }
    now.step = now.step === "play" ? "hear" : "choose";
    now.keys = false;
    return "heard";
  }

  /** Only for an adult. */
  skip(): void {
    this.now.open.shift();
    this.drawNext();
  }

  private get helped(): number {
    const { helped, open } = this.now;
    return helped[open[0]] ?? 0;
  }

  /** So many wrong pictures the child has taken. */
  private get mistaken(): number {
    return this.now.gone.length - this.now.fewer;
  }

  private judge({ verdict: { result, doubt } }: News & { what: "verdict" }): RoundChange | undefined {
    const { now } = this;
    this.doubts = result === "not sure" ? this.doubts + 1 : 0;
    if (result === "not sure") {
      if (this.doubts !== MOST_UNSURE) return undefined;
      this.doubt = doubt?.why ?? "unclear";
      return "hard to hear";
    }
    this.doubt = undefined;
    if (result === "wrong") {
      this.wrong++;
      if (now.keys || this.wrong < STUCK) return undefined;
      now.keys = true;
      return "show keys";
    }
    this.wrong = 0;
    if (!now.keys) return undefined;
    // It was only for this note.
    now.keys = false;
    return "less help";
  }

  private onTaken(): RoundChange | "more help" {
    const { now, riddle } = this;
    this.isTaken = false;
    this.reminders = 0;
    if (riddle === undefined || now.front === undefined) return "stopped";
    if (now.front !== riddle.truth) {
      now.gone.push(now.front);
      now.front = undefined;
      // Now one compares anew.
      now.step = "hear";
      return "more help";
    }
    const { wins } = this;
    const [place] = now.open;
    now.open.shift();
    if (wins) now.found.push(riddle.pictures[riddle.truth]);
    else {
      now.helped[place]++;
      now.open.push(place);
    }
    this.drawNext();
    return !wins ? "helped" : now.open.length === 0 ? "all won" : "won";
  }

  private drawNext(): void {
    this.reminders = 0;
    this.isTaken = false;
    this.now = this.drawn(this.now);
  }

  private drawn({ open, helped, used, found }: Pick<UnknownSongsState, "open" | "helped" | "used" | "found">): UnknownSongsState {
    const begun = { open, helped, used, found, step: "play", gone: [], fewer: 0, keys: false } as const;
    if (open.length === 0) return { ...begun, gone: [] };
    const [number] = open;
    const name = this.options.draw({ number, helped: helped[number], used }, this.random);
    const { pictures = [], truth } = this.options.riddleOf(name) ?? {};
    const gone = helped[number] >= FEWER_AFTER ? pictures.flatMap((_, i) => (i === truth ? [] : [i])).slice(0, 1) : [];
    return { ...begun, used: [...used, name], gone, fewer: gone.length };
  }
}

/** The answer is given, and there is only to be seen whether it was the right one. */
class Taken implements Try {
  readonly kind = "free";
  isOver = false;
  private tell: Tell = () => {};
  private since = 0;
  private ended = false;

  start(seconds: number, tell: Tell): void {
    this.tell = tell;
    this.since = seconds;
  }

  add(): void {}

  addUnclear(): void {}

  addLost(): void {}

  setQuiet(): void {}

  advance(): void {
    if (this.ended) return;
    this.isOver = true;
    this.stop();
  }

  stop(): void {
    if (this.ended) return;
    this.ended = true;
    this.tell({ what: "end", ending: endingOf([], [], this.since) });
  }
}

/** Whatever is damaged begins anew. */
function restored(state: unknown, { count, riddleOf }: UnknownSongsOptions): UnknownSongsState | undefined {
  const { open, helped, used, found, step, front, gone, fewer, keys } = (typeof state === "object" && state !== null ? state : {}) as Partial<Record<keyof UnknownSongsState, unknown>>;
  const isCount = (one: unknown): one is number => Number.isInteger(one) && (one as number) >= 0;
  const areNames = (all: unknown): all is string[] => Array.isArray(all) && all.every((one) => typeof one === "string");
  if (!Array.isArray(open) || new Set(open).size !== open.length || !open.every((one) => isCount(one) && one < count)) return undefined;
  if (!Array.isArray(helped) || helped.length !== count || !helped.every(isCount) || !areNames(used) || !areNames(found)) return undefined;
  const kept = { open: [...open], helped: [...helped], used: [...used], found: [...found] };
  if (open.length === 0) return { ...kept, step: "play", gone: [], fewer: 0, keys: false };
  const riddle = riddleOf(used.at(-1) ?? "");
  if (riddle === undefined) return undefined;
  const isPicture = (one: unknown): one is number => isCount(one) && one < riddle.pictures.length;
  // NOTE: The true one never goes away, or there would be no way on.
  const isGood = Array.isArray(gone) && new Set(gone).size === gone.length && gone.every((one) => isPicture(one) && one !== riddle.truth) && isCount(fewer) && fewer <= gone.length;
  if (!isGood || (step !== "play" && step !== "hear" && step !== "choose")) return { ...kept, step: "play", gone: [], fewer: 0, keys: false };
  return { ...kept, step, gone: [...gone], fewer, keys: keys === true, ...(step !== "play" && isPicture(front) && !gone.includes(front) ? { front } : {}) };
}
