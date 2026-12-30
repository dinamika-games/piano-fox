// "Hello, piano!" and "Hello, hands!" (DESIGN.md, section 9), from the question for the microphone to its end: what the
// screen shows when, which ways on there are, and what came of it. Knows no browser: `hellopage.ts` draws the scenes,
// and tells what happens. What to ask next is in `../hearing/hellopiano.ts` and `hellohands.ts`.
//
// NOTE: There has to be a way on from each scene, and no scene blames anybody. `test/hello.test.ts` looks at all of them.

import type { SoundHeard } from "../hearing/clapfinder.ts";
import type { KeyMeasured } from "../hearing/keylistener.ts";
import { HelloHands, type HandsLevel, type HandsProblem } from "../hearing/hellohands.ts";
import { HelloPiano, type HelloPianoState } from "../hearing/hellopiano.ts";
import type { DownloadProgress } from "../hearing/download.ts";
import type { AfterModel } from "../hearing/runtime.ts";
import { gainFor, MOST_CENTS, type PianoTuning, type TuningProblem } from "../hearing/tuning.ts";
import type { NetworkState } from "../hearing/worker.ts";
import type { Problem } from "../input/problems.ts";
import type { SoundState } from "../live/sound.ts";
import { HelloMidi, type HelloMidiState } from "./hellomidi.ts";

export type What = "piano" | "hands";

/** How the child can play now. */
export type Way =
  /** At the piano, with the microphone or a cable; what was learnt of it is kept. */
  | "piano"
  /** By clapping, with the microphone. */
  | "claps"
  /** On the keys of the computer and the screen; it also claps there. */
  | "keys";

/** What an adult or a child may tap. */
export type Choice = "listen" | "go on" | "again" | "yes" | "claps" | "keys";

export type Again = "soft" | "unclear" | "disagrees" | "further left" | "further right";

export type Scene =
  /** Before the browser asks, an adult reads what for. */
  | { is: "welcome" }
  /** The browser asks for the microphone, or for the digital piano. */
  | { is: "asks" }
  | { is: "opening" }
  /** The game shows what to do: it plays the five keys, or claps. */
  | { is: "shows" }
  | {
      is: "key";
      key: number;
      /** The one before was clear, so the fox is glad. */
      isGlad: boolean;
      again?: Again;
      /** The key which was heard instead, about. */
      heard?: number;
    }
  | { is: "claps"; claps: number; again?: HandsProblem }
  /** Half a semitone or more: only an adult can tell whether these were the right keys. */
  | { is: "confirm"; cents: number }
  /** The same with a digital piano, which sends all keys so many semitones too high. */
  | { is: "confirm"; semitones: number }
  | { is: "failed"; problem: TuningProblem | HandsProblem }
  /** All is measured, but the network is not here yet. */
  | { is: "loading" }
  | { is: "done"; cents?: number; but?: "soft" | "loud" }
  /** The microphone cannot be had, or not any more; or the network cannot, or no digital piano is there. */
  | { is: "trouble"; problem: Problem | "network" | "midi" };

/** Lies over the scene, and goes away by itself. */
export type Notice =
  /** The microphone is on, but only gives silence. */
  | "silent"
  /** For a while, nobody has played or clapped. */
  | "nobody"
  /** For longer: perhaps there is no piano at all. */
  | "nobody for long";

export interface HelloHandlers {
  /** The scene, the notice or the progress is another one. */
  onChange(): void;
  /** From now on, this key is expected; `undefined`: none. */
  onKey(key: number | undefined): void;
  /** To be kept. */
  onTuning(tuning: PianoTuning): void;
  /** To be kept; `undefined`: to be forgotten, as an old level may be wrong as well. */
  onLevel(level: HandsLevel | undefined): void;
  /** To be kept: the digital piano sends so many semitones too high. */
  onMidi(shift: number): void;
}

/** In seconds without a key or a clap. */
export const NOBODY = 9;
export const NOBODY_FOR_LONG = 24;
/** In seconds: so long after a strike, we would know what it was. */
const TOLD = 1.2;
/** So many strikes which did not count, in the whole, and we show the other ways. */
const MANY_TRIES = 5;
/** In dB: more than this is missing after all we may amplify. */
const STILL_SOFT = 3;
const SOFTEST = -35;

export class HelloFlow {
  readonly what: What;
  private readonly handlers: HelloHandlers;
  private piano = new HelloPiano();
  private hands = new HelloHands();
  /** Instead of `piano`, if it is a digital one on a cable. */
  private midi: HelloMidi | undefined;
  private current: Scene = { is: "welcome" };
  private toConfirm: PianoTuning | undefined;
  private network: NetworkState | undefined;
  private isSilent = false;
  private wasTooLoud = false;
  private tries = 0;
  /** Heard clearly so far. */
  private readonly clear = new Set<number>();
  /** When something was heard last, on the clock of the sound. */
  private busyAt: number | undefined;
  /** When a key was clear last, or the first one was asked for. */
  private clearAt: number | undefined;
  private hadChoices = false;
  private now = 0;
  /** When a key was struck of which we do not know yet what it was. */
  private strike: number | undefined;
  private lastNotice: Notice | undefined;
  /** What "done" will tell. */
  private result: { cents?: number; but?: "soft" | "loud" } = {};

  constructor(what: What, handlers: HelloHandlers) {
    this.what = what;
    this.handlers = handlers;
  }

  get scene(): Scene {
    return this.current;
  }

  /** The piano is a digital one on a cable. */
  get isByMidi(): boolean {
    return this.midi !== undefined;
  }

  get notice(): Notice | undefined {
    const { is } = this.current;
    if (this.isSilent && (is === "key" || is === "claps" || is === "loading")) return "silent";
    // NOTE: "Hello, hands!" asks again by itself, and gives up in the end.
    if (is !== "key" || this.busyAt === undefined) return undefined;
    const waited = this.now - this.busyAt;
    return waited >= NOBODY_FOR_LONG ? "nobody for long" : waited >= NOBODY ? "nobody" : undefined;
  }

  /** The keys which are done; for the paw prints. */
  get keysDone(): readonly number[] {
    return [...this.clear];
  }

  /** The file of the network is here, and this is going on now. */
  get after(): AfterModel | undefined {
    return this.network?.state === "loading" ? this.network.then : undefined;
  }
  /** Of the network; `undefined`: nothing to be shown. */
  get progress(): DownloadProgress | undefined {
    return this.network?.state === "loading" ? (this.network.progress ?? { loaded: 0 }) : undefined;
  }

  /** What can be tapped now, the most likely one first. Whoever wants can also leave at any time. */
  get choices(): readonly Choice[] {
    const { current, what } = this;
    const others: Choice[] = what === "piano" ? ["claps", "keys"] : ["keys"];
    switch (current.is) {
      case "welcome":
        return ["listen", ...others];
      // While the browser asks, or if its question was overlooked. A microphone is needed for claps, too.
      case "asks":
        return ["keys"];
      case "opening":
      case "shows":
        return [];
      case "key":
        // "again" opens the microphone anew.
        if (this.isSilent) return ["again", ...others];
        // NOTE: Not by the notice: any noise ends it, and a button must not vanish under the finger.
        return this.isLong || this.tries >= MANY_TRIES ? others : [];
      case "claps":
        if (this.isSilent) return ["again", ...others];
        return current.again !== undefined ? others : [];
      case "confirm":
        return ["yes", "again", "go on"];
      case "failed":
        return ["again", "go on", ...others];
      case "loading":
        return others;
      case "done":
        return ["go on"];
      case "trouble":
        return current.problem === "network" ? ["again", ...others] : current.problem === "midi" ? ["again", "listen", "keys"] : ["again", "keys"];
    }
  }

  /** No key was clear for long, whatever else was heard. */
  private get isLong(): boolean {
    return this.clearAt !== undefined && this.now - this.clearAt >= NOBODY_FOR_LONG;
  }

  /** The browser is going to ask. */
  ask(): void {
    this.midi = undefined;
    this.begin();
  }

  /** An adult has chosen the digital piano, and the browser is going to ask for it. */
  askForMidi(): void {
    this.midi = new HelloMidi();
    this.begin();
  }

  /** It is there; perhaps again. */
  plugged(): void {
    const { is } = this.current;
    if (this.midi === undefined || (is !== "asks" && is !== "trouble")) return;
    this.busyAt = this.clearAt = undefined;
    this.followMidi(this.midi.state);
  }

  /** It cannot be had, or not any more. What was played until then still counts. */
  unplugged(): void {
    if (this.midi !== undefined && this.current.is !== "done") this.show({ is: "trouble", problem: "midi" });
  }

  /** Of the digital piano. */
  addKey(key: number): void {
    if (this.midi === undefined || this.current.is !== "key") return;
    const asked = this.current.key;
    this.busyAt = this.now;
    if (key === asked) {
      this.clear.add(key);
      this.clearAt = this.now;
    } else this.tries++;
    this.followMidi(this.midi.add(key), key === asked);
  }

  private begin(): void {
    this.piano = new HelloPiano();
    this.hands = new HelloHands();
    this.toConfirm = this.busyAt = this.clearAt = this.network = undefined;
    this.isSilent = this.wasTooLoud = false;
    this.tries = 0;
    this.clear.clear();
    this.result = {};
    this.show({ is: "asks" });
  }

  /** It was allowed. */
  allowed(): void {
    if (this.current.is === "asks") this.show({ is: "opening" });
  }

  /** The game begins to show what to do. */
  shows(): void {
    if (this.current.is === "opening") this.show({ is: "shows" });
  }

  /** It is quiet again, so the child's turn has come. */
  listens(): void {
    if (this.current.is !== "opening" && this.current.is !== "shows") return;
    if (this.what === "piano") this.followPiano(this.piano.state);
    else this.show({ is: "claps", claps: 0 });
  }

  addMeasured(measured: KeyMeasured): void {
    if (this.current.is !== "key" || measured.key !== this.current.key) return;
    this.strike = undefined;
    // Nobody played, so what we say and wait for stays the same.
    if ("problem" in measured && measured.problem === "nothing") return;
    this.busyAt = this.now;
    const before = this.piano.state;
    const state = this.piano.add(measured);
    const isOther = !("problem" in measured) && Math.abs(measured.cents) > MOST_CENTS;
    const isClear = !isOther && !("problem" in measured);
    if (isClear) {
      this.clear.add(measured.key);
      this.clearAt = this.now;
    } else this.tries++;
    if (state === before) return;
    this.followPiano(state, isClear, isOther ? measured.key + Math.round(measured.cents / 100) : undefined);
  }

  /** Something was struck; what it was, `addMeasured` tells later. */
  addStrike(seconds: number): void {
    if (this.current.is === "key") this.strike ??= seconds;
  }

  addSound(sound: SoundHeard): void {
    if (this.current.is === "claps") this.followHands(this.hands.add(sound));
  }

  /** Until when all is known which was heard, some times a second. */
  setHeardUntil(seconds: number): void {
    this.now = seconds;
    this.busyAt ??= seconds;
    this.clearAt ??= seconds;
    if (this.current.is === "claps") this.followHands(this.hands.setHeardUntil(seconds));
    if (this.strike !== undefined && this.current.is === "key" && seconds > this.strike + TOLD) {
      // NOTE: Some of the tone was lost, as when the device was busy making the network ready. The child would wait for ever.
      this.strike = undefined;
      this.busyAt = seconds;
      this.show({ is: "key", key: this.current.key, isGlad: false, again: "unclear" });
    }
    const { notice, hasChoices } = this;
    if (notice === this.lastNotice && hasChoices === this.hadChoices) return;
    this.lastNotice = notice;
    this.hadChoices = hasChoices;
    this.handlers.onChange();
  }

  setSound(state: SoundState): void {
    if (state === "too loud") this.wasTooLoud = true;
    this.setSilent(state === "no sound");
  }

  setSilent(isSilent: boolean): void {
    if (this.isSilent === isSilent) return;
    this.isSilent = isSilent;
    this.busyAt = this.clearAt = undefined;
    this.handlers.onChange();
  }

  /** The page was in the background, and nobody could know what we want to hear. */
  wake(): void {
    this.busyAt = this.clearAt = undefined;
    if (this.current.is !== "claps") return;
    this.hands = new HelloHands();
    this.show({ is: "claps", claps: 0 });
  }

  setNetwork(network: NetworkState): void {
    this.network = network;
    if (this.what !== "piano" || this.current.is === "trouble" || this.current.is === "done") return;
    if (network.state === "missing" || network.state === "broken") this.fail("network");
    else if (network.state === "ready" && this.current.is === "loading") this.show({ is: "done", ...this.result });
    else this.handlers.onChange();
  }

  fail(problem: Problem | "network"): void {
    this.handlers.onKey(undefined);
    this.show({ is: "trouble", problem });
  }

  /** "again" in "failed" and "confirm", with the microphone still open. */
  measureAgain(): void {
    this.piano = new HelloPiano();
    this.hands = new HelloHands();
    this.toConfirm = this.busyAt = this.clearAt = undefined;
    this.wasTooLoud = false;
    this.tries = 0;
    this.clear.clear();
    if (this.midi !== undefined) {
      this.midi = new HelloMidi();
      this.followMidi(this.midi.state);
    } else if (this.what === "piano") this.followPiano(this.piano.state);
    else this.show({ is: "claps", claps: 0 });
  }

  /** An adult says that these were the right keys. */
  confirm(): void {
    if (this.current.is === "confirm" && "semitones" in this.current) this.useMidi(this.current.semitones);
    else if (this.toConfirm !== undefined) this.use(this.toConfirm);
  }

  /** On without what we wanted to know. */
  goOn(): void {
    if (this.midi !== undefined) return this.useMidi(0);
    this.result = {};
    this.finish();
  }

  private followPiano(state: HelloPianoState, isGlad = false, heard?: number): void {
    if (state.state === "asking") {
      const { key, again } = state;
      this.handlers.onKey(key);
      const isLeft = heard !== undefined && heard > key;
      const why = again === "other key" ? (isLeft ? "further left" : "further right") : again;
      // The fox does not say yes and no at once.
      if (again === "disagrees") this.clear.delete(key);
      this.show({ is: "key", key, isGlad: isGlad && again === undefined, ...(why === undefined ? {} : { again: why }), ...(again === "other key" ? { heard } : {}) });
      return;
    }
    this.handlers.onKey(undefined);
    if (state.state === "failed") this.show({ is: "failed", problem: state.problem });
    else if (state.tuning.needsConfirmation) {
      this.toConfirm = state.tuning;
      this.show({ is: "confirm", cents: state.tuning.cents });
    } else this.use(state.tuning);
  }

  private followMidi(state: HelloMidiState, isGlad = false): void {
    if (state.state === "done") return this.useMidi(0);
    if (state.state === "shifted") return this.show({ is: "confirm", semitones: state.semitones });
    const { key, heard } = state;
    this.show({ is: "key", key, isGlad, ...(heard === undefined ? {} : { again: heard > key ? "further left" : "further right", heard }) });
  }

  private useMidi(shift: number): void {
    this.handlers.onMidi(shift);
    this.result = {};
    this.finish();
  }

  private use(tuning: PianoTuning): void {
    this.handlers.onTuning(tuning);
    const isSoft = tuning.level + 20 * Math.log10(gainFor(tuning.level)) < SOFTEST - STILL_SOFT;
    const but = this.wasTooLoud ? "loud" : isSoft ? "soft" : undefined;
    this.result = { cents: tuning.cents, ...(but === undefined ? {} : { but }) };
    this.finish();
  }

  private finish(): void {
    const isReady = this.what === "hands" || this.midi !== undefined || this.network?.state === "ready";
    this.show(isReady ? { is: "done", ...this.result } : { is: "loading" });
  }

  private followHands(state: HelloHands["state"]): void {
    if (state.state === "asking") {
      const { claps, again } = state;
      const { current } = this;
      if (current.is === "claps" && current.claps === claps && current.again === again) return;
      this.show({ is: "claps", claps, ...(again === undefined ? {} : { again }) });
    } else if (state.state === "failed") {
      this.handlers.onLevel(undefined);
      this.show({ is: "failed", problem: state.problem });
    } else {
      this.handlers.onLevel(state.level);
      this.result = state.level.but === undefined ? {} : { but: state.level.but };
      this.finish();
    }
  }

  private show(scene: Scene): void {
    if (scene.is !== "key" || this.current.is !== "key" || scene.key !== this.current.key) this.strike = undefined;
    this.current = scene;
    this.lastNotice = this.notice;
    this.hadChoices = this.hasChoices;
    this.handlers.onChange();
  }

  private get hasChoices(): boolean {
    return this.choices.length > 0;
  }
}
