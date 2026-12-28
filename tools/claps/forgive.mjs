// How fair it is to forgive a clap: prints the tables of docs/REPETITION.md.
//
//     node tools/claps/forgive.mjs [<number of children>]
//
// The made-up children of docs/TIMING.md clap, and a made-up microphone errs as often as the real
// one in docs/CLAPS.md. All goes through the real rules (`src/judge/`), and each run gives the same.

import { load } from "../tuning/network.mjs";

const { Judge } = await load("src/judge/judge.ts");
const { InTime } = await load("src/judge/intime.ts");
const { RhythmRepetition } = await load("src/judge/rhythm.ts");
const { Timekeeper } = await load("src/judge/timekeeper.ts");
const { PAUSE } = await load("src/hearing/clapfinder.ts");
const { Chance, childAt } = await load("tools/timing/children.ts");

const CHILDREN = Number(process.argv[2] ?? 1000);
const DEVICE = 0.1;
const TEMPO = 80;
/** After so many right phrases, the delay is known. */
const LEARNED = 5;
const MOST_TRIES = 12;

/**
 * Of so many claps one is missed, and so many false ones come in a minute: while somebody claps, and
 * in the beats without a clap, where the child only counts. The held-out part of docs/CLAPS.md.
 */
const EARS = {
  perfect: { missed: 0, clapping: 0, counting: 0 },
  "nobody talks": { missed: 1 / 100, clapping: 0, counting: 0 },
  "at the goals": { missed: 1 / 50, clapping: 1, counting: 1 },
  "counting, 14 dB softer": { missed: 1 / 60, clapping: 0.7, counting: 2.6 },
  "counting, 8 dB softer": { missed: 1 / 15, clapping: 0.7, counting: 2.6 },
};
/**
 * What `withExpectation` changes, counted with the scenes of scenes.mjs of the part for study: of 872
 * claps with a voice 14 dB softer, 4 instead of 8 were missed where one was expected, 19 elsewhere. While
 * only counting, 5.8 instead of 2.3 false ones a minute came where one was expected, 1.0 elsewhere.
 */
const NOTHING = { missed: 1, wrong: 1 };
const EXPECTATION = { near: { missed: 0.5, wrong: 2.5 }, far: { missed: 2.4, wrong: 0.43 } };

const RHYTHMS = {
  "eight quarters": [1, 1, 1, 1, 1, 1, 1, 1],
  "three half notes": [2, 2, 2, -2],
  "1 1 2 1 1 2": [1, 1, 2, 1, 1, 2],
  "with rests: 1 1 1 – 1 1 1 –": [1, 1, 1, -1, 1, 1, 1, -1],
  "ten with eighths": [1, 0.5, 0.5, 1, 1, 0.5, 0.5, 0.5, 0.5, 2],
  "sixteen quarters": Array(16).fill(1),
};

function passageOf(lengths) {
  const notes = [];
  let start = 0;
  for (const length of lengths) {
    if (length > 0) notes.push({ index: notes.length, keys: "clap", start, length, notes: [], phrase: 0 });
    start += Math.abs(length);
  }
  return { notes, length: start, beatsPerBar: 4, upbeat: 0 };
}

/** What the microphone tells of these claps, all in beats from the first note. */
function heard(claps, passage, beat, tolerance, ear, expecting, chance) {
  const change = (at) => {
    if (expecting === "not") return NOTHING;
    if (passage.notes.some(({ start }) => Math.abs(at - start) * beat <= tolerance)) return EXPECTATION.near;
    return expecting === "near" ? NOTHING : EXPECTATION.far;
  };
  const all = claps.filter(({ seconds, at }) => chance.uniform() >= ear.missed * change(at).missed && Number.isFinite(seconds)).map(({ seconds }) => seconds);
  const step = 0.05;
  for (let at = -0.5; at < passage.length - 0.5; at += step) {
    const isCounting = !passage.notes.some(({ start }) => Math.abs(at - start) <= 0.5);
    const perMinute = isCounting ? ear.counting : ear.clapping;
    if (chance.uniform() < (perMinute / 60) * step * beat * change(at).wrong) all.push(at * beat + DEVICE);
  }
  let last = -Infinity;
  return all.sort((a, b) => a - b).filter((seconds) => {
    if (seconds - last < PAUSE) return false;
    last = seconds;
    return true;
  });
}

/** One try, and its end; `hear` gets all the news. */
function attempt(one, { child, chance, passage, starts, tempo, rule, ear, expecting, hear = () => {} }) {
  let ending;
  const beat = 60 / tempo;
  const judge = new Judge((news) => {
    if (news.what === "play") judge.setQuiet(news.beat.secondsAt(news.passage.length));
    if (news.what === "beat") {
      const claps = starts.map((at) => ({ at, seconds: at * beat + child.habit + chance.normal() * child.spread + DEVICE }));
      for (const seconds of heard(claps, passage, beat, rule.tolerance(beat), ear, expecting, chance)) {
        judge.add({ what: "clap", seconds: news.beat.start + seconds, certainty: 0.9, source: "microphone" });
      }
    }
    hear(news);
    if (news.what === "end") ending = news.ending;
  });
  judge.begin(one, 0);
  judge.setTime(200);
  judge.setTime(400);
  return ending;
}

const isForgivable = ({ mistakes }) => mistakes.length === 1 && ["missing", "too many"].includes(mistakes[0].result);
/** What the game makes of one try after the other, until the phrase is won ("won") or a mistake counts ("mistake"). */
const POLICIES = {
  "nothing forgiven": () => ({ won }) => (won ? "won" : "mistake"),
  "passes with one": () => (ending) => (ending.won || isForgivable(ending) ? "won" : "mistake"),
  "asks once more": () => {
    let isAsked = false;
    return (ending) => {
      if (ending.won) return "won";
      if (isAsked || !isForgivable(ending)) return "mistake";
      isAsked = true;
      return "again";
    };
  },
  "passes with another one": () => {
    let last;
    return (ending) => {
      if (ending.won) return "won";
      if (!isForgivable(ending)) return "mistake";
      const place = `${ending.mistakes[0].result} ${ending.mistakes[0].note?.index}`;
      if (last !== undefined) return place === last ? "mistake" : "won";
      last = place;
      return "again";
    };
  },
};

/** The average child of its number, and what is known of its time after some right phrases of quarters. */
const known = new Map();
function childOf(number) {
  if (!known.has(number)) {
    const chance = new Chance(60000 + number);
    const child = childAt(TEMPO, chance, 0);
    const keeper = new Timekeeper();
    const passage = passageOf(RHYTHMS["eight quarters"]);
    const starts = passage.notes.map(({ start }) => start);
    for (let k = 0; k < LEARNED; k++) {
      const rule = keeper.rule();
      keeper.learn(attempt(new InTime(passage, { tempo: TEMPO, time: rule }), { child, chance, passage, starts, tempo: TEMPO, rule, ear: EARS.perfect, expecting: "not" }));
    }
    known.set(number, { child, rule: keeper.rule() });
  }
  return known.get(number);
}

/** How it goes for many children: which part has a mistake counted before the phrase is won, and the tries. */
function outcome({ rhythm, clap, ear, policy, expecting = "not" }) {
  const lengths = RHYTHMS[rhythm];
  const passage = passageOf(lengths);
  let [mistakes, tries] = [0, 0];
  for (let i = 0; i < CHILDREN; i++) {
    const chance = new Chance(70000 + i);
    const { child, rule } = childOf(i);
    const own = passage.notes.map(({ start }) => start);
    const common = { child, rule, chance, passage, tempo: TEMPO, ear: EARS[ear], expecting };
    const decide = POLICIES[policy]?.();
    const repetition = new RhythmRepetition([{ passage, tempo: TEMPO }]);
    for (let k = 1; k <= MOST_TRIES; k++) {
      const starts = clap?.(own, chance) ?? own;
      let result = "again";
      if (decide !== undefined) {
        result = decide(attempt(new InTime(passage, { tempo: TEMPO, time: rule }), { ...common, starts }));
      } else {
        if (repetition.step.do === "offer") repetition.goOn();
        const next = repetition.newTry(rule);
        attempt(next, { ...common, starts, hear: (news) => repetition.hear(news) });
        if (repetition.step.do === "done") result = "won";
        else if (repetition.state.mistakes > 0) result = "mistake";
      }
      tries++;
      if (result === "mistake") mistakes++;
      if (result !== "again") break;
    }
  }
  return { mistakes: mistakes / CHILDREN, tries: tries / CHILDREN };
}

const percent = (share) => `${(100 * share).toFixed(100 * share < 9.95 ? 1 : 0)}%`;
function table(title, head, rows) {
  console.log(`\n### ${title}\n\n| ${head.join(" | ")} |\n|${head.map(() => "---").join("|")}|`);
  for (const row of rows) console.log(`| ${row.join(" | ")} |`);
}
const NAMES = [...Object.keys(POLICIES), "asks again"];
const of = (options) => NAMES.map((policy) => outcome({ ...options, policy }));

table(
  "A right phrase of eight: a mistake is counted (tries on average until it is won or counted)",
  ["The microphone", ...NAMES],
  Object.keys(EARS).map((ear) => [ear, ...of({ rhythm: "eight quarters", ear }).map(({ mistakes, tries }) => `${percent(mistakes)} (${tries.toFixed(2)})`)]),
);
table(
  "Other right phrases, counting 14 dB softer: a mistake is counted",
  ["Rhythm", ...NAMES],
  Object.keys(RHYTHMS).map((rhythm) => [rhythm, ...of({ rhythm, ear: "counting, 14 dB softer" }).map(({ mistakes }) => percent(mistakes))]),
);

const RESTS = "with rests: 1 1 1 – 1 1 1 –";
const WRONG = [
  ["Claps in the first rest, each time", RESTS, (own) => [...own, 3]],
  ["Claps in both rests, each time", RESTS, (own) => [...own, 3, 7]],
  ["Claps in the first rest, every second time", RESTS, (own, chance) => (chance.uniform() < 0.5 ? [...own, 3] : own)],
  ["Leaves out the third clap, each time", "eight quarters", (own) => own.toSpliced(2, 1)],
  ["Leaves out the second of three, each time", "three half notes", (own) => own.toSpliced(1, 1)],
  ["Claps a half note as two quarters, each time", "1 1 2 1 1 2", (own) => [...own, 3]],
  ["Claps even quarters", "1 1 2 1 1 2", () => [0, 1, 2, 3, 4, 5, 6, 7]],
  ["Swaps long and short", "1 1 2 1 1 2", () => [0, 2, 3, 4, 5, 6]],
  ["Leaves out any one clap, each time another", "eight quarters", (own, chance) => own.toSpliced(Math.floor(chance.uniform() * own.length), 1)],
  ["Leaves out any one clap, every second time", "eight quarters", (own, chance) => (chance.uniform() < 0.5 ? own.toSpliced(Math.floor(chance.uniform() * own.length), 1) : own)],
];
table(
  "A wrong phrase is won before a mistake is counted, counting 14 dB softer",
  ["What the child does", ...NAMES],
  WRONG.map(([name, rhythm, clap]) => [name, ...of({ rhythm, clap, ear: "counting, 14 dB softer" }).map(({ mistakes }) => percent(1 - mistakes))]),
);

const both = (options) => ["not", "near", "all"].map((expecting) => outcome({ ...options, policy: "asks again", expecting }));
table(
  "With the knowledge of when a clap is expected (`clapexpectation.ts`)",
  ["", "Without it", "Only less near a clap", "Also more elsewhere"],
  [
    ...["eight quarters", RESTS].flatMap((rhythm) =>
      ["counting, 14 dB softer", "counting, 8 dB softer"].map((ear) => [`Right, ${rhythm}, ${ear}: a mistake is counted (tries)`, ...both({ rhythm, ear }).map(({ mistakes, tries }) => `${percent(mistakes)} (${tries.toFixed(2)})`)]),
    ),
    ...WRONG.slice(0, 6).flatMap(([name, rhythm, clap]) =>
      ["counting, 14 dB softer", "counting, 8 dB softer"].map((ear) => [`Wrong, ${ear}: ${name[0].toLowerCase()}${name.slice(1)}: is won`, ...both({ rhythm, clap, ear }).map(({ mistakes }) => percent(1 - mistakes))]),
    ),
  ],
);
