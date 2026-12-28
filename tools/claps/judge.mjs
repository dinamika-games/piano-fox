// Counts what a classifier makes of the scenes of scenes.mjs, for train.mjs and check.mjs.

import { existsSync, readFileSync } from "node:fs";
import { file, load } from "../tuning/network.mjs";

const { CLAP_CERTAINTY, ClapFinder, PAUSE } = await load("src/hearing/clapfinder.ts");
const { withExpectation } = await load("src/hearing/clapexpectation.ts");

/** An onset so close to a clap is that clap, in seconds. */
export const NEAR = 0.03;
/** Of the clips in which people clap, onsets so many dB softer than the loudest are no claps, but an echo or so. */
const RANGE = 12;
const MOST_ONSETS = 6;
/** They may count as claps, so they are neither right nor wrong (DESIGN.md, section 9). */
export const EITHER = ["tap", "knock", "snap"];

export function readScenes(part) {
  const path = file(`tools/claps/downloads/scenes-${part}.jsonl`);
  if (!existsSync(path)) throw new Error(`Run scenes.mjs first: ${path} is missing.`);
  const scenes = readFileSync(path, "utf8").trim().split("\n").map((line) => JSON.parse(line));
  scenes.forEach(label);
  return scenes;
}

/** Sets `isClap` of each onset, where we know it. */
function label({ kind, claps, onsets }) {
  if (claps.length > 0) {
    for (const onset of onsets) {
      const since = claps.map((clap) => onset.seconds - clap);
      if (since.some((gap) => Math.abs(gap) < NEAR)) onset.isClap = true;
      // Right after a clap, nothing is accepted anyway.
      else if (!since.some((gap) => gap > 0 && gap < PAUSE)) onset.isClap = false;
    }
  } else if (kind === "clap") {
    const limit = Math.max(...onsets.map(({ features }) => features.level)) - RANGE;
    let last = -Infinity;
    const loud = onsets.filter(({ features, seconds }) => {
      if (features.level <= limit || seconds - last < PAUSE) return false;
      last = seconds;
      return true;
    });
    for (const onset of loud.slice(0, MOST_ONSETS)) onset.isClap = true;
  } else if (!EITHER.includes(kind) && kind !== "even noise") {
    for (const onset of onsets) onset.isClap = false;
  }
}

/** All which the finder of the game tells of a scene. `weightsOf` gives other weights for a scene. */
export function heardIn(scene, { weightsOf = () => undefined, level, gain = 0 } = {}) {
  const heard = [];
  const finder = new ClapFinder((sound) => heard.push(sound), weightsOf(scene));
  if (level !== undefined) finder.setLevel({ level });
  for (const { features, strength, seconds } of scene.onsets) {
    finder.add({ ...features, level: features.level + gain }, { strength, seconds });
  }
  return heard;
}

export const isAccepted = ({ certainty }) => certainty >= CLAP_CERTAINTY;

/** The kinds of scenes, each with its name in the tables. */
const nameOf = ({ kind, louder, inRoom }) =>
  louder !== undefined ? `${kind}, ${louder} dB softer` : inRoom ? `${kind}, in a room` : kind;

/** Which claps were missed, and what was taken for one, for each kind of scene. */
export function judge(scenes, options = {}) {
  const results = new Map();
  for (const scene of scenes) {
    const name = nameOf(scene);
    if (!results.has(name)) {
      results.set(name, { people: new Set(), claps: 0, missed: 0, missedBy: new Map(), perfect: 0, scenes: 0, minutes: 0, wrong: 0, onsets: 0 });
    }
    const result = results.get(name);
    const accepted = heardIn(scene, options).filter(isAccepted);
    result.scenes++;
    result.people.add(scene.person);
    result.minutes += scene.minutes;
    result.onsets += scene.onsets.length;
    const isNear = (clap) => accepted.some(({ seconds }) => Math.abs(seconds - clap) < NEAR);
    // In the clips, nobody tells when the claps are: there, those without an onset are not counted.
    const claps = scene.kind === "clap" ? scene.onsets.filter(({ isClap }) => isClap).map(({ seconds }) => seconds) : scene.claps;
    const missed = claps.filter((clap) => !isNear(clap)).length;
    const wrong = accepted.filter(({ seconds }) => !claps.some((clap) => Math.abs(seconds - clap) < NEAR)).length;
    result.claps += claps.length;
    result.missed += missed;
    result.missedBy.set(scene.person, (result.missedBy.get(scene.person) ?? 0) + missed);
    if (scene.kind !== "clap") result.wrong += wrong;
    if (missed === 0 && wrong === 0) result.perfect++;
  }
  return results;
}

export const table = (head, rows) =>
  console.log([head, head.map(() => "---"), ...rows].map((row) => `| ${row.join(" | ")} |`).join("\n") + "\n");

const percent = (part, whole) => `${((100 * part) / whole).toFixed(1)}%`;

export function printAll(scenes, options = {}) {
  const results = judge(scenes, options);
  console.log("Claps which are known\n");
  table(
    ["Sound", "People", "Claps", "Missed", "Most by one person", "Something else taken for a clap, a minute", "Phrases of eight all right"],
    [...results].filter(([name]) => name.startsWith("clap")).map(([name, r]) => [
      name, r.people.size, r.claps, `${r.missed} (${percent(r.missed, r.claps)})`, Math.max(...r.missedBy.values()),
      name === "clap" ? "–" : `${(r.wrong / r.minutes).toFixed(1)} (${r.wrong} in ${r.minutes.toFixed(1)} min)`,
      name === "clap" ? "–" : `${r.perfect} of ${r.scenes}`,
    ]),
  );

  console.log("No claps: how many are taken for one, in all and a minute. With the level of the child, when the peak of the voice is so many dB softer than that of its claps\n");
  const usual = usualLevel(scenes);
  const softer = [0, 6, 12, 18];
  const known = softer.map((gain) => judge(scenes, { ...options, level: usual, gain: -gain }));
  table(
    ["Sound", "People", "Minutes", "Onsets", "Level not known", ...softer.map((gain) => `${gain} dB softer`)],
    [...results].filter(([name]) => !name.startsWith("clap")).map(([name, r]) => [
      name, r.people.size, r.minutes.toFixed(1), r.onsets, `${r.wrong} (${(r.wrong / r.minutes).toFixed(1)})`,
      ...known.map((other) => `${other.get(name).wrong} (${(other.get(name).wrong / r.minutes).toFixed(1)})`),
    ]),
  );
  console.log(`The usual level of the claps is ${usual.toFixed(1)} dB. With it known, missed:\n`);
  const withLevel = judge(scenes, { ...options, level: usual });
  table(
    ["Sound", "Claps", "Missed"],
    [...withLevel].filter(([name]) => name.startsWith("clapping")).map(([name, r]) => [name, r.claps, `${r.missed} (${percent(r.missed, r.claps)})`]),
  );

  console.log("With what the game expects (clapexpectation.ts), if it is right about when the claps come; nothing is expected while somebody only counts\n");
  const expected = new Map();
  for (const scene of scenes.filter(({ kind }) => kind.startsWith("clapping") || kind === "counting")) {
    const name = nameOf(scene);
    const r = expected.get(name) ?? expected.set(name, { claps: 0, missed: 0, wrong: 0, minutes: 0 }).get(name);
    const accepted = heardIn(scene, options).filter(
      ({ seconds, certainty }) => withExpectation(certainty, seconds, scene.claps, 0.12) >= CLAP_CERTAINTY,
    );
    const near = (a, b) => Math.abs(a - b) < NEAR;
    r.claps += scene.claps.length;
    r.missed += scene.claps.filter((clap) => !accepted.some(({ seconds }) => near(seconds, clap))).length;
    r.wrong += accepted.filter(({ seconds }) => !scene.claps.some((clap) => near(seconds, clap))).length;
    r.minutes += scene.minutes;
  }
  table(["Sound", "Missed", "Taken for a clap, a minute"], [...expected].map(([name, r]) => [name, r.claps ? `${r.missed} of ${r.claps}` : "–", `${(r.wrong / r.minutes).toFixed(1)} (${r.wrong})`]));

  console.log("What it says of sounds, for each onset\n");
  const said = new Map();
  for (const scene of scenes.filter(({ claps, kind }) => claps.length === 0 && kind !== "even noise")) {
    const counts = said.get(scene.kind) ?? said.set(scene.kind, { clap: 0, piano: 0, "something else": 0 }).get(scene.kind);
    for (const { what } of heardIn(scene, options)) counts[what]++;
  }
  table(["Sound", "Clap", "Piano", "Something else"], [...said].map(([kind, r]) => [kind, r.clap, r.piano, r["something else"]]));
}

/** As "Hello, hands!" would find it: the median of claps, here of all people, as each recording has the same peak. */
export function usualLevel(scenes) {
  const levels = scenes.filter(({ kind }) => kind === "clapping").flatMap(({ onsets }) => onsets.filter(({ isClap }) => isClap).map(({ features }) => features.level));
  return levels.sort((a, b) => a - b)[levels.length >> 1];
}
