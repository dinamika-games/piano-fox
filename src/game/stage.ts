// The stage of all games: the landscape, the notes on it, and the fox in front. It is itself the first of the
// games which the frame tells everything, and does what all have in common; the game itself then adds its own
// pictures. How a game uses it: docs/GAMES.md.

import type { Beat } from "../judge/beat.ts";
import type { Expected, Passage } from "../judge/passage.ts";
import type { Hand } from "../music/abc.ts";
import { type HeadPlace, type LinePlace, Sheet } from "../music/sheet.ts";
import type { Song } from "../music/song.ts";
import type { Room } from "../music/layout.ts";
import { beatPictureAt } from "./beatpicture.ts";
import { createBeatView } from "./beatview.ts";
import { FoxActor, type Leg, type Point, type Where } from "./foxactor.ts";
import { type FoxPictures, wantsLessMotion } from "./foxpictures.ts";
import { FoxView } from "./foxview.ts";
import type { Game, GameEvent, Moment } from "./game.ts";
import { type LandscapeName, LANDSCAPES } from "./landscapes.ts";
import { createMeadow, type Meadow } from "./meadow.ts";
import type { Part } from "./rules.ts";
import { type HelpPlan, HELP_WISHES, LEAST_TAPPED, planHelp } from "./helpplan.ts";
import { groupsAround, layKeys } from "./pianokeys.ts";
import { tappedRange } from "./screenkeys.ts";
import { foxHeightFor, onHead, planStage, type StagePlan, type Track } from "./stageplan.ts";
import type { Pulse } from "../judge/pulse.ts";
import { Words } from "../voice/words.ts";
import "./stage.css";

export interface StageOptions {
  /** Of the world of this level; otherwise the meadow. */
  landscape?: LandscapeName;
  /** Without a song, there is only the landscape. */
  song?: Song;
  /** Only the rhythm of this hand, on one line. */
  rhythm?: Hand;
  /** With `rhythm`: `GameKind.track`. */
  track?: Track;
  /** As in `GameKind`. */
  room?: Room;
  upright?: boolean;
  keepsGround?: true;
  /** All of the song is played without a stop, as in the concert. */
  whole?: boolean;
  fingers: boolean;
  /** Which help there may be, and all keys which are ever asked for. */
  help?: { piano: boolean; hands: boolean; keys: readonly number[] };
  /** The present moment, as the frame tells it. */
  moment(): Moment;
  /** The beat, once there is a sound: `Air.pulse`. */
  pulse(): Pulse | undefined;
  /** As in `GameKind`. */
  foxHeight?(size: { width: number; height: number }): number;
  /** What `Stage.again`, `Stage.choose` and `Stage.press` do. */
  again?(): void;
  choose?(witness?: number, takes?: boolean): void;
  press?(key: number, event: PointerEvent): void;
  /** A tap on the words: the fox says them again. */
  sayAgain?(): void;
}

/** Without notes, the fox is so high, as a part of the screen, and at most so many pixels. */
const FOX_SHARE = 0.24;
const LARGEST_FOX = 190;
/** Where on the ground the fox stands on the grass, from its lower edge. */
const GRASS = 0.42;
/** Without a beat, the landscape needs so long for a step; in seconds. */
const STROLL = 1;

/** What a game tells the fox. All comes at the present moment. */
export interface Fox {
  /**
   * Jumps to this note or place, to land when it is `due`, or as soon as it can. Once it is there, it breathes. The first
   * time it is simply there. Returns when it lands. `then`: only after all what it was going to do.
   */
  jumpTo(where: Where, due?: number, then?: boolean): number;
  /** From note to note, each at its beat. */
  jumpAlong(passage: Passage, beat: Beat): void;
  /** Runs there on the ground, from one moment to another. */
  runTo(where: Where, from: number, until: number): void;
  /** "stumble", "wobble", "cheer", "dig", "yawn", "listen", "detective" or "run", where it stands. Returns for how many seconds. With `loop`, until something else comes. */
  act(movement: string, loop?: boolean): number;
  /** Ends an `act` with `loop`; from a held pose, e.g., `listen`, it gets up calmly. Returns how many seconds that takes. */
  rest(): number;
  /** Puts it there at once. */
  stand(where: Where): void;
  /**
   * Goes along a way which is known beforehand: runs and leaps, without a stop. What it was going to do is forgotten.
   * `lands`: but a flight on which it is already is finished first.
   */
  follow(way: readonly Leg[], lands?: boolean): void;
  /** On its way, it loses its footing until this moment, or until its next leap, and still gets on. */
  trip(until: number): void;
  hide(): void;
}

export class Stage implements Game {
  /** The whole screen. */
  readonly element = document.createElement("div");
  /** What a game draws behind the notes and before them, in CSS pixels as `placeOf` tells them. The fox is before both. */
  readonly behind = layer("game-behind");
  readonly before = layer("game-before");
  /** Between the sky and the meadow, as wide as the screen and `edge` wider than `size` on the left; for what belongs to the landscape. */
  readonly backdrop = layer("game-backdrop");
  /** For the picture of the keys and the hands, over the meadow (`help.ts`); for the note heard last, in the corner; and for a short text and the buttons. */
  readonly help = layer("game-help");
  readonly heard = layer("game-heard");
  readonly message = layer("game-message");
  readonly buttons = layer("game-buttons");
  readonly fox: Fox;
  /** For what a game draws of the land itself. In CSS, there is the class `game-snowy`. */
  readonly landscape: LandscapeName;
  plan: StagePlan | undefined;
  /** Where the help stands, and which part of the piano is large there. */
  helpPlan: HelpPlan = { height: 0 };
  helpRange: { from: number; to: number; tapped: boolean } | undefined;

  private readonly options: StageOptions;
  private readonly scene = layer("game-scene");
  private readonly sheetPlace = layer("game-sheet");
  private readonly keys = layer("game-keys");
  private readonly halos = layer("game-halos");
  private sheet: Sheet | undefined;
  private song: Song | undefined;
  private readonly meadow: Meadow;
  private readonly beat = createBeatView();
  private readonly foxView = new FoxView();
  private readonly actor: FoxActor;
  private foxes: ReadonlyMap<string, FoxPictures> = new Map();
  private foxHeight = 0;
  private grown: number | undefined;
  private width = 0;
  private height = 0;
  private phrase = 0;
  private part: Part | undefined;
  /** The notes with a class of ours, to take it away again. */
  private resting: Expected["notes"] = [];
  private readonly points = new Map<Expected, Point>();
  private readonly onPlaced = new Set<() => void>();
  private readonly onHelpPlaced = new Set<() => void>();

  /** `parent` must be on the page. */
  constructor(parent: HTMLElement, options: StageOptions) {
    this.options = options;
    const { song, landscape = "meadow" } = options;
    this.landscape = landscape;
    this.meadow = createMeadow(wantsLessMotion, landscape);
    this.element.className = "game";
    this.element.classList.toggle("game-snowy", LANDSCAPES[landscape].isSnowy);
    this.beat.element.classList.add("game-beat");
    this.scene.append(this.halos, this.behind, this.sheetPlace, this.before, this.keys, this.help, this.foxView.element, this.beat.element, this.buttons, this.message, this.heard);
    this.message.append(this.words.element);
    this.element.append(this.meadow.element, this.scene);
    parent.append(this.element);
    this.meadow.element.prepend(this.backdrop);
    this.setSong(song);

    this.actor = new FoxActor((where) => this.pointOf(where), (name) => this.foxes.get(name)?.sprite, () => this.foxHeight);
    const { actor } = this;
    const { moment } = options;
    this.fox = {
      jumpTo(where, due, then) {
        const { now, secondsPerBeat } = moment();
        return actor.jumpTo(where, now, { landing: due, secondsPerBeat, then });
      },
      jumpAlong: (passage, beat) => actor.jumpAlong(passage, beat, moment().now),
      runTo: (where, from, until) => actor.runTo(where, from, until, moment().secondsPerBeat),
      act: (movement, loop) => actor.act(movement, moment().now, { secondsPerBeat: moment().secondsPerBeat, loop }),
      rest: () => actor.rest(moment().now),
      stand: (where) => actor.stand(where),
      follow(way, lands) {
        const { now, secondsPerBeat } = moment();
        actor.follow(way, secondsPerBeat, lands ? now : undefined);
      },
      trip: (until) => actor.trip(moment().now, until),
      hide: () => actor.hide(),
    };
  }

  /** In CSS pixels: the room for the game, without the notch. */
  get size(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  /** As `Moment.now`. */
  get now(): number {
    return this.options.moment().now;
  }

  /** How far `size` begins from the upper left corner of the whole screen. */
  get edge(): { x: number; y: number } {
    return { x: this.scene.offsetLeft, y: this.scene.offsetTop };
  }

  /** The screen still has the size of the last `fit`. */
  get isFitted(): boolean {
    return this.width === this.scene.clientWidth && this.height === this.scene.clientHeight;
  }

  /** The height of the standing fox in CSS pixels; the things of `things.ts` are measured by it. */
  get foxSize(): number {
    return this.foxHeight;
  }

  /** The height of the fox in dots of the screen, for `loadFox`. */
  get foxPixels(): number {
    return this.foxHeight * devicePixelRatio;
  }

  /** Whose pictures are loaded; before that, there is no fox. */
  setFoxes(foxes: ReadonlyMap<string, FoxPictures>): void {
    this.foxes = foxes;
  }

  /** Where the head of this note is, or that of the highest one struck with it; `undefined` if its line is not shown now, or there are no notes. */
  placeOf({ notes }: Expected): HeadPlace | undefined {
    const { rhythm } = this.options;
    const highest = notes.filter(({ hand }) => rhythm === undefined || hand === rhythm).at(-1);
    const place = highest === undefined ? undefined : this.sheet?.placeOf(highest);
    return place && { ...place, y: place.y + this.top };
  }

  /** The same for the signs of the rests right before and after this note: only those which are shown now. */
  restsBeside({ notes }: Expected): { before: HeadPlace[]; after: HeadPlace[] } {
    const { rhythm } = this.options;
    const note = notes.filter(({ hand }) => rhythm === undefined || hand === rhythm).at(-1);
    const { before = [], after = [] } = (note && this.sheet?.restsBeside(note)) ?? {};
    const lower = (place: HeadPlace) => ({ ...place, y: place.y + this.top });
    return { before: before.map(lower), after: after.map(lower) };
  }

  /** The line of music on which this note is now; `undefined` as for `placeOf`. */
  lineOf({ notes }: Expected): LinePlace | undefined {
    const [first] = notes;
    const line = first && this.sheet?.lineOf(first);
    return line && this.lowered(line);
  }

  /** The lines of this phrase which are to be seen now, also if there is no note in them yet. */
  linesOf(phrase: number): LinePlace[] {
    return (this.sheet?.linesOf(phrase) ?? []).map((line) => this.lowered(line));
  }

  private lowered(line: LinePlace): LinePlace {
    const { top } = this;
    return { ...line, top: line.top + top, bottom: line.bottom + top, clef: line.clef + top, second: line.second === undefined ? undefined : line.second + top, end: line.end + top };
  }

  /** Where the paws of the fox are if it stands there. */
  pointOf(where: Where): Point | undefined {
    if ("find" in where) return where.find();
    if ("across" in where) return { x: where.across * this.width, y: this.height - GRASS * (this.plan?.ground ?? 0) };
    // It is asked for in each picture, and to measure costs time.
    let point = this.points.get(where);
    if (point === undefined) {
      const place = this.placeOf(where);
      if (place === undefined) return undefined;
      point = onHead(place);
      this.points.set(where, point);
    }
    return point;
  }

  /** Gives the head of this note a CSS class, or takes it away, e.g., to let it snow on it. */
  mark(note: Expected, name: string, on = true): void {
    for (const one of note.notes) this.sheet?.mark(one, name, on);
  }

  /** The child plays on a digital piano over a cable, so nobody hears claps. */
  isByMidi = false;

  /** Keys for the fingers, over the meadow. */
  showKeys(keys: HTMLElement | undefined): void {
    this.keys.replaceChildren(...(keys === undefined ? [] : [keys]));
    this.fit();
  }

  /**
   * The fox is so high from now on, in CSS pixels, and the notes are hidden: only when nothing is to be read any more, until the
   * next try. Name its movements in `GameKind.large`.
   */
  growFox(height: number): void {
    this.grown = height;
    this.foxHeight = height;
    this.element.classList.add("game-over");
  }

  /** Turns to the line of a note of this try, if it is not to be seen now; only where no beat goes on, as otherwise the notes turn by themselves. */
  turnTo(note: Expected): void {
    const [first] = note.notes;
    if (first === undefined || this.placeOf(note) !== undefined) return;
    this.phrase = (this.part?.phrase ?? 0) + note.phrase;
    this.sheet?.goTo(this.phrase, first.start);
    this.place();
  }

  /** Only in ear games: the child wants to hear it once more. That costs nothing. */
  again(): void {
    this.options.again?.();
  }

  /** Only if there are `Part.witnesses`: this one plays once more, and then the child plays. That costs nothing. Without a number, and `takes`: as in `Rules.chooseWitness`. */
  choose(witness?: number, takes?: boolean): void {
    this.options.choose?.(witness, takes);
  }

  /** The child has touched something which stands for this key, e.g., the burrow above it. */
  press(key: number, event: PointerEvent): void {
    this.options.press?.(key, event);
  }

  /** A short text at the top, about what just happened. It goes before what the page tells there. "": none. */
  say(text: string): void {
    this.texts.game = text;
    this.showText();
  }

  /** Only for the page. */
  sayBehind(text: string): void {
    this.texts.page = text;
    this.showText();
  }

  private readonly texts = { game: "", page: "" };
  /** Of the game or of the page, whatever is shown: the voice says it. */
  private readonly words = new Words("span", "", () => this.options.sayAgain?.());
  get shownText(): string {
    return this.words.text;
  }
  private showText(): void {
    this.words.text = this.texts.game || this.texts.page;
  }

  /** Whenever all places have changed: after turning the phone, and when a line of music was exchanged. */
  listenToPlaces(onPlaced: () => void): void {
    this.onPlaced.add(onPlaced);
  }

  /** On a phone, the lowest line, or the lowest notes and fingers of the left hand, would lie behind the keys to be tapped. One staff alone is high enough above them. */
  private leastGround(): number {
    const { whole, keepsGround } = this.options;
    const isLow = whole === true || (this.song?.written.hands.length ?? 0) > 1;
    return keepsGround === true || (isLow && this.keys.childElementCount > 0) ? LEAST_TAPPED : 0;
  }

  /** Shares out the screen anew. Returns whether it can be played on, or the phone has to be turned. */
  fit(): boolean {
    const { clientWidth: width, clientHeight: height } = this.scene;
    if (width === 0 || height === 0) return false;
    this.width = width;
    this.height = height;
    const { song } = this;
    const { fingers, rhythm, track, room = track, upright, whole = false } = this.options;
    const plan = (this.plan = planStage(width, height, { song, phrases: song?.phrases.map((_, i) => i) ?? [], phrase: this.phrase, whole, fingers, rhythm, room, upright, least: this.leastGround(), wishes: this.options.help?.piano === true ? HELP_WISHES : [] }));
    this.element.classList.toggle("game-upright", plan.turn);
    // NOTE: The scene ends above what the device covers at the bottom, but the meadow goes on to the edge.
    const below = this.element.clientHeight - (this.scene.offsetTop + height);
    this.meadow.setHeight(plan.ground + below);
    Object.assign(this.sheetPlace.style, { top: `${plan.bar}px`, height: `${plan.music.height}px` });
    this.fitHelp(plan.ground);
    this.beat.element.style.width = `${plan.beat}px`;
    if (!plan.turn && this.sheet !== undefined) {
      this.sheet.fit(plan.device, plan.music.width, plan.music.height, { phrases: plan.shown, tight: plan.tight });
      this.sheet.goTo(this.phrase, 0);
    }
    this.foxHeight = this.options.foxHeight?.({ width, height }) ?? Math.min(LARGEST_FOX, FOX_SHARE * height);
    // Where the child still has to fill the line, there is no note to measure by.
    if (this.sheet !== undefined && !plan.turn && this.sheet.seen.length > 0) this.foxHeight = this.fittingFox(this.sheet.seen);
    this.place();
    return !plan.turn;
  }

  /** The part of the piano which is shown large to whoever sits at a piano. */
  get around(): { from: number; to: number } | undefined {
    const { keys = [] } = this.options.help ?? {};
    return keys.length === 0 ? undefined : groupsAround(keys);
  }

  private fitHelp(ground: number): void {
    const { width, height, element } = this;
    const { piano = false, hands = false, keys = [] } = this.options.help ?? {};
    const tapped = this.keys.childElementCount > 0 ? tappedRange(keys) : undefined;
    const range = tapped ?? (piano ? this.around : undefined);
    this.helpRange = range && { ...range, tapped: tapped !== undefined };
    const plan = planHelp({ width, height, ground, piano, hands, keys: range && { whites: layKeys(range.from, range.to).whites, tapped: tapped !== undefined } });
    this.helpPlan = plan;
    if (tapped !== undefined && plan.keys !== undefined) {
      this.keys.style.height = `${plan.keys.height}px`;
      element.style.setProperty("--tapped-left", `${plan.keys.x}px`);
      element.style.setProperty("--tapped-width", `${plan.keys.width}px`);
    }
    // Upright, the words stand between the help and the notes, see stage.css.
    element.style.setProperty("--help", `${plan.height}px`);
    for (const tell of this.onHelpPlaced) tell();
  }

  /** Whenever the help has to stand elsewhere: only with another size, not with another line of music. */
  listenToHelp(onPlaced: () => void): void {
    this.onHelpPlaced.add(onPlaced);
  }

  /** The notes on the sheet, from the next `fit` on. */
  private setSong(song: Song | undefined): void {
    const { fingers, rhythm, track, room = track } = this.options;
    this.sheet?.end();
    this.song = song;
    this.resting = [];
    this.sheet = song && new Sheet(this.sheetPlace, song, { phrases: song.phrases.map((_, i) => i), fingers, rhythm, room });
  }

  private fittingFox(seen: Sheet["seen"]): number {
    if (this.grown !== undefined) return this.grown;
    const { track } = this.options;
    return track === undefined ? foxHeightFor(seen) : track.fox * (seen.at(0)?.lineDistance ?? 0);
  }

  begin(part: Part): void {
    if (this.grown !== undefined) {
      this.grown = undefined;
      this.element.classList.remove("game-over");
      this.fit();
    }
    // Nobody has to play, so they would only be in the way.
    this.element.classList.toggle("game-hears", part.do === "hear" || part.do === "choose");
    if (part.song !== undefined && part.song !== this.song) {
      const { foxHeight } = this;
      this.setSong(part.song);
      this.phrase = part.phrase;
      this.fit();
      // As in `place`: it does not grow from one phrase to the next.
      if (foxHeight > 0) this.foxHeight = Math.min(foxHeight, this.foxHeight);
    }
    const { song } = this;
    const isOther = part.phrase !== this.phrase;
    this.part = part;
    this.phrase = part.phrase;
    if (song !== undefined) {
      // On a phone, there is only this phrase.
      if (isOther && this.plan?.shown.includes(part.phrase) === false) this.fit();
      else this.sheet?.goTo(part.phrase, part.passage.notes.at(0)?.notes.at(0)?.start ?? 0);
      // Only some notes of the phrase are to be played: the others step back.
      const played = new Set(part.passage.notes.flatMap(({ notes }) => notes));
      for (const note of this.resting) this.sheet?.mark(note, "note-rests", false);
      this.resting = song.phrases[part.phrase].notes.filter((note) => played.size > 0 && !played.has(note));
      for (const note of this.resting) this.sheet?.mark(note, "note-rests");
    }
    this.place();
  }

  hear(event: GameEvent): void {
    const { song } = this;
    if (event.what === "changed") this.part = event.part;
    if (event.what !== "at") return;
    const { note } = event;
    const [first] = note.notes;
    const phrase = (this.part?.phrase ?? 0) + note.phrase;
    if (first === undefined || song === undefined) return this.meadow.goTo(note.start, STROLL);
    this.phrase = phrase;
    this.sheet?.goTo(phrase, first.start);
    if (this.seenLines !== this.lines()) this.place();
    const { beat, secondsPerBeat } = this.options.moment();
    const isRunning = beat !== undefined && beat >= note.start - 0.5;
    // Evenly on towards the next note, or a stroll.
    this.meadow.goTo(song.phrases[phrase].start + first.start + (isRunning ? note.length : 0), isRunning ? note.length * secondsPerBeat : STROLL);
  }

  /**
   * Where there is room for one line only, as for both hands on a phone, the next one comes as soon as the last note of this one has begun, so
   * that one still sees it before it is played: after half of that note, or half a beat.
   */
  private turnEarly(beat: number): void {
    const { part, sheet, song } = this;
    if (part === undefined || sheet?.layout?.ahead !== false || song === undefined || beat < 0) return;
    const { notes } = part.passage;
    const next = notes.find(({ start }) => start > beat);
    const last = next && notes[next.index - 1];
    if (next === undefined || last === undefined || beat < last.start + Math.min(0.5, (next.start - last.start) / 2)) return;
    if (this.placeOf(next) !== undefined) return;
    this.phrase = part.phrase + next.phrase;
    sheet.goTo(this.phrase, next.notes[0].start);
    this.place();
  }

  draw({ now, beat }: Moment): void {
    if (beat !== undefined) this.turnEarly(beat);
    const pulse = this.options.pulse();
    const picture = pulse === undefined ? undefined : beatPictureAt(pulse, now);
    this.beat.element.classList.toggle("game-beat-shown", picture !== undefined);
    // Also without one: its ball would be seen even where it is hidden as a whole.
    this.beat.show(picture);
    this.foxView.show(this.actor.pictureAt(now, wantsLessMotion()), this.foxes, this.foxHeight);
  }

  end(): void {
    this.element.remove();
  }

  private get top(): number {
    return this.plan?.bar ?? 0;
  }

  /** Which lines were shown when the halos were placed. */
  private seenLines = "";
  private lines(): string {
    return [...this.sheetPlace.children].map((line) => Number(line.classList.contains("sheet-line-shown"))).join("");
  }

  /** All which stands at a note comes to its place. */
  private place(): void {
    this.seenLines = this.lines();
    this.points.clear();
    // The notes of another line may be closer together. It does not grow again, or it would seem to change with each line.
    if (this.sheet !== undefined && this.sheet.seen.length > 0) this.foxHeight = Math.min(this.foxHeight, this.fittingFox(this.sheet.seen));
    const { part } = this;
    const halo = (note: Expected, name: string) => {
      const place = this.placeOf(note);
      if (place === undefined) return [];
      const { x, y, lineDistance } = place;
      const element = layer(name);
      const size = 2.5 * lineDistance;
      Object.assign(element.style, { left: `${x - size / 2}px`, top: `${y - size / 2}px`, width: `${size}px`, height: `${size}px` });
      return [element];
    };
    const { glows, unclear = [] } = part ?? {};
    this.halos.replaceChildren(...(glows === undefined ? [] : halo(glows, "game-glow")), ...unclear.flatMap((note) => halo(note, "game-unclear")));
    for (const tell of this.onPlaced) tell();
  }
}

function layer(name: string): HTMLDivElement {
  const element = document.createElement("div");
  element.className = name;
  return element;
}
