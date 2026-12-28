"""Makes the landscape of world 1 from the painted layers in dev/meadow/.

    python tools/meadow/make.py [--out public/meadow]

The painted layers fill only the lowest part of their pictures, the far hills are hidden behind the
middle, and none has the sky. So we

* crop the layers to what is painted;
* lift the hills, make them paler and bluer, as in the whole picture, and wave them more than the middle;
* take the sky and the paper from the whole picture: the blue wash as a picture with transparency, which may
  be stretched, and the grain of the paper as a tile, which must not be.

All but the wash repeat side by side without a seam. It needs the packages of tools/fox/requirements.txt.
"""

import argparse
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "dev" / "meadow"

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


def read(name: str) -> np.ndarray:
    return np.asarray(Image.open(SOURCE / f"{name}.png").convert("RGBA")).astype(float)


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


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--out", type=Path, default=ROOT / "public" / "meadow")
    out = parser.parse_args().out
    out.mkdir(parents=True, exist_ok=True)

    whole = read("whole")
    colour, tile = paper(whole)
    print("The paper is rgb(" + ", ".join(f"{value:.0f}" for value in colour) + ")")
    save(tile, out / "paper.webp", 93)
    save(wash(whole, colour), out / "sky.webp", 80)
    far = hills(np.pad(cropped(read("far")), ((60, 0), (0, 0), (0, 0))))
    save(cropped(far)[:150], out / "far.webp", 72)
    save(cropped(read("middle")), out / "middle.webp", 78)
    save(cropped(read("front")), out / "front.webp", 80)


if __name__ == "__main__":
    main()
