"""Other faces for the painted fox: closed eyes, and an open mouth. Painted like the hidden places in layers.py.

The painting has only one face. The lid is the orange beside the eye, washed over it, with a line of the same
ink. For the mouth, the lower jaw is cut out along the painted line of the mouth and turned down; behind it, we
paint the mouth and the tongue.
"""

import math
from functools import cache

import numpy as np
from scipy import ndimage

from layers import Layer, Painting, area, over
from puppet import JOINTS, Face, Joint, Pose, _bent, carry

# The whole eye with its outline, and the line of the lashes when it is closed, happy or half closed.
EYE = [(962, 470), (964, 446), (974, 428), (990, 415), (1010, 412), (1028, 420), (1041, 438), (1047, 462), (1045, 488), (1036, 505), (1018, 517),
       (996, 517), (976, 503), (965, 488)]
LASHES = {
    "closed": [(963, 474), (975, 490), (995, 501), (1018, 502), (1036, 492), (1047, 476)],
    "happy": [(963, 488), (974, 467), (991, 453), (1009, 451), (1028, 461), (1043, 482)],
    "half": [(962, 476), (980, 463), (1008, 458), (1032, 464), (1048, 480)],
}
# Where the jaw turns, and the painted line of the mouth from its corner to the tip.
HINGE = (1012, 560)
LIPS = [(1050, 538), (1066, 536), (1080, 543), (1096, 550), (1116, 553), (1136, 550), (1150, 545)]
JAW = [(1020, 560), *LIPS, (1168, 540), (1165, 575), (1100, 610), (1030, 632), (1000, 640), (985, 610)]


def _colour(rgb: tuple[float, float, float], where: np.ndarray, painting: Painting) -> np.ndarray:
    paint = np.clip(np.array(rgb) * (1 + 1.4 * (painting.grain[..., None] - 1)), 0, 1)
    return np.concatenate([paint * where[..., None], where[..., None]], axis=2)


def _ink(points: list, painting: Painting, seed: int, thin: float = 1) -> np.ndarray:
    line = painting.line(points, seed)[..., None] * thin
    return np.concatenate([np.clip(painting.ink, 0, 1) * line, line], axis=2)


# The jaw bends near its hinge instead of breaking off, so the outline of the throat stays whole.
JOINTS["jaw"] = [Joint("Jaw", HINGE, (1, 0.2), -12, 58)]


def _turned(points: list, degrees: float) -> list:
    pose = Pose((0, 0), 0, {"Jaw": math.radians(degrees)})
    return [tuple(point) for point in carry(np.array(points, dtype=float), "jaw", pose)]


# Where the colours of the lid and the cheek are taken from: around the eye, and behind the mouth.
_NEAR = {
    "orange": [(900, 400), (955, 330), (1060, 360), (1070, 440), (1050, 470), (960, 510), (905, 500)],
    "cream": [(940, 540), (1080, 500), (1090, 600), (940, 640)],
}


@cache
def _wash(painting: Painting, colour: str) -> np.ndarray:
    near = area(_NEAR[colour], painting.size)
    return painting.wash(colour, near * (1 - area(EYE, painting.size)))


def _eyes(head: np.ndarray, kind: str, painting: Painting) -> np.ndarray:
    region = area(EYE, painting.size)
    lid = region
    if kind == "half":
        lid = region * area([(940, 400), (1070, 400), (1070, 480), *reversed(LASHES["half"]), (940, 476)], painting.size)
    soft = ndimage.gaussian_filter(lid, 1.2)[..., None]
    head = over(np.concatenate([_wash(painting, "orange") * soft, soft], axis=2), head)
    line = LASHES[kind]
    head = over(_ink(line, painting, seed=901), head)
    if kind == "closed":
        # Two short lashes at the outer end.
        head = over(_ink([(966, 480), (956, 487)], painting, seed=902), head)
    return head


def _mouth(head: np.ndarray, degrees: float, painting: Painting) -> np.ndarray:
    lower = area(JAW, painting.size)[..., None]
    upper = head * (1 - lower)
    jaw = np.zeros_like(head)
    pixels, left, top = _bent(Layer("jaw", head * lower), Pose((0, 0), 0, {"Jaw": math.radians(degrees)}), 0)
    jaw[top : top + pixels.shape[0], left : left + pixels.shape[1]] = pixels

    below = _turned(LIPS, degrees)
    middle = _turned([(1140, 548)], degrees / 2)[0]
    corner = (LIPS[0][0] - 4, LIPS[0][1] + 2)
    inside = area([corner, *LIPS[1:], middle, *reversed(below[1:])], painting.size)
    result = _colour((0.42, 0.13, 0.12), inside, painting)
    # The tongue lies on the jaw.
    tongue = _turned([(1062, 552), (1078, 541), (1100, 536), (1122, 537), (1138, 545), (1140, 556), (1070, 566)], degrees * 0.93)
    share = area(tongue, painting.size) * inside
    result = over(_colour((0.91, 0.52, 0.48), ndimage.gaussian_filter(share, 0.8), painting), result)
    # The cheek goes on behind the corner of the mouth, where the jaw has turned away.
    gap = area([(1008, 566), (1030, 545), corner, below[1], below[0], _turned([(1030, 575)], degrees)[0]], painting.size)[..., None]
    cheek = np.concatenate([_wash(painting, "cream") * gap, gap], axis=2)
    result = over(jaw, over(result, cheek))
    result = over(_ink(below, painting, seed=911), result)
    result = over(upper, result)
    return over(_ink([corner, *LIPS[1:], (1162, 532)], painting, seed=912), result)


def paint_face(head: Layer, face: Face, painting: Painting) -> Layer:
    pixels = head.pixels
    if face.eyes != "open":
        pixels = _eyes(pixels, face.eyes, painting)
    if face.mouth:
        pixels = _mouth(pixels, face.mouth, painting)
    return Layer(head.name, pixels)
