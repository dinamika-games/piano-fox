// How long a phrase takes, by how often a child errs: prints the table of docs/REPETITION.md, "A mistake while the help is taken away":
//
//     node tools/decision/help.mjs [<number of children>]     # 300 take about a minute
//
// Made-up children play one phrase through the real rules (`src/judge/repetition.ts`) until it is won. They do not learn, but for
// the last two kinds. Each run gives the same.

import { readFileSync } from "node:fs";
import { file, load } from "../tuning/network.mjs";

const { Repetition } = await load("src/judge/repetition.ts");
const { PLAIN_TIME } = await load("src/judge/timing.ts");
const { readSong } = await load("src/music/song.ts");
const { randomNumbers } = await load("test/sounds.ts");

const CHILDREN = Number(process.argv[2] ?? 300);
/** Whoever has not won until then is only counted. */
const MOST_TRIES = 1000;
/** In seconds: to look for the missed note, and until the next try begins. */
const SEARCH = 5;
const BETWEEN = 1.2;

/** A phrase of four bars. */
const song = readSong("song", readFileSync(file("songs/1-06-haenschen-klein.abc"), "utf8"));
const COUNT = new Repetition(song).step.passage.notes.length;

/** How often the whole phrase goes wrong, by the step and by what the child has seen before. */
const KINDS = {
  ...Object.fromEntries([10, 25, 50, 75].map((percent) => [`errs in ${percent} of 100 tries, with or without help`, () => percent / 100])),
  "errs in 75, and with each help a third less often": (step) => 0.75 * 0.67 ** HELP.indexOf(step.stage),
  "errs in 90, but slower only in 10": (step) => (step.stage === "as written" ? 0.9 : 0.1),
  "errs in 95, but slower only in 10; learns only with the keys": (step, { withKeys }) => (step.stage === "as written" ? 0.95 * 0.8 ** withKeys : 0.1),
  "errs in 90, but with the keys only in 10; learns only there": (step, { withKeys }) => (step.showKeys ? 0.1 : 0.9 * 0.8 ** withKeys),
};
const HELP = ["as written", "slower", "slowest", "halves", "keys shown", "fox first"];

function play(errs, random) {
  const repetition = new Repetition(song);
  const seen = { tries: 0, withKeys: 0, offers: 0, seconds: 0 };
  while (repetition.step.phrase === 0 && seen.tries < MOST_TRIES) {
    const { step } = repetition;
    if (step.do === "offer") {
      seen.offers++;
      repetition.choose("again");
      continue;
    }
    const { notes, length, beatsPerBar } = step.passage;
    const share = step.do === "play" ? 1 - (1 - errs(step, seen)) ** (1 / COUNT) : 0;
    const missed = notes.findIndex(() => random() < share);
    const verdicts = notes.slice(0, missed < 0 ? undefined : missed + 1).map((note, i) => ({ result: i === missed ? "wrong" : "right", note, played: [], seconds: note.start }));
    repetition.newTry(PLAIN_TIME);
    for (const verdict of verdicts) repetition.hear({ what: "verdict", verdict });
    repetition.hear({ what: "end", ending: { won: missed < 0, verdicts, mistakes: missed < 0 ? [] : verdicts.slice(-1), open: notes.slice(missed < 0 ? notes.length : missed), played: [], until: 0 } });
    if (step.do === "notes") seen.seconds += SEARCH;
    if (step.do !== "play") continue;
    seen.tries++;
    if (step.showKeys) seen.withKeys++;
    const beats = beatsPerBar + (missed < 0 ? length : notes[missed].start + 1) + (step.foxFirst ? beatsPerBar + length : 0);
    seen.seconds += BETWEEN + (beats * 60) / step.tempo;
  }
  return seen;
}

const at = (all, share) => all.sort((a, b) => a - b)[Math.round(share * (all.length - 1))];
const minutes = (seconds) => (seconds / 60).toFixed(1);

console.log(`${CHILDREN} children, a phrase of ${COUNT} notes. In the middle, and in brackets for 19 of 20:\n`);
console.log(`| The child | Tries | Minutes | Offers | Tries with the keys | Not won after ${MOST_TRIES} tries |\n|---|---|---|---|---|---|`);
for (const [name, errs] of Object.entries(KINDS)) {
  const random = randomNumbers(1);
  const all = Array.from({ length: CHILDREN }, () => play(errs, random));
  const both = (what, tell = String) => `${tell(at(all.map(what), 0.5))} (${tell(at(all.map(what), 0.95))})`;
  const never = all.filter(({ tries }) => tries >= MOST_TRIES).length;
  console.log(`| ${name} | ${both(({ tries }) => tries)} | ${both(({ seconds }) => seconds, minutes)} | ${both(({ offers }) => offers)} | ${both(({ withKeys }) => withKeys)} | ${never} |`);
}
