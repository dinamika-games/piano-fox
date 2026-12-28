"""The icons of the page from the painted fox: for the tab of the browser, and for the home screen.

    python tools/fox/icons.py

Up to 48 pixels only the head, as the whole fox could not be told from a cat there.
"""

from pathlib import Path

import numpy as np
from PIL import Image

from clean import clean

ROOT = Path(__file__).parents[2]
OUT = ROOT / "public" / "icons"
# Left, top, and the side of the square, in pixels of the painting.
HEAD = (618, 62, 600)
WHOLE = (0, 0, 1254)
# As the page, since a phone would put a transparent icon on black.
GROUND = (0xF4, 0xF2, 0xEE)


def head_only(picture: np.ndarray) -> np.ndarray:
    """Without the corner of the scarf and the back, which one could not tell what they are."""
    result = picture.copy()
    result[622:, :795] = 0
    return result


def icon(picture: np.ndarray, square: tuple[int, int, int], size: int, share: float = 1, ground: tuple | None = None) -> Image.Image:
    """The square part, filling this share of an icon."""
    left, top, side = square
    part = Image.fromarray(picture).crop((left, top, left + side, top + side)).convert("RGBa")
    inner = round(size * share)
    part = part.resize((inner, inner), Image.Resampling.LANCZOS).convert("RGBA")
    result = Image.new("RGBA", (size, size), (*ground, 255) if ground else (0, 0, 0, 0))
    result.alpha_composite(part, ((size - inner) // 2, (size - inner) // 2))
    return result


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    fox = clean(np.asarray(Image.open(ROOT / "dev" / "fox.png").convert("RGBA")))
    head = head_only(fox)
    icons = {f"icon-{size}": icon(head, HEAD, size) for size in (16, 32, 48)}
    icons |= {f"icon-{size}": icon(fox, WHOLE, size) for size in (192, 512)}
    # For the home screen of an iPhone or iPad, and for Android, which cuts out a circle: all that matters
    # has to be within the middle 80 per cent.
    icons["touch-180"] = icon(fox, WHOLE, 180, 0.94, GROUND)
    icons["maskable-512"] = icon(fox, WHOLE, 512, 0.74, GROUND)
    for name, picture in icons.items():
        file = OUT / f"{name}.png"
        if picture.width >= 180:
            picture = picture.quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG)
        picture.save(file, optimize=True)
        print(f"{file}: {file.stat().st_size / 1000:.1f} kB")


if __name__ == "__main__":
    main()
