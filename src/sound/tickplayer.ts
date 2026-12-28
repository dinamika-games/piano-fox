// Makes the sound of the ticks with the Web Audio API.

import { playbackRateFor } from "../hearing/tuning.ts";
import { tickSamples } from "./tick.ts";
import type { PlayTick } from "./ticker.ts";

/** The first of a bar is a little louder, and what lies between the beats softer. All have the same pitch, see `tick.ts`. */
const LOUDNESS = { bar: 1, beat: 0.7, between: 0.4 } as const;
/** The peak of the loudest tick; a tone of the piano of the game has 0.33 to 0.44. */
export const TICK_PEAK = 0.12;

/**
 * `cents` as in `GamePiano`: the network hears a piano which is off as if it were in tune, so the tick has to
 * be off as well, or it would sound to it like another key.
 */
export function tickPlayer(context: BaseAudioContext, cents = 0): PlayTick {
  const samples = tickSamples(context.sampleRate);
  const buffer = context.createBuffer(1, samples.length, context.sampleRate);
  buffer.copyToChannel(samples, 0);
  return (seconds, kind) => {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = playbackRateFor(cents);
    const gain = context.createGain();
    gain.gain.value = TICK_PEAK * LOUDNESS[kind];
    source.connect(gain).connect(context.destination);
    source.addEventListener("ended", () => gain.disconnect(), { once: true });
    source.start(seconds);
    return () => {
      source.stop();
      gain.disconnect();
    };
  };
}
