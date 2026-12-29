// Draws the fox: a small canvas of its own, painted again only when another picture of the movement is due, and otherwise
// only moved. So the rest of the screen needs not be drawn again.

import { drawFox, type FoxPictures } from "./foxpictures.ts";
import type { FoxPicture } from "./foxactor.ts";

/** The room around the anchor in all movements, in heights of the standing fox, with a little to spare. */
const ROOM = { left: 0.9, right: 0.9, up: 1.36, down: 0.06 };

export class FoxView {
  readonly element = document.createElement("canvas");
  private readonly context: CanvasRenderingContext2D;
  private painted = "";
  /** Another child has another fox. */
  private fox: FoxPictures | undefined;
  private moved = "";
  private size = 0;

  constructor() {
    this.element.className = "game-fox";
    this.element.setAttribute("aria-hidden", "true");
    this.context = this.element.getContext("2d")!;
  }

  /** `height` is that of the standing fox in CSS pixels. */
  show(picture: FoxPicture | undefined, foxes: ReadonlyMap<string, FoxPictures>, height: number): void {
    const { element, context } = this;
    const fox = picture === undefined ? undefined : foxes.get(picture.sprite);
    if (element.hidden !== (fox === undefined)) element.hidden = fox === undefined;
    if (picture === undefined || fox === undefined) return;
    const { sprite, frame, mirrored, x, y } = picture;
    const [width, tall] = [(ROOM.left + ROOM.right) * height, (ROOM.up + ROOM.down) * height];
    const ratio = devicePixelRatio;
    if (this.size !== height * ratio) {
      this.size = height * ratio;
      this.painted = "";
      [element.width, element.height] = [Math.ceil(width * ratio), Math.ceil(tall * ratio)];
      [element.style.width, element.style.height] = [`${element.width / ratio}px`, `${element.height / ratio}px`];
    }
    const painted = `${sprite} ${frame} ${mirrored}`;
    if (painted !== this.painted || fox !== this.fox) {
      this.painted = painted;
      this.fox = fox;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, element.width, element.height);
      context.setTransform(mirrored ? -ratio : ratio, 0, 0, ratio, ROOM.left * height * ratio, ROOM.up * height * ratio);
      drawFox(context, fox, frame, [0, 0], height);
    }
    const moved = `translate(${(x - ROOM.left * height).toFixed(1)}px, ${(y - ROOM.up * height).toFixed(1)}px)`;
    if (moved !== this.moved) element.style.transform = this.moved = moved;
  }
}
