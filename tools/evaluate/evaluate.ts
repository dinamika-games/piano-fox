// `npm run evaluate`: whether the goals of DESIGN.md, section 9, are met on the recordings. The
// command around it is evaluate.mjs; docs/RECORDINGS.md tells how to read what it prints.

import { median } from "../../src/hearing/tuning.ts";
import type { Label } from "../../src/recording/label.ts";
import { hasVoices, type Judged, judgeRecording } from "./cases.ts";
import { type AskNetwork, hear, helloHands, helloPiano, type Setting } from "./hear.ts";
import { findRecordings, type Found, type LeftOut, type Recording } from "./recordings.ts";
import { format, goalTable, MEASURES, titleOf } from "./table.ts";

export interface Evaluated {
  recording: Recording;
  label: Label;
  judged: Judged;
}

export interface Evaluation {
  found: Found;
  results: Evaluated[];
  /** What went wrong while listening; these recordings do not count. */
  failed: LeftOut[];
  /** What to know about how the game was set, and about the sound. */
  remarks: string[];
  hasNetwork: boolean;
}

export interface Options {
  /** Without it, only claps and the times of the strikes can be judged. */
  askNetwork?: AskNetwork;
  /** Before each recording. */
  onProgress?: (recording: Recording, index: number, count: number) => void;
}

/**
 * The browser is updated now and then, but it stays the same device. NOTE: The model stays as it is,
 * as its number belongs to its name.
 */
export function deviceOf({ device }: Pick<Label, "device">): string {
  if (device.startsWith("Mozilla/")) return device.replace(/\/[\d.]+/g, "");
  return device
    .split("; ")
    .map((part, i) => (i < 2 ? part.replace(/\s+[\d.]+$/, "") : part))
    .join("; ");
}

const dayOf = ({ recordedAt }: Label) => recordedAt.slice(0, 10);
const microphoneOf = ({ microphone }: Label) => microphone.applied.device ?? "";
const isHere = (a: Label, b: Label) => deviceOf(a) === deviceOf(b) && microphoneOf(a) === microphoneOf(b);

/** Finds out what the game would know before the first game, from recordings of the five keys and the four claps. */
class Settings {
  readonly remarks = new Set<string>();
  private readonly pianos: { label: Label; piano: NonNullable<Setting["piano"]> }[] = [];
  private readonly claps: { label: Label; claps: NonNullable<Setting["claps"]> }[] = [];

  constructor(recordings: readonly Recording[]) {
    for (const recording of recordings) {
      const { label, path } = recording;
      try {
        if (label.task.id.endsWith("five-keys")) {
          const piano = helloPiano(recording);
          if (typeof piano === "string") this.remarks.add(`${path}: the five keys do not give the tuning (${piano}).`);
          else {
            this.pianos.push({ label, piano });
            const off = piano.needsConfirmation ? " So far off, the game asks an adult first." : "";
            this.remarks.add(`${path}: the piano is ${piano.cents.toFixed(0)} cents off, a typical key has ${piano.level.toFixed(0)} dB.${off}`);
          }
        } else if (label.task.id.endsWith("four-claps")) {
          const claps = helloHands(recording);
          if (typeof claps === "string") this.remarks.add(`${path}: the four claps do not give a level (${claps}).`);
          else {
            this.claps.push({ label, claps });
            this.remarks.add(`${path}: a typical clap has ${claps.level.toFixed(0)} dB.`);
          }
        }
      } catch (error) {
        this.remarks.add(`${path}: ${String(error)}`);
      }
    }
  }

  of({ label, path }: Recording): Setting {
    if (label.task.mode === "clapping") {
      const claps = this.nearest(this.claps, label, true)?.claps;
      if (claps === undefined) this.remarks.add(`${path}: no four claps of the same day, device and person, so without the level of the claps.`);
      return { claps };
    }
    const own = this.nearest(this.pianos, label, true) ?? this.nearest(this.pianos, label, false);
    if (own !== undefined) {
      if (dayOf(own.label) !== dayOf(label)) this.remarks.add(`${path}: no five keys of this day, so with the tuning of ${dayOf(own.label)}.`);
      return { piano: own.piano };
    }
    if (Number.isFinite(label.piano?.cents) && Number.isFinite(label.piano?.level)) {
      this.remarks.add(`${path}: no five keys of this device, so with the tuning which the page knew.`);
      return { piano: label.piano! };
    }
    this.remarks.add(`${path}: no five keys of this device, so as if the piano were in tune and loud enough.`);
    return {};
  }

  /** Of the same day if there is one, the last one before; if not, of another day, but only if allowed. */
  private nearest<T extends { label: Label }>(all: readonly T[], label: Label, sameDay: boolean): T | undefined {
    const at = Date.parse(label.recordedAt);
    const distance = (one: Label) => {
      const seconds = (Date.parse(one.recordedAt) - at) / 1000;
      return seconds <= 0 ? -seconds : seconds + 24 * 3600;
    };
    return all
      .filter((one) => isHere(one.label, label) && (!sameDay || dayOf(one.label) === dayOf(label)))
      .filter((one) => label.task.mode === "piano" || one.label.by === label.by)
      .sort((a, b) => Number(b.label.by === label.by) - Number(a.label.by === label.by) || distance(a.label) - distance(b.label))[0];
  }
}

/** Never throws because of a recording. */
export async function evaluate(folders: readonly string[], { askNetwork, onProgress }: Options = {}): Promise<Evaluation> {
  const found = findRecordings(folders);
  const evaluation: Evaluation = { found, results: [], failed: [], remarks: [], hasNetwork: askNetwork !== undefined };
  const settings = new Settings(found.recordings);
  for (const [i, recording] of found.recordings.entries()) {
    onProgress?.(recording, i, found.recordings.length);
    const { label, path } = recording;
    try {
      const heard = await hear(recording, settings.of(recording), askNetwork);
      evaluation.results.push({ recording, label, judged: judgeRecording(recording, heard) });
      if (heard.lowered) settings.remarks.add(`${path}: the claps got so soft that their level was lowered.`);
      const zeros = heard.holes.filter(({ kind }) => kind === "zeros").reduce((sum, { from, to }) => sum + to - from, 0);
      if (zeros > 0.05 * heard.seconds) {
        settings.remarks.add(`${path}: ${Math.round((100 * zeros) / heard.seconds)}% of the sound are zeros. Does the device suppress what it takes for noise?`);
      }
    } catch (error) {
      evaluation.failed.push({ path, reason: `the evaluation failed: ${error instanceof Error ? error.message : String(error)}` });
    }
    const filters = Object.entries({ echoCancellation: "echo cancellation", noiseSuppression: "noise suppression", autoGainControl: "automatic gain" })
      .filter(([name]) => label.microphone.applied[name as "noiseSuppression"] === "on")
      .map(([, name]) => name);
    if (filters.length > 0) settings.remarks.add(`${path}: the browser did not switch off ${filters.join(" and ")}.`);
  }
  evaluation.remarks = [...settings.remarks];
  return evaluation;
}

function groupBy<T>(items: readonly T[], nameOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(nameOf(item), [...(groups.get(nameOf(item)) ?? []), item]);
  return groups;
}

const list = (title: string, items: readonly string[]) => (items.length === 0 ? [] : ["", title, ...items.map((item) => `  ${item}`)]);
const listLeftOut = (title: string, items: readonly LeftOut[]) => list(title, items.map(({ path, reason }) => `${path}: ${reason}`));
const recordings = (count: number) => `${count} recording${count === 1 ? "" : "s"}`;
const time = (seconds: number) => `${seconds.toFixed(2).padStart(7)} s`;

export function print({ found, results, failed, remarks, hasNetwork }: Evaluation, place: string): string {
  const leftOut = [
    ...listLeftOut("Not as asked, so left out until somebody has looked at them:", found.notAsAsked),
    ...listLeftOut("Left out, as they cannot be used:", [...found.unreadable, ...failed]),
  ];
  if (results.length === 0) {
    const nothing = found.recordings.length + found.notAsAsked.length + found.unreadable.length === 0;
    return [
      nothing ? `Nothing to evaluate: there are no recordings in ${place}.` : `Nothing to evaluate: none of what is in ${place} can be used.`,
      "docs/RECORDINGS.md tells how to record, and where to put the archive.",
      ...leftOut,
    ].join("\n");
  }

  const needNetwork = results.filter(({ label }) => label.task.mode === "piano").length;
  const lines = [`${recordings(results.length)} from ${place}${found.copies > 0 ? ` (${found.copies} more are copies of them, and count once)` : ""}.`];
  if (!hasNetwork && needNetwork > 0) {
    lines.push("", `THE PIANO WAS NOT JUDGED: the network is missing, so ${recordings(needNetwork)} can say nothing about right and wrong. Run \`git lfs pull\`.`);
  }

  const devices = groupBy(results, ({ label }) => deviceOf(label));
  const tables = [...devices].map(([device, own]): [string, Evaluated[]] => [`${device} (${recordings(own.length)})`, own]);
  if (devices.size > 1) tables.unshift(["All devices together (gate 0 asks for each one alone)", results]);
  for (const [title, own] of tables) lines.push("", `## ${title}`, "", goalTable(own));
  lines.push(
    "",
    "The interval takes the cases for independent. They are not: one piano, one room, few people, and with two hands several cases",
    "from each chord. So the true values may lie further out. What is unclear counts as an error at the upper end only.",
  );

  const errors = results.flatMap(({ judged }) => judged.onsetErrors);
  const measured = errors.filter((error) => error !== undefined);
  if (errors.length === 0) {
    lines.push("", "The error of the onset cannot be judged: nobody has marked strikes by hand yet (docs/RECORDINGS.md, \"When was it struck?\").");
  } else {
    const sizes = measured.map(Math.abs).sort((a, b) => a - b);
    const ms = (seconds: number) => `${Math.round(1000 * seconds) || 0} ms`;
    const known = sizes.length === 0 ? "" : ` Of the others, the error is ${ms(median(measured))} (median; below 0: too early), and 95% are within ${ms(sizes[Math.ceil(0.95 * sizes.length) - 1])}.`;
    lines.push("", `Onsets: ${errors.length} strikes were marked by hand, ${errors.length - measured.length} of them missed.${known}`);
  }

  const alone = results.flatMap(({ judged, label }) => (judged.alone === undefined ? [] : [{ ...judged.alone, device: deviceOf(label) }]));
  if (alone.length > 0) {
    const one = (value: number) => value.toFixed(1);
    const rows = [...groupBy(alone, ({ device, what }) => `${what}, ${device}`)].map(([name, all]) => {
      const minutes = all.reduce((sum, { minutes }) => sum + minutes, 0);
      const mean = (of: "right" | "wrong" | "mostRight") => all.reduce((sum, one) => sum + one[of] * one.minutes, 0) / minutes;
      return [name, one(minutes), one(mean("right")), one(mean("mostRight")), one(mean("wrong"))];
    });
    lines.push("", "Nobody plays: how often the game would answer in a minute, on average over all keys which it may expect (no goal)", "");
    lines.push(format([["Sound", "Minutes", "Right", "Right, worst key", "Wrong"], ...rows]));
  }

  lines.push("", "## What went wrong, to listen to it");
  for (const { recording, label, judged } of results) {
    const mistakes = [...judged.mistakes].sort((a, b) => a.seconds - b.seconds);
    if (mistakes.length === 0) continue;
    lines.push("", `${recording.path} (${deviceOf(label)}${hasVoices(label) ? ", with voices" : ""})`);
    for (const { seconds, measure, text } of mistakes) lines.push(`${time(seconds)}  ${titleOf(measure)}. ${text}`);
  }
  if (results.every(({ judged }) => judged.mistakes.length === 0)) lines.push("", "Nothing.");

  const cases = results.flatMap(({ recording, judged }) => judged.leftOut.map(({ seconds, reason }) => `${recording.path}, ${seconds.toFixed(2)} s: ${reason}`));
  lines.push(...leftOut, ...list("Single cases which were left out:", cases), ...list("Good to know:", remarks));
  return lines.join("\n");
}

/** Errors, cases and unclear ones of each measure, for the recordings in test/recordings/. */
export type Notes = Record<string, Partial<Record<string, [errors: number, cases: number, unclear: number]>>>;

export function notesOf(results: readonly Evaluated[]): Notes {
  return Object.fromEntries(
    results.map(({ label, judged }) => [
      label.id,
      Object.fromEntries(
        MEASURES.flatMap(({ id, each }) => {
          const count = judged.counts.get(id);
          // For what is counted in a minute, tenths of a second.
          return count === undefined ? [] : [[id, [count.errors, each === "case" ? count.cases : Math.round(600 * count.minutes), count.unclear]]];
        }),
      ),
    ]),
  );
}

/** What got worse against the notes, one line each: more errors, more unclear cases, or fewer cases. */
export function worseThan(noted: Notes, now: Notes): string[] {
  const worse: string[] = [];
  for (const id of new Set([...Object.keys(noted), ...Object.keys(now)])) {
    if (now[id] === undefined) worse.push(`${id}: is noted, but was not evaluated`);
    else if (noted[id] === undefined) worse.push(`${id}: has no numbers noted yet`);
    else {
      for (const measure of new Set([...Object.keys(noted[id]), ...Object.keys(now[id])])) {
        const [errors, cases, unclear] = now[id][measure] ?? [0, 0, 0];
        const [oldErrors, oldCases, oldUnclear] = noted[id][measure] ?? [0, 0, 0];
        if (errors <= oldErrors && cases >= oldCases && unclear <= oldUnclear) continue;
        worse.push(`${id}, ${measure}: ${errors} errors of ${cases} and ${unclear} unclear, noted were ${oldErrors} of ${oldCases} and ${oldUnclear}`);
      }
    }
  }
  return worse;
}
