// That no recording with voices gets into the public repository. The first test looks at the
// repository itself, so it also fails in CI.

import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { FORMAT, FORMAT_VERSION, type Label, readLabel, writeLabel } from "../src/recording/label.ts";
import { filesInGit } from "../tools/recordings/check.mjs";
import * as rules from "../tools/recordings/rules.mjs";

const { problemsOf, publicLabel } = rules;
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SHA = "0123456789abcdef".repeat(4);
const ID = "buns-01234567";

const LABEL: Label = {
  format: FORMAT,
  version: FORMAT_VERSION,
  id: "20261228-152210-buns",
  recordedAt: "2026-12-28T14:22:10.123Z",
  app: { version: "0.0.0", commit: "b6500fe" },
  task: { id: "buns", part: "tunes", mode: "piano", touch: "usual", voice: "none", noise: false, title: "Buns", text: "Play.", beatSeconds: 0.8 },
  by: "child",
  asked: [{ seconds: 3.004, play: [64], expected: [64] }],
  ending: "complete",
  asAsked: true,
  voices: false,
  note: "Mira was tired",
  sound: { startFrame: 5, frames: 48000, gaps: [], level: -38.2, clipped: 0, sampleRate: 48000 },
  microphone: {
    applied: { device: "Mira's headset", echoCancellation: "off", noiseSuppression: "off", autoGainControl: "off", sampleRate: 48000, channelCount: 1 },
    settings: { label: "Mira's headset", sampleRate: 48000 },
    fellBack: false,
  },
  audio: { sampleRate: 48000, baseLatency: 0.01 },
  device: "Chrome 159.0.1; Android 16.0.0; SM-A155F",
  piano: { cents: -12, certainty: 0.9, level: -30, measuredAt: Date.UTC(2026, 11, 28, 14, 20, 5) },
  clapLevel: null,
};

const file = (path: string, content: string | Uint8Array) => ({ path, bytes: Buffer.from(content), beginning: undefined as Buffer | undefined });
const pointer = (sha = SHA) => `version https://git-lfs.github.com/spec/v1\noid sha256:${sha}\nsize 192058\n`;
const published = (change: object = {}) => [
  file(`test/recordings/${ID}.wav`, pointer()),
  file(`test/recordings/${ID}.json`, writeLabel({ ...publicLabel(LABEL, SHA), ...change } as Label)),
];

describe.skipIf(!existsSync(`${ROOT}.git`))("this repository", () => {
  it("has no recording which must not be public", () => {
    expect(problemsOf(filesInGit())).toEqual([]);
  });

  it("ignores recordings wherever they are dropped", () => {
    const dropped = ["recordings/notes.txt", "a.wav", "src/B.WAV", "docs/x.zip", "public/sounds/a.flac", "public/sounds/piano.wav", "x/public/sounds/piano.flac", "piano-fox-recordings-20261228-153012/README.txt"];
    for (const folder of ["", "test/recordings/", "public/", "tools/x/"]) {
      dropped.push(`${folder}20261228-152210-buns.wav`, `${folder}20261228-152210-buns.json`, `${folder}voices/a.json`, `${folder}no-voices/a.json`);
    }
    const ignored = (paths: string[]) => {
      try {
        const args = ["check-ignore", "--no-index", "--stdin"];
        return execFileSync("git", args, { cwd: ROOT, input: paths.join("\n"), encoding: "utf8" }).trim().split("\n");
      } catch {
        // Git fails if it ignores none of them.
        return [];
      }
    };
    expect(ignored(dropped)).toEqual(dropped);
    expect(ignored([`test/recordings/${ID}.wav`, `test/recordings/${ID}.json`, "public/sounds/piano.flac", "public/voice/en/hide.won.mp3"])).toEqual([]);
  });
});

describe("the check of the recordings", () => {
  it("knows the format of the page", () => {
    expect([rules.FORMAT, rules.FORMAT_VERSION]).toEqual([FORMAT, FORMAT_VERSION]);
  });

  it("accepts what was published as it should be, and other files", () => {
    expect(problemsOf([...published(), file("package.json", "{}"), file("public/network/piano.onnx", pointer("f".repeat(64)))])).toEqual([]);
  });

  const [[game, gameSha]] = [...rules.GAME_SOUNDS];

  it("accepts the sound of the game, but nothing else at its place", () => {
    expect(problemsOf([file(game, pointer(gameSha))])).toEqual([]);
    expect(problemsOf([file(game, pointer())])).toHaveLength(1);
    expect(problemsOf([file(game, "fLaC")])).toHaveLength(1);
    expect(problemsOf([file(game, writeLabel(LABEL))])).toHaveLength(1);
  });

  it("accepts the voice of the fox only as the program made it", () => {
    const [path, list] = ["public/voice/en/a.b.mp3", "public/voice/en/index.json"];
    const index = (more = {}) => file(list, JSON.stringify({ voice: rules.COMPUTED_VOICES[0], sentences: { "a.b": { sha256: SHA } }, ...more }));
    expect(problemsOf([file(path, pointer()), index()])).toEqual([]);
    expect(problemsOf([file(path, pointer("f".repeat(64))), index()])).toHaveLength(1);
    expect(problemsOf([file(path, "ID3")])).toHaveLength(1);
    expect(problemsOf([file(path, pointer())])).toHaveLength(1);
    expect(problemsOf([file(path, pointer()), index({ voice: "Mira" })])).toHaveLength(1);
    expect(problemsOf([file("public/voice/en/20261228-152210-buns.mp3", pointer()), index()])).toHaveLength(1);
  });

  it.each([
    ["another sound beside that of the game", file("public/sounds/a.flac", pointer(gameSha))],
    ["the sound of the game elsewhere", file("public/piano.flac", pointer(gameSha))],
    ["the place for this computer", file("recordings/README.txt", "")],
    ["an archive", file("docs/a.zip", "")],
    ["sound elsewhere", file("public/a.MP3", "")],
    ["a name of the page", file("src/20261228-152210-buns.strikes.txt", "")],
    ["a folder of the page", file("x/voices/a.txt", "")],
    ["a label with another name", file("docs/a.txt", writeLabel(LABEL))],
    ["sound with another name", file("docs/a.txt", "RIFF\0\0\0\0WAVEfmt ")],
    ["sound with another name in Git LFS", { ...file("a.onnx", pointer()), beginning: Buffer.from("RIFF\0\0\0\0WAVEfmt ") }],
    ["another file among the published ones", file("test/recordings/a.txt", "")],
    ["sound without a label", published()[0]],
    ["a label without sound", published()[1]],
  ])("refuses %s", (_, wrong) => {
    expect(problemsOf([wrong])).toHaveLength(1);
  });

  it.each([
    ["marked with voices", { voices: true }, "marked with voices"],
    ["without this mark", { voices: undefined }, "marked with voices"],
    ["of a task with counting", { task: { ...LABEL.task, voice: "counting" } }, "counting"],
    ["to which nobody listened", { published: undefined }, "listened"],
    ["whose sound was exchanged", { published: { listened: true, sha256: "f".repeat(64) } }, "not the one"],
    ["with a note", { note: "Mira" }, "tells more"],
    ["with the exact time", { recordedAt: LABEL.recordedAt }, "tells more"],
    ["with a field nobody knows", { child: "Mira" }, "tells more"],
  ])("refuses a published recording %s", (_, change, problem) => {
    expect(problemsOf(published(change)).join("\n")).toContain(problem);
  });

  it("refuses published sound outside of Git LFS", () => {
    expect(problemsOf([file(`test/recordings/${ID}.wav`, "RIFF\0\0\0\0WAVE"), published()[1]]).join("\n")).toContain("not in Git LFS");
  });
});

describe("a published label", () => {
  const text = writeLabel(publicLabel(LABEL, SHA) as Label);

  it("tells no names, no time of the day and no model", () => {
    expect(text).not.toMatch(/Mira|headset|14:2|152210|SM-A155F|159/);
    const label = readLabel(text)!;
    expect(label).toMatchObject({ id: ID, recordedAt: "2026-12-28", device: "Android", note: "" });
    expect(label.piano!.measuredAt).toBe(Date.UTC(2026, 11, 28));
  });

  it("still has what the evaluation needs", () => {
    const { task, asked, ending, asAsked, sound } = LABEL;
    expect(readLabel(text)).toMatchObject({ task, asked, ending, asAsked, sound });
  });
});
