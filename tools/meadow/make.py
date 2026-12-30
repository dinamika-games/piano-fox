"""Makes the landscapes of the five worlds from the painted layers in dev/meadow/, dev/burrow/ and so on.

    python tools/meadow/make.py [meadow] [burrow] [river] [village] [mountain] [--out public]

The painted layers fill only the lowest part of their pictures, and none has the sky. So we

* crop the layers to what is painted, and the far one also to what can be seen of it;
* take the sky and the paper from the whole picture: the wash as a picture with transparency, and the grain of
  the paper as a tile.

In the meadow, the far hills are hidden behind the middle. So we lift them, make them paler and bluer, as in the whole
picture, and wave them more than the middle. Its wash is only blue, and may be stretched.

In the other worlds, the far layer is good as it is. But their left and right edges do not quite fit, so we make them
meet. Their sky has roots or stars, so it must not be stretched, and repeats as the layers do.

How high the layers are is also in src/game/landscapes.ts. It needs the packages of tools/fox/requirements.txt.
"""

import argparse
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "dev"

# The rows of the whole picture with nothing but sky and paper.
SKY_ROWS = 540
PLAIN_ROWS = (230, 540)
TILE = 256
# As the hills of the whole picture, which are seen through the haze.
HAZE = np.array([219.0, 226.0, 205.0])
HAZY = 0.85
# The hills: so many pixels higher than painted, and so much more uneven.
HILLS_UP = 36
HILLS_WAVE = 1.7


# The other worlds: the rows of the sky, and over how many columns an edge comes to meet the other one.
WASH_ROWS = 232
MEETS = 160
TILE_WIDTH = 2172
# The sky becomes so much thinner, as high notes reach into it: black on it must stay at least 16 : 1 below the bar at the top (docs/GAMES.md).
THIN = {"burrow": 0.88, "river": 0.88, "village": 0.88, "mountain": 0.7}
# The far layer and the middle were painted stronger than they are in the whole picture, so they come so much nearer to the paper.
PALER = {"burrow": 0.15, "river": 0.3, "village": 0.15, "mountain": 0.2}
# So much darker or lighter than the wash around it is the grain of the paper, and a root or a star.
DRAWN = (7, 13)
# From the lower edge of the picture up to where the middle always hides the far layer.
HIDDEN = {"burrow": 80, "river": 90, "village": 60, "mountain": 50}


def read(world: str, name: str) -> np.ndarray:
    return np.asarray(Image.open(SOURCE / world / f"{name}.png").convert("RGBA")).astype(float)


def save(pixels: np.ndarray, path: Path, quality: int) -> None:
    image = Image.fromarray(np.clip(np.round(pixels), 0, 255).astype(np.uint8))
    # NOTE: "exact" is off, so what is quite transparent costs nothing.
    image.save(path, quality=quality, method=6)
    print(f"{path.name}: {image.width} x {image.height}, {path.stat().st_size / 1000:.0f} kB")


def cropped(layer: np.ndarray) -> np.ndarray:
    first = np.flatnonzero((layer[..., 3] > 8).any(axis=1))[0]
    return layer[first:]


def hills(layer: np.ndarray) -> np.ndarray:
    """The far layer with another line against the sky, and in the colours of the distance."""
    height, width = layer.shape[:2]
    # They must not run along with the middle, which was cut from the same line.
    layer = np.roll(layer, width * 2 // 5, axis=1)
    top = np.argmax(layer[..., 3] > 128, axis=0).astype(float)
    top = ndimage.gaussian_filter1d(top, 6, mode="wrap")
    turn = 2 * np.pi * np.arange(width) / width
    # Some hills more, with whole waves, so that it still repeats.
    line = HILLS_WAVE * (top - top.mean()) - 9 * np.sin(5 * turn + 1) - 5 * np.sin(8 * turn + 2.2)
    new_top = top.mean() - HILLS_UP + line - line.min() - np.ptp(line) / 2
    rows = np.arange(height)[:, None] - (new_top - top)[None, :]
    columns = np.broadcast_to(np.arange(width)[None, :], rows.shape)
    # Below the painted part, its last row goes on; the middle covers it anyway.
    moved = np.stack([ndimage.map_coordinates(layer[..., c], [np.minimum(rows, height - 1), columns], order=1, mode="nearest") for c in range(4)], axis=-1)
    colour = moved[..., :3]
    grain = colour - ndimage.gaussian_filter(colour, (12, 12, 0), mode=("nearest", "wrap", "nearest"))
    pale = colour * (1 - HAZY) + HAZE * HAZY + grain * 0.35
    # A thin line of darker paint at the edge, where a wash dries.
    depth = np.arange(height)[:, None] - new_top[None, :]
    pale -= (16 * np.exp(-(((depth - 1.5) / 1.6) ** 2)))[..., None]
    # Mist in the valleys.
    mist = np.clip(depth / 60, 0, 1)[..., None] * 0.35
    pale = pale * (1 - mist) + np.array([246.0, 243.0, 224.0]) * mist
    return np.concatenate([pale, moved[..., 3:]], axis=-1)


def paper(whole: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """The plain paper: its colour, and a tile with its grain."""
    plain = whole[PLAIN_ROWS[0] : PLAIN_ROWS[1], 600 : 600 + 2 * TILE, :3]
    colour = plain.mean(axis=(0, 1))
    grain = plain - ndimage.gaussian_filter(plain, (10, 10, 0))
    # Two pieces of it, faded into each other so that opposite edges fit.
    ramp = np.clip((np.abs(np.arange(TILE) - TILE / 2 + 0.5) - TILE * 0.3) / (TILE * 0.18), 0, 1)
    here = grain[:TILE, :TILE]
    # Rolled by half a tile, its own edges lie in the middle, where `ramp` hides them.
    other = np.roll(grain[20 : 20 + TILE, TILE : 2 * TILE], (TILE // 2, TILE // 2), axis=(0, 1))
    weight = np.maximum(ramp[:, None], ramp[None, :])[..., None]
    mixed = (here * (1 - weight) + other * weight) / np.sqrt((1 - weight) ** 2 + weight**2)
    return colour, colour + mixed


def wash(whole: np.ndarray, colour: np.ndarray) -> np.ndarray:
    """The blue of the sky, as paint of one colour which covers the paper more or less."""
    sky = ndimage.gaussian_filter(whole[:SKY_ROWS, :, :3], (2, 2, 0))
    blue = np.quantile(sky[:60].reshape(-1, 3), 0.03, axis=0)
    towards = blue - colour
    cover = np.clip(((sky - colour) @ towards) / (towards @ towards), 0, 1)
    # The uneven paper itself is no sky.
    cover = np.clip((cover - 0.04) / 0.96, 0, 1) * np.clip((SKY_ROWS * 0.62 - np.arange(SKY_ROWS)) / 120, 0, 1)[:, None]
    pixels = np.concatenate([np.broadcast_to(blue, sky.shape), 255 * cover[..., None]], axis=-1)
    small = Image.fromarray(np.round(pixels[: int(SKY_ROWS * 0.62)]).astype(np.uint8)).resize((1086, 167), Image.LANCZOS)
    return np.asarray(small).astype(float)


def level(pixels: np.ndarray) -> np.ndarray:
    """Takes away the step in colour between the right edge and the left one, half of it on each side."""
    width = pixels.shape[1]
    left, right = (ndimage.gaussian_filter1d(side.mean(axis=1), 3, axis=0) for side in (pixels[:, :8], pixels[:, -8:]))
    # 1 at the edge, and 0 where nothing changes any more.
    near = 0.5 + 0.5 * np.cos(np.pi * np.clip(np.arange(width) / MEETS, 0, 1))
    return pixels + (right - left)[:, None] / 2 * (near - near[::-1])[None, :, None]


def meeting(layer: np.ndarray) -> np.ndarray:
    """The layer with the same height and colour at both edges, so that it repeats without a seam."""
    height, width = layer.shape[:2]
    top = np.argmax(layer[..., 3] > 128, axis=0)
    step = float(np.median(top[-3:]) - np.median(top[:3]))
    near = 0.5 + 0.5 * np.cos(np.pi * np.clip(np.arange(width) / MEETS, 0, 1))
    rows = np.arange(height)[:, None] - (step / 2 * (near - near[::-1]))[None, :]
    columns = np.broadcast_to(np.arange(width)[None, :], rows.shape)
    # With the paint already on the paper, or the colour of what is transparent would come in.
    cover = layer[..., 3:] / 255
    painted = np.concatenate([layer[..., :3] * cover, 255 * cover], axis=-1)
    moved = np.stack([ndimage.map_coordinates(painted[..., c], [rows, columns], order=1, mode="nearest") for c in range(4)], axis=-1)
    alpha = moved[..., 3:]
    colour = np.where(alpha > 0, moved[..., :3] * 255 / np.maximum(alpha, 1), 0)
    solid = np.where(alpha > 250, 1.0, 0.0)
    colour = colour * (1 - solid) + level(np.where(alpha > 250, colour, colour[-1:])) * solid
    # What is nearly opaque is meant to be: the rest of the paper would shine through.
    alpha = np.clip(alpha * 255 / 240, 0, 255)
    return np.concatenate([colour, alpha], axis=-1)


def paler(world: str, name: str, colour: np.ndarray) -> np.ndarray:
    layer = read(world, name)
    layer[..., :3] += PALER[world] * (colour - layer[..., :3])
    return layer


def ceiling(whole: np.ndarray, colour: np.ndarray, thin: float) -> np.ndarray:
    """The wash along the upper edge with its roots or stars, in its own colours, as thin as they can be."""
    sky = level(whole[:WASH_ROWS, :, :3])
    calm = ndimage.gaussian_filter(sky, (7, 7, 0), mode=("nearest", "wrap", "nearest"))
    # Towards the edges the wash was painted thinner, which would be a pale stripe where they meet.
    wide = ndimage.gaussian_filter(sky, (7, 60, 0), mode=("nearest", "wrap", "nearest"))
    edge = np.clip(1.5 - np.minimum(np.arange(TILE_WIDTH), np.arange(TILE_WIDTH)[::-1]) / 60, 0, 1)[None, :, None]
    calm = calm * (1 - edge) + wide * edge
    # The grain comes from the paper; only what stands out from it is a root or a star.
    fine = ndimage.gaussian_filter(sky, (0.8, 0.8, 0), mode=("nearest", "wrap", "nearest"))
    out = np.abs(fine - calm).max(axis=-1)
    drawn = ndimage.gaussian_filter(np.clip((out - DRAWN[0]) / (DRAWN[1] - DRAWN[0]), 0, 1), 1, mode=("nearest", "wrap"))[..., None]
    sky = calm * (1 - drawn) + fine * drawn
    fade = np.clip((WASH_ROWS - 1 - np.arange(WASH_ROWS)) / 70, 0, 1)[:, None, None]
    missing = thin * (colour - sky) * fade
    darkest = np.quantile(colour - fine.reshape(-1, 3), 0.9999, axis=0)
    cover = np.clip((missing / np.maximum(darkest, 8)).max(axis=-1, keepdims=True), 1e-3, 1)
    paint = colour - missing / cover
    return np.concatenate([np.clip(paint, 0, 255), 255 * np.where(cover > 0.01, cover, 0)], axis=-1)


def make_meadow(out: Path) -> None:
    whole = read("meadow", "whole")
    colour, tile = paper(whole)
    print("The paper is rgb(" + ", ".join(f"{value:.0f}" for value in colour) + ")")
    save(tile, out / "paper.webp", 93)
    save(wash(whole, colour), out / "sky.webp", 80)
    far = hills(np.pad(cropped(read("meadow", "far")), ((60, 0), (0, 0), (0, 0))))
    save(cropped(far)[:150], out / "far.webp", 72)
    save(cropped(read("meadow", "middle")), out / "middle.webp", 78)
    save(cropped(read("meadow", "front")), out / "front.webp", 80)


def make_other(world: str, out: Path) -> None:
    whole = read(world, "whole")
    colour, tile = paper(whole)
    save(tile, out / "paper.webp", 93)
    save(ceiling(whole, colour, THIN[world]), out / "sky.webp", 80)
    save(meeting(cropped(paler(world, "far", colour)))[: -HIDDEN[world]], out / "far.webp", 72)
    save(meeting(cropped(paler(world, "middle", colour))), out / "middle.webp", 72)
    save(meeting(cropped(read(world, "front"))), out / "front.webp", 76)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("worlds", nargs="*", default=["meadow", *HIDDEN], choices=["meadow", *HIDDEN])
    parser.add_argument("--out", type=Path, default=ROOT / "public")
    given = parser.parse_args()
    for world in given.worlds:
        print(world)
        out = given.out / world
        out.mkdir(parents=True, exist_ok=True)
        if world == "meadow":
            make_meadow(out)
        else:
            make_other(world, out)


if __name__ == "__main__":
    main()
