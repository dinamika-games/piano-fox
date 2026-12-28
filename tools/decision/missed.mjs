// What to do without a beat when another key was heard which is one of the next notes: did we miss a tone, or was it a mistake?
// Prints the tables of docs/REPETITION.md, "A tone which we missed":
//
//     node tools/decision/missed.mjs [<number of phrases>]     # 4000 take about a minute
//
// Made-up children play the phrases of "Stepping stones", and a made-up microphone hears each tone as often right, not clear
// or not at all as doubts.mjs has counted. All goes through the real rules; only the excuse differs. Each run gives the same.

import { load } from "../tuning/network.mjs";

const { DrawnNotes } = await load("src/judge/drawnnotes.ts");
const { Judge } = await load("src/judge/judge.ts");
const { Waiting } = await load("src/judge/waiting.ts");
const { Whereabouts } = await load("src/judge/whereabouts.ts");
const { randomNumbers } = await load("test/sounds.ts");

const PHRASES = Number(process.argv[2] ?? 4000);
const TONES = [60, 62, 64, 65, 67];
/** In seconds: the microphone tells of a strike so late, and nobody plays on after this time without an end. */
const LATE = 0.35;
const LONGEST = 60;
const STEP = 0.05;

/** In percent, held out, while nobody talks, from doubts.mjs; the rest is "nothing". */
const EARS = {
  "all tones": { right: { clear: 91.6, unclear: 1.4 }, other: { clear: 59.5, unclear: 10, unsure: 23.4 } },
  "not the softest": { right: { clear: 97.2, unclear: 1.4 }, other: { clear: 65.8, unclear: 10.7, unsure: 22.2 } },
  "a soft child": { right: { clear: 59.2, unclear: 1.5 }, other: { clear: 23.7, unclear: 6.3, unsure: 30.6 } },
};

/** When another key was clearly heard: whether it is excused. */
const POLICIES = {
  "always a mistake": class {
    ask() {}
    addUnclear() {}
    setRight() {}
    isFurtherOn() {
      return false;
    }
  },
  "the next note, once": class {
    constructor(notes) {
      this.notes = notes;
    }
    ask() {
      this.isUsed = false;
    }
    addUnclear() {}
    setRight() {}
    isFurtherOn(index, keys) {
      const fits = !this.isUsed && this.notes[index + 1]?.keys.some((key) => keys.includes(key)) === true;
      this.isUsed ||= fits;
      return fits;
    }
  },
  "any later note": class {
    constructor(notes) {
      this.notes = notes;
    }
    ask() {}
    addUnclear() {}
    setRight() {}
    isFurtherOn(index, keys) {
      return this.notes.slice(index + 1).some((note) => note.keys.some((key) => keys.includes(key)));
    }
  },
  ours: Whereabouts,
};

const white = (key, steps) => TONES[TONES.indexOf(key) + steps];
/** What a child who looks plays wrong at a note, `again` for how often it was wrong there already; `undefined`: nothing. */
const MISTAKES = {
  "the neighbouring key": (key, _, random) => white(key, random() < 0.5 ? -1 : 1) ?? white(key, 1) ?? white(key, -1),
  "leaves the note out and plays the next one": (_, next) => next,
  "some other key of the five": (key, _, random) => TONES.filter((one) => one !== key)[Math.floor(4 * random())],
};

function draw(shares, random) {
  let left = 100 * random();
  for (const [what, share] of Object.entries(shares)) if ((left -= share) < 0) return what;
  return "nothing";
}

/**
 * One phrase. `goesOn`: the child plays fluently and never looks, but in the end it looks. Otherwise it looks: it plays the
 * asked note, and after 2 s without an answer once more. `errs`: at one note, so many times, with this key.
 */
function phrase(seed, { ear, Policy, goesOn = false, errs, times = 1 }) {
  const random = randomNumbers(seed);
  const { passage } = new DrawnNotes({ tones: TONES, random }).step;
  const { notes } = passage;
  const wrongAt = errs === undefined ? -1 : Math.floor(random() * (notes.length - 1));
  const wrongKeys = new Map();
  const told = { falsely: 0, strikes: 0, right: 0, wrongs: 0, clearWrongs: 0, truly: 0, isOver: false, isWon: false };
  let asked = 0;
  let next = 0;
  let playAt = 1;
  let isLooking = !goesOn;
  let coming = [];
  const judge = new Judge((news) => {
    if (news.what === "ask") {
      if (news.note.index !== asked || news.note.index === 0) playAt = Math.max(playAt, isLooking ? now + 0.6 : 0);
      asked = news.note.index;
    }
    if (news.what === "verdict" && isLooking && news.verdict.result !== "right") playAt = now + 0.8;
    if (news.what === "verdict" && news.verdict.result === "wrong") {
      if (wrongKeys.has(news.verdict.seconds)) told.truly++;
      else told.falsely++;
    }
    if (news.what === "end") Object.assign(told, { isOver: true, isWon: news.ending.won });
  });
  let now = 0;
  const one = new Waiting(passage);
  one.whereabouts = new Policy(notes);
  judge.begin(one, 0);
  for (; !told.isOver && now < LONGEST; now += STEP) {
    if (now >= playAt) {
      const at = isLooking ? asked : next;
      const isWrong = at === wrongAt && told.wrongs < times;
      // Whoever errs notices it, and plays the right one before going on.
      if (!isWrong) next++;
      const key = isWrong ? MISTAKES[errs](notes[at].keys[0], notes[at + 1].keys[0], random) : notes[at].keys[0];
      const isReallyWrong = key !== notes[at].keys[0];
      if (isWrong) told.wrongs++;
      told.strikes++;
      const what = draw(ear[isReallyWrong ? "other" : "right"], random);
      if (isReallyWrong) wrongKeys.set(now, key);
      if (isReallyWrong && what === "clear") told.clearWrongs++;
      if (what !== "nothing") coming.push({ seconds: now, ...(what === "unclear" ? {} : { played: { what: key, seconds: now, certainty: what === "clear" ? 0.97 : 0.6, source: "microphone" } }) });
      playAt = now + (isLooking ? 2 : 1.2);
      // After the last note, it looks why the fox is still there.
      if (!isLooking && next === notes.length) isLooking = true;
    }
    for (const { seconds, played } of coming.filter((sound) => sound.seconds <= now - LATE)) played === undefined ? judge.addUnclear(seconds) : judge.add(played);
    coming = coming.filter((sound) => sound.seconds > now - LATE);
    judge.setTime(now, now - LATE);
  }
  return told;
}

const percent = (part, all) => `${((100 * part) / all).toFixed(part > 0 && part / all < 0.0995 ? 1 : 0)}%`;
const table = (title, columns, rows) => console.log(`\n**${title}**\n\n| | ${columns.join(" | ")} |\n|---|${columns.map(() => "---|").join("")}\n${rows.map((row) => `| ${row.join(" | ")} |`).join("\n")}`);
const names = Object.keys(POLICIES);
const run = (options) => Array.from({ length: PHRASES }, (_, i) => phrase(7000 + i, options));
const share = (all, test) => percent(all.filter(test).length, all.length);

table(
  "A child who plays all right: phrases in which a right tone is called wrong",
  names,
  Object.entries(EARS).flatMap(([name, ear]) =>
    [false, true].map((goesOn) => [`${name}; ${goesOn ? "plays on" : "looks"}`, ...names.map((policy) => share(run({ ear, Policy: POLICIES[policy], goesOn }), ({ falsely }) => falsely > 0))]),
  ),
);
table(
  "A child who plays on, with one wrong tone, which it corrects: phrases in which a right tone is called wrong",
  names,
  Object.entries(EARS).map(([name, ear]) => [name, ...names.map((policy) => share(run({ ear, Policy: POLICIES[policy], goesOn: true, errs: "the neighbouring key" }), ({ falsely }) => falsely > 0))]),
);
table(
  "A child who looks and plays one tone wrong, once: it is told so, if we heard the wrong key clearly",
  names,
  Object.keys(MISTAKES).map((errs) => [errs, ...names.map((policy) => {
    const all = run({ ear: EARS["not the softest"], Policy: POLICIES[policy], errs }).filter(({ clearWrongs }) => clearWrongs > 0);
    return share(all, ({ truly }) => truly > 0);
  })]),
);
table(
  "The same mistake at the same note until it is told, three times at most: it is told, if we heard the wrong key clearly twice or more",
  names,
  Object.keys(MISTAKES).map((errs) => [errs, ...names.map((policy) => {
    const all = run({ ear: EARS["not the softest"], Policy: POLICIES[policy], errs, times: 3 }).filter(({ clearWrongs }) => clearWrongs >= 2);
    return share(all, ({ truly }) => truly > 0);
  })]),
);
table(
  "One wrong tone, once: the phrase is won all the same",
  names,
  Object.keys(MISTAKES).map((errs) => [errs, ...names.map((policy) => share(run({ ear: EARS["not the softest"], Policy: POLICIES[policy], errs }), ({ isWon }) => isWon))]),
);
