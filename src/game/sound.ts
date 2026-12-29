// Opens all which a game needs to sound and to hear: the AudioContext, the piano, the ticks, and if one likes, the
// microphone with the recognition. It gives the events of the microphone in the form which the rules take.

import { CLAP_DELAY, playedOf } from "../hearing/clapfinder.ts";
import { type DeviceStorage, gameStorage, loadPiano } from "../hearing/pianostore.ts";
import { loadClaps } from "../hearing/clapstore.ts";
import type { Span } from "../hearing/deaf.ts";
import { Evidence } from "../hearing/evidence.ts";
import { type Hearing, startHearing } from "../hearing/hearing.ts";
import { ClapLevelFollower } from "../hearing/hellohands.ts";
import type { Onset } from "../hearing/onsets.ts";
import type { DownloadProgress } from "../hearing/runtime.ts";
import { openMicrophone } from "../input/microphone.ts";
import type { Mode, Played } from "../input/played.ts";
import type { DeviceDelay } from "../judge/timekeeper.ts";
import { Air } from "../sound/air.ts";
import { loadDelay, saveDelay } from "../sound/delaystore.ts";
import { GamePiano } from "../sound/piano.ts";
import { loadPianoSound } from "../sound/pianofile.ts";
import { startWithTap } from "../sound/start.ts";
import { tickPlayer } from "../sound/tickplayer.ts";

export interface GameSoundHandlers {
  onPlayed(played: Played): void;
  onUnclear(seconds: number): void;
  /** The device was too slow, and the sound between these moments was lost. */
  onLost(from: number, to: number): void;
  /** Until this moment, the microphone has told all: for `Judge.setTime`. */
  onHeardUntil(seconds: number): void;
  /** The claps were too soft for the level measured before. */
  onTooSoft?(): void;
  /** The microphone or the recognition broke down in the midst of it. */
  onFailure(error: Error): void;
  /** How much of the network is here, while it is loaded. */
  onLoading?(progress: DownloadProgress): void;
  /** Only to look at: all which was struck, and when the game does not listen. */
  onOnset?(onset: Onset): void;
  onDeaf?(spans: readonly Span[]): void;
}

export interface GameSound {
  context: AudioContext;
  air: Air;
  piano: GamePiano;
  /** It listens. */
  listens: boolean;
  /** How late the device is, as measured before, by "Hello, piano!", "Hello, hands!" or another game. */
  delay: DeviceDelay | undefined;
  /** Keeps what the game has learned of it since, for the next time. */
  keepDelay(): void;
  close(): void;
}

/**
 * Fails if the microphone was asked for and cannot be had, or the network cannot be loaded; then nothing stays open.
 * `child`: whose claps are to be heard, as in `Clapping`. `isTuned`: a digital piano plays, which is always in tune, whatever the microphone has once measured.
 */
export async function openGameSound(listensFor: Mode | undefined, handlers: GameSoundHandlers, child = "", isTuned = false): Promise<GameSound> {
  const storage = gameStorage();
  const piano = isTuned ? undefined : loadPiano(storage);
  const evidence = new Evidence({ onPlayed: handlers.onPlayed, onUnclear: handlers.onUnclear, onLost: handlers.onLost, onComplete: handlers.onHeardUntil });
  let air: Air | undefined;
  let delay: DeviceDelay | undefined;
  const listening = listensFor === undefined ? undefined : await listen(listensFor, child, storage, piano, evidence, handlers, (onset) => air?.addOnset(onset));
  const context = listening?.hearing.context ?? new AudioContext();
  const endTaps = startWithTap(context);
  const microphone = listening?.microphone;
  if (microphone !== undefined) delay = loadDelay(storage, microphone);
  const keepDelay = () => {
    const measured = air?.measuredDelay;
    if (air === undefined || measured === undefined || microphone === undefined) return;
    saveDelay(storage, microphone, { microphone: measured, output: air.output });
  };
  const close = () => {
    endTaps();
    listening?.stop();
    if (listening === undefined) void context.close();
  };
  try {
    air = new Air(context, tickPlayer(context, piano?.cents), {
      onDeaf(spans) {
        evidence.setDeaf(spans);
        listening?.hearing.setDeaf(spans);
        handlers.onDeaf?.(spans);
      },
      onTick: (tick) => evidence.addTick(tick),
      onTicking: (hertz) => listening?.hearing.setTick(hertz),
    });
    return { context, air, piano: new GamePiano(context, await loadPianoSound(context), piano?.cents), listens: listening !== undefined, delay, keepDelay, close };
  } catch (error) {
    close();
    throw error;
  }
}

async function listen(
  mode: Mode,
  child: string,
  storage: DeviceStorage | undefined,
  piano: ReturnType<typeof loadPiano>,
  evidence: Evidence,
  handlers: GameSoundHandlers,
  onOnset: (onset: Onset) => void,
): Promise<{ hearing: Hearing; microphone: string; stop(): void }> {
  const opened = await openMicrophone();
  let hearing: Hearing | undefined;
  const stop = () => {
    hearing?.stop();
    opened.stop();
  };
  let ready: () => void = () => {};
  let failed: (error: Error) => void = () => {};
  const isReady = new Promise<void>((resolve, reject) => ([ready, failed] = [resolve, reject]));
  isReady.catch(() => {});
  const fail = (message: string) => {
    failed(new Error(message));
    handlers.onFailure(new Error(message));
  };
  const follower = new ClapLevelFollower();
  /** Of the last report: how much sound was lost until then, and when it was. */
  let lost = 0;
  let reported: number | undefined;
  const level = loadClaps(storage, { child, microphone: opened.track.label });
  opened.track.addEventListener("ended", () => fail("The microphone was taken away."), { once: true });
  try {
    hearing = await startHearing(
      opened,
      {
        onReport({ seconds, lostSeconds }) {
          if (mode !== "clapping") return;
          // NOTE: For the piano, `Evidence` knows it better.
          if (lostSeconds > lost && reported !== undefined) handlers.onLost(reported - CLAP_DELAY, seconds);
          lost = lostSeconds;
          reported = seconds;
          handlers.onHeardUntil(seconds - CLAP_DELAY);
        },
        onNetwork(network) {
          if (network.state === "ready") ready();
          else if (network.state === "loading") {
            if (network.progress !== undefined) handlers.onLoading?.(network.progress);
          } else failed(new Error(network.state === "broken" ? network.message : network.state));
        },
        onHeard: (one) => evidence.add(one),
        onOnset(onset) {
          evidence.addOnset(onset);
          onOnset(onset);
          handlers.onOnset?.(onset);
        },
        onSound(sound) {
          const played = playedOf(sound);
          if (played !== undefined) handlers.onPlayed(played);
          const lower = follower.add(sound);
          if (lower === undefined) return;
          hearing?.setClapLevel(lower);
          handlers.onTooSoft?.();
        },
        onMeasured() {},
        onFailure: fail,
      },
      piano,
      mode,
      level,
    );
    if (mode === "piano") await isReady;
    return { hearing, microphone: opened.track.label, stop };
  } catch (error) {
    stop();
    throw error;
  }
}
