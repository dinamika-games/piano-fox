// The page as it is built, since the policy exists only in the build.

import { fileURLToPath } from "node:url";
import { build, type Rolldown } from "vite";
import { beforeAll, describe, expect, it } from "vitest";

// Also the one for recordings: that nothing is sent is a promise there.
describe.each(["index.html", "record.html", "notes.html", "sounds.html"])("the built page %s", (name) => {
  let html = "";

  beforeAll(async () => {
    const result = (await build({
      root: fileURLToPath(new URL("..", import.meta.url)),
      logLevel: "silent",
      build: { write: false },
    })) as Rolldown.RolldownOutput;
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
});
