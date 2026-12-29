"""Previews of the sprites for people to judge: a moving GIF for each movement, and one picture with all of them.

    python tools/fox/preview.py DIRECTORY [--sprites tools/fox/trials]

They play at 80 beats a minute, on the green of the meadow. The jump is shown short and long.
"""

import argparse
import json
from collections.abc import Callable
from pathlib import Path

from PIL import Image, ImageDraw

MEADOW, GRASS, INK = (228, 239, 207), (154, 178, 120), (92, 48, 25)
NAMES = ("breathe", "run", "jump", "stumble", "dig", "cheer", "yawn", "wobble", "listen", "detective")
BEAT = 60 / 80
# GIF counts in hundredths of a second.
STEP = 0.03


class Sprite:
    def __init__(self, directory: Path, name: str, height: int) -> None:
        self.about = json.loads((directory / f"{name}.json").read_text(encoding="utf-8"))
        self.height = height
        sheet = max(self.about["sheets"], key=lambda sheet: sheet["height"])
        picture = Image.open(directory / sheet["image"]).convert("RGBA")
        self.pictures = []
        for (x, y, width, tall, ax, ay), frame in zip(sheet["frames"], self.about["frames"], strict=True):
            scale = height / sheet["height"]
            squash, lift, tilt = frame.get("shape", (1, 0, 0))
            across, up = scale * (1.5 - squash / 2), scale * squash
            part = picture.crop((x, y, x + width, y + tall)).resize((round(width * across), round(tall * up)), Image.Resampling.LANCZOS)
            foot = (round(ax * across), round(ay * up))
            if tilt != 0:
                room = max(part.size)
                around = Image.new("RGBA", (part.width + 2 * room, part.height + 2 * room))
                around.paste(part, (room, room))
                foot = (foot[0] + room, foot[1] + room)
                part = around.rotate(-tilt, Image.Resampling.BICUBIC, center=foot)
            self.pictures.append((part, foot[0], foot[1] + round(lift * height)))
        durations = [frame["duration"] for frame in self.about["frames"]]
        self.starts = [sum(durations[:i]) / sum(durations) for i in range(len(durations))]
        self.seconds = self.about["beats"] * BEAT

    def at(self, share: float) -> int:
        share = share % 1 if self.about["loop"] else min(max(share, 0), 1)
        return max(i for i, start in enumerate(self.starts) if start <= share + 1e-9)

    def draw(self, canvas: Image.Image, frame: int, x: float, ground: float) -> None:
        picture, ax, ay = self.pictures[frame]
        canvas.paste(picture, (round(x) - ax, round(ground) - ay), picture)


def scene(size: tuple[int, int], ground: int, gone: float) -> Image.Image:
    """The meadow, with tufts of grass which show how far the ground has gone by."""
    canvas = Image.new("RGB", size, MEADOW)
    draw = ImageDraw.Draw(canvas)
    draw.line((0, ground, size[0], ground), fill=GRASS, width=2)
    for i in range(-1, size[0] // 150 + 2):
        x = i * 150 - gone % 150
        for lean in (-7, 0, 7):
            draw.line((x, ground + 1, x + lean, ground - 14 + abs(lean) // 2), fill=GRASS, width=2)
    return canvas


def film(sprite: Sprite) -> tuple[float, Callable[[float], tuple[int, float, float]]]:
    """How long it takes; and for each time the frame, how far the ground has gone, and how much higher the fox is."""
    if sprite.about["loop"]:
        way = sprite.about.get("travel", 0) * sprite.height
        # Whole tufts, so that the film goes round, too.
        rounds = 1 if not way else 2
        return rounds * sprite.seconds, lambda t: (sprite.at(t / sprite.seconds), round(way * rounds / 150) * 150 * t / (rounds * sprite.seconds), 0)
    if "landing" not in sprite.about.get("moments", {}):
        return sprite.seconds + 2 * BEAT, lambda t: (sprite.at(t / sprite.seconds), 0, 0)
    # Three jumps: landing on beats 2 and 3, and, after a half note, on 5.
    off, on = (sprite.starts[sprite.about["moments"][name]] * sprite.seconds for name in ("takeOff", "landing"))
    jumps = [(1 * BEAT, 2 * BEAT, 300, 0), (2 * BEAT, 3 * BEAT, 300, 0), (3 * BEAT, 5 * BEAT, 600, 0.3)]

    def jumping(t: float) -> tuple[int, float, float]:
        gone = 0.0
        for before, landing, way, higher in jumps:
            start = before + (sprite.seconds - on) + off if before > BEAT else before + off
            if t < landing:
                if t < start:
                    return sprite.at((off - (start - t)) / sprite.seconds if start - t <= off else (on + t - before) / sprite.seconds if before > BEAT else 0), gone, 0
                share = (t - start) / (landing - start)
                return sprite.at((off + share * (on - off)) / sprite.seconds), gone + way * share, higher * 4 * share * (1 - share)
            gone += way
        return sprite.at((on + t - jumps[-1][1]) / sprite.seconds), gone, 0

    return 7 * BEAT, jumping


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("target", type=Path)
    parser.add_argument("--sprites", type=Path, default=Path(__file__).parents[2] / "public" / "fox")
    parser.add_argument("--height", type=int, default=300, help="of the standing fox")
    how = parser.parse_args()
    how.target.mkdir(parents=True, exist_ok=True)

    for name in NAMES:
        sprite = Sprite(how.sprites, name, how.height)
        seconds, play = film(sprite)
        size = (round(how.height * 1.7), round(how.height * (1.85 if name == "jump" else 1.45)))
        ground = size[1] - 30
        pictures = []
        for i in range(round(seconds / STEP)):
            frame, gone, lift = play(i * STEP * seconds / (round(seconds / STEP) * STEP))
            canvas = scene(size, ground, gone)
            sprite.draw(canvas, frame, size[0] * 0.5, ground - lift * how.height)
            pictures.append(canvas)
        # One palette for all, so that the colours do not flicker.
        sample = Image.new("RGB", (size[0], size[1] * 4))
        for i in range(4):
            sample.paste(pictures[i * len(pictures) // 4], (0, i * size[1]))
        palette = sample.quantize(256, dither=Image.Dither.NONE)
        pictures = [picture.quantize(palette=palette, dither=Image.Dither.NONE) for picture in pictures]
        file = how.target / f"{name}.gif"
        pictures[0].save(file, save_all=True, append_images=pictures[1:], duration=round(STEP * 1000), loop=0)
        print(f"{file}: {len(pictures)} pictures, {file.stat().st_size / 1000:.0f} kB")

    # Eight pictures of each movement, evenly over its time.
    small, wide, tall, many = 150, 250, 250, 8
    overview = Image.new("RGB", (many * wide, len(NAMES) * tall), MEADOW)
    draw = ImageDraw.Draw(overview)
    for row, name in enumerate(NAMES):
        sprite = Sprite(how.sprites, name, small)
        ground = (row + 1) * tall - 20
        draw.line((0, ground, overview.width, ground), fill=GRASS, width=2)
        for column in range(many):
            # The gallop shows its stride twice.
            share = column / many / 2 if name in ("run", "breathe") else column / (many - 1)
            # Evenly, we would always meet the same place of the stroke.
            frame = (0, 2, 4, 6, 8, 10, -2, -1)[column] if name == "dig" else sprite.at(share)
            sprite.draw(overview, frame, column * wide + wide * 0.52, ground)
        draw.text((10, row * tall + 8), name, fill=INK, font_size=22)
    overview.save(how.target / "fox-movements.png")


if __name__ == "__main__":
    main()
