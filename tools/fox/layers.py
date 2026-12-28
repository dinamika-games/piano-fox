"""Cut the painted fox (fox.png) into the parts which move on their own, and paint what lay hidden behind others.

All places are pixels of fox.png, 1254 x 1254. "Near" is the side of the fox towards us, its right one.
Put together again without moving anything, the parts give the painting itself.
"""

from dataclasses import dataclass, field
from functools import cached_property
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

from clean import clean

Points = list[tuple[float, float]]

PAINTING = Path(__file__).parents[2] / "dev" / "fox.png"


@dataclass(frozen=True)
class Fill:
    """A hidden place, painted in the colour ("orange", ...) which the part has nearest to it."""

    colour: str
    area: Points


@dataclass(frozen=True)
class Cut:
    """How a part is cut out of the painting."""

    outline: Points
    # Colours which belong to the neighbours: cut away up to the ink.
    trim: tuple[str, ...] = ()
    # Where the part ends softly, as it goes over into another one: it lasts inside of this area.
    fade: Points | None = None
    # Painted anew, below what is cut out: first the colours, then lines in ink.
    fills: tuple[Fill, ...] = ()
    lines: tuple[Points, ...] = ()
    # Parts which lie on this one and hide it.
    below: tuple[str, ...] = ()


# From the back to the front.
CUTS: dict[str, Cut] = {
    "scarf-far": Cut(
        # The loop behind the neck, and the far end of the scarf.
        [(981, 644), (1012, 655), (1012, 735), (974, 747), (1022, 800), (1022, 892), (990, 892), (932, 861),
         (937, 845), (944, 817), (950, 812), (950, 785), (946, 764), (968, 756), (984, 735), (986, 700), (975, 676)],
        fills=(
            Fill("white", [(950, 685), (990, 690), (985, 750), (960, 790), (915, 780), (925, 740)]),
            Fill("blue", [(958, 790), (946, 781), (905, 772), (900, 846), (936, 858), (960, 850)]),
        ),
        lines=([(938, 857), (900, 845)],),
    ),
    "ear-far": Cut(
        [(853, 262), (880, 170), (950, 75), (990, 80), (1036, 180), (1040, 278), (1020, 278), (993, 284),
         (1008, 258), (1003, 254), (975, 262), (950, 273), (920, 291), (896, 311), (882, 290), (866, 264)],
        fills=(
            Fill("orange", [(860, 262), (885, 235), (948, 235), (946, 290), (955, 350), (900, 350)]),
            Fill("cream", [(945, 235), (1024, 250), (1027, 282), (1008, 300), (1005, 350), (955, 350)]),
        ),
        lines=([(945, 270), (947, 300), (955, 350)],),
    ),
    "front-far": Cut(
        [(802, 932), (832, 924), (850, 915), (855, 924), (872, 912), (886, 912), (880, 940), (870, 1000),
         (878, 1042), (925, 1060), (925, 1112), (850, 1112), (810, 1070), (793, 955)],
        fills=(Fill("orange", [(800, 960), (803, 900), (800, 825), (884, 825), (876, 905), (862, 950), (840, 960)]),),
        lines=([(797, 950), (802, 900), (800, 830)], [(872, 912), (880, 870), (884, 830)]),
    ),
    "hind-far": Cut(
        [(499, 947), (522, 937), (543, 925), (568, 906), (600, 911), (632, 914), (640, 918), (630, 945), (562, 988),
         (566, 1040), (618, 1060), (618, 1112), (540, 1112), (505, 1082), (476, 980)],
        fills=(Fill("orange", [(500, 950), (497, 900), (515, 835), (642, 835), (645, 880), (625, 918), (570, 960)]),),
        lines=([(628, 913), (645, 880), (643, 835)], [(502, 943), (498, 900), (515, 840)]),
    ),
    "tail": Cut(
        [(0, 330), (500, 330), (512, 640), (482, 650), (457, 698), (455, 708), (462, 720), (492, 712), (482, 726),
         (442, 766), (430, 765), (416, 782), (402, 806), (396, 830), (402, 838), (400, 852), (380, 875), (300, 905), (0, 905)],
        fills=(Fill("orange", [(440, 716), (455, 706), (500, 712), (540, 740), (530, 800), (450, 832), (396, 842), (390, 800)]),),
        lines=([(398, 842), (450, 830), (525, 800)], [(453, 709), (490, 714), (535, 735)]),
    ),
    "body": Cut(
        [(462, 722), (453, 713), (470, 685), (500, 660), (560, 648), (640, 652), (700, 664), (750, 655), (758, 600),
         (985, 600), (975, 640), (958, 680), (945, 764), (948, 785), (947, 812), (941, 818), (938, 843), (927, 861), (917, 857), (900, 890),
         (890, 890), (888, 885), (872, 899), (853, 912), (848, 904), (830, 913), (806, 922), (690, 915), (640, 913),
         (600, 906), (560, 902), (380, 900), (385, 850), (400, 834), (402, 818), (408, 800), (418, 782), (431, 764), (446, 760)],
        fills=(
            Fill("orange", [(462, 712), (440, 766), (418, 795), (406, 835), (405, 870), (425, 898), (480, 912), (560, 904),
                            (790, 890), (840, 866), (930, 760), (930, 640), (775, 600), (765, 640), (745, 670), (640, 672), (540, 668)]),
            Fill("cream", [(478, 914), (505, 892), (512, 896), (535, 874), (545, 879), (570, 858), (580, 862), (606, 846),
                           (700, 842), (712, 862), (724, 868), (742, 864), (762, 874), (786, 866), (806, 872), (842, 800), (900, 740),
                           (912, 690), (880, 640), (880, 600), (975, 600), (965, 670), (938, 760), (930, 850),
                           (800, 922), (740, 912), (640, 909), (570, 904)]),
        ),
        lines=(
            [(438, 765), (418, 795), (406, 835), (405, 870), (425, 898), (480, 914), (570, 903)],
            [(636, 909), (690, 912), (740, 914), (808, 921)],
            [(745, 668), (765, 640), (775, 600)],
            [(968, 660), (948, 710), (938, 770)],
        ),
        below=("hind-near", "front-near", "scarf-end", "scarf", "head"),
    ),
    "hind-near": Cut(
        [(648, 797), (632, 814), (616, 838), (600, 864), (585, 884), (566, 902), (541, 922), (520, 934), (499, 945), (460, 975), (430, 1005),
         (410, 1045), (420, 1070), (430, 1130), (290, 1130), (290, 900), (382, 880), (386, 850), (400, 834), (402, 818), (408, 800), (418, 782),
         (431, 764), (446, 755), (560, 780)],
        trim=("cream",),
        fade=[(200, 805), (560, 805), (640, 818), (720, 830), (720, 1200), (200, 1200)],
    ),
    "front-near": Cut(
        [(703, 780), (703, 848), (694, 872), (692, 890), (672, 915), (674, 940), (684, 957), (697, 960), (706, 1060), (712, 1130), (815, 1130), (815, 1082), (802, 1062),
         (780, 1056), (781, 1000), (795, 942), (806, 921), (813, 890), (828, 869), (796, 844), (752, 806), (735, 790)],
        trim=("cream", "blue", "white"),
        fade=[(600, 838), (900, 838), (900, 1200), (600, 1200)],
    ),
    "head": Cut(
        [(630, 130), (735, 135), (800, 185), (858, 254), (882, 288), (896, 312), (920, 292), (950, 274), (975, 263),
         (1003, 255), (1009, 258), (994, 284), (1020, 279), (1034, 279), (1080, 290), (1070, 345), (1210, 430), (1210, 560),
         (1000, 645), (980, 650), (968, 670), (926, 673), (870, 650), (800, 624), (772, 615), (630, 610)],
        fills=(
            Fill("orange", [(772, 608), (885, 650), (890, 660), (850, 750), (800, 725), (770, 670)]),
            Fill("cream", [(868, 645), (930, 670), (966, 670), (945, 740), (900, 760), (848, 750), (884, 660)]),
        ),
        lines=([(968, 665), (945, 740)], [(768, 618), (771, 660), (790, 715)]),
    ),
    "scarf-end": Cut(
        [(918, 738), (838, 735), (800, 742), (722, 772), (724, 788), (822, 866), (842, 864), (913, 754)],
        trim=("orange", "cream"),
        fills=(Fill("white", [(845, 736), (850, 700), (940, 700), (916, 750)]),),
    ),
    "scarf": Cut(
        [(736, 670), (754, 624), (766, 619), (800, 624), (860, 648), (928, 677), (945, 674), (962, 676), (976, 685), (984, 700), (983, 722),
         (977, 742), (966, 755), (945, 763), (924, 760), (914, 748), (916, 738), (850, 738), (790, 726), (740, 690)],
        trim=("orange", "cream"),
    ),
}


def area(points: Points, size: tuple[int, int], smooth: int = 4) -> np.ndarray:
    """1 inside, 0 outside, with a smooth edge."""
    whole = np.zeros(size)
    left, top = (max(int(min(p[i] for p in points)) - 1, 0) for i in (0, 1))
    right, bottom = (min(int(max(p[i] for p in points)) + 2, size[1 - i]) for i in (0, 1))
    picture = Image.new("L", ((right - left) * smooth, (bottom - top) * smooth))
    ImageDraw.Draw(picture).polygon([((x - left + 0.5) * smooth, (y - top + 0.5) * smooth) for x, y in points], fill=255)
    whole[top:bottom, left:right] = np.asarray(picture.reduce(smooth), dtype=float) / 255
    return whole


def curve(points: Points, step: float = 1.0) -> np.ndarray:
    """A round line through the points (Catmull-Rom), one point per pixel."""
    ends = np.array([points[0], *points, points[-1]], dtype=float)
    pieces = []
    for a, b, c, d in zip(ends, ends[1:], ends[2:], ends[3:], strict=False):
        t = np.linspace(0, 1, max(2, int(np.hypot(*(c - b)) / step)), endpoint=False)[:, None]
        pieces.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3))
    return np.concatenate([*pieces, ends[-1:]])


class Painting:
    """The colours, the grain and the ink of fox.png."""

    def __init__(self, path: Path = PAINTING) -> None:
        picture = clean(np.asarray(Image.open(path).convert("RGBA"))).astype(float) / 255
        self.colour, self.alpha = picture[..., :3], picture[..., 3]
        self.size = self.alpha.shape

    @cached_property
    def kinds(self) -> dict[str, np.ndarray]:
        r, g, b = (ndimage.gaussian_filter(self.colour[..., i], 1) for i in range(3))
        inside = self.alpha > 0.9
        return {
            "orange": inside & (r > 0.72) & (g < 0.68 * r) & (b < 0.45 * r),
            "cream": inside & (r > 0.8) & (g > 0.72 * r) & (b < 0.86 * r),
            "white": inside & (r > 0.72) & (b >= 0.86 * r),
            "blue": inside & (b > 0.45) & (b > 1.6 * r),
        }

    @cached_property
    def grain(self) -> np.ndarray:
        """How the paper makes the paint lighter and darker: from the flank, continued as in a mirror."""
        patch = self.colour[700:800, 520:690]
        light = patch.mean(axis=2)
        light = light / ndimage.gaussian_filter(light, 12, mode="reflect")
        tile = np.block([[light, light[:, ::-1]], [light[::-1], light[::-1, ::-1]]])
        rows, columns = self.size
        return np.tile(tile, (rows // tile.shape[0] + 1, columns // tile.shape[1] + 1))[:rows, :columns]

    def wash(self, colour: str, near: np.ndarray) -> np.ndarray:
        """The colour, as it is in the places `near`, spread softly over the whole picture, with grain."""
        known = ndimage.binary_erosion(self.kinds[colour] & (near > 0.5), iterations=3)
        # NOTE: It is soft, so a quarter of the size is enough, and much faster.
        small = tuple(np.ceil(np.array(self.size) / 4).astype(int))
        colours = np.zeros((*small, 4))
        for index in range(4):
            plane = known.astype(float) if index == 3 else self.colour[..., index] * known
            colours[..., index] = np.asarray(Image.fromarray(plane.astype(np.float32)).resize(small[::-1], Image.Resampling.BOX))
        result, weight = np.zeros((*small, 3)), np.zeros((*small, 1))
        for sigma in (1.5, 3, 6, 12, 25, 50):
            spread = ndimage.gaussian_filter(colours, (sigma, sigma, 0), truncate=3)
            share = spread[..., 3:]
            # The finer the spread, the more it counts, where it reaches at all.
            strength = np.clip(share / 0.1, 0, 1) * (1 - weight)
            result += spread[..., :3] / np.maximum(share, 1e-9) * strength
            weight += strength
        result /= np.maximum(weight, 1e-9)
        soft = [
            np.asarray(Image.fromarray(result[..., i].astype(np.float32)).resize(self.size[::-1], Image.Resampling.BICUBIC))
            for i in range(3)
        ]
        return np.clip(np.dstack(soft) * self.grain[..., None], 0, 1)

    @cached_property
    def ink(self) -> np.ndarray:
        """The colour of the outline, which is not quite even."""
        return np.array([0.36, 0.19, 0.10]) * (1 + 2.5 * (self.grain[..., None] - 1))

    def line(self, points: Points, seed: int) -> np.ndarray:
        """How much ink a line leaves where: of uneven width, and dry at the edges, as the painted ones."""
        random = np.random.default_rng(seed)
        path = curve(points)
        wide = ndimage.gaussian_filter1d(random.normal(size=len(path) + 200), 14)[100:-100]
        rough = ndimage.gaussian_filter1d(random.normal(size=len(path) + 200), 1.5)[100:-100]
        width = np.clip(3.4 + 0.7 * wide / 0.14 * 0.6 + 0.35 * rough / 0.43, 2, 5)
        cover = np.zeros(self.size)
        for (x, y), w in zip(path, width, strict=True):
            left, top = max(int(x) - 7, 0), max(int(y) - 7, 0)
            patch = cover[top : top + 15, left : left + 15]
            ys, xs = np.mgrid[top : top + patch.shape[0], left : left + patch.shape[1]]
            np.maximum(patch, np.clip(w + 0.5 - np.hypot(xs - x, ys - y), 0, 1), out=patch)
        return cover


@dataclass
class Layer:
    """One part in its place, as the painting has it. The colours are multiplied with alpha."""

    name: str
    pixels: np.ndarray = field(repr=False)  # rows x columns x RGBA


def over(top: np.ndarray, bottom: np.ndarray) -> np.ndarray:
    """Both with colours multiplied with alpha."""
    return top + bottom * (1 - top[..., 3:])


def cut(painting: Painting) -> list[Layer]:
    """The parts of the fox, from the back to the front."""
    shares: dict[str, np.ndarray] = {}
    for name, how in CUTS.items():
        share = area(how.outline, painting.size) * painting.alpha
        if how.trim:
            foreign = np.any([painting.kinds[kind] for kind in how.trim], axis=0)
            foreign = ndimage.binary_dilation(foreign, iterations=1)
            outside = area(how.outline, painting.size) < 0.5
            # Only from the edge inwards: inside, the same colour may be the part's own.
            eaten = ndimage.binary_dilation(outside, iterations=22, mask=foreign | outside)
            share = share * (1 - ndimage.gaussian_filter(eaten.astype(float), 0.7))
        if how.fade:
            share = share * ndimage.gaussian_filter(area(how.fade, painting.size), 9)
        shares[name] = share

    layers = []
    for index, (name, how) in enumerate(CUTS.items()):
        share = shares[name]
        for other in how.below:
            share = share * (1 - ndimage.binary_dilation(ndimage.binary_fill_holes(shares[other] > 0.97), iterations=5))
        own = np.dstack([painting.colour * share[..., None], share])
        under = np.zeros((*painting.size, 4))
        for fill in how.fills:
            inside = area(fill.area, painting.size)[..., None]
            wash = painting.wash(fill.colour, share)
            under = over(np.concatenate([wash * inside, inside], axis=2), under)
        for number, points in enumerate(how.lines):
            ink = painting.line(points, seed=100 * index + number)[..., None]
            under = over(np.concatenate([np.clip(painting.ink, 0, 1) * ink, ink], axis=2), under)
        pixels = over(own, under)
        # Crumbs of the neighbours, which nobody sees before the part moves away from them.
        islands, count = ndimage.label(pixels[..., 3] > 0.02)
        sizes = ndimage.sum_labels(np.ones_like(share), islands, range(1, count + 1))
        for number in np.nonzero(sizes < 150)[0] + 1:
            pixels[islands == number] = 0
        layers.append(Layer(name, pixels))
    return layers


def assemble(layers: list[Layer]) -> np.ndarray:
    whole = np.zeros_like(layers[0].pixels)
    for layer in layers:
        whole = over(layer.pixels, whole)
    return whole
