// The voice of the fox in the browser: loads the files of `public/voice/`, and plays them on the clock of an AudioContext. When it speaks
// is decided in `speaker.ts`. Nothing is asked of the browser's own speech: that differs from device to device, and some send the
// text away. See docs/VOICE.md.

import { gameStorage } from "../hearing/pianostore.ts";
import { filesOf, SENTENCES } from "./sentences.ts";
import { isVoiceOn, setVoiceOn } from "./setting.ts";
import { Memory, type Mouth, Speaker, type SpeakerOptions, type Spoken } from "./speaker.ts";

/** One folder for each language. */
const FOLDER = "voice/en/";
/** In Hz: that of the files, so that decoding makes nothing larger. */
const RATE = 22050;
/** So many files are loaded at the same time, as the browser has other things to load, too. */
const AT_ONCE = 4;
/** In milliseconds: after a problem, as without a connection. */
const TRY_AGAIN = 20_000;
/** In seconds. */
const SOON = 0.03;
const FADES = 0.04;
/** Between two pieces of one text: after the end of a sentence, and after a comma. */
const PAUSES = { sentence: 0.18, comma: 0.03 };

const texts = new Map(SENTENCES.map(({ name, text }) => [name, text]));
const sounds = new Map<string, AudioBuffer>();
const queue: string[] = [];
const asked = new Set<string>();
let loading = 0;
let decoder: BaseAudioContext | undefined;

/** Loads these in the background, the first ones first; whoever needs one sooner gets it before the others. Never fails: then it is only shown. */
export function loadVoice(names: readonly string[], isUrgent = false): void {
  const news = names.filter((name) => !sounds.has(name) && !asked.has(name));
  for (const name of news) asked.add(name);
  if (isUrgent) {
    // Also those which wait already.
    const all = names.filter((name) => news.includes(name) || queue.includes(name));
    queue.splice(0, queue.length, ...all, ...queue.filter((name) => !all.includes(name)));
  } else queue.push(...news);
  while (loading < AT_ONCE && queue.length > 0) void loadNext();
}

async function loadNext(): Promise<void> {
  const name = queue.shift();
  if (name === undefined) return;
  loading++;
  try {
    const answer = await fetch(new URL(`${FOLDER}${name}.mp3`, document.baseURI));
    if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
    // NOTE: An offline one needs no tap, and its sounds can be played by any other.
    decoder ??= new OfflineAudioContext(1, 1, RATE);
    sounds.set(name, await decoder.decodeAudioData(await answer.arrayBuffer()));
  } catch (error) {
    console.warn(`The fox cannot say this: ${String(error)}`);
    window.setTimeout(() => asked.delete(name), TRY_AGAIN);
  }
  loading--;
  loadVoice([]);
}

const pauseAfter = (name: string) => (/,$/.test(texts.get(name) ?? "") ? PAUSES.comma : PAUSES.sentence);

/** `getContext`: the one which sounds now; `undefined`: there was no tap yet. */
function mouthOf(getContext: () => AudioContext | undefined): Mouth {
  return {
    now: () => getContext()?.currentTime ?? 0,
    lengthOf(files) {
      const context = getContext();
      const missing = files.filter((name) => !sounds.has(name));
      if (missing.length > 0) loadVoice(missing, true);
      // NOTE: While the browser holds the sound, it would come some time later, when nobody expects it.
      if (missing.length > 0 || context?.state !== "running") return undefined;
      return files.reduce((sum, name, i) => sum + sounds.get(name)!.duration + (i < files.length - 1 ? pauseAfter(name) : 0), SOON);
    },
    play(files) {
      return playIn(getContext()!, files);
    },
  };
}

function playIn(context: AudioContext, files: readonly string[]): Spoken {
  const start = context.currentTime + SOON;
  const gain = context.createGain();
  gain.connect(context.destination);
  let end = start;
  const sources = files.map((name, i) => {
    const source = context.createBufferSource();
    source.buffer = sounds.get(name)!;
    source.connect(gain);
    source.start(end);
    end += source.buffer.duration + (i < files.length - 1 ? pauseAfter(name) : 0);
    return source;
  });
  sources.at(-1)?.addEventListener("ended", () => gain.disconnect(), { once: true });
  return {
    start,
    get end() {
      return end;
    },
    stop() {
      const now = context.currentTime;
      if (now + FADES >= end) return;
      gain.gain.setValueAtTime(1, now);
      gain.gain.linearRampToValueAtTime(0, now + FADES);
      for (const source of sources) source.stop(now + FADES);
      end = now + FADES;
    },
  };
}

/** One for all screens: what was just said on one is not said again on the next. */
const memory = new Memory(() => performance.now() / 1000);
/** Another child plays, so nothing was said yet. */
export const forgetSaid = (): void => memory.clear();
const storage = gameStorage();

export const isOn = (): boolean => isVoiceOn(storage);
export const setOn = (value: boolean): void => setVoiceOn(storage, value);

/** For one screen; each has its own AudioContext. */
export function createSpeaker(getContext: () => AudioContext | undefined, options: Pick<SpeakerOptions, "rests" | "waits" | "onSpeak">): Speaker {
  return new Speaker({ mouth: mouthOf(getContext), memory, isOn, ...options });
}

/** Only for the tools. */
export const isLoaded = (text: string): boolean => filesOf(text)?.every((name) => sounds.has(name)) ?? false;
