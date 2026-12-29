// Opens the microphone for "Hello, piano!" and "Hello, hands!", and the piano of the game, which shows what to do. Meanwhile, the
// device learns how late it hears itself. For the games, see `../game/sound.ts`; the network is loaded here already, while the child
// plays the five keys, as measuring them does not need it.

import { CLAP_DELAY, type SoundHeard } from "../hearing/clapfinder.ts";
import type { KeyMeasured } from "../hearing/keylistener.ts";
import { type Hearing, startHearing } from "../hearing/hearing.ts";
import type { NetworkState } from "../hearing/worker.ts";
import { openMicrophone } from "../input/microphone.ts";
import { problemOf, watchMicrophone, type Problem } from "../input/problems.ts";
import type { DeviceDelay } from "../judge/timekeeper.ts";
import { type SoundState, SoundWatch } from "../live/sound.ts";
import { Air, type Sounding } from "../sound/air.ts";
import { GamePiano, type Playing } from "../sound/piano.ts";
import { loadPianoSound } from "../sound/pianofile.ts";
import { startWithTap } from "../sound/start.ts";
import type { Strike } from "../sound/strike.ts";
import type { Step } from "../game/waiting.ts";
import type { What } from "./flow.ts";

export interface EarsHandlers {
  onMeasured(measured: KeyMeasured): void;
  onSound(sound: SoundHeard): void;
  /** Something was struck, whatever it was, and it was not the game itself. */
  onStrike(seconds: number): void;
  /** Until when all is known which was heard, in seconds. */
  onHeardUntil(seconds: number): void;
  onNetwork(network: NetworkState): void;
  /** What it is doing now, until all is open. */
  onStep(step: Step): void;
  onSoundState(state: SoundState): void;
  /** The browser gives no sound from the microphone, or gives it again. */
  onMuted(isMuted: boolean): void;
  onFailure(problem: Problem, error: unknown): void;
}

export interface Ears {
  /** The name of the microphone, as the browser gives it. */
  readonly microphone: string;
  /** The browser holds the sound, as during a call, or as it wants a tap first. */
  readonly isHeld: boolean;
  /** What one hears now, on the same clock as `Playing.start`. */
  readonly audible: number;
  /** The game sounds, or has just done so, so nobody else would be heard. */
  readonly isSounding: boolean;
  /** How late the device is, if it was learnt. */
  readonly delay: DeviceDelay | undefined;
  /** For the voice of the fox. */
  readonly context: AudioContext;
  /** The voice begins, so the microphone does not count until it is over. */
  addVoice(spoken: Sounding): void;
  measureKey(key: number | undefined): void;
  play(strikes: readonly Strike[]): Playing;
  /** Some times a second. */
  update(): void;
  stop(): void;
}

/** What an `error` of `openEars` means for the child. */
export const problemIn = (error: unknown): Problem => problemOf(error, window.isSecureContext);

/** `onAllowed`: the browser has given the microphone, and the rest is being opened. Fails if one of them cannot be had. */
export async function openEars(what: What, handlers: EarsHandlers, onAllowed: () => boolean): Promise<Ears | undefined> {
  const opened = await openMicrophone();
  // The child has gone away while the browser still asked.
  if (!onAllowed()) {
    opened.stop();
    return undefined;
  }
  handlers.onStep("microphone");
  let hearing: Hearing | undefined;
  let air: Air | undefined;
  let isStopped = false;
  const watch = new SoundWatch();
  const ends: (() => void)[] = [() => opened.stop()];
  const stop = () => {
    if (isStopped) return;
    isStopped = true;
    for (const end of ends.reverse()) end();
  };
  const unlessStopped = <All extends unknown[]>(then: (...all: All) => void) => (...all: All) => {
    if (!isStopped) then(...all);
  };
  const fail = unlessStopped(handlers.onFailure);
  ends.push(watchMicrophone(opened.track, {
    onLost: () => fail("lost", new Error("The track ended.")),
    onSilent: unlessStopped(() => handlers.onMuted(true)),
    onSoundAgain: unlessStopped(() => handlers.onMuted(false)),
  }));
  try {
    hearing = await startHearing(opened, {
      onReport: unlessStopped((report) => {
        handlers.onSoundState(watch.add(report));
        // The claps are told a little later than the sound was heard.
        handlers.onHeardUntil(report.seconds - (what === "hands" ? CLAP_DELAY : 0));
      }),
      onNetwork: unlessStopped(handlers.onNetwork),
      onHeard() {},
      onOnset: unlessStopped((onset) => {
        air?.addOnset(onset);
        const isOurs = air?.spans.some(({ from, until }) => onset.seconds >= from && onset.seconds <= until) ?? false;
        if (onset.range === "keys" && !isOurs) handlers.onStrike(onset.seconds);
      }),
      onSound: unlessStopped(handlers.onSound),
      onMeasured: unlessStopped(handlers.onMeasured),
      onFailure: (message) => fail("broken", new Error(message)),
    }, undefined, what === "piano" ? "piano" : "clapping");
    const { context } = hearing;
    ends.push(() => hearing?.stop(), startWithTap(context));
    // NOTE: No ticks are played here.
    const itsAir = new Air(context, () => () => {}, { onDeaf: (spans) => hearing?.setDeaf(spans), onTick() {}, onTicking() {} });
    itsAir.ticks = false;
    air = itsAir;
    handlers.onStep("tones");
    const piano = new GamePiano(context, await loadPianoSound(context));
    return {
      microphone: opened.track.label,
      get isHeld() {
        return context.state !== "running";
      },
      get audible() {
        return itsAir.audible(context.currentTime);
      },
      get isSounding() {
        // The microphone counts again only after the end of the span.
        return itsAir.spans.some(({ until }) => context.currentTime < until);
      },
      get delay() {
        const { measuredDelay } = itsAir;
        return measuredDelay === undefined ? undefined : { microphone: measuredDelay, output: itsAir.output };
      },
      context,
      addVoice: (spoken) => itsAir.addVoice(spoken),
      measureKey: (key) => hearing?.measureKey(key),
      play(strikes) {
        const playing = piano.play(strikes, context.currentTime + 0.25);
        itsAir.add(playing, strikes.map(({ seconds }) => playing.start + seconds));
        return playing;
      },
      update: () => itsAir.update(),
      stop,
    };
  } catch (error) {
    stop();
    throw error;
  }
}
