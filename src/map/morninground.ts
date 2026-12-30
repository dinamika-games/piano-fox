// The morning round on the map: at the start of a session, a card with two pictures: the rising sun with some notes, and the level where the child goes on.
// Which phrases come is decided in `../progress/morning.ts`, and what happens in them in `../game/morningrules.ts`; it is played as "The run". See
// docs/SESSIONS.md, "The morning round".

import { addTo } from "../dom.ts";
import { openGame } from "../game/gamepage.ts";
import { type FoxPictures, loadFox } from "../game/foxpictures.ts";
import { ICONS } from "../game/icons.ts";
import { watched } from "../game/watched.ts";
import { theRun } from "../games/therun.ts";
import { needsHello } from "../hello/hellopage.ts";
import { loadMidi } from "../input/midistore.ts";
import { drawPicture } from "../level/pictures.ts";
import type { Picture } from "../level/offers.ts";
import { quarter, staff } from "../level/signs.ts";
import type { Song } from "../music/song.ts";
import { loadSong } from "../music/songs.ts";
import { chooseRound, isMorning, keepRound, levelsForRound, mayHaveRound, pieceOf, type RoundPhrase } from "../progress/morning.ts";
import { saveWay } from "../progress/way.ts";
import { GAME_TEXTS, MAP_TEXTS as TEXTS } from "../texts.ts";
import { suggestBreak } from "./breaks.ts";
import { type MainScreen, SECONDS_PER_BEAT } from "./mainscreen.ts";

/** In parts of the picture: how high the fox is. */
const SUN_FOX = 0.4;
/** The sun comes up behind the meadow, with the notes of "The run" in front of it. */
const SUN: Picture = {
  things: [],
  ground:
    '<path fill="none" stroke="#e8a020" stroke-width="4" stroke-linecap="round" d="M50 7V13M25 14L28.500 19.500M75 14L71.500 19.500M9 32L15 35M91 32L85 35"/><circle cx="50" cy="45" r="25" fill="#ffd34d" stroke="#e8a020" stroke-width="2.500"/><path fill="#a9c47f" stroke="none" d="M0 54Q50 44 100 54V100H0Z"/>',
  notes: `${staff(60, 7.500)}${quarter(26, 82, 17)}${quarter(50, 78, 17)}${quarter(74, 74, 17)}`,
  runs: [0.5, 0.56, SUN_FOX],
};
/** In CSS pixels. */
const LARGEST = 210;
/** The other picture is smaller, as the glowing one is what the fox suggests. */
const OTHER = 0.7;

/** `next`: the level where the child goes on; `isHere`: the map is still shown. Mostly there is nothing to offer, and nothing happens. */
export async function offerRound(screen: MainScreen, { next, isHere }: { next: string | undefined; isHere(): boolean }): Promise<void> {
  const { store, sitting } = screen;
  const child = store.session;
  const today = screen.today();
  // Who only claps has no keys.
  const isDue = () => screen.way() !== "claps" && mayHaveRound(store.session, today, sitting.isFresh(child.id));
  if (!isDue()) return;
  const names = levelsForRound(child, next, today);
  if (names.length === 0) return;
  const songs = new Map<string, Song>();
  let runs: FoxPictures | undefined;
  // NOTE: A song which cannot be had is left out, and without the fox, the picture is still understood.
  await Promise.allSettled([
    ...names.map(async (name) => {
      const [world, level] = name.split("-").map(Number);
      songs.set(name, await loadSong(world, level));
    }),
    loadFox("run", LARGEST * SUN_FOX * devicePixelRatio, child.coat).then((fox) => void (runs = fox)),
  ]);
  const round = chooseRound(child, songs, today);
  // Meanwhile, the child may have tapped something else.
  if (round.length === 0 || !isHere() || screen.isCovered || !screen.card.hidden || store.session.id !== child.id || !isDue()) return;
  ask(screen, next, runs, () => start(screen, round, songs));
}

/** Not once more today, whether it is played or not. */
function done({ store, sitting, today }: MainScreen): void {
  store.change((session) => void (session.morning = today()));
  // Also if nothing can be stored of the progress.
  sitting.add(store.session.id, 0);
}

function ask(screen: MainScreen, next: string | undefined, runs: FoxPictures | undefined, onRound: () => void): void {
  const { clientWidth, clientHeight } = screen.card.parentElement!;
  const size = Math.floor(Math.min(LARGEST, clientWidth / 2.4 - 24, 0.45 * clientHeight));
  const row = document.createElement("div");
  row.className = "level-choice morning-choice";
  const add = (name: string, width: number, picture: HTMLElement, onTap: () => void) => {
    const button = addTo(row, "button", "", "level-stop");
    button.setAttribute("aria-label", name);
    Object.assign(button.style, { width: `${width}px`, height: `${width}px`, fontSize: `${0.48 * width}px` });
    button.append(picture);
    addTo(button, "span", name, "level-name");
    button.addEventListener("click", onTap);
    return button;
  };
  const round = add(TEXTS.morning, size, drawPicture(SUN, size, runs), () => {
    screen.card.hidden = true;
    onRound();
  });
  round.dataset.state = "next";
  round.dataset.round = "";
  addTo(round, "span", "", "level-needs").innerHTML = ICONS.goOn;
  // As it stands on the map.
  const face = document.createElement("span");
  face.className = "level-picture map-face";
  if (next === undefined) face.innerHTML = ICONS.map;
  else addTo(face, "span", String(Number(next.split("-")[1])), "map-number");
  add(GAME_TEXTS.pauses.goOn, Math.floor(OTHER * size), face, () => screen.hideCard());
  screen.ask(isMorning(new Date()) ? TEXTS.round.morning : TEXTS.round.later, [row], () => done(screen));
  round.focus({ preventScroll: true });
}

/** First "Hello, piano!", if it is needed. Whoever closes that is not asked again today, either. */
function start(screen: MainScreen, round: readonly RoundPhrase[], songs: ReadonlyMap<string, Song>): void {
  const { store, storage } = screen;
  done(screen);
  const way = screen.way();
  if (way === "keys" || loadMidi(storage) !== undefined || !needsHello("piano", store.session.id)) return play(screen, round, songs);
  screen.sayHello("piano", () => {
    if (screen.way() === "claps") screen.uncover();
    else play(screen, round, songs);
  });
}

function play(screen: MainScreen, round: readonly RoundPhrase[], songs: ReadonlyMap<string, Song>): void {
  const { store, storage, sitting, actor } = screen;
  screen.cover();
  const way = screen.way();
  saveWay(storage, way);
  const { id, coat, time } = store.session;
  openGame(document.body, {
    game: sitting.timed(watched(theRun), id),
    rules: { kind: "morning", pieces: round.map(({ level, phrase }) => pieceOf(songs.get(level)!, phrase)) },
    // The phrases may be from several worlds, so it stays where the child is.
    landscape: screen.landscape,
    fingers: true,
    listens: way !== "keys",
    midi: way === "piano",
    child: id,
    coat,
    kept: { time },
    closes: true,
    keep: keepRound(store, round, songs, screen.today),
    onWay: (by) => screen.changeWay(by, false),
    onClose(isDone) {
      screen.uncover();
      // Also if the last phrase was let go.
      if (isDone) {
        screen.say(TEXTS.says.done);
        actor.act("cheer", screen.now(), { secondsPerBeat: SECONDS_PER_BEAT });
      }
      suggestBreak(screen);
    },
  });
}
