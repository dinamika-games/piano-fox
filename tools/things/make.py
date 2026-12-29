"""From the painted things and animals in dev/pictures/ to the small pictures of the game. See docs/PICTURES.md.

    python tools/things/make.py [--out DIRECTORY]

writes public/things/NAME-412.webp and NAME-206.webp, beside a fox of 412 or 206 pixels as they are named, and
src/game/things.json, which tells how large each is and where it stands. It needs tools/fox/requirements.txt.
"""

import argparse
import json
import sys
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "fox"))

from clean import clean  # noqa: E402

# How high the standing fox is in the two sizes of its sprites.
FOXES = (412, 206)
# Of WebP.
QUALITY = 84


@dataclass(frozen=True)
class Thing:
    # How high it is in the game, in heights of the standing fox. A proposal: the animals fit together so.
    tall: float
    # Where it stands, in pixels of the original. Without it: in the middle of its lowest edge.
    anchor: tuple[float, float] | None = None
    # The original, if it is called otherwise.
    file: str = ""
    # Which of its parts, from left to right, if there are several.
    part: int | None = None
    # What else a game has to know: a rectangle, left, top, right, bottom, in pixels of the original.
    places: tuple[tuple[str, tuple[float, float, float, float]], ...] = ()
    change: Callable[[np.ndarray], np.ndarray] | None = None


def pale(pixels: np.ndarray) -> np.ndarray:
    """So light that a black note on it is as easy to read as on the water: the ink becomes a thin wash, and the hues stay."""
    colour = pixels[..., :3].astype(float)
    light = colour @ (0.2126, 0.7152, 0.0722)
    # From the darkest ink to the brightest grain.
    share = np.clip((light - 50) / (200 - 50), 0, 1)
    lifted = 194 + (238 - 194) * share**0.8
    # NOTE: Beside the blue water, the warm grey of the stone would look pink, so it gets a little less red.
    out = lifted[..., None] + 0.62 * (colour - light[..., None]) + (-6, 1, -3)
    return np.dstack([np.clip(out, 0, 255), pixels[..., 3]]).round().astype(np.uint8)


THINGS = {
    "stone-pale": Thing(0.6, file="thing-stone", change=pale),
    "splash": Thing(0.62, anchor=(256, 350)),
    "hurdle": Thing(0.5),
    "hurdle-small": Thing(0.55),
    "hurdle-small-1": Thing(0.32, file="thing-hurdle-small", part=0),
    "hurdle-small-2": Thing(0.32, file="thing-hurdle-small", part=1),
    # On its water, so that the fox lands in the brook and not below it.
    "brook": Thing(0.32, anchor=(263, 275)),
    # On the threshold, where an animal looks out.
    "burrow": Thing(1.0, anchor=(258, 351), places=(("opening", (202, 248, 314, 344)),)),
    "mouse": Thing(0.42),
    "hedgehog": Thing(0.48),
    "rabbit": Thing(0.7),
    "grass": Thing(0.45),
    # Signs, held by their middle.
    "paw-print": Thing(0.25, anchor=(232, 224)),
    "star": Thing(0.4, anchor=(228, 221)),
    "star-outline": Thing(0.4, anchor=(229, 221)),
    "goose": Thing(1.0),
    "bear-asleep": Thing(1.2),
    "bear-grunt": Thing(1.35),
    "woodpecker": Thing(0.95),
    "hare": Thing(1.0),
    "badger": Thing(1.25),
    "fox-mother": Thing(1.4),
}


def original(name: str, thing: Thing) -> Path:
    candidates = [thing.file] if thing.file else [f"thing-{name}", f"animal-{name}"]
    return next(path for path in (ROOT / "dev" / "pictures" / f"{one}.png" for one in candidates) if path.exists())


def only(pixels: np.ndarray, part: int) -> np.ndarray:
    """One of the large parts, with the small ones which lie nearest to it."""
    parts, _ = ndimage.label(pixels[..., 3] > 0, structure=np.ones((3, 3)))
    sizes = np.bincount(parts.ravel())
    sizes[0] = 0
    large = [number for number, size in enumerate(sizes) if size > 0.25 * sizes.max()]
    large.sort(key=lambda number: np.nonzero(parts == number)[1].min())
    far = np.stack([ndimage.distance_transform_edt(parts != number) for number in large])
    pixels = pixels.copy()
    pixels[far.argmin(axis=0) != part] = 0
    return pixels


def smaller(pixels: np.ndarray, factor: float) -> Image.Image:
    weighted = pixels.astype(np.float32) / 255
    weighted[..., :3] *= weighted[..., 3:]
    size = (max(1, round(pixels.shape[1] * factor)), max(1, round(pixels.shape[0] * factor)))
    planes = np.dstack([np.asarray(Image.fromarray(weighted[..., i]).resize(size, Image.Resampling.LANCZOS)) for i in range(4)])
    alpha = np.clip(planes[..., 3:], 0, 1)
    colour = np.clip(planes[..., :3] / np.maximum(alpha, 1e-3), 0, 1) * (alpha > 1 / 255)
    return Image.fromarray(np.round(np.concatenate([colour, alpha], axis=2) * 255).astype(np.uint8))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--out", type=Path, default=ROOT / "public" / "things")
    parser.add_argument("--about", type=Path, default=ROOT / "src" / "game" / "things.json")
    how = parser.parse_args()
    how.out.mkdir(parents=True, exist_ok=True)
    lines = []
    total = dict.fromkeys(FOXES, 0)
    for name, thing in THINGS.items():
        pixels = clean(np.asarray(Image.open(original(name, thing)).convert("RGBA")), islands=True)
        if thing.part is not None:
            pixels = only(pixels, thing.part)
        rows, columns = np.nonzero(pixels[..., 3] > 0)
        top, bottom, left, right = rows.min(), rows.max() + 1, columns.min(), columns.max() + 1
        pixels = pixels[top:bottom, left:right]
        if thing.change is not None:
            pixels = thing.change(pixels)
        unit = thing.tall / (bottom - top)
        x, y = thing.anchor or ((left + right) / 2, bottom - 3)
        about = {"size": [(right - left) * unit, thing.tall], "anchor": [(x - left) * unit, (y - top) * unit]}
        for place, (a, b, c, d) in thing.places:
            about[place] = [(a - x) * unit, (b - y) * unit, (c - x) * unit, (d - y) * unit]
        about = {key: [round(float(value), 3) for value in values] for key, values in about.items()}
        written = {}
        for fox in FOXES:
            # Never larger than it was painted.
            picture = smaller(pixels, min(1.0, unit * fox))
            file = how.out / f"{name}-{fox}.webp"
            picture.save(file, quality=QUALITY, alpha_quality=90, method=6)
            total[fox] += file.stat().st_size
            written[fox] = f"{picture.width} x {picture.height}, {file.stat().st_size / 1000:.1f} kB"
        print(f"{name}: {', '.join(written.values())}")
        lines.append(f'  "{name}": {json.dumps(about)}')
    how.about.write_text("{\n" + ",\n".join(lines) + "\n}\n", encoding="utf-8")
    print("All:", ", ".join(f"{size / 1000:.0f} kB beside a fox of {fox}" for fox, size in total.items()))


if __name__ == "__main__":
    main()
