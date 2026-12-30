// The page `games.html`, for the developers: tries out the frame of the games (docs/GAMES.md) with all kinds of rules.

import { addTo } from "./dom.ts";
import type { GameKind } from "./game/game.ts";
import { openGame } from "./game/gamepage.ts";
import { worldBy } from "./map/worlds.ts";
import type { KeptGame } from "./game/keeping.ts";
import type { RulesChoice } from "./game/rules.ts";
import { randomNumbers } from "./games/seed.ts";
import { hideAndSeekIn } from "./games/hideandseek.ts";
import { concert } from "./games/concert.ts";
import { hurdles } from "./games/hurdles.ts";
import { listen } from "./games/listen.ts";
import { steppingStones } from "./games/steppingstones.ts";
import { theRun } from "./games/therun.ts";
import { trial } from "./games/trial.ts";
import { watched, watchGames } from "./game/watched.ts";
import { openHello } from "./hello/hellopage.ts";
import { type Expected, passageOfKeys } from "./judge/passage.ts";
import type { RepetitionState } from "./judge/repetition.ts";
import { CLAP_CODE, PLACES } from "./input/keys.ts";
import { gameOf } from "./level/games.ts";
import { WRITTEN } from "./level/offers.ts";
import { octaveOf, tonesOf } from "./level/songparts.ts";
import { eachHandFirst, rhythmOf } from "./music/parts.ts";
import type { Song } from "./music/song.ts";
import { MUSIC, openMusic } from "./notes/music.ts";
import { GAMES_PAGE_TEXTS as TEXTS } from "./developertexts.ts";
import { SUBLEVELS } from "./progress/sublevels.ts";
import { followTurning } from "./turning.ts";
import "./style.css";

followTurning();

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
/** Those of `src/level/offers/` which have nothing of their own here: just as a level opens them, with the song which is chosen. */
const others = new Map(WRITTEN.filter((name) => SUBLEVELS.every(({ games }) => games[0] !== name)).map((name) => [name as string, name]));
const game = choice(TEXTS.game, [...Object.entries(TEXTS.games), ...[...others.keys()].map((name) => [name, name] as const)]);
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
const events = watchGames();

/** As a session will do it later: whoever leaves the game goes on at the same place. */
const kept = new Map<string, KeptGame>();

const chosenTones = () => (tones.value === "three" ? [60, 62, 64] : [60, 62, 64, 65, 67]);

async function rulesOf(): Promise<RulesChoice> {
  if (game.value === "stones") {
    const random = seed === null ? undefined : randomNumbers(Number(seed));
    // The first song is chosen when the page opens; for each other one, its own tones are read.
    if (song.selectedIndex > 0) return { kind: "reading", drawn: { ...tonesOf(await openMusic(song.value)), random } };
    return { kind: "reading", drawn: { tones: chosenTones(), random } };
  }
  if (game.value === "burrows") {
    const random = seed === null ? undefined : randomNumbers(Number(seed));
    return { kind: "ear", drawn: { tones: octaveOf(await openMusic(song.value)), random }, tempo: 80 };
  }
  if (game.value === "hurdles") return { kind: "clapping", song: atTempo(rhythmOf(await openMusic(song.value))) };
  if (game.value === "run") return { kind: "song", song: atTempo(eachHandFirst(await openMusic(song.value))) };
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

/** The C at the left end of the keys of the computer can be this one, or one up to three octaves above it. */
const LEAST_C = 36;
/** How to strike any key of a song: it moves the keys all the way down, and up again. */
function codesOf(key: number): string[] {
  const up = Math.min(3, Math.max(0, Math.floor((key - LEAST_C) / 12)));
  const code = Object.entries(PLACES).find(([, place]) => LEAST_C + 12 * up + place === key)?.[0];
  return code === undefined ? [] : [..."1234"].map(() => "ArrowLeft").concat([..."123"].slice(0, up).map(() => "ArrowRight"), code);
}
/** With mistakes, every so many-th note is the white key above it. */
const EVERY = 6;

/** The computer sits at its own keys: it sees what a game sees, and plays what is asked for, when it is due. */
function playedByItself(kind: GameKind, withMistakes: boolean): GameKind {
  return {
    ...kind,
    make(stage) {
      const game = kind.make(stage);
      let coming: { due: number; codes: string[] }[] = [];
      let notes: readonly Expected[] = [];
      let count = 0;
      let now = 0;
      function strikesFor({ keys }: Expected): string[] {
        const isWrong = withMistakes && ++count % EVERY === 0;
        if (keys === "clap") return isWrong ? [] : [CLAP_CODE];
        return keys.flatMap((key) => codesOf(isWrong ? key + ([4, 11].includes(key % 12) ? 1 : 2) : key));
      }
      return {
        ...game,
        begin(part) {
          coming = [];
          ({ notes } = part.passage);
          game.begin?.(part);
        },
        hear(event) {
          game.hear?.(event);
          if (event.what === "verdict" && event.how !== "right") coming = [];
          // With a beat, it knows all moments from the count-in on. Between quick notes, the question for the next one comes too late.
          if (event.what === "beat") coming = notes.map((note) => ({ due: event.beat.secondsAt(note.start), codes: strikesFor(note) })).filter(({ due }) => event.countIn > 0 || due > now);
          if (event.what === "ask" && event.due === undefined) coming = [{ due: now + 0.8, codes: strikesFor(event.note) }];
        },
        draw(moment) {
          ({ now } = moment);
          game.draw?.(moment);
          for (; coming.length > 0 && now >= coming[0].due; coming.shift()) {
            for (const code of coming[0].codes) for (const type of ["keydown", "keyup"]) window.dispatchEvent(new KeyboardEvent(type, { code }));
          }
        },
      };
    },
  };
}

open.addEventListener("click", async () => {
  open.disabled = true;
  const other = others.get(game.value);
  const made = other === undefined ? undefined : gameOf(other, atTempo(await openMusic(song.value)));
  const rules = made?.rules ?? (await rulesOf());
  const name = made !== undefined ? `${game.value} ${song.value}` : game.value === "stones" ? `${game.value} ${tones.value}` : ["burrows", "listen", "hurdles", "run", "concert"].includes(game.value) ? `${game.value} ${song.value}` : `${kind.value} ${song.value}`;
  const chosen = watched(made !== undefined ? made.game : game.value === "stones" ? steppingStones : game.value === "hurdles" ? hurdles : game.value === "burrows" && rules.kind === "ear" && "drawn" in rules ? hideAndSeekIn(rules.drawn.tones) : game.value === "run" ? theRun : game.value === "listen" ? listen : game.value === "concert" && rules.kind === "concert" ? concert(rules.song.phrases.length) : trial(rules.kind));
  openGame(document.body, {
    game: player.value === "you" ? chosen : playedByItself(chosen, player.value === "mistakes"),
    rules,
    landscape: "song" in rules && rules.song !== undefined ? worldBy(rules.song.written.world).landscape : undefined,
    fingers: fingers.checked,
    listens: microphone.checked,
    // Only if one was connected in "Hello, piano!" here.
    midi: true,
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
addTo(addTo(app, "p"), "a", TEXTS.back).href = "./test.html";
