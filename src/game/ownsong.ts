// The rules of "The fox's own song": the fox asks with two bars, the child answers with two of its own, and then hears both. Nothing is judged, so
// nobody can lose. Then it chooses by pictures: one more, or an older one, or to leave. Knows no browser. See docs/GAMES.md.

import type { Played } from "../input/played.ts";
import { type Passage, passageOf } from "../judge/passage.ts";
import { Turn } from "../judge/turn.ts";
import { placesIn, songOf, strokesOf, writeDown, type WritingOptions } from "../music/ownsong.ts";
import { finestIn, type Question, questionFor } from "../music/question.ts";
import type { Song } from "../music/song.ts";
import { mergeSongs, type OwnSong, type SongShelf } from "../progress/ownsongs.ts";
import { Listening } from "./listening.ts";
import type { Next, Part, Rules } from "./rules.ts";

/**
 * - "ask": the fox plays its two bars
 * - "answer": the child plays, whatever and whenever it likes
 * - "back": the game plays both, as they are written now
 * - "choose": by tapping a picture
 */
export type OwnStep = "ask" | "answer" | "back" | "choose";
export type OwnChoice = "new" | "leave" | OwnSong;

/** In seconds: if the child plays nothing for so long, the fox asks once more, in case nobody has understood. After some times, it just waits. */
const PATIENCE = 12;
const MOST_REMINDERS = 2;

/** As the frame drives them, and as the game shows them: whoever writes a game gets only the stage, so both share this. */
export interface OwnSongRules extends Rules {
  readonly step: OwnStep;
  /** The kept songs of this child, from the newest to the oldest. */
  readonly songs: readonly OwnSong[];
  /** So many tones or chords fit into the two bars. */
  readonly places: number;
  /** Before it begins: where the songs are kept. Without it, only until it is closed. */
  open(shelf: SongShelf | undefined): void;
  /** Only at "choose". */
  choose(choice: OwnChoice): void;
  /** Only at "answer", and if something was played: the child is done. */
  finish(): void;
}

const NOTHING: Passage = { notes: [], length: 0, beatsPerBar: 4, upbeat: 0 };
const PLAIN = { soundsFirst: false, showKeys: false, countAlong: false, wins: false, unclear: [] } as const;

/** Without a browser which keeps anything. */
function shelfInMemory(): SongShelf {
  let all: readonly OwnSong[] = [];
  let made = 0;
  return {
    get all() {
      return all;
    },
    add(song) {
      all = mergeSongs(all, [{ made: ++made, ...song }]);
    },
  };
}

export function ownSongRules(song: Song, random: () => number = Math.random): OwnSongRules {
  let shelf = shelfInMemory();
  let question: Question = questionFor(song, random);
  let part: Part;
  let step: OwnStep;
  let isDone = false;
  let reminders = 0;
  let turn: Turn | undefined;
  let chosen: OwnChoice | undefined;
  const { beatsPerBar } = question;
  const writing: WritingOptions = { beatsPerBar, finest: finestIn(song), tempo: question.tempo };
  const places = placesIn(writing);

  function ask(): void {
    const asked = songOf({ ...question, answer: [] });
    step = "ask";
    part = { ...PLAIN, do: "hear", phrase: 0, passage: passageOf(asked, [asked.phrases[0]]), song: asked, tempo: question.tempo, soundsFirst: true };
  }
  /** On the same staff, whose last two bars are still empty. */
  function answer(): void {
    step = "answer";
    part = { ...PLAIN, do: "free", phrase: 1, passage: NOTHING, song: part.song };
  }
  function playBack(own: Question & Pick<OwnSong, "answer">): void {
    const both = songOf(own);
    step = "back";
    part = { ...PLAIN, do: "hear", phrase: 0, passage: passageOf(both, both.phrases), song: both, tempo: own.tempo, soundsFirst: true };
  }
  function letChoose(): void {
    const newest = shelf.all.at(-1);
    step = "choose";
    part = { ...PLAIN, do: "free", phrase: 0, passage: NOTHING, song: part?.song ?? (newest && songOf(newest)) };
  }
  function askAnew(): void {
    question = questionFor(song, random);
    reminders = 0;
    ask();
  }
  ask();

  function onAnswer(played: readonly Played[]): "all won" | undefined {
    const notes = writeDown(played, { ...writing, question: question.question });
    if (notes.length === 0) {
      reminders++;
      ask();
      return undefined;
    }
    const own = { ...question, answer: notes };
    // Kept before it is heard, so that it is not lost if the child leaves now.
    shelf.add(own);
    playBack(own);
    return "all won";
  }

  return {
    kind: "free",
    get step() {
      return step;
    },
    get songs() {
      return [...shelf.all].reverse();
    },
    places,
    open(given) {
      if (given !== undefined) shelf = given;
      // Whoever has made one already may want to hear it.
      if (shelf.all.length > 0) {
        part = { ...part, song: undefined };
        letChoose();
      }
    },
    get next(): Next {
      return isDone ? { do: "done" } : part;
    },
    newTry() {
      turn = undefined;
      chosen = undefined;
      if (isDone) return undefined;
      if (step === "ask" || step === "back") return new Listening(part.passage, part.tempo!);
      return (turn = new Turn(
        step === "choose"
          ? { startsOf: () => [], most: Infinity, patience: Infinity }
          : { startsOf: (played) => strokesOf(played).map(({ seconds }) => seconds), most: places, patience: reminders < MOST_REMINDERS ? PATIENCE : Infinity },
      ));
    },
    hear(news) {
      if (news.what !== "end") return undefined;
      const { ending } = news;
      if (step === "answer") return onAnswer(ending.played);
      if (step === "choose") {
        if (chosen === "leave") isDone = true;
        else if (chosen === "new") askAnew();
        else if (chosen !== undefined) playBack(chosen);
      } else if (ending.open.length > 0) return "stopped";
      else if (step === "ask") answer();
      else letChoose();
      return undefined;
    },
    choose(choice) {
      if (step !== "choose") return;
      chosen = choice;
      turn?.stop();
    },
    finish() {
      if (step === "answer") turn?.stop();
    },
    isExcused: () => true,
    answer() {},
    skip() {
      if (step === "choose") isDone = true;
      else letChoose();
    },
    setTooSoft() {},
    state: undefined,
  };
}
