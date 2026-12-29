// Asking the browser to keep the data, and when an adult is told about the home screen: docs/KEEPING.md. In Chrome: tools/game/keeping.mjs.

import { describe, expect, it } from "vitest";
import { type DeviceStorage } from "../src/hearing/pianostore.ts";
import { asksThePerson, type Browser, isAppleTouch, isOnAppleHomeScreen } from "../src/keep/devices.ts";
import { askQuietly, askToKeep, isAnythingWon, isPromised, type Keeper, needsHomeNote, putHomeNoteAway } from "../src/keep/keeping.ts";
import type { Session } from "../src/progress/store.ts";

const browser = (userAgent: string, maxTouchPoints = 5, standalone?: boolean): Browser => ({ userAgent, maxTouchPoints, standalone });
const IPHONE = browser("Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1", 5, false);
const IPAD = browser("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15", 5, false);
const MAC = { ...IPAD, maxTouchPoints: 0 };
const IPHONE_FIREFOX = browser("Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/145.0 Mobile/15E148 Safari/605.1.15");
const FIREFOX = browser("Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0", 0);
const CHROME = browser("Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36");

const child = (levels: Session["levels"]): Session => ({ id: "a", created: 1, updated: 1, levels });
const NEW = [child({}), child({ "1-01": { stars: {}, done: {}, begun: {} } })];
const WON = [...NEW, child({ "1-01": { stars: {}, done: { listen: "2026-12-29" }, begun: {} } })];

function storageOf(): DeviceStorage {
  const all = new Map<string, string>();
  return { getItem: (key) => all.get(key) ?? null, setItem: (key, value) => void all.set(key, value), removeItem: (key) => void all.delete(key) };
}
function keeperOf(answer: boolean, before = false) {
  const keeper = { asked: 0, persisted: async () => before, persist: async () => (keeper.asked++, answer) };
  return keeper;
}

describe("the browser", () => {
  it("is known where it matters", () => {
    expect([IPHONE, IPAD, IPHONE_FIREFOX, MAC, FIREFOX, CHROME].map(isAppleTouch)).toEqual([true, true, true, false, false, false]);
    expect([IPHONE, IPAD, IPHONE_FIREFOX, MAC, FIREFOX, CHROME].map(asksThePerson)).toEqual([false, false, false, false, true, false]);
    expect([IPHONE, { ...IPHONE, standalone: true }, CHROME].map(isOnAppleHomeScreen)).toEqual([false, true, false]);
  });
});

describe("asking to keep the data", () => {
  const ask = (keeper: Keeper, storage = storageOf(), who = CHROME, children = WON, day = "2026-12-29") => askQuietly(keeper, storage, who, children, day);

  it("waits until there is something to lose", async () => {
    expect([NEW, WON].map(isAnythingWon)).toEqual([false, true]);
    const keeper = keeperOf(true);
    await ask(keeper, storageOf(), CHROME, NEW);
    expect(keeper.asked).toBe(0);
    await ask(keeper);
    expect(keeper.asked).toBe(1);
  });
  it("asks once a day at most after a no, and never after a yes", async () => {
    const refusing = keeperOf(false);
    const storage = storageOf();
    for (const day of ["2026-12-29", "2026-12-29", "2026-12-30"]) await ask(refusing, storage, CHROME, WON, day);
    expect(refusing.asked).toBe(2);
    const kept = keeperOf(true, true);
    await ask(kept);
    expect(kept.asked).toBe(0);
  });
  it("never opens the question of Firefox by itself", async () => {
    const keeper = keeperOf(true);
    await ask(keeper, storageOf(), FIREFOX);
    expect(keeper.asked).toBe(0);
  });
  it("does without it where it is missing or fails", async () => {
    const failing: Keeper = { persist: () => Promise.reject(new Error("no")), persisted: () => Promise.reject(new Error("no")) };
    for (const keeper of [undefined, {}, failing]) {
      await ask(keeper);
      expect(await isPromised(keeper)).toBe("unknown");
    }
    expect([await askToKeep(undefined), await askToKeep(failing), await askToKeep(keeperOf(true))]).toEqual(["unknown", "no", "yes"]);
    expect([await isPromised(keeperOf(true)), await isPromised(keeperOf(true, true))]).toEqual(["no", "yes"]);
  });
});

describe("the note about the home screen", () => {
  const isShown = (who: Browser, children = WON, storage = storageOf(), day = "2026-12-29") => needsHomeNote(storage, who, children, day);

  it("comes only in the browser of an iPhone or iPad, when something is won", () => {
    expect([IPHONE, IPAD, IPHONE_FIREFOX].map((who) => isShown(who))).toEqual([true, true, true]);
    expect([MAC, FIREFOX, CHROME, { ...IPHONE, standalone: true }].map((who) => isShown(who))).toEqual([false, false, false, false]);
    expect(isShown(IPHONE, NEW)).toBe(false);
  });
  it("can be put away for a week, or for good", () => {
    const storage = storageOf();
    putHomeNoteAway(storage, "2026-12-29");
    expect(["2026-12-29", "2027-01-04", "2027-01-05", "2026-12-28"].map((day) => isShown(IPHONE, WON, storage, day))).toEqual([false, false, true, true]);
    putHomeNoteAway(storage, "always");
    expect(isShown(IPHONE, WON, storage, "2030-01-01")).toBe(false);
  });
});
