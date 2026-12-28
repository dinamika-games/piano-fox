// How fair the judging of the time is, with made-up children: prints the tables of docs/TIMING.md.
//
//     node tools/timing/simulate.mjs [<number of children>]
//
// Each run gives the same numbers. The strikes go through the real rules of the game (`src/judge/`).

import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

const load = async (path) => (await runnerImport(fileURLToPath(new URL(`../../${path}`, import.meta.url)), { configFile: false, logLevel: "error" })).module;
const { Judge } = await load("src/judge/judge.ts");
const { InTime } = await load("src/judge/intime.ts");
const { PLAIN_TIME } = await load("src/judge/timing.ts");
const { Timekeeper } = await load("src/judge/timekeeper.ts");
const { Chance, childAt } = await load("tools/timing/children.ts");

const CHILDREN = Number(process.argv[2] ?? 1000);
const PIANO = 60;

/** A rhythm from the lengths of its notes in beats; a rest is negative. */
function passageOf(lengths, keys = "clap") {
  const notes = [];
  let start = 0;
  for (const length of lengths) {
    if (length > 0) notes.push({ index: notes.length, keys, start, length, notes: [], phrase: 0 });
    start += Math.abs(length);
  }
  return { notes, length: start, beatsPerBar: 4, upbeat: 0 };
}
const QUARTERS = [1, 1, 1, 1, 1, 1, 1, 1];
const BUNS = [2, 2, 2, -2];
const MIXED = [1, 1, 2, 1, 1, 2];
const EIGHTHS = [1, 0.5, 0.5, 1, 1, 0.5, 0.5, 0.5, 0.5, 2];

/** One try. `played` are the lengths which the child has in mind; `drift` makes each beat so much shorter. */
function attempt({ child, chance, lengths, played = lengths, tempo, rule, device = 0, drift = 0, shift = 0, source = "microphone", keys = "clap", linked = 0, change = (strikes) => strikes }) {
  const beat = 60 / tempo;
  const from = 4 * beat;
  let wander = chance.normal();
  const strikes = passageOf(played).notes.map(({ start }) => {
    wander = linked * wander + Math.sqrt(1 - linked ** 2) * chance.normal();
    // Each beat is shorter by the same share, so the way to the note is, too.
    return from + (start * (1 - drift) + shift) * beat + child.habit + child.spread * wander + device;
  });
  const passage = passageOf(lengths, keys === "clap" ? keys : [keys]);
  let ending;
  const judge = new Judge((news) => news.what === "end" && (ending = news.ending));
  judge.begin(new InTime(passage, { tempo, time: rule }), 0);
  for (const seconds of change(strikes)) judge.add({ what: keys, seconds, certainty: 1, source });
  judge.setTime(from + 60);
  return ending;
}

const percent = (count, all = CHILDREN) => `${((100 * count) / all).toFixed((100 * count) / all < 10 ? 1 : 0)}%`;
const ms = (seconds) => `${Math.round(seconds * 1000)}`;
const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];
const table = (title, head, rows) => {
  console.log(`\n### ${title}\n\n| ${head.join(" | ")} |\n|${head.map(() => "---").join("|")}|`);
  for (const row of rows) console.log(`| ${row.join(" | ")} |`);
};
const DEVICE = 0.1;
const STEADINESS = [["steady (one deviation above)", 1], ["average", 0], ["unsteady (one below)", -1], ["any of the class", undefined]];

/** Shares of phrases with a mistake, and with more than one. */
function off(options, before = 0, ruleOf = (keeper) => keeper.rule()) {
  const count = { one: 0, two: 0, notes: 0, all: 0 };
  for (let i = 0; i < CHILDREN; i++) {
    const chance = new Chance(1000 + i);
    const child = childAt(options.tempo, chance, options.steadiness);
    const keeper = new Timekeeper({ wider: options.wider });
    for (let k = 0; k < before; k++) keeper.learn(attempt({ ...options, child, chance, rule: keeper.rule() }));
    const { mistakes, verdicts } = attempt({ ...options, child, chance, rule: ruleOf(keeper, child, options) });
    count.one += mistakes.length > 0;
    count.two += mistakes.length > 1;
    count.notes += mistakes.length;
    count.all += verdicts.length;
  }
  return count;
}
const known = (_, child, { device }) => ({ ...PLAIN_TIME, delay: { ...PLAIN_TIME.delay, claps: child.habit + device } });

{
  const rows = [];
  for (const tempo of [80, 120, 150]) {
    for (const [name, steadiness] of STEADINESS) {
      const options = { tempo, steadiness, lengths: QUARTERS, device: DEVICE };
      const cells = [off(options, 0, () => PLAIN_TIME), off(options), off(options, 3), off(options, 10), off({ ...options, wider: 1.5 }, 10), off(options, 0, known)];
      rows.push([tempo, name, ...cells.map(({ one, two }) => `${percent(one)} (${percent(two)})`)]);
    }
  }
  table("A right rhythm called off: phrases of eight quarters with a mistake (with two or more)", ["Tempo", "Child", "Delay not taken out", "First phrase", "After 3", "After 10", "After 10, widened by half", "Delay known exactly"], rows);
}
{
  const rows = [0, 0.5, 0.8].map((linked) => [linked, ...[80, 120].map((tempo) => percent(off({ tempo, steadiness: 0, lengths: QUARTERS, device: DEVICE, linked }, 10).one))]);
  table("The same after 10 phrases, average child, if each error resembles the last", ["Correlation", "80", "120"], rows);
}
{
  const wrong = [
    ["All right", MIXED, MIXED],
    ["Long and short swapped: 1 1 2 1 1 2 clapped as 2 1 1 1 1 2", MIXED, [2, 1, 1, 1, 1, 2]],
    ["Long note held only 1 beat, all after it too early", MIXED, [1, 1, 1, 1, 1, 2]],
    ["Even claps instead of 1 1 2 1 1 2", MIXED, QUARTERS],
    ["One clap half a beat late, 1 1 1 1 as 1 1½ ½ 1", QUARTERS, [1, 1.5, 0.5, 1, 1, 1, 1, 1]],
    ["Two eighths clapped as quarters, all after them late", EIGHTHS, [1, 1, 1, 1, 1, 0.5, 0.5, 0.5, 0.5, 2]],
    ["Eighths dotted: ½ ½ as ¾ ¼, three times", EIGHTHS, [1, 0.75, 0.25, 1, 1, 0.75, 0.25, 0.75, 0.25, 2]],
    ["Eighths as thirds: ½ ½ as ⅔ ⅓, three times", EIGHTHS, [1, 2 / 3, 1 / 3, 1, 1, 2 / 3, 1 / 3, 2 / 3, 1 / 3, 2]],
    ["Between the beats, all half a beat late", QUARTERS, QUARTERS, { shift: 0.5 }],
  ];
  const rows = wrong.map(([name, lengths, played, more]) => [
    name,
    ...[80, 120].flatMap((tempo) => {
      let [passes, forgiven] = [0, 0];
      for (let i = 0; i < CHILDREN; i++) {
        const chance = new Chance(5000 + i);
        const child = childAt(tempo, chance, 0);
        const keeper = new Timekeeper();
        // It has learned the delay with right phrases before.
        for (let k = 0; k < 5; k++) keeper.learn(attempt({ child, chance, lengths: QUARTERS, tempo, rule: keeper.rule(), device: DEVICE }));
        const { mistakes } = attempt({ child, chance, lengths, played, tempo, rule: keeper.rule(), device: DEVICE, ...more });
        passes += mistakes.length === 0;
        forgiven += mistakes.length === 1 && ["missing", "too many"].includes(mistakes[0].result);
      }
      return [`${percent(passes)} (${percent(forgiven)})`];
    }),
  ]);
  table("A wrong rhythm which passes, average child (in brackets: only one clap missing or too many, which a game may forgive)", ["Played", "80", "120"], rows);
}
{
  const rows = [];
  const kinds = [
    ["eight quarters, clapped", { lengths: QUARTERS, source: "microphone" }, "claps"],
    ["three half notes, clapped", { lengths: BUNS, source: "microphone" }, "claps"],
    ["eight quarters on one key, stops at a mistake", { lengths: QUARTERS, source: "microphone", keys: PIANO }, "piano"],
  ];
  for (const [name, options, way] of kinds) {
    for (const tempo of [80, 120]) {
      const after = [1, 2, 3, 5, 10];
      const errors = after.map(() => []);
      const wrong = after.map(() => 0);
      const reached = [];
      for (let i = 0; i < CHILDREN; i++) {
        const chance = new Chance(9000 + i);
        // The habit is 0 here, so that all is 150 ms.
        const child = { ...childAt(tempo, chance, 0), habit: 0 };
        const keeper = new Timekeeper();
        let when = Infinity;
        for (let k = 1; k <= 30; k++) {
          const ending = attempt({ child, chance, tempo, rule: keeper.rule(), device: 0.15, ...options });
          if (after.includes(k)) wrong[after.indexOf(k)] += ending.mistakes.length > 0;
          keeper.learn(ending);
          if (after.includes(k)) errors[after.indexOf(k)].push(keeper.delayOf(way));
          if (when === Infinity && Math.abs(keeper.delayOf(way) - 0.15) <= 0.03) when = k;
        }
        reached.push(when);
      }
      rows.push([name, tempo, ...after.map((_, j) => `${ms(median(errors[j]))} (${percent(wrong[j])})`), median(reached), [...reached].sort((a, b) => a - b)[Math.floor(0.95 * CHILDREN)]]);
    }
  }
  table("Learning a delay of 150 ms: the median of the estimates after so many tries, in ms (in brackets: tries with a mistake)", ["Tries of", "Tempo", "1", "2", "3", "5", "10", "Within 30 ms after, median", "for 95%"], rows);
}
{
  const rows = [0, 0.02, 0.05, 0.1, 0.2, -0.05, -0.1].map((drift) => {
    const cells = [80, 120].flatMap((tempo) => {
      let told = 0;
      const learned = [];
      for (let i = 0; i < CHILDREN; i++) {
        const chance = new Chance(20000 + i);
        const child = { ...childAt(tempo, chance, 0), habit: 0 };
        const keeper = new Timekeeper();
        for (let k = 0; k < 10; k++) keeper.learn(attempt({ child, chance, tempo, drift, lengths: QUARTERS, rule: keeper.rule(), device: DEVICE }));
        told += attempt({ child, chance, tempo, drift, lengths: QUARTERS, rule: keeper.rule(), device: DEVICE }).mistakes.length > 0;
        learned.push(keeper.delayOf("claps"));
      }
      return [percent(told), ms(median(learned))];
    });
    return [`${Math.abs(drift * 100)}% ${drift < 0 ? "slower" : "faster"}`, ...cells];
  });
  table("A tempo which runs away, eight quarters, average child, true delay 100 ms, after 10 such phrases", ["Drift", "80: told", "delay learned", "120: told", "delay learned"], rows);
}
{
  const rows = [[80, "clap"], [120, "clap"], [80, PIANO], [120, PIANO]].map(([tempo, keys]) => {
    const learned = [];
    for (let i = 0; i < CHILDREN; i++) {
      const chance = new Chance(30000 + i);
      const child = { ...childAt(tempo, chance, 0), habit: 0 };
      const keeper = new Timekeeper();
      for (let k = 0; k < 10; k++) keeper.learn(attempt({ child, chance, tempo, shift: 0.5, lengths: QUARTERS, rule: keeper.rule(), device: 0, keys }));
      learned.push(keeper.delayOf(keys === "clap" ? "claps" : "piano"));
    }
    learned.sort((a, b) => a - b);
    return [keys === "clap" ? "claps" : "one key, stops at a mistake", tempo, ms(learned[Math.floor(0.05 * CHILDREN)]), ms(median(learned)), ms(learned[Math.floor(0.95 * CHILDREN)])];
  });
  table("Ten phrases clapped between the beats, no delay: what is learned, in ms (the start is 60)", ["Played with", "Tempo", "5% below", "Median", "5% above"], rows);
}
{
  const rows = [];
  const without = (at) => (strikes) => strikes.filter((_, i) => i !== at);
  const withOne = (at) => (strikes) => [...strikes, (strikes[at] + strikes[at + 1]) / 2].sort((a, b) => a - b);
  for (const [name, length, tempo, source] of [["quarters", 1, 120, "microphone"], ["eighths", 0.5, 120, "microphone"], ["sixteenths", 0.25, 120, "microphone"], ["sixteenths", 0.25, 120, "screen"]]) {
    for (const spread of [0.01, 0.02, 0.04]) {
      const cells = [undefined, without(3), withOne(3)].map((change) => {
        let sum = 0;
        for (let i = 0; i < CHILDREN; i++) {
          const chance = new Chance(40000 + i);
          const ending = attempt({ child: { habit: 0, spread }, chance, tempo, lengths: Array(16).fill(length), rule: PLAIN_TIME, change, source });
          sum += ending.mistakes.length;
        }
        return (sum / CHILDREN).toFixed(2);
      });
      rows.push([name, source === "screen" ? "taps" : "claps", tempo, ms(spread), ...cells]);
    }
  }
  table("Mistakes told in 16 equal notes, delay known", ["Notes", "As", "Tempo", "Spread in ms", "All right", "The 4th missing", "One too many after the 4th"], rows);
}
{
  const rows = STEADINESS.slice(0, 3).map(([name, steadiness]) => {
    const after = [10, 25, 50];
    const shares = after.map(() => []);
    for (let i = 0; i < Math.min(CHILDREN, 300); i++) {
      const chance = new Chance(50000 + i);
      const child = childAt(80, chance, steadiness);
      const keeper = new Timekeeper();
      for (let k = 1; k <= 50; k++) {
        keeper.learn(attempt({ child, chance, tempo: 80, lengths: QUARTERS, rule: keeper.rule(), device: DEVICE }));
        if (after.includes(k)) shares[after.indexOf(k)].push(keeper.rule().tolerance(0.75));
      }
    }
    return [name, ...shares.map((values) => ms(median(values)))];
  });
  table("The tolerance at 80 beats a minute in ms after so many phrases, median (188 at the start)", ["Child", "10", "25", "50"], rows);
}
