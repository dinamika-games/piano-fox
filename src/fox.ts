// A page to look at the fox in the sizes and on the grounds of the game, for the developers (docs/FOX.md).
// `?sprite=walk` shows another movement of public/fox/.

import { addTo, setText } from "./dom.ts";
import { type Coat, type Fur, FURS, PAINTED, type Scarf, SCARVES } from "./game/coat.ts";
import { drawFox, type FoxPictures, loadFox, wantsLessMotion } from "./game/foxpictures.ts";
import { frameAt, secondsOf } from "./game/sprite.ts";
import { FOX_TEXTS as TEXTS } from "./developertexts.ts";
import { fill, WHO_TEXTS } from "./texts.ts";
import "./style.css";

// Which movements there are.
const SPRITES = ["stand", "breathe", "run", "jump", "stumble", "dig", "cheer", "yawn", "wobble", "listen", "detective"];
const SIZES = [
  ["phone", 60],
  ["phone", 110],
  ["computer", 180],
] as const;
// The room for the fox and the place of the ground in it, in heights of the standing fox. It jumps, too.
const ROOM = { width: 1.7, height: 1.75, ground: 1.6 };
// So long the fox stands before it does again what does not go round.
const REST_BEATS = 2;
const GROUNDS = { meadow: "#e4efcf", white: "#ffffff" } as const;

const app = document.querySelector<HTMLElement>("#app")!;
addTo(app, "h1", TEXTS.title);
addTo(app, "p", TEXTS.hint);
const state = addTo(app, "p", TEXTS.loading);
state.setAttribute("role", "status");

const asked = new URLSearchParams(location.search).get("sprite");
const names = asked !== null && /^[\w-]+$/.test(asked) && !SPRITES.includes(asked) ? [...SPRITES, asked] : SPRITES;

const setting = addTo(app, "p");
function choice(text: string, options: readonly (readonly [value: string, text: string])[]): HTMLSelectElement {
  const label = addTo(setting, "label", `${text} `);
  const select = addTo(label, "select");
  for (const [value, name] of options) addTo(select, "option", name).value = value;
  setting.append(" ");
  return select;
}
const sprite = choice(TEXTS.setting.sprite, names.map((name) => [name, name]));
if (asked !== null && names.includes(asked)) sprite.value = asked;
const fur = choice(TEXTS.setting.fur, (Object.keys(FURS) as Fur[]).map((name) => [name, WHO_TEXTS.furs[name]]));
const scarf = choice(TEXTS.setting.scarf, (Object.keys(SCARVES) as Scarf[]).map((name) => [name, WHO_TEXTS.scarves[name]]));
[fur.value, scarf.value] = [PAINTED.fur, PAINTED.scarf];
const tempo = choice(TEXTS.setting.tempo, ["50", "60", "80", "100", "120"].map((beats) => [beats, beats]));
tempo.value = "80";
const stillLabel = addTo(setting, "label");
const still = addTo(stillLabel, "input");
still.type = "checkbox";
still.checked = wantsLessMotion();
stillLabel.append(` ${TEXTS.setting.still}`);

interface Stage {
  context: CanvasRenderingContext2D;
  ratio: number;
  height: number;
  width: number;
  ground: string;
  fox?: FoxPictures;
  drawn?: number;
}
const stages: Stage[] = [];
for (const [name, ground] of Object.entries(GROUNDS)) {
  addTo(app, "h2", TEXTS.grounds[name as keyof typeof GROUNDS]);
  const row = addTo(app, "div");
  row.style.cssText = "display: flex; flex-wrap: wrap; align-items: end; gap: 1rem";
  for (const [device, height] of SIZES) {
    const figure = addTo(row, "figure");
    figure.style.margin = "0";
    const canvas = addTo(figure, "canvas");
    addTo(figure, "figcaption", fill(TEXTS.sizes[device], { height }));
    const ratio = devicePixelRatio;
    const width = height * ROOM.width;
    canvas.style.cssText = `width: ${width}px; height: ${height * ROOM.height}px; display: block`;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ROOM.height * ratio);
    stages.push({ context: canvas.getContext("2d")!, ratio, height, width, ground });
  }
}

let turn = 0;
async function load(): Promise<void> {
  const mine = ++turn;
  setText(state, TEXTS.loading);
  try {
    const chosen = { fur: fur.value, scarf: scarf.value } as Coat;
    const foxes = await Promise.all(stages.map(({ height, ratio }) => loadFox(sprite.value, height * ratio, chosen)));
    if (mine !== turn) return;
    for (const [index, stage] of stages.entries()) Object.assign(stage, { fox: foxes[index], drawn: undefined });
    const pictures = new Map(foxes.map((fox, i) => [fox.sheet.image, Math.round(stages[i].height * stages[i].ratio)]));
    setText(state, [...pictures].map(([file, pixels]) => fill(TEXTS.loaded, { file, frames: foxes[0].sprite.frames.length, pixels })).join(" "));
  } catch (error) {
    if (mine === turn) setText(state, fill(TEXTS.problem, { reason: error instanceof Error ? error.message : String(error) }));
  }
}

function draw(now: number): void {
  for (const stage of stages) {
    if (stage.fox === undefined) continue;
    const secondsPerBeat = 60 / Number(tempo.value);
    const again = secondsOf(stage.fox.sprite, secondsPerBeat) + REST_BEATS * secondsPerBeat;
    const seconds = stage.fox.sprite.loop ? now / 1000 : (now / 1000) % again;
    const frame = frameAt(stage.fox.sprite, seconds, { secondsPerBeat, still: still.checked });
    if (frame === stage.drawn) continue;
    stage.drawn = frame;
    const { context, ratio, height, width } = stage;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.fillStyle = stage.ground;
    context.fillRect(0, 0, width, height * ROOM.height);
    context.fillStyle = "#9aa58a";
    context.fillRect(0, height * ROOM.ground, width, 1);
    drawFox(context, stage.fox, frame, [width * 0.5, height * ROOM.ground], height);
  }
  requestAnimationFrame(draw);
}

sprite.addEventListener("change", () => void load());
for (const one of [fur, scarf]) one.addEventListener("change", () => void load());
addTo(addTo(app, "p"), "a", TEXTS.back).href = "./test.html";
void load();
requestAnimationFrame(draw);
