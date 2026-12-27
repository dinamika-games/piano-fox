// Runs on the audio thread: passes the sound of the microphone to the web
// worker, over a port of their own, so that a busy page does not delay it.

import { type Block, BlockWriter } from "./blocks.ts";

// NOTE: TypeScript does not know the global scope of an AudioWorklet.
declare const currentFrame: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, processor: new () => AudioWorkletProcessor): void;

// About 11 ms at 48 kHz: short against the 32 ms of the network.
const BLOCK_SIZE = 512;
// About 2.7 s at 48 kHz, which the worker may be late.
const BLOCK_COUNT = 256;

class Capture extends AudioWorkletProcessor {
  private writer: BlockWriter | undefined;

  constructor() {
    super();
    // The only message from the page: the port to the worker.
    this.port.onmessage = ({ data: worker }: MessageEvent<MessagePort>) => {
      const writer = new BlockWriter(BLOCK_SIZE, BLOCK_COUNT, (block: Block) =>
        worker.postMessage(block, [block.samples.buffer]),
      );
      worker.onmessage = ({ data }: MessageEvent<Float32Array<ArrayBuffer>>) => writer.giveBack(data);
      this.writer = writer;
    };
  }

  // The output stays silent; it only tells how many samples there are, even
  // when the microphone gives none.
  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    this.writer?.write(inputs[0], outputs[0][0].length, currentFrame);
    return true;
  }
}

registerProcessor("capture", Capture);
