// The last part of the sound, at the original rate, for whoever wants to look
// back: the onset detector, and the features of a clap, which need the sound
// around an onset.

export class SoundHistory {
  private readonly buffer: Float32Array;
  private start = 0;
  private end = 0;

  /** Keeps the last `length` samples. */
  constructor(length: number) {
    this.buffer = new Float32Array(length);
  }

  /** The frame after the last one which is known. */
  get endFrame(): number {
    return this.end;
  }

  /** Adds the sound from `frame` on. If it does not continue the last one, that is forgotten. */
  add(samples: Float32Array, frame: number): void {
    const { buffer } = this;
    if (frame !== this.end) this.start = frame;
    this.end = frame + samples.length;
    const last = samples.subarray(Math.max(0, samples.length - buffer.length));
    const at = (this.end - last.length) % buffer.length;
    const first = Math.min(last.length, buffer.length - at);
    buffer.set(last.subarray(0, first), at);
    buffer.set(last.subarray(first), 0);
    this.start = Math.max(this.start, this.end - buffer.length);
  }

  /**
   * Copies the sound from `frame` on into `target`, and tells whether all of it
   * is there. If not, it was not heard yet, is too old, or was lost in a gap.
   */
  read(frame: number, target: Float32Array): boolean {
    if (!(frame >= this.start && frame + target.length <= this.end)) return false;
    const { buffer } = this;
    const at = frame % buffer.length;
    const first = Math.min(target.length, buffer.length - at);
    target.set(buffer.subarray(at, at + first));
    target.set(buffer.subarray(0, target.length - first), first);
    return true;
  }
}
