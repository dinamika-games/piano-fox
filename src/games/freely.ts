// A song from the notebook, played just as one likes (docs/NOTEBOOK.md): its notes are there, and the fox goes along with whatever fits to them. There is no
// beat, no help, no mistake, no star and no end: after the last note all are glad, and one may play it once more, or leave.

import type { Found } from "../game/foxactor.ts";
import { wantsLessMotion } from "../game/foxpictures.ts";
import type { Game, GameKind } from "../game/game.ts";
import type { Stage } from "../game/stage.ts";
import type { Played } from "../input/played.ts";
import type { Expected } from "../judge/passage.ts";
import { strokesOf } from "../music/ownsong.ts";
import { SAYS } from "../texts.ts";
import { Follower } from "./following.ts";
import { FRIEND_COUNT, FRIEND_THINGS, Friends } from "./friends.ts";
import { flower, theRun } from "./therun.ts";

/** In seconds: what was heard so long ago tells no more whether something is only an overtone of it. */
const RECENT = 1;
/** In seconds: the fox has landed, and the next line comes. */
const TURNS = 0.5;
/** In seconds: how long all are glad after the last note. */
const GLAD = 3.2;
/** In distances of the lines: at the beginning, the fox waits on the clef. */
const START = 1.7;

export const FREE_SAYS = { begin: SAYS.turn };

export const freely: GameKind = {
  rules: "free",
  movements: ["listen", "wobble"],
  large: { movements: [], things: FRIEND_THINGS },
  room: theRun.room,
  upright: true,
  make: gameOn,
};

function gameOn(stage: Stage): Game {
  const { fox } = stage;
  const friends = new Friends(stage, wantsLessMotion);
  const flowers = document.createElement("div");
  flowers.className = "run-flowers";
  stage.behind.append(flowers);

  let notes: readonly Expected[] = [];
  let follower: Follower | undefined;
  let recent: Played[] = [];
  /** Which heads have a flower. */
  let open = new Map<Expected, Set<number>>();
  let later: { at: number; act: () => void }[] = [];
  const after = (seconds: number, act: () => void) => later.push({ at: stage.now + seconds, act });

  const start: Found = {
    find() {
      const line = notes[0] && stage.lineOf(notes[0]);
      return line && { x: line.left + START * line.lineDistance, y: Math.max(line.clef, (stage.plan?.bar ?? 0) + 0.9 * stage.foxSize) };
    },
  };

  function draw(isNew?: Expected, newKey?: number): void {
    flowers.replaceChildren(...[...open].flatMap(([note, keys]) =>
      note.notes.flatMap((one) => {
        const place = keys.has(one.key) ? stage.placeOf({ ...note, notes: [one] }) : undefined;
        if (place === undefined) return [];
        const svg = flower(place.x, place.y, place.lineDistance);
        svg.classList.toggle("run-new", note === isNew && one.key === newKey);
        return [svg];
      })));
  }

  /** As the frame does it where notes are read. */
  const goTo = (note: Expected) => stage.hear({ what: "at", note });

  function beginAnew(): void {
    open = new Map();
    friends.rest();
    goTo(notes[0]);
    draw();
    fox.jumpTo(start);
  }

  function onPlayed(played: Played): void {
    const { what: key, seconds } = played;
    if (key === "clap") return;
    recent = [...recent.filter((one) => one.seconds > seconds - RECENT), played];
    // Neither an overtone nor a noise.
    if (!strokesOf(recent).some((stroke) => Math.abs(stroke.seconds - seconds) < 0.1 && stroke.keys.includes(key))) return;
    stage.say("");
    const before = follower?.last;
    const note = follower?.play(key, seconds);
    if (note === undefined) return;
    if (note !== before) {
      later = [];
      // It has begun again, or somewhere before.
      if (before !== undefined && note.index <= before.index) {
        friends.rest();
        for (const one of open.keys()) if (one.index >= note.index) open.delete(one);
      }
      goTo(note);
      fox.jumpTo(note);
      if (note === notes.at(-1)) {
        friends.beGlad();
        after(TURNS, () => fox.act("cheer"));
        after(GLAD, beginAnew);
      } else {
        const next = notes[note.index + 1];
        after(TURNS, () => stage.turnTo(next));
      }
    }
    open.set(note, new Set([...(open.get(note) ?? []), key]));
    draw(note, key);
  }

  return {
    begin(part) {
      later = [];
      recent = [];
      friends.stand("aside");
      friends.come(FRIEND_COUNT);
      // After a pause, it goes on where it was.
      const last = follower?.last;
      if (follower !== undefined && last !== undefined && last !== notes.at(-1)) {
        goTo(last);
        stage.turnTo(notes[last.index + 1]);
        return draw();
      }
      ({ notes } = part.passage);
      follower = new Follower(notes);
      open = new Map();
      friends.rest();
      draw();
      fox.stand(start);
      stage.say(FREE_SAYS.begin);
    },
    hear(event) {
      if (event.what === "played") onPlayed(event.played);
    },
    placed() {
      friends.place();
      draw();
    },
    draw({ now }) {
      friends.draw(now);
      const due = later.filter(({ at }) => at <= now);
      later = later.filter(({ at }) => at > now);
      for (const { act } of due) act();
    },
  };
}
