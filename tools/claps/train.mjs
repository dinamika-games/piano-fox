// Trains the classifier of src/hearing/clapclassifier.ts on what scenes.mjs found, and writes its
// weights to src/hearing/clapweights.ts:
//
//     node tools/claps/train.mjs
//
// Then it prints how well it works on people whom it has not seen: all people are in five parts,
// and each part is judged by weights which were trained on the other four. It uses no chance, so
// it gives the same numbers again. It reads only the part for study.
//
// A logistic regression (Cox, 1958), whose weights are kept small by a ridge (le Cessie and van
// Houwelingen, 1992), found with Newton's method. See docs/REFERENCES.md.

import { writeFileSync } from "node:fs";
import { file, load } from "../tuning/network.mjs";
import { EITHER, printAll, readScenes } from "./judge.mjs";

const { evidenceFor } = await load("src/hearing/clapclassifier.ts");

const CLAP_NUMBERS = ["early", "brightness", "peak", "before", "after", "brightBefore", "strength"];
const PIANO_NUMBERS = ["early", "fade", "middle", "brightness", "peak", "pitch", "after"];
const FOLDS = 5;
const RIDGE = 1;
/** So many of the claps may be missed, where the voice is clearly softer than the claps (8 dB or more), or nobody talks. */
const MISSED = 0.0125;
const CLEARLY_SOFTER = 8;
/**
 * How much each kind of sound counts in all, whatever the number of its onsets; what is not here
 * counts 0.1, as nobody promises to be silent, but it matters less. Talking matters most.
 */
const SHARES = {
  claps: { clapping: 2, "clapping, counting": 2, clap: 2 },
  others: { "clapping, counting": 2, counting: 3, numbers: 1, "speech, de": 1, "speech, en": 1, "speech, hr": 1, child: 0.5, cough: 0.3, piano: 0.7 },
};

const scenes = readScenes("study");

/** The onsets to learn from, with weights: each kind has its share, and each person or thing in it the same. */
function examples(isWanted, share) {
  const rows = scenes.flatMap((scene) =>
    scene.onsets.filter(({ isClap }) => isClap !== undefined).map((onset) => ({
      measured: { ...onset.features, strength: onset.strength },
      kind: `${onset.isClap} ${scene.kind}`,
      source: scene.source,
      fold: scene.fold,
      wanted: isWanted(scene, onset),
      share: share(scene, onset),
    })),
  );
  for (const ofKind of Map.groupBy(rows, ({ kind }) => kind).values()) {
    const sources = Map.groupBy(ofKind, ({ source }) => source);
    for (const ofSource of sources.values()) {
      for (const row of ofSource) row.weight = (1000 * row.share) / sources.size / ofSource.length;
    }
  }
  return rows;
}

/** Fits the formula to the rows. */
function fit(rows, names) {
  const usual = names.map((name) => rows.reduce((sum, { measured }) => sum + measured[name], 0) / rows.length);
  const spread = names.map((name, i) => Math.sqrt(rows.reduce((sum, { measured }) => sum + (measured[name] - usual[i]) ** 2, 0) / rows.length));
  // As in `evidenceFor`.
  const columns = rows.map(({ measured }) => {
    const x = names.map((name, i) => Math.min(3, Math.max(-3, (measured[name] - usual[i]) / spread[i])));
    return [...x, ...x.map((value) => value * value), 1];
  });
  const size = 2 * names.length + 1;
  const weights = new Array(size).fill(0);
  for (let round = 0; round < 50; round++) {
    const matrix = Array.from({ length: size }, () => new Float64Array(size + 1));
    rows.forEach(({ weight, wanted }, r) => {
      const x = columns[r];
      const p = 1 / (1 + Math.exp(-x.reduce((sum, value, i) => sum + value * weights[i], 0)));
      for (let i = 0; i < size; i++) {
        for (let j = 0; j < size; j++) matrix[i][j] += weight * p * (1 - p) * x[i] * x[j];
        matrix[i][size] += weight * ((wanted ? 1 : 0) - p) * x[i];
      }
    });
    // The offset has no ridge.
    for (let i = 0; i < size - 1; i++) {
      matrix[i][i] += RIDGE;
      matrix[i][size] -= RIDGE * weights[i];
    }
    const steps = solve(matrix);
    // NOTE: Not too far at once, or it may never arrive.
    steps.forEach((step, i) => (weights[i] += Math.min(3, Math.max(-3, step))));
    if (Math.max(...steps.map(Math.abs)) < 1e-9) break;
    if (round === 49) throw new Error("The weights were not found.");
  }
  const round = (value) => Number(value.toFixed(4));
  return {
    offset: round(weights[size - 1]),
    numbers: names.map((name, i) => ({
      name,
      usual: round(usual[i]),
      spread: round(spread[i]),
      weight: round(weights[i]),
      squareWeight: round(weights[names.length + i]),
    })),
  };
}

/** Gauss-Jordan; the last column is the right side. */
function solve(matrix) {
  const size = matrix.length;
  for (let i = 0; i < size; i++) {
    for (let k = 0; k < size; k++) {
      if (k === i) continue;
      const factor = matrix[k][i] / matrix[i][i];
      for (let j = i; j <= size; j++) matrix[k][j] -= factor * matrix[i][j];
    }
  }
  return matrix.map((row, i) => row[size] / row[i]);
}

const forClaps = examples((_, { isClap }) => isClap, ({ kind }, { isClap }) => SHARES[isClap ? "claps" : "others"][kind] ?? 0.1);
// Whatever is no clap: the piano, or not?
const forPiano = examples(({ kind }) => kind === "piano", ({ kind }) => (kind === "piano" ? 3 : (SHARES.others[kind] ?? 0.1))).filter(
  ({ kind }) => kind.startsWith("false") && !EITHER.some((either) => kind.endsWith(either)),
);
const train = (isUsed) => ({ clap: fit(forClaps.filter(isUsed), CLAP_NUMBERS), piano: fit(forPiano.filter(isUsed), PIANO_NUMBERS) });

const folds = Array.from({ length: FOLDS }, (_, fold) => train((row) => row.fold !== fold));

// The limit, from people whom the weights have not seen. Then the offsets move by it, so that 0 is
// the limit, and the certainty there 0.5.
const evidence = [];
let withoutOnset = 0;
for (const { claps, louder = Infinity, onsets, fold } of scenes) {
  if (louder < CLEARLY_SOFTER) continue;
  for (const clap of claps) {
    const onset = onsets.find(({ seconds, isClap }) => isClap && Math.abs(seconds - clap) < 0.03);
    if (onset === undefined) withoutOnset++;
    else evidence.push(evidenceFor(folds[fold].clap, { ...onset.features, strength: onset.strength }));
  }
}
evidence.sort((a, b) => a - b);
const limit = evidence[Math.round(MISSED * (evidence.length + withoutOnset)) - withoutOnset];
const all = train(() => true);
for (const { clap } of [...folds, all]) clap.offset = Number((clap.offset - limit).toFixed(4));

const line = (number) => `      { ${Object.entries(number).map(([name, value]) => `${name}: ${JSON.stringify(value)}`).join(", ")} },\n`;
const formula = (name, { offset, numbers }) => `  ${name}: {\n    offset: ${offset},\n    numbers: [\n${numbers.map(line).join("")}    ],\n  },\n`;
writeFileSync(
  file("src/hearing/clapweights.ts"),
  `// Written by tools/claps/train.mjs, do not change it by hand. What the numbers mean is in
// clapclassifier.ts; the recordings behind them are listed in docs/CLAPS.md.

import type { ClapWeights } from "./clapclassifier.ts";

export const CLAP_WEIGHTS: ClapWeights = {
${formula("clap", all.clap)}${formula("piano", all.piano)}};
`,
);

// For hands.mjs, which also has to judge people by weights which have not seen them.
writeFileSync(file("tools/claps/downloads/folds.json"), JSON.stringify(folds));

console.log(`${forClaps.length} onsets, ${forClaps.filter(({ wanted }) => wanted).length} of them claps. The limit was ${limit.toFixed(2)}.\n`);
console.log("On people who were left out of the training:\n");
printAll(scenes, { weightsOf: ({ fold }) => folds[fold] });
