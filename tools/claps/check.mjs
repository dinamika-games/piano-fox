// How well the classifier of the game works on the scenes of scenes.mjs:
//
//     node tools/claps/check.mjs [--held]
//
// NOTE: Without --held, these are the people from whom it learned, so the numbers are too good;
// train.mjs tells the honest ones. The part --held was used once, on 2026-12-28, when all was
// chosen. Whoever changes the classifier after that needs new sounds to check it.

import { printAll, readScenes } from "./judge.mjs";

printAll(readScenes(process.argv.includes("--held") ? "held" : "study"));
