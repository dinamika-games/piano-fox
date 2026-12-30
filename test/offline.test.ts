// The game without a connection: docs/OFFLINE.md. In Chrome, with a server which is really stopped: tools/game/offline.mjs.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { build, type Rolldown } from "vite";
import { beforeAll, describe, expect, it } from "vitest";
import { deleteOthers, type Keeping, keepFiles, NoRoom } from "../src/keep/offline.ts";
import { cacheNameOf, forLanguage, type OfflineList, placeOf } from "../src/keep/offlinelist.ts";
import { offline, usedBy } from "../tools/offline/plugin.ts";

const SCOPE = "https://example.org/piano-fox/";
const hashOf = (content: string | Uint8Array) => `sha256-${createHash("sha256").update(content).digest("base64")}`;
const listOf = (files: Record<string, string>): OfflineList => ({ version: "1", files: Object.fromEntries(Object.entries(files).map(([name, content]) => [name, [hashOf(content), content.length]])) });

/** Stands in for one of the browser. */
class MadeUpCache {
  readonly all = new Map<string, Response>();
  /** So many can be stored. */
  room = Infinity;
  keys = async () => [...this.all.keys()].map((url) => ({ url }) as Request);
  put = async (place: RequestInfo | URL, answer: Response) => {
    if (this.all.size >= this.room) throw new DOMException("full", "QuotaExceededError");
    this.all.set(String(place), answer);
  };
  delete = async (place: RequestInfo | URL) => this.all.delete(typeof place === "object" && "url" in place ? place.url : String(place));
  match = async (place: string) => this.all.get(place)?.clone();
}

const FILES = { "./": "the page", "assets/a.js": "a long program", "b.json": "{}" };

function setting(served: Record<string, string>, more: Partial<Keeping> = {}) {
  const asked: string[] = [];
  const shares: number[] = [];
  const cache = new MadeUpCache();
  const keeping: Keeping = {
    scope: SCOPE,
    cache,
    async fetch(address, { cache }) {
      const name = address.slice(SCOPE.length) || "./";
      asked.push(`${name} ${cache}`);
      if (served[name] === undefined) return new Response("", { status: 404 });
      return new Response(served[name], { headers: { "Content-Type": "text/x", "Content-Encoding": "gzip", "Content-Length": "1" } });
    },
    estimate: async () => ({}),
    isFree: async () => {},
    onProgress: (share) => shares.push(share),
    ...more,
  };
  return { keeping, cache, asked, shares };
}

describe("keeping the files", () => {
  it("loads all of them, the small ones first", async () => {
    const { keeping, cache, asked, shares } = setting(FILES);
    await keepFiles(listOf(FILES), keeping);
    expect(asked).toEqual(["b.json default", "./ default", "assets/a.js default"]);
    const page = (await cache.match(placeOf(SCOPE, hashOf("the page"))))!;
    expect([await page.text(), page.headers.get("Content-Type"), page.headers.get("Content-Encoding"), page.headers.get("Content-Length")]).toEqual(["the page", "text/x", null, "8"]);
    expect(shares[0]).toBe(0);
    expect(shares.at(-1)).toBe(1);
    expect(shares).toEqual([...shares].sort((a, b) => a - b));
  });

  it("goes on where it was broken off, and loads for an update only what is new", async () => {
    const { "assets/a.js": _, ...some } = FILES;
    const { keeping, cache, asked } = setting(some);
    await expect(keepFiles(listOf(FILES), keeping)).rejects.toThrow("assets/a.js");
    expect(cache.all.size).toBe(2);
    asked.length = 0;
    await keepFiles(listOf({ ...some, "c.js": "the page" }), keeping);
    expect(asked).toEqual([]);
  });

  it("takes no file of another version, neither from the browser nor from the server", async () => {
    const { keeping, cache, asked } = setting({ ...FILES, "b.json": "[]" });
    await expect(keepFiles(listOf(FILES), keeping)).rejects.not.toBeInstanceOf(NoRoom);
    expect(asked).toEqual(["b.json default", "b.json reload"]);
    expect(cache.all.size).toBe(0);
  });

  it("gives back the room which it took, if there is not enough", async () => {
    const { keeping, cache } = setting(FILES);
    cache.all.set("before", new Response());
    cache.room = 2;
    await expect(keepFiles(listOf(FILES), keeping)).rejects.toBeInstanceOf(NoRoom);
    expect([...cache.all.keys()]).toEqual(["before"]);
  });

  it("does not even begin if the browser tells that there is too little", async () => {
    const { keeping, asked } = setting(FILES, { estimate: async () => ({ quota: 40e6, usage: 0 }) });
    await expect(keepFiles(listOf(FILES), keeping)).rejects.toBeInstanceOf(NoRoom);
    expect(asked).toEqual([]);
  });

  it("deletes what is left of other versions, and nothing else", async () => {
    const { keeping, cache } = setting({ ...FILES, "old.js": "old" });
    await keepFiles(listOf({ ...FILES, "old.js": "old" }), keeping);
    await deleteOthers(listOf(FILES), keeping);
    expect([...cache.all.keys()].sort()).toEqual(Object.values(FILES).map((content) => placeOf(SCOPE, hashOf(content))).sort());
  });

  it("takes only the voice of the chosen language", () => {
    const { files } = forLanguage(listOf({ ...FILES, "voice/en/turn.mp3": "Your turn!", "voice/de/turn.mp3": "Du bist dran!" }), "de");
    expect(Object.keys(files).sort()).toEqual([...Object.keys(FILES), "voice/de/turn.mp3"].sort());
  });

  it("waits while a game is played", async () => {
    let go = () => {};
    const { keeping, asked } = setting(FILES, { isFree: () => new Promise((resolve) => (go = resolve)) });
    void keepFiles(listOf({ "b.json": "{}" }), keeping);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(asked).toEqual([]);
    go();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(asked).toHaveLength(1);
  });
});

// ------------------------------------------------------------------ the service worker

const WORKER = readFileSync(new URL("../tools/offline/worker.js", import.meta.url), "utf8");

/** Runs the real one, in a made-up browser. */
function worker(files: Record<string, string>, cache: MadeUpCache, pages: string[] = [SCOPE], locks: object | undefined = { request: async (_: string, __: object, act: (lock: object | null) => unknown) => act({}) }) {
  const { files: list } = listOf(files);
  const handlers = new Map<string, (event: object) => void>();
  const done: string[] = [];
  const fetched: [string, string | undefined][] = [];
  const clients = pages.map((url, i) => ({ id: String(i), url }));
  runInNewContext(`const VERSION = "1"; const FILES = ${JSON.stringify(list)};\n${WORKER}`, {
    URL, Response, navigator: { locks },
    caches: { open: async (name: string) => (expect(name).toBe(cacheNameOf(SCOPE)), cache) },
    fetch: async (what: string | Request, more?: RequestInit) => (fetched.push([typeof what === "string" ? what : what.url, more?.integrity]), new Response("from the server")),
    self: {
      registration: { scope: SCOPE },
      clients: { matchAll: async () => clients, get: async (id: string) => clients.find((one) => one.id === id), claim: async () => done.push("claim") },
      skipWaiting: async () => done.push("skipWaiting"),
      addEventListener: (name: string, handler: (event: object) => void) => handlers.set(name, handler),
    },
  });
  const send = async (name: string, event: object = {}) => {
    let work: Promise<unknown> | undefined;
    handlers.get(name)!({ ...event, waitUntil: (one: Promise<unknown>) => (work = one), respondWith: (one: Promise<unknown>) => (work = one) });
    return work;
  };
  return {
    done, fetched,
    install: () => send("install"),
    activate: () => send("activate"),
    get: async (path: string, { clientId = "0", mode = "cors", method = "GET", cache = "default" } = {}) => ((await send("fetch", { clientId, request: { url: new URL(path, SCOPE).href, mode, method, cache } })) as Response | undefined)?.text(),
    async tell(data: object) {
      let answer: unknown;
      await send("message", { data, ports: [{ postMessage: (one: unknown) => (answer = one) }] });
      return answer;
    },
  };
}

async function filled(files: Record<string, string>) {
  const { keeping, cache } = setting(files);
  await keepFiles(listOf(files), keeping);
  return cache;
}

describe("the service worker", () => {
  it("is installed only when the page has kept all", async () => {
    await expect(worker(FILES, new MadeUpCache()).install()).rejects.toThrow("Not all");
    await expect(worker(FILES, await filled(FILES)).install()).resolves.toBeUndefined();
    await expect(worker({ ...FILES, "new.js": "new" }, await filled(FILES)).install()).rejects.toThrow("Not all");
    // Another language.
    await expect(worker({ ...FILES, "voice/de/turn.mp3": "Du bist dran!" }, await filled(FILES)).install()).resolves.toBeUndefined();
  });

  it("answers with the files of its version, also with an address of a level", async () => {
    const { get, fetched } = worker(FILES, await filled(FILES));
    for (const page of ["./", "index.html", "?level=2-03&language=en"]) expect(await get(page, { mode: "navigate", clientId: "" })).toBe("the page");
    expect(await get("b.json")).toBe("{}");
    expect(fetched).toEqual([]);
  });

  it("leaves all else to the browser", async () => {
    const { get, fetched } = worker(FILES, await filled(FILES));
    for (const path of ["offline.json", "sw.js", "games.html", "/other-game/b.json", "constructor", "https://example.com/piano-fox/b.json"]) expect(await get(path), path).toBeUndefined();
    expect(await get("b.json", { method: "POST" })).toBeUndefined();
    // The page fetches the file of a newer version.
    expect(await get("b.json", { cache: "reload" })).toBeUndefined();
    expect(fetched).toEqual([]);
  });

  it("gives no kept file to the pages for the developers, which may be newer", async () => {
    const { get } = worker(FILES, await filled(FILES), [SCOPE, `${SCOPE}games.html`, `${SCOPE}assets/a.js`, `blob:${SCOPE}1`]);
    expect(await get("b.json", { clientId: "1" })).toBe("from the server");
    expect(await get("b.json", { clientId: "2" })).toBe("{}");
    expect(await get("b.json", { clientId: "3" })).toBe("{}");
  });

  it("takes a lost file from the server only if it is the same", async () => {
    const cache = await filled(FILES);
    cache.all.delete(placeOf(SCOPE, hashOf("{}")));
    const { get, fetched } = worker(FILES, cache);
    await get("b.json");
    expect(fetched).toEqual([[`${SCOPE}b.json`, hashOf("{}")]]);
  });

  it("deletes nothing by itself, as a page may still need it", async () => {
    const cache = await filled({ ...FILES, "old.js": "old" });
    const { install, activate } = worker(FILES, cache);
    await install();
    await activate();
    expect(cache.all.size).toBe(4);
  });

  it("takes over only when no page goes on, and tells it only when it is in charge", async () => {
    const cache = await filled(FILES);
    const one = worker(FILES, cache);
    let answer: unknown;
    const told = one.tell({ what: "take over" }).then((said) => (answer = said));
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect([one.done, answer]).toEqual([["skipWaiting"], undefined]);
    await one.activate();
    await told;
    expect(answer).toBe(true);
    const others = {
      "a page goes on": worker(FILES, cache, [SCOPE], { request: async (_: string, __: object, act: (lock: null) => unknown) => act(null) }),
      "another tab": worker(FILES, cache, [SCOPE, `${SCOPE}?level=1-01`]),
      "no locks": worker(FILES, cache, [SCOPE], null as never),
    };
    for (const [why, other] of Object.entries(others)) expect([await other.tell({ what: "take over" }), other.done], why).toEqual([false, []]);
  });

  it("serves the first page only if that is of its version and alone", async () => {
    const cache = await filled(FILES);
    const one = worker(FILES, cache);
    expect(await one.tell({ what: "version" })).toBe("1");
    await one.tell({ what: "claim", version: "0" });
    expect(one.done).toEqual([]);
    await one.tell({ what: "claim", version: "1" });
    expect(one.done).toEqual(["claim"]);
    const two = worker(FILES, cache, [SCOPE, `${SCOPE}?level=1-01`]);
    await two.tell({ what: "claim", version: "1" });
    expect(two.done).toEqual([]);
    const other = worker(FILES, cache, [SCOPE, "https://example.org/other-game/"]);
    await other.tell({ what: "claim", version: "1" });
    expect(other.done).toEqual(["claim"]);
  });
});

// ------------------------------------------------------------------ the build

const ROOT = fileURLToPath(new URL("..", import.meta.url));
async function built(plugins: Parameters<typeof build>[0] = {}) {
  const { output } = (await build({ root: ROOT, logLevel: "silent", ...plugins, build: { write: false } })) as Rolldown.RolldownOutput;
  return new Map(output.map((file) => [file.fileName, file.type === "chunk" ? file.code : file.source]));
}

describe("the build", () => {
  let files: Map<string, string | Uint8Array>;
  let list: OfflineList;
  beforeAll(async () => {
    files = await built();
    list = JSON.parse(String(files.get("offline.json")));
  });

  it("lists all which the game needs, and nothing which only the developers do", () => {
    const names = Object.keys(list.files).join("\n");
    for (const wanted of [/^\.\/$/m, /5-10-.*\.js/, /worker-.*\.js/, /ort-wasm.*\.wasm/, /ort-wasm.*\.mjs/, /capture\.worklet/, /\.css$/m, /en-.*\.js/, /^network\/piano\.onnx$/m, /^voice\/en\//m, /^fox\/run\.json$/m, /^sounds\/piano\.flac$/m, /^manifest\.webmanifest$/m]) expect(names).toMatch(wanted);
    for (const unwanted of [/\.md$/m, /\.html$/m, /developer/, /recorder/, /^sw\.js$/m]) expect(names).not.toMatch(unwanted);
  });

  it("knows each file by its right hash", () => {
    for (const [name, [hash, bytes]] of Object.entries(list.files)) {
      const content = files.get(name === "./" ? "index.html" : name) ?? readFileSync(new URL(`../public/${name}`, import.meta.url));
      expect([hashOf(content), Buffer.byteLength(content)], name).toEqual([hash, bytes]);
    }
    expect(String(files.get("sw.js"))).toContain(JSON.stringify(list.files));
  });

  it("tells the page its version, but not those for the developers", () => {
    expect(String(files.get("index.html"))).toContain(`<meta name="piano-fox-version" content="${list.version}" />`);
    expect(String(files.get("games.html"))).not.toContain("piano-fox-version");
  });

  it("can switch it off", async () => {
    // As the switch in vite.config.ts does.
    const plugin = offline(false);
    const emitted: { fileName?: string; source?: unknown }[] = [];
    (plugin.generateBundle as { handler(this: object, ...more: unknown[]): void }).handler.call({ emitFile: (file: object) => emitted.push(file) }, {}, {});
    expect(emitted.map(({ fileName }) => fileName)).toEqual(["sw.js"]);
    expect(emitted[0].source).toContain("unregister");
  });

  it("follows the names in the files", () => {
    const texts: Record<string, string> = { "index.html": "a-1.js", "assets/a-1.js": "import('./b-1.js')", "assets/b-1.js": "index.html other.html", "assets/c-1.js": "a-1.js", "other.html": "c-1.js" };
    expect(usedBy("index.html", Object.keys(texts), (name) => texts[name])).toEqual(["index.html", "assets/a-1.js", "assets/b-1.js"]);
  });
});

describe("the manifest", () => {
  it("has icons which exist, in their true size, and works in a sub-directory", () => {
    const { icons, start_url, scope } = JSON.parse(readFileSync(new URL("../public/manifest.webmanifest", import.meta.url), "utf8")) as { icons: { src: string; sizes: string }[]; start_url: string; scope: string };
    expect([start_url, scope]).toEqual(["./", "./"]);
    for (const { src, sizes } of icons) {
      const file = readFileSync(new URL(`../public/${src}`, import.meta.url));
      // NOTE: Without Git LFS, there is only its pointer.
      if (file.subarray(1, 4).toString() === "PNG") expect(`${file.readUInt32BE(16)}x${file.readUInt32BE(20)}`, src).toBe(sizes);
    }
  });
});
