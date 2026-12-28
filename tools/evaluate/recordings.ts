// Finds the recordings in a folder, packed or unpacked, and reads them (docs/RECORDINGS.md, "The
// archive"). Whatever is broken is left out with a reason; nothing here throws for a broken file.

import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { FORMAT, type Label, readLabel } from "../../src/recording/label.ts";
import type { Action } from "../../src/recording/plan.ts";
import { openZip } from "./unzip.ts";

export interface Sound {
  samples: Float32Array;
  sampleRate: number;
}

/** A strike which a person marked. */
export interface Mark {
  seconds: number;
  what: "key" | "clap";
}

export interface Recording {
  /** Where it lies, for whoever wants to listen to it. */
  path: string;
  label: Label;
  /** Without it, nobody marked the strikes. */
  marks?: Mark[];
  /** Read only when needed, as all together are too much for the memory. */
  sound(): Sound;
}

/** Something which is left out, and why. */
export interface LeftOut {
  path: string;
  reason: string;
}

export interface Found {
  /** Only those which count, in the order of their names. */
  recordings: Recording[];
  /** Those which people should look at: "not as asked", or nobody said. */
  notAsAsked: LeftOut[];
  unreadable: LeftOut[];
  /** How many were there a second time, e.g., packed and unpacked. */
  copies: number;
}

interface File {
  path: string;
  packed: boolean;
  read(): Buffer;
}

const MARKS = ".strikes.txt";
/** What macOS and we ourselves put there. */
const isHidden = (name: string) => name.startsWith(".") || name === "__MACOSX";
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function findRecordings(folders: readonly string[]): Found {
  const found: Found = { recordings: [], notAsAsked: [], unreadable: [], copies: 0 };
  const leaveOut = (path: string, reason: string) => found.unreadable.push({ path, reason });
  const files = new Map<string, File>();
  for (const folder of folders) for (const file of filesIn(folder, leaveOut)) files.set(file.path, file);

  const bySound = new Map<string, { recording: Recording; packed: boolean }[]>();
  for (const { path, packed, read } of files.values()) {
    if (path.endsWith(".wav") && !files.has(path.replace(/\.wav$/, ".json"))) leaveOut(path, "has no label beside it");
    if (path.endsWith(MARKS) && !files.has(path.slice(0, -MARKS.length) + ".wav")) leaveOut(path, "has no recording of this name beside it");
    if (!path.endsWith(".json")) continue;
    const stem = path.slice(0, -".json".length);
    const wav = files.get(`${stem}.wav`);
    try {
      const label = readChecked(read());
      if (wav === undefined) throw new Error("is a label without its sound");
      const bytes = wav.read();
      checkSound(readSound(bytes), label);
      const recording: Recording = { path: wav.path, label, sound: () => readSound(wav.read()) };
      const marks = files.get(stem + MARKS);
      if (marks !== undefined) {
        try {
          recording.marks = readMarks(marks.read().toString("utf8"));
        } catch (error) {
          leaveOut(marks.path, messageOf(error));
        }
      }
      const sha256 = createHash("sha256").update(bytes).digest("hex");
      bySound.set(sha256, [...(bySound.get(sha256) ?? []), { recording, packed }]);
    } catch (error) {
      leaveOut(path, messageOf(error));
    }
  }

  for (const copies of bySound.values()) {
    // What is unpacked may have been looked at and corrected. Otherwise, the newest archive.
    copies.sort((a, b) => Number(a.packed) - Number(b.packed) || (a.recording.path < b.recording.path ? 1 : -1));
    const { recording } = copies[0];
    recording.marks ??= copies.find(({ recording }) => recording.marks !== undefined)?.recording.marks;
    found.copies += copies.length - 1;
    const { asAsked, note } = recording.label;
    if (asAsked === true) found.recordings.push(recording);
    else {
      const reason = asAsked === false ? "not as asked" : "nobody said how it went";
      found.notAsAsked.push({ path: recording.path, reason: note ? `${reason}; note: ${JSON.stringify(note)}` : reason });
    }
  }
  const byName = (a: { path: string }, b: { path: string }) => (basename(a.path) < basename(b.path) ? -1 : 1);
  found.recordings.sort(byName);
  found.notAsAsked.sort(byName);
  return found;
}

function filesIn(folder: string, leaveOut: (path: string, reason: string) => void): File[] {
  const files: File[] = [];
  const addFile = (path: string) => {
    if (!/\.zip$/i.test(path)) {
      files.push({ path, packed: false, read: () => readFileSync(path) });
      return;
    }
    try {
      for (const { name, read } of openZip(path)) {
        if (!name.split("/").some(isHidden)) files.push({ path: `${path}/${name}`, packed: true, read });
      }
    } catch (error) {
      leaveOut(path, messageOf(error));
    }
  };
  const look = (path: string) => {
    try {
      if (!statSync(path).isDirectory()) return addFile(path);
      for (const { name } of readdirSync(path, { withFileTypes: true })) if (!isHidden(name)) look(join(path, name));
    } catch (error) {
      leaveOut(path, messageOf(error));
    }
  };
  look(folder);
  return files;
}

function readChecked(bytes: Buffer): Label {
  const text = bytes.toString("utf8");
  const label = readLabel(text);
  if (label === null) {
    let data: { format?: unknown; version?: unknown } | null = null;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error("is a damaged label");
    }
    throw new Error(data?.format === FORMAT ? `has the version ${data.version}, which is not known here` : "is not a label of a recording");
  }
  const problem = problemOf(label);
  if (problem !== undefined) throw new Error(`is a damaged label: ${problem}`);
  return label;
}

const isAction = (action: unknown): action is Action =>
  action === "clap" || action === "knock" || (Number.isInteger(action) && (action as number) >= 21 && (action as number) <= 108);
const isPosition = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0;

/** What is missing of all which we need. */
function problemOf({ id, recordedAt, task, by, asked, ending, asAsked, voices, sound, device, microphone }: Label): string | undefined {
  if (typeof id !== "string" || typeof recordedAt !== "string" || Number.isNaN(Date.parse(recordedAt))) return "no name or no date";
  if (typeof device !== "string" || typeof microphone?.applied !== "object" || microphone.applied === null) return "nothing about the device";
  if (typeof task?.id !== "string" || (task.mode !== "piano" && task.mode !== "clapping") || typeof task.voice !== "string") return "no task";
  if (!isPosition(task.beatSeconds) || task.beatSeconds === 0) return "no time for a beat";
  if (typeof by !== "string" || typeof voices !== "boolean") return "it does not say who can be heard";
  if (![true, false, null].includes(asAsked) || !["complete", "stopped", "broken off"].includes(ending)) return "it does not say how it went";
  if (!Array.isArray(asked) || asked.length === 0) return "nothing was asked";
  for (const [i, one] of asked.entries()) {
    if (!isPosition(one?.seconds) || (i > 0 && one.seconds <= asked[i - 1].seconds)) return `the time of number ${i + 1} is wrong`;
    if (![one.play, one.expected].every((actions) => Array.isArray(actions) && actions.every(isAction))) return `number ${i + 1} is not known here`;
  }
  if (sound !== null) {
    if (!isPosition(sound?.frames) || !isPosition(sound.sampleRate)) return "nothing about the sound";
    if (!Array.isArray(sound.gaps) || !sound.gaps.every((gap) => isPosition(gap?.at) && isPosition(gap.frames))) return "its gaps are wrong";
  }
  return undefined;
}

/** One channel of 32-bit floats, as src/recording/take.ts writes it. Throws if it is anything else, or cut off. */
export function readSound(bytes: Buffer): Sound {
  if (bytes.toString("latin1", 0, 24).startsWith("version https://git-lfs")) {
    throw new Error("has only a pointer of Git LFS instead of the sound; run `git lfs pull`");
  }
  if (bytes.length < 12 || bytes.toString("latin1", 0, 4) !== "RIFF" || bytes.toString("latin1", 8, 12) !== "WAVE") {
    throw new Error("has a sound which is no WAV file");
  }
  let sampleRate: number | undefined;
  for (let at = 12; at + 8 <= bytes.length; ) {
    const name = bytes.toString("latin1", at, at + 4);
    const size = bytes.readUInt32LE(at + 4);
    if (at + 8 + size > bytes.length) throw new Error("has a sound which is cut off; copy it again");
    if (name === "fmt " && size >= 16) {
      const isOurs = bytes.readUInt16LE(at + 8) === 3 && bytes.readUInt16LE(at + 10) === 1 && bytes.readUInt16LE(at + 22) === 32;
      if (!isOurs) throw new Error("has a sound of another kind than the page writes; was it saved by another program?");
      sampleRate = bytes.readUInt32LE(at + 12);
      if (sampleRate < 8000 || sampleRate > 192000) throw new Error(`has a sound with a sample rate of ${sampleRate} Hz`);
    } else if (name === "data") {
      if (sampleRate === undefined) break;
      const start = bytes.byteOffset + at + 8;
      const samples = new Float32Array(bytes.buffer.slice(start, start + 4 * Math.floor(size / 4)) as ArrayBuffer);
      if (samples.length === 0) throw new Error("has no sound in it");
      if (!samples.every((sample) => Math.abs(sample) < 1e3)) throw new Error("has a damaged sound");
      return { samples, sampleRate };
    }
    at += 8 + size + (size % 2);
  }
  throw new Error("has a damaged WAV file");
}

function checkSound({ samples, sampleRate }: Sound, { sound }: Label): void {
  // NOTE: The label does not know it if the page was closed.
  if (sound !== null && (sound.frames !== samples.length || sound.sampleRate !== sampleRate)) {
    throw new Error("does not fit its sound: another length or sample rate");
  }
  if (samples.every((sample) => sample === 0)) throw new Error("has only zeros as its sound: the microphone gave nothing");
}

/** The labels as Audacity exports them: start, end and text, with tabs between. Throws if a line is none. */
export function readMarks(text: string): Mark[] {
  const marks: Mark[] = [];
  for (const [i, line] of text.replace(/^\uFEFF/, "").split(/\r?\n/).entries()) {
    // Lines with a backslash tell of the frequencies which were selected.
    if (line.trim() === "" || line.startsWith("\\")) continue;
    const [start, , what = ""] = line.split("\t");
    const seconds = Number(start.trim().replace(",", "."));
    if (start.trim() === "" || !(seconds >= 0)) throw new Error(`line ${i + 1} does not start with a time: ${JSON.stringify(line)}`);
    marks.push({ seconds, what: /^\s*clap/i.test(what) ? "clap" : "key" });
  }
  if (marks.length === 0) throw new Error("has no marks in it");
  return marks.sort((a, b) => a.seconds - b.seconds);
}
