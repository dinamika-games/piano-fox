"""Does the fox stay the painted one, and does the paint keep calm while it moves?

    python tools/fox/check.py walk --action Walk --every 2 --loop --blender ... --sprites DIRECTORY

takes the sprite which make.py has made with the same options.
"""

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

import puppet
from layers import Painting, assemble, cut
from make import DEVELOPMENT, PAINTED_HEIGHT, read_poses

# Places in the painting, wide of any joint and edge: part, left, top, right, bottom.
PLACES = {
    "flank": ("body", 520, 700, 700, 790),
    "cheek": ("head", 900, 540, 1050, 590),
    "tail": ("tail", 200, 660, 340, 800),
    "thigh": ("hind-near", 420, 850, 530, 920),
}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("name")
    parser.add_argument("--action", required=True)
    parser.add_argument("--every", type=int, default=1)
    parser.add_argument("--loop", action="store_true")
    parser.add_argument("--blender", default="blender")
    parser.add_argument("--model", type=Path, default=DEVELOPMENT / "piano-fox-rigged.blend")
    parser.add_argument("--sprites", type=Path, default=Path(__file__).parents[2] / "public" / "fox")
    how = parser.parse_args()

    painting = Painting()
    before = np.dstack([painting.colour * painting.alpha[..., None], painting.alpha])
    different = np.abs(assemble(cut(painting)) - before).max(axis=2)[painting.alpha > 0]
    print(f"Put together again: {different.mean() * 255:.2f} of 255 off on average; {np.mean(different > 0.1):.2%} of the fox more than 25.")

    read = read_poses(how.blender, how.model, how.action)
    numbers = range(0, len(read["frames"]) - (1 if how.loop else 0), how.every)
    poses = [puppet.pose_of(read["frames"][number], read["rest"], read["parents"]) for number in numbers]
    sprite = json.loads((how.sprites / f"{how.name}.json").read_text(encoding="utf-8"))
    for sheet in sprite["sheets"]:
        picture = np.asarray(Image.open(how.sprites / sheet["image"]).convert("RGB"), dtype=float).mean(axis=2)
        factor = sheet["height"] / PAINTED_HEIGHT
        for name, (part, left, top, right, bottom) in PLACES.items():
            points = np.stack(np.meshgrid(np.arange(left, right, 1 / factor), np.arange(top, bottom, 1 / factor)), axis=-1)

            def seen(pose: puppet.Pose, frame: int) -> np.ndarray:
                x, y, _, _, ax, ay = sheet["frames"][frame]
                at = (puppet.carry(points, part, pose) - puppet.ANCHOR) * factor + (x + ax, y + ay)
                return ndimage.map_coordinates(picture, [at[..., 1], at[..., 0]], order=1)

            pairs = list(zip(range(len(poses) - 1), range(1, len(poses)), strict=True))
            with_it = np.mean([np.abs(seen(poses[a], a) - seen(poses[b], b)).mean() for a, b in pairs])
            grain = np.mean([np.abs(seen(pose, i) - ndimage.gaussian_filter(seen(pose, i), 3)).mean() for i, pose in enumerate(poses)])
            fixed = np.mean([np.abs(seen(poses[a], a) - seen(poses[a], b)).mean() for a, b in pairs])
            print(f"{sheet['image']}, {name}: from picture to picture {with_it:.1f} of 255 if we follow the fur, {fixed:.1f} if not; grain {grain:.1f}")


if __name__ == "__main__":
    main()
