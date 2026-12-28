// The tones of the piano: recorded ones from a file, or computed ones if that cannot be had.
// The file is loaded when somebody asks for it, not before.

import { computeTones } from "./computedtones.ts";

// In `public/`, thus next to the page. It is in Git LFS, and made by `tools/sounds/make.mjs`.
export const PIANO_FILE = "sounds/piano.flac";
/** After so long without the file, the game goes on with computed tones. */
const PATIENCE_MS = 15_000;

export interface PianoSound {
  /** All tones one after the other, where `TONES` tells. */
  buffer: AudioBuffer;
  /** The file could not be loaded, for this reason, so the tones are computed. */
  problem?: string;
}

let recorded: Promise<PianoSound> | undefined;

/**
 * Never fails. The recorded tones are kept; after a problem, the next call tries again. The sound
 * can be used with every AudioContext, not only with this one, which may still wait for a tap.
 */
export async function loadPianoSound(context: BaseAudioContext): Promise<PianoSound> {
  recorded ??= fetchPiano(context);
  const asked = recorded;
  try {
    return await asked;
  } catch (error) {
    // NOTE: Not if another call is already trying again.
    if (recorded === asked) recorded = undefined;
    return computedPiano(context, error instanceof Error ? error.message : String(error));
  }
}

async function fetchPiano(context: BaseAudioContext): Promise<PianoSound> {
  const answer = await fetch(new URL(PIANO_FILE, document.baseURI), { signal: AbortSignal.timeout(PATIENCE_MS) });
  if (!answer.ok) throw new Error(`${PIANO_FILE}: ${answer.status} ${answer.statusText}`);
  // NOTE: Without Git LFS, there is only its pointer. Then this fails, too.
  return { buffer: await context.decodeAudioData(await answer.arrayBuffer()) };
}

export function computedPiano(context: BaseAudioContext, problem: string): PianoSound {
  const { samples, rate } = computeTones();
  const buffer = context.createBuffer(1, samples.length, rate);
  buffer.copyToChannel(samples, 0);
  return { buffer, problem };
}
