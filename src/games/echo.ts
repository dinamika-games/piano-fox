// "Echo valley" (DESIGN.md, section 3): the fox stands on a hill and calls a few tones of the song over the valley. For each, a bubble flies through
// the air. The child is the echo: with each right key, the next bubble is full. When all are, a listener comes to the other hill, and the tones sound
// once more while their notes are there. Which tones: `motifs.ts`; when it is won, and the help: `../judge/echoes.ts`; where all is: `valley.ts`.

import type { Game, GameKind } from "../game/game.ts";
import type { Part } from "../game/rules.ts";
import type { Stage } from "../game/stage.ts";
import { createThing, type ThingName, THINGS } from "../game/things.ts";
import type { Expected } from "../judge/passage.ts";
import type { Song } from "../music/song.ts";
import { HIDE_TEXTS, SAYS } from "../texts.ts";
import { AGAIN } from "./hideandseek.ts";
import { flower } from "./therun.ts";
import { bubblesFor, listenerSize, planValley, type ValleyPlan } from "./valley.ts";
import "./echo.css";

export const ECHO_SAYS = { listen: SAYS.listen, turn: SAYS.turn, wrong: SAYS.empty, won: SAYS.well };

/** In the order in which they come. */
const LISTENERS = ["mouse", "hedgehog", "rabbit", "hare", "badger"] as const satisfies readonly ThingName[];
/** In seconds: how long the words stand there; how long one sees that a key was wrong, so that it and the next call do not sound like one tune; that
 * all bubbles are full; and the notes, after they have sounded. */
const READS = 1.6;
const SEES_WRONG = 2;
const SEES_FULL = 1.4;
const SEES_NOTES = 2;
const SEES_LAST_NOTES = 3.2;
/** Under "not sure", only a moment. */
const LISTENS_ON = 1;

export const echoValleyIn = (song: Song): GameKind => ({
  rules: "ear",
  movements: ["run", "wobble", "listen"],
  // On its hill, the fox is much larger than on the notes.
  large: { movements: ["stand", "breathe", "wobble", "listen", "cheer"], things: LISTENERS },
  upright: true,
  make: (stage) => make(stage, song),
});

function make(stage: Stage, song: Song): Game {
  const { fox, before, behind, backdrop, element } = stage;
  element.classList.add("echo");
  const hills = layer("echo-hills");
  const listeners = layer("echo-listeners");
  const air = layer("echo-air");
  const flowers = layer("echo-flowers");
  backdrop.append(hills);
  behind.append(flowers);
  before.append(listeners, air);
  const button = document.createElement("button");
  button.className = "hide-again";
  button.setAttribute("aria-label", HIDE_TEXTS.again);
  button.innerHTML = AGAIN;
  button.addEventListener("click", () => stage.again());
  before.append(button);

  /** The pictures were loaded for a fox so high. */
  const loadedFor = 2 * stage.foxSize;
  let plan: ValleyPlan | undefined;
  let part: Part | undefined;
  let notes: readonly Expected[] = [];
  /** So many listeners are there, and so many bubbles are out or full. */
  let came = 0;
  let out = 0;
  let full = 0;
  let isAsked = false;
  /** The notes which have sounded. */
  let sounded: Expected[] = [];
  const hasSaid = { listen: false, turn: false };
  let silentAt = Infinity;
  let now = stage.now;
  let later: { at: number; act: () => void }[] = [];
  const after = (seconds: number, act: () => void) => later.push({ at: now + seconds, act });
  const hill = { find: () => plan?.stands };
  const isReading = () => part?.do === "hear";

  function say(text: string, seconds = READS): void {
    stage.say(text);
    silentAt = text === "" ? Infinity : now + seconds;
  }

  function place(): void {
    const { size, edge } = stage;
    if (size.width === 0) return;
    const next = planValley(size, stage.helpPlan.height, LISTENERS.length);
    plan = next;
    Object.assign(hills.style, { left: `${edge.x}px`, top: `${edge.y}px` });
    const [first, ...others] = next.ridge;
    const [left, right] = [-2 * edge.x - 9, size.width + 2 * edge.x + 9];
    hills.innerHTML = `<svg width="${size.width}" height="${size.height}"><path d="M${left} ${first.y}L${first.x} ${first.y}${others.map(({ x, y }) => `L${x.toFixed(1)} ${y.toFixed(1)}`).join("")}L${right} ${others[others.length - 1].y}V${size.height + 99}H${left}Z"/></svg>`;
    const { x, y, size: wide } = next.button;
    Object.assign(button.style, { left: `${x}px`, top: `${y}px`, width: `${wide}px`, height: `${wide}px` });
    showListeners();
    showBubbles();
    showFlowers();
  }

  function showListeners(isNew = false): void {
    const { seats } = plan!;
    listeners.replaceChildren(
      ...LISTENERS.slice(0, came).map((name, i) => {
        const animal = createThing(name, seats[i], listenerSize(plan!, THINGS[name].size), isNew && i === came - 1 ? "echo-comes" : "", loadedFor);
        // They look to the fox.
        animal.style.scale = "-1 1";
        return animal;
      }),
    );
  }

  /** All of them are there from the start of a call, and come out one after the other. */
  function showBubbles(): void {
    const { radius, places } = bubblesFor(plan!, notes.map(({ keys }) => (keys as readonly number[])[0]), (part?.clues ?? 0) > 0);
    const mouth = { x: plan!.stands.x + 0.45 * plan!.fox, y: plan!.stands.y - 0.75 * plan!.fox };
    air.replaceChildren(
      ...places.map(({ x, y }) => {
        const bubble = layer("echo-bubble");
        Object.assign(bubble.style, { left: `${x - radius}px`, top: `${y - radius}px`, width: `${2 * radius}px`, height: `${2 * radius}px` });
        bubble.style.setProperty("--from", `${mouth.x - x}px ${mouth.y - y}px`);
        return bubble;
      }),
    );
    look();
  }

  function look(): void {
    [...air.children].forEach((bubble, i) => {
      bubble.classList.toggle("echo-out", i < out);
      bubble.classList.toggle("echo-full", i < full);
      bubble.classList.toggle("echo-next", isAsked && i === full);
    });
  }

  /** The same as in *The run*: it opens behind the note as it sounds. */
  function showFlowers(): void {
    flowers.replaceChildren(
      ...sounded.flatMap((note) => {
        const head = stage.placeOf(note);
        return head === undefined ? [] : [flower(head.x, head.y, head.lineDistance)];
      }),
    );
  }

  /** Of the song, only what was called is read now. */
  function markOthers(): void {
    const own = new Set(notes.flatMap((note) => note.notes));
    const [first] = notes;
    for (const phrase of song.phrases) for (const note of phrase.notes) stage.mark({ ...first, notes: [note] }, "echo-rests", !own.has(note));
    // A repeated phrase is written only once.
    for (const note of own) stage.mark({ ...first, notes: [note] }, "echo-rests", false);
  }

  return {
    begin(next) {
      part = next;
      ({ notes } = next.passage);
      later = [];
      came = Math.max(came, next.progress?.won ?? 0);
      out = full = 0;
      isAsked = false;
      sounded = [];
      element.classList.toggle("echo-reads", isReading());
      place();
      if (isReading()) {
        say("");
        markOthers();
        fox.stand(notes[0]);
        return;
      }
      stage.growFox(plan!.fox);
      fox.stand(hill);
      if (!hasSaid.listen) say(ECHO_SAYS.listen);
      hasSaid.listen = true;
    },
    hear(event) {
      if (event.what === "changed") {
        ({ part } = event);
        // Then the page tells what may help us to hear better.
        if (part.trouble !== undefined) say("");
      }
      if (event.what === "sounds") {
        const { beat, passage } = event;
        if (isReading()) fox.jumpAlong(passage, beat);
        passage.notes.forEach((note, i) => {
          after(beat.secondsAt(note.start) - now, () => {
            if (isReading()) {
              sounded.push(note);
              showFlowers();
            } else {
              out = Math.max(out, i + 1);
              look();
            }
          });
        });
      }
      if (event.what === "ask") {
        // Whoever was quick has answered before the last tone was over.
        out = notes.length;
        full = event.note.index;
        if (!isAsked) {
          isAsked = true;
          fox.act("listen", true);
          if (!hasSaid.turn) say(ECHO_SAYS.turn);
          hasSaid.turn = true;
        }
        look();
      }
      if (event.what !== "verdict") return;
      if (event.how === "right") {
        full = (event.note?.index ?? 0) + 1;
        look();
      } else if (event.how === "mistake") {
        say(ECHO_SAYS.wrong);
        fox.act("wobble");
        air.children[full]?.classList.add("echo-wrong");
      }
      // NOTE: If we are not sure what we heard, the fox only goes on listening. Nothing may look as if the child had done something wrong.
    },
    over(change, { mistakes }) {
      isAsked = false;
      look();
      if (isReading()) {
        if (change === "stopped") return 0;
        const isLast = (part?.progress?.won ?? 0) === part?.progress?.of;
        fox.act("cheer");
        if (isLast) say(ECHO_SAYS.won, SEES_LAST_NOTES);
        return isLast ? SEES_LAST_NOTES : SEES_NOTES;
      }
      if (change === "won" || change === "all won" || change === "helped") {
        say("");
        fox.act("cheer");
        if (change !== "helped") {
          came++;
          showListeners(true);
        }
        return SEES_FULL;
      }
      return change === "more help" && mistakes.length > 0 ? SEES_WRONG : LISTENS_ON;
    },
    placed() {
      place();
      // The phone was turned in the midst of a call. NOTE: Not while the stage goes from the call to the notes, as those need a small fox.
      if (plan !== undefined && element.classList.contains("game-over")) stage.growFox(plan.fox);
    },
    draw(moment) {
      ({ now } = moment);
      const due = later.filter(({ at }) => at <= now);
      if (due.length > 0) {
        later = later.filter(({ at }) => at > now);
        for (const { act } of due) act();
      }
      if (now >= silentAt) say("");
    },
    end: () => element.classList.remove("echo", "echo-reads"),
  };
}

function layer(name: string): HTMLDivElement {
  const element = document.createElement("div");
  element.className = name;
  return element;
}
