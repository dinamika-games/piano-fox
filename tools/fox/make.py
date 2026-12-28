"""From the painted fox and its movements to the sprites of the game. See docs/FOX.md.

    python tools/fox/make.py run jump
    python tools/fox/make.py walk --action Walk --beats 2 --every 2 --loop \\
        --blender ~/blender-portable/blender --out tools/fox/trials

The first makes movements of movements.py. The second tries out one from the 3D model; only that needs Blender.
"""

import argparse
import json
import multiprocessing
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

import puppet
from face import paint_face
from layers import Painting, cut
from movements import MOVEMENTS, Movement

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
_faces = None


def _paint(pose: puppet.Pose) -> list[tuple[Image.Image, int, int]]:
    pixels = puppet.paint(_layers, pose, MARGIN, _faces)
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


def from_model(how: argparse.Namespace) -> Movement:
    """A movement which is an action of the 3D model."""
    read = read_poses(how.blender, how.model, how.action)
    numbers = range(0, len(read["frames"]) - (1 if how.loop else 0), how.every)
    poses = [puppet.pose_of(read["frames"][number], read["rest"], read["parents"]) for number in numbers]
    return Movement(poses, beats=how.beats, loop=how.loop, still=how.still)


def from_anchor(at: puppet.Point) -> list[float]:
    return [round((at[i] - puppet.ANCHOR[i]) / PAINTED_HEIGHT, 3) for i in (0, 1)]


def write(name: str, movement: Movement, painted: list[list[tuple[Image.Image, int, int]]], how: argparse.Namespace) -> None:
    order = movement.order or list(range(len(movement.poses)))
    durations = movement.durations or [1] * len(order)
    if not 0 <= movement.still < len(order):
        raise SystemExit(f"{name}: the picture for less motion must be one of the {len(order)}.")
    sheets = []
    for index, height in enumerate(HEIGHTS):
        # A picture which is shown several times lies in the file only once.
        sheet, places = pack([sizes[index] for sizes in painted])
        file = how.out / f"{name}-{height}.webp"
        sheet.save(file, quality=how.quality, alpha_quality=90, method=6)
        sheets.append({"image": file.name, "height": height, "size": list(sheet.size), "frames": [places[i] for i in order]})
        print(f"{file}: {len(painted)} pictures, {sheet.width} x {sheet.height}, {file.stat().st_size / 1000:.0f} kB")
    standing = [{paw: from_anchor(at) for paw, at in puppet.paws(pose).items()} for pose in movement.poses]
    sprite = {
        "name": name,
        "loop": movement.loop,
        "beats": movement.beats,
        "still": movement.still,
        **({"moments": movement.moments} if movement.moments else {}),
        **({"travel": movement.travel} if movement.travel else {}),
        "frames": [{"duration": duration, "paws": standing[i]} for i, duration in zip(order, durations, strict=True)],
        "sheets": sheets,
    }
    (how.out / f"{name}.json").write_text(written(sprite), encoding="utf-8")


def main() -> None:
    global _layers, _faces
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("names", nargs="+", help=f"which movements: {', '.join(MOVEMENTS)}; or with --action, what to call the sprite")
    parser.add_argument("--painting", type=Path, default=DEVELOPMENT / "fox.png")
    parser.add_argument("--quality", type=int, default=82, help="of WebP")
    parser.add_argument("--out", type=Path, default=Path(__file__).parents[2] / "public" / "fox")
    parser.add_argument("--processes", type=int, default=4)
    model = parser.add_argument_group("to try out an action of the 3D model")
    model.add_argument("--action", help="the movement in the model")
    model.add_argument("--blender", default="blender", help="the program Blender, 4.3 or newer")
    model.add_argument("--model", type=Path, default=DEVELOPMENT / "piano-fox-rigged.blend", help="the .blend file of the fox")
    model.add_argument("--every", type=int, default=1, help="take only every n-th frame of the action")
    model.add_argument("--loop", action="store_true", help="it goes round; the action's last frame repeats the first")
    model.add_argument("--beats", type=float, default=1, help="how many beats the whole movement lasts")
    model.add_argument("--still", type=int, default=0, help="which picture to show to people who asked for less motion")
    how = parser.parse_args()

    if how.action:
        if len(how.names) != 1:
            parser.error("an action needs one name")
        movements = {how.names[0]: from_model(how)}
    elif unknown := set(how.names) - set(MOVEMENTS):
        parser.error(f"unknown movements: {', '.join(sorted(unknown))}")
    else:
        movements = {name: MOVEMENTS[name]() for name in how.names}

    painting = Painting(how.painting)
    _layers = cut(painting)
    head = next(layer for layer in _layers if layer.name == "head")
    _faces = {pose.face: head for movement in movements.values() for pose in movement.poses}
    how.out.mkdir(parents=True, exist_ok=True)
    # NOTE: "fork" lets all processes share the parts of the painting.
    fork = multiprocessing.get_context("fork")
    with ThreadPoolExecutor(how.processes) as pool:
        _faces = dict(zip(_faces, pool.map(lambda face: paint_face(head, face, painting), _faces), strict=True))
    with fork.Pool(how.processes) as pool:
        for name, movement in movements.items():
            write(name, movement, pool.map(_paint, movement.poses, chunksize=1), how)


if __name__ == "__main__":
    main()
