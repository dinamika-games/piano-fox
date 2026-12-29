// A virtual room for the page in Chrome, for hello.mjs and level.mjs: recorded tones and claps sound when they are told to, and the
// microphone of the page hears them as well as the page itself. The recordings: tools/decision/fetch.mjs and tools/claps/fetch.py.

import { RATE } from "./pianofile.mjs";

/** The five keys which "Hello, piano!" asks for. */
export const KEYS = [60, 62, 64, 65, 67];
/** The last burrow of "Hide and seek"; the others are among the keys above, or up to four higher. */
const HIGH_C = 72;

/** Gives a function: the options of a piano, and then its tones by their keys, for `room`. */
export async function pianoSamples() {
  const { Piano } = await import("../decision/tones.mjs");
  return ({ piano: name, cents, level, off = 0 }) => {
    if (level === -Infinity) return {};
    const piano = new Piano(name);
    const all = Array.from({ length: 29 }, (_, i) => 48 + i).filter((key) => key === HIGH_C || KEYS.some((asked) => [asked, asked + off, asked + 2, asked + 4].includes(key))).map((key) => {
      const sound = new Float32Array(1.5 * RATE);
      piano.play(sound, RATE, { seconds: 0.005, key, layer: 2, held: 1, cents });
      return [key, sound];
    });
    const loudest = Math.max(...all.map(([, sound]) => sound.reduce((most, value) => Math.max(most, Math.abs(value)), 0)));
    return Object.fromEntries(all.map(([key, sound]) => [key, encode(sound.map((value) => clip((value * 10 ** (level / 20)) / loudest)))]));
  };
}

/** The same with claps, by their numbers. */
export async function clapSamples() {
  const { recordings } = await import("../claps/sounds.mjs");
  // One person, always another clap.
  const own = Object.values(Object.groupBy(recordings("study").filter(({ kind }) => kind === "clap, no room"), ({ id }) => id.replace(/_\d+\.wav$/, "")))[0];
  return ({ level }) => {
    if (level === -Infinity) return {};
    const all = own.map(({ load: read }) => {
      const { samples, rate } = read();
      const sound = Float32Array.from({ length: Math.floor((samples.length * RATE) / rate) }, (_, i) => {
        const at = (i * rate) / RATE;
        const before = Math.floor(at);
        return samples[before] + (at - before) * ((samples[before + 1] ?? 0) - samples[before]);
      });
      return sound;
    });
    const loudest = Math.max(...all.map((sound) => sound.reduce((most, value) => Math.max(most, Math.abs(value)), 0)));
    return Object.fromEntries(all.map((sound, i) => [i, encode(sound.map((value) => clip((value * 10 ** (level / 20)) / loudest)))]));
  };
}

/** As a microphone does. */
function clip(value) {
  return Math.max(-1, Math.min(1, value));
}
function encode(sound) {
  return Buffer.from(Float32Array.from(sound).buffer).toString("base64");
}

/** Runs in the page before all else: a room with a child and its piano, in which the microphone also hears the game, a little later. */
export function room({ sounds, noise: noiseLevel, delay, cut }) {
  const Real = AudioContext;
  const own = new Real({ sampleRate: 48000 });
  void own.resume();
  const microphone = own.createMediaStreamDestination();
  const ear = own.createGain();
  ear.connect(microphone);
  // For ten minutes.
  if (cut !== undefined) for (let at = cut; at < 600; at += cut) {
    ear.gain.setValueAtTime(0, at);
    ear.gain.setValueAtTime(1, at + 0.01);
  }
  const later = own.createDelay(1);
  later.delayTime.value = delay;
  later.connect(ear);
  const noise = own.createBufferSource();
  noise.buffer = own.createBuffer(1, 96000, 48000);
  noise.buffer.getChannelData(0).forEach((_, i, all) => (all[i] = noiseLevel * 1.7 * (Math.random() * 2 - 1)));
  noise.loop = true;
  noise.connect(ear);
  noise.start();
  navigator.mediaDevices.getUserMedia = async () => {
    // Only now there was a tap.
    await own.resume();
    return microphone.stream.clone();
  };
  const buffers = Object.fromEntries(Object.entries(sounds).map(([name, text]) => {
    const samples = new Float32Array(Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0)).buffer);
    const buffer = own.createBuffer(1, samples.length, 48000);
    buffer.copyToChannel(samples, 0);
    return [name, buffer];
  }));
  const names = Object.keys(buffers);
  window.playNow = (name) => {
    const source = own.createBufferSource();
    const buffer = buffers[name] ?? buffers[names[name % names.length]];
    // Otherwise it would be a silent child, and nobody would know why the game does not hear it.
    if (buffer === undefined) throw new Error(`There is no sound ${name}`);
    source.buffer = buffer;
    source.connect(ear);
    source.start();
  };
  const outs = new WeakMap();
  let game;
  window.gameClock = () => game?.currentTime ?? 0;
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...more) {
    if (to instanceof AudioDestinationNode && this.context !== own && this.context instanceof Real) {
      game = this.context;
      let out = outs.get(game);
      if (out === undefined) {
        out = game.createMediaStreamDestination();
        outs.set(game, out);
        connect.call(own.createMediaStreamSource(out.stream), later);
      }
      connect.call(this, out);
    }
    return connect.call(this, to, ...more);
  };
}
