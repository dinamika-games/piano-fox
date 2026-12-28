"""How dogs gallop, as measured. The run of the fox is made from these numbers, see movements.py.

Read from the figures of Catavitello, Ivanenko and Lacquaniti (2015), "Planar covariation of hindlimb and forelimb
elevation angles during terrestrial and aquatic locomotion of dogs", PLoS ONE 10(7): e0133936, CC BY 4.0.
Six retrievers of 30 to 40 kg were filmed from the side at 60 pictures a second, and galloped at almost 10 m/s.

What is ours: we traced the mean curves in their Fig. 4A (gallop) by computer, smoothed them with four harmonics, and
took 20 points of each. That figure tells how much each angle changes, but not from where; so we took the middle
of each range from the stick figure of one dog in Fig. 3A, which is good to several degrees only.
"""

import numpy as np

# How far a part of the leg points ahead of straight down, in degrees, at 0, 5, ... 95% of the stride of this leg.
# The stride begins when the paw is farthest ahead. The hind leg is the leading one.
ANGLES = {
    "thigh": [22, 14, 5, -4, -11, -15, -17, -16, -12, -5, 3, 11, 18, 23, 28, 33, 37, 38, 35, 29],
    "shank": [-13, -27, -39, -46, -50, -52, -53, -56, -60, -64, -66, -65, -59, -51, -41, -29, -14, -1, 4, 0],
    "foot": [41, 37, 27, 12, -4, -18, -27, -32, -32, -28, -19, -8, 3, 14, 26, 37, 44, 46, 44, 43],
    "scapula": [21, 10, 2, -2, -3, -1, 3, 8, 15, 22, 27, 31, 35, 38, 41, 43, 43, 42, 38, 31],
    "upper arm": [-9, -29, -44, -52, -55, -55, -53, -49, -44, -39, -32, -24, -13, -2, 7, 14, 20, 24, 21, 9],
    "lower arm": [17, 1, -10, -16, -18, -16, -7, 7, 21, 33, 45, 56, 66, 71, 72, 71, 69, 63, 53, 36],
    "hand": [73, 68, 51, 21, -12, -38, -51, -53, -45, -32, -14, 7, 29, 51, 70, 81, 83, 79, 73, 72],
}
# From the hip or the top of the shoulder blade downwards; how long each part is in the stick figure, compared with the others.
CHAINS = {
    "hind": (("thigh", 340), ("shank", 272), ("foot", 172)),
    "front": (("scapula", 225), ("upper arm", 225), ("lower arm", 285), ("hand", 190)),
}
# When the stride of each leg begins, as a share of the stride of the trailing hind leg: Fig. 3B. "Same" is the side
# of the trailing hind leg. So the paws land hind, hind, front, front, going round: a rotary gallop.
LAGS = {"hind-trailing": 0.0, "hind-leading": 0.30, "front-trailing": 0.39, "front-leading": 0.55}
# How much of its stride each paw goes backwards, as when it is on the ground: Fig. 1E.
DUTIES = {"hind-trailing": 0.265, "hind-leading": 0.245, "front-trailing": 0.205, "front-leading": 0.28}
# Seconds for one stride: Fig. 1D.
STRIDE = 0.39


def angle(part: str, phase: float) -> float:
    """At any time of the stride, from 0 to 1."""
    values = ANGLES[part]
    return float(np.interp(phase % 1 * len(values), range(len(values) + 1), [*values, values[0]]))


def paw(chain: str, phase: float) -> tuple[float, float]:
    """Where the end of the leg is: ahead of the hip or shoulder, and below it, if the leg were 1 long when stretched."""
    parts = CHAINS[chain]
    whole = sum(length for _, length in parts)
    turns = [(np.radians(angle(part, phase)), length / whole) for part, length in parts]
    return float(sum(np.sin(a) * length for a, length in turns)), float(sum(np.cos(a) * length for a, length in turns))
