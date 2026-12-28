// The page `games.html`, for the developers: tries out the frame of the games (docs/GAMES.md) with all kinds of rules.

import { addTo } from "./dom.ts";
import type { GameKind } from "./game/game.ts";
import { type KeptGame, openGame } from "./game/gamepage.ts";
import type { RulesChoice } from "./game/rules.ts";
import { trial } from "./games/trial.ts";
import { passageOfKeys } from "./judge/passage.ts";
import { CLAP_CODE, PLACES } from "./input/keys.ts";
import { MUSIC, openMusic } from "./notes/music.ts";
import { GAMES_PAGE_TEXTS as TEXTS } from "./texts.ts";
import "./style.css";

const app = document.querySelector<HTMLElement>("#app")!;
addTo(app, "h1", TEXTS.title);
addTo(app, "p", TEXTS.hint);
const setting = addTo(app, "p");
function choice(text: string, options: readonly (readonly [value: string, text: string])[]): HTMLSelectElement {
  const select = addTo(addTo(setting, "label", `${text} `), "select");
  for (const [value, name] of options) select.add(new Option(name, value));
  setting.append(" ");
  return select;
}
function check(text: string, checked: boolean): HTMLInputElement {
  const label = addTo(setting, "label");
  const box = addTo(label, "input");
  box.type = "checkbox";
  box.checked = checked;
  label.append(` ${text} `);
  return box;
}
const { label, ...names } = TEXTS.rules;
const kind = choice(label, Object.entries(names));
const song = choice(TEXTS.song, MUSIC.map((name) => [name, name]));
const player = choice(TEXTS.player.label, [["you", TEXTS.player.you], ["right", TEXTS.player.right], ["mistakes", TEXTS.player.mistakes]]);
const fingers = check(TEXTS.fingers, true);
const microphone = check(TEXTS.microphone, false);
const open = addTo(addTo(app, "p"), "button", TEXTS.open);

/** As a session will do it later: whoever leaves the game goes on at the same place. */
const kept = new Map<string, KeptGame>();

async function rulesOf(): Promise<RulesChoice> {
  const chosen = kind.value as RulesChoice["kind"];
  if (chosen === "ear") return { kind: chosen, passages: [passageOfKeys(64, 62), passageOfKeys(60, 64), passageOfKeys(64, 62, 60)], tempo: 80 };
  if (chosen === "free") return { kind: chosen, seconds: 20 };
  return { kind: chosen, song: await openMusic(song.value) };
}

/** The C at the left end of the keys of the computer, as long as nobody moves it. */
const LEFT = 60;
/** With mistakes, every so many-th note is another one. */
const EVERY = 6;

/** The computer sits at its own keys: it sees what a game sees, and plays what is asked for, when it is due. */
function playedByItself(kind: GameKind, withMistakes: boolean): GameKind {
  return {
    ...kind,
    make(stage) {
      const game = kind.make(stage);
      let coming: { due: number | undefined; codes: string[] } | undefined;
      let count = 0;
      let now = 0;
      return {
        ...game,
        hear(event) {
          game.hear?.(event);
          if (event.what === "verdict" && event.how !== "right") coming = undefined;
          if (event.what !== "ask") return;
          const wrong = withMistakes && ++count % EVERY === 0 ? 1 : 0;
          const { keys } = event.note;
          const codes = keys === "clap" ? (wrong === 1 ? [] : [CLAP_CODE]) : keys.flatMap((key) => Object.entries(PLACES).flatMap(([code, place]) => (LEFT + place === key + wrong ? [code] : [])));
          coming = { due: event.due ?? now + 0.8, codes };
        },
        draw(moment) {
          ({ now } = moment);
          game.draw?.(moment);
          if (coming?.due === undefined || now < coming.due) return;
          const { codes } = coming;
          coming = undefined;
          for (const code of codes) for (const type of ["keydown", "keyup"]) window.dispatchEvent(new KeyboardEvent(type, { code }));
        },
      };
    },
  };
}

open.addEventListener("click", async () => {
  open.disabled = true;
  const rules = await rulesOf();
  const name = `${kind.value} ${song.value}`;
  openGame(document.body, {
    game: player.value === "you" ? trial(rules.kind) : playedByItself(trial(rules.kind), player.value === "mistakes"),
    rules,
    fingers: fingers.checked,
    listens: microphone.checked,
    kept: kept.get(name),
    keep: (state) => kept.set(name, state),
    onClose(isDone) {
      if (isDone) kept.delete(name);
      open.disabled = false;
      open.focus();
    },
  });
});
addTo(addTo(app, "p"), "a", TEXTS.back).href = "./";
