"""Paints the river and the water lily of the game "Stepping stones", in ink and watercolour as the fox and the meadow.

    python tools/stones/make.py [--out public/stones]

The notes lie on the water, so it stays pale: black on its darkest dot must stay easy to read (tools/game/check.mjs,
"contrast"). The stones and the splash are paintings, see tools/things/make.py. It needs tools/fox/requirements.txt.
"""

import argparse
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
# Painted so many times larger, for soft edges.
FINE = 3

# The water is that of the river in the meadow, the ink that of the fox, but thinned, so that black on it stays easy to read.
WATER = np.array([207.0, 229.0, 233.0])
DEEP = np.array([188.0, 217.0, 226.0])
GRASS = np.array([205.0, 214.0, 158.0])
SNOW = np.array([222.0, 231.0, 241.0])
INK = np.array([188.0, 176.0, 146.0])


def noise(random: np.random.Generator, shape: tuple[int, int], size: float | tuple[float, float]) -> np.ndarray:
    """Soft blots of about this size in pixels, with a spread of 1."""
    blots = ndimage.gaussian_filter(random.standard_normal(shape), size, mode="reflect")
    return blots / blots.std()


def smooth(value: np.ndarray, low: float, high: float) -> np.ndarray:
    share = np.clip((value - low) / (high - low), 0, 1)
    return share * share * (3 - 2 * share)


def over(below: np.ndarray, colour: np.ndarray, alpha: np.ndarray) -> np.ndarray:
    """Both with alpha from 0 to 1 in the last channel of `below`."""
    alpha = np.clip(alpha, 0, 1)
    out = alpha + below[..., 3] * (1 - alpha)
    mixed = (colour * alpha[..., None] + below[..., :3] * (below[..., 3] * (1 - alpha))[..., None]) / np.maximum(out, 1e-6)[..., None]
    return np.concatenate([mixed, out[..., None]], axis=-1)


def save(pixels: np.ndarray, path: Path, quality: int = 82) -> None:
    height, width = pixels.shape[:2]
    pixels = pixels.copy()
    pixels[..., 3] *= 255
    # Shrunk with the colours weighted by alpha, or the edges would get dark.
    weight = pixels[..., 3:] / 255
    small = [ndimage.zoom(ndimage.uniform_filter(part, (FINE, FINE, 0)), (1 / FINE, 1 / FINE, 1), order=1) for part in (pixels[..., :3] * weight, weight)]
    colour = small[0] / np.maximum(small[1], 1e-4)
    image = Image.fromarray(np.clip(np.round(np.concatenate([colour, small[1] * 255], axis=-1)), 0, 255).astype(np.uint8))
    image.save(path, quality=quality, method=6)
    print(f"{path.name}: {image.width} x {image.height}, {path.stat().st_size / 1000:.1f} kB")


def lily(width: int = 180, height: int = 130) -> np.ndarray:
    random = np.random.default_rng(8)
    shape = (height * FINE, width * FINE)
    y, x = np.mgrid[0 : shape[0], 0 : shape[1]] / FINE
    canvas = np.zeros((*shape, 4))
    pigment = noise(random, shape, 8 * FINE)

    def paint(distance: np.ndarray, colour: np.ndarray, ink: float = 0.8) -> None:
        nonlocal canvas
        canvas = over(canvas, colour + 5 * pigment[..., None], smooth(distance, -0.6, 0.6))
        canvas = over(canvas, np.array([122.0, 104.0, 92.0]), ink * np.exp(-((distance / 0.9) ** 2)))

    # The leaf, with its notch, and the flower on it.
    leaf = (1 - np.sqrt(((x - 90) / 82) ** 2 + ((y - 92) / 31) ** 2)) * 31
    turn = np.arctan2((y - 92) * 2.6, x - 90)
    leaf = np.minimum(leaf, (np.abs(turn - 0.45) - 0.13) * 40)
    paint(leaf, np.array([176.0, 200.0, 138.0]))
    for angle, size in ((-2.75, 40), (-0.4, 40), (-2.3, 44), (-0.85, 44), (-1.9, 47), (-1.24, 47), (-1.57, 40)):
        dx, dy = x - 90, y - 84
        far = dx * np.cos(angle) + dy * np.sin(angle)
        beside = -dx * np.sin(angle) + dy * np.cos(angle)
        share = np.clip(far / size, 0, 1)
        petal = np.where((far > 0) & (far < size), 11.5 * np.sin(np.pi * share**0.75) - np.abs(beside), -9)
        paint(petal, np.array([252.0, 240.0, 236.0]) - np.array([4.0, 26.0, 20.0]) * (1 - share)[..., None])
    paint(8 - np.hypot(x - 90, (y - 82) * 1.5), np.array([246.0, 208.0, 104.0]), 0.5)
    return canvas


def river(bank: np.ndarray, width: int = 1500, height: int = 420) -> np.ndarray:
    """From one side to the other, seen from above; it may be stretched. The upper edge is the far bank."""
    random = np.random.default_rng(3)
    fine = FINE
    shape = (height * fine, width * fine)
    y, x = np.mgrid[0 : shape[0], 0 : shape[1]] / fine
    turn = 2 * np.pi * x / width
    edge = 26 + 6 * np.sin(2 * turn + 0.7) + 4 * np.sin(5 * turn + 2) + 2 * np.sin(11 * turn)
    depth = y - edge
    # Wider than high, so that it also looks right if it is stretched on an upright screen.
    pigment = noise(random, shape, (9 * fine, 60 * fine))
    grain = noise(random, shape, 0.9 * fine)
    flow = noise(random, shape, (2.2 * fine, 46 * fine))
    canvas = np.zeros((*shape, 4))
    # The far bank: a strip of grass or snow.
    canvas = over(canvas, bank + 7 * pigment[..., None], 0.85 * smooth(depth, -17, -9) * smooth(-depth, -4, 2))
    colour = WATER + 3.2 * pigment[..., None] + 1.2 * grain[..., None]
    share = smooth(depth, 0, 24)[..., None]
    colour = (DEEP - 4) * (1 - share) + colour * share
    # Pale strokes along the current.
    light = smooth(flow, 1.0, 1.9)[..., None] * 0.6
    colour = colour * (1 - light) + np.array([242.0, 249.0, 247.0]) * light
    canvas = over(canvas, colour, smooth(depth, -1, 2))
    canvas = over(canvas, INK, 0.5 * smooth(pigment, -1.4, 0.3) * np.exp(-(((depth - 0.5) / 1.1) ** 2)))
    return canvas


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=ROOT / "public" / "stones")
    options = parser.parse_args()
    options.out.mkdir(parents=True, exist_ok=True)

    save(lily(), options.out / "lily.webp")
    save(river(GRASS), options.out / "river.webp", 70)
    save(river(SNOW), options.out / "river-snow.webp", 70)


if __name__ == "__main__":
    main()
