"""Move the parts of the painted fox with the skeleton of the 3D model.

The painting is its own texture: each bit of paint, of paper and of ink sticks to the part it was painted
on, and is only turned and bent with it. So nothing flickers from picture to picture, and no filter has to
invent the brush strokes anew for each of them.

The bends follow the idea of "joint-dependent local deformations" (Magnenat-Thalmann, Laperrière and
Thalmann, 1988): how much a point follows a joint depends on where it lies beside it. But in the plane we
can share out the angle instead of mixing positions, so a leg keeps its length and does not get thin at
the joint. That the paws go where those of the model go, although the painted legs have other
proportions, is the idea of Gleicher (1998): when a movement is carried over to another figure, keep first
of all where the feet are. We do it with a leg of two bones for each picture alone, not over time as in the paper.
"""

import math
from dataclasses import dataclass, field

import numpy as np
from scipy import ndimage

from layers import Layer, over

Point = tuple[float, float]

# Pixels of fox.png for one unit of length in the model, from the height of the hips.
SCALE = 480.0
# Where the middle of the fox stands on the ground, between its near and its far paws.
ANCHOR: Point = (590.0, 1108.0)
BODY: Point = (600.0, 780.0)


def _minus(a: Point, b: Point) -> Point:
    return (a[0] - b[0], a[1] - b[1])


@dataclass(frozen=True)
class Joint:
    """Turns what lies beyond it. Seen along `towards`, the turn begins at `start` and is complete at `end`.
    Without `towards`, they are distances from the joint, to all sides."""

    bone: str
    at: Point
    towards: Point | None
    start: float
    end: float
    # Nothing right of the second x turns, everything left of the first one does.
    left_of: tuple[float, float] | None = None
    # How much of the model's turn the painting takes over.
    gain: float = 1

    def share(self, points: np.ndarray) -> np.ndarray:
        if self.towards:
            beyond = (points - self.at) @ (np.array(self.towards) / math.hypot(*self.towards))
        else:
            beyond = np.hypot(points[..., 0] - self.at[0], points[..., 1] - self.at[1])
        along = np.clip((beyond - self.start) / (self.end - self.start), 0, 1)
        share = along * along * (3 - 2 * along)
        if self.left_of:
            across = np.clip((self.left_of[1] - points[..., 0]) / (self.left_of[1] - self.left_of[0]), 0, 1)
            share = share * across * across * (3 - 2 * across)
        return share


@dataclass(frozen=True)
class Leg:
    """Hip or shoulder, hock or wrist, ankle; and the two ends of the sole."""

    bones: tuple[str, str, str]
    hip: Point
    knee: Point
    ankle: Point
    sole: tuple[Point, Point]
    # Where the leg gets free of the body, below the hip.
    free: tuple[float, float]

    def joints(self) -> list[Joint]:
        upper, lower, paw = self.bones
        return [
            Joint(upper, self.hip, (0, 1), *self.free),
            Joint(lower, self.knee, _minus(self.ankle, self.hip), -40, 40),
            Joint(paw, self.ankle, (0.5, 0.85), -22, 22),
        ]


# "R" is the right side of the fox, the near one.
# NOTE: A leg bends to the side on which its knee lies here: the hind legs backwards at the hock, the front legs forwards at the wrist.
LEGS: dict[str, Leg] = {
    "hind-near": Leg(("HindUpper.R", "HindLower.R", "HindPaw.R"), (490, 805), (383, 962), (347, 1066), ((325, 1112), (400, 1106)), (0, 95)),
    "hind-far": Leg(("HindUpper.L", "HindLower.L", "HindPaw.L"), (590, 815), (520, 968), (536, 1058), ((535, 1096), (600, 1092)), (-10, 70)),
    "front-near": Leg(("FrontUpper.R", "FrontLower.R", "FrontPaw.R"), (758, 815), (750, 958), (742, 1066), ((735, 1112), (802, 1106)), (20, 95)),
    "front-far": Leg(("FrontUpper.L", "FrontLower.L", "FrontPaw.L"), (842, 815), (848, 958), (846, 1056), ((848, 1097), (908, 1093)), (0, 70)),
}

# The back bends in the loins. What lies near them bends with it, whichever part it belongs to, so no seam opens.
SPINE = Joint("Spine", (600, 745), (-1, 0), -50, 95)
# The far hind leg, half hidden behind the belly, goes with the hips as a whole.
HIPS = Joint("Spine", (600, 745), (-1, 0), -10000, -9999)
NECK = Joint("Neck", (800, 745), (0.4, -0.9), 0, 120)
HEAD = Joint("Head", (865, 665), (0.2, -1), -30, 50)

# From the body outwards.
JOINTS: dict[str, list[Joint]] = {
    "scarf-far": [NECK, Joint("Scarf", (955, 742), (0.1, 1), 0, 60)],
    "ear-far": [NECK, HEAD, Joint("Ear.L", (950, 330), (0, -1), 0, 90)],
    # NOTE: The painted tail is much thicker for its length than that of the model, and would fold.
    "tail": [
        SPINE,
        # It reaches above its root and beyond, so the root turns what is around it on all sides.
        Joint("Tail.01", (450, 768), None, 20, 130, gain=0.6),
        Joint("Tail.02", (330, 770), (-0.6, -0.8), -110, 110, gain=0.6),
        Joint("Tail.03", (285, 620), (-0.1, -1), -130, 130, gain=0.6),
        Joint("Tail.04", (250, 470), (-0.8, -0.6), -130, 130, gain=0.6),
    ],
    "body": [SPINE, NECK],
    "head": [NECK, HEAD, Joint("Ear.R", (800, 430), (-0.25, -0.97), -10, 120, left_of=(865, 905))],
    "scarf-end": [NECK, Joint("Scarf", (925, 737), (-0.9, 0.45), 0, 60)],
    "scarf": [NECK],
    **{name: [*({"hind-near": [SPINE], "hind-far": [HIPS]}.get(name, [])), *leg.joints()] for name, leg in LEGS.items()},
}
# The parts which widen when the fox breathes in.
BREATHING = {"body", "hind-near", "front-near", "scarf-end", "hind-far", "front-far"}


@dataclass(frozen=True)
class Face:
    """The eyes: "open", "half", "closed" or "happy". The mouth: how far the jaw is turned down, in degrees."""

    eyes: str = "open"
    mouth: int = 0


@dataclass(frozen=True)
class Pose:
    """Where the body is, and how much each joint turns, from its place in the painting. Clockwise is positive."""

    move: Point
    turn: float
    turns: dict[str, float]
    # How many pixels the chest is wider than in the painting.
    breath: float = 0
    face: Face = field(default_factory=Face)


REST = Pose((0, 0), 0, {})


@dataclass(frozen=True)
class Step:
    """Where a paw is, seen from its place in the painting: to the right and up. It is tilted around
    the toes if the heel is up (positive, in radians), and around the heel if the toes are up."""

    x: float = 0
    up: float = 0
    tilt: float = 0

    def ankle(self, leg: Leg) -> Point:
        pivot = leg.sole[1] if self.tilt > 0 else leg.sole[0]
        x, y = _rotate(np.array(leg.ankle, dtype=float), pivot, self.tilt)
        return (float(x) + self.x, float(y) - self.up)


def _rotate(points: np.ndarray, about: Point, angle: np.ndarray | float) -> np.ndarray:
    c, s = np.cos(angle), np.sin(angle)
    x, y = points[..., 0] - about[0], points[..., 1] - about[1]
    return np.stack([about[0] + c * x - s * y, about[1] + s * x + c * y], axis=-1)


def bend(leg: Leg, hip: Point, ankle: Point) -> tuple[float, float]:
    """The turns of the two bones of a leg, so that the ankle gets to its place, or as near as it reaches."""
    upper, lower = math.dist(leg.hip, leg.knee), math.dist(leg.knee, leg.ankle)
    reach = _minus(ankle, hip)
    far = min(max(math.hypot(*reach), abs(upper - lower) + 1), upper + lower - 0.5)
    # The knee stays on the side of the leg where it was painted.
    a, b = _minus(leg.knee, leg.hip), _minus(leg.ankle, leg.hip)
    side = math.copysign(1, b[0] * a[1] - b[1] * a[0])
    opening = math.acos(max(-1, min(1, (upper**2 + far**2 - lower**2) / (2 * upper * far))))
    of_upper = math.atan2(reach[1], reach[0]) + side * opening
    knee = (hip[0] + upper * math.cos(of_upper), hip[1] + upper * math.sin(of_upper))
    end = (hip[0] + far * reach[0] / math.hypot(*reach), hip[1] + far * reach[1] / math.hypot(*reach))
    of_lower = math.atan2(end[1] - knee[1], end[0] - knee[0])
    before = _minus(leg.ankle, leg.knee)
    return (
        math.remainder(of_upper - math.atan2(a[1], a[0]), math.tau),
        math.remainder(of_lower - math.atan2(before[1], before[0]), math.tau),
    )


def _root(leg: Leg, turn: float, spine: float) -> tuple[np.ndarray, float]:
    """The hip or shoulder before the body moves, and how much the leg is turned there."""
    if not leg.bones[0].startswith("Hind"):
        return _rotate(np.array(leg.hip), BODY, turn), turn
    return _rotate(_rotate(np.array(leg.hip), SPINE.at, spine), BODY, turn), turn + spine


def reach(leg: Leg) -> float:
    return math.dist(leg.hip, leg.knee) + math.dist(leg.knee, leg.ankle)


def pose_with(steps: dict[str, Step], move: Point, turn: float, turns: dict[str, float], breath: float, face: Face, planted: set[str]) -> Pose:
    """Puts the paws where they shall be, and bends the legs for it. If a paw on the ground
    is out of reach, the body comes down as far as needed."""
    spine = turns.get("Spine", 0.0)
    down = 0.0
    for name in planted:
        leg = LEGS[name]
        hip = _root(leg, turn, spine)[0] + move
        ankle = steps[name].ankle(leg)
        longest = 0.995 * reach(leg)
        across = ankle[0] - hip[0]
        if abs(across) >= longest:
            raise ValueError(f"{name} stands {across:.0f} pixels away from its hip, but is only {longest:.0f} long.")
        down = max(down, ankle[1] - hip[1] - math.sqrt(longest**2 - across**2))
    move = (move[0], move[1] + down)
    turns = dict(turns)
    for name, leg in LEGS.items():
        upper, lower, paw = leg.bones
        hip, root = _root(leg, turn, spine)
        of_upper, of_lower = bend(leg, tuple(hip + move), steps[name].ankle(leg))
        turns[upper] = math.remainder(of_upper - root, math.tau)
        turns[lower] = math.remainder(of_lower - of_upper, math.tau)
        turns[paw] = math.remainder(steps[name].tilt - of_lower, math.tau)
    return Pose(move, turn, turns, breath, face)


def pose_of(frame: dict, rest: dict, parents: dict) -> Pose:
    """From one frame of poses.py. The fox stays in its place: the game moves it over the ground."""
    ahead = frame["Root"]["at"][0] - rest["Root"][0]

    def moved(bone: str) -> Point:
        at = frame[bone]["at"]
        return ((at[0] - rest[bone][0] - ahead) * SCALE, -(at[1] - rest[bone][1]) * SCALE)

    move, turn = moved("Body"), frame["Body"]["angle"]
    turns = {
        bone: math.remainder(value["angle"] - frame[parents[bone]]["angle"], math.tau)
        for bone, value in frame.items()
        if parents[bone]
    }
    for leg in LEGS.values():
        upper, lower, paw = leg.bones
        hip = _rotate(np.array(leg.hip), BODY, turn) + move
        by = moved(paw)
        of_upper, of_lower = bend(leg, tuple(hip), (leg.ankle[0] + by[0], leg.ankle[1] + by[1]))
        turns[upper] = math.remainder(of_upper - turn, math.tau)
        turns[lower] = math.remainder(of_lower - of_upper, math.tau)
        turns[paw] = math.remainder(frame[paw]["angle"] - of_lower, math.tau)
    return Pose(move, turn, turns)


def _swell(points: np.ndarray) -> np.ndarray:
    """The chest and the belly get wider on all sides, but the legs do not."""
    away = (points - (690.0, 780.0)) / (210.0, 130.0)
    strength = 2.3 * np.exp(-(away**2).sum(axis=-1)) * np.clip((985 - points[..., 1]) / 90, 0, 1)
    return away * strength[..., None]


def carry(points: np.ndarray, layer: str, pose: Pose) -> np.ndarray:
    """Where the points of a part get to."""
    points = np.asarray(points, dtype=float)
    joints = JOINTS[layer]
    swollen = _swell(points) * pose.breath if pose.breath and layer in BREATHING else 0
    # NOTE: Each share counts from the place in the painting; then the outermost joint turns first.
    shares = [joint.share(points) for joint in joints]
    points = points + swollen
    for joint, share in reversed(list(zip(joints, shares, strict=True))):
        points = _rotate(points, joint.at, share * joint.gain * pose.turns.get(joint.bone, 0.0))
    return _rotate(points, BODY, pose.turn) + np.array(pose.move)


def paws(pose: Pose, near_ground: float = 7.0) -> dict[str, Point]:
    """The paws which touch the ground, and where the middle of the sole is."""
    touching = {}
    for name, leg in LEGS.items():
        sole = carry(np.array(leg.sole), name, pose)
        if sole[:, 1].max() >= max(point[1] for point in leg.sole) - near_ground:
            middle = sole.mean(axis=0)
            touching[name] = (float(middle[0]), float(middle[1]))
    return touching


# How fine the net is on which the paint is bent, in pixels.
MESH = 16


def _bent(layer: Layer, pose: Pose, margin: int) -> tuple[np.ndarray, int, int] | None:
    """The part in its new place: pixels, and their left and upper end, counted with the margin."""
    alpha = layer.pixels[..., 3]
    rows, columns = np.nonzero(alpha > 0.002)
    x0, y0 = int(columns.min()) - 2, int(rows.min()) - 2
    x1, y1 = int(columns.max()) + 3, int(rows.max()) + 3
    xs = np.append(np.arange(x0, x1, MESH), x1)
    ys = np.append(np.arange(y0, y1, MESH), y1)
    net = np.stack(np.meshgrid(xs, ys), axis=-1).astype(float)
    there = carry(net, layer.name, pose) + margin
    left, top = np.floor(there.min(axis=(0, 1))).astype(int)
    right, bottom = np.ceil(there.max(axis=(0, 1))).astype(int) + 1
    # For each pixel of the result, the place in the painting; far outside where there is none.
    source = np.full((bottom - top, right - left, 2), -99.0)
    for i in range(len(ys) - 1):
        for j in range(len(xs) - 1):
            if not alpha[max(ys[i], 0) : ys[i + 1] + 1, max(xs[j], 0) : xs[j + 1] + 1].any():
                continue
            for corners in (((i, j), (i, j + 1), (i + 1, j)), ((i + 1, j + 1), (i + 1, j), (i, j + 1))):
                a, b, c = (there[corner] - (left, top) for corner in corners)
                size = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
                if size <= 1e-6:  # Folded over: it lies behind.
                    continue
                l, t = np.floor(np.minimum(np.minimum(a, b), c)).astype(int)
                r, d = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1
                gy, gx = np.mgrid[t:d, l:r]
                u = ((gx - a[0]) * (c[1] - a[1]) - (gy - a[1]) * (c[0] - a[0])) / size
                v = ((b[0] - a[0]) * (gy - a[1]) - (b[1] - a[1]) * (gx - a[0])) / size
                inside = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)
                p, q, s = (net[corner] for corner in corners)
                place = p + u[..., None] * (q - p) + v[..., None] * (s - p)
                # Where the net folds, the empty border around the part must not wipe out its paint.
                x, y = (np.clip(np.rint(place[..., k]).astype(int), 0, alpha.shape[1 - k] - 1) for k in (0, 1))
                inside &= (alpha[y, x] > 0.5) | (source[t:d, l:r, 0] == -99)
                source[t:d, l:r][inside] = place[inside]
    where = [source[..., 1], source[..., 0]]
    pixels = np.dstack([ndimage.map_coordinates(layer.pixels[..., i], where, order=1) for i in range(4)])
    return pixels, left, top


def paint(layers: list[Layer], pose: Pose, margin: int = 400, faces: dict[Face, Layer] | None = None) -> np.ndarray:
    """The whole fox in this pose, in the size of the painting with a margin around it. Colours are multiplied with alpha."""
    rows, columns = layers[0].pixels.shape[:2]
    whole = np.zeros((rows + 2 * margin, columns + 2 * margin, 4), dtype=np.float32)
    for layer in layers:
        if layer.name == "head" and faces:
            layer = faces[pose.face]
        pixels, left, top = _bent(layer, pose, margin)
        bottom, right = top + pixels.shape[0], left + pixels.shape[1]
        if left < 0 or top < 0 or right > whole.shape[1] or bottom > whole.shape[0]:
            raise ValueError(f"The part {layer.name!r} leaves the picture. Does the movement carry the fox away?")
        whole[top:bottom, left:right] = over(pixels, whole[top:bottom, left:right])
    return whole
