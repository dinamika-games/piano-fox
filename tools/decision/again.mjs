// What to do when we are not sure: how many tries a phrase takes in several ways, and how often a wrong tone slips
// through. Prints the last tables of docs/REPETITION.md, "When we are not sure":
//
//     node tools/decision/again.mjs [<number of children>]     # 1000 take some minutes
//
// Made-up children play in time, and a made-up microphone hears each tone as often right, wrong or not clear as doubts.mjs
// has counted. "Ours" goes through the real rules (`src/judge/`). Each run gives the same.

import { load } from "../tuning/network.mjs";

const { InTime } = await load("src/judge/intime.ts");
const { Judge } = await load("src/judge/judge.ts");
const { passageOf } = await load("src/judge/passage.ts");
const { Repetition } = await load("src/judge/repetition.ts");
const { PLAIN_TIME } = await load("src/judge/timing.ts");
const { randomNumbers } = await load("test/sounds.ts");

const CHILDREN = Number(process.argv[2] ?? 1000);
const TEMPO = 80;
const BEAT = 60 / TEMPO;
// The table for two hands takes so many tries that a fifth of them has to do.
/** Whoever has not won until then, and has no mistake counted, never does. */
const MOST_TRIES = 40;

/**
 * In percent, what the microphone makes of a tone, the right one or another one, held out, from doubts.mjs. The rest
 * is "nothing".
 */
const EARS = {
  "nobody talks": {
    right: { right: 91.6, unclear: 1.2, octave: 0.2 },
    other: { right: 0.5, wrong: 59.5, unclear: 1.2, octave: 8.8, "other key": 22.9 },
  },
  "nobody talks, not the softest": {
    right: { right: 97.2, unclear: 1.2, octave: 0.2 },
    other: { right: 0.5, wrong: 65.8, unclear: 1.2, octave: 9.5, "other key": 21.7 },
  },
  "nobody talks, only the softest": {
    right: { right: 59.2, unclear: 1.2, octave: 0.3 },
    other: { right: 0.3, wrong: 23.7, unclear: 1.2, octave: 5.1, "other key": 30.3 },
  },
  "somebody talks": {
    right: { right: 89.7, wrong: 2.5, unclear: 1.8, "other key": 1.6, talking: 4.1 },
    other: { right: 5.3, wrong: 51.9, unclear: 1.8, octave: 3.1, "other key": 16.3, talking: 21.3 },
  },
};
/** The same for two hands. */
const HANDS = {
  right: { right: 52.4, "some keys": 43.3, unclear: 0.4, octave: 0.1, "other key": 0.6 },
  missing: { right: 0.4, "some keys": 94.3, unclear: 0.4, "other key": 1.6 },
};
/** Of two keys, the upper one is missed so often, if any: its tone hides among the partials of the lower one. Counted with the chords of worlds 4 and 5. */
const UPPER_MISSED = 0.75;

function draw(shares, random) {
  let left = 100 * random();
  for (const [result, share] of Object.entries(shares)) if ((left -= share) < 0) return result;
  return "nothing";
}

/** What is told of one strike: keys with a certainty, or something unclear. */
function heard(result, [key, ...others], seconds, random) {
  const strike = (what, certainty) => ({ played: { what, seconds, certainty, source: "microphone" } });
  switch (result) {
    case "right": return [key, ...others].map((one) => strike(one, 0.99));
    case "wrong": return [strike(key + 1, 0.95)];
    case "other key": return [strike(key + 1, 0.6)];
    case "octave": return [strike(key + 12, 0.95)];
    case "some keys": return [strike(random() < UPPER_MISSED ? others[0] : key, 0.99)];
    case "unclear": return [{ unclear: seconds }];
    case "talking": return [-0.15, 0, 0.15].map((later) => ({ unclear: seconds + later }));
    default: return [];
  }
}

/** One try, and its end. `does` tells for each note what the child plays: "right", "other" or undefined. */
function attempt(one, { ear, does, random, noise = 0, hear = () => {} }) {
  let ending;
  const add = (sound) => (sound.played ? judge.add(sound.played) : judge.addUnclear(sound.unclear));
  const judge = new Judge((news) => {
    if (news.what === "play") judge.setQuiet(news.beat.secondsAt(news.passage.length));
    if (news.what === "beat" && news.countIn > 0) {
      const { notes, length } = passage;
      for (const note of notes) {
        const plays = does(note);
        const at = news.beat.secondsAt(note.start);
        // Of a chord, only the keys of one hand: that is all there is to hear.
        if (plays === "upper" || plays === "lower") {
          const result = draw(ear.missing, random);
          const [upper, lower] = [Math.max(...note.keys), Math.min(...note.keys)];
          heard(result === "some keys" ? "right" : result, result === "some keys" ? [plays === "upper" ? upper : lower] : note.keys, at, random).forEach(add);
        } else if (plays !== undefined) heard(draw(ear[plays], random), note.keys, at, random).forEach(add);
      }
      for (let at = 0; at < length * BEAT; at += 0.05) if (random() < (noise / 60) * 0.05) judge.addUnclear(news.beat.start + at);
    }
    // Without the beat, the child finds each note, and we ask until we hear it.
    if (news.what === "ask" && one.kind === "waiting") heard("right", news.note.keys, now + 0.5).forEach(add);
    hear(news);
    if (news.what === "end") ending = news.ending;
  });
  const { passage } = one;
  let now = 0;
  judge.begin(one, 0);
  for (; ending === undefined; now += 0.25) judge.setTime(now);
  return ending;
}

const AGAINST = ["octave", "other key"];
/** What the game makes of one try after the other: "won", "mistake", or "again". */
const POLICIES = {
  "the phrase again": () => ({ won, mistakes }) => (won ? "won" : mistakes.length > 0 ? "mistake" : "again"),
  // NOTE: All tones which were not clear are asked for alone, and we assume that the child then finds them.
  "only this tone": () => ({ mistakes }) => (mistakes.length > 0 ? "mistake" : "won"),
  "only this tone, if nothing tells against it": () => ({ mistakes, verdicts }) =>
    mistakes.length > 0 ? "mistake" : verdicts.some(({ doubt }) => AGAINST.includes(doubt?.why)) ? "again" : "won",
  "each tone once": () => {
    const clear = new Set();
    return ({ mistakes, verdicts }) => {
      if (mistakes.length > 0) return "mistake";
      for (const { result, note } of verdicts) if (result === "right") clear.add(note.start);
      return verdicts.every(({ note }) => clear.has(note.start)) ? "won" : "again";
    };
  },
};
const NAMES = [...Object.keys(POLICIES), "ours"];

/** Eight tones, or eight times two keys, one a beat. */
function songOf(isChord) {
  const right = [60, 62, 64, 65, 67, 65, 64, 62];
  const notes = right.flatMap((key, start) => [key, ...(isChord ? [key - 12] : [])].map((one) => ({ key: one, start, length: 1, hand: "right", places: [] })));
  return { beatsPerBar: 4, phrases: [{ notes, length: 8, upbeat: 0, tempo: { slow: TEMPO, song: TEMPO } }] };
}

/** How it goes for many children, until the phrase is won or a mistake is counted. */
function outcome({ ear, policy, child = () => () => "right", isChord = false, noise = 0, children = CHILDREN }) {
  const song = songOf(isChord);
  const passage = passageOf(song, song.phrases);
  const all = { won: 0, mistake: 0, tries: 0, offers: 0 };
  for (let i = 0; i < children; i++) {
    const random = randomNumbers(9000 + i);
    const decide = POLICIES[policy]?.();
    const repetition = new Repetition(song);
    let result = "again";
    for (let k = 0; k < MOST_TRIES && result === "again"; k++) {
      const common = { ear, random, noise, does: child(k, random) };
      all.tries++;
      if (decide !== undefined) {
        const goesOn = policy !== "the phrase again";
        const stopsAt = (verdict) => verdict.result !== "right" && !(goesOn && verdict.result === "not sure");
        result = decide(attempt(new InTime(passage, { tempo: TEMPO, stopsAt }), common));
        continue;
      }
      const hear = (news) => repetition.hear(news);
      do {
        if (repetition.step.do === "offer") {
          all.offers++;
          repetition.choose("again");
        }
        const { step } = repetition;
        const next = repetition.newTry(PLAIN_TIME);
        attempt(next, { ...common, hear });
        if (step.do === "play") break;
      } while (true);
      if (repetition.step.do === "done") result = "won";
      else if (repetition.state.mistakes > 0) result = "mistake";
    }
    if (result !== "again") all[result]++;
  }
  return Object.fromEntries(Object.entries(all).map(([name, count]) => [name, count / children]));
}

const percent = (share) => (share === 0 ? "0" : `${(100 * share).toFixed(100 * share < 9.95 ? 1 : 0)}%`);
function table(title, head, rows) {
  console.log(`\n### ${title}\n\n| ${head.join(" | ")} |\n|${head.map(() => "---|").join("")}`);
  for (const row of rows) console.log(`| ${row.join(" | ")} |`);
}

table(
  "A right phrase of eight tones: a mistake is counted before it is won, and in brackets the tries until either",
  ["The tones", ...NAMES],
  Object.entries(EARS).map(([name, ear]) => [name, ...NAMES.map((policy) => outcome({ ear, policy })).map(({ mistake, tries }) => `${percent(mistake)} (${tries.toFixed(2)})`)]),
);

const CHILDREN_WHO_ERR = {
  "Plays the third tone wrong, each time": () => ({ index }) => (index === 2 ? "other" : "right"),
  "Plays it wrong only the first time": (k) => ({ index }) => (index === 2 && k === 0 ? "other" : "right"),
  "Plays it wrong every second time": (_, random) => {
    const errs = random() < 0.5;
    return ({ index }) => (index === 2 && errs ? "other" : "right");
  },
  "Plays some tone wrong, each time another": (_, random) => {
    const at = Math.floor(8 * random());
    return ({ index }) => (index === at ? "other" : "right");
  },
  "Leaves the third tone out, each time": () => ({ index }) => (index === 2 ? undefined : "right"),
  "Leaves some tone out, each time another": (_, random) => {
    const at = Math.floor(8 * random());
    return ({ index }) => (index === at ? undefined : "right");
  },
};
const ear = EARS["nobody talks, not the softest"];
const wrong = (options) => Object.entries(CHILDREN_WHO_ERR).map(([name, child]) => [name, ...NAMES.map((policy) => percent(outcome({ ear, policy, child, ...options }).won))]);
table("A wrong phrase: it is won before a mistake is counted", ["What the child does", ...NAMES], wrong({}));
table("The same, while something unclear sounds 27 times a minute", ["What the child does", ...NAMES], wrong({ noise: 27 }));

const oneOf = (random) => (random() < 0.5 ? "upper" : "lower");
const chords = {
  "All right": undefined,
  "Leaves the left hand out at the third note, each time": () => ({ index }) => (index === 2 ? "upper" : "right"),
  "Leaves one hand out at the third note, now this one, now that one": (_, random) => ({ index }) => (index === 2 ? oneOf(random) : "right"),
  "Leaves one hand out somewhere, each time at another note": (_, random) => {
    const at = Math.floor(8 * random());
    return ({ index }) => (index === at ? oneOf(random) : "right");
  },
  "Leaves one hand out at every second note": (_, random) => ({ index }) => (index % 2 === 1 ? oneOf(random) : "right"),
  "Plays only the right hand": () => () => "upper",
  "Plays one hand in one try, the other one in the next": (k) => () => (k % 2 === 0 ? "upper" : "lower"),
  "Plays either hand at each note, never both": (_, random) => () => oneOf(random),
};
table(
  "Eight times two keys: it is won before a mistake is counted, and in brackets the tries until either, 40 at most",
  ["What the child does", ...NAMES],
  Object.entries(chords).map(([name, child]) => [name, ...NAMES.map((policy) => outcome({ ear: HANDS, policy, child, isChord: true, children: CHILDREN / 5 })).map(({ won, tries }) => `${percent(won)} (${tries.toFixed(1)})`)]),
);
