// Writes one recording as a WAV file while it goes on: one channel of 32-bit floats, which are
// the very samples that the recognition gets, at the rate of the microphone. Runs in a worker;
// knows no browser.
//
// NOTE: The header is right after each flush. So if the page is closed in the middle, what was
// written is a complete file.

import type { Block } from "../hearing/blocks.ts";
import { Level } from "../hearing/level.ts";

/** What we need of a file: a `FileSystemSyncAccessHandle` has it. */
export interface TakeFile {
  write(bytes: Uint8Array<ArrayBuffer>, options: { at: number }): number;
  flush(): void;
  close(): void;
}

/** What is known only at the end. All positions are in samples from the start of the file. */
export interface TakeSound {
  /** On the clock of the AudioContext: where the file begins. */
  startFrame: number;
  frames: number;
  /** Lost sound. The file has zeros there, so all times in it stay right. */
  gaps: { at: number; frames: number }[];
  /** In dB, of all of it; `null`: nothing but zeros. */
  level: number | null;
  /** How many samples were at the limit of the microphone. */
  clipped: number;
}

export const HEADER_SIZE = 58;
const BYTES = 4;
/** In samples; several blocks at once, as each write takes some time. */
const BUFFER = 8192;

export class TakeWriter {
  private readonly file: TakeFile;
  private readonly sampleRate: number;
  private readonly from: number;
  private until: number;
  private readonly buffer = new Float32Array(BUFFER);
  private filled = 0;
  /** In samples, without the buffer. */
  private written = 0;
  private flushed = 0;
  private startFrame: number | undefined;
  private readonly gaps: TakeSound["gaps"] = [];
  private readonly level = new Level();

  /** Records what is heard from the frame `from` on, up to `until`. */
  constructor(file: TakeFile, sampleRate: number, from: number, until: number) {
    this.file = file;
    this.sampleRate = sampleRate;
    this.from = from;
    this.until = until;
    this.writeAll(wavHeader(0, sampleRate), 0);
  }

  /** Ends earlier. */
  endAt(frame: number): void {
    this.until = Math.min(this.until, frame);
  }

  /** Returns whether all is there. Throws if there is no space left. */
  add({ frame, length, samples }: Block): boolean {
    const start = Math.max(frame, this.from);
    const end = Math.min(frame + length, this.until);
    if (start < end) {
      this.startFrame ??= start;
      this.fillGap(start);
      const sound = samples.subarray(start - frame, end - frame);
      this.level.add(sound);
      this.append(sound);
    } else if (frame >= this.until && this.startFrame !== undefined) this.fillGap(this.until);
    if (this.written - this.flushed >= this.sampleRate) this.flush();
    return frame + length >= this.until;
  }

  /**
   * Closes the file, whether all is there or not. If there is no space for the last sound,
   * `onError` is told, and the file ends with what was safe before.
   */
  close(onError: (error: unknown) => void = () => {}): TakeSound {
    try {
      this.flush();
    } catch (error) {
      this.written = this.flushed;
      onError(error);
    } finally {
      this.file.close();
    }
    const { level, clipped } = this.level.take();
    const { startFrame = this.from, gaps, written: frames } = this;
    return { startFrame, frames, gaps, level: Number.isFinite(level) ? level : null, clipped };
  }

  private fillGap(until: number): void {
    const at = this.written + this.filled;
    const frames = until - this.startFrame! - at;
    if (frames <= 0) return;
    this.gaps.push({ at, frames });
    const zeros = new Float32Array(BUFFER);
    for (let left = frames; left > 0; left -= BUFFER) this.append(zeros.subarray(0, Math.min(left, BUFFER)));
  }

  private append(samples: Float32Array): void {
    for (let done = 0; done < samples.length; ) {
      const count = Math.min(samples.length - done, BUFFER - this.filled);
      this.buffer.set(samples.subarray(done, done + count), this.filled);
      this.filled += count;
      done += count;
      if (this.filled === BUFFER) this.writeBuffer();
    }
  }

  // NOTE: WAV wants the lowest byte first, and so has every processor which browsers run on.
  private writeBuffer(): void {
    const bytes = new Uint8Array(this.buffer.buffer, 0, BYTES * this.filled);
    this.writeAll(bytes, HEADER_SIZE + BYTES * this.written);
    this.written += this.filled;
    this.filled = 0;
  }

  // NOTE: If the sound does not fit, the header still tells of the last time.
  private flush(): void {
    if (this.filled > 0) this.writeBuffer();
    this.writeAll(wavHeader(this.written, this.sampleRate), 0);
    this.file.flush();
    this.flushed = this.written;
  }

  // NOTE: Not every browser throws when the storage is full: it may also write only a part.
  private writeAll(bytes: Uint8Array<ArrayBuffer>, at: number): void {
    if (this.file.write(bytes, { at }) < bytes.length) throw new DOMException("No space left.", "QuotaExceededError");
  }
}

/** The start of a WAV file with one channel of 32-bit floats. */
export function wavHeader(frames: number, sampleRate: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(HEADER_SIZE);
  const view = new DataView(bytes.buffer);
  const name = (at: number, text: string) => bytes.set(new TextEncoder().encode(text), at);
  const size = BYTES * frames;
  name(0, "RIFF");
  view.setUint32(4, HEADER_SIZE - 8 + size, true);
  name(8, "WAVEfmt ");
  view.setUint32(16, 18, true);
  view.setUint16(20, 3, true); // Floats.
  view.setUint16(22, 1, true); // One channel.
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, BYTES * sampleRate, true);
  view.setUint16(32, BYTES, true);
  view.setUint16(34, 8 * BYTES, true);
  // Nothing more in this chunk (at 36), but all formats except whole numbers need the next one.
  name(38, "fact");
  view.setUint32(42, 4, true);
  view.setUint32(46, frames, true);
  name(50, "data");
  view.setUint32(54, size, true);
  return bytes;
}
