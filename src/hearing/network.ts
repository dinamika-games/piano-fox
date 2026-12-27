// The network which hears the piano (DESIGN.md, section 9): every 32 ms, how
// likely each key was just struck, and how likely it sounds.
//
// The network is online_amt by Jeong (2020), after the model of Kwon, Jeong and
// Nam (2020); `tools/network/` turns it into an ONNX model which takes one step
// of sound and a state. See `docs/REFERENCES.md`.

import { type InferenceSession, Tensor } from "onnxruntime-web/wasm";
import { KEY_COUNT, type KeyProbabilities } from "./keys.ts";
import { STEP_SIZE } from "./soundstream.ts";

/**
 * How many samples at 16 kHz lie between the moment which an answer tells about
 * and the end of the sound which was needed for it: 160 ms. The network looks
 * three steps ahead, and a spectrum tells about the middle of its 2048 samples.
 *
 * NOTE: As in `tools/network/streaming.py`. We checked it with recorded tones:
 * the strikes are found at the right step.
 */
export const NETWORK_DELAY = 3 * STEP_SIZE + 1024;

// What the network tells about a key: off, just released, sounding, struck, or
// struck again while sounding.
const STATES = 5;
const SOUNDING = 2;
const STRUCK = 3;
const STRUCK_AGAIN = 4;

export class Network {
  private readonly session: InferenceSession;
  private state: Record<string, Tensor> = {};

  constructor(session: InferenceSession) {
    this.session = session;
    this.reset();
  }

  /**
   * Forgets the sound so far, as if it had been silent; needed after a gap.
   *
   * NOTE: Tones which ring on over the gap look like new ones, so the first
   * strikes after it, for about 0.2 s, mean little.
   */
  reset(): void {
    for (const input of this.session.inputMetadata) {
      if (input.name === "samples" || !input.isTensor) continue;
      const shape = input.shape as number[];
      const size = shape.reduce((product, length) => product * length, 1);
      this.state[input.name] =
        input.type === "int64"
          ? new Tensor("int64", new BigInt64Array(size), shape)
          : new Tensor("float32", new Float32Array(size), shape);
    }
  }

  /** Takes the next 512 samples at 16 kHz. Wait for the answer before the next. */
  async step(samples: Float32Array): Promise<KeyProbabilities> {
    const outputs = await this.session.run({
      samples: new Tensor("float32", samples, [1, STEP_SIZE]),
      ...this.state,
    });
    for (const name of Object.keys(this.state)) this.state[name] = outputs[`next_${name}`] as Tensor;
    return splitStates(outputs.probabilities.data as Float32Array);
  }
}

/** From the probability of each state of each key, 88 x 5. */
export function splitStates(states: Float32Array): KeyProbabilities {
  const struck = new Float32Array(KEY_COUNT);
  const sounding = new Float32Array(KEY_COUNT);
  for (let key = 0; key < KEY_COUNT; key++) {
    const at = key * STATES;
    struck[key] = states[at + STRUCK] + states[at + STRUCK_AGAIN];
    sounding[key] = states[at + SOUNDING] + struck[key];
  }
  return { struck, sounding };
}
