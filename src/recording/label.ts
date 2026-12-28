// What is written beside each recording: what was asked, and how it was recorded.
// docs/RECORDINGS.md describes it for whoever reads the files; change both together.

import type { StoredClaps } from "../hearing/clapstore.ts";
import type { StoredPiano } from "../hearing/pianostore.ts";
import type { AppliedSettings } from "../input/applied.ts";
import type { Action, Task } from "./plan.ts";
import type { TakeSound } from "./take.ts";

export const FORMAT = "piano-fox-recording";
export const FORMAT_VERSION = 1;

/** How it ended: all of it, by the button, or by a closed page, a call or a lost microphone. */
export type Ending = "complete" | "stopped" | "broken off";

export interface Label {
  format: typeof FORMAT;
  version: typeof FORMAT_VERSION;
  /** The name of the files, without the ending. */
  id: string;
  recordedAt: string;
  app: { version: string; commit: string };
  task: Pick<Task, "id" | "part" | "mode" | "touch" | "voice" | "noise"> & { title: string; text: string; beatSeconds: number };
  by: Task["by"];
  /**
   * What lit up, in seconds from the start of the file. The strike comes some tenths of a second
   * around it: the exact times are not known.
   */
  asked: { seconds: number; play: readonly Action[]; expected: readonly Action[] }[];
  ending: Ending;
  /** What the adult says; `null`: did not say yet. */
  asAsked: boolean | null;
  voices: boolean;
  note: string;
  /** `null` if the page was closed before the end. */
  sound: (TakeSound & { sampleRate: number }) | null;
  microphone: {
    applied: AppliedSettings;
    /** All which the browser tells, without the numbers which identify the device. */
    settings: Record<string, unknown>;
    fellBack: boolean;
  };
  audio: { sampleRate: number; baseLatency: number | null };
  device: string;
  /** What this page knew then; `null`: nothing. Nothing of it was applied to the sound. */
  piano: StoredPiano | null;
  clapLevel: StoredClaps | null;
  /**
   * Only in test/recordings/, by tools/recordings/publish.mjs: a person listened to the sound with
   * this SHA-256, and heard nobody. Such a label tells less, see docs/RECORDINGS.md.
   */
  published?: { listened: true; sha256: string };
}

/** `null` if this is no label which we understand. */
export function readLabel(text: string): Label | null {
  try {
    const data = JSON.parse(text) as Partial<Label> | null;
    return data?.format === FORMAT && data.version === FORMAT_VERSION ? (data as Label) : null;
  } catch {
    return null;
  }
}

export const writeLabel = (label: Label) => `${JSON.stringify(label, null, 2)}\n`;

/** NOTE: `deviceId` and `groupId` would tell this browser from all others. */
export function settingsToTell(settings: MediaTrackSettings): Record<string, unknown> {
  const { deviceId: _, groupId: __, ...others } = settings;
  return others;
}

/** The name sorts by time, and tells the task: "20261228-153012-buns". */
export function idOf(task: Task, at: Date): string {
  return `${localTime(at)}-${task.id}`;
}

/** As in "20261228-153012", on the clock of the device. */
export function localTime(at: Date): string {
  const two = (value: number) => String(value).padStart(2, "0");
  const date = `${at.getFullYear()}${two(at.getMonth() + 1)}${two(at.getDate())}`;
  return `${date}-${two(at.getHours())}${two(at.getMinutes())}${two(at.getSeconds())}`;
}

/** Whoever publishes recordings has to leave out this folder. */
export const folderOf = ({ voices }: Pick<Label, "voices">) => (voices ? "voices" : "no-voices");

/** Worth a warning: the sound may be of no use. */
export type Trouble = "lost" | "tooLoud" | "silent";
/** In dB; the noise of a room in a phone is louder. */
const SILENT = -85;
const MOST_CLIPPED = 20;

export function troublesOf({ sound }: Pick<Label, "sound">): Trouble[] {
  if (sound === null) return [];
  const troubles: Trouble[] = [];
  if (sound.gaps.length > 0) troubles.push("lost");
  if (sound.clipped > MOST_CLIPPED) troubles.push("tooLoud");
  if ((sound.level ?? -Infinity) < SILENT) troubles.push("silent");
  return troubles;
}
