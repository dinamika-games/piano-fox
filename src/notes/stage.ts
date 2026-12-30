// The whole screen as a game will share it out, with stand-ins for the fox, the grass and the
// hands: to try on each device whether the notes are large enough, and how the lines turn over.

import { addTo, setText } from "../dom.ts";
import { planScreen } from "../music/layout.ts";
import { Sheet } from "../music/sheet.ts";
import { type Note, type Song, struckTogether } from "../music/song.ts";
import { keepScreenOn } from "../screen.ts";
import { fill, NOTES_TEXTS } from "../developertexts.ts";

const TEXTS = NOTES_TEXTS.stage;

/** `phrases` are played without a stop, as in the concert. */
export function openStage(parent: HTMLElement, song: Song, phrases: readonly number[], fingers: boolean): void {
  const stage = addTo(parent, "div", "", "stage");
  stage.setAttribute("role", "dialog");
  stage.setAttribute("aria-label", TEXTS.open);
  const bar = addTo(stage, "div", "", "stage-bar");
  const close = addTo(bar, "button", TEXTS.close);
  const next = addTo(bar, "button", TEXTS.next);
  const again = addTo(bar, "button", TEXTS.again);
  const option = (label: string) => {
    const box = addTo(addTo(bar, "label", `${label} `), "input");
    box.type = "checkbox";
    return box;
  };
  const byItself = option(TEXTS.play);
  const rhythm = option(TEXTS.rhythm);
  const music = addTo(stage, "div", "", "stage-music");
  const paper = addTo(music, "div");
  const fox = addTo(music, "div", "🦊", "stage-fox");
  const turn = addTo(stage, "div", "", "stage-turn");
  addTo(turn, "div", TEXTS.turnIcon, "stage-turn-icon");
  addTo(turn, "p", TEXTS.turn);
  const hands = addTo(stage, "div", TEXTS.hands, "stage-hands");
  const details = addTo(stage, "p", "", "stage-details");
  details.setAttribute("role", "status");

  const sheet = new Sheet(paper, song, { phrases, fingers });
  const moments = phrases.flatMap((phrase) => struckTogether(song.phrases[phrase].notes).map((notes) => ({ phrase, notes })));
  /** The one to be played now. */
  let now = 0;
  let timer = 0;

  /** In the rhythm of one hand, only its notes. */
  const played = ({ notes }: { notes: Note[] }) => (rhythm.checked ? notes.filter(({ hand }) => hand === song.written.hands[0].hand) : notes);

  function showFox(): void {
    const place = moments[now] === undefined ? undefined : sheet.placeOf(moments[now].notes[moments[now].notes.length - 1]);
    fox.hidden = place === undefined;
    if (place === undefined) return;
    const size = 2.6 * place.lineDistance;
    fox.style.fontSize = `${size}px`;
    fox.style.transform = `translate(${place.x - size / 2}px, ${place.y - place.height / 2 - size}px)`;
  }

  function fit(): void {
    const style = getComputedStyle(stage);
    const inner = (from: "Left" | "Top", to: "Right" | "Bottom", all: number) =>
      all - Number.parseFloat(style[`padding${from}`]) - Number.parseFloat(style[`padding${to}`]);
    const [width, height] = [inner("Left", "Right", stage.clientWidth), inner("Top", "Bottom", stage.clientHeight)];
    const plan = planScreen(width, height, rhythm.checked);
    stage.style.gridTemplateRows = `${plan.bar}px ${plan.music.height}px ${plan.hands}px`;
    hands.hidden = plan.hands === 0;
    stage.classList.remove("stage-upright");
    const layout = plan.turn ? undefined : sheet.fit(plan.device, plan.music.width, plan.music.height);
    // Bars with many short notes are too wide for an upright phone also as a rhythm.
    if (layout === undefined || (layout.tooLarge && width < height)) {
      stage.classList.add("stage-upright");
      setText(details, "");
      return;
    }
    const text = fill(TEXTS.details, {
      device: TEXTS.devices[plan.device],
      width: Math.round(width),
      height: Math.round(height),
      size: layout.lineDistance,
      lines: layout.lines.length,
      slots: layout.slots.length,
    });
    const troubles = [
      ...(layout.ahead ? [] : [TEXTS.blind]),
      ...(fingers && !layout.fingers && !rhythm.checked ? [TEXTS.noFingers] : []),
      ...(layout.tooLarge ? [TEXTS.tooLarge] : []),
    ];
    setText(details, [text, ...troubles].join("; "));
    showFox();
  }

  /** The note to be played now was struck. */
  function advance(): void {
    const moment = moments[now];
    if (moment === undefined) return;
    for (const note of played(moment)) sheet.mark(note, "note-played");
    sheet.goTo(moment.phrase, moment.notes[0].start);
    now++;
    const following = moments[now];
    // A phrase which is repeated is written only once: it becomes black again.
    if (following !== undefined && following.phrase !== moment.phrase) clear(following.phrase);
    showFox();
  }

  function clear(phrase: number): void {
    for (const note of song.phrases[phrase].notes) sheet.mark(note, "note-played", false);
  }

  function goOn(): void {
    clearTimeout(timer);
    if (!byItself.checked) return;
    advance();
    const [last, following] = [moments[now - 1], moments[now]];
    if (following === undefined) {
      byItself.checked = false;
      return;
    }
    const { length, tempo } = song.phrases[last.phrase];
    const beats = following.phrase === last.phrase ? following.notes[0].start - last.notes[0].start : length - last.notes[0].start + following.notes[0].start;
    timer = window.setTimeout(goOn, (60_000 * beats) / tempo.slow);
  }

  next.addEventListener("click", advance);
  again.addEventListener("click", () => {
    const { phrase } = moments[Math.max(0, now - 1)];
    now = moments.findIndex((moment) => moment.phrase === phrase);
    clear(phrase);
    sheet.goTo(phrase, 0);
    showFox();
  });
  byItself.addEventListener("change", goOn);
  rhythm.addEventListener("change", () => {
    sheet.change({ rhythm: rhythm.checked ? song.written.hands[0].hand : undefined });
    fit();
  });
  const observer = new ResizeObserver(fit);
  observer.observe(stage);
  const letScreenOff = keepScreenOn();
  const leave = () => {
    clearTimeout(timer);
    observer.disconnect();
    letScreenOff();
    document.removeEventListener("keydown", onKey);
    stage.remove();
  };
  const onKey = ({ key }: KeyboardEvent) => {
    if (key === "Escape") leave();
  };
  document.addEventListener("keydown", onKey);
  close.addEventListener("click", leave);
  next.focus();
}
