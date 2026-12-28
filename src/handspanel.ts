// The part of the page which finds out how loud the child claps. Only to try it out: in the
// game, the fox asks for the four claps ("Hello, hands!", a task of step 1).

import { type ClapLevel, SOFTER, type SoundHeard } from "./hearing/clapfinder.ts";
import { type Clapping, forgetClaps, loadClaps, saveClaps, type StoredClaps } from "./hearing/clapstore.ts";
import { ClapLevelFollower, HelloHands, type HelloHandsState } from "./hearing/hellohands.ts";
import { deviceStorage } from "./hearing/pianostore.ts";
import { fill, HANDS_TEXTS } from "./texts.ts";

export interface HandsPanel {
  element: HTMLElement;
  /** The name of the microphone which was turned on; undefined: it is off. */
  setMicrophone(name: string | undefined): void;
  /** The page listens for something else, so nobody can clap. */
  stop(): void;
  /** All which the finder tells while the page listens for claps, and until when it has told all. */
  add(sound: SoundHeard): void;
  setHeardUntil(seconds: number): void;
}

export interface HandsPanelHandlers {
  /** The page has to listen for claps now. */
  onStart(): void;
  onLevel(level: ClapLevel | undefined): void;
}

/** NOTE: Until there are sessions, all children are one (step 2 of TODO.md). */
const CHILD = "";

export function createHandsPanel({ onStart, onLevel }: HandsPanelHandlers): HandsPanel {
  const storage = deviceStorage();
  let whose: Clapping | undefined;
  /** As measured by "Hello, hands!", and the lower level since then, if there is one. */
  let measured: StoredClaps | undefined;
  let lowered: ClapLevel | undefined;
  /** Whether the browser stored it; otherwise, for which microphone it is. */
  let kept = true;
  let measuredWith: string | undefined;
  let hello: HelloHands | undefined;
  let follower = new ClapLevelFollower();

  const element = document.createElement("section");
  element.className = "hands";
  const add = <Tag extends keyof HTMLElementTagNameMap>(tag: Tag, text = "") => {
    const child = document.createElement(tag);
    child.textContent = text;
    element.append(child);
    return child;
  };
  add("h2", HANDS_TEXTS.title);
  add("p", HANDS_TEXTS.introduction);
  const startButton = add("button");
  const needsMicrophone = add("p", HANDS_TEXTS.needsMicrophone);
  const prompt = add("p");
  prompt.className = "prompt";
  prompt.setAttribute("role", "status");
  const stored = add("p");
  const forgetButton = add("button", HANDS_TEXTS.forget);

  function show(): void {
    startButton.textContent = hello !== undefined ? HANDS_TEXTS.stop : measured === undefined ? HANDS_TEXTS.start : HANDS_TEXTS.startAgain;
    startButton.disabled = whose === undefined;
    needsMicrophone.hidden = whose !== undefined;
    stored.hidden = whose === undefined;
    forgetButton.hidden = measured === undefined;
    if (measured === undefined) stored.textContent = HANDS_TEXTS.none;
    else {
      const texts = [fill(HANDS_TEXTS.level, { level: measured.level.toFixed(0), softer: SOFTER })];
      if (lowered !== undefined) texts.push(fill(HANDS_TEXTS.lowered, { level: lowered.level.toFixed(0) }));
      const time = new Date(measured.measuredAt).toLocaleTimeString([], { timeStyle: "short" });
      texts.push(kept ? fill(HANDS_TEXTS.stored, { time }) : HANDS_TEXTS.notStored);
      stored.textContent = texts.join(" ");
    }
  }

  const level = () => lowered ?? measured;

  function use(newLevel: StoredClaps | undefined, isKept = true): void {
    measured = newLevel;
    kept = isKept;
    lowered = undefined;
    follower = new ClapLevelFollower();
    onLevel(level());
  }

  function forget(): void {
    forgetClaps(storage);
    use(undefined);
  }

  function follow(state: HelloHandsState): void {
    if (state.state === "asking") {
      const { claps, again } = state;
      const text = claps > 0 ? HANDS_TEXTS.heard : again === undefined ? HANDS_TEXTS.clap : HANDS_TEXTS.again[again];
      const filled = fill(text, { claps });
      // NOTE: Only when it changes, or a screen reader would say it again and again.
      if (prompt.textContent !== filled) prompt.textContent = filled;
      return;
    }
    hello = undefined;
    if (state.state === "failed") {
      // The old level may be wrong, too, or nobody would have tried again.
      forget();
      prompt.textContent = `${HANDS_TEXTS.failed[state.problem]} ${HANDS_TEXTS.goOn}`;
    } else {
      const claps = { level: state.level.level, measuredAt: Date.now() };
      use(claps, whose !== undefined && saveClaps(storage, whose, claps));
      measuredWith = whose?.microphone;
      prompt.textContent = HANDS_TEXTS.done + (state.level.but === undefined ? "" : ` ${HANDS_TEXTS.but[state.level.but]}`);
    }
    show();
  }

  function stop(): void {
    if (hello === undefined) return;
    hello = undefined;
    prompt.textContent = "";
    show();
  }

  startButton.addEventListener("click", () => {
    if (hello !== undefined) {
      stop();
      return;
    }
    onStart();
    hello = new HelloHands();
    follow(hello.state);
    show();
  });
  forgetButton.addEventListener("click", () => {
    stop();
    forget();
    prompt.textContent = "";
    show();
  });
  show();

  return {
    element,
    setMicrophone(name) {
      stop();
      prompt.textContent = "";
      whose = name === undefined ? undefined : { child: CHILD, microphone: name };
      // NOTE: Looked up each time, as it may have been off for long. What the browser does not keep stays.
      const lookUp = kept || name !== measuredWith;
      if (whose !== undefined) use(lookUp ? loadClaps(storage, whose) : measured, lookUp);
      show();
    },
    stop,
    add(sound) {
      if (hello !== undefined) {
        follow(hello.add(sound));
        return;
      }
      const lower = measured === undefined ? undefined : follower.add(sound);
      if (lower === undefined) return;
      lowered = lower;
      onLevel(lower);
      prompt.textContent = HANDS_TEXTS.softer;
      show();
    },
    setHeardUntil(seconds) {
      if (hello !== undefined) follow(hello.setHeardUntil(seconds));
    },
  };
}
