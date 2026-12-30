// Two functions which run in the page itself, for run.mjs and concert.mjs: one plays, and one watches what is heard and shown.

/** Runs in the page before all else: plays what the game asks for on the keys of the computer, but for what is in `plan`. */
export function player() {
  window.plan = {};
  window.slower = 1;
  const PLACES = "KeyA KeyW KeyS KeyE KeyD KeyF KeyT KeyG KeyY KeyH KeyU KeyJ KeyK KeyO KeyL KeyP Semicolon Quote".split(" ");
  const press = (code) => ["keydown", "keyup"].forEach((type) => dispatchEvent(new KeyboardEvent(type, { code })));
  let [seen, asked] = [0, 0];
  let timers = [];
  const strike = (keys) => {
    // NOTE: The game itself moves the keys to where most of its notes are (`Keys.reach`), so begin at the left end: C2.
    let left = 36;
    for (let i = 0; i < 3; i++) press("ArrowLeft");
    for (const key of keys) {
      for (; key < left; left -= 12) press("ArrowLeft");
      for (; key > left + 17; left += 12) press("ArrowRight");
      press(PLACES[key - left]);
    }
  };
  setInterval(() => {
    for (const { event, at, due, keys } of (window.gameEvents ?? []).slice(seen)) {
      seen++;
      if (event === "over") {
        timers.forEach(clearTimeout);
        timers = [];
      }
      if (event !== "ask") continue;
      const { late = 0, wrong = 0 } = plan[asked++] ?? {};
      if (late === null) continue;
      const after = due === undefined ? 0.8 : due - at + late * slower;
      timers.push(setTimeout(() => strike(keys.map((key) => key + wrong)), Math.max(0, 1000 * after)));
    }
  }, 5);
}

/** Runs in the page before all else. All times are those of the AudioContext, as in the sound of the microphone. */
export function watch() {
  const seen = (window.seen = { onsets: [], shown: [], moves: [], behind: 0, lost: 0, context: undefined });
  window.AudioContext = class extends AudioContext {
    constructor(...all) {
      super(...all);
      seen.context = this;
    }
  };
  let least = Infinity;
  window.Worker = class extends Worker {
    constructor(...all) {
      super(...all);
      this.addEventListener("message", ({ data }) => {
        if (data.type === "onset") seen.onsets.push(data.onset.seconds);
        if (data.type === "report") seen.lost = data.report.lostSeconds;
        if (data.type !== "heard") return;
        const delay = performance.now() / 1000 - data.heard.seconds;
        least = Math.min(least, delay);
        seen.behind = Math.max(seen.behind, delay - least);
      });
    }
  };
  const known = new WeakSet();
  let before = "";
  const look = () => {
    requestAnimationFrame(look);
    const now = seen.context?.currentTime;
    if (now === undefined) return;
    const fresh = [...document.querySelectorAll(".run-flowers > .run-new, .run-answers > .run-new")].filter((one) => !known.has(one));
    for (const one of fresh) known.add(one);
    // The flower and the paw print come together.
    if (fresh.length > 0) seen.shown.push(now);
    const place = document.querySelector(".game-fox")?.style.transform ?? "";
    if (place !== before) seen.moves.push(now - (seen.context.outputLatency || 0));
    before = place;
  };
  requestAnimationFrame(look);
}
