// What "Hello, hands!" is worth (src/hearing/hellohands.ts), on the part for study:
//
//     node tools/claps/scenes.mjs --hands     # some minutes
//     node tools/claps/hands.mjs
//
// It needs scenes.mjs and train.mjs before. Always by weights which have not seen the people.
//
// * In the scenes of --hands, each person claps four times and then a phrase, as unevenly as in
//   the recordings. The "true level" is the median of all twelve claps.
// * For the voices, the claps are those people in turn, and the voice is so many dB softer.

import { existsSync, readFileSync } from "node:fs";
import { file, load } from "../tuning/network.mjs";
import { heardIn, isAccepted, NEAR, readScenes, table, usualLevel } from "./judge.mjs";

const { SOFTER } = await load("src/hearing/clapfinder.ts");
const { ClapLevelFollower, HelloHands } = await load("src/hearing/hellohands.ts");
const { median } = await load("src/hearing/tuning.ts");
const FOLDS = file("tools/claps/downloads/folds.json");
if (!existsSync(FOLDS)) throw new Error("Run train.mjs first.");
const folds = JSON.parse(readFileSync(FOLDS, "utf8"));
const weightsOf = ({ fold }) => folds[fold];

/** The four claps come before, and those of the phrase after it, in seconds. */
const PHRASE = 4.5;

const percent = (part, whole) => `${((100 * part) / whole).toFixed(1)}%`;
const quantile = (values, q) => values.toSorted((a, b) => a - b)[Math.min(values.length - 1, Math.floor(q * values.length))];
/** What "Hello, hands!" says of the four claps, if it is quiet after them. */
function firstAnswer(heard) {
  const hello = new HelloHands();
  hello.setHeardUntil(0);
  for (const sound of heard.filter(({ seconds }) => seconds < PHRASE)) {
    hello.add(sound);
    if (hello.state.again !== undefined) break;
  }
  return hello.setHeardUntil(PHRASE + 0.5);
}

// How evenly people really clap: only the loudness of the recordings, 15 claps in a row for each way.
const [, ...rows] = readFileSync(file("tools/claps/downloads/levels.tsv"), "utf8").trim().split("\n").map((line) => line.split("\t"));
const ways = [...Map.groupBy(rows.filter(([person]) => person < 12), ([person, way]) => `${person} ${way}`)].map(([name, list]) => ({
  person: name.split(" ")[0],
  levels: list.map((row) => Number(row[3])),
}));
const deviation = (values) => {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1));
};
{
  const deviations = ways.map(({ levels }) => deviation(levels));
  const off = [];
  const spreads = [];
  let [later, softer, softerThanTrue, others, othersSofter] = [0, 0, 0, 0, 0];
  for (const { person, levels } of ways) {
    const middle = median(levels);
    for (let i = 0; i + 12 <= levels.length; i++) {
      const asked = levels.slice(i, i + 4);
      const phrase = levels.slice(i + 4, i + 12);
      off.push(Math.abs(median(asked) - middle));
      spreads.push(Math.max(...asked) - Math.min(...asked));
      later += phrase.length;
      softer += phrase.filter((level) => level < median(asked) - SOFTER).length;
      softerThanTrue += phrase.filter((level) => level < middle - SOFTER).length;
    }
    for (const other of ways.filter((way) => way.person === person && way.levels !== levels)) {
      others += other.levels.length;
      othersSofter += other.levels.filter((level) => level < median(levels.slice(0, 4)) - SOFTER).length;
    }
  }
  console.log(`${ways.length} rows of claps. Standard deviation in a row: ${Math.min(...deviations).toFixed(1)} to ${Math.max(...deviations).toFixed(1)} dB, median ${median(deviations).toFixed(1)}.`);
  console.log(`The median of four claps is off from that of the row by ${quantile(off, 0.5).toFixed(1)} dB (median), ${quantile(off, 0.95).toFixed(1)} (95%).`);
  for (const spread of [10, 12, 15, 18]) console.log(`Four claps spread over more than ${spread} dB: ${percent(spreads.filter((one) => one > spread).length, spreads.length)}`);
  console.log(`Of the next eight claps, more than ${SOFTER} dB softer than the four: ${softer} of ${later} (${percent(softer, later)}); than the true level: ${softerThanTrue}.`);
  console.log(`The same if the person then claps in another way: ${percent(othersSofter, others)}\n`);
}

const hands = readScenes("hands");
const names = [];
const versions = new Map();
for (const scene of hands) {
  const { louder, noise, tooLoud } = scene;
  const name =
    louder !== undefined ? `Counting, ${louder} dB softer` : tooLoud ? `Amplified by ${tooLoud} dB` : noise > 0.003 ? `Noise of ${(20 * Math.log10(noise)).toFixed(0)} dB` : "Nobody talks";
  if (!versions.has(name)) versions.set(name, (names.push(name), []));
  versions.get(name).push(scene);
}

const known = (scene) => scene.onsets.filter(({ isClap }) => isClap);
const trueLevel = (scene) => median(known(scene).map(({ features }) => features.level));
const missedIn = (scene, accepted) =>
  scene.claps.filter((clap) => clap > PHRASE && !accepted.some(({ seconds }) => Math.abs(seconds - clap) < NEAR)).length;

/**
 * How the phrase counts while the follower may lower the level, if it comes several times, one after
 * the other. Gives how many claps were missed each time.
 */
function followed(scene, level, { gain = 0, times = 1 } = {}) {
  const follower = new ClapLevelFollower();
  let lowered = 0;
  const missed = [];
  for (let time = 0; time < times; time++) {
    const accepted = [];
    let after = PHRASE;
    // As `heardIn` takes one level for a whole scene, it runs again after a change.
    for (let changed = true; changed; ) {
      changed = false;
      for (const sound of heardIn(scene, { weightsOf, level, gain })) {
        if (sound.seconds <= after) continue;
        after = sound.seconds;
        if (isAccepted(sound)) accepted.push(sound);
        const lower = follower.add({ ...sound, seconds: sound.seconds + time * 60 * scene.minutes });
        if (lower === undefined) continue;
        level = lower.level;
        lowered++;
        changed = true;
        break;
      }
    }
    missed.push(missedIn(scene, accepted));
  }
  return { missed, lowered };
}

console.log("Four claps, and the level from them against the true one\n");
const errors = [];
table(
  ["Scene", "At the first try", "Asked again", "Wrong by, median and 95%"],
  names.map((name) => {
    const list = versions.get(name);
    const again = {};
    const off = [];
    for (const scene of list) {
      const answer = firstAnswer(heardIn(scene, { weightsOf }));
      if (answer.state === "done") {
        off.push(answer.level.level - trueLevel(scene));
        scene.level = answer.level.level;
      } else {
        const why = answer.again ?? "nothing";
        again[why] = (again[why] ?? 0) + 1;
      }
    }
    if (name === "Nobody talks") errors.push(...off);
    const sizes = off.map(Math.abs);
    return [name, `${off.length} of ${list.length}`, Object.entries(again).map(([why, count]) => `${why} ${count}`).join(", "), sizes.length === 0 ? "–" : `${quantile(sizes, 0.5).toFixed(1)} and ${quantile(sizes, 0.95).toFixed(1)} dB`];
  }),
);

console.log("How far a clap has to stand out from the noise, while nobody talks\n");
{
  const steps = new Map([[12, []], [15, []], [18, []], [21, []], [24, []], [27, []]]);
  for (const scene of hands.filter(({ louder, tooLoud }) => louder === undefined && !tooLoud)) {
    const accepted = heardIn(scene, { weightsOf }).filter(isAccepted);
    scene.claps.forEach((clap, i) => {
      // The usual clap of these scenes has -28 dB, see USUAL in scenes.mjs.
      const above = -28 + scene.natural[i] - 20 * Math.log10(scene.noise);
      const step = Math.min(27, Math.floor(above / 3) * 3);
      steps.get(step)?.push(!accepted.some(({ seconds }) => Math.abs(seconds - clap) < NEAR));
    });
  }
  table(["Above the noise", "Missed"], [...steps].map(([from, list]) => [from === 27 ? "27 dB and more" : `${from} to ${from + 3} dB`, `${list.filter(Boolean).length} of ${list.length}`]));
}

console.log("Claps of the phrase after it which were missed. Only where the four claps gave a level\n");
table(
  ["Scene", "Claps", "Level not known", "True level", "From four claps", "Level lowered in four phrases"],
  names.filter((name) => versions.get(name).some(({ level }) => level !== undefined)).map((name) => {
    const list = versions.get(name).filter(({ level }) => level !== undefined);
    const missed = [0, 0, 0];
    let lowered = 0;
    for (const scene of list) {
      [undefined, trueLevel(scene), scene.level].forEach((level, i) => (missed[i] += missedIn(scene, heardIn(scene, { weightsOf, level }).filter(isAccepted))));
      if (followed(scene, scene.level, { times: 4 }).lowered > 0) lowered++;
    }
    return [name, 8 * list.length, ...missed.map((count) => `${count} (${percent(count, 8 * list.length)})`), `${lowered} of ${list.length}`];
  }),
);

console.log("If all claps are softer after the first four, and the phrase comes four times\n");
const quiet = versions.get("Nobody talks").concat(versions.get("Counting, 14 dB softer")).filter(({ level }) => level !== undefined);
table(
  ["Softer by", "Missed without following", "With it, in the first phrase", "In the second", "In the fourth", "Level lowered"],
  [0, 6, 9, 12, 15, 18, 24, 30].map((softer) => {
    let without = 0;
    const missed = [0, 0, 0, 0];
    let lowered = 0;
    for (const scene of quiet) {
      without += missedIn(scene, heardIn(scene, { weightsOf, level: scene.level, gain: -softer }).filter(isAccepted));
      const result = followed(scene, scene.level, { gain: -softer, times: 4 });
      result.missed.forEach((count, i) => (missed[i] += count));
      if (result.lowered > 0) lowered++;
    }
    const claps = 8 * quiet.length;
    return [`${softer} dB`, percent(without, claps), ...[0, 1, 3].map((i) => percent(missed[i], claps)), `${lowered} of ${quiet.length}`];
  }),
);

// The voices, each person's scenes one after the other.
const study = readScenes("study");
const usual = usualLevel(study);
const voices = study.filter(({ kind }) => kind === "counting" || kind === "numbers" || kind.startsWith("speech"));
const kinds = Map.groupBy(voices, ({ kind, inRoom }) => (inRoom ? `${kind}, in a room` : kind));

console.log("Something else taken for a clap, a minute, when nobody claps. The true level against that from four claps, over all people who clapped\n");
const softer = [0, 6, 12, 18];
table(
  ["Sound", "Level not known", ...softer.flatMap((gain) => [`${gain} dB softer, true level`, "from four claps"])],
  [...kinds].map(([name, list]) => {
    const minutes = list.reduce((sum, scene) => sum + scene.minutes, 0);
    const rate = (options) => list.reduce((sum, scene) => sum + heardIn(scene, { weightsOf, ...options }).filter(isAccepted).length, 0) / minutes;
    return [
      name,
      rate({}).toFixed(1),
      ...softer.flatMap((gain) => [
        rate({ level: usual, gain: -gain }).toFixed(1),
        (errors.reduce((sum, error) => sum + rate({ level: usual + error, gain: -gain }), 0) / errors.length).toFixed(1),
      ]),
    ];
  }),
);

console.log("Only talking, one scene after the other: does \"Hello, hands!\" take it for the child, and does the level fall?\n");
table(
  ["Sound", "Times asked", "Taken for four claps", ...[6, 12, 18].map((gain) => `Lowered, ${gain} dB softer`)],
  [...kinds].map(([name, list]) => {
    const minutes = list.reduce((sum, scene) => sum + scene.minutes, 0);
    const row = (gain, level) => {
      let from = 0;
      return list.flatMap((scene) => {
        const heard = heardIn(scene, { weightsOf, level, gain: -gain }).map((sound) => ({ ...sound, seconds: sound.seconds + from }));
        from += 60 * scene.minutes;
        return heard;
      });
    };
    // Asked every 40 s, as after three tries of 10 s it ends anyway.
    const all = row(0);
    let asked = 0;
    let taken = 0;
    for (let from = 0; from + 40 <= 60 * minutes; from += 40) {
      asked++;
      const hello = new HelloHands();
      hello.setHeardUntil(from);
      for (const sound of all) {
        if (sound.seconds < from || sound.seconds > from + 60) continue;
        hello.setHeardUntil(sound.seconds);
        hello.add(sound);
      }
      if (hello.state.state === "done") taken++;
    }
    return [
      name,
      asked,
      taken,
      ...[6, 12, 18].map((gain) => {
        const follower = new ClapLevelFollower();
        return `${row(gain, usual).filter((sound) => follower.add(sound) !== undefined).length} in ${minutes.toFixed(0)} min`;
      }),
    ];
  }),
);
