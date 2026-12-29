// Decides when the fox speaks: what is shown on the screen, once, at a moment when nobody has to be heard, and not the same again at
// every try. What it has begun, it says to its end: only a pause, leaving, and switching the voice off stop it (`stop`). Whatever goes on by
// itself waits as long as it `isBusy`. Knows no browser: `voice.ts` plays the files. See docs/VOICE.md.

import { fileOf } from "./sentences.ts";

/** What sounds now, or did so. */
export interface Spoken {
  /** On the clock of the AudioContext, in seconds. */
  readonly start: number;
  /** Earlier if it was stopped. */
  readonly end: number;
  /** In seconds, until its end; negative after it. NOTE: Never for ever above zero, also if the browser holds the sound: a game may wait for it. */
  readonly left: number;
  /** At once. Does nothing if it is over. */
  stop(): void;
}

export interface Mouth {
  /** On the clock of the AudioContext; it stands still as long as the browser wants a tap. */
  now(): number;
  /** How long it takes; `undefined`: it cannot be said now, as the browser holds the sound or the file is not loaded, which begins now. */
  lengthOf(file: string): number | undefined;
  /** Now. */
  play(file: string): Spoken;
}

/** In seconds: the fox takes a breath after each phrase, before anything else goes on. */
export const BREATH = 0.25;

/** Remembers what was said when, over all screens, and what is being said now: the fox has only one mouth. In seconds of any one clock, which goes on in the pauses. */
export class Memory {
  /** What was said last, on whatever screen. */
  spoken: Spoken | undefined;
  private readonly said = new Map<string, number>();
  private readonly clock: () => number;

  constructor(clock: () => number) {
    this.clock = clock;
  }

  /** The fox speaks, or takes a breath. */
  get isSpeaking(): boolean {
    return this.spoken !== undefined && this.spoken.left > -BREATH;
  }

  /** How long ago it was said; `Infinity`: never. */
  since(text: string): number {
    return this.clock() - (this.said.get(text) ?? -Infinity);
  }

  add(text: string): void {
    this.said.set(text, this.clock());
  }

  /** It was not said to its end. */
  forget(text: string): void {
    this.said.delete(text);
  }

  /** Another child plays, which has not heard any of it. */
  clear(): void {
    this.said.clear();
  }
}

export interface SpeakerOptions {
  mouth: Mouth;
  memory: Memory;
  isOn(): boolean;
  /** The same phrase is not said again for so long, in seconds. Whoever wants to hear it again can tap. */
  rests: number;
  /** These do not rest: they are said each time they are shown anew. */
  always?: readonly string[];
  /** For so long after it was shown and could have been said, a phrase may still begin, in seconds: its file may only just come, or the browser waits for a tap. */
  waits: number;
  /** It begins to sound: for `Air.addVoice`. */
  onSpeak?(spoken: Spoken): void;
}

export class Speaker {
  private readonly options: SpeakerOptions;
  private shown = "";
  /** What waits its turn: at most one. `isAsked`: the child has asked for it, so it is said even if the voice is off. `since`: when it could have been said first. */
  private next: { text: string; file: string; since?: number; isAsked: boolean } | undefined;
  /** For "say it again": also after it has gone from the screen. */
  private last = "";
  /** What this screen has said last. */
  private own: Spoken | undefined;
  private saying = "";

  constructor(options: SpeakerOptions) {
    this.options = options;
  }

  /** The fox speaks, on whatever screen, takes a breath, or is just going to say what is shown. NOTE: Never for long, and never because of a file which does not come. */
  get isBusy(): boolean {
    const { memory, mouth } = this.options;
    return memory.isSpeaking || (this.next !== undefined && this.isWanted(this.next) && mouth.lengthOf(this.next.file) !== undefined);
  }

  /** There is something which `again` would say. */
  get canRepeat(): boolean {
    return this.last !== "";
  }

  /**
   * This stands on the screen now, "" if nothing does. To be called with each picture: it says each text once, when it is new. If the fox still
   * says the one before, it waits, and is forgotten if meanwhile something else is shown.
   *
   * `until`, on the clock of the sound: it has to be over by then, or it is not said at all. -Infinity: be silent.
   */
  follow(text: string, until = Infinity): void {
    const { memory, rests, always = [] } = this.options;
    if (text !== this.shown) {
      this.shown = text;
      const file = fileOf(text);
      // What the child has asked for does not depend on the screen.
      if (this.next?.isAsked !== true || file !== undefined) this.next = undefined;
      if (file !== undefined) {
        this.last = text;
        if (always.includes(text) || memory.since(text) >= rests) this.next = { text, file, isAsked: false };
      }
    }
    this.sayNext(until);
  }

  /** The child asks for it, so it is also said if the voice is off. Returns whether it is said now or as soon as the fox has finished. */
  again(text = this.last, until = Infinity): boolean {
    const { memory } = this.options;
    const file = fileOf(text);
    if (file === undefined) return false;
    this.last = text;
    // NOTE: It may only now come to the screen, and is not to be said twice.
    this.shown = text;
    // Whoever taps many times hears it once.
    if (memory.isSpeaking && this.own === memory.spoken && this.saying === text) return true;
    this.next = { text, file, isAsked: true };
    this.sayNext(until);
    return this.next !== undefined || memory.isSpeaking;
  }

  /** At once, and what was to be said is not said any more. Only for a pause, for leaving, and when the voice is switched off. */
  stop(): void {
    const { memory } = this.options;
    this.next = undefined;
    if (this.own !== undefined && this.own.left > 0) {
      this.own.stop();
      memory.forget(this.saying);
    }
    if (this.own === memory.spoken) memory.spoken = undefined;
    this.own = undefined;
  }

  /** The screen goes: nothing new is said, but what the fox has begun, it says to its end over the next one. */
  leave(): void {
    this.next = undefined;
    this.own = undefined;
  }

  private isWanted({ since, isAsked }: { since?: number; isAsked: boolean }): boolean {
    const { mouth, waits, isOn } = this.options;
    return (isAsked || isOn()) && (since === undefined || mouth.now() <= since + waits);
  }

  private sayNext(until: number): void {
    const { mouth, memory, onSpeak } = this.options;
    const { next } = this;
    if (next === undefined || memory.isSpeaking) return;
    next.since ??= mouth.now();
    if (!this.isWanted(next)) {
      this.next = undefined;
      return;
    }
    const length = mouth.lengthOf(next.file);
    if (length === undefined) return;
    this.next = undefined;
    if (mouth.now() + length > until) return;
    memory.add(next.text);
    this.saying = next.text;
    this.own = memory.spoken = mouth.play(next.file);
    onSpeak?.(this.own);
  }
}
