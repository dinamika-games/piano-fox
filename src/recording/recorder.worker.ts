// Takes the sound from the audio thread, and writes it to the files of this page. Nothing else
// runs here, so a slow device loses no sound. What is not recorded is only looked at for how
// loud it is, and forgotten.

import type { Block } from "../hearing/blocks.ts";
import { Level, type Loudness } from "../hearing/level.ts";
import { labelName, openFolder, soundName } from "./files.ts";
import { type TakeSound, TakeWriter } from "./take.ts";

/** What the page tells the worker. */
export type RecorderCommand =
  /** The microphone was turned on: the blocks come over `port`. */
  | { type: "listen"; port: MessagePort; sampleRate: number }
  /** Makes the files; `label` is what is already known. Answered with "opened". */
  | { type: "open"; id: string; label: string }
  /** Records the sound between these frames into the files which are open. */
  | { type: "record"; from: number; until: number }
  | { type: "endAt"; frame: number }
  /** Ends now, as no more sound comes. */
  | { type: "cut" }
  /** Writes the label of a recording anew. Answered with "labelled". */
  | { type: "label"; id: string; label: string };

export type RecorderMessage =
  | ({ type: "level"; seconds: number } & Loudness)
  | { type: "opened" }
  | { type: "ended"; sound: TakeSound }
  | { type: "labelled" }
  /** Unless it `isOver`, "ended" still comes for the recording which is going on. */
  | { type: "failed"; isFull: boolean; isOver: boolean; message: string };

const tell = (message: RecorderMessage) => postMessage(message);

/** In seconds. */
const BETWEEN_LEVELS = 0.1;

let sampleRate = 0;
let opened: FileSystemSyncAccessHandle | undefined;
let take: TakeWriter | undefined;

function listen(port: MessagePort): void {
  const level = new Level();
  let count = 0;
  port.onmessage = ({ data: block }: MessageEvent<Block>) => {
    const { frame, length, samples } = block;
    level.add(samples.subarray(0, length));
    count += length;
    if (count >= BETWEEN_LEVELS * sampleRate) {
      tell({ type: "level", seconds: (frame + length) / sampleRate, ...level.take() });
      count = 0;
    }
    try {
      if (take?.add(block)) end();
    } catch (error) {
      // What was written before is still good.
      fail(error, false);
      end();
    }
    port.postMessage(samples, [samples.buffer]);
  };
}

function end(): void {
  const ended = take;
  take = undefined;
  if (ended === undefined) return;
  try {
    tell({ type: "ended", sound: ended.close((error) => fail(error, false)) });
  } catch (error) {
    fail(error);
  }
}

function fail(error: unknown, isOver = true): void {
  const isFull = (error as { name?: string } | null)?.name === "QuotaExceededError";
  tell({ type: "failed", isFull, isOver, message: String(error) });
}

async function writeLabel(id: string, label: string): Promise<void> {
  const folder = await openFolder();
  const handle = await (await folder.getFileHandle(labelName(id), { create: true })).createSyncAccessHandle();
  try {
    const bytes = new TextEncoder().encode(label);
    if (handle.write(bytes, { at: 0 }) < bytes.length) throw new DOMException("No space left.", "QuotaExceededError");
    handle.truncate(bytes.length);
    handle.flush();
  } finally {
    handle.close();
  }
}

async function open(id: string, label: string): Promise<void> {
  // One which was opened and never begun.
  opened?.close();
  opened = undefined;
  await writeLabel(id, label);
  const file = await (await openFolder()).getFileHandle(soundName(id), { create: true });
  opened = await file.createSyncAccessHandle();
  tell({ type: "opened" });
}

// One after the other, as a file can be open only once.
let waiting = Promise.resolve();
const inTurn = (work: () => Promise<void>) => {
  waiting = waiting.then(work).catch((error) => fail(error));
};

addEventListener("message", ({ data }: MessageEvent<RecorderCommand>) => {
  if (data.type === "listen") {
    ({ sampleRate } = data);
    listen(data.port);
  } else if (data.type === "open") inTurn(() => open(data.id, data.label));
  else if (data.type === "record") {
    if (opened === undefined) return;
    try {
      take = new TakeWriter(opened, sampleRate, data.from, data.until);
    } catch (error) {
      opened.close();
      fail(error);
    }
    opened = undefined;
  } else if (data.type === "endAt") take?.endAt(data.frame);
  else if (data.type === "cut") end();
  else
    inTurn(async () => {
      await writeLabel(data.id, data.label);
      tell({ type: "labelled" });
    });
});
