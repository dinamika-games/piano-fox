"""From the painted fox and the movements of the 3D model to the sprites of the game. See docs/FOX.md.

    python tools/fox/make.py stand
    python tools/fox/make.py walk --action Walk --beats 2 --every 2 --loop \\
        --blender ~/blender-portable/blender

Without an action, the fox stands as it was painted, and neither Blender nor the model is needed.
"""

import argparse
import json
import multiprocessing
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

import puppet
from layers import Painting, cut

# The painting and the model, for development only: they never get into the game.
DEVELOPMENT = Path(__file__).parents[2] / "dev"
# How high the standing fox is, from the ears to the ground: in the painting, and in the game.
PAINTED_HEIGHT = 1030
HEIGHTS = (412, 206)
# The longest side of a picture which all phones can show.
WIDEST = 4096
# Where the bottom left and the ears of the fox may get to, around the painting.
MARGIN = 400


def small(pixels: np.ndarray, height: int) -> np.ndarray:
    """Smaller, with the feet on a whole pixel, so that they stand equally sharp in all frames."""
    factor = height / PAINTED_HEIGHT
    ax, ay = puppet.ANCHOR[0] + MARGIN, puppet.ANCHOR[1] + MARGIN
    left, up = int(ax * factor), int(ay * factor)
    right, down = int((pixels.shape[1] - ax) * factor), int((pixels.shape[0] - ay) * factor)
    box = (ax - left / factor, ay - up / factor, ax + right / factor, ay + down / factor)
    planes = [
        np.asarray(Image.fromarray(pixels[..., i]).resize((left + right, up + down), Image.Resampling.LANCZOS, box=box))
        for i in range(4)
    ]
    return np.clip(np.dstack(planes), 0, 1)


def trimmed(pixels: np.ndarray, height: int) -> tuple[Image.Image, int, int]:
    """Without the empty edge; and where the ground below the middle of the fox is, from the new left upper corner."""
    factor = height / PAINTED_HEIGHT
    ax, ay = int((puppet.ANCHOR[0] + MARGIN) * factor), int((puppet.ANCHOR[1] + MARGIN) * factor)
    rows, columns = np.nonzero(pixels[..., 3] > 1 / 255)
    top, bottom, left, right = rows.min(), rows.max() + 1, columns.min(), columns.max() + 1
    part = pixels[top:bottom, left:right]
    colour = part[..., :3] / np.maximum(part[..., 3:], 1e-6)
    bytes_ = np.round(np.clip(np.dstack([colour, part[..., 3]]), 0, 1) * 255).astype(np.uint8)
    bytes_[part[..., 3] <= 1 / 255] = 0
    return Image.fromarray(bytes_), int(ax - left), int(ay - top)


def pack(frames: list[tuple[Image.Image, int, int]]) -> tuple[Image.Image, list[list[int]]]:
    """All frames in one picture, in rows, and for each: x, y, width, height, and the anchor inside of it."""
    gap = 2
    total = sum((frame.width + gap) * (frame.height + gap) for frame, _, _ in frames)
    widest = max(frame.width for frame, _, _ in frames)
    limit = min(WIDEST, max(widest, int(total**0.5 * 1.15)))
    x = y = row = 0
    places = []
    for frame, ax, ay in frames:
        if x > 0 and x + frame.width > limit:
            x, y, row = 0, y + row + gap, 0
        places.append([x, y, frame.width, frame.height, ax, ay])
        x += frame.width + gap
        row = max(row, frame.height)
    size = (max(p[0] + p[2] for p in places), max(p[1] + p[3] for p in places))
    if max(size) > WIDEST:
        raise ValueError(f"The picture would be {size[0]} x {size[1]}, too large for some phones: take fewer frames.")
    sheet = Image.new("RGBA", size)
    for (frame, _, _), place in zip(frames, places, strict=True):
        sheet.paste(frame, (place[0], place[1]))
    return sheet, places


_layers = None


def _paint(pose: puppet.Pose) -> list[tuple[Image.Image, int, int]]:
    pixels = puppet.paint(_layers, pose, MARGIN)
    return [trimmed(small(pixels, height), height) for height in HEIGHTS]


def read_poses(blender: str, model: Path, action: str) -> dict:
    with tempfile.TemporaryDirectory() as directory:
        target = Path(directory) / "poses.json"
        script = Path(__file__).with_name("poses.py")
        # NOTE: The model is a file from elsewhere, so its own scripts must not run.
        command = [blender, "-b", "--disable-autoexec", str(model), "--python-exit-code", "1", "-P", str(script), "--", action, str(target)]
        done = subprocess.run(command, capture_output=True, text=True, check=False)
        if done.returncode != 0 or not target.exists():
            raise SystemExit(done.stdout[-2000:] + done.stderr[-2000:])
        return json.loads(target.read_text(encoding="utf-8"))


def written(sprite: dict) -> str:
    """JSON with one line for each frame, to be read and compared."""

    def rows(items: list, indent: str) -> str:
        return "[\n" + ",\n".join(f"{indent}  {json.dumps(item)}" for item in items) + f"\n{indent}]"

    sheets = [
        "    {" + ", ".join(f'"{key}": {rows(value, "    ") if key == "frames" else json.dumps(value)}' for key, value in sheet.items()) + "}"
        for sheet in sprite["sheets"]
    ]
    lines = {key: json.dumps(value) for key, value in sprite.items()}
    lines["frames"] = rows(sprite["frames"], "  ")
    lines["sheets"] = "[\n" + ",\n".join(sheets) + "\n  ]"
    return "{\n" + ",\n".join(f'  "{key}": {value}' for key, value in lines.items()) + "\n}\n"


def main() -> None:
    global _layers
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("name", help="what the sprite is called in the game")
    parser.add_argument("--action", help="the movement in the model; without it, the fox stands")
    parser.add_argument("--blender", default="blender", help="the program Blender, 4.3 or newer")
    parser.add_argument("--model", type=Path, default=DEVELOPMENT / "piano-fox-rigged.blend", help="the .blend file of the fox")
    parser.add_argument("--painting", type=Path, default=DEVELOPMENT / "fox.png")
    parser.add_argument("--every", type=int, default=1, help="take only every n-th frame of the action")
    parser.add_argument("--loop", action="store_true", help="it goes round; the action's last frame repeats the first")
    parser.add_argument("--beats", type=float, default=1, help="how many beats the whole movement lasts")
    parser.add_argument("--still", type=int, default=0, help="which picture to show to people who asked for less motion")
    parser.add_argument("--quality", type=int, default=82, help="of WebP")
    parser.add_argument("--out", type=Path, default=Path(__file__).parents[2] / "public" / "fox")
    parser.add_argument("--processes", type=int, default=4)
    how = parser.parse_args()

    if how.action:
        read = read_poses(how.blender, how.model, how.action)
        numbers = range(0, len(read["frames"]) - (1 if how.loop else 0), how.every)
        poses = [puppet.pose_of(read["frames"][number], read["rest"], read["parents"]) for number in numbers]
    else:
        poses = [puppet.REST]

    if not 0 <= how.still < len(poses):
        parser.error(f"--still must be one of the {len(poses)} pictures")
    _layers = cut(Painting(how.painting))
    # NOTE: "fork" lets all processes share the parts of the painting.
    if len(poses) > 1:
        with multiprocessing.get_context("fork").Pool(how.processes) as pool:
            painted = pool.map(_paint, poses, chunksize=1)
    else:
        painted = [_paint(pose) for pose in poses]

    how.out.mkdir(parents=True, exist_ok=True)
    sheets = []
    for index, height in enumerate(HEIGHTS):
        sheet, places = pack([sizes[index] for sizes in painted])
        file = how.out / f"{how.name}-{height}.webp"
        sheet.save(file, quality=how.quality, alpha_quality=90, method=6)
        sheets.append({"image": file.name, "height": height, "size": list(sheet.size), "frames": places})
        print(f"{file}: {len(poses)} frames, {sheet.width} x {sheet.height}, {file.stat().st_size / 1000:.0f} kB")

    def from_anchor(at: puppet.Point) -> list[float]:
        return [round((at[i] - puppet.ANCHOR[i]) / PAINTED_HEIGHT, 3) for i in (0, 1)]

    sprite = {
        "name": how.name,
        "loop": how.loop,
        "beats": how.beats,
        "still": how.still,
        "frames": [{"duration": 1, "paws": {paw: from_anchor(at) for paw, at in puppet.paws(pose).items()}} for pose in poses],
        "sheets": sheets,
    }
    (how.out / f"{how.name}.json").write_text(written(sprite), encoding="utf-8")


if __name__ == "__main__":
    main()
