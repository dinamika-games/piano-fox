// What the decision was told of the sounds which listen.mjs heard: for measure.mjs and doubts.mjs.

import { existsSync, readFileSync } from "node:fs";
import { file, load } from "../tuning/network.mjs";
import { listScenes } from "./scenes.mjs";

const { Evidence } = await load("src/hearing/evidence.ts");
const { TOGETHER, TOGETHER_SINGLE } = await load("src/hearing/decision.ts");
/** The tick of test/sounds.ts has 600 Hz, a little above D5. */
const TICK_KEY = 74;

/** What the decision is told, in order: a strike, something unclear, or that all until a moment is known. */
function evidenceOf({ heard, onsets, ticks }) {
  const told = [];
  let now = 0;
  const evidence = new Evidence({
    onPlayed: (played) => told.push({ played, now }),
    onUnclear: (unclear) => told.push({ unclear, now }),
    onComplete: (complete) => told.push({ complete, now }),
  });
  let onset = 0;
  let tick = 0;
  for (const [seconds, keys] of heard) {
    // As in the worker: the onset is told about 60 ms after it, the network needs 160 ms.
    now = seconds + 0.16;
    while (onsets[onset]?.seconds < now - 0.06) evidence.addOnset(onsets[onset++]);
    while (ticks[tick] < now) evidence.addTick({ seconds: ticks[tick++], key: TICK_KEY });
    const struck = new Float32Array(88);
    const sounding = new Float32Array(88);
    for (const [key, one, other] of keys) {
      struck[key] = one;
      sounding[key] = other;
    }
    evidence.add({ seconds, struck, sounding, computeMs: 0 });
  }
  return told;
}

/** The sounds of scenes.mjs for which `isWanted`, as far as they were heard. */
export function heardScenes(isWanted) {
  return listScenes().filter(isWanted).flatMap((scene) => {
    const path = file(`tools/decision/downloads/heard/${scene.name}.json`);
    if (!existsSync(path)) {
      console.error(`Not there yet: ${scene.name}`);
      return [];
    }
    const heard = JSON.parse(readFileSync(path, "utf8"));
    return [{ ...scene, answers: heard.answers, told: evidenceOf(heard), seconds: heard.heard.at(-1)[0] }];
  });
}

/** Each answer with the time in which it counts: after the last one, and before the next. */
export function* answersOf({ answers }) {
  const together = answers.some(({ keys, later }) => keys.length > 1 && later === undefined) ? TOGETHER : TOGETHER_SINGLE;
  for (let i = 0; i < answers.length; i++) {
    const since = i === 0 ? 0 : answers[i - 1].seconds + together + (answers[i - 1].later ?? 0);
    const end = (answers[i + 1]?.seconds ?? answers[i].seconds + 1) - 0.03;
    yield { ...answers[i], since, end, before: answers[i - 1]?.keys };
  }
}
