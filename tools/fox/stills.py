"""From the single painted poses in dev/pictures/ to sprites like those of make.py. See docs/FOX.md, "The painted poses".

    python tools/fox/stills.py listen detective wobble stumble cheer yawn [--out tools/fox/trials]

A pose is one picture, so it cannot be moved joint by joint. Instead, the whole of it is squashed, lifted and tilted a
little while the game shows it. The standing fox goes down, and what comes up again is the pose: so one never sees two foxes.
"""

import argparse
import math
from collections.abc import Callable
from dataclasses import dataclass, field
from functools import cache
from pathlib import Path

import numpy as np
from PIL import Image

import puppet
from clean import clean
from face import paint_face
from layers import Painting, cut
from make import HEIGHTS, MARGIN, from_anchor, pack, small, trimmed, written
from movements import misstep, track

ROOT = Path(__file__).parents[2]


@dataclass(frozen=True)
class Still:
    """Where the ground below the middle of the fox is in this painting, and by how much to enlarge it, so that its
    head, tail and scarf are as large as those of dev/fox.png (found by comparing them)."""

    anchor: puppet.Point
    scale: float = 1


STILLS = {
    "listen": Still((560, 1126)),
    "yawn": Still((566, 1134), 0.95),
    "wobble": Still((575, 1117)),
    "detective": Still((501, 1051), 1.05),
    "stumble": Still((614, 1075), 1.04),
    # In the air. Its hind paws are a little above the ground.
    "cheer": Still((560, 1085), 1.02),
}
# In beats: how finely the game changes the shape.
STEP = 1 / 20
# How low the fox goes down when one picture takes the place of the other.
LOW = 0.84

Keys = list[tuple[float, float]]


@dataclass(frozen=True)
class Show:
    beats: float
    # From which beat on which picture is shown: "stand", one of STILLS, or a number for a picture of `misstep`.
    pictures: list[tuple[float, str | int]]
    squash: Keys
    lift: Keys = field(default_factory=lambda: [(0, 0)])
    tilt: Keys = field(default_factory=lambda: [(0, 0)])
    # The beat which tells it best without motion.
    still: float = 1
    # From here to there, a game may let it stay as long as it likes.
    held: tuple[float, float] | None = None


def change(at: float) -> Keys:
    """Down, the exchange of the pictures at this beat, and up again with a little spring."""
    return [(at - 0.16, 1), (at, LOW), (at + 0.16, 1.03), (at + 0.3, 1)]


def breathing(start: float, end: float, deep: float = 0.008) -> Keys:
    """One breath in 4 beats, as in `breathe` of movements.py."""
    return [(start + i / 2, 1 + deep * (1 - math.cos(math.tau * i / 8)) / 2) for i in range(int((end - start) * 2) + 1)]


SHOWS: dict[str, Show] = {
    # It sits down, listens as long as the game plays, and gets up.
    "listen": Show(5.2, [(0, "stand"), (0.16, "listen"), (4.98, "stand")], [*change(0.16), *breathing(0.6, 4.6), *change(4.98)[:3], (5.2, 1)], held=(0.6, 4.6)),
    "detective": Show(
        5.2, [(0, "stand"), (0.16, "detective"), (4.98, "stand")], [*change(0.16), *breathing(0.6, 4.6), *change(4.98)[:3], (5.2, 1)],
        tilt=[(0, 0), (0.6, 0), (1.6, 2.5), (2.6, 0), (3.6, -1.5), (4.6, 0), (5.2, 0)], held=(0.6, 4.6),
    ),
    # On one leg, to and fro, less and less.
    "wobble": Show(
        2, [(0, "stand"), (0.1, "wobble"), (1.78, "stand")], [(0, 1), (0.1, LOW), (0.24, 1.03), (0.38, 1), (1.62, 1), (1.78, LOW), (1.92, 1.02), (2, 1)],
        tilt=[(0, 0), (0.1, 0), (0.3, 9), (0.58, -8), (0.86, 7), (1.12, -5), (1.36, 3), (1.58, 0), (2, 0)], still=0.5,
    ),
    "stumble": Show(
        2, [(0, 0), (0.10, 1), (0.18, 2), (0.26, 3), (0.34, 4), (0.42, "stumble"), (1.72, "stand")],
        [(0, 1), (0.42, 1), (0.50, 0.93), (0.64, 1.02), (0.78, 1), (1.56, 1), (1.72, LOW), (1.88, 1.02), (2, 1)],
        lift=[(0, 0), (0.42, 0), (0.56, 0.05), (0.72, 0), (2, 0)],
        tilt=[(0, 0), (0.42, 0), (0.56, 9), (0.80, 0), (1.0, 4), (1.2, 0), (1.56, 0), (2, 0)], still=0.9,
    ),
    # Two leaps.
    "cheer": Show(
        2, [(0, "stand"), (0.2, "cheer"), (0.80, "stand"), (1.0, "cheer"), (1.6, "stand")],
        [(0, 1), (0.16, LOW), (0.2, 0.9), (0.32, 1.04), (0.5, 1), (0.74, 1), (0.8, 0.9), (0.9, LOW), (1.0, 0.9), (1.12, 1.04), (1.3, 1), (1.54, 1), (1.62, 0.9), (1.7, LOW), (1.88, 1.02), (2, 1)],
        lift=[(0, 0), (0.2, 0), (0.34, 0.2), (0.5, 0.27), (0.66, 0.2), (0.8, 0), (1.0, 0), (1.14, 0.17), (1.3, 0.23), (1.46, 0.17), (1.6, 0), (2, 0)],
        tilt=[(0, 0), (0.2, -9), (0.5, 0), (0.8, 8), (0.82, 0), (0.98, 0), (1.0, -9), (1.3, 0), (1.6, 8), (1.62, 0), (2, 0)], still=0.5,
    ),
    # It sits down; the mouth is open for 2.4 beats, 1.8 s at 80 beats a minute, as measured in dogs of this size.
    "yawn": Show(
        4.4, [(0, "stand"), (0.16, "listen"), (0.86, "yawn"), (3.26, "listen"), (4.18, "stand")],
        [*change(0.16), (0.7, 1), (0.86, 0.95), (1.5, 1.01), (2.5, 1.045), (2.8, 1.045), (3.26, 0.95), (3.5, 1.01), (3.8, 1), (4.02, 1), (4.18, LOW), (4.32, 1.02), (4.4, 1)],
        tilt=[(0, 0), (0.86, 0), (2.5, -4), (2.8, -4), (3.26, 0), (4.4, 0)], still=2,
    ),
}


def on_the_painting(still: Still, name: str) -> np.ndarray:
    """The pose in the size of the painting and in its place, with the margin of puppet.paint; colours times alpha."""
    pixels = clean(np.asarray(Image.open(ROOT / "dev" / "pictures" / f"fox-{name}.png").convert("RGBA")), islands=True).astype(np.float32) / 255
    pixels[..., :3] *= pixels[..., 3:]
    size = 1254 + 2 * MARGIN
    back = 1 / still.scale
    ax, ay = puppet.ANCHOR[0] + MARGIN, puppet.ANCHOR[1] + MARGIN
    matrix = (back, 0, still.anchor[0] - ax * back, 0, back, still.anchor[1] - ay * back)
    planes = [np.asarray(Image.fromarray(pixels[..., i]).transform((size, size), Image.Transform.AFFINE, matrix, Image.Resampling.BICUBIC)) for i in range(4)]
    return np.clip(np.dstack(planes), 0, 1)


@cache
def _layers() -> tuple[Painting, list]:
    painting = Painting()
    return painting, cut(painting)


@cache
def _misstep() -> list[puppet.Pose]:
    return misstep()


def picture(name: str | int) -> np.ndarray:
    if name in STILLS:
        return on_the_painting(STILLS[name], name)
    painting, layers = _layers()
    pose = puppet.REST if name == "stand" else _misstep()[name]
    head = next(layer for layer in layers if layer.name == "head")
    return puppet.paint(layers, pose, MARGIN, {pose.face: paint_face(head, pose.face, painting)})


def sampled(keys: Keys, times: np.ndarray) -> np.ndarray:
    follow: Callable[[float], float] = track(keys)
    return np.array([follow(min(max(t, keys[0][0]), keys[-1][0])) for t in times])


def write(name: str, show: Show, out: Path, quality: int) -> None:
    times = np.arange(round(show.beats / STEP)) * STEP
    names = list(dict.fromkeys(which for _, which in show.pictures))
    shown = [names.index([which for start, which in show.pictures if start <= t + 1e-9][-1]) for t in times]
    # In the middle of each step; the first and the last are the standing fox itself.
    shapes = np.stack([sampled(keys, times + STEP / 2) for keys in (show.squash, show.lift, show.tilt)], axis=1)
    shapes[0] = shapes[-1] = (1, 0, 0)
    painted = [picture(which) for which in names]
    sheets = []
    for height in HEIGHTS:
        sheet, places = pack([trimmed(small(pixels, height), height) for pixels in painted])
        file = out / f"{name}-{height}.webp"
        sheet.save(file, quality=quality, alpha_quality=90, method=6)
        sheets.append({"image": file.name, "height": height, "size": list(sheet.size), "frames": [places[i] for i in shown]})
        print(f"{file}: {len(painted)} pictures, {sheet.width} x {sheet.height}, {file.stat().st_size / 1000:.0f} kB")
    # The painted poses do not tell where their paws are; no game asks for it.
    paws = {paw: from_anchor(at) for paw, at in puppet.paws(puppet.REST).items()}
    frames = []
    for (squash, lift, tilt), which in zip(shapes, shown, strict=True):
        shape = [round(float(squash), 3), round(float(lift), 3), round(float(tilt), 1)]
        frames.append({"duration": 1, "paws": paws if names[which] in ("stand", 0) and lift == 0 else {}, **({} if shape == [1, 0, 0] else {"shape": shape})})
    index = lambda beat: round(beat / STEP)  # noqa: E731
    moments = {"held": index(show.held[0]), "leaves": index(show.held[1])} if show.held else {}
    sprite = {"name": name, "loop": False, "beats": show.beats, "still": index(show.still), **({"moments": moments} if moments else {}), "frames": frames, "sheets": sheets}
    (out / f"{name}.json").write_text(written(sprite), encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("names", nargs="+", choices=list(SHOWS))
    parser.add_argument("--quality", type=int, default=82, help="of WebP")
    parser.add_argument("--out", type=Path, default=ROOT / "public" / "fox")
    how = parser.parse_args()
    how.out.mkdir(parents=True, exist_ok=True)
    for name in how.names:
        write(name, SHOWS[name], how.out, how.quality)


if __name__ == "__main__":
    main()
