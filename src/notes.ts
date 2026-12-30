// A page to look at how the notes are drawn, on each device: the songs and made-up examples, for
// the developers (docs/ENGRAVING.md), and how they will fit on the screen in the game.

import { addTo, setText } from "./dom.ts";
import { linesOf } from "./music/notation.ts";
import type { Note, Song } from "./music/song.ts";
import { Staff } from "./music/staff.ts";
import { MUSIC, openMusic } from "./notes/music.ts";
import { openStage } from "./notes/stage.ts";
import { fill, NOTES_TEXTS as TEXTS } from "./developertexts.ts";
import "./style.css";
import "./notes/notes.css";

const app = document.querySelector<HTMLElement>("#app")!;
app.classList.add("notes-page");
const controls = addTo(app, "div", "", "notes-controls");

function choice(label: string, values: readonly string[], chosen: string): HTMLSelectElement {
  const select = addTo(addTo(controls, "label", `${label} `), "select");
  for (const value of values) addTo(select, "option", value).value = value;
  select.value = chosen;
  return select;
}

const example = choice(TEXTS.example, MUSIC, MUSIC[0]);
const phrase = choice(TEXTS.phrase, [TEXTS.all], TEXTS.all);
const size = choice(TEXTS.size, ["8", "10", "12", "14", "17", "20"], "12");
const bars = choice(TEXTS.bars, [TEXTS.all, "1", "2", "3"], TEXTS.all);
const fingers = addTo(addTo(controls, "label", `${TEXTS.fingers} `), "input");
fingers.type = "checkbox";
fingers.checked = true;
const asInGame = addTo(controls, "button", TEXTS.stage.open);
const hint = addTo(app, "p", TEXTS.hint);
hint.setAttribute("role", "status");
const paper = addTo(app, "div", "", "paper");

let song: Song | undefined;
let staff: Staff;
/** How often each note was touched: each time, it looks different. */
const touched = new Map<Note, number>();

async function open(): Promise<void> {
  const name = example.value;
  let opened: Song;
  try {
    opened = await openMusic(name);
  } catch (error) {
    setText(hint, error instanceof Error ? error.message : String(error));
    return;
  }
  // Loading may take longer than the next choice.
  if (example.value !== name) return;
  song = opened;
  staff = new Staff(paper, song.written);
  touched.clear();
  phrase.replaceChildren();
  for (const value of [TEXTS.all, ...song.written.phrases.map((_, i) => String(i + 1))]) addTo(phrase, "option", value).value = value;
  draw();
}

function draw(): void {
  if (song === undefined) return;
  const { tooWide } = staff.draw({
    lines: linesOf(
      song.written,
      phrase.value === TEXTS.all ? song.written.phrases.map((_, i) => i) : [Number(phrase.value) - 1],
      bars.value === TEXTS.all ? undefined : Number(bars.value),
    ),
    fingers: fingers.checked,
    width: paper.clientWidth,
    lineDistance: Number(size.value),
  });
  setText(hint, tooWide ? TEXTS.tooWide : TEXTS.hint);
}

/** The next look of the note closest to the finger. */
function touch(event: PointerEvent): void {
  const music = song === undefined ? undefined : staff.music;
  if (song === undefined || music === undefined) return;
  const box = music.svg.getBoundingClientRect();
  const [x, y] = [event.clientX - box.left, event.clientY - box.top];
  const distance = (note: Note) =>
    Math.min(
      ...note.places.map(({ from }) => {
        const drawn = music.notes.get(from);
        return drawn === undefined ? Infinity : Math.hypot(drawn.x - x, drawn.y - y);
      }),
    );
  const all = song.phrases.flatMap(({ notes }) => notes);
  const note = all.reduce((a, b) => (distance(b) < distance(a) ? b : a));
  if (distance(note) > 2 * Number(size.value)) return;
  const times = ((touched.get(note) ?? 0) + 1) % 4;
  touched.set(note, times);
  staff.mark(note, "note-played", times === 1);
  staff.mark(note, "note-hidden", times === 2);
  staff.move(note, 0, times === 3 ? -1 : 0);
  setText(hint, fill(TEXTS.touched, { key: note.key, start: note.start }));
}

example.addEventListener("change", () => void open());
for (const control of [phrase, size, bars, fingers]) control.addEventListener("change", draw);
asInGame.addEventListener("click", () => {
  if (song === undefined) return;
  const { phrases: all } = song;
  const written = phrase.value === TEXTS.all ? undefined : Number(phrase.value) - 1;
  const phrases = all.map((_, i) => i).filter((i) => written === undefined || all[i].written === written);
  openStage(app, song, phrases, fingers.checked);
});
paper.addEventListener("pointerdown", touch);
let width = 0;
new ResizeObserver(() => {
  // Drawing changes the height, but only the width matters.
  if (paper.clientWidth === width) return;
  width = paper.clientWidth;
  draw();
}).observe(paper);
void open();
