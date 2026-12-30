// "Fox detective, case 3: the false rhythm" (DESIGN.md, section 3): the tones are right, but in what the witness plays, one is too long or too
// short. The child claps the bars as they are written, and so catches the thief who sits at the false place. Which length is false:
// `falserhythms.ts`; what all cases have in common: `detective.ts`; when a thief is caught: `../judge/clappedcases.ts`.

import type { Found } from "../game/foxactor.ts";
import type { Game, GameEvent, GameKind } from "../game/game.ts";
import type { Part } from "../game/rules.ts";
import type { Stage } from "../game/stage.ts";
import { createThing, THINGS } from "../game/things.ts";
import type { Beat } from "../judge/beat.ts";
import type { Expected } from "../judge/passage.ts";
import type { Song } from "../music/song.ts";
import { SAYS } from "../texts.ts";
import { Detective, layer, type Place, WITNESSES } from "./detective.ts";
import { sign, type TimeSign } from "./signs.ts";
import "./falserhythm.css";

export const FALSE_RHYTHM_SAYS = { listen: SAYS.listen, turn: SAYS.turn, again: SAYS.again, found: SAYS.found };
const TEXTS = FALSE_RHYTHM_SAYS;

/** In distances of the lines, below the notes: first the bars which show how long each tone sounded, and then the answers to the claps. */
const ROOM = { above: 0, below: 3.6 } as const;
const BARS = 2.5;
const ANSWERS = 1;
const BAR = 0.8;
const PAW = 1.3;
/** A bar begins at the left edge of the head of its note, and ends a little before the next one. */
const HEAD = 0.65;
const GAP = 0.3;
/** As in case 1: from the left end of the staff, the fox waits on the clef. */
const START = 1.7;
/** In seconds. */
const READS = 1.8;
const CHEERS = 1.6;
const GOES = 2.4;
/** In beats: before the first note, the words go. */
const WORDS_GO = -0.6;

/** `tune`: from `tuneOf`, as only one hand is on the staff. */
export const falseRhythmIn = (tune: Song): GameKind => ({
  rules: "woodpecker",
  movements: ["run", "wobble", "listen", "detective"],
  things: [...WITNESSES, "paw-print"],
  room: ROOM,
  upright: true,
  make: (stage) => make(stage, tune),
});

type Answer = { what: "right" | TimeSign; note?: Expected; beat: number };

function make(stage: Stage, tune: Song): Game {
  const { fox, behind, before, element: screen } = stage;
  screen.classList.add("case-clapped");
  const detective = new Detective(stage);
  const bars = layer("rhythm-bars");
  const answered = layer("rhythm-answers");
  behind.append(bars);
  before.append(answered);
  let part: Part | undefined;
  /** As they are written. */
  let notes: readonly Expected[] = [];
  /** So many tones have sounded, so their bars are there. */
  let sounded = 0;
  /** When each of them begins, in seconds. */
  let sounding: readonly number[] = [];
  let answers: Answer[] = [];
  let beat: Beat | undefined;
  let hasWords = false;
  let isOver = false;
  let ring: HTMLElement | undefined;

  const say = (text: string) => {
    hasWords = text !== "";
    stage.say(text);
  };
  const start: Found = {
    find() {
      const line = notes.flatMap((note) => stage.lineOf(note) ?? []).at(0);
      return line && { x: line.left + START * line.lineDistance, y: Math.max(line.clef, (stage.plan?.bar ?? 0) + 0.9 * stage.foxSize) };
    },
  };

  /** From the first clue on, one sees more than the notes. */
  const isShowing = () => (part?.clues ?? 0) > 0;

  /** The note which sounds at another moment than it is written. */
  function thief(): { note: Expected; sounds: Expected } | undefined {
    const sounds = part?.sounds?.notes.find(({ index, start: at }) => Math.abs(at - notes[index].start) > 1e-6);
    return sounds && { note: notes[sounds.index], sounds };
  }

  /** Also the one after the last one of the scene, which is written there, too. */
  function nextOf(note: Expected): Expected | undefined {
    const own = notes.at(note.index + 1);
    const all = tune.phrases[part?.phrase ?? 0].notes;
    const after = own ?? all.find(({ start }) => start > note.notes[0].start + 1e-6);
    return after === undefined || "index" in after ? after : { ...note, notes: [after] };
  }

  /** The piece of a line from this note to the next one, in pixels; `undefined` if it is not to be seen now. */
  function spanOf(note: Expected): { left: number; right: number; end: number; d: number } | undefined {
    const [head, line] = [stage.placeOf(note), stage.lineOf(note)];
    if (head === undefined || line === undefined) return undefined;
    const next = nextOf(note);
    const [there, other] = next === undefined ? [] : [stage.placeOf(next), stage.lineOf(next)];
    const isBeside = there !== undefined && other?.end === line.end && other.left === line.left && there.x > head.x;
    const d = head.lineDistance;
    return { left: head.x - HEAD * d, right: isBeside ? there.x - HEAD * d : line.right, end: line.end, d };
  }

  /** In beats: from the first note on, or, for the last one, its own end. */
  const until = (note: Expected) => notes.at(note.index + 1)?.start ?? Math.max(note.start + note.length, part?.passage.length ?? 0);
  const lastBefore = (at: number) => notes.filter((note) => note.start <= at + 1e-6).at(-1) ?? notes[0];

  /** Where this moment is among the notes as they are written, on the height of the bars. */
  function placeAt(at: number, above = BARS): (Place & { d: number }) | undefined {
    const note = lastBefore(at);
    const span = note && spanOf(note);
    if (span === undefined) return undefined;
    const share = Math.max(0, Math.min(1, (at - note.start) / (until(note) - note.start)));
    return { x: span.left + share * (span.right - span.left), y: span.end - above * span.d, d: span.d };
  }

  /** So long each tone sounded: each bar should begin below its note, and only the false one does not. Over the end of a line, it goes on in the next. */
  function drawBars(isNew = false): void {
    const isShown = isOver || isShowing();
    const sounds = isShown ? (part?.sounds?.notes.slice(0, isOver ? undefined : sounded) ?? []) : [];
    const wrong = thief()?.sounds;
    bars.replaceChildren(...sounds.flatMap((tone) => {
      const end = tone.start + tone.length;
      const pieces = notes.filter((note) => note.start < end - 1e-6 && until(note) > tone.start + 1e-6);
      return pieces.flatMap((note, i) => {
        const span = spanOf(note);
        if (span === undefined) return [];
        const across = (at: number) => span.left + ((at - note.start) / (until(note) - note.start)) * (span.right - span.left);
        // NOTE: Whole pixels, or one sees a seam where two pieces meet.
        const from = Math.round(across(Math.max(tone.start, note.start)));
        const to = Math.round(across(Math.min(end, until(note))) - (i === pieces.length - 1 ? GAP * span.d : 0));
        const bar = layer("rhythm-bar");
        bar.classList.toggle("rhythm-first", i === 0);
        bar.classList.toggle("rhythm-last", i === pieces.length - 1);
        bar.classList.toggle("rhythm-wrong", tone === wrong && (isOver || part?.clues === 2));
        bar.classList.toggle("rhythm-new", isNew && tone === sounds.at(-1));
        Object.assign(bar.style, { left: `${from}px`, top: `${span.end - (BARS + BAR / 2) * span.d}px`, width: `${Math.max(2, to - from)}px`, height: `${BAR * span.d}px` });
        return [bar];
      });
    }));
  }

  function answerAt({ what, note, beat: at }: Answer): Element[] {
    const place = placeAt(note?.start ?? at, ANSWERS);
    if (place === undefined) return [];
    const point = { x: place.x + HEAD * place.d, y: place.y };
    if (what !== "right") return [sign(what, point, place.d)];
    return [createThing("paw-print", point, (PAW * place.d) / THINGS["paw-print"].size[1], "", stage.foxSize)];
  }
  const drawAnswers = () => answered.replaceChildren(...answers.flatMap(answerAt));

  /** With the last clue, a ring tells where the thief is. */
  function drawRing(): void {
    ring?.remove();
    const wrong = thief();
    const place = wrong && stage.placeOf(wrong.note);
    if (place === undefined || !(isOver || part?.clues === 2)) return;
    const { x, y, lineDistance: d } = place;
    ring = layer("game-glow");
    Object.assign(ring.style, { left: `${x - 1.25 * d}px`, top: `${y - 1.25 * d}px`, width: `${2.5 * d}px`, height: `${2.5 * d}px` });
    behind.append(ring);
  }

  function onVerdict({ how, verdict }: GameEvent & { what: "verdict" }): void {
    if (part?.do !== "play" || beat === undefined) return;
    const { result, note, seconds } = verdict;
    // NOTE: A clap which we only believe to have heard is not even shown.
    if (how === "unsure" && result === "too many") return;
    const what = how === "unsure" ? "unsure" : how === "right" ? "right" : (result as TimeSign);
    answers.push({ what, note: result === "too many" ? undefined : note, beat: beat.beatAt(seconds) });
    drawAnswers();
  }

  return {
    begin(next) {
      part = next;
      beat = undefined;
      isOver = false;
      sounded = 0;
      sounding = [];
      answers = [];
      if (next.do === "play") {
        ({ notes } = next.passage);
        detective.begin(notes, tune, next.progress);
      }
      fox.stand(start);
      fox.act(next.do === "play" ? "detective" : "listen", true);
      drawBars();
      drawAnswers();
      drawRing();
      say(next.do === "play" ? TEXTS.listen : "");
    },
    hear(event) {
      if (event.what === "sounds") {
        const { passage } = event;
        say("");
        // The fox hops with what sounds, and not with what is written: so one also sees it.
        fox.jumpAlong(passage, event.beat);
        detective.testify(passage.notes, event.beat, passage.length, {
          then() {
            // The child reads from the start. The glass stays there, as the notes turn with the beat.
            detective.lookAt(notes[0]);
            // The count-in may have begun already, and then the fox is on its way.
            if (beat === undefined || !isShowing()) fox.jumpTo(start);
          },
        });
        sounding = passage.notes.map((note) => event.beat.secondsAt(note.start));
      }
      if (event.what === "beat" && part?.do === "play") {
        ({ beat } = event);
        say(TEXTS.turn);
        // As a help, the fox shows when each clap is due.
        if (isShowing()) fox.jumpAlong(part.passage, beat);
        else fox.act("listen", true);
      }
      if (event.what === "verdict") onVerdict(event);
    },
    over(change) {
      const wrong = thief();
      detective.hush();
      if (part?.do !== "play" || change === undefined || change === "stopped" || change === "not heard" || change === "offer" || wrong === undefined) {
        say("");
        return change === "offer" ? READS : 0;
      }
      if (change !== "phrase won" && change !== "all won") {
        detective.lookAt(notes[0]);
        say(TEXTS.again);
        if (change === "same again" || change === "more help") fox.act("wobble");
        else fox.act("listen", true);
        return READS;
      }
      isOver = true;
      detective.lookAt(wrong.note);
      const there = Math.max(0, fox.jumpTo(wrong.note) - stage.now);
      say(TEXTS.found);
      detective.after(there, () => {
        answers = [];
        drawAnswers();
        drawBars();
        drawRing();
        // It sits where the tone sounded, below the notes.
        const place = placeAt(wrong.sounds.start);
        if (place !== undefined) detective.showThief(place, place.d, true);
        fox.act("cheer");
      });
      return there + GOES + (change === "all won" ? CHEERS : 0.4);
    },
    placed() {
      detective.place();
      drawBars();
      drawAnswers();
      drawRing();
    },
    draw({ now, beat: at }) {
      detective.draw(now);
      if (hasWords && beat !== undefined && at !== undefined && at > WORDS_GO && at < 0) say("");
      const count = sounding.filter((one) => one <= now).length;
      if (part?.do !== "play" || count <= sounded) return;
      sounded = count;
      drawBars(true);
    },
    end() {
      detective.end();
      screen.classList.remove("case-clapped");
    },
  };
}
