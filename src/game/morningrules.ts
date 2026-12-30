// The rules of the morning round: those of a song, for one phrase after the other, each a song of its own. A phrase is tried without help only. As soon as it
// would need some, or an offer would come, it is let go: this is no lesson, and the phrase comes back another day. Nothing is judged in another way than in "The
// run". Knows no browser. Why so: docs/SESSIONS.md, "The morning round".

import type { Song } from "../music/song.ts";
import type { RepetitionState } from "../judge/repetition.ts";
import type { Next, Rules } from "./rules.ts";

export interface MorningState {
  /** One for each phrase which is over, as in `RepetitionState`; `skipped`: it was let go. */
  finished: { mistakes: number; skipped?: true }[];
}

export function morningRules(pieces: readonly Song[], rulesOf: (piece: Song) => Rules): Rules {
  const finished: MorningState["finished"] = [];
  const own = pieces.map(rulesOf);
  const now = () => own.at(finished.length);
  const stateOf = (rules: Rules) => rules.state as RepetitionState;
  /** Returns whether the phrase was let go. */
  function letGoIfHard(rules: Rules): boolean {
    const { stage, mistakes } = stateOf(rules);
    if (stage === "as written" && rules.next.do !== "offer") return false;
    finished.push({ mistakes, skipped: true });
    return true;
  }
  return {
    kind: "morning",
    get next(): Next {
      const next = now()?.next;
      const song = pieces.at(finished.length);
      if (next === undefined || next.do === "done" || song === undefined) return { do: "done" };
      return { ...next, ...(next.do === "offer" ? {} : { song }), progress: { won: finished.length, of: pieces.length } };
    },
    newTry: (time) => now()?.newTry(time),
    hear(news) {
      const rules = now();
      const change = rules?.hear(news);
      if (rules === undefined || news.what !== "end") return change;
      if (change === "all won") {
        finished.push({ mistakes: stateOf(rules).finished[0].mistakes });
        return finished.length === pieces.length ? "all won" : "phrase won";
      }
      return change !== undefined && letGoIfHard(rules) ? "let go" : change;
    },
    isExcused: (verdict) => now()?.isExcused(verdict) ?? true,
    answer: (answer) => now()?.answer(answer),
    skip() {
      if (now() !== undefined) finished.push({ mistakes: 0, skipped: true });
    },
    setTooSoft() {},
    get state(): MorningState {
      return { finished: [...finished] };
    },
  };
}
