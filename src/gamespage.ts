// The page `games.html`, for the developers: tries out the frame of the games (docs/GAMES.md) with all kinds of rules.

import { addTo } from "./dom.ts";
import type { GameKind } from "./game/game.ts";
import { type KeptGame, openGame } from "./game/gamepage.ts";
import type { RulesChoice } from "./game/rules.ts";
import { randomNumbers } from "./games/seed.ts";
import { hideAndSeek } from "./games/hideandseek.ts";
import { concert } from "./games/concert.ts";
import { hurdles } from "./games/hurdles.ts";
import { listen } from "./games/listen.ts";
import { steppingStones } from "./games/steppingstones.ts";
import { theRun } from "./games/therun.ts";
import { trial } from "./games/trial.ts";
import { openHello } from "./hello/hellopage.ts";
import { tonesToCall } from "./judge/drawncalls.ts";
import { passageOfKeys } from "./judge/passage.ts";
import type { RepetitionState } from "./judge/repetition.ts";
import { CLAP_CODE, PLACES } from "./input/keys.ts";
import type { Song } from "./music/song.ts";
import { MUSIC, openMusic } from "./notes/music.ts";
import { GAMES_PAGE_TEXTS as TEXTS } from "./texts.ts";
import "./style.css";

const app = document.querySelector<HTMLElement>("#app")!;
addTo(app, "h1", TEXTS.title);
addTo(app, "p", TEXTS.hint);
let setting = addTo(app, "p");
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
const game = choice(TEXTS.game, Object.entries(TEXTS.games));
const tones = choice(TEXTS.tones.label, [["five", TEXTS.tones.five], ["three", TEXTS.tones.three]]);
const player = choice(TEXTS.player.label, [["you", TEXTS.player.you], ["right", TEXTS.player.right], ["mistakes", TEXTS.player.mistakes]]);
const microphone = check(TEXTS.microphone, false);
const open = addTo(addTo(app, "p"), "button", TEXTS.open);
// As the screen of a level will do it.
const hello = addTo(app, "p");
for (const what of ["piano", "hands"] as const) {
  addTo(hello, "button", TEXTS.hello[what]).addEventListener("click", () => {
    openHello(document.body, {
      what,
      onClose(by) {
        events.push({ event: "hello", what, by });
        if (by !== undefined) microphone.checked = by !== "keys";
        if (by === "claps") game.value = "hurdles";
      },
    });
  });
  hello.append(" ");
}
addTo(app, "h2", TEXTS.frame);
setting = addTo(app, "p");
const { label, ...names } = TEXTS.rules;
const kind = choice(label, Object.entries(names));
const song = choice(TEXTS.song, MUSIC.map((name) => [name, name]));
const fingers = check(TEXTS.fingers, true);
const stuck = check(TEXTS.stuck, false);
/** For the tools: the notes are drawn from this number, so the same ones each time; and all what a game was told is kept in `gameEvents`. */
const seed = new URLSearchParams(location.search).get("seed");
/** The same for the beats a minute of all games with the music of a song. */
const tempo = Number(new URLSearchParams(location.search).get("tempo") ?? 0);
const atTempo = (music: Song): Song => (tempo > 0 ? { ...music, phrases: music.phrases.map((phrase) => ({ ...phrase, tempo: { slow: tempo, song: tempo } })) } : music);
const events: object[] = [];
Object.assign(window, { gameEvents: events });

/** As a session will do it later: whoever leaves the game goes on at the same place. */
const kept = new Map<string, KeptGame>();

const chosenTones = () => tonesToCall(tones.value === "three" ? [60, 62, 64] : [60, 62, 64, 65, 67]);

async function rulesOf(): Promise<RulesChoice> {
  if (game.value === "stones") {
    const random = seed === null ? undefined : randomNumbers(Number(seed));
    return { kind: "reading", drawn: { tones: chosenTones(), random } };
  }
  if (game.value === "burrows") {
    const random = seed === null ? undefined : randomNumbers(Number(seed));
    return { kind: "ear", drawn: { tones: chosenTones(), random }, tempo: 80 };
  }
  if (game.value === "hurdles") return { kind: "clapping", song: atTempo(await openMusic(song.value)) };
  if (game.value === "run") return { kind: "song", song: atTempo(await openMusic(song.value)) };
  if (game.value === "listen") return { kind: "listen", song: atTempo(await openMusic(song.value)) };
  if (game.value === "concert") return { kind: "concert", song: atTempo(await openMusic(song.value)), encore: true };
  const chosen = kind.value as RulesChoice["kind"];
  if (chosen === "ear") return { kind: chosen, passages: [passageOfKeys(64, 62), passageOfKeys(60, 64), passageOfKeys(64, 62, 60)], tempo: 80 };
  if (chosen === "free") return { kind: chosen, seconds: 20 };
  return { kind: chosen, song: await openMusic(song.value) } as RulesChoice;
}

/** What would be kept after five mistakes in a phrase of a song: the next try has all the help. In reading games, three wrong keys at one note are enough. */
function afterFive({ kind }: RulesChoice): Partial<RepetitionState> | undefined {
  return kind === "song" || kind === "concert" ? { mistakes: 5, stage: "fox first" } : undefined;
}

/** The C at the left end of the keys of the computer, as long as nobody moves it. */
const LEFT = 60;
/** With mistakes, every so many-th note is the white key above it. */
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
          const isWrong = withMistakes && ++count % EVERY === 0;
          const { keys } = event.note;
          const codes = keys === "clap" ? (isWrong ? [] : [CLAP_CODE]) : keys.flatMap((key) => Object.entries(PLACES).flatMap(([code, place]) => (LEFT + place === (isWrong ? key + ([4, 11].includes(key % 12) ? 1 : 2) : key) ? [code] : [])));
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

/** Writes down for the tools what the game is told. */
function watched(kind: GameKind): GameKind {
  return {
    ...kind,
    make(stage) {
      const game = kind.make(stage);
      const note = (event: string, more = {}) => events.push({ at: stage.now, event, ...more });
      return {
        ...game,
        begin(part) {
          note("begin", { keys: part.passage.notes.map(({ keys }) => keys) });
          game.begin?.(part);
        },
        hear(event) {
          if (event.what === "sounds") note("sounds", { keys: event.passage.notes.map(({ keys }) => keys), why: event.why, end: Math.max(...event.passage.notes.map(({ start, length }) => event.beat.secondsAt(start + length))) });
          if (event.what === "ask") note("ask", { keys: event.note.keys, due: event.due });
          if (event.what === "verdict") note("verdict", { keys: event.note?.keys, how: event.how, result: event.verdict.result, time: event.time, why: event.verdict.doubt?.why, heard: event.verdict.played.map(({ what, seconds, certainty }) => `${what} at ${seconds.toFixed(2)} (${certainty.toFixed(2)})`) });
          game.hear?.(event);
        },
        over(change, ending) {
          note("over", { how: change });
          return game.over?.(change, ending);
        },
      };
    },
  };
}

open.addEventListener("click", async () => {
  open.disabled = true;
  const rules = await rulesOf();
  const name = game.value === "stones" || game.value === "burrows" ? `${game.value} ${tones.value}` : ["listen", "hurdles", "run", "concert"].includes(game.value) ? `${game.value} ${song.value}` : `${kind.value} ${song.value}`;
  const chosen = watched(game.value === "stones" ? steppingStones : game.value === "hurdles" ? hurdles : game.value === "burrows" ? hideAndSeek(chosenTones()) : game.value === "run" ? theRun : game.value === "listen" ? listen : game.value === "concert" && rules.kind === "concert" ? concert(rules.song.phrases.length) : trial(rules.kind));
  openGame(document.body, {
    game: player.value === "you" ? chosen : playedByItself(chosen, player.value === "mistakes"),
    rules,
    fingers: fingers.checked,
    listens: microphone.checked,
    kept: stuck.checked ? { ...kept.get(name), rules: afterFive(rules) } : kept.get(name),
    keep: (state) => kept.set(name, state),
    onWon: (performance) => events.push({ event: "won", ...performance }),
    onClose(isDone) {
      if (isDone) kept.delete(name);
      open.disabled = false;
      open.focus();
    },
  });
});
addTo(addTo(app, "p"), "a", TEXTS.back).href = "./";
