// Feeds the network with one step after the other, in the right order, and tells
// what it heard and when.

import type { KeyProbabilities } from "./keys.ts";

/** What the decision of DESIGN.md, section 9, gets, every 32 ms. */
export interface KeysHeard extends KeyProbabilities {
  /**
   * The moment which this tells about, on the clock of the AudioContext. The
   * delay of the network is already taken out; that of the device is not.
   */
  seconds: number;
  /** How long the network computed. It has to stay well below 32 ms. */
  computeMs: number;
  /** Sound was lost before this step, and the network began anew. */
  isAfterGap?: boolean;
}

/** The part of `Network` which is needed here. */
export interface StepNetwork {
  step(samples: Float32Array): Promise<KeyProbabilities>;
  reset(): void;
}

export interface ListenerHandlers {
  onHeard(heard: KeysHeard): void;
  /** The network broke down, and nothing more is heard. */
  onFailure(error: unknown): void;
}

const GAP = "gap";

// NOTE: ONNX Runtime computes without giving way to the other messages of the
// worker. So on a device which is too slow, the sound does not pile up here, but
// on the audio thread, which then drops some of it (see `BlockWriter`): a gap.
export class Listener {
  private readonly network: StepNetwork;
  private readonly handlers: ListenerHandlers;
  private waiting: ({ samples: Float32Array; seconds: number } | typeof GAP)[] = [];
  private running = false;
  private failed = false;

  constructor(network: StepNetwork, handlers: ListenerHandlers) {
    this.network = network;
    this.handlers = handlers;
  }

  /** The next step; `seconds` is the moment which its answer will tell about. */
  add(samples: Float32Array, seconds: number): void {
    if (this.failed) return;
    this.waiting.push({ samples, seconds });
    void this.run();
  }

  /** The next step does not continue the last one. */
  gap(): void {
    if (!this.failed) this.waiting.push(GAP);
  }

  private async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      let isAfterGap = false;
      for (let next = this.waiting.shift(); next !== undefined; next = this.waiting.shift()) {
        if (next === GAP) {
          this.network.reset();
          isAfterGap = true;
          continue;
        }
        const start = performance.now();
        const probabilities = await this.network.step(next.samples);
        const computeMs = performance.now() - start;
        this.handlers.onHeard({ seconds: next.seconds, computeMs, ...probabilities, ...(isAfterGap ? { isAfterGap } : {}) });
        isAfterGap = false;
      }
    } catch (error) {
      this.failed = true;
      this.waiting = [];
      this.handlers.onFailure(error);
    }
    this.running = false;
  }
}
