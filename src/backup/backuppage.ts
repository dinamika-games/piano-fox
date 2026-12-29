// Back up & restore, for an adult: behind a sum, all children of this device go into one file, and such a file is added to them, or replaces them.
// It only needs a place to be opened from, so it can move to the page for the parents. See docs/BACKUP.md.

import { addTo } from "../dom.ts";
import { PAINTED } from "../game/coat.ts";
import { ICONS } from "../game/icons.ts";
import { forgetClaps } from "../hearing/clapstore.ts";
import type { DeviceStorage } from "../hearing/pianostore.ts";
import { isAppleTouch, isOnAppleHomeScreen } from "../keep/devices.ts";
import { openHome } from "../keep/homepage.ts";
import { askToKeep, isPromised, type Promised, putHomeNoteAway } from "../keep/keeping.ts";
import { isSameContent } from "../progress/merge.ts";
import type { ProgressStore, Session } from "../progress/store.ts";
import { BACKUP_TEXTS as TEXTS, fill } from "../texts.ts";
import { createFox } from "../who/foxes.ts";
import { createSign } from "../who/signs.ts";
import { drawSum, isSolved, whoIs } from "../who/words.ts";
import { type Backup, type BackupProblem, childrenToBackUp, LARGEST_FILE, nameOfBackup, readBackup, writeBackup } from "./backupfile.ts";
import { needsSheet, saveFile } from "./download.ts";
import { reachedBy, rowsOf } from "./words.ts";
import "../game/stage.css";
import "./backup.css";

export interface BackupOptions {
  store: ProgressStore;
  storage: DeviceStorage;
  /** `isChanged`: something was restored, so there may be other children now, or none who plays. */
  onClose(isChanged: boolean): void;
}

/** In CSS pixels. */
const HEAD = 56;

// NOTE: Whatever comes from a file is only ever shown as text (`addTo`), never as HTML.
export function openBackup(parent: HTMLElement, { store, storage, onClose }: BackupOptions): void {
  const element = addTo(parent, "div", "", "game backup");
  element.setAttribute("role", "dialog");
  element.setAttribute("aria-label", TEXTS.title);
  const place = addTo(element, "div", "", "backup-place");
  const ended = new AbortController();
  let isChanged = false;
  /** What Escape and the button in the corner do. */
  let goBack: () => void = close;
  const corner = addTo(element, "button", "", "backup-close");
  corner.innerHTML = ICONS.close;
  corner.setAttribute("aria-label", TEXTS.close);
  corner.addEventListener("click", () => goBack());

  function close(): void {
    ended.abort();
    element.remove();
    onClose(isChanged);
  }

  /** Begins a new scene with this title. */
  function show(title: string, back: () => void): HTMLElement {
    goBack = back;
    place.replaceChildren();
    place.scrollTop = 0;
    const heading = addTo(place, "h2", title);
    // So that who hears the page is told what has come.
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    return place;
  }

  const addButton = (to: HTMLElement, text: string, kind: "main" | "plain" | "danger", what: () => void) => {
    const button = addTo(to, "button", text, `backup-${kind}`);
    button.addEventListener("click", what);
    return button;
  };

  // ---------------------------------------------------------------- only for an adult

  function askSum(): void {
    const scene = show(TEXTS.gate.title, close);
    let sum = drawSum();
    const form = addTo(scene, "form", "", "backup-box backup-gate");
    const label = addTo(form, "label");
    const question = addTo(label, "span");
    const answer = addTo(label, "input");
    Object.assign(answer, { type: "text", inputMode: "numeric", autocomplete: "off", maxLength: 3 });
    const buttons = addTo(form, "div", "", "backup-buttons");
    const back = addButton(buttons, TEXTS.gate.back, "main", close);
    back.type = "button";
    const goOn = addTo(buttons, "button", TEXTS.gate.goOn, "backup-plain");
    const ask = () => {
      question.textContent = fill(TEXTS.gate.sum, { one: sum.one, other: sum.other });
      answer.value = "";
      goOn.disabled = true;
    };
    answer.addEventListener("input", () => (goOn.disabled = !isSolved(sum, answer.value)));
    // Nobody finds it by trying all numbers.
    answer.addEventListener("change", () => {
      if (answer.value === "" || isSolved(sum, answer.value)) return;
      sum = drawSum();
      ask();
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (isSolved(sum, answer.value)) showMain();
    });
    ask();
  }

  // ---------------------------------------------------------------- the two ways

  /** `trouble`: why a file was not taken. */
  function showMain(trouble?: string): void {
    const scene = show(TEXTS.title, close);
    const both = addTo(scene, "div", "", "backup-both");

    const save = addTo(both, "section", "", "backup-box");
    addTo(save, "h3", TEXTS.save.title);
    const children = childrenToBackUp(store.children);
    if (children.length === 0) addTo(save, "p", TEXTS.save.nobody);
    else {
      addTo(save, "p", TEXTS.save.what);
      const heads = addTo(save, "div", "", "backup-heads");
      for (const child of children) heads.append(headOf(child, 40));
      addTo(save, "p", TEXTS.save.names, "backup-mind");
      addTo(save, "p", `${TEXTS.save.nothingSent} ${TEXTS.save.device}`);
      addSave(save, "main");
    }

    const restore = addTo(both, "section", "", "backup-box");
    addTo(restore, "h3", TEXTS.restore.title);
    addTo(restore, "p", TEXTS.restore.what);
    // NOTE: Without `accept`: on Android, a file which another app has stored as "octet-stream" or as text could not be chosen then.
    const input = addTo(restore, "input");
    Object.assign(input, { type: "file", hidden: true });
    input.addEventListener("change", () => {
      const [file] = input.files ?? [];
      if (file !== undefined) void open(file);
    });
    addButton(restore, TEXTS.restore.button, children.length === 0 ? "main" : "plain", () => input.click());
    const told = addTo(restore, "p", "", "backup-trouble");
    told.setAttribute("role", "alert");
    if (trouble !== undefined) {
      told.textContent = `${trouble} ${TEXTS.problems.nothingChanged}`;
      told.scrollIntoView({ block: "nearest" });
    } else told.hidden = true;
    addKept(both);
  }

  /** Whether the browser has promised to keep the data. */
  function addKept(to: HTMLElement): void {
    const box = addTo(to, "section", "", "backup-box backup-kept");
    addTo(box, "h3", TEXTS.keep.title);
    const told = addTo(box, "p");
    told.setAttribute("role", "status");
    // There, asking does not help, but the home screen does.
    const isApple = isAppleTouch(navigator) && !isOnAppleHomeScreen(navigator);
    const tell = (promised: Promised) => {
      told.textContent = TEXTS.keep[isApple && promised !== "yes" ? "apple" : promised];
      ask.hidden = isApple || promised !== "no";
    };
    const ask = addButton(box, TEXTS.keep.ask, "plain", () => {
      void askToKeep(navigator.storage).then((promised) => {
        tell(promised);
        if (promised === "no") told.textContent = TEXTS.keep.refused;
      });
    });
    ask.hidden = true;
    if (isApple) {
      addButton(box, TEXTS.keep.home, "plain", () => openHome(parent, {
        onBackup() {},
        onClose(isForGood) {
          if (isForGood) putHomeNoteAway(storage, "always");
        },
      }));
    }
    void isPromised(navigator.storage).then(tell);
  }

  /** The button, and below it what came of it. */
  function addSave(to: HTMLElement, kind: "main" | "plain", text?: string): void {
    const make = () => new File([writeBackup(store.children, Date.now())], nameOfBackup(new Date()), { type: "application/json" });
    const hasSheet = needsSheet(make());
    const told = document.createElement("p");
    told.className = "backup-told";
    told.setAttribute("role", "status");
    addButton(to, text ?? (hasSheet ? TEXTS.save.share : TEXTS.save.button), kind, () => {
      const file = make();
      saveFile(file).then(
        (how) => (told.textContent = how === "cancelled" ? "" : fill(TEXTS.save[how], { name: file.name })),
        (error: unknown) => (told.textContent = fill(TEXTS.save.failed, { reason: String(error) })),
      );
    });
    if (hasSheet) told.textContent = TEXTS.save.shareHint;
    to.append(told);
  }

  async function open(file: File): Promise<void> {
    let found: Backup | BackupProblem | "unreadable";
    try {
      // Before it is read, as a film would fill the memory.
      found = file.size > LARGEST_FILE ? "huge" : readBackup(await file.text(), Date.now());
    } catch {
      found = "unreadable";
    }
    // Closed meanwhile.
    if (ended.signal.aborted) return;
    if (typeof found === "string") showMain(TEXTS.problems[found]);
    else showBackup(found);
  }

  // ---------------------------------------------------------------- what is in the file

  function headOf({ coat = PAINTED }: Session, size = HEAD): HTMLElement {
    const head = document.createElement("span");
    head.className = "backup-head";
    head.append(createFox("head", size, coat), createSign(coat.scarf));
    return head;
  }

  function showBackup(backup: Backup): void {
    const { look } = TEXTS;
    const scene = show(look.title, showMain);
    const rows = rowsOf(store.children, backup.children);
    const isAnyHere = rows.some(({ here }) => here !== undefined);
    const isAnyNew = rows.some(({ isNew }) => isNew);
    const day = backup.saved === undefined ? look.unknownDay : fill(look.saved, { day: new Date(backup.saved).toLocaleDateString("en-GB", { dateStyle: "long" }) });
    addTo(scene, "p", isAnyNew ? day : `${day}. ${look.nothingNew}`, "backup-line");
    if (!backup.isWhole) addTo(scene, "p", look.notWhole, "backup-line backup-mind");
    const list = addTo(scene, "ul", "", "backup-list");
    const now = Date.now();
    for (const { after, here, there, notes } of rows) {
      const card = addTo(list, "li", "", "backup-box backup-child");
      card.append(headOf(after));
      const words = addTo(card, "div");
      addTo(words, "h3", whoIs(after));
      const table = addTo(words, "dl");
      const line = (name: string, child: Session) => {
        addTo(table, "dt", name);
        addTo(table, "dd", reachedBy(child, now));
      };
      if (here !== undefined && there !== undefined && isSameContent(here, there)) line(look.both, after);
      else {
        if (here !== undefined) line(look.here, here);
        if (there !== undefined) line(look.there, there);
        if (here !== undefined && there !== undefined) line(look.after, after);
      }
      for (const note of notes) addTo(words, "p", note);
    }
    if (rows.some(({ here }) => here === undefined) && rows.some(({ there }) => there === undefined)) addTo(scene, "p", look.twice, "backup-line");
    // On an empty device, it would be the same. It stands apart, so that nobody takes it by mistake.
    if (isAnyHere) addButton(addTo(scene, "div", "", "backup-buttons"), look.replace, "danger", () => askToReplace(backup));
    const buttons = addTo(scene, "div", "", "backup-buttons backup-last");
    if (isAnyNew) {
      addButton(buttons, look.add, "main", () => restore(backup, "add"));
      addButton(buttons, look.cancel, "plain", showMain);
    } else addButton(buttons, look.done, "main", showMain);
  }

  function askToReplace(backup: Backup): void {
    const { replace } = TEXTS;
    const back = () => showBackup(backup);
    const scene = show(replace.title, back);
    const box = addTo(scene, "div", "", "backup-box");
    box.setAttribute("role", "alertdialog");
    addTo(box, "p", replace.what, "backup-mind");
    const mine = childrenToBackUp(store.children);
    const isIn = (children: readonly Session[], id: string) => children.some((one) => one.id === id);
    const groups = [
      [replace.lost, mine.filter(({ id }) => !isIn(backup.children, id))],
      [replace.back, backup.children.filter(({ id }) => isIn(mine, id))],
      [replace.comes, backup.children.filter(({ id }) => !isIn(mine, id))],
    ] as const;
    for (const [title, children] of groups) {
      if (children.length === 0) continue;
      addTo(box, "h3", title);
      const list = addTo(box, "ul", "", "backup-names");
      for (const child of children) {
        const item = addTo(list, "li");
        item.append(headOf(child, 40));
        addTo(item, "span", whoIs(child));
      }
    }
    const buttons = addTo(box, "div", "", "backup-buttons");
    addButton(buttons, replace.keep, "main", back);
    addButton(buttons, replace.really, "danger", () => restore(backup, "replace"));
    addSave(box, "plain", replace.save);
  }

  function restore({ children }: Backup, how: "add" | "replace"): void {
    const before = store.children;
    if (!store.restore(children, how)) return showMain(TEXTS.problems.noRoom);
    isChanged = true;
    const after = store.children;
    for (const { id } of before) if (!after.some((one) => one.id === id)) forgetClaps(storage, id);
    const scene = show(TEXTS.done.title, close);
    const box = addTo(scene, "div", "", "backup-box");
    addTo(box, "p", TEXTS.done.all);
    const list = addTo(box, "ul", "", "backup-names");
    for (const child of after) {
      const item = addTo(list, "li");
      item.append(headOf(child, 40));
      addTo(item, "span", whoIs(child));
    }
    addButton(box, TEXTS.done.play, "main", close);
  }

  window.addEventListener("keydown", ({ code, repeat }) => {
    if (code === "Escape" && !repeat) goBack();
  }, { signal: ended.signal });
  askSum();
}
