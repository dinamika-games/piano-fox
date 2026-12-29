// For an adult with an iPhone or iPad: why and how to put the game on the home screen. The pictures are our own
// drawings of the idea, and copy neither symbols nor screens of Apple. See docs/KEEPING.md.

import { addTo } from "../dom.ts";
import { ICONS } from "../game/icons.ts";
import { HOME_TEXTS as TEXTS } from "../texts.ts";
import "../game/stage.css";
import "../backup/backup.css";
import "./home.css";

export interface HomeOptions {
  /** This page is closed before. */
  onBackup(): void;
  /** `isForGood`: do not tell it any more. */
  onClose(isForGood: boolean): void;
}

const picture = (inner: string) => `<svg class="home-picture" viewBox="0 0 120 80" aria-hidden="true">${inner}</svg>`;
const FOX = '<path class="home-fox" d="M-9 -8L-4 -4H4L9 -8L8 3L0 10L-8 3Z"/><path d="M-3 1V1M3 1V1"/>';
const ARROW = '<path class="home-mark" d="M0 14V-12M-7 -5L0 -12L7 -5"/>';

const STEPS = [
  // A file which comes out of the device.
  { text: TEXTS.steps.backup, picture: picture('<rect x="14" y="8" width="38" height="64" rx="6"/><path class="home-mark" d="M42 40H74M67 33L74 40L67 47"/><path class="home-paper" d="M82 20H99L108 29V60H82ZM99 20V29H108M89 40H101M89 48H101"/>') },
  // Something which leaves its tray. The word tells which button it is: the sign on it belongs to Apple.
  { text: TEXTS.steps.share, picture: picture(`<path d="M32 50L38 68H82L88 50"/><g transform="translate(60 34) scale(1.5)">${ARROW}</g>`) },
  // A list, and one line of it.
  { text: TEXTS.steps.add, picture: picture('<rect x="22" y="6" width="76" height="68" rx="7"/><path class="home-pale" d="M32 18H70M32 30H62M32 64H66"/><rect class="home-chosen" x="27" y="39" width="66" height="16" rx="4"/><path d="M34 47H68"/><path class="home-mark" d="M83 42V52M78 47H88"/>') },
  // A switch which is on.
  { text: TEXTS.steps.app, picture: picture('<rect x="22" y="14" width="76" height="52" rx="7"/><path d="M32 30H56"/><rect class="home-on" x="64" y="22" width="26" height="16" rx="8"/><circle class="home-knob" cx="82" cy="30" r="5.500"/><rect class="home-chosen" x="60" y="47" width="30" height="12" rx="6"/><path d="M68 53H82"/>') },
  // The fox between other icons.
  { text: TEXTS.steps.open, picture: picture(`<rect x="34" y="4" width="52" height="72" rx="7"/><g class="home-pale"><rect x="41" y="13" width="15" height="15" rx="4"/><rect x="64" y="13" width="15" height="15" rx="4"/></g><rect class="home-chosen" x="45" y="37" width="30" height="30" rx="7"/><g transform="translate(60 52)">${FOX}</g>`) },
] as const;

export function openHome(parent: HTMLElement, { onBackup, onClose }: HomeOptions): void {
  const element = addTo(parent, "div", "", "game backup home");
  element.setAttribute("role", "dialog");
  element.setAttribute("aria-label", TEXTS.title);
  const place = addTo(element, "div", "", "backup-place");
  const ended = new AbortController();
  const close = (then: () => void) => {
    ended.abort();
    element.remove();
    then();
  };
  const corner = addTo(element, "button", "", "backup-close");
  corner.innerHTML = ICONS.close;
  corner.setAttribute("aria-label", TEXTS.close);
  corner.addEventListener("click", () => close(() => onClose(false)));

  const heading = addTo(place, "h2", TEXTS.title);
  heading.tabIndex = -1;
  const why = addTo(place, "div", "", "backup-box");
  addTo(why, "p", TEXTS.why);
  addTo(why, "p", TEXTS.apart, "backup-mind");
  const list = addTo(place, "ol", "", "home-steps");
  for (const [i, step] of STEPS.entries()) {
    const item = addTo(list, "li", "", "backup-box");
    item.insertAdjacentHTML("beforeend", step.picture);
    const words = addTo(item, "div");
    addTo(words, "p", step.text);
    if (i === 0) addTo(words, "button", TEXTS.backup, "backup-main").addEventListener("click", () => close(onBackup));
  }
  addTo(place, "p", TEXTS.after, "backup-line");
  const buttons = addTo(place, "div", "", "backup-buttons");
  addTo(buttons, "button", TEXTS.never, "backup-plain").addEventListener("click", () => close(() => onClose(true)));
  // NOTE: Before the page below hears it, which may be the backup.
  window.addEventListener("keydown", (event) => {
    if (event.code !== "Escape" || event.repeat) return;
    event.stopImmediatePropagation();
    close(() => onClose(false));
  }, { signal: ended.signal, capture: true });
  heading.focus({ preventScroll: true });
}
