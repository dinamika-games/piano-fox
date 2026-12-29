// Decides when the fox speaks: what is shown on the screen, once, at a moment when nobody has to be heard, and not the same again at
// every try. Knows no browser: `voice.ts` plays the files. See docs/VOICE.md.

import { filesOf } from "./sentences.ts";

/** What sounds now, or did so. */
export interface Spoken {
  /** On the clock of the AudioContext, in seconds. */
  readonly start: number;
  /** Earlier if it was stopped. */
  readonly end: number;
  /** At once. Does nothing if it is over. */
  stop(): void;
}

export interface Mouth {
  /** On the clock of the AudioContext; it stands still as long as the browser wants a tap. */
  now(): number;
  /** How long these take one after the other; `undefined` as long as they are not loaded, which begins now. */
  lengthOf(files: readonly string[]): number | undefined;
  /** Now. */
  play(files: readonly string[]): Spoken;
}

/** Remembers what was said when, over all screens. In seconds of any one clock, which goes on in the pauses. */
export class Memory {
  private readonly said = new Map<string, number>();
  private readonly clock: () => number;

  constructor(clock: () => number) {
    this.clock = clock;
  }

  /** How long ago it was said; `Infinity`: never. */
  since(text: string): number {
    return this.clock() - (this.said.get(text) ?? -Infinity);
  }

  add(text: string): void {
    this.said.set(text, this.clock());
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
  /** The same sentence is not said again for so long, in seconds. Whoever wants to hear it again can tap. */
  rests: number;
  /** For so long after it was shown, a sentence may still begin, in seconds: its file may only just come, or the browser waits for a tap. */
  waits: number;
  /** It begins to sound: for `Air.addVoice`. */
  onSpeak?(spoken: Spoken): void;
}

export class Speaker {
  private readonly options: SpeakerOptions;
  private shown = "";
  /** Still to be said, until this moment of the clock. */
  private dueUntil: number | undefined;
  /** The child has asked for it, so it is said even if the voice is off. */
  private isAsked = false;
  /** For "say it again": also after it has gone from the screen. */
  private last = "";
  private spoken: Spoken | undefined;

  constructor(options: SpeakerOptions) {
    this.options = options;
  }

  get isSpeaking(): boolean {
    return this.spoken !== undefined && this.options.mouth.now() < this.spoken.end;
  }

  /** There is something which `again` would say. */
  get canRepeat(): boolean {
    return this.last !== "";
  }

  /**
   * This stands on the screen now, "" if nothing does. To be called with each picture: it says each text once, when it is new.
   *
   * `until`, on the clock of the sound: it has to be over by then, or it is not said at all. -Infinity: be silent.
   */
  follow(text: string, until = Infinity): void {
    const { mouth, memory, rests, waits, isOn } = this.options;
    if (text !== this.shown) {
      this.shown = text;
      // NOTE: If the text only goes, the sentence is finished.
      if (text === "") {
        this.dueUntil = undefined;
        return;
      }
      this.stop();
      const files = filesOf(text);
      if (files === undefined) return;
      this.last = text;
      this.dueUntil = memory.since(text) < rests ? undefined : mouth.now() + waits;
    }
    if (this.dueUntil === undefined) return;
    if ((!isOn() && !this.isAsked) || mouth.now() > this.dueUntil) {
      this.dueUntil = undefined;
      return;
    }
    this.begin(text, until);
  }

  /** The child asks for it, so it is also said if the voice is off. Returns whether it is. */
  again(text = this.last, until = Infinity): boolean {
    if (text === "") return false;
    this.stop();
    this.last = text;
    // NOTE: It may only now come to the screen, and the next picture must not cut it.
    this.shown = text;
    this.isAsked = true;
    // The file may still come.
    this.dueUntil = this.options.mouth.now() + this.options.waits;
    return this.begin(text, until);
  }

  /** At once, and what was to be said is not said any more. */
  stop(): void {
    this.dueUntil = undefined;
    this.isAsked = false;
    this.spoken?.stop();
    this.spoken = undefined;
  }

  private begin(text: string, until: number): boolean {
    const { mouth, memory, onSpeak } = this.options;
    const files = filesOf(text);
    const length = files && mouth.lengthOf(files);
    if (files === undefined || length === undefined) return false;
    this.dueUntil = undefined;
    this.isAsked = false;
    if (mouth.now() + length > until) return false;
    memory.add(text);
    this.spoken = mouth.play(files);
    onSpeak?.(this.spoken);
    return true;
  }
}
