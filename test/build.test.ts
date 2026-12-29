// The page as it is built, since the policy exists only in the build.

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build, type Rolldown } from "vite";
import { beforeAll, describe, expect, it } from "vitest";

// Also the one for recordings: that nothing is sent is a promise there.
describe.each(["index.html", "test.html", "record.html", "notes.html", "sounds.html", "fox.html", "beat.html", "games.html"])("the built page %s", (name) => {
  let html = "";
  let names: string[] = [];

  beforeAll(async () => {
    const result = (await build({
      root: fileURLToPath(new URL("..", import.meta.url)),
      logLevel: "silent",
      build: { write: false },
    })) as Rolldown.RolldownOutput;
    names = result.output.map((file) => file.fileName);
    const page = result.output.find((file) => file.fileName === name);
    if (page?.type !== "asset") throw new Error(`There is no ${name} in the build.`);
    html = String(page.source).replaceAll("&#39;", "'");
  }, 60000);

  it("allows only its own scripts and connections, before anything is loaded", () => {
    const policy = html.indexOf('http-equiv="Content-Security-Policy"');
    expect(policy).toBeGreaterThan(-1);
    expect(policy).toBeLessThan(html.indexOf("<script"));
    expect(html).toContain("script-src 'self' 'wasm-unsafe-eval'");
    expect(html).toContain("connect-src 'self' data: blob:");
  });

  it("loads its files relative to itself, so that it runs in a sub-directory of GitHub Pages", () => {
    const sources = [...html.matchAll(/<(?:script|link)[^>]*\s(?:src|href)="([^"]+)"/g)].map((match) => match[1]);
    const files = sources.filter((source) => !source.startsWith("data:"));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) expect(file).toMatch(/^\.\//);
  });

  it("has icons which exist", () => {
    const icons = [...html.matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]*href="\.\/([^"]+)"/g)].map((match) => match[1]);
    expect(icons).toHaveLength(5);
    // Vite copies `public/` as it is.
    for (const icon of icons) expect(existsSync(new URL(`../public/${icon}`, import.meta.url)), icon).toBe(true);
  });

  it("has neither the painting nor the 3D model from dev/", () => {
    expect(names.filter((name) => /\.(blend|glb|png)$/.test(name))).toEqual([]);
    expect(existsSync(new URL("../public/dev", import.meta.url))).toBe(false);
  });
});
