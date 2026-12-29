// The screen of the level without a browser: what is open and what comes next, what is kept, where all stands, and what the fox says.

import { describe, expect, it } from "vitest";
import { progressOf, rulesOf } from "../src/game/rules.ts";
import { starsAfter } from "../src/game/stars.ts";
import type { DeviceStorage } from "../src/hearing/pianostore.ts";
import { SITTING } from "../src/hearing/clapstore.ts";
import { keepingOf } from "../src/level/keeping.ts";
import { planLevel } from "../src/level/levelplan.ts";
import { lineOf } from "../src/level/lines.ts";
import { goesOnAt, nameOfLevel, PROGRESS_STORAGE_KEY, ProgressStore, readProgress, shareOf } from "../src/progress/store.ts";
import { isOpen, nextOf, type Reached, type SublevelName, SUBLEVELS } from "../src/progress/sublevels.ts";
import { loadWay, saveWay, WAY_STORAGE_KEY } from "../src/progress/way.ts";
import { LEVEL_TEXTS } from "../src/texts.ts";

const TODAY = "2026-12-29";
const EARLIER = "2026-12-28";
const NAMES = SUBLEVELS.map(({ name }) => name);
const reached = (names: readonly SublevelName[], stars: Reached["stars"] = {}): Reached => ({ stars, done: Object.fromEntries(names.map((name) => [name, EARLIER])) });

function storage(start: Record<string, string> = {}): DeviceStorage & { all: Map<string, string> } {
  const all = new Map(Object.entries(start));
  return { all, getItem: (key) => all.get(key) ?? null, setItem: (key, value) => void all.set(key, value), removeItem: (key) => void all.delete(key) };
}

describe("which sublevel is open", () => {
  it("opens one after the other, and there is always exactly one next step", () => {
    for (let won = 0; won < NAMES.length; won++) {
      const now = reached(NAMES.slice(0, won));
      for (const way of ["piano", "keys"] as const) {
        expect(NAMES.filter((name) => isOpen(now, name, way))).toEqual(NAMES.slice(0, won + 1));
        expect(nextOf(now, way, TODAY)).toBe(NAMES[won]);
      }
    }
  });

  it("offers only what works to who only claps, and it is not stuck before the piano", () => {
    expect(nextOf(reached([]), "claps", TODAY)).toBe("listen");
    expect(nextOf(reached(["listen"]), "claps", TODAY)).toBe("beat");
    expect(nextOf(reached(["listen", "beat"]), "claps", TODAY)).toBeUndefined();
    expect(NAMES.filter((name) => isOpen(reached(NAMES), name, "claps"))).toEqual(["listen", "beat"]);
    // Back at the piano, the others come in their order, and what was clapped stays won.
    expect(nextOf(reached(["listen", "beat"]), "piano", TODAY)).toBe("ear");
    expect(isOpen(reached(["listen", "beat"]), "beat", "piano")).toBe(true);
    expect(nextOf(reached(["listen", "beat", "ear", "eye"]), "piano", TODAY)).toBe("phrases");
  });

  it("asks for the concert again only as long as it brings a star today", () => {
    expect(nextOf(reached(NAMES), "piano", TODAY)).toBe("concert");
    expect(nextOf(reached(NAMES), "keys", TODAY)).toBeUndefined();
    expect(nextOf(reached(NAMES, { notes: TODAY, beat: TODAY }), "piano", TODAY)).toBeUndefined();
    expect(nextOf(reached(NAMES, { notes: EARLIER, beat: EARLIER }), "piano", TODAY)).toBe("concert");
    expect(nextOf(reached(NAMES, { notes: EARLIER, beat: EARLIER, heart: TODAY }), "piano", TODAY)).toBeUndefined();
    for (const way of ["piano", "keys"] as const) for (const name of NAMES) expect(isOpen(reached(NAMES), name, way)).toBe(true);
  });
});

describe("what is kept", () => {
  const level = nameOfLevel(1, 1);
  const state = { rules: { finished: [] }, progress: { won: 2, of: 4 } };

  it("survives closing the page", () => {
    const own = storage();
    new ProgressStore(own).changeLevel(level, (one, session) => {
      one.done.listen = TODAY;
      one.stars = { notes: TODAY };
      one.begun.phrases = { game: "run", on: TODAY, state };
      session.time = { wider: 2 };
    });
    const later = new ProgressStore(own);
    expect(later.level(level)).toEqual({ done: { listen: TODAY }, stars: { notes: TODAY }, begun: { phrases: { game: "run", on: TODAY, state } } });
    expect(later.session.time).toEqual({ wider: 2 });
    expect(shareOf(later.level(level), "phrases")).toBe(0.5);
    expect(goesOnAt(later.level(level), "phrases", "run", TODAY)).toEqual(state);
    expect(goesOnAt(later.level(level), "phrases", "concert", TODAY)).toBeUndefined();
  });

  it("keeps what another tab has reached meanwhile", () => {
    const own = storage();
    const [one, other] = [new ProgressStore(own), new ProgressStore(own)];
    one.changeLevel(level, ({ done }) => void (done.listen = TODAY));
    other.changeLevel(level, ({ done }) => void (done.ear = TODAY));
    one.changeLevel("1-02", ({ done }) => void (done.listen = TODAY));
    expect(one.level(level).done).toEqual({ listen: TODAY, ear: TODAY });
    expect(one.session.id).toBe(other.session.id);
  });

  it("lets the band of a concert which was won wait only until the evening", () => {
    const own = new ProgressStore(storage());
    own.changeLevel(level, ({ begun }) => void (begun.concert = { game: "concert", on: EARLIER, isWon: true, state }));
    expect(goesOnAt(own.level(level), "concert", "concert", EARLIER)).toEqual(state);
    expect(goesOnAt(own.level(level), "concert", "concert", TODAY)).toBeUndefined();
    expect(shareOf(own.level(level), "concert")).toBeUndefined();
  });

  it("goes on in the concert of another day, though that of the first day still waited for its band", () => {
    const own = new ProgressStore(storage());
    let today = EARLIER;
    const open = () => keepingOf(own, level, "concert", "concert", () => today);
    const first = open();
    first.keep({ rules: { finished: [1, 2, 3, 4] }, progress: { won: 4, of: 4 } });
    first.onReached();
    // The child leaves before the band plays, and that evening it could still hear it.
    first.keep({ rules: { finished: [1, 2, 3, 4] }, progress: { won: 4, of: 4 } });
    expect(open().kept.progress).toEqual({ won: 4, of: 4 });
    today = TODAY;
    const second = open();
    expect(second.kept.rules).toBeUndefined();
    second.keep({ rules: { finished: [1] }, progress: { won: 1, of: 4 } });
    expect(shareOf(own.level(level), "concert")).toBe(0.25);
    today = "2026-12-30";
    expect(open().kept).toMatchObject({ rules: { finished: [1] }, progress: { won: 1, of: 4 } });
  });

  it("puts aside what it cannot read, and leaves out what makes no sense", () => {
    for (const text of ["{", "[]", '{"app":"piano-fox","version":2,"sessions":[]}']) {
      const own = storage({ [PROGRESS_STORAGE_KEY]: text });
      expect(new ProgressStore(own, () => 7).level(level)).toEqual({ stars: {}, done: {}, begun: {} });
      expect(own.all.get(`${PROGRESS_STORAGE_KEY}-unreadable-7`)).toBe(text);
    }
    const read = readProgress({ app: "piano-fox", version: 1, last: "a", sessions: [null, { id: "a", levels: { "1-01": { stars: { notes: 5, beat: TODAY }, done: { listen: "yes", ear: TODAY, other: TODAY }, begun: { eye: { game: "hurdles", on: TODAY, state }, beat: 3 } } } }] });
    expect(read?.sessions).toHaveLength(1);
    expect(read?.sessions[0].levels["1-01"]).toEqual({ stars: { beat: TODAY }, done: { ear: TODAY }, begun: {} });
  });

  it("knows how one plays only for one sitting", () => {
    const own = storage();
    expect(loadWay(own)).toBe("piano");
    saveWay(own, "claps", 1000);
    expect(loadWay(own, 2000)).toBe("claps");
    expect(loadWay(own, 1001 + SITTING)).toBe("piano");
    own.setItem(WAY_STORAGE_KEY, '{"version":1,"by":"drums","at":1000}');
    expect(loadWay(own, 2000)).toBe("piano");
  });
});

it("tells how much of a game is won, also after it was opened again", () => {
  const drawn = { kind: "reading", drawn: { tones: [60, 62, 64] } } as const;
  const rules = rulesOf(drawn);
  expect(progressOf(rules, undefined)).toEqual({ won: 0, of: 5 });
  rules.skip();
  expect(progressOf(rulesOf(drawn, rules.state), undefined)).toEqual({ won: 1, of: 5 });
});

it("goes on without asking whoever closed the page at the offer of a break, and still knows what is won", () => {
  for (const drawn of [{ kind: "reading", drawn: { tones: [60, 62, 64] } }, { kind: "ear", drawn: { tones: [60, 62, 64] }, tempo: 80 }] as const) {
    const rules = rulesOf(drawn);
    rules.skip();
    const state = rules.state as { rounds: object };
    const offered = rulesOf(drawn, { ...state, rounds: { ...state.rounds, offer: true } });
    expect(offered.next.do).toBe("find");
    expect(progressOf(offered, undefined)?.won).toBe(1);
  }
});

describe("where all stands", () => {
  const SIZES = [[1256, 690], [1156, 710], [796, 1050], [830, 270], [786, 215], [361, 620], [361, 500], [700, 700]] as const;
  it.each(SIZES)("on %i by %i pixels, nothing covers anything, and all can be tapped", (width, height) => {
    for (const next of [undefined, 0, 1, 2, 3, 4, 5]) {
      const { stops, fox } = planLevel(width, height, 6, next);
      for (const [i, { x, y, radius }] of stops.entries()) {
        expect(radius).toBeGreaterThan(36);
        expect(x - radius).toBeGreaterThanOrEqual(0);
        expect(x + radius).toBeLessThanOrEqual(width);
        expect(y - radius).toBeGreaterThanOrEqual(0);
        expect(y + radius).toBeLessThanOrEqual(height - 20);
        if (i === next) {
          expect(radius).toBeGreaterThan(stops[(i + 1) % 6].radius);
          expect(y - radius - 0.97 * fox).toBeGreaterThanOrEqual(-0.5);
        }
        for (const other of stops.slice(i + 1)) expect(Math.hypot(x - other.x, y - other.y)).toBeGreaterThan(radius + other.radius);
      }
    }
  });
});

describe("what the fox says", () => {
  const { says } = LEVEL_TEXTS;
  const none = () => false;
  it("invites to each step, and to go on where one was", () => {
    NAMES.forEach((name, i) => expect(lineOf(reached(NAMES.slice(0, i)), none, "piano", TODAY)).toBe(says.next[name]));
    expect(lineOf(reached(["listen"]), (name) => name === "ear", "piano", TODAY)).toBe(says.goOn);
  });

  it("tells of a new star first, and of none where there is none", () => {
    const phrases = [{ skipped: false, helped: false, onPiano: true }];
    const one = starsAfter({}, { of: "song", phrases }, TODAY);
    expect(lineOf(reached(NAMES.slice(0, 5), one), none, "piano", TODAY, { from: "phrases", isDone: true, before: {} })).toBe(says.notes);
    const two = starsAfter(one, { of: "concert", phrases }, TODAY);
    expect(lineOf(reached(NAMES, two), none, "piano", TODAY, { from: "concert", isDone: true, before: one })).toBe(says.beat);
    expect(lineOf(reached(NAMES, two), none, "piano", TODAY)).toBe(says.tomorrow);
    expect(lineOf(reached(NAMES, two), none, "piano", "2026-12-30")).toBe(says.anotherDay);
    const three = starsAfter(two, { of: "concert", phrases }, "2026-12-30");
    expect(lineOf(reached(NAMES, three), none, "piano", "2026-12-30", { from: "concert", isDone: true, before: two })).toBe(says.heart);
    expect(lineOf(reached(NAMES, three), none, "piano", "2026-12-30")).toBe(says.allDone);
    expect(lineOf(reached(NAMES), none, "keys", TODAY, { from: "concert", isDone: true, before: {} })).toBe(says.byFinger);
    expect(lineOf(reached(NAMES), none, "piano", TODAY)).toBe(says.forTheStar);
    expect(lineOf(reached(["listen", "beat"]), none, "claps", TODAY)).toBe(says.needsPiano);
  });
});
