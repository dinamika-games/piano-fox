// A whole round without a browser, for docs/BEAT.md: the fox plays the first phrase of "Hot Cross Buns", then the child, with the
// ticks, on a recorded piano. The microphone hears all of it later by a delay which the browser does not
// know. The real recognition, `Air` and `Judge` listen, and time goes as fast as they can. So it also tells the
// truth on a computer which is busy with other things.
//
//     node tools/decision/fetch.mjs    # once
//     node tools/sounds/round.mjs

import { Piano } from "../decision/tones.mjs";
import { load, openNetwork } from "../tuning/network.mjs";
import { mix, power, RATE } from "./listening.mjs";

const sounds = await load("test/sounds.ts");
const { Air } = await load("src/sound/air.ts");
const { tickSamples } = await load("src/sound/tick.ts");
const { Evidence } = await load("src/hearing/evidence.ts");
const { NETWORK_DELAY } = await load("src/hearing/network.ts");
const { OnsetDetector } = await load("src/hearing/onsets.ts");
const { SoundStream, STEP_SIZE } = await load("src/hearing/soundstream.ts");
const { InTime } = await load("src/judge/intime.ts");
const { Judge } = await load("src/judge/judge.ts");
const { passageOfKeys } = await load("src/judge/passage.ts");
const { Timekeeper } = await load("src/judge/timekeeper.ts");

const BLOCK = 512;
const KEYS = [64, 62, 60];
const TEMPO = 80;
const BEAT = 60 / TEMPO;
const TOLD = 0.03;
/** How the child plays: so much before (−) or after the beat which they hear, in seconds. */
const OFFS = [0, -0.06, 0.06];

const network = await openNetwork();
const fox = new Piano("steinway");
const child = new Piano("knight");

async function round({ delay, foxFirst, off, tick, child: plays = true }) {
  const random = sounds.randomNumbers(7);
  const samples = sounds.silence(18, RATE);
  sounds.addNoise(samples, power(-65), random);
  const clock = { currentTime: 0, state: "running", outputLatency: TOLD };
  const counted = [];
  const lost = [];
  let [unclear, ticks, spans, heardUntil, ending, begun] = [0, 0, [], -Infinity, undefined, undefined];
  const one = tickSamples(RATE);
  // The loudspeaker, with a few echoes of the room.
  const sound = (gain, seconds) => [[0, 1], [0.013, 0.4], [0.031, 0.25], [0.07, 0.1]].forEach(([later, part]) => mix(samples, one, seconds + delay + later, gain * part));
  const evidence = new Evidence({
    onPlayed: (played) => (counted.push(played), judge.add(played)),
    onUnclear: (seconds) => (unclear++, judge.addUnclear(seconds)),
    onComplete: (seconds) => (heardUntil = seconds),
  });
  const air = new Air(clock, (seconds) => {
    ticks++;
    sound(tick, seconds);
    return () => (ticks--, sound(-tick, seconds));
  }, { onDeaf: (told) => evidence.setDeaf((spans = told)), onTick: (told) => evidence.addTick(told), onTicking() {} });
  const judge = new Judge((news) => {
    air.hear(news);
    if (news.what === "end") ending = news.ending;
  });
  let start = 0.5;
  if (foxFirst) {
    const strikes = KEYS.map((key, i) => ({ key, seconds: start + i * BEAT, held: (i === 2 ? 2 : 1) * BEAT - 0.02 }));
    for (const { key, seconds, held } of strikes) fox.play(samples, RATE, { key, seconds: seconds + delay, layer: 1, held });
    air.add({ start, end: strikes.at(-1).seconds + strikes.at(-1).held });
    start += Math.ceil((air.quietAt - start) / (4 * BEAT)) * 4 * BEAT;
  }
  const strikes = KEYS.map((key, i) => ({ key, seconds: start + (4 + i) * BEAT + delay + off }));
  if (plays) for (const { key, seconds } of strikes) child.play(samples, RATE, { key, seconds, layer: 1, held: 0.6 });

  const steps = [];
  const detector = new OnsetDetector(RATE, (onset) => {
    evidence.addOnset(onset);
    air.addOnset(onset);
    if (spans.some(({ from, until }) => onset.seconds >= from && onset.seconds < until)) lost.push(onset.seconds);
  });
  const stream = new SoundStream(RATE, {
    onSound: (part, frame) => detector.add(part, frame),
    onStep: (step, frame) => steps.push({ step, seconds: (frame + (STEP_SIZE - NETWORK_DELAY) * stream.resampler.framesPerSample) / RATE }),
    onGap() {},
  });
  network.reset();
  for (let at = 0; at + BLOCK <= samples.length && ending === undefined; at += BLOCK) {
    clock.currentTime = (at + BLOCK) / RATE;
    stream.accept({ frame: at, length: BLOCK, samples: samples.slice(at, at + BLOCK) });
    for (const { step, seconds } of steps.splice(0)) evidence.add({ ...(await network.step(step)), seconds, computeMs: 0 });
    air.update();
    if (begun === undefined && clock.currentTime > start - 0.3) {
      begun = start;
      judge.begin(new InTime(passageOfKeys(...KEYS), { tempo: TEMPO, time: new Timekeeper().rule(), waits: true }), start);
    }
    if (begun !== undefined) judge.setTime(clock.currentTime, heardUntil);
  }
  const verdicts = ending?.verdicts.map(({ result }) => result).join(" ");
  const first = counted.find(({ what }) => what === KEYS[0]);
  console.log(JSON.stringify({ delay, foxFirst, off, tick, plays, verdicts, counted: counted.length, unclear, foxOnsetsIgnored: lost.length, ticks, measured: air.measuredDelay?.toFixed(3), firstOff: first && Number((first.seconds - strikes[0].seconds).toFixed(3)) }));
}

const TICK = 0.03;
for (const delay of [0.06, 0.2, 0.3]) {
  for (const foxFirst of [false, true]) {
    await round({ delay, foxFirst, off: 0, tick: TICK, child: false });
    for (const off of OFFS) await round({ delay, foxFirst, off, tick: TICK });
  }
}
