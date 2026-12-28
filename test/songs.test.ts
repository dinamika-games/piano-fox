// Every song in songs/, by merely being there. What the rules are: songs/README.md.
// `npm run song -- songs/<name>.abc` tells the same about one song.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkFolder, checkSong } from "../tools/songs/check.ts";
import { namesIn, SONGS } from "../tools/songs/folder.ts";

const names = namesIn(SONGS);
const year = new Date().getFullYear();

function expectNone(problems: string[]): void {
  // Without the stack and the comparison of arrays, which do not help who writes a song.
  if (problems.length > 0) expect.fail(`\n${problems.join("\n")}\n\nsongs/README.md explains the rules.`);
}

describe("the songs", () => {
  it("have names which fit, and each level has one", () => expectNone(checkFolder(names)));

  // There may be none.
  for (const name of names.filter((name) => name.endsWith(".abc"))) {
    it(`${name} is right`, () => expectNone(checkSong(`songs/${name}`, readFileSync(join(SONGS, name), "utf8"), year)));
  }
});
