// How well each feature tells claps from the rest: the tables of docs/CLAPS.md, from what
// listen.mjs found:
//
//     node tools/claps/measure.mjs
//
// It reads only the part for study. The held-out one is for the classifier.

import { readFileSync } from "node:fs";
import { file } from "../tuning/network.mjs";

const FEATURES = ["jump", "early", "fade", "middle", "brightness", "peak", "pitch"];
const CLAPS = ["clap", "clap, no room", "clap, in a room"];
// Each sound of these counts, also the softer ones: a voice makes many.
const TALKING = ["numbers", "speech, en", "speech, de", "speech, hr", "child", "cough", "piano"];
// In dB below the loudest onset of the recording; what is softer is an echo or noise.
const RANGE = { talking: 25, others: 12 };
const MOST_ONSETS = 6;
const FOLDS = 5;

const all = readFileSync(file("tools/claps/downloads/onsets-study.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line));

/** The onsets which count, with weights: each source counts the same, and each of its recordings. */
function choose(condition) {
  const byRecording = Map.groupBy(all.filter((line) => line.condition === condition), ({ kind, id }) => `${kind} ${id}`);
  const chosen = [];
  for (const lines of byRecording.values()) {
    if (lines[0].features === undefined) continue;
    const talking = TALKING.includes(lines[0].kind);
    const limit = Math.max(...lines.map(({ level }) => level)) - (talking ? RANGE.talking : RANGE.others);
    const loud = lines.filter(({ level }) => level > limit);
    chosen.push(...(talking ? loud : loud.slice(0, MOST_ONSETS)).map((line, _, { length }) => ({ ...line, weight: 1 / length })));
  }
  const recordingsOf = Map.groupBy(chosen, ({ kind, source }) => `${kind} ${source}`);
  for (const lines of recordingsOf.values()) {
    const count = new Set(lines.map(({ id }) => id)).size;
    for (const line of lines) line.weight /= count;
  }
  return Map.groupBy(chosen, ({ kind }) => kind);
}

/** How often a clap has more of it than another sound: 0.5 tells nothing, 0 and 1 all. */
function separation(claps, others, value) {
  const sorted = [...claps.map((x) => [value(x), x.weight, 0]), ...others.map((x) => [value(x), 0, x.weight])].sort((a, b) => a[0] - b[0]);
  let [below, won, clapSum, otherSum] = [0, 0, 0, 0];
  for (let i = 0; i < sorted.length; ) {
    let [c, o] = [0, 0];
    const at = sorted[i][0];
    for (; i < sorted.length && sorted[i][0] === at; i++) {
      c += sorted[i][1];
      o += sorted[i][2];
    }
    won += c * (below + o / 2);
    below += o;
    clapSum += c;
    otherSum += o;
  }
  return won / clapSum / otherSum;
}

function quantile(lines, value, part) {
  const sorted = lines.map((x) => [value(x), x.weight]).sort((a, b) => a[0] - b[0]);
  let left = part * sorted.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [x, weight] of sorted) if ((left -= weight) <= 0) return x;
  return sorted.at(-1)[0];
}

const table = (head, rows) => console.log([head, head.map(() => "---"), ...rows].map((row) => `| ${row.join(" | ")} |`).join("\n") + "\n");

const main = choose("16 kHz");
// Those over a key or a voice come at the end, compared one by one.
const kinds = [...main.keys()].filter((kind) => !kind.startsWith("clap, a ")).sort((a, b) => CLAPS.includes(b) - CLAPS.includes(a) || TALKING.includes(b) - TALKING.includes(a));
const claps = main.get("clap");
console.log("Cases, at 16 kHz\n");
table(
  ["Sound", "Sources", "Recordings", "With an onset", "Onsets", "Onsets for each minute"],
  [...new Set(all.filter((x) => x.condition === "16 kHz").map((x) => x.kind))].map((kind) => {
    const lines = main.get(kind) ?? [];
    const recorded = new Map(all.filter((x) => x.condition === "16 kHz" && x.kind === kind).map((x) => [x.id, x]));
    const count = (list, key) => new Set(list.map((x) => x[key])).size;
    const minutes = [...recorded.values()].reduce((sum, { length }) => sum + length, 0) / 60;
    const rate = TALKING.includes(kind) && kind !== "piano" ? (lines.length / minutes).toFixed(0) : "";
    return [kind, count([...recorded.values()], "source"), recorded.size, count(lines, "id"), lines.length, rate];
  }),
);
console.log("The values: median (5% to 95%)\n");
const middleOf = (lines, name, digits = 2) =>
  `${[0.5, 0.05, 0.95].map((part) => quantile(lines, (x) => x.features[name], part).toFixed(digits)).join(" (").replace(/ \(([^(]*)$/, " to $1")})`;
table(["Sound", ...FEATURES], kinds.map((kind) => [kind, ...FEATURES.map((name) => middleOf(main.get(kind), name, ["jump", "fade", "peak"].includes(name) ? 1 : 2))]));

console.log("Separation of the claps recorded by many (`clap`) from the others: 0.5 is none, 0 or 1 is complete\n");
const others = kinds.filter((kind) => kind !== "clap");
table(
  ["Sound", ...FEATURES, "strength"],
  others.map((kind) => [
    kind,
    ...FEATURES.map((name) => separation(claps, main.get(kind), (x) => x.features[name]).toFixed(2)),
    separation(claps, main.get(kind), (x) => x.strength).toFixed(2),
  ]),
);

// All together: a logistic regression, always tried on sources which it has not seen. It only
// shows how much is in the features; the classifier of the game is still to be made.
function regression(rows, columns) {
  const size = columns + 1;
  const weights = new Array(size).fill(0);
  for (let round = 0; round < 20; round++) {
    const matrix = Array.from({ length: size }, (_, i) => Array.from({ length: size + 1 }, (_, j) => (i === j ? 1e-3 : 0)));
    for (const { x, y, weight } of rows) {
      const p = 1 / (1 + Math.exp(-x.reduce((sum, value, i) => sum + value * weights[i], 0)));
      for (let i = 0; i < size; i++) {
        for (let j = 0; j < size; j++) matrix[i][j] += weight * p * (1 - p) * x[i] * x[j];
        matrix[i][size] += weight * (y - p) * x[i];
      }
    }
    for (let i = 0; i < size; i++) matrix[i][size] -= 1e-3 * weights[i];
    for (let i = 0; i < size; i++) {
      for (let k = 0; k < size; k++) {
        if (k === i) continue;
        const factor = matrix[k][i] / matrix[i][i];
        for (let j = i; j <= size; j++) matrix[k][j] -= factor * matrix[i][j];
      }
    }
    for (let i = 0; i < size; i++) weights[i] += matrix[i][size] / matrix[i][i];
  }
  return weights;
}

const fold = (source) => [...source].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 7) % FOLDS;
function together(names, extra = () => []) {
  const lines = [];
  for (const kind of kinds) {
    const list = main.get(kind);
    const total = list.reduce((sum, { weight }) => sum + weight, 0);
    // Half of the weight is on claps; talking and the piano count twice.
    const share = CLAPS.includes(kind) ? 1 / CLAPS.length : (TALKING.includes(kind) ? 2 : 1) / (kinds.length - CLAPS.length + TALKING.length);
    for (const line of list) {
      lines.push({ line, kind, raw: [...names.map((name) => line.features[name]), ...extra(line)], y: CLAPS.includes(kind) ? 1 : 0, weight: (1000 * line.weight * share) / total });
    }
  }
  const columns = lines[0].raw.length;
  for (let i = 0; i < columns; i++) {
    const mean = lines.reduce((sum, { raw }) => sum + raw[i], 0) / lines.length;
    const spread = Math.sqrt(lines.reduce((sum, { raw }) => sum + (raw[i] - mean) ** 2, 0) / lines.length);
    for (const line of lines) (line.x ??= [])[i] = (line.raw[i] - mean) / spread;
  }
  for (const line of lines) line.x.push(1);
  for (let n = 0; n < FOLDS; n++) {
    const weights = regression(lines.filter(({ line }) => fold(line.source) !== n), columns);
    for (const line of lines) if (fold(line.line.source) === n) line.line.score = line.x.reduce((sum, value, i) => sum + value * weights[i], 0);
  }
  const limit = quantile(claps, (x) => x.score, 0.05);
  const part = (kind) => {
    const list = main.get(kind);
    return list.reduce((sum, { score, weight }) => sum + (score >= limit ? weight : 0), 0) / list.reduce((sum, { weight }) => sum + weight, 0);
  };
  return kinds.map((kind) => [kind, separation(claps, main.get(kind), (x) => x.score).toFixed(2), `${(100 * part(kind)).toFixed(0)}%`]);
}
console.log("All features together: separation, and how many are taken for claps when 95% of `clap` are\n");
const sets = [
  ["all", FEATURES],
  ["all, strength", FEATURES, ({ strength }) => [strength]],
  ...FEATURES.map((left) => [`no ${left}`, FEATURES.filter((name) => name !== left)]),
];
const results = sets.map(([, ...set]) => together(...set));
table(["Sound", ...sets.map(([name]) => name)], kinds.map((kind, i) => [kind, ...results.map((rows) => `${rows[i][1]}, ${rows[i][2]}`)]));

console.log("The same, for each minute of talking, and for each number spoken\n");
const spoken = [...["numbers", "speech, en", "speech, de", "speech, hr"].map((kind) => [kind, kind]), ..."0123456789".split("").map((digit) => [`"${digit}"`, "numbers", digit])];
const counts = sets.slice(0, 2).map((set) => {
  together(...set.slice(1));
  const limit = quantile(claps, (x) => x.score, 0.05);
  return spoken.map(([, kind, digit]) => main.get(kind).filter(({ id, score }) => (digit === undefined || id.startsWith(digit)) && score >= limit).length);
});
table(
  ["Sound", "Recordings", "Onsets", ...sets.slice(0, 2).map(([name]) => `Taken for a clap, ${name}`)],
  spoken.map(([name, kind, digit], i) => {
    const recorded = new Map(all.filter((x) => x.condition === "16 kHz" && x.kind === kind && (digit === undefined || x.id.startsWith(digit))).map((x) => [x.id, x.length]));
    const minutes = [...recorded.values()].reduce((sum, length) => sum + length, 0) / 60;
    const onsets = main.get(kind).filter(({ id }) => digit === undefined || id.startsWith(digit)).length;
    return [name, recorded.size, onsets, ...counts.map((list) => (digit === undefined ? `${list[i]}, ${(list[i] / minutes).toFixed(1)} a minute` : list[i]))];
  }),
);

// The names of the ways are those of the recordings, after Repp (1987).
console.log("Claps without a room, by the way of holding the hands: median (5% to 95%)\n");
const ways = Map.groupBy(main.get("clap, no room"), ({ id }) => id.split("_")[1]);
table(["Way", "Claps", ...FEATURES.slice(3, 6)], [...ways].map(([way, lines]) => [way, lines.length, ...FEATURES.slice(3, 6).map((name) => middleOf(lines, name))]));

console.log("The same onsets otherwise: median change (95% within)\n");
const near = (line, list) => list?.find((other) => Math.abs(other.seconds - line.seconds) < 0.003);
const byId = (condition) => Map.groupBy(all.filter((line) => line.condition === condition && line.features), ({ kind, id }) => `${kind} ${id}`);
const plain = byId("16 kHz");
const change = (name, from, to) => {
  const played = from.filter((line) => to(line) !== undefined);
  const pairs = played.map((line) => [line, near(line, to(line))]).filter(([, other]) => other !== undefined);
  return [
    name,
    `${pairs.length} of ${played.length}`,
    ...FEATURES.map((feature) => {
      const changes = pairs.map(([a, b]) => b.features[feature] - a.features[feature]).sort((a, b) => a - b);
      const sizes = changes.map(Math.abs).sort((a, b) => a - b);
      return `${changes[changes.length >> 1].toFixed(2)} (${sizes[Math.floor(0.95 * sizes.length)].toFixed(2)})`;
    }),
  ];
};
const inRoom = main.get("clap, in a room");
table(
  ["Change", "Found again", ...FEATURES],
  [
    ...["48 kHz", "20 dB softer"].flatMap((condition) => {
      const again = byId(condition);
      return [["claps", [...claps, ...inRoom]], ["the rest", kinds.filter((kind) => !CLAPS.includes(kind)).flatMap((kind) => main.get(kind))]].map(([name, list]) =>
        change(`${condition}, ${name}`, list, ({ kind, id }) => again.get(`${kind} ${id}`)),
      );
    }),
    ...["clap, a key rings on", "clap, a voice sings"].map((kind) => change(kind, inRoom, ({ id }) => plain.get(`${kind} ${id}`))),
  ],
);
