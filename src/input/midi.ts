// A digital piano on a cable (Web MIDI): its keys as the same events as from the microphone, exact and at once, so there is nothing to
// hear and nothing to load. What the browsers ask and what real pianos send: docs/MIDI.md.
//
// Only `canUseMidi`, `mayUseMidi` and `askForMidi` need a browser; a test can make up what `MidiKeys` needs.

import type { Played } from "./played.ts";

/** What we need of a MIDIInput. */
export type MidiPort = Pick<MIDIInput, "id" | "name" | "state" | "connection" | "open" | "onmidimessage">;
/** What we need of a MIDIAccess. */
export interface MidiAccess {
  readonly inputs: { values(): Iterable<MidiPort> };
  onstatechange: ((event: never) => unknown) | null;
}

export interface MidiHandlers {
  /** `name` is that of the piano, as the browser gives it. */
  onPlayed(played: Played, name: string): void;
  /** Something was plugged in or out, switched on or off. */
  onChange(): void;
}

/** "Note on", in the upper half of the first byte; the lower half is the channel. All else is of no use to us: clock, active sensing, pedals. */
const NOTE_ON = 0x90;
/** Channel 10, counted from 0: by General MIDI only drums, as those of an accompaniment. */
const DRUMS = 9;
/**
 * In milliseconds. The same key again so soon is the same strike, told twice: by two layered voices on two channels, or by a piano with two
 * connections. No finger is so quick.
 */
const TWICE = 50;
/** Linux always has this port, though nothing is connected. */
const NO_PIANO = /^midi through/i;

export class MidiKeys {
  private readonly access: MidiAccess;
  private readonly secondsAt: (timeStamp: number) => number;
  private readonly handlers: MidiHandlers;
  private readonly shift: number;
  private readonly listening = new Map<MidiPort, MidiPort["onmidimessage"]>();
  /** When each key was struck last, by the time stamps. */
  private readonly struck = new Map<number, number>();

  /** `secondsAt` as for `Keys`. `shift`: so many semitones the piano sends too high, by its settings. */
  constructor(access: MidiAccess, secondsAt: (timeStamp: number) => number, handlers: MidiHandlers, shift = 0) {
    this.access = access;
    this.secondsAt = secondsAt;
    this.handlers = handlers;
    this.shift = shift;
    access.onstatechange = () => {
      this.listen();
      handlers.onChange();
    };
    this.listen();
  }

  /** The names of all which is connected now. */
  get names(): string[] {
    return this.pianos.map(nameOf);
  }

  /** It hears no more. The connection itself stays, for the next game. */
  stop(): void {
    this.access.onstatechange = null;
    // NOTE: The next game may listen already.
    for (const [port, listener] of this.listening) if (port.onmidimessage === listener) port.onmidimessage = null;
    this.listening.clear();
  }

  private get pianos(): MidiPort[] {
    return [...this.access.inputs.values()].filter((port) => port.state === "connected" && !NO_PIANO.test(port.name ?? ""));
  }

  /** To all of them, as nobody knows which one is the piano. Also to one which has just come, or come back. */
  private listen(): void {
    for (const port of this.pianos) {
      if (!this.listening.has(port)) {
        const listener = ({ data, timeStamp }: MIDIMessageEvent) => this.hear(data, timeStamp, nameOf(port));
        this.listening.set(port, listener);
        port.onmidimessage = listener;
      }
      // NOTE: On Windows, another program may have it for itself. Then nothing is heard, and docs/MIDI.md tells an adult why.
      if (port.connection === "closed") port.open().catch((error: unknown) => console.warn(error));
    }
  }

  private hear(data: Uint8Array | null, timeStamp: number, name: string): void {
    const [status = 0, key = 0, velocity = 0] = data ?? [];
    // Without velocity, it is the end of the tone.
    if ((status & 0xf0) !== NOTE_ON || (status & 0x0f) === DRUMS || velocity === 0) return;
    const last = this.struck.get(key);
    if (last !== undefined && Math.abs(timeStamp - last) < TWICE) return;
    this.struck.set(key, timeStamp);
    this.handlers.onPlayed({ what: key - this.shift, seconds: this.secondsAt(timeStamp), certainty: 1, source: "midi" }, name);
  }
}

const nameOf = ({ name, id }: MidiPort) => name ?? id;

/** Not in Safari, thus on no iPhone or iPad, nor in Firefox on Android. */
export const canUseMidi = (): boolean => typeof navigator.requestMIDIAccess === "function";

/** One for the whole page. */
let asked: Promise<MIDIAccess> | undefined;

/** The browser may ask, so only after an adult has chosen it. */
export function askForMidi(): Promise<MIDIAccess> {
  asked ??= navigator.requestMIDIAccess().catch((error: unknown) => {
    // Another time, it may be allowed, or the piano be connected.
    asked = undefined;
    throw error;
  });
  return asked;
}

/** Without any question: `undefined` if it was not allowed before, or not any more. */
export async function mayUseMidi(): Promise<MIDIAccess | undefined> {
  try {
    if (asked !== undefined) return await asked;
    const { state } = await navigator.permissions.query({ name: "midi" as PermissionName });
    return state === "granted" ? await askForMidi() : undefined;
  } catch (error) {
    console.warn(error);
    return undefined;
  }
}
