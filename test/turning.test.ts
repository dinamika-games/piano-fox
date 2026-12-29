import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Holding, HOLDS, rollOf, type Tilt, turnOf } from "../src/turning.ts";

/** As on the music stand, leaning back a little. */
const UPRIGHT: Tilt = { beta: 72, gamma: 0 };
/** The upper side of the phone points to the left. */
const LEFT: Tilt = { beta: 0, gamma: -72 };
const RIGHT: Tilt = { beta: 0, gamma: 72 };
const HEAD_DOWN: Tilt = { beta: -72, gamma: 0 };

describe("how the phone is held", () => {
  it("is told from the direction of the earth", () => {
    expect(rollOf(UPRIGHT)).toBeCloseTo(0);
    expect(rollOf(LEFT)).toBeCloseTo(90);
    expect(rollOf(HEAD_DOWN)).toBeCloseTo(180);
    expect(rollOf(RIGHT)).toBeCloseTo(270);
    // As in the examples of the standard: beta 0 and gamma 90, "the top of the screen pointing to their right".
    expect(rollOf({ beta: 0, gamma: 90 })).toBeCloseTo(270);
  });

  it("is the same if the phone leans beyond the vertical, where both angles jump", () => {
    expect(rollOf({ beta: 100, gamma: 0 })).toBeCloseTo(0);
    expect(rollOf({ beta: 180, gamma: 80 })).toBeCloseTo(90);
  });

  it("is not told by a phone which lies flat, or has no sensor", () => {
    expect(rollOf({ beta: 10, gamma: -15 })).toBeUndefined();
    expect(rollOf({ beta: null, gamma: null })).toBeUndefined();
  });

  it("counts only once it is held so for a while, also if nothing more is told", () => {
    const holding = new Holding();
    expect(holding.feel(LEFT, 10)).toBeCloseTo(HOLDS);
    expect(holding.quarter).toBeUndefined();
    holding.settle(10 + HOLDS);
    expect(holding.quarter).toBe(90);
  });

  it("stays when the phone is only moved for a moment, laid down, or held askew", () => {
    const holding = new Holding();
    holding.feel(LEFT, 0);
    holding.settle(HOLDS);
    holding.feel(UPRIGHT, 2);
    expect(holding.feel(LEFT, 2.5)).toBeUndefined();
    holding.settle(5);
    expect(holding.feel({ beta: 5, gamma: 5 }, 6)).toBeUndefined();
    expect(holding.feel({ beta: 45, gamma: -45 }, 7)).toBeUndefined();
    holding.settle(9);
    expect(holding.quarter).toBe(90);
  });
});

describe("the turned page", () => {
  it("turns only by what the screen did not turn itself", () => {
    expect(turnOf(undefined, 90)).toBe(0);
    expect(turnOf(90, 0)).toBe(90);
    expect(turnOf(90, 90)).toBe(0);
    expect(turnOf(270, 0)).toBe(270);
    // It was locked while it was lying.
    expect(turnOf(0, 90)).toBe(270);
    expect(turnOf(90, 270)).toBe(180);
  });

  it("is what all styles in it ask, and not the screen", () => {
    const files = globSync("src/{level,who,hello,game,games,backup,keep,voice}/**/*.css");
    expect(files.length).toBeGreaterThan(10);
    for (const file of files) {
      const styles = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
      expect(styles.match(/@media [^{]*(?:width|height|orientation)|[\d.]+[sld]?v(?:w|h|min|max)\b|env\(/g), file).toBeNull();
    }
  });
});
