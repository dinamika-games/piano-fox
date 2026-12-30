// How well is a clap told from a tone, if both may come? Two recorded piano tones and then a made-up clap, another tone, a thump or nothing, 28 times,
// through the real onsets, the real network and the real clap finder. For "The mill": docs/GAMES.md.
//
// NOTE: The claps are bursts of noise which we made up, as there are no recordings of claps here. They tell nothing of real hands, rooms and phones.
//
// Usage: node tools/claps/betweenkeys.mjs [knight|steinway|yamaha|kawai] [0|1: in a room]     (first: node tools/decision/fetch.mjs)

const { load, openNetwork } = await import("../tuning/network.mjs");
const { Piano } = await import("../decision/tones.mjs");
const sounds = await load("test/sounds.ts");
const { NETWORK_DELAY } = await load("src/hearing/network.ts");
const { OnsetDetector } = await load("src/hearing/onsets.ts");
const { SoundStream, STEP_SIZE } = await load("src/hearing/soundstream.ts");
const { ClapListener } = await load("src/hearing/clapfeatures.ts");
const { ClapFinder } = await load("src/hearing/clapfinder.ts");
const { Evidence } = await load("src/hearing/evidence.ts");
const [name, room] = [process.argv[2] ?? "knight", process.argv[3] === "1"];
const RATE = 48000, BLOCK = 512, SLOT = 0.7;
const random = sounds.randomNumbers(77 + name.length * 13 + (room ? 1 : 0) + name.charCodeAt(0));
const piano = new Piano(name);
const between = (a, b) => a + (b - a) * random();
const pick = (all) => all[Math.floor(random() * all.length)];
/** Hands differ: where the noise lies, how wide, and how soon it is gone. */
function clap(target, at, peak) {
  const centre = 600 * 2 ** (2.1 * random()), width = between(0.5, 1.3), decay = between(0.005, 0.014);
  const sines = Array.from({ length: 120 }, () => ({ a: 2 * Math.PI * Math.min(9000, centre * 2 ** (width * (random() + random() + random() - 1.5) * 1.6)), p: 2 * Math.PI * random() }));
  const own = new Float32Array(Math.round(0.12 * RATE));
  let most = 0;
  for (let i = 0; i < own.length; i++) { const t = i / RATE; let v = 0; for (const { a, p } of sines) v += Math.sin(a * t + p); own[i] = v * Math.min(1, t / 0.001) * Math.exp(-t / decay); most = Math.max(most, Math.abs(own[i])); }
  const from = Math.round(at * RATE);
  for (let i = 0; i < own.length; i++) target[from + i] += (own[i] / most) * peak;
}
const thump = (target, at, peak) => sounds.add(target, RATE, at, 0.12, (t) => peak * Math.min(1, t / 0.001) * (Math.exp(-t / 0.02) * Math.sin(2 * Math.PI * 180 * t) + 0.4 * Math.exp(-t / 0.006) * Math.sin(2 * Math.PI * 900 * t + 1)));
const slots = [], count = 84;
let samples = sounds.silence(count * SLOT + 3, RATE);
const SCALE = [57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81];
let i = 5;
for (let n = 0; n < count; n++) {
  const at = 1 + n * SLOT + between(-0.02, 0.02);
  if (n % 3 !== 2) {
    i = Math.max(0, Math.min(SCALE.length - 1, i + pick([-2, -1, -1, 1, 1, 2])));
    const layer = 1 + Math.floor(random() * piano.layers);
    const over = n % 3 === 1 && random() < 0.5;
    piano.play(samples, RATE, { seconds: at, key: SCALE[i], layer, held: over ? 1.25 : 0.55, cents: 0 });
    slots.push({ at, what: "key", key: SCALE[i], layer, over });
  } else {
    const what = ["clap", "clap", "clap", "clap", "key instead", "nothing", "thump"][(n - 2) / 3 % 7];
    slots.push({ at, what, over: slots.at(-1).over, db: [-12, -6, 0, 6][((n - 2) / 3 % 7) % 4] + 0 });
  }
}
// The usual peak of a tone.
const peaks = slots.filter((s) => s.what === "key").map(({ at }) => samples.subarray(at * RATE, (at + 0.1) * RATE).reduce((m, v) => Math.max(m, Math.abs(v)), 0)).sort((a, b) => a - b);
const usual = peaks[peaks.length >> 1];
for (const s of slots) {
  if (s.what === "clap") clap(samples, s.at, usual * 10 ** (s.db / 20));
  if (s.what === "thump") thump(samples, s.at, usual);
  if (s.what === "key instead") { s.key = pick(SCALE); piano.play(samples, RATE, { seconds: s.at, key: s.key, layer: 2, held: 0.4, cents: 0 }); }
}
if (room) samples = sounds.inRoom(samples, RATE, 0.4, 0.7, random);
sounds.addNoise(samples, 10 ** (-65 / 20), random);
const told = [];
const onsets = [], steps = [];
const finder = new ClapFinder((s) => told.push({ kind: "sound", seconds: s.seconds, what: s.what, certainty: +s.certainty.toFixed(3) }));
const detector = new OnsetDetector(RATE, (onset) => { onsets.push(onset); if (onset.range === "claps") claps.addOnset(onset); });
const claps = new ClapListener(RATE, detector.sound, (f, o) => finder.add(f, o));
const stream = new SoundStream(RATE, {
  onSound(s, frame) { detector.add(s, frame); claps.update(); },
  onStep(step, frame) { steps.push({ step: step.slice(), seconds: (frame + (STEP_SIZE - NETWORK_DELAY) * stream.resampler.framesPerSample) / RATE }); },
  onGap() {},
});
for (let at = 0; at < samples.length; at += BLOCK) { const b = samples.slice(at, at + BLOCK); stream.accept({ frame: at, length: b.length, samples: b }); }
const evidence = new Evidence({
  onPlayed: (p) => told.push({ kind: "key", seconds: p.seconds, key: p.what, certainty: +p.certainty.toFixed(3) }),
  onUnclear: (seconds) => told.push({ kind: "unclear", seconds }), onComplete() {},
});
const network = await openNetwork();
let o = 0;
for (const { step, seconds } of steps) {
  while (onsets[o]?.seconds < seconds + 0.1) evidence.addOnset(onsets[o++]);
  evidence.add({ seconds, computeMs: 0, ...(await network.step(step)) });
}

const NEAR = 0.12;
const table = {};
for (const { at, what, db } of slots) {
  const here = told.filter(({ seconds }) => Math.abs(seconds - at) <= NEAR);
  const most = (kind, isMeant = () => true) => Math.max(0, ...here.filter((one) => one.kind === kind && isMeant(one)).map(({ certainty }) => certainty));
  const [clapped, key] = [most("sound", (one) => one.what === "clap"), most("key")];
  const isSharp = here.some(({ kind }) => kind === "unclear");
  const row = (table[what === "clap" ? `clap, ${db} dB` : what] ??= { count: 0, "a sound, but no tone": 0, "clap finder": 0, "an unlikely tone": 0, "a clear tone": 0, nothing: 0 });
  row.count++;
  if (isSharp) row["a sound, but no tone"]++;
  if (clapped >= 0.5) row["clap finder"]++;
  if (!isSharp && key >= 0.2) row[key < 0.9 ? "an unlikely tone" : "a clear tone"]++;
  if (!isSharp && key < 0.2 && clapped < 0.25) row.nothing++;
}
console.table(table);
