// The help on the stage: the picture of the keys and the two hands. It is told all what a game is told, and shows what
// is due. A game has nothing to do for it. Where it stands: `helpplan.ts`; how much of it: `helpsteps.ts`; why: docs/GAMES.md.

import type { Expected } from "../judge/passage.ts";
import type { Hand } from "../music/abc.ts";
import type { Song } from "../music/song.ts";
import type { Box } from "../music/staff.ts";
import { HELP_TEXTS as TEXTS } from "../texts.ts";
import type { Game, GameEvent } from "./game.ts";
import { addHands } from "./hands.ts";
import { fingersOf, handsShown, type HelpKind, keysOf, keysShown } from "./helpsteps.ts";
import { PianoPicture } from "./pianopicture.ts";
import type { Part } from "./rules.ts";
import type { Stage } from "./stage.ts";
import "./help.css";

export interface HelpGameOptions extends HelpKind {
  song?: Song;
  isConcert: boolean;
  /** The button was tapped: pause, and show `card`. */
  onOpen(): void;
}

export class Help implements Game {
  private readonly stage: Stage;
  private readonly options: HelpGameOptions;
  private readonly picture = new PianoPicture();
  private readonly hands: ReturnType<typeof addHands> | undefined;
  private readonly button = document.createElement("button");
  private readonly resting: Hand[];
  private part: Part | undefined;
  /** The note to be played now, or which sounds now. */
  private at: Expected | undefined;
  private isSounding = false;
  private isOver = false;

  constructor(stage: Stage, options: HelpGameOptions) {
    this.stage = stage;
    this.options = options;
    const { song, hands, piano, onOpen } = options;
    this.resting = (["left", "right"] as const).filter((hand) => !song?.written.hands.some((one) => one.hand === hand));
    if (piano) stage.help.append(this.picture.element);
    if (hands) this.hands = addHands(stage.help, this.resting);
    this.button.className = "help-button";
    this.button.setAttribute("aria-label", TEXTS.open);
    this.button.innerHTML = BUTTON;
    this.button.hidden = true;
    this.button.addEventListener("click", onOpen);
    if (hands || piano) stage.buttons.append(this.button);
    this.placed();
  }

  begin(part: Part): void {
    this.part = part;
    this.at = part.passage.notes.at(0);
    this.isSounding = part.soundsFirst;
    this.isOver = false;
    this.show();
  }

  hear(event: GameEvent): void {
    if (event.what === "changed") this.part = event.part;
    else if (event.what === "sounds") this.isSounding = true;
    // While the fox plays it, the fingers go along.
    else if (event.what === "at" && this.isSounding) this.at = event.note;
    else if (event.what === "beat" && event.countIn > 0) {
      this.isSounding = false;
      this.at = this.part?.passage.notes.at(0);
    } else if (event.what === "ask") {
      this.isSounding = false;
      this.at = event.note;
    } else return;
    this.show();
  }

  over(): void {
    this.isOver = true;
    this.at = undefined;
    this.show();
  }

  /** Another size of the screen. */
  placed(): void {
    const { stage, hands } = this;
    const { helpPlan, helpRange } = stage;
    if (helpRange !== undefined) this.picture.draw({ ...helpPlan, ...helpRange });
    if (hands !== undefined) {
      for (const side of ["left", "right"] as const) {
        const box = helpPlan.hands?.[side];
        hands[side].element.hidden = box === undefined;
        if (box !== undefined) put(hands[side].element, box);
      }
    }
    this.show();
  }

  /** All of it large, for the pause: on a phone there is no room for it beside the notes. */
  card(): HTMLElement {
    const card = document.createElement("div");
    card.className = "help-card";
    const { part, resting } = this;
    const at = this.at ?? part?.passage.notes.at(0);
    const { left, right, keys } = fingersOf(at);
    if (this.options.hands) {
      const hands = addHands(card, resting);
      hands.left.point(left);
      hands.right.point(right);
    }
    const range = this.stage.around;
    if (part !== undefined && keysShown(part) !== "none" && range !== undefined) {
      const picture = new PianoPicture();
      const [width, height] = [560, 150];
      picture.element.setAttribute("viewBox", `0 0 ${width} ${height}`);
      picture.draw({ piano: { x: 0, y: 0, width, height: 30 }, keys: { x: 30, y: 44, width: width - 60, height: height - 45 }, ...range, tapped: false });
      picture.show({ now: keysShown(part) === "next" ? keys : [], others: keysOf(part.passage.notes) });
      card.append(picture.element);
    }
    return card;
  }

  private show(): void {
    const { part, stage, hands, options, isOver } = this;
    if (part === undefined) return;
    const { helpPlan } = stage;
    const { left, right, keys } = fingersOf(this.at);
    const shown = options.piano ? keysShown(part) : "none";
    this.picture.element.classList.toggle("help-shown", shown !== "none");
    this.picture.show({ now: shown === "next" ? keys : [], others: isOver ? [] : keysOf(part.passage.notes) });
    const strength = options.hands ? handsShown(part, options.song?.phrases.length ?? 1, options.isConcert) : "gone";
    if (hands !== undefined) {
      for (const [hand, fingers] of [[hands.left, left], [hands.right, right]] as const) {
        hand.element.dataset.shows = strength;
        hand.point(strength === "gone" ? [] : fingers);
      }
    }
    // The button stays also when the hands have faded out: who taps it wants to see them.
    const wantsHands = options.hands && helpPlan.hands === undefined && !options.isConcert;
    // On a phone with two staffs, the keys are only there.
    this.button.classList.toggle("help-calls", shown !== "none" && helpPlan.keys === undefined);
    this.button.hidden = part.do === "hear" || !(wantsHands || (shown !== "none" && helpPlan.keys === undefined));
  }
}

const put = (element: HTMLElement, { x, y, width, height }: Box) => Object.assign(element.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` });

/** A hand, small and without anything which tells of a finger. */
const BUTTON = `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M11 29V24.500L4.800 17.500C3.300 15.500 5.700 13.600 7.500 15.300L10.500 18V7C10.500 4.500 13.800 4.500 13.800 7V14V4.500C13.800 2 17.300 2 17.300 4.500V14V5.500C17.300 3.200 20.700 3.200 20.700 5.500V15V9C20.700 6.800 24 6.800 24 9V19.500C24 22 23.300 23.500 22 25V29Z"/></svg>`;
