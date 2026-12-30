// Makes `sw.js` and `offline.json` for the built page: which files belong to the game, and their hashes. See docs/OFFLINE.md.

import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";
import { type OfflineList, VERSION_NAME } from "../../src/keep/offlinelist.ts";

const PAGE = "index.html";
const read = (name: string) => readFileSync(new URL(name, import.meta.url), "utf8");
const hashOf = (content: string | Uint8Array) => `sha256-${createHash("sha256").update(content).digest("base64")}`;

/** `isOn: false` takes the service worker away from all who have it. */
export function offline(isOn: boolean): Plugin {
  let publicDir = "";
  return {
    name: "offline",
    configResolved(config) {
      ({ publicDir } = config);
    },
    // Whoever had a built page open at the same address before would otherwise still see that one.
    configureServer({ middlewares }) {
      middlewares.use("/sw.js", (_request, response) => {
        response.setHeader("Content-Type", "text/javascript");
        response.end(read("switchedoff.js"));
      });
    },
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        if (!isOn) return void this.emitFile({ type: "asset", fileName: "sw.js", source: read("switchedoff.js") });
        const page = bundle[PAGE];
        if (page?.type !== "asset") throw new Error(`There is no ${PAGE} in the build.`);
        const contentOf = (name: string) => {
          const file = bundle[name];
          return file.type === "chunk" ? file.code : file.source;
        };
        const files: OfflineList["files"] = {};
        const add = (path: string, content: string | Uint8Array) => (files[path] = [hashOf(content), Buffer.byteLength(content)]);
        for (const name of usedBy(PAGE, Object.keys(bundle), (name) => (/\.(html|m?js|css)$/.test(name) ? Buffer.from(contentOf(name)).toString() : ""))) add(name === PAGE ? "./" : name, contentOf(name));
        for (const name of readdirSync(publicDir, { recursive: true, withFileTypes: true }).filter((one) => one.isFile() && !one.name.endsWith(".md")).map((one) => join(one.parentPath, one.name))) {
          add(name.slice(publicDir.length + 1).replaceAll("\\", "/"), readFileSync(name));
        }
        // The page tells its own version, so that no page gets files of another one.
        const version = createHash("sha256").update(JSON.stringify(files)).digest("hex").slice(0, 16);
        page.source = String(page.source).replace("</head>", `  <meta name="${VERSION_NAME}" content="${version}" />\n  </head>`);
        add("./", page.source);
        this.emitFile({ type: "asset", fileName: "offline.json", source: JSON.stringify({ version, files } satisfies OfflineList) });
        this.emitFile({ type: "asset", fileName: "sw.js", source: `const VERSION = ${JSON.stringify(version)};\nconst FILES = ${JSON.stringify(files)};\n${read("worker.js")}` });
      },
    },
  };
}

/** What the page can ever load: all whose names stand in its files, and so on. So nothing is kept which only the pages for the developers need. */
export function usedBy(start: string, names: readonly string[], textOf: (name: string) => string): string[] {
  const found = new Set([start]);
  for (const name of found) {
    const text = textOf(name);
    for (const other of names) if (!found.has(other) && !other.endsWith(".html") && text.includes(other.slice(other.lastIndexOf("/") + 1))) found.add(other);
  }
  return [...found];
}
