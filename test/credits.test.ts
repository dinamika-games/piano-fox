// The credits on the page for the parents (`src/credits.ts`) against the notices of the files which are published.

import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CREDITS, LICENSES } from "../src/credits.ts";

const PUBLIC = new URL("../public/", import.meta.url);
const noticeOf = (folder: string) => readFileSync(new URL(`${folder}/NOTICE.md`, PUBLIC), "utf8");

describe("the credits", () => {
  it.each(CREDITS)("name $title as its notice does, with its license", ({ by, title, link, license, folder }) => {
    const notice = noticeOf(folder);
    expect(notice).toContain(title);
    // Our own notices do not lead to ourselves.
    if (by !== "Dinamika Games") expect(notice).toContain(link);
    if (license !== "MIT") expect(notice).toContain(LICENSES[license]);
  });

  it("name all whom the notice of the voices asks to name", () => {
    const asked = /## The credits\n(.*?)\n## /s.exec(noticeOf("voice"))![1];
    const links = [...asked.matchAll(/\]\((https[^)]+)\)/g)].map(([, link]) => link).filter((link) => !link.includes("creativecommons.org"));
    expect(links.length).toBeGreaterThan(4);
    for (const link of links) expect(CREDITS.map((one) => one.link)).toContain(link);
  });

  it("know all folders which have a notice", () => {
    const own = ["burrow", "fox", "meadow", "mountain", "river", "stones", "things", "village"];
    const folders = readdirSync(PUBLIC, { withFileTypes: true }).filter((one) => one.isDirectory() && readdirSync(new URL(`${one.name}/`, PUBLIC)).includes("NOTICE.md"));
    expect(folders.map(({ name }) => name).sort()).toEqual([...own, "network", "voice"].sort());
    for (const folder of own) expect(noticeOf(folder)).toContain("Dinamika Games");
  });
});
