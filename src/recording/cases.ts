// How many cases are needed to show that a goal of DESIGN.md, section 9, is met. A handful of
// tones without an error says little: 0 of 100 may still be 1 in 27.
//
// "Shown" means that even the upper end of the 95% interval is below the goal, as in
// docs/DECISION.md.

/** The normal distribution has 95% within so many standard deviations. */
const Z = 1.96;

/** The upper end of the interval of Wilson (1927) for a share: how large the true one may be. */
export function highestShare(errors: number, cases: number): number {
  if (cases === 0) return 1;
  const share = errors / cases;
  const z2 = (Z * Z) / cases;
  return (share + z2 / 2 + Z * Math.sqrt((share * (1 - share)) / cases + z2 / (4 * cases))) / (1 + z2);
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
export function highestMean(count: number): number {
  let low = 0;
  let high = 10 * (count + 4);
  while (high - low > 1e-9) {
    const mean = (low + high) / 2;
    if (chanceOfAtMost(count, mean) > 0.025) low = mean;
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
