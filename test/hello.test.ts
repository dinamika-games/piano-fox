import { describe, expect, it } from "vitest";
import type { ClapFeatures } from "../src/hearing/clapfeatures.ts";
import type { SoundHeard } from "../src/hearing/clapfinder.ts";
import { loadClaps, saveClaps } from "../src/hearing/clapstore.ts";
import { type DeviceStorage, gameStorage, loadPiano, savePiano } from "../src/hearing/pianostore.ts";
import { type DownloadProgress, readAll } from "../src/hearing/download.ts";
import { ASKED_KEYS, type KeyProblem, type PianoTuning } from "../src/hearing/tuning.ts";
import { type Choice, HelloFlow, NOBODY, NOBODY_FOR_LONG, type Scene, type What } from "../src/hello/flow.ts";
import { KEYS_SHOWN, middleOf, planPiano } from "../src/hello/helloplan.ts";
import { DELAY_AT_START, Timekeeper } from "../src/judge/timekeeper.ts";
import { DELAY_STORAGE_KEY, loadDelay, saveDelay } from "../src/sound/delaystore.ts";
import { HELLO_TEXTS } from "../src/texts.ts";

const SOUND: ClapFeatures = {
  jump: 20, early: 0.6, fade: -12, middle: 0.6, brightness: 0.5, peak: 7, pitch: 0.2, before: -30, after: -20, brightBefore: -30, level: -25, highest: 0.3,
};
const clap = (seconds: number, features: Partial<ClapFeatures> = {}): SoundHeard => ({ what: "clap", seconds, certainty: 0.9, tooSoft: false, features: { ...SOUND, ...features } });
const key = (asked: number, cents = 0, level = -32) => ({ key: asked, cents, certainty: 0.9, inharmonicity: 0.0004, level });

/** A child before the screen; all which was to be kept, and all scenes. */
function start(what: What, isOpen = true) {
  const seen: Scene[] = [];
  const ways: { scene: string; choices: readonly Choice[] }[] = [];
  const kept: { tuning?: PianoTuning; level?: number | "forgotten"; key?: number; shift?: number } = {};
  const flow: HelloFlow = new HelloFlow(what, {
    onChange() {
      if (seen.at(-1) !== flow.scene) seen.push(flow.scene);
      ways.push({ scene: flow.scene.is, choices: flow.choices });
    },
    onKey: (one) => (kept.key = one),
    onTuning: (tuning) => (kept.tuning = tuning),
    onLevel: (level) => (kept.level = level?.level ?? "forgotten"),
    onMidi: (shift) => (kept.shift = shift),
  });
  if (isOpen) {
    flow.ask();
    flow.allowed();
    flow.shows();
    flow.listens();
    flow.setHeardUntil(0);
  }
  const play = (cents: number | ((asked: number) => number | KeyProblem), level?: number) => {
    for (let i = 0; i < 40 && flow.scene.is === "key"; i++) {
      const asked = flow.scene.key;
      const said = typeof cents === "number" ? cents : cents(asked);
      flow.addMeasured(typeof said === "string" ? { key: asked, problem: said } : key(asked, said, level));
    }
  };
  return { flow, seen, ways, kept, play };
}
const READY = { state: "ready", threads: 1 } as const;

describe("Hello, piano!", () => {
  it("explains first, then asks the browser, shows the keys, and listens", () => {
    const { flow, seen, kept } = start("piano", false);
    expect(flow.scene.is).toBe("welcome");
    expect(flow.choices).toEqual(["listen", "claps", "keys"]);
    flow.ask();
    // The question may be overlooked.
    expect(flow.choices).toEqual(["keys"]);
    flow.allowed();
    flow.shows();
    expect(kept.key).toBeUndefined();
    flow.listens();
    expect(seen.map(({ is }) => is)).toEqual(["asks", "opening", "shows", "key"]);
    expect(flow.scene).toEqual({ is: "key", key: 60, isGlad: false });
    expect(kept.key).toBe(60);
  });

  it("asks for the five keys, keeps the tuning, and waits for the network", () => {
    const { flow, seen, kept, play } = start("piano");
    flow.setNetwork({ state: "loading", progress: { loaded: 5, total: 20 } });
    play(-30);
    expect(seen.flatMap((scene) => (scene.is === "key" ? [scene.key] : []))).toEqual([...ASKED_KEYS]);
    expect(kept.tuning?.cents).toBeCloseTo(-30);
    expect(flow.scene.is).toBe("loading");
    expect(flow.progress).toEqual({ loaded: 5, total: 20 });
    // It may take minutes, so nobody has to wait.
    expect(flow.choices).toEqual(["claps", "keys"]);
    flow.setNetwork(READY);
    expect(flow.scene).toMatchObject({ is: "done", cents: expect.closeTo(-30) });
    expect(kept.key).toBeUndefined();
  });

  it("does not wait if the network is there first", () => {
    const { flow, play } = start("piano");
    flow.setNetwork(READY);
    play(2);
    expect(flow.scene.is).toBe("done");
  });

  it("tells where the right key is, and is glad only about it", () => {
    const { flow } = start("piano");
    flow.addMeasured(key(60, 400));
    expect(flow.scene).toEqual({ is: "key", key: 60, isGlad: false, again: "further left", heard: 64 });
    flow.addMeasured(key(60, -1200));
    expect(flow.scene).toEqual({ is: "key", key: 60, isGlad: false, again: "further right", heard: 48 });
    expect(flow.keysDone).toEqual([]);
    flow.addMeasured(key(60));
    expect(flow.scene).toEqual({ is: "key", key: 62, isGlad: true });
    expect(flow.keysDone).toEqual([60]);
    // After three tries, the key is left out, and nothing is said about it.
    for (let i = 0; i < 3; i++) flow.addMeasured({ key: 62, problem: "unclear" });
    expect(flow.scene).toEqual({ is: "key", key: 64, isGlad: false });
    expect(flow.keysDone).toEqual([60]);
  });

  it("asks an adult when the piano is a semitone flat, and keeps it only if they say yes", () => {
    const { flow, kept, play } = start("piano");
    flow.setNetwork(READY);
    play(-100);
    expect(flow.scene).toMatchObject({ is: "confirm", cents: expect.closeTo(-100) });
    expect(kept.tuning).toBeUndefined();
    flow.measureAgain();
    expect(flow.scene).toMatchObject({ is: "key", key: 60 });
    play(-100);
    flow.confirm();
    expect(kept.tuning?.cents).toBeCloseTo(-100);
    expect(flow.scene.is).toBe("done");
  });

  it.each<[string, (asked: number) => number | KeyProblem]>([
    ["no key is clear", () => "unclear"],
    ["all are an octave lower", () => -1200],
    ["the keys do not fit together", (asked) => (asked % 5) * 45],
    ["the piano is far too flat", () => -200],
  ])("goes on anyway if %s, and keeps nothing", (_, cents) => {
    const { flow, kept, play } = start("piano");
    flow.setNetwork(READY);
    play(cents);
    expect(flow.scene.is).toBe("failed");
    expect(flow.choices).toEqual(["again", "go on", "claps", "keys"]);
    flow.goOn();
    expect(flow.scene).toEqual({ is: "done" });
    expect(kept.tuning).toBeUndefined();
  });

  it("tells an adult if the piano stays soft, or was too loud", () => {
    const soft = start("piano");
    soft.flow.setNetwork(READY);
    soft.play(0, -72);
    expect(soft.flow.scene).toMatchObject({ is: "done", but: "soft" });
    // This much, the gain makes good.
    const less = start("piano");
    less.flow.setNetwork(READY);
    less.play(0, -60);
    expect(less.flow.scene).toEqual({ is: "done", cents: 0 });
    const loud = start("piano");
    loud.flow.setNetwork(READY);
    loud.flow.setSound("too loud");
    loud.flow.setSound("fine");
    loud.play(0, -10);
    expect(loud.flow.scene).toMatchObject({ is: "done", but: "loud" });
  });

  it("helps if nobody plays, and later shows other ways", () => {
    const { flow } = start("piano");
    flow.setHeardUntil(NOBODY - 0.1);
    expect(flow.notice).toBeUndefined();
    expect(flow.choices).toEqual([]);
    flow.setHeardUntil(NOBODY);
    expect(flow.notice).toBe("nobody");
    flow.setHeardUntil(NOBODY_FOR_LONG);
    expect(flow.notice).toBe("nobody for long");
    expect(flow.choices).toEqual(["claps", "keys"]);
    flow.addMeasured(key(60));
    expect(flow.notice).toBeUndefined();
  });

  it("keeps the other ways there while it hears only noise, and shows them in a lively room too", () => {
    const { flow } = start("piano");
    for (let at = 5; at < NOBODY_FOR_LONG; at += 5) {
      flow.addStrike(at);
      flow.setHeardUntil(at + 2);
      expect(flow.choices).toEqual([]);
    }
    flow.setHeardUntil(NOBODY_FOR_LONG);
    expect(flow.choices).toEqual(["claps", "keys"]);
    flow.addMeasured({ key: 60, problem: "unclear" });
    expect(flow.choices).toEqual(["claps", "keys"]);
    flow.addMeasured(key(60));
    expect(flow.choices).toEqual([]);
  });

  it("asks again soon if a key was struck, but its sound was lost", () => {
    const { flow } = start("piano");
    flow.addStrike(2);
    flow.setHeardUntil(3);
    expect(flow.scene).toEqual({ is: "key", key: 60, isGlad: false });
    flow.setHeardUntil(3.3);
    expect(flow.scene).toMatchObject({ key: 60, again: "unclear" });
    // It does not count as a try.
    flow.addStrike(4);
    flow.addMeasured(key(60));
    flow.setHeardUntil(6);
    expect(flow.scene).toEqual({ is: "key", key: 62, isGlad: true });
  });

  it("goes on waiting if it only seemed that a key was struck", () => {
    const { flow, seen } = start("piano");
    const before = seen.length;
    for (let i = 1; i <= 8; i++) {
      flow.addStrike(i);
      flow.addMeasured({ key: 60, problem: "nothing" });
      flow.setHeardUntil(i + 0.9);
    }
    expect(flow.scene).toEqual({ is: "key", key: 60, isGlad: false });
    expect([seen.length, flow.choices]).toEqual([before, []]);
    // And nobody has played meanwhile.
    flow.setHeardUntil(NOBODY + 0.1);
    expect(flow.notice).toBe("nobody");
  });

  it("shows other ways after many tries, also if somebody plays all the time", () => {
    const { flow } = start("piano");
    for (let i = 0; i < 5; i++) flow.addMeasured({ key: (flow.scene as { key: number }).key, problem: "unclear" });
    expect(flow.scene.is).toBe("key");
    expect(flow.choices).toEqual(["claps", "keys"]);
  });

  it("tells that the microphone is silent, and that it is no longer", () => {
    const { flow } = start("piano");
    flow.setSound("no sound");
    expect(flow.notice).toBe("silent");
    expect(flow.choices).toEqual(["again", "claps", "keys"]);
    flow.setSound("fine");
    expect(flow.notice).toBeUndefined();
  });

  it.each(["missing", "broken"] as const)("tells at once that the network is %s, and clapping works without it", (state) => {
    const { flow } = start("piano");
    flow.setNetwork(state === "broken" ? { state, message: "" } : { state });
    expect(flow.scene).toEqual({ is: "trouble", problem: "network" });
    expect(flow.choices).toEqual(["again", "claps", "keys"]);
  });

  it("begins anew after a trouble", () => {
    const { flow, play } = start("piano");
    play((asked) => (asked === 64 ? "unclear" : 0));
    flow.fail("lost");
    expect(flow.choices).toEqual(["again", "keys"]);
    flow.ask();
    expect(flow.keysDone).toEqual([]);
    expect(flow.scene).toEqual({ is: "asks" });
  });
});

describe("Hello, piano! with a digital piano on a cable", () => {
  function connect() {
    const one = start("piano", false);
    one.flow.askForMidi();
    one.flow.plugged();
    one.flow.setHeardUntil(0);
    return one;
  }

  it("asks for the five keys, and needs no network and no tuning", () => {
    const { flow, seen, kept } = connect();
    for (const one of ASKED_KEYS) {
      expect(flow.scene).toMatchObject({ is: "key", key: one });
      flow.addKey(one);
    }
    expect(seen.map(({ is }) => is)).toEqual(["asks", "key", "key", "key", "key", "key", "done"]);
    expect(kept).toEqual({ shift: 0 });
    expect(flow.isByMidi).toBe(true);
  });

  it("shows where the right key is, and does not take single wrong keys for a setting of the piano", () => {
    const { flow } = connect();
    for (const heard of [62, 72, 72, 48, 64]) {
      flow.addKey(heard);
      expect(flow.scene).toEqual({ is: "key", key: 60, isGlad: false, again: heard > 60 ? "further left" : "further right", heard });
    }
    expect(flow.choices).toEqual(["claps", "keys"]);
    flow.addKey(60);
    expect(flow.scene).toEqual({ is: "key", key: 62, isGlad: true });
  });

  it.each([12, -12, 24, 3])("asks an adult if all comes %i semitones higher, and keeps it only if they say yes", (semitones) => {
    const { flow, kept } = connect();
    const again = () => [1, 2, 3].forEach(() => flow.addKey(60 + semitones));
    again();
    expect(flow.scene).toEqual({ is: "confirm", semitones });
    flow.measureAgain();
    expect(flow.scene).toEqual({ is: "key", key: 60, isGlad: false });
    expect(kept.shift).toBeUndefined();
    again();
    flow.confirm();
    expect(kept.shift).toBe(semitones);
    expect(flow.scene).toEqual({ is: "done" });
  });

  it("waits until it is switched on, and goes on after it was unplugged", () => {
    const { flow, kept } = start("piano", false);
    flow.askForMidi();
    flow.unplugged();
    expect(flow.scene).toEqual({ is: "trouble", problem: "midi" });
    expect(flow.choices).toEqual(["again", "listen", "keys"]);
    flow.plugged();
    for (const one of [60, 62]) flow.addKey(one);
    flow.setHeardUntil(100);
    flow.unplugged();
    flow.addKey(64);
    flow.plugged();
    flow.setHeardUntil(200);
    expect([flow.scene, flow.notice]).toEqual([{ is: "key", key: 64, isGlad: false }, undefined]);
    // With the microphone, all is as before.
    flow.ask();
    expect(flow.isByMidi).toBe(false);
    flow.plugged();
    flow.addKey(60);
    expect(flow.scene).toEqual({ is: "asks" });
    expect(kept).toEqual({});
  });

  it("helps if nobody plays", () => {
    const { flow } = connect();
    flow.setHeardUntil(NOBODY);
    expect(flow.notice).toBe("nobody");
    flow.setHeardUntil(NOBODY_FOR_LONG);
    expect(flow.choices).toEqual(["claps", "keys"]);
  });
});

describe("Hello, hands!", () => {
  it("counts four claps, keeps how loud they are, and needs no network", () => {
    const { flow, kept } = start("hands");
    [1, 1.5, 2, 2.5].forEach((at, i) => {
      expect(flow.scene).toEqual({ is: "claps", claps: i });
      flow.addSound(clap(at));
    });
    expect(kept.level).toBe(-25);
    expect(flow.scene).toEqual({ is: "done" });
  });

  it("asks again, and in the end goes on without", () => {
    const { flow, seen, kept } = start("hands");
    for (let at = 0; at < 60; at += 0.1) flow.setHeardUntil(at);
    expect(seen.filter(({ is }) => is === "claps")).toEqual([{ is: "claps", claps: 0 }, { is: "claps", claps: 0, again: "nothing" }]);
    expect(flow.scene).toEqual({ is: "failed", problem: "nothing" });
    // An old level could be wrong as well.
    expect(kept.level).toBe("forgotten");
    flow.goOn();
    expect(flow.scene).toEqual({ is: "done" });
  });

  it("gives the child its time again after the page was in the background", () => {
    const { flow } = start("hands");
    flow.wake();
    flow.setHeardUntil(300);
    expect(flow.scene).toEqual({ is: "claps", claps: 0 });
    flow.setHeardUntil(309);
    expect(flow.scene).toEqual({ is: "claps", claps: 0 });
  });
});

describe("the way on", () => {
  // The game itself is busy in these, for at most some seconds; or it waits for the child, who can always leave.
  const BUSY = ["opening", "shows", "key", "claps"];
  it.each<[string, What, (one: ReturnType<typeof start>) => void]>([
    ["a piano", "piano", ({ play }) => play(-80)],
    ["wrong keys", "piano", ({ play }) => play(700)],
    ["silence", "hands", ({ flow }) => { for (let at = 0; at < 60; at++) flow.setHeardUntil(at); }],
    ["no microphone", "piano", ({ flow }) => flow.fail("denied")],
    ["no network", "piano", ({ flow }) => flow.setNetwork({ state: "missing" })],
  ])("is there in each scene, with %s", (_, what, act) => {
    const one = start(what);
    act(one);
    expect(one.ways.length).toBeGreaterThan(0);
    for (const { scene, choices } of one.ways) if (!BUSY.includes(scene)) expect(choices.length, scene).toBeGreaterThan(0);
  });

  it("has only words without gaps to be spoken, or none", () => {
    const all = (texts: object): string[] => Object.values(texts).flatMap((one: string | object) => (typeof one === "string" ? [one] : all(one)));
    for (const text of all(HELLO_TEXTS.says)) expect(text).toMatch(/^([A-Z][^{}]*[!?])?$/);
  });
});

describe("the picture of the keys", () => {
  it.each([[1200, 480], [760, 420], [360, 300], [620, 190], [560, 150], [360, 420], [300, 200], [544, 200]])("fits into %d by %d", (width, height) => {
    const { piano, keys, hand } = planPiano(width, height);
    for (const box of [piano, keys, ...(hand === undefined ? [] : [hand])]) {
      expect(box.x).toBeGreaterThanOrEqual(-0.01);
      expect(box.y).toBeGreaterThanOrEqual(-0.01);
      expect(box.x + box.width).toBeLessThanOrEqual(width + 0.01);
      expect(box.y + box.height).toBeLessThanOrEqual(height + 0.01);
    }
    expect(keys.y).toBeGreaterThan(piano.y + piano.height);
    if (hand !== undefined) expect(hand.x >= keys.x + keys.width || hand.y >= keys.y + keys.height).toBe(true);
    // Wide enough for the disc with the finger.
    expect(keys.width / 14).toBeGreaterThan(20);
  });

  it("shows the five keys and those around them", () => {
    expect(KEYS_SHOWN).toEqual({ from: 53, to: 76 });
    const box = { x: 100, y: 0, width: 1400, height: 100 };
    expect(middleOf(60, box)).toBeCloseTo(550);
    expect(middleOf(40, box)).toBe(100);
    expect(middleOf(90, box)).toBe(1500);
  });
});

describe("what is kept", () => {
  const shelf = (): DeviceStorage & { all: Map<string, string> } => {
    const all = new Map<string, string>();
    return { all, getItem: (name) => all.get(name) ?? null, setItem: (name, value) => void all.set(name, value), removeItem: (name) => void all.delete(name) };
  };
  const PIANO = { cents: -35, certainty: 0.8, level: -40, measuredAt: 5 };

  it("holds until the page is closed where the browser stores nothing", () => {
    const full: DeviceStorage = { ...shelf(), setItem() { throw new Error("full"); } };
    for (const device of [undefined, full]) {
      const storage = gameStorage(device);
      savePiano(storage, PIANO);
      expect(storage.isKept).toBe(false);
      // The game asks for it anew.
      expect(loadPiano(gameStorage(device))).toEqual(PIANO);
      gameStorage(device).removeItem("piano-fox-piano");
      expect(loadPiano(gameStorage(device))).toBeUndefined();
    }
    const device = shelf();
    savePiano(gameStorage(device), PIANO);
    expect(gameStorage(device).isKept).toBe(true);
    expect(device.all.size).toBe(1);
  });

  it("finds the claps of a child before the microphone is open", () => {
    const storage = shelf();
    saveClaps(storage, { child: "", microphone: "built in" }, { level: -30, measuredAt: 1000 });
    expect(loadClaps(storage, { child: "" }, 2000)?.level).toBe(-30);
    expect(loadClaps(storage, { child: "another" }, 2000)).toBeUndefined();
    expect(loadClaps(storage, { child: "", microphone: "headset" }, 2000)).toBeUndefined();
  });

  it("knows the delay again, for the same microphone", () => {
    const storage = shelf();
    saveDelay(storage, "built in", { microphone: 0.18, output: 0.04 });
    expect(loadDelay(storage, "built in")).toEqual({ microphone: 0.18, output: 0.04 });
    expect(loadDelay(storage, "headset")).toBeUndefined();
    saveDelay(storage, "built in", { microphone: 5, output: 0.04 });
    expect(loadDelay(storage, "built in")?.microphone).toBe(0.18);
    for (const broken of ["", "null", "[]", '{"version":2}', '{"version":1,"name":"built in","microphone":"x","output":0}']) {
      storage.all.set(DELAY_STORAGE_KEY, broken);
      expect(loadDelay(storage, "built in")).toBeUndefined();
    }
  });

  it("is where the time of a game starts from, until it is measured there", () => {
    const keeper = new Timekeeper();
    expect(keeper.delayOf("claps")).toBe(DELAY_AT_START.claps);
    keeper.remindOfDevice({ microphone: 0.18, output: 0.04 });
    expect(keeper.delayOf("claps")).toBeCloseTo(0.18);
    // It may be another loudspeaker today, so the first tries are still judged kindly.
    expect(keeper.rule().learning).toContain("claps");
    keeper.setDevice({ microphone: 0.3, output: 0.2 });
    keeper.remindOfDevice({ microphone: 0.18, output: 0.04 });
    expect(keeper.delayOf("claps")).toBeCloseTo(0.3);
  });
});

describe("readAll", () => {
  const bytes = Uint8Array.from({ length: 900_000 }, (_, i) => i % 251);
  const answer = (headers: Record<string, string>) =>
    new Response(new ReadableStream({
      start(to) {
        for (let at = 0; at < bytes.length; at += 100_000) to.enqueue(bytes.slice(at, at + 100_000));
        to.close();
      },
    }), { headers });

  it("gives all bytes, and tells how many are there", async () => {
    const told: DownloadProgress[] = [];
    const all = await readAll(answer({ "Content-Length": String(bytes.length) }), (one) => told.push(one));
    // NOTE: toEqual looks at each byte on its own, which takes seconds on a busy computer.
    expect(Buffer.compare(all, bytes)).toBe(0);
    expect(told[0]).toEqual({ loaded: 0, total: 900_000 });
    expect(told.at(-1)).toEqual({ loaded: 900_000, total: 900_000 });
    expect(told.length).toBeLessThan(6);
  });

  it("does not guess how much is missing", async () => {
    const told: DownloadProgress[] = [];
    // The length is that of the compressed file, but we count what comes out of it.
    await readAll(answer({ "Content-Length": "1000", "Content-Encoding": "gzip" }), (one) => told.push(one));
    expect(told.slice(0, -1).every(({ total }) => total === undefined)).toBe(true);
  });
});
