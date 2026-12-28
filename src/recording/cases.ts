// How many cases are needed to show that a goal of DESIGN.md, section 9, is met. A handful of
// tones without an error says little: 0 of 100 may still be 1 in 27.
//
// "Shown" means that even the upper end of the 95% interval is below the goal, as in
// docs/DECISION.md.

/** The normal distribution has 95% within so many standard deviations. */
const Z = 1.96;

/** The upper end of the interval of Wilson (1927) for a share: how large the true one may be. */
export const highestShare = (errors: number, cases: number) => endOfShare(errors, cases, 1);

/** The lower end: how small the true share may be. Above the goal, the goal is missed. */
export const lowestShare = (errors: number, cases: number) => endOfShare(errors, cases, -1);

function endOfShare(errors: number, cases: number, side: 1 | -1): number {
  if (cases === 0) return side === 1 ? 1 : 0;
  const share = errors / cases;
  const z2 = (Z * Z) / cases;
  const end = (share + z2 / 2 + side * Z * Math.sqrt((share * (1 - share)) / cases + z2 / (4 * cases))) / (1 + z2);
  return Math.min(1, Math.max(0, end));
}

/** The fewest cases, with so many errors among them, which show that the share is below `goal`. */
export function casesNeeded(goal: number, errors = 0): number {
  let cases = errors + 1;
  while (highestShare(errors, cases) >= goal) cases++;
  return cases;
}

/**
 * How many events there may be on average where `count` were seen: the upper end of the 95%
 * interval of Garwood (1936) for the Poisson distribution. Divided by the goal for each minute,
 * it is how many minutes one has to listen.
 */
export const highestMean = (count: number) => meanWhere(count, 0.025);

/** The lower end: how few there may be on average. */
export const lowestMean = (count: number) => (count === 0 ? 0 : meanWhere(count - 1, 0.975));

/** With this mean, at most `count` events come with this chance. */
function meanWhere(count: number, chance: number): number {
  let low = 0;
  let high = 10 * (count + 4);
  while (high - low > 1e-9) {
    const mean = (low + high) / 2;
    if (chanceOfAtMost(count, mean) > chance) low = mean;
    else high = mean;
  }
  return high;
}

function chanceOfAtMost(count: number, mean: number): number {
  let term = Math.exp(-mean);
  let sum = term;
  for (let k = 1; k <= count; k++) sum += term *= mean / k;
  return sum;
}
