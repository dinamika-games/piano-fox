// "The fox's own song" (DESIGN.md, section 3): the fox asks with two bars, the child answers with two of its own, on any tones. For each tone, a
// flower opens in its empty bars, and the fox jumps there. Then the notes stand there instead, and the fox and its friends dance to all of it.
// Why so: docs/GAMES.md.

import type { Found } from "../game/foxactor.ts";
import { wantsLessMotion } from "../game/foxpictures.ts";
import type { Game, GameKind } from "../game/game.ts";
import { ICONS } from "../game/icons.ts";
import type { OwnSongRules } from "../game/ownsong.ts";
import type { Stage } from "../game/stage.ts";
import type { Played } from "../input/played.ts";
import type { Hand } from "../music/abc.ts";
import { strokesOf } from "../music/ownsong.ts";
import { hasHeart } from "../progress/ownsongs.ts";
import type { LinePlace } from "../music/sheet.ts";
import { addTo } from "../dom.ts";
import { lineOf } from "../judge/distance.ts";
import { fill, GAME_TEXTS, OWN_TEXTS as TEXTS, RUN_TEXTS, SAYS } from "../texts.ts";
import { FRIEND_COUNT, FRIEND_THINGS, Friends } from "./friends.ts";
import { flower, runOver, theRun } from "./therun.ts";
import { pictureOf } from "./songpicture.ts";
import "./ownsong.css";

/** In distances of the lines, from the left end of a staff: the clef; for each sign of the key; and what is left free on the right. */
const CLEF = 5;
const SIGN = 1;
const RIGHT = 1.5;
/** So far above or below the staff a flower may open: what is higher or lower is written only later, with its lines. */
const BESIDE = 3;
/** The upper line of each staff, as `lineOf` counts: F5 and A3. */
const TOP_LINE = { right: 38, left: 26 } as const satisfies Record<Hand, number>;
/** In distances of the lines: where the fox waits, on the clef. */
const START = 1.7;
/** In seconds: how long it takes there before it listens. */
const GETS_READY = 0.8;
/** In seconds: how long one sees them cheer. */
const CHEERS = 3.2;
const CHEERS_AGAIN = 1.5;

/** While the child plays its answer, and while it hears it, nothing is said. */
export const OWN_SAYS = { ask: SAYS.listen, answer: SAYS.turn, heard: SAYS.well, choose: SAYS.offer };

export const ownSong = (rules: OwnSongRules): GameKind => ({
  rules: "free",
  movements: ["run", "wobble", "listen"],
  large: { movements: [], things: FRIEND_THINGS },
  room: theRun.room,
  upright: true,
  make: (stage) => gameOn(stage, rules),
});

function gameOn(stage: Stage, rules: OwnSongRules): Game {
  const { fox } = stage;
  const run = runOver(stage, { ...RUN_TEXTS, hear: [""] });
  const friends = new Friends(stage, wantsLessMotion);
  const flowers = addTo(stage.behind, "div", "", "run-flowers");
  const ready = addTo(stage.buttons, "button", "", "ownsong-ready");
  ready.innerHTML = ICONS.done;
  ready.setAttribute("aria-label", TEXTS.finish);
  ready.hidden = true;
  ready.addEventListener("click", () => rules.finish());
  const card = addTo(stage.element, "div", "", "ownsong-card");
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-label", OWN_SAYS.choose);
  card.hidden = true;
  // Also while it is still loading.
  stage.element.classList.toggle("ownsong-empty", rules.step === "ask");

  /** What the child has played in this turn. */
  let played: Played[] = [];
  let later: { at: number; act: () => void }[] = [];
  const after = (seconds: number, act: () => void) => later.push({ at: stage.now + seconds, act });

  const start: Found = {
    find() {
      const [line] = stage.linesOf(1);
      return line && { x: line.left + START * line.lineDistance, y: Math.max(line.clef, (stage.plan?.bar ?? 0) + 0.9 * stage.foxSize) };
    },
  };

  /** Where the flower of this tone opens: from the left to the right in the empty bars, and as high as its note will be, as far as there is room. */
  function placeOf(index: number, key: number): { x: number; y: number; d: number } | undefined {
    const lines = stage.linesOf(1);
    const inEach = Math.ceil(rules.places / Math.max(1, lines.length));
    const line = lines[Math.min(lines.length - 1, Math.floor(index / inEach))];
    if (line === undefined) return undefined;
    const { left, right, lineDistance: d } = line;
    const { hand, top } = staffFor(line, key);
    const from = left + (CLEF + SIGN * signs) * d;
    const x = from + (((index % inEach) + 0.5) / inEach) * (right - RIGHT * d - from);
    const y = top + ((TOP_LINE[hand] - lineOf(key)) * d) / 2;
    return { x, y: Math.min(Math.max(y, line.top - BESIDE * d), line.bottom + BESIDE * d), d };
  }
  let signs = 0;
  let onlyHand: Hand = "right";
  function staffFor({ top, second }: LinePlace, key: number): { hand: Hand; top: number } {
    if (second === undefined) return { hand: onlyHand, top };
    return key < 60 ? { hand: "left", top: second } : { hand: "right", top };
  }

  function drawFlowers(): void {
    const strokes = strokesOf(played).slice(0, rules.places);
    flowers.replaceChildren(...strokes.flatMap(({ keys }, i) =>
      keys.flatMap((key) => {
        const place = placeOf(i, key);
        if (place === undefined) return [];
        const one = flower(place.x, place.y, place.d);
        one.classList.toggle("run-new", i === strokes.length - 1);
        return [one];
      })));
  }

  function onPlayed(one: Played): void {
    const count = strokesOf(played).length;
    played.push(one);
    const strokes = strokesOf(played);
    if (strokes.length === 0) return;
    drawFlowers();
    if (strokes.length === count || strokes.length > rules.places) return;
    ready.hidden = false;
    stage.say("");
    later = [];
    const at = strokes.length - 1;
    const key = Math.max(...strokes[at].keys);
    fox.jumpTo({
      find() {
        const place = placeOf(at, key);
        return place && { x: place.x, y: place.y - 0.4 * place.d };
      },
    });
  }

  function showChoices(): void {
    card.replaceChildren();
    addTo(card, "h2", OWN_SAYS.choose);
    const row = addTo(card, "div", "", "ownsong-choices");
    const add = (picture: string | Element, name: string, className: string, onTap: () => void) => {
      const button = addTo(row, "button", "", className);
      if (typeof picture === "string") button.innerHTML = picture;
      else button.append(picture);
      button.setAttribute("aria-label", name);
      button.addEventListener("click", onTap);
      return button;
    };
    const first = add(ICONS.plus, TEXTS.anew, "ownsong-new", () => rules.choose("new"));
    const { songs } = rules;
    songs.forEach((song, i) => {
      const button = add(pictureOf(song), fill(TEXTS.older, { number: songs.length - i }), "ownsong-older", () => rules.choose(song));
      // Given in the notebook.
      if (hasHeart(song)) addTo(button, "span", "", "ownsong-heart").innerHTML = ICONS.heart;
    });
    add(ICONS.level, GAME_TEXTS.pauses.leave, "ownsong-leave", () => rules.choose("leave"));
    card.hidden = false;
    first.focus();
  }

  return {
    begin(part) {
      const { step } = rules;
      later = [];
      played = [];
      const [hand] = part.song?.written.hands ?? [];
      signs = Math.abs(part.song?.written.sharps ?? 0);
      onlyHand = hand?.hand ?? "right";
      flowers.replaceChildren();
      ready.hidden = true;
      card.hidden = true;
      stage.element.classList.toggle("ownsong-empty", step === "ask" || step === "answer");
      stage.element.classList.toggle("ownsong-choosing", step === "choose");
      friends.rest();
      friends.stand("apart");
      friends.come(step === "back" ? FRIEND_COUNT : 0);
      if (part.do === "hear") {
        run.begin?.(part);
        stage.say(step === "ask" ? OWN_SAYS.ask : "");
      } else if (step === "answer") {
        stage.say(OWN_SAYS.answer);
        fox.jumpTo(start);
        after(GETS_READY, () => fox.act("listen", true));
      } else {
        stage.say(OWN_SAYS.choose);
        fox.hide();
        showChoices();
      }
    },
    hear(event) {
      const { step } = rules;
      if (event.what === "played" && step === "answer") onPlayed(event.played);
      if (step !== "ask" && step !== "back") return;
      run.hear?.(event);
      if (event.what === "sounds" && step === "back") friends.play(event.passage.notes, event.beat);
    },
    over(_, ending) {
      ready.hidden = true;
      // NOTE: The rules have gone on already: what comes now tells what is over.
      if (rules.step !== "choose" || ending.open.length > 0 || card.hidden === false) return 0;
      stage.say(OWN_SAYS.heard);
      friends.beGlad();
      fox.act("cheer");
      after(CHEERS_AGAIN, () => fox.act("cheer"));
      return CHEERS;
    },
    placed() {
      run.placed?.();
      friends.place();
      drawFlowers();
    },
    draw(moment) {
      run.draw?.(moment);
      friends.draw(moment.now);
      const due = later.filter(({ at }) => at <= moment.now);
      later = later.filter(({ at }) => at > moment.now);
      for (const { act } of due) act();
    },
  };
}
