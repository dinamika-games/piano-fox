// Collects the sound on the audio thread into blocks for the web worker.
//
// NOTE: The audio thread must never wait, and should make no garbage. So there
// is a fixed number of buffers, which travel to the worker and back. If the
// worker is late with all of them, sound is dropped; the worker sees that from
// the frames of the blocks.

export interface Block {
  /**
   * When the first sample was heard, in samples since the AudioContext started:
   * the same clock as `AudioContext.currentTime`, times the sample rate.
   */
  frame: number;
  /** How many of `samples` are filled. */
  length: number;
  /** One channel, at the rate of the AudioContext. */
  samples: Float32Array<ArrayBuffer>;
}

export class BlockWriter {
  private readonly free: Float32Array<ArrayBuffer>[] = [];
  private readonly send: (block: Block) => void;
  // Undefined while no buffer is free.
  private samples: Float32Array<ArrayBuffer> | undefined;
  private frame = 0;
  private length = 0;
  // Where the next piece should begin, and by how much the last one was off.
  private next: number | undefined;
  private off = 0;

  /** `send` has to pass the block on at once. */
  constructor(size: number, count: number, send: (block: Block) => void) {
    for (let i = 0; i < count; i++) this.free.push(new Float32Array(size));
    this.send = send;
  }

  /** Takes back a buffer which the worker has read. */
  giveBack(samples: Float32Array<ArrayBuffer>): void {
    this.free.push(samples);
  }

  /**
   * Adds `count` samples, heard from `frame` on. No channels mean silence.
   *
   * NOTE: We take the mean of the channels, not the first one, since on some
   * devices only one of them has a microphone.
   */
  write(channels: readonly Float32Array[], count: number, frame: number): void {
    const off = this.next === undefined ? 0 : frame - this.next;
    if (off < 0 || (off > 0 && off <= count && off !== this.off)) {
      // NOTE: Now and then, Chrome tells the frame of the last piece once more, and the next one is right again. Nothing was
      // lost then, but taken for a gap, it made the network begin anew and miss a tone. As the time never goes back, such a
      // piece simply goes on. One which is too late by no more than its length counts as a gap only if the next one is, too.
      frame = this.next!;
      this.off = off;
    } else this.off = 0;
    this.next = frame + count;

    // The browser left something out: a block has no holes.
    if (this.length > 0 && frame !== this.frame + this.length) this.flush();

    for (let i = 0; i < count; i++) {
      if (this.length === 0) {
        this.samples ??= this.free.pop();
        if (this.samples === undefined) return;
        this.frame = frame + i;
      }
      let sum = 0;
      for (let c = 0; c < channels.length; c++) sum += channels[c][i];
      this.samples![this.length++] = channels.length > 0 ? sum / channels.length : 0;
      if (this.length === this.samples!.length) this.flush();
    }
  }

  private flush(): void {
    this.send({ frame: this.frame, length: this.length, samples: this.samples! });
    this.samples = undefined;
    this.length = 0;
  }
}
