// Where the songs are.

import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const SONGS = fileURLToPath(new URL("../../songs/", import.meta.url));

/** All names in the folder, also of what is no song, so that a wrong name is noticed. */
export function namesIn(folder: string): string[] {
  // What begins with a dot belongs to the system, such as ".DS_Store".
  return readdirSync(folder).filter((name) => !name.startsWith("."));
}
