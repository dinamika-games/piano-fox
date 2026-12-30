import { raft, RAFT_SAYS } from "../../games/raft.ts";
import { ridesOf } from "../../games/river.ts";
import type { Offer } from "../offers.ts";
import { RIVER } from "../signs.ts";

// Between the hands above and the signs in the corners below.
const LOGS = '<path fill="#c4915c" stroke-width="2" d="M24 57H72Q77 57 77 61.500T72 66H24Q19 66 19 61.500T24 57Z"/><path fill="#c4915c" stroke-width="2" d="M29 66H67Q72 66 72 70.500T67 75H29Q24 75 24 70.500T29 66Z"/><path fill="none" stroke="#f0dfb8" stroke-width="3" d="M35 58V74M61 58V74"/>';
const PADDLE = '<path fill="none" stroke-width="3" d="M84 34L70 72"/><path fill="#a86b40" stroke-width="2" d="M73 67L63 84Q69 89 74 83L77 69Z"/>';
const FOG = '<path fill="#fff" stroke="#8a7a6c" stroke-width="1.5" d="M67 47a7 7 0 0 1 6-11 11 11 0 0 1 19-3 9 9 0 0 1 16 3V54H74a7 7 0 0 1-7-7Z"/>';

export default {
  picture: { things: [], ground: RIVER, notes: `${LOGS}${FOG}${PADDLE}`, claps: true },
  says: RAFT_SAYS,
  make(song) {
    const { song: beats, fogs } = ridesOf(song);
    return { game: raft, rules: { kind: "clapping", song: beats, fogs } };
  },
} satisfies Offer;
