// The page for the parents, behind a sum: what helps a child, what an adult can set, and the way to all else which is for an adult. What is told of a child is
// decided in `overview.ts`, what is left out in `skip.ts`. It only needs a place to be opened from. See docs/PARENTS.md.

import { askAdult } from "../backup/gate.ts";
import { openBackup } from "../backup/backuppage.ts";
import { CREDITS, CREDITS_NOTE, LICENSES, NOTICE_LINK } from "../credits.ts";
import { addTo } from "../dom.ts";
import { PAINTED } from "../game/coat.ts";
import { ICONS } from "../game/icons.ts";
import type { Day } from "../game/stars.ts";
import { createWaitingSign } from "../game/waiting.ts";
import type { Way } from "../hello/flow.ts";
import { putWorldNoteAway } from "../keep/worldnote.ts";
import { currentLanguage } from "../language/current.ts";
import { listOf } from "../language/fill.ts";
import { titleOf } from "../level/titles.ts";
import { worldBy } from "../map/worlds.ts";
import type { WrittenSong } from "../music/abc.ts";
import { songOfKeys, type Spelling } from "../music/songofkeys.ts";
import type { Song } from "../music/song.ts";
import { loadSong } from "../music/songs.ts";
import { worldOf } from "../progress/levels.ts";
import type { SafeStorage } from "../progress/mirror.ts";
import { PLAN } from "../progress/plan.ts";
import { ProgressStore, type Session } from "../progress/store.ts";
import type { GameName } from "../progress/sublevels.ts";
import { BACKUP_TEXTS, fill, fillCounted, keyName, LEVEL_TEXTS, MAP_TEXTS, PARENTS_TEXTS as TEXTS } from "../texts.ts";
import { createFox } from "../who/foxes.ts";
import { createSign } from "../who/signs.ts";
import { lastPlayed, whoIs } from "../who/words.ts";
import { hardPhrases, mixedNotes, openGames, playedLately, quickNotes, wonLevels } from "./overview.ts";
import { clearPaper, printSong } from "./paper.ts";
import { drawScore } from "./score.ts";
import { levelToSkip, skipPart } from "./skip.ts";
import "../game/stage.css";
import "../backup/backup.css";
import "./parents.css";

export interface ParentsOptions {
  storage: SafeStorage;
  /** The `id` of who plays: it is shown first. */
  child: string;
  way: Way;
  today(): Day;
  /** All levels which have a song, by `nameOfLevel`. */
  levels: readonly string[];
  /** As in `MainScreenOptions`. */
  chooseLanguage?(): Promise<void>;
  /** `to`: where the adult wants to go on, and with which child. */
  onClose(to: { what: "game" | "restored" } | { what: "piano" | "hands" | "levels"; child: string }): void;
}

/** In CSS pixels. */
const HEAD = 48;
/** A score is drawn at most so wide, with lines so far apart. */
const WIDEST = 640;
const LINE_DISTANCE = 9;
/** Of the picture of two notes. */
const PAIR_WIDTH = 230;
/** So many games on the way are offered for leaving something out. */
const MOST_OPEN = 2;
/** What `Timekeeper.setWider` gets. NOTE: In the first level of clapping, and wherever a game is as patient by itself, "more" changes nothing. */
const PATIENCE = [["usual", 1], ["more", 1.5], ["most", 2]] as const;

const nameOfGame = (game: GameName): string => LEVEL_TEXTS.names[PLAN[game].family ?? (game as keyof typeof LEVEL_TEXTS.names)];
/** Black keys are written with ♯, as they are named (`notes` in the texts). */
const spellingOf = (key: number): Spelling => ({ letter: "CCDDEFFGGAAB"[key % 12], octave: Math.floor(key / 12) - 1 });

export function openParents(parent: HTMLElement, { storage, child: first, way, today, levels, chooseLanguage, onClose }: ParentsOptions): void {
  const store = new ProgressStore(storage, Date.now, true);
  const songs = new Map<string, Song>();
  const element = addTo(parent, "div", "", "game backup parents");
  element.setAttribute("role", "dialog");
  element.setAttribute("aria-label", TEXTS.title);
  const place = addTo(element, "div", "", "backup-place");
  const ended = new AbortController();
  const corner = addTo(element, "button", "", "backup-close");
  corner.innerHTML = ICONS.close;
  corner.setAttribute("aria-label", TEXTS.close);
  corner.addEventListener("click", () => close({ what: "game" }));
  /** What was just changed, and in which box it is told. */
  let told: { box: "part" | "level"; text: string; undo?: () => void } | undefined;

  function close(to: Parameters<ParentsOptions["onClose"]>[0]): void {
    ended.abort();
    clearPaper();
    element.remove();
    onClose(to);
  }

  function show(title: string): HTMLElement {
    const { scrollTop } = place;
    place.replaceChildren();
    const heading = addTo(place, "h2", title);
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    place.scrollTop = scrollTop;
    return place;
  }

  const addButton = (to: HTMLElement, text: string, what: () => void) => {
    const button = addTo(to, "button", text, "backup-plain");
    button.addEventListener("click", what);
    return button;
  };
  const addBox = (to: HTMLElement, title: string) => {
    const box = addTo(to, "section", "", "backup-box");
    addTo(box, "h3", title);
    return box;
  };

  // ---------------------------------------------------------------- the songs

  /** For their titles and their notes. NOTE: One which cannot be had is left out, or stands there without its title. */
  async function loadSongs(): Promise<void> {
    await Promise.allSettled(levels.map(async (name) => songs.set(name, await loadSong(worldOf(name), numberOf(name)))));
  }
  const numberOf = (level: string) => Number(level.split("-")[1]);
  const titleIn = (level: string) => {
    const song = songs.get(level);
    return song === undefined ? "…" : titleOf(song, currentLanguage().code);
  };
  const levelText = (level: string) => fill(TEXTS.level, { world: MAP_TEXTS.worlds[worldBy(worldOf(level)).name], number: numberOf(level), title: titleIn(level) });

  /** As wide as there is room, or `width`. Whoever cannot see it is told the same by the words beside it. */
  function addScore(to: HTMLElement, written: WrittenSong, phrases: readonly number[], width?: number): void {
    const score = addTo(to, "div", "", "parents-score");
    score.setAttribute("aria-hidden", "true");
    drawScore(score, written, phrases, { width: Math.min(WIDEST, width ?? score.clientWidth), lineDistance: LINE_DISTANCE, fingers: width === undefined });
  }

  // ---------------------------------------------------------------- all of it

  function showMain(): void {
    const scene = show(TEXTS.title);
    const { session } = store;
    addTo(scene, "p", TEXTS.private, "backup-line");
    addChildren(scene, session);
    // One below the other in the order of the page, also for the keyboard: first what is told, then what can be done.
    const about = addTo(scene, "div", "", "parents-boxes");
    if (session.played === undefined && Object.keys(session.levels).length === 0) addTo(addTo(about, "section", "", "backup-box"), "p", TEXTS.new);
    else {
      addLately(about, session);
      addWon(about, session);
      addNotes(about, session);
      addHard(about, session);
    }
    const settings = addTo(scene, "div", "", "parents-boxes");
    addSkipping(settings, session);
    addRhythm(settings, session);
    addPrint(settings);
    addGame(settings, session);
    addCredits(scene);
  }

  /** Who it is about; with several children, one can look at each. */
  function addChildren(to: HTMLElement, { id: shown }: Session): void {
    const { children } = store;
    const row = addTo(to, "div", "", "parents-children");
    const isOnly = children.length < 2;
    if (!isOnly) {
      row.setAttribute("role", "group");
      row.setAttribute("aria-label", TEXTS.who);
    }
    for (const child of isOnly ? [store.session] : children) {
      const { coat = PAINTED } = child;
      const one = addTo(row, isOnly ? "p" : "button", "", "parents-child");
      const head = addTo(one, "span", "", "backup-head");
      head.append(createFox("head", HEAD, coat), createSign(coat.scarf));
      addTo(one, "span", whoIs(child)).dir = "auto";
      if (isOnly) continue;
      one.setAttribute("aria-pressed", String(child.id === shown));
      one.addEventListener("click", () => {
        store.play(child.id);
        told = undefined;
        showMain();
        place.querySelector<HTMLElement>('.parents-child[aria-pressed="true"]')?.focus({ preventScroll: true });
      });
    }
  }

  // ---------------------------------------------------------------- what helps the child

  function addLately(to: HTMLElement, session: Session): void {
    const box = addBox(to, TEXTS.lately.title);
    addTo(box, "p", fill(TEXTS.lately.last, { when: lastPlayed(session.played, Date.now()) }));
    const { days, minutes } = playedLately(session, today());
    if (days > 0) addTo(box, "p", fillCounted(TEXTS.lately.days, days));
    if (minutes > 0) addTo(box, "p", fillCounted(TEXTS.lately.minutes, minutes));
  }

  function addWon(to: HTMLElement, session: Session): void {
    const box = addBox(to, TEXTS.won.title);
    const won = wonLevels(session, way, levels);
    if (won.length === 0) return void addTo(box, "p", TEXTS.won.none);
    const details = addTo(box, "details");
    addTo(details, "summary", fillCounted(TEXTS.won.count, won.length));
    const list = addTo(details, "ul");
    for (const level of won) addTo(list, "li", levelText(level));
  }

  function addNotes(to: HTMLElement, session: Session): void {
    const [quick, mixed] = [quickNotes(session), mixedNotes(session)];
    if (quick.length === 0 && mixed.length === 0) return;
    const box = addBox(to, TEXTS.notes.title);
    if (quick.length > 0) {
      addTo(box, "p", fill(TEXTS.notes.quick, { notes: listOf(quick.map(keyName)) }));
    }
    if (mixed.length > 0) {
      addTo(box, "p", TEXTS.notes.mixed);
      const row = addTo(box, "ul", "", "parents-pairs");
      for (const pair of mixed) {
        const item = addTo(row, "li");
        const spellings = new Map(pair.map((key) => [key, spellingOf(key)]));
        addScore(item, songOfKeys([...pair, ...pair], { spellings }).written, [0], PAIR_WIDTH);
        addTo(item, "span", fill(TEXTS.notes.pair, { one: keyName(pair[0]), other: keyName(pair[1]) }));
      }
      addTo(box, "p", TEXTS.notes.help);
    }
    addTo(box, "p", TEXTS.notes.octaves, "parents-small");
  }

  function addHard(to: HTMLElement, session: Session): void {
    // Without its song, nobody knows which notes these are.
    const all = hardPhrases(session).flatMap(({ level, phrase }) => {
      const song = songs.get(level);
      return song?.written.phrases[phrase] === undefined ? [] : [{ level, phrase, song }];
    });
    if (all.length === 0) return;
    const box = addBox(to, TEXTS.hard.title);
    addTo(box, "p", TEXTS.hard.what);
    const list = addTo(box, "ul", "", "parents-phrases");
    for (const { level, phrase, song } of all) {
      const item = addTo(list, "li");
      addTo(item, "p", levelText(level));
      addTo(item, "p", fill(TEXTS.hard.phrase, { number: phrase + 1 }), "parents-small");
      addScore(item, song.written, [phrase]);
    }
  }

  // ---------------------------------------------------------------- what an adult can do

  function addSkipping(to: HTMLElement, session: Session): void {
    const games = openGames(session).filter(({ level }) => songs.has(level)).slice(0, MOST_OPEN);
    const next = levelToSkip(store, way, today(), levels);
    if (games.length === 0 && next?.after === undefined && told === undefined) return;
    const box = addBox(to, TEXTS.skip.title);
    addTo(box, "p", TEXTS.skip.what);
    for (const one of games) {
      const group = addTo(box, "div", "", "parents-skip");
      addTo(group, "p", levelText(one.level));
      const where = fill(TEXTS.skip.part, { game: nameOfGame(one.game), number: one.won + 1, of: one.of });
      addTo(group, "p", where);
      const button = addButton(group, TEXTS.skip.skipPart, () => {
        const isOver = skipPart(store, one, songs.get(one.level)!, today);
        change({ box: "part", text: isOver ? TEXTS.skip.gameSkipped : TEXTS.skip.partSkipped });
      });
      button.setAttribute("aria-label", `${TEXTS.skip.skipPart} (${where})`);
    }
    addTold(box, "part");
    const after = next?.after;
    if (next !== undefined && after !== undefined) {
      const group = addTo(box, "div", "", "parents-skip");
      addTo(group, "p", fill(TEXTS.skip.next, { level: levelText(next.level) }));
      addButton(group, TEXTS.skip.skipLevel, () => {
        const before = store.session.opened;
        store.openUpTo(after);
        change({
          box: "level", text: TEXTS.skip.levelSkipped,
          undo() {
            store.openUpTo(before);
            change(undefined);
          },
        });
      });
    }
    addTold(box, "level");
  }

  /** Below the button which did it. NOTE: As all is drawn anew, the button is gone, so the words get the focus and are read aloud. */
  function addTold(to: HTMLElement, box: "part" | "level"): void {
    if (told?.box !== box) return;
    const line = addTo(to, "div", "", "parents-told");
    line.tabIndex = -1;
    addTo(line, "p", told.text);
    if (told.undo !== undefined) addButton(line, TEXTS.skip.undo, told.undo);
  }

  function change(what: typeof told): void {
    told = what;
    showMain();
    const line = place.querySelector<HTMLElement>(".parents-told");
    line?.focus({ preventScroll: true });
    line?.scrollIntoView({ block: "nearest" });
  }

  function addRhythm(to: HTMLElement, { time }: Session): void {
    const box = addBox(to, TEXTS.rhythm.title);
    addTo(box, "p", TEXTS.rhythm.what);
    const group = addTo(box, "div", "", "parents-choices");
    group.setAttribute("role", "radiogroup");
    group.setAttribute("aria-label", TEXTS.rhythm.title);
    const now = time?.wider ?? 1;
    // Whatever stands in a backup, the nearest one is marked.
    const chosen = PATIENCE.reduce((best, one) => (Math.abs(one[1] - now) < Math.abs(best[1] - now) ? one : best));
    for (const one of PATIENCE) {
      const label = addTo(group, "label");
      const input = addTo(label, "input");
      Object.assign(input, { type: "radio", name: "parents-rhythm", checked: one === chosen });
      input.addEventListener("change", () => store.setWider(one[1]));
      label.append(TEXTS.rhythm[one[0]]);
    }
  }

  function addPrint(to: HTMLElement): void {
    const all = levels.filter((level) => songs.has(level));
    // Such as in the browser within another app.
    if (all.length === 0 || typeof window.print !== "function") return;
    const box = addBox(to, TEXTS.print.title);
    addTo(box, "p", TEXTS.print.what);
    const label = addTo(box, "label", TEXTS.print.song, "parents-song");
    const select = addTo(label, "select");
    // The world stands above its songs, as on a phone there is no room for it beside the title. NOTE: The titles are in Latin letters, so from right to
    // left their beginning would be cut off.
    select.dir = "ltr";
    for (const world of new Set(all.map(worldOf))) {
      const group = addTo(select, "optgroup");
      group.label = MAP_TEXTS.worlds[worldBy(world).name];
      for (const level of all.filter((one) => worldOf(one) === world)) addTo(group, "option", `${numberOf(level)}. ${titleIn(level)}`).value = level;
    }
    select.value = levelToSkip(store, way, today(), levels)?.level ?? all[0];
    const withFingers = addTo(box, "label", "", "parents-check");
    const fingers = addTo(withFingers, "input");
    Object.assign(fingers, { type: "checkbox", checked: true });
    withFingers.append(TEXTS.print.fingers);
    addButton(box, TEXTS.print.button, () => printSong(songs.get(select.value)!, titleIn(select.value), fingers.checked));
  }

  function addGame(to: HTMLElement, { id: child }: Session): void {
    const box = addBox(to, TEXTS.game.title);
    addButton(box, TEXTS.game.backup, () => {
      element.hidden = true;
      openBackup(parent, {
        store, storage, isAdult: true,
        onClose(isChanged) {
          putWorldNoteAway(storage, store.children, levels);
          if (isChanged) return close({ what: "restored" });
          comeBack(TEXTS.game.backup);
        },
      });
    });
    addButton(box, LEVEL_TEXTS.adult.open, () => close({ what: "levels", child }));
    if (chooseLanguage !== undefined) {
      addButton(box, LEVEL_TEXTS.language, () => {
        element.hidden = true;
        void chooseLanguage().then(() => comeBack(LEVEL_TEXTS.language));
      });
    }
    addButton(box, LEVEL_TEXTS.adult.piano, () => close({ what: "piano", child }));
    addButton(box, LEVEL_TEXTS.adult.hands, () => close({ what: "hands", child }));
    addTo(box, "p", TEXTS.game.listen, "parents-small");
  }

  /** Small, and closed until somebody wants to read them. */
  function addCredits(to: HTMLElement): void {
    const details = addTo(to, "details", "", "parents-credits");
    addTo(details, "summary", TEXTS.credits);
    const list = addTo(details, "ul");
    list.lang = "en";
    list.dir = "ltr";
    const addLink = (item: HTMLElement, text: string, address: string) =>
      Object.assign(addTo(item, "a", text), { href: address, target: "_blank", rel: "noopener noreferrer" });
    for (const { what, by, title, link, license, folder } of CREDITS) {
      const item = addTo(list, "li", `${what}: ${by}, `);
      addLink(item, title, link);
      item.append(", ");
      addLink(item, license, LICENSES[license]);
      item.append(" (");
      addLink(item, NOTICE_LINK, new URL(`${folder}/NOTICE.md`, document.baseURI).href);
      item.append(")");
    }
    const note = addTo(details, "p", CREDITS_NOTE);
    note.lang = "en";
    note.dir = "ltr";
  }

  /** What lay over the page is closed. */
  function comeBack(button: string): void {
    element.hidden = false;
    [...place.querySelectorAll("button")].find(({ textContent }) => textContent === button)?.focus();
  }

  window.addEventListener("keydown", ({ code, repeat }) => {
    // Whatever lies over it hears it, too.
    if (code === "Escape" && !repeat && !element.hidden) close({ what: "game" });
  }, { signal: ended.signal });

  if (store.children.some(({ id }) => id === first)) store.play(first);
  const loaded = loadSongs();
  askAdult(show(BACKUP_TEXTS.gate.title), {
    onBack: () => close({ what: "game" }),
    onSolved() {
      show(TEXTS.title).append(createWaitingSign("song").element);
      void loaded.then(() => {
        if (!ended.signal.aborted) showMain();
      });
    },
  });
}
