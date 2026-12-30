// The page for recording at the real piano, for an adult (TODO.md, step 0; docs/RECORDINGS.md).
//
// Nothing is recorded before the adult has agreed and pressed "Record" for each single task,
// and nothing leaves the device: the adult saves the files.

import { addTo, setText } from "./dom.ts";
import { loadClaps } from "./hearing/clapstore.ts";
import { deviceStorage, loadPiano } from "./hearing/pianostore.ts";
import { filtersOn } from "./input/applied.ts";
import { detailsOf, problemOf } from "./input/problems.ts";
import { type SoundState, SoundWatch } from "./live/sound.ts";
import { createProblemPanel } from "./problempanel.ts";
import {
  type Ending,
  FORMAT,
  FORMAT_VERSION,
  idOf,
  type Label,
  localTime,
  settingsToTell,
  troublesOf,
  writeLabel,
} from "./recording/label.ts";
import { createPicture } from "./recording/picture.ts";
import { LEAD, lengthOf, type PartId, PARTS, SLOWER, type Task, TASKS, tasksOf, timesOf } from "./recording/plan.ts";
import { nextTask, stateOf } from "./recording/progress.ts";
import { Recorder } from "./recording/recorder.ts";
import { archive, loadLabels, removeAll, removeRecording, sizeOfAll, soundOf } from "./recording/store.ts";
import { describeBrowser } from "./speed/browser.ts";
import { fill, MICROPHONE_TEXTS, RECORDING_TEXTS as TEXTS, TASK_TEXTS } from "./developertexts.ts";
import "./style.css";
import "./recording/recording.css";

const MEGABYTE = 1e6;
/** In bytes for each second: 32-bit floats, usually 48000 of them. */
const PER_SECOND = 4 * 48000;
const SKIPPED_KEY = "piano-fox-recording-skipped";

const storage = deviceStorage();
let labels: Label[] = [];
const skipped = new Set<string>(loadSkipped());
let device = navigator.userAgent;
void describeBrowser(navigator).then((text) => (device = text));
let slower = false;
/** Who does the tasks of an adult's part: a child may do them as well. */
const chosen = new Map<PartId, Task["by"]>();

const app = document.querySelector<HTMLElement>("#app")!;
const bar = addTo(app, "div", "", "record-bar");
const barText = addTo(bar, "span");
barText.setAttribute("role", "status");
const stopButton = addTo(bar, "button", TEXTS.stop);
const problemPanel = createProblemPanel();
app.append(problemPanel.element);
const failure = addTo(app, "p", "", "problem");
const screen = addTo(app, "div", "", "screen");

const recorder = new Recorder({
  onLevel(level) {
    soundState = soundWatch.add(level);
    const share = Math.min(1, Math.max(0, (level.level + 70) / 70));
    for (const { inner, note } of meters) {
      if (!inner.isConnected) continue;
      inner.style.transform = `scaleX(${share})`;
      setText(note, soundState === "fine" ? "" : soundState === "too loud" ? TEXTS.tooLoud : TEXTS.noSound);
    }
  },
  onLost(problem, details) {
    problemPanel.show(problem, details);
    showBar();
    // While recording, the end of it leads on.
    if (!isRecording) showOverview();
  },
  onFailure: (isFull, message) => fail(isFull ? TEXTS.problems.full : `${TEXTS.problems.failed} (${message})`),
});
let soundWatch = new SoundWatch();
let soundState: SoundState = "fine";
let meters: { inner: HTMLElement; note: HTMLElement }[] = [];
let isRecording = false;
let forgetScreen: (() => void) | undefined;

stopButton.addEventListener("click", () => recorder.stop());

function fail(text: string): void {
  failure.textContent = text;
  failure.hidden = text === "";
}

/** `left` in seconds, while recording. */
function showBar(left?: number): void {
  bar.classList.toggle("recording", isRecording);
  document.body.classList.toggle("is-recording", isRecording);
  document.title = isRecording ? `🔴 ${TEXTS.title}` : TEXTS.title;
  stopButton.hidden = !isRecording;
  const { recording, on, off } = TEXTS.bar;
  const time = left === undefined ? "" : ` · ${fill(TEXTS.bar.left, { seconds: Math.max(0, Math.ceil(left)) })}`;
  setText(barText, isRecording ? recording + time : recorder.setup === undefined ? off : on);
}

function clearScreen(): void {
  forgetScreen?.();
  forgetScreen = undefined;
  meters = [];
  screen.replaceChildren();
  window.scrollTo(0, 0);
}

function addButton(parent: Element, text: string, onClick: () => void, className = ""): HTMLButtonElement {
  const button = addTo(parent, "button", text, className);
  button.addEventListener("click", onClick);
  return button;
}

/** Of something which takes time, and must not be started twice. */
function addWork(parent: Element, text: string, work: () => Promise<void>, className = ""): HTMLButtonElement {
  const button = addButton(
    parent,
    text,
    async () => {
      button.disabled = true;
      fail("");
      try {
        await work();
      } catch (error) {
        // The recorder may have told already, and knows more.
        if (failure.hidden) fail(`${TEXTS.problems.failed} (${detailsOf(error)})`);
      }
      button.disabled = false;
    },
    className,
  );
  return button;
}

function addMeter(parent: Element): void {
  const filters = recorder.setup === undefined ? [] : filtersOn(recorder.setup.applied);
  if (filters.length > 0) addTo(parent, "p", fill(MICROPHONE_TEXTS.filtersOn, { filters: filters.join(", ") }));
  const meter = addTo(parent, "div", "", "meter");
  addTo(meter, "span", TEXTS.level);
  const inner = addTo(addTo(meter, "div", "", "bar"), "div");
  meters.push({ inner, note: addTo(meter, "p") });
}

const minutesOf = (tasks: readonly Task[]) => Math.ceil(lengthOf(tasks).all / 60);
const nameOf = (part: PartId) => fill(TEXTS.part, { number: PARTS.indexOf(part) + 1, title: TEXTS.parts[part].title });
const isDone = (part: PartId) => nextTask(part, labels, skipped) === undefined;

// The screens.

function showConsent(): void {
  clearScreen();
  addTo(screen, "h1", TEXTS.title);
  addTo(screen, "h2", TEXTS.consent.title);
  const list = addTo(screen, "ul");
  for (const point of TEXTS.consent.points) addTo(list, "li", point);
  const label = addTo(screen, "label", "", "accept");
  const box = addTo(label, "input");
  box.type = "checkbox";
  label.append(` ${TEXTS.consent.accept}`);
  const start = addWork(
    screen,
    TEXTS.consent.start,
    async () => {
      // Asks the browser not to clean up our files by itself. It may refuse.
      await navigator.storage.persist?.();
      await turnOn();
      showOverview();
    },
    "main",
  );
  start.disabled = true;
  box.addEventListener("change", () => (start.disabled = !box.checked));
  addBack();
  // Whoever only wants to save or delete needs no microphone.
  if (labels.length > 0) showFiles();
}

function addBack(): void {
  addTo(addTo(screen, "p"), "a", TEXTS.back).href = "./test.html";
}

/** Returns whether the microphone is on. */
async function turnOn(): Promise<boolean> {
  problemPanel.clear();
  if (recorder.setup !== undefined) return true;
  try {
    soundWatch = new SoundWatch();
    await recorder.turnOn();
  } catch (error) {
    problemPanel.show(problemOf(error, window.isSecureContext), detailsOf(error));
  }
  showBar();
  return recorder.setup !== undefined;
}

function showOverview(): void {
  clearScreen();
  addTo(screen, "h1", TEXTS.title);
  addTo(screen, "p", TEXTS.setup);
  addTo(screen, "p", fill(TEXTS.allTime, { minutes: minutesOf(TASKS) }));
  void warnOfSpace(addTo(screen, "p", "", "problem"));
  const parts = addTo(screen, "div", "", "columns");
  const following = PARTS.find((part) => !isDone(part));
  for (const id of PARTS) {
    const tasks = tasksOf(id);
    const part = addTo(parts, "section", "", "part");
    addTo(part, "h3", nameOf(id));
    addTo(part, "p", TEXTS.parts[id].about);
    const done = tasks.filter((task) => stateOf(task, labels, skipped) !== "open").length;
    const state = isDone(id) ? TEXTS.finished : fill(TEXTS.progress, { done, all: tasks.length });
    addTo(part, "p", `${fill(TEXTS.minutes, { minutes: minutesOf(tasks) })} · ${state}`);
    if (!isDone(id)) {
      addButton(part, done > 0 ? TEXTS.continuePart : TEXTS.startPart, () => showNext(id), id === following ? "main" : "");
    }
    addTasks(part, tasks);
  }
  showFiles();
  if (recorder.setup === undefined) {
    addWork(screen, TEXTS.on, async () => {
      if (await turnOn()) showOverview();
    });
  } else {
    addButton(screen, TEXTS.off, () => {
      recorder.turnOff();
      showBar();
      showOverview();
    });
  }
  addBack();
}

function addTasks(part: Element, tasks: readonly Task[]): void {
  const details = addTo(part, "details");
  addTo(details, "summary", TEXTS.tasks);
  const list = addTo(details, "ul", "", "plain");
  for (const task of tasks) {
    const item = addTo(list, "li");
    const state = stateOf(task, labels, skipped);
    const names = { recorded: TEXTS.recorded, skipped: TEXTS.skipped, open: TEXTS.notRecorded };
    addTo(item, "span", `${TASK_TEXTS[task.text].title}: ${names[state]}`);
    addButton(item, TEXTS.open, () => showTask(task));
    for (const label of labels.filter((one) => one.task.id === task.id)) {
      const row = addTo(item, "div", "", "take");
      const time = new Date(label.recordedAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" });
      const judged = label.asAsked === null ? TEXTS.unchecked : label.asAsked ? "✅" : "≠";
      addButton(row, `${time} ${judged}`, () => void showReview(label));
      addDelete(row, TEXTS.files.delete, async () => {
        await remove(label);
        showOverview();
      });
      // What waits for an answer must be seen.
      if (label.asAsked === null) details.open = true;
    }
  }
}

/** Asks once more, before it deletes. */
function addDelete(parent: Element, text: string, work: () => Promise<void>, question = ""): void {
  const place = addTo(parent, "span", "", "delete");
  const ask = addButton(place, text, () => {
    ask.hidden = true;
    const answer = addTo(place, "span", question);
    addWork(answer, TEXTS.files.yesDelete, work);
    addButton(answer, TEXTS.files.no, () => {
      answer.remove();
      ask.hidden = false;
    });
  });
}

async function warnOfSpace(target: HTMLElement): Promise<void> {
  target.hidden = true;
  const { quota, usage } = await navigator.storage.estimate();
  const open = TASKS.filter((task) => stateOf(task, labels, skipped) === "open");
  const needed = lengthOf(open).sound * PER_SECOND;
  const free = (quota ?? Infinity) - (usage ?? 0);
  if (free >= needed) return;
  target.textContent = fill(TEXTS.problems.little, inMegabytes({ megabytes: free, needed }));
  target.hidden = false;
}

const inMegabytes = <T extends Record<string, number>>(sizes: T) =>
  Object.fromEntries(Object.entries(sizes).map(([name, bytes]) => [name, Math.ceil(bytes / MEGABYTE)]));

function showFiles(): void {
  const section = addTo(screen, "section", "", "files");
  addTo(section, "h2", TEXTS.files.title);
  const summary = addTo(section, "p", labels.length === 0 ? TEXTS.files.none : "");
  if (labels.length === 0) return;
  const voices = labels.filter((label) => label.voices).length;
  const showSize = (bytes: number) => {
    summary.textContent = fill(TEXTS.files.count, { count: labels.length, voices, ...inMegabytes({ megabytes: bytes }) });
  };
  void sizeOfAll(labels).then(showSize);
  const unchecked = labels.filter(({ asAsked }) => asAsked === null).length;
  if (unchecked > 0) addTo(section, "p", fill(TEXTS.files.unchecked, { count: unchecked }));
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  addWork(section, TEXTS.files.save, () => save(status), "main");
  section.append(status);
  addDelete(
    section,
    TEXTS.files.deleteAll,
    async () => {
      await removeAll();
      labels = [];
      skipped.clear();
      saveSkipped();
      if (recorder.setup === undefined) showConsent();
      else showOverview();
    },
    TEXTS.files.reallyDeleteAll,
  );
}

let savedUrl: string | undefined;
async function save(status: HTMLElement): Promise<void> {
  const time = new Date();
  const name = fill(TEXTS.files.archive, { time: localTime(time) });
  const readme = fill(TEXTS.files.readme, { time: time.toLocaleString(), device });
  const file = await archive(labels, name, readme, (share) =>
    setText(status, fill(TEXTS.files.preparing, { percent: Math.floor(100 * share) })),
  );
  // NOTE: Nobody tells when the browser has written the download, so the address stays until the next one.
  if (savedUrl !== undefined) URL.revokeObjectURL(savedUrl);
  savedUrl = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = savedUrl;
  link.download = `${name}.zip`;
  link.click();
  status.textContent = fill(TEXTS.files.saved, { name: link.download, ...inMegabytes({ megabytes: file.size }) });
}

async function remove(label: Label): Promise<void> {
  await removeRecording(label.id);
  labels = labels.filter((other) => other !== label);
}

function showNext(part: PartId, after?: Task): void {
  const task = nextTask(part, labels, skipped, after);
  if (task === undefined) showPartDone(part);
  else showTask(task);
}

function showTask(task: Task): void {
  clearScreen();
  const { title, text } = TASK_TEXTS[task.text];
  const tasks = tasksOf(task.part);
  addTo(screen, "p", fill(TEXTS.task, { part: nameOf(task.part), number: tasks.indexOf(task) + 1, all: tasks.length }));
  addTo(screen, "h1", title);
  const instruction = addTo(screen, "p", text, "instruction");
  const picture = createPicture(task);
  screen.append(picture.element);
  picture.show(undefined);
  const pace = addTo(screen, "div", "", "pace");
  const countdown = addTo(screen, "p", "", "countdown");
  addMeter(screen);

  const options = addTo(screen, "div", "", "options");
  const isChildsPart = task.by === "child";
  let by = isChildsPart ? "child" : (chosen.get(task.part) ?? task.by);
  if (!isChildsPart) {
    const who = addTo(options, "fieldset", "", "mode");
    addTo(who, "legend", TEXTS.who.title);
    addTo(who, "span", `${TEXTS.who.title} `);
    for (const choice of ["adult", "child"] as const) {
      const label = addTo(who, "label");
      const input = addTo(label, "input");
      input.type = "radio";
      input.name = "who";
      input.checked = by === choice;
      input.addEventListener("change", () => {
        by = choice;
        chosen.set(task.part, choice);
      });
      label.append(` ${TEXTS.who[choice]}`);
    }
  }
  const canBeSlower = task.cues.some(({ play }) => typeof play[0] === "number");
  const length = addTo(options, "span");
  const slowness = () => (canBeSlower && slower ? SLOWER : 1);
  const showLength = () => setText(length, fill(TEXTS.seconds, { seconds: Math.round(timesOf(task, slowness()).end) }));
  showLength();
  if (canBeSlower) {
    const label = addTo(options, "label");
    const box = addTo(label, "input");
    box.type = "checkbox";
    box.checked = slower;
    box.addEventListener("change", () => {
      slower = box.checked;
      showLength();
    });
    label.append(` ${TEXTS.slower}`);
  }
  const already = labels.some((label) => label.task.id === task.id);
  if (already) addTo(options, "p", TEXTS.already);

  const buttons = addTo(screen, "div", "", "buttons");
  addWork(
    buttons,
    already ? TEXTS.recordAgain : TEXTS.record,
    async () => {
      if (!(await turnOn())) return;
      options.hidden = buttons.hidden = true;
      instruction.classList.add("small-now");
      try {
        await record(task, by, slowness(), {
          onTime(seconds, at, share) {
            picture.show(at);
            setText(countdown, seconds < LEAD ? fill(TEXTS.getReady, { seconds: Math.ceil(LEAD - seconds) }) : "");
            pace.style.transform = `scaleX(${share})`;
          },
        });
      } finally {
        options.hidden = buttons.hidden = false;
        instruction.classList.remove("small-now");
      }
    },
    "main record",
  );
  addButton(buttons, TEXTS.skip, () => {
    if (stateOf(task, labels, skipped) === "open") {
      skipped.add(task.id);
      saveSkipped();
    }
    showNext(task.part, task);
  });
  addButton(buttons, TEXTS.overview, showOverview);
}

/** `at` is the cue which is lit, and `share` how much of its time is left. */
interface Shows {
  onTime(seconds: number, at: number | undefined, share: number): void;
}

async function record(task: Task, by: Task["by"], slowness: number, { onTime }: Shows): Promise<void> {
  const now = new Date();
  const { cues, end } = timesOf(task, slowness);
  const setup = recorder.setup!;
  const { id, part, mode, touch, voice, noise } = task;
  const { title, text } = TASK_TEXTS[task.text];
  const asked = task.cues.map(({ play, expected }, i) => ({ seconds: cues[i], play, expected }));
  const label: Label = {
    format: FORMAT,
    version: FORMAT_VERSION,
    id: idOf(task, now),
    recordedAt: now.toISOString(),
    app: __APP__,
    task: { id, part, mode, touch, voice, noise, title, text, beatSeconds: task.beat * slowness },
    by,
    asked,
    // Until we know better: the page may be closed in the middle.
    ending: "broken off" as Ending,
    asAsked: null,
    voices: voice !== "none",
    note: "",
    sound: null,
    microphone: { applied: setup.applied, settings: settingsToTell(setup.settings), fellBack: setup.fellBack },
    audio: { sampleRate: setup.sampleRate, baseLatency: setup.baseLatency },
    device,
    piano: loadPiano(storage) ?? null,
    clapLevel: loadClaps(storage, { child: "", microphone: setup.microphone }) ?? null,
  };
  const last = end - (cues.at(-1) ?? 0);
  let recorded;
  isRecording = true;
  showBar(end);
  try {
    recorded = await recorder.record({ id: label.id, label: writeLabel(label), length: end, count: cues.length }, (seconds) => {
      const at = cues.filter((cue) => cue <= seconds).length - 1;
      const until = cues[at + 1] ?? cues[at] + last;
      showBar(end - seconds);
      const share = at < 0 ? 0 : Math.max(0, Math.min(1, (until - seconds) / (until - cues[at])));
      onTime(seconds, at < 0 ? undefined : at, share);
      return at < 0 ? undefined : at;
    });
  } catch (error) {
    // Its label may be there already.
    labels = await loadLabels();
    throw error;
  } finally {
    isRecording = false;
    showBar();
  }
  const { sound, ending, shown } = recorded;
  label.sound = { ...sound, sampleRate: setup.sampleRate };
  label.ending = ending;
  // What never lit up was not asked.
  label.asked = asked.flatMap((cue, i) => {
    const at = shown[i];
    return at === undefined ? [] : [{ ...cue, seconds: Math.round(1000 * at) / 1000 }];
  });
  labels.push(label);
  try {
    await recorder.writeLabel(label.id, writeLabel(label));
  } catch {
    // Already told: there is no space. One can still delete it here.
  }
  await showReview(label);
}

async function showReview(label: Label): Promise<void> {
  const sound = await soundOf(label.id);
  const url = sound === undefined ? undefined : URL.createObjectURL(sound);
  clearScreen();
  forgetScreen = () => {
    if (url !== undefined) URL.revokeObjectURL(url);
  };
  const { review } = TEXTS;
  addTo(screen, "p", label.task.title);
  addTo(screen, "h1", review.title);
  if (label.ending !== "complete") addTo(screen, "p", review.ends[label.ending], "warning");
  const lost = (label.sound?.gaps ?? []).reduce((sum, { frames }) => sum + frames, 0) / label.audio.sampleRate;
  for (const trouble of troublesOf(label)) addTo(screen, "p", fill(review[trouble], { seconds: lost.toFixed(2) }), "warning");
  const acts = label.asked.some(({ play }) => play.length > 0);
  addTo(screen, "p", !acts ? review.allSounds : label.task.mode === "clapping" ? review.allClaps : review.all);

  const voices = addTo(screen, "label", "", "accept");
  const voicesBox = addTo(voices, "input");
  voicesBox.type = "checkbox";
  voicesBox.checked = label.voices;
  voices.append(` ${review.voices}`);

  const task = TASKS.find(({ id }) => id === label.task.id);
  const goOn = () => {
    if (task === undefined) showOverview();
    else showNext(task.part, task);
  };
  const judge = async (asAsked: boolean) => {
    label.asAsked = asAsked;
    label.voices = voicesBox.checked;
    label.note = note.value.trim();
    await recorder.writeLabel(label.id, writeLabel(label));
    goOn();
  };
  const buttons = addTo(screen, "div", "", "buttons review");
  addWork(buttons, review.yes, () => judge(true), "main");
  addWork(buttons, review.again, async () => {
    await remove(label);
    if (task === undefined) showOverview();
    else showTask(task);
  });

  const different = addTo(screen, "section", "", "different");
  addTo(different, "p", review.differentHint);
  const noteLabel = addTo(different, "label", `${review.note}: `);
  const note = addTo(noteLabel, "input");
  note.type = "text";
  note.maxLength = 300;
  note.value = label.note;
  addWork(different, review.different, () => judge(false));

  if (url !== undefined) {
    addTo(screen, "p", review.listen);
    const player = addTo(screen, "audio");
    player.controls = true;
    player.src = url;
  }
}

function showPartDone(part: PartId): void {
  clearScreen();
  addTo(screen, "h1", fill(TEXTS.partDone.title, { title: TEXTS.parts[part].title }));
  addTo(screen, "p", TEXTS.partDone.text);
  const following = PARTS.find((id) => !isDone(id));
  const buttons = addTo(screen, "div", "", "buttons");
  if (following === undefined) addTo(buttons, "p", TEXTS.partDone.allDone);
  else {
    const text = fill(TEXTS.partDone.next, { title: nameOf(following), minutes: minutesOf(tasksOf(following)) });
    addButton(buttons, text, () => showNext(following), "main");
  }
  addButton(buttons, TEXTS.overview, showOverview);
  showFiles();
}

function loadSkipped(): string[] {
  try {
    const ids: unknown = JSON.parse(storage?.getItem(SKIPPED_KEY) ?? "[]");
    return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function saveSkipped(): void {
  try {
    storage?.setItem(SKIPPED_KEY, JSON.stringify([...skipped]));
  } catch {
    // Then it is asked again next time.
  }
}

fail("");
showBar();
try {
  labels = await loadLabels();
  showConsent();
} catch (error) {
  fail(`${TEXTS.problems.storage} (${detailsOf(error)})`);
}
