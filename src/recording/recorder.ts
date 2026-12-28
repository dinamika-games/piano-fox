// The microphone and the worker which writes: records one task after the other. In between,
// the microphone stays on, but nothing of it is kept.

import { type Capture, startCapture } from "../hearing/capture.ts";
import type { Loudness } from "../hearing/level.ts";
import { type AppliedSettings, readApplied } from "../input/applied.ts";
import { PageClock } from "../input/clock.ts";
import { type Microphone, openMicrophone } from "../input/microphone.ts";
import { type Problem, watchMicrophone } from "../input/problems.ts";
import { keepScreenOn } from "../screen.ts";
import type { Ending } from "./label.ts";
import type { RecorderCommand, RecorderMessage } from "./recorder.worker.ts";
import type { TakeSound } from "./take.ts";

export interface RecorderHandlers {
  onLevel(level: Loudness & { seconds: number }): void;
  /** The microphone is off now, and why. */
  onLost(problem: Problem, details: string): void;
  /** The files cannot be written. */
  onFailure(isFull: boolean, message: string): void;
}

/** What the browser says about the microphone which is on. */
export interface Setup {
  microphone: string;
  applied: AppliedSettings;
  settings: MediaTrackSettings;
  fellBack: boolean;
  sampleRate: number;
  baseLatency: number | null;
}

export interface Recorded {
  sound: TakeSound;
  ending: Ending;
  /** In seconds from the start of the file; undefined where it never came to it. */
  shown: (number | undefined)[];
}

/** In seconds: the worker has to know of the start before the sound comes. */
const AHEAD = 0.2;
/** In seconds: so long after the end, the last sound has to be there. */
const PATIENCE = 3;

export class Recorder {
  private readonly handlers: RecorderHandlers;
  private readonly clock = new PageClock();
  private readonly worker: Worker;
  private microphone: Microphone | undefined;
  private capture: Capture | undefined;
  private release: (() => void)[] = [];
  /** Of the one take which is going on. */
  private breakOff: ((ending: Ending) => void) | undefined;
  private answers: { type: RecorderMessage["type"]; resolve: (message: RecorderMessage) => void; reject: (error: Error) => void }[] = [];

  constructor(handlers: RecorderHandlers) {
    this.handlers = handlers;
    this.worker = new Worker(new URL("./recorder.worker.ts", import.meta.url), { type: "module" });
    this.worker.onmessage = ({ data }: MessageEvent<RecorderMessage>) => this.receive(data);
    this.worker.onerror = ({ message }) => this.receive({ type: "failed", isFull: false, isOver: true, message: message || "The worker could not be loaded." });
    // NOTE: The browser may stop the page in the background at any time, and nobody sees the lights.
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.breakOff?.("broken off");
    });
    window.addEventListener("pagehide", () => this.breakOff?.("broken off"));
  }

  setup: Setup | undefined;

  /** Throws a `MicrophoneError`, or whatever the browser has against it. */
  async turnOn(): Promise<void> {
    const microphone = await openMicrophone();
    this.microphone = microphone;
    const { track } = microphone;
    try {
      this.capture = await startCapture(
        microphone,
        (port, sampleRate) => this.tell({ type: "listen", port, sampleRate }, [port]),
        (message) => this.lose("broken", message),
      );
    } catch (error) {
      this.turnOff();
      throw error;
    }
    const { context } = this.capture;
    this.setup = {
      microphone: track.label,
      applied: readApplied(track),
      settings: track.getSettings(),
      fellBack: microphone.fellBack,
      sampleRate: context.sampleRate,
      baseLatency: Number.isFinite(context.baseLatency) ? context.baseLatency : null,
    };
    this.clock.follow(context);
    const sampling = setInterval(() => this.clock.sample(), 100);
    // A call, for example. The microphone itself comes back by itself.
    const interrupted = () => {
      if (context.state !== "running") this.breakOff?.("broken off");
    };
    context.addEventListener("statechange", interrupted);
    this.release = [
      () => clearInterval(sampling),
      () => context.removeEventListener("statechange", interrupted),
      watchMicrophone(track, {
        onLost: () => this.lose("lost", "the track ended"),
        onSilent: () => this.breakOff?.("broken off"),
        onSoundAgain: () => {},
      }),
      keepScreenOn(),
    ];
  }

  turnOff(): void {
    this.breakOff?.("broken off");
    for (const release of this.release) release();
    this.release = [];
    this.clock.follow(undefined);
    this.capture?.stop();
    this.capture = undefined;
    this.microphone?.stop();
    this.microphone = undefined;
    this.setup = undefined;
  }

  /**
   * Records for `length` seconds. `label` is written first, in case the page is closed in the
   * middle. `onTime` is called with each picture of the screen, with the seconds since the start,
   * and tells which of the `count` cues is lit.
   */
  async record(
    { id, label, length, count }: { id: string; label: string; length: number; count: number },
    onTime: (seconds: number) => number | undefined,
  ): Promise<Recorded> {
    await this.ask({ type: "open", id, label }, "opened");
    const { capture, clock } = this;
    if (capture === undefined || document.hidden) throw new Error("The microphone went away.");
    const { sampleRate } = capture.context;
    const from = Math.round((clock.now() + AHEAD) * sampleRate);
    const until = from + Math.round(length * sampleRate);
    const seconds = () => clock.now() - from / sampleRate;

    const ended = this.ask({ type: "record", from, until }, "ended");
    const shown: (number | undefined)[] = Array.from({ length: count });
    let ending: Ending = "complete";
    let last = length;
    this.breakOff = (why) => {
      if (ending !== "complete") return;
      ending = why;
      last = Math.max(0, seconds());
      this.tell({ type: "endAt", frame: Math.round(clock.now() * sampleRate) });
    };

    // NOTE: No sound comes any more if the audio stands still, so nobody would end it.
    let overdue = performance.now();
    const waiting = setInterval(() => {
      if (seconds() < last && capture.context.state === "running") overdue = performance.now();
      if (performance.now() - overdue < 1000 * PATIENCE) return;
      if (ending === "complete") ending = "broken off";
      this.tell({ type: "cut" });
    }, 100);

    let frame = 0;
    const draw = () => {
      const now = seconds();
      const lit = onTime(now);
      if (lit !== undefined) shown[lit] ??= now;
      frame = requestAnimationFrame(draw);
    };
    draw();
    try {
      const message = await ended;
      if (message.type !== "ended") throw new Error("Not expected.");
      const { sound } = message;
      // No space was left, for example.
      if (ending === "complete" && sound.startFrame + sound.frames < until) ending = "broken off";
      // It begins later than planned if the first sound was lost.
      const late = (sound.startFrame - from) / sampleRate;
      return { sound, ending, shown: shown.map((at) => (at === undefined ? undefined : at - late)) };
    } finally {
      clearInterval(waiting);
      cancelAnimationFrame(frame);
      this.breakOff = undefined;
    }
  }

  /** Ends the recording which is going on. */
  stop(): void {
    this.breakOff?.("stopped");
  }

  async writeLabel(id: string, label: string): Promise<void> {
    await this.ask({ type: "label", id, label }, "labelled");
  }

  private tell(command: RecorderCommand, transfer: Transferable[] = []): void {
    this.worker.postMessage(command, transfer);
  }

  private ask(command: RecorderCommand, type: RecorderMessage["type"]): Promise<RecorderMessage> {
    return new Promise((resolve, reject) => {
      this.answers.push({ type, resolve, reject });
      this.tell(command);
    });
  }

  private receive(message: RecorderMessage): void {
    if (message.type === "level") {
      this.handlers.onLevel(message);
      return;
    }
    if (message.type === "failed") {
      this.handlers.onFailure(message.isFull, message.message);
      const goesOn = (type: RecorderMessage["type"]) => type === "ended" && !message.isOver;
      const failed = this.answers.filter(({ type }) => !goesOn(type));
      this.answers = this.answers.filter(({ type }) => goesOn(type));
      for (const { reject } of failed) reject(new Error(message.message));
      return;
    }
    const at = this.answers.findIndex(({ type }) => type === message.type);
    if (at >= 0) this.answers.splice(at, 1)[0].resolve(message);
  }

  private lose(problem: Problem, details: string): void {
    this.turnOff();
    this.handlers.onLost(problem, details);
  }
}

