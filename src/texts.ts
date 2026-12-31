// The texts of the game, in the language which was chosen: `texts/en.ts` or one beside it, where they are translated (docs/LANGUAGES.md). Here
// stands only which phrase the fox says when, as that is the same in all languages. The pages for the developers have `developertexts.ts`.
//
// NOTE: The language has to be chosen before this is loaded, see `language/current.ts`.

import type { Platform, Problem } from "./input/problems.ts";
import type { Trouble } from "./judge/doubt.ts";
import { currentTexts } from "./language/current.ts";
import { fullNameOf } from "./language/notenames.ts";
import type { Stories } from "./stories/names.ts";

export { fill, fillCounted } from "./language/fill.ts";

const texts = currentTexts();

/** Without a voice in this language, all is only shown; it is never spoken in another one. */
export const { hasVoice } = texts;

/** All which the fox says aloud, and nothing else is spoken. */
export const SAYS = texts.says;

export interface ProblemText {
  title: string;
  /** What to do, in this order; the same everywhere, or for each platform. */
  steps: readonly string[] | Readonly<Record<Platform, readonly string[]>>;
}
export const PROBLEM_TEXTS: Readonly<Record<Problem, ProblemText>> = texts.problems;

/**
 * For the games, when we are not sure (`src/judge/doubt.ts`), for an adult, and only shown. They speak of what may help, never of what the
 * child did wrong, since we do not know it.
 */
export const TROUBLE_TEXTS: Readonly<Record<Trouble, string>> = texts.trouble;
/** What to do at an offer, `why: "not sure"`. */
export const TROUBLE_OFFER_TEXTS = texts.troubleOffer;

// NOTE: In all of the following, `says` and what is from `SAYS` is spoken, all else is only shown. "" says nothing: the picture tells enough.

/** The screens "Hello, piano!" and "Hello, hands!", in `src/hello/`. */
export const HELLO_TEXTS = {
  ...texts.hello,
  says: {
    /** Whatever only an adult can do; what it is stands below. */
    adult: SAYS.adult,
    turn: SAYS.turn,
    /** At the next key: the light moves on, and the fox is glad. */
    next: "",
    again: SAYS.again,
    louder: SAYS.louder,
  },
};

/** What the page is doing while one waits, `src/game/waiting.ts`. */
export const WAITING_TEXTS = texts.waiting;

/** Around every game, in `src/game/gamepage.ts`. */
export const GAME_TEXTS = {
  ...texts.game,
  /** Something is won already. */
  asksAgain: SAYS.anew,
  offer: SAYS.offer,
  done: SAYS.well,
  ready: SAYS.clap,
  /** On a digital piano. */
  readyByKey: SAYS.play,
};

/** The screen of the level, `src/level/`: the fox stands on the next picture. */
export const LEVEL_TEXTS = {
  ...texts.level,
  says: {
    go: SAYS.tap,
    closed: SAYS.closed,
    star: SAYS.star,
    /** Nothing is left for now; a moon at the third star tells that it comes on another day. */
    done: SAYS.well,
  },
};

/** The map, `src/map/`: the fox stands on the next level. */
export const MAP_TEXTS = {
  ...texts.map,
  says: LEVEL_TEXTS.says,
  /** Over the morning round. It comes whenever the child sits down, so it greets only if it is morning. */
  round: { morning: SAYS.morning, later: SAYS.tap },
  /** When the fox yawns. */
  yawns: SAYS.pause,
};

/** Before and after a level, `src/stories/`; not in every language yet. */
export const STORIES: Stories = texts.stories ?? {};

/** The notebook of the detective, `src/notebook/`. */
export const NOTEBOOK_TEXTS = texts.notebook;

/** The first screen for several children, and the colours of the fox, `src/who/`. */
export const WHO_TEXTS = {
  ...texts.who,
  says: {
    who: SAYS.fox,
    colours: SAYS.colours,
    delete: SAYS.adult,
  },
};

/** For an adult: the home screen of an iPhone or iPad, `src/keep/homepage.ts`. */
export const HOME_TEXTS = texts.home;
/** Backing up and restoring, `src/backup/`. */
export const BACKUP_TEXTS = texts.backup;
/** The page for the parents, `src/parents/`. */
export const PARENTS_TEXTS = texts.parents;
/** The help in all games, `src/game/help.ts`. */
export const HELP_TEXTS = texts.help;
/** The corner with the tone heard last, `src/game/heardcorner.ts`. */
export const HEARD_TEXTS = texts.heard;
/** What belongs to the voice, `src/voice/`. */
export const VOICE_TEXTS = texts.voice;
/** The visible beat of all games. */
export const BEAT_TEXTS = texts.beat;

// NOTE: For the games: whatever is not in one of these is told by a picture or a movement alone.

/** The game "Stepping stones", `src/games/steppingstones.ts`. */
export const STONES_TEXTS = {
  begin: SAYS.turn,
  waits: SAYS.turn,
  /** After a wrong tone: where the right one is, on the keys. */
  left: SAYS.left,
  right: SAYS.right,
  won: SAYS.well,
};

/** The game "Hurdles", `src/games/hurdles.ts`. Nothing is said while the child claps. */
export const HURDLES_TEXTS = {
  begin: SAYS.clap,
  beginByKey: SAYS.play,
  /** The first mistake of a try. The signs below the notes show each of them. */
  mistakes: { "too early": SAYS.early, "too late": SAYS.late, missing: "", "too many": "" },
  won: SAYS.well,
};

/** The game "The run", `src/games/therun.ts`. Nothing is said while the child plays. */
export const RUN_TEXTS = {
  begin: SAYS.turn,
  listen: SAYS.listen,
  now: SAYS.turn,
  /** After a mistake, or if we were not sure. What it was, the notes and the signs show. */
  again: SAYS.again,
  /** A step is done, but not yet all of it. */
  won: SAYS.well,
  allWon: SAYS.well,
};

/** "Listen", `src/games/listen.ts`: nobody has to do anything. `hear`: for each time. */
export const LISTEN_TEXTS = { ...RUN_TEXTS, hear: [SAYS.listen, SAYS.clap, SAYS.sing], heard: "" };

/** "The concert", `src/games/concert.ts`. */
export const CONCERT_TEXTS = { ...RUN_TEXTS, won: SAYS.bravo, allWon: SAYS.bravo, hear: [SAYS.listen], heard: SAYS.bravo };

/** The game "Hide and seek", `src/games/hideandseek.ts`. The fox says each of them once in a game, and no more. */
export const HIDE_TEXTS = {
  ...texts.hide,
  listen: SAYS.who,
  empty: SAYS.empty,
  won: SAYS.found,
  allWon: SAYS.all,
};

/** The buttons of the game "The fox's own song", `src/games/ownsong.ts`; `older` also for others which sound one of several songs. */
export const OWN_TEXTS = texts.own;

/** The name of a key from its MIDI number, with that of its octave: 60 is C4, the middle C. */
export const keyName = (key: number): string => fullNameOf(key, texts.notes);

/** Without the number of the octave: 60 is C. */
export const noteName = (key: number): string => texts.notes[key % 12];
