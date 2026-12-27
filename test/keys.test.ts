import { describe, expect, it } from "vitest";
import { Decision, type Verdict } from "../src/hearing/decision.ts";
import { focusOf, Keys, type KeyStroke, PLACES } from "../src/input/keys.ts";
import { HIGHEST_PLAYED, LOWEST_PLAYED, type Played } from "../src/input/played.ts";

const stroke = (code: string, timeStamp = 0, more: Partial<KeyStroke> = {}): KeyStroke => ({
  code,
  timeStamp,
  repeat: false,
  ctrlKey: false,
  altKey: false,
  metaKey: false,
  shiftKey: false,
  isComposing: false,
  getModifierState: () => false,
  ...more,
});

function start() {
  const played: Played[] = [];
  const keys = new Keys((ms) => ms / 1000, { onPlayed: (one) => played.push(one), onChange() {} });
  return { keys, played, whats: () => played.map(({ what }) => what) };
}

describe("the keys of the computer", () => {
  it("lie like those of a piano, from the middle C on", () => {
    const { keys, whats } = start();
    for (const code of ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK"]) keys.keyDown(stroke(code), "none");
    expect(whats()).toEqual([60, 62, 64, 65, 67, 69, 71, 72]);
    const black = start();
    for (const code of ["KeyW", "KeyE", "KeyT", "KeyY", "KeyU"]) black.keys.keyDown(stroke(code), "none");
    expect(black.whats()).toEqual([61, 63, 66, 68, 70]);
  });

  it("give the event of all inputs, surely and with the time of the event itself", () => {
    const { keys, played } = start();
    expect(keys.keyDown(stroke("KeyA", 1234.5), "none")).toBe(true);
    expect(played).toEqual([{ what: 60, seconds: 1.2345, certainty: 1, source: "computer keys" }]);
  });

  it("reach each key from G2 to A5 by octaves, and none beyond", () => {
    const { keys, whats } = start();
    while (keys.canMove(-1)) keys.move(-1);
    for (;;) {
      for (const code of Object.keys(PLACES)) keys.keyDown(stroke(code), "none");
      if (!keys.canMove(1)) break;
      keys.keyDown(stroke("ArrowRight"), "none");
    }
    const all = Array.from({ length: HIGHEST_PLAYED - LOWEST_PLAYED + 1 }, (_, i) => LOWEST_PLAYED + i);
    expect([...new Set(whats())].sort((a, b) => Number(a) - Number(b))).toEqual(all);
  });

  it("clap with the space bar", () => {
    const { keys, whats } = start();
    expect(keys.keyDown(stroke("Space"), "none")).toBe(true);
    expect(whats()).toEqual(["clap"]);
  });

  it("strike once as long as they are held", () => {
    const { keys, whats } = start();
    keys.keyDown(stroke("KeyA"), "none");
    // Still taken, so that the page does not scroll.
    expect(keys.keyDown(stroke("KeyA", 500, { repeat: true }), "none")).toBe(true);
    keys.keyDown(stroke("ArrowRight"), "none");
    keys.keyDown(stroke("ArrowRight", 0, { repeat: true }), "none");
    expect(whats()).toEqual([60]);
    expect(keys.leftmost).toBe(72);
  });

  it("can be held together, and end as what they began, also after a change of the octave", () => {
    const { keys } = start();
    keys.keyDown(stroke("KeyA"), "none");
    keys.keyDown(stroke("KeyD"), "none");
    keys.move(1);
    expect([...keys.held]).toEqual([60, 64]);
    expect(keys.keyUp("KeyA")).toBe(true);
    expect([...keys.held]).toEqual([64]);
    expect(keys.keyUp("KeyQ")).toBe(false);
  });

  it("do not get stuck if their end is lost", () => {
    const { keys, whats } = start();
    keys.keyDown(stroke("KeyA"), "none");
    keys.releaseAll();
    expect(keys.held.size).toBe(0);
    keys.keyDown(stroke("KeyA"), "none");
    keys.keyDown(stroke("KeyA"), "none");
    expect(whats()).toEqual([60, 60, 60]);
  });

  it("leave shortcuts and other keys to the browser", () => {
    const { keys, played } = start();
    for (const modifier of ["ctrlKey", "altKey", "metaKey", "shiftKey", "isComposing"]) {
      expect(keys.keyDown(stroke("KeyA", 0, { [modifier]: true }), "none")).toBe(false);
      expect(keys.keyDown(stroke("ArrowLeft", 0, { [modifier]: true }), "none")).toBe(false);
    }
    expect(keys.keyDown(stroke("KeyE", 0, { getModifierState: (key) => key === "AltGraph" }), "none")).toBe(false);
    for (const code of ["KeyQ", "Tab", "Enter", "F5", "toString"]) expect(keys.keyDown(stroke(code), "none")).toBe(false);
    expect(played).toEqual([]);
    expect(keys.leftmost).toBe(60);
  });

  it("leave the typing to the forms, and the space bar to a button", () => {
    const { keys, whats } = start();
    expect(keys.keyDown(stroke("KeyA"), "typing")).toBe(false);
    expect(keys.keyDown(stroke("Space"), "button")).toBe(false);
    keys.keyDown(stroke("KeyA"), "button");
    expect(whats()).toEqual([60]);
  });
});

describe("the focus", () => {
  it("keeps the keys for what one types into", () => {
    for (const withKeyboard of [false, true]) {
      for (const tagName of ["SELECT", "TEXTAREA"]) expect(focusOf({ tagName }, withKeyboard)).toBe("typing");
      expect(focusOf({ tagName: "INPUT", type: "text" }, withKeyboard)).toBe("typing");
      expect(focusOf({ tagName: "DIV", isContentEditable: true }, withKeyboard)).toBe("typing");
      expect(focusOf({ tagName: "BODY" }, withKeyboard)).toBe("none");
    }
  });

  it("lets a button have the space bar only for whoever uses the keyboard", () => {
    for (const one of [{ tagName: "BUTTON" }, { tagName: "INPUT", type: "checkbox" }]) {
      expect(focusOf(one, true)).toBe("button");
      expect(focusOf(one, false)).toBe("none");
    }
  });
});

describe("the fingers on the screen", () => {
  it("strike several keys at once, and clap", () => {
    const { keys, played } = start();
    keys.fingerDown(1, 60, 100);
    keys.fingerDown(2, 64, 110);
    keys.fingerDown(3, "clap", 120);
    expect([...keys.held]).toEqual([60, 64, "clap"]);
    expect(played[1]).toEqual({ what: 64, seconds: 0.11, certainty: 1, source: "screen" });
    keys.fingerUp(1);
    expect([...keys.held]).toEqual([64, "clap"]);
  });

  it("hold a key as long as one of two does", () => {
    const { keys } = start();
    keys.fingerDown(1, 60, 100);
    keys.keyDown(stroke("KeyA"), "none");
    keys.fingerUp(1);
    expect([...keys.held]).toEqual([60]);
  });

  it("cannot strike what is outside of the songs", () => {
    const { keys, played } = start();
    keys.fingerDown(1, LOWEST_PLAYED - 1, 0);
    expect(played).toEqual([]);
    expect(keys.held.size).toBe(0);
  });
});

describe("the decision about the keys of the computer", () => {
  function decide(expected: number[], codes: [code: string, ms: number][]) {
    const verdicts: Verdict[] = [];
    const decision = new Decision((verdict) => verdicts.push(verdict));
    const keys = new Keys((ms) => ms / 1000, { onPlayed: (one) => decision.addPlayed(one), onChange() {} });
    decision.ask({ keys: expected, since: 0 });
    for (const [code, ms] of codes) keys.keyDown(stroke(code, ms), "none");
    for (let now = 0; now < 5; now += 0.05) decision.setComplete(now);
    return verdicts;
  }

  it("is right or wrong, and tells where it came from", () => {
    expect(decide([60], [["KeyA", 1000]])).toMatchObject([
      { result: "right", seconds: 1, certainty: 1, played: [{ source: "computer keys" }] },
    ]);
    expect(decide([60], [["KeyS", 1000]])).toMatchObject([{ result: "wrong", played: [{ what: 62 }] }]);
  });

  it("takes keys together", () => {
    expect(decide([60, 64], [["KeyA", 1000], ["KeyD", 1080]])).toMatchObject([{ result: "right" }]);
  });

  it("does not take a clap for a key", () => {
    expect(decide([60], [["Space", 1000]])).toMatchObject([{ result: "not sure", played: [{ what: "clap" }] }]);
  });
});
