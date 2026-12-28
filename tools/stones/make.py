"""Paints the pictures of the game "Stepping stones", in ink and watercolour as the fox and the meadow.

    python tools/stones/make.py [--stone thing-stone.png] [--splash thing-splash.png] [--out public/stones]

They are provisional: as soon as there is a painted stone or splash, give it here, and only the file changes. A
stone is seen a little from above, and the note head lies on it, so the whole of it stays pale: black on its darkest
dot must stay easy to read (tools/game/check.mjs, "contrast"). It needs the packages of tools/fox/requirements.txt.
"""

import argparse
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
# Painted so many times larger, for soft edges.
FINE = 3

# The water is that of the river in the meadow, the ink that of the fox, but thinned so far that black on it stays as easy to read as on paper.
WATER = np.array([207.0, 229.0, 233.0])
DEEP = np.array([188.0, 217.0, 226.0])
INK = np.array([188.0, 176.0, 146.0])
STONE = np.array([228.0, 224.0, 208.0])
SHADE = np.array([207.0, 206.0, 193.0])
MOSS = np.array([193.0, 212.0, 146.0])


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


def blob(random: np.random.Generator, angle: np.ndarray, uneven: float) -> np.ndarray:
    """The radius in each direction, about 1."""
    radius = np.ones_like(angle)
    for wave in range(2, 6):
        radius += uneven / wave * np.sin(wave * angle + random.uniform(0, 2 * np.pi)) * random.uniform(0.5, 1)
    return radius


def stone(seed: int, width: int = 264, height: int = 168) -> np.ndarray:
    random = np.random.default_rng(seed)
    shape = (height * FINE, width * FINE)
    y, x = np.mgrid[0 : shape[0], 0 : shape[1]] / FINE
    canvas = np.zeros((*shape, 4))
    across, along = width * 0.41, height * 0.33
    top = (width / 2, height * 0.42)

    def inside(center: tuple[float, float], a: float, b: float, radius_seed: int, uneven: float = 0.1) -> np.ndarray:
        """1 in the middle, 0 at the edge, negative outside; about in shares of the radius."""
        dx, dy = (x - center[0]) / a, (y - center[1]) / b
        r = np.sqrt((np.abs(dx) ** 2.3 + np.abs(dy) ** 2.3) ** (2 / 2.3))
        return 1 - r / blob(np.random.default_rng(radius_seed), np.arctan2(dy, dx), uneven)

    pigment = noise(random, shape, 9 * FINE)
    grain = noise(random, shape, 1.1 * FINE)
    # Calm rings of water around it.
    low = (top[0], top[1] + height * 0.16)
    for size, strength in ((1.11, 0.55), (1.045, 0.9)):
        ring = inside(low, across * size, along * size, seed, 0.08)
        canvas = over(canvas, np.array([246.0, 252.0, 251.0]), strength * np.exp(-((ring / 0.035) ** 2)) * smooth(pigment, -1.2, 0.4))
    # What is under the edge: the side of the stone, down to the water.
    side = np.max([inside((top[0], top[1] + height * share), across, along, seed) for share in np.linspace(0, 0.15, 7)], axis=0)
    canvas = over(canvas, SHADE + 5 * pigment[..., None], smooth(side, -0.01, 0.015))
    face = inside(top, across, along, seed)
    colour = STONE + 4.0 * pigment[..., None] + 1.6 * grain[..., None]
    colour = colour - 6 * smooth(0.22 - face, 0, 0.2)[..., None]
    canvas = over(canvas, colour, smooth(face, -0.01, 0.015))
    # Moss, thick at the rim and none where the note lies.
    patch = noise(random, shape, 6 * FINE) * 0.16
    mossy = smooth(0.24 - face + patch + 0.13 * np.cos(np.arctan2(y - top[1], x - top[0]) + seed), 0.02, 0.12) * smooth(side, -0.01, 0.02)
    canvas = over(canvas, MOSS + (4 * pigment + 4 * noise(random, shape, 2.2 * FINE))[..., None], 0.88 * mossy)
    # The ink: a line of uneven width, which now and then runs out.
    press = smooth(noise(random, shape, 12 * FINE), -1.9, 0.6)
    canvas = over(canvas, INK, 0.9 * press * np.exp(-(((side - 0.012) / (0.010 + 0.008 * press)) ** 2)))
    canvas = over(canvas, INK, 0.42 * press * np.exp(-(((face - 0.0) / 0.011) ** 2)) * smooth(y, top[1], top[1] + 8))
    return canvas


def splash(width: int = 240, height: int = 170) -> np.ndarray:
    random = np.random.default_rng(5)
    shape = (height * FINE, width * FINE)
    y, x = np.mgrid[0 : shape[0], 0 : shape[1]] / FINE
    canvas = np.zeros((*shape, 4))
    pigment = noise(random, shape, 7 * FINE)
    foot = (width / 2, height * 0.86)

    def paint(distance: np.ndarray) -> None:
        nonlocal canvas
        canvas = over(canvas, np.array([172.0, 211.0, 226.0]) + 9 * pigment[..., None], 0.95 * smooth(distance, -0.6, 0.6))
        canvas = over(canvas, np.array([244.0, 251.0, 252.0]), 0.8 * smooth(distance, 2.6, 5.5))
        canvas = over(canvas, np.array([96.0, 141.0, 163.0]), 0.8 * np.exp(-((distance / 1.0) ** 2)))

    # Tongues of water, leaning outwards, each with a round tip.
    for lean, length, thick in ((-1.0, 62, 10), (1.05, 66, 10), (-0.5, 92, 12), (0.55, 86, 12), (0.0, 104, 13)):
        share = np.linspace(0, 1, 44)
        px = foot[0] + lean * (18 + 52 * share)
        py = foot[1] - length * np.sin(share * np.pi * 0.62) / np.sin(np.pi * 0.62)
        radius = thick * (0.95 - 0.55 * share) + 4.4 * np.exp(-(((share - 0.96) / 0.09) ** 2))
        paint(np.max([r - np.hypot(x - a, y - b) for a, b, r in zip(px, py, radius)], axis=0))
    pool = (1 - np.sqrt(((x - foot[0]) / 74) ** 2 + ((y - foot[1]) / 15) ** 2)) * 15
    paint(pool)
    for dx, up, r in ((-92, 74, 5.5), (-64, 108, 4.5), (30, 128, 5.0), (88, 88, 5.5), (62, 116, 3.8), (-24, 122, 4.0)):
        # A drop is a little longer than wide.
        paint(r - np.hypot(x - foot[0] - dx, (y - foot[1] + up) / 1.25))
    return canvas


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


def river(width: int = 1500, height: int = 420) -> np.ndarray:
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
    # The far bank: a strip of grass.
    canvas = over(canvas, np.array([205.0, 214.0, 158.0]) + 7 * pigment[..., None], 0.85 * smooth(depth, -17, -9) * smooth(-depth, -4, 2))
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
    parser.add_argument("--stone", type=Path)
    parser.add_argument("--splash", type=Path)
    options = parser.parse_args()
    options.out.mkdir(parents=True, exist_ok=True)

    def given(path: Path, size: tuple[int, int], name: str) -> None:
        """A painting in place of ours: without its empty border, and within the same size."""
        image = Image.open(path).convert("RGBA")
        image = image.crop(image.getchannel("A").point(lambda value: 255 if value > 8 else 0).getbbox())
        image.thumbnail(size, Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", size)
        canvas.paste(image, ((size[0] - image.width) // 2, size[1] - image.height))
        canvas.save(options.out / name, quality=85, method=6)

    for number, seed in enumerate((11, 24, 37), start=1):
        if options.stone is None:
            save(stone(seed), options.out / f"stone-{number}.webp")
        else:
            given(options.stone, (264, 168), f"stone-{number}.webp")
    if options.splash is None:
        save(splash(), options.out / "splash.webp")
    else:
        given(options.splash, (240, 170), "splash.webp")
    save(lily(), options.out / "lily.webp")
    save(river(), options.out / "river.webp", 70)


if __name__ == "__main__":
    main()
