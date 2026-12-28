"""The movements of the fox, as poses of the painted puppet. What they follow, and what we made up, is in docs/FOX.md.

Lengths are pixels of fox.png, whose fox is 1030 high; angles are degrees, positive clockwise as seen by us: a positive
turn of the body, neck or head puts the nose down, a positive one of the tail lifts it, one of the hips stretches the
back, and a positive tilt of a paw lifts its heel. Time goes from 0 to 1 through the movement.
"""

import math
from collections.abc import Callable
from dataclasses import dataclass, field

import numpy as np
from scipy.interpolate import PchipInterpolator

import gallop
from puppet import LEGS, REST, SPINE, Face, Pose, Step, _root, pose_with, reach

# For the parts which trail behind, we need seconds: those at 80 beats a minute.
SECONDS_PER_BEAT = 0.75

Key = tuple[float, float]


@dataclass(frozen=True)
class Movement:
    poses: list[Pose]
    beats: float
    loop: bool = False
    # Which picture is shown when; without it, all of them one after the other.
    order: list[int] | None = None
    # How long each of the shown pictures lasts, compared with the others.
    durations: list[float] | None = None
    # The shown picture for people who asked for less motion.
    still: int = 0
    # With which of the shown pictures something begins.
    moments: dict[str, int] = field(default_factory=dict)
    # How far the ground goes by in one round, in heights of the fox, so that the paws do not slide.
    travel: float = 0


def trailing(drive: Callable[[float], float], times: np.ndarray, seconds: float, hertz: float, damping: float, loop: bool) -> np.ndarray:
    """What hangs on the fox by a spring, and follows the drive a little late: its place at these times."""
    steps = 400
    rounds = 6 if loop else 1
    dt = seconds / steps
    w = math.tau * hertz
    driven = np.array([drive(i / steps) for i in range(steps + 1)])
    at, speed = driven[0], 0.0
    way = np.zeros(steps + 1)
    for _ in range(rounds):
        for i in range(steps + 1):
            way[i] = at
            # Four small steps, so that a stiff spring stays calm.
            for _ in range(4):
                speed += (w * w * (driven[i] - at) - 2 * damping * w * speed) * dt / 4
                at += speed * dt / 4
    return np.interp(times, np.linspace(0, 1, steps + 1), way)


def track(keys: list[Key]) -> Callable[[float], float]:
    """Smoothly through the keys, never beyond them; still before the first and after the last."""
    if len(keys) == 1:
        return lambda t: keys[0][1]
    times, values = zip(*keys, strict=True)
    smooth = PchipInterpolator(times, values)
    return lambda t: float(smooth(min(max(t, times[0]), times[-1])))


@dataclass
class Script:
    """One movement which is not repeated: keys for whatever moves. What is not named stays as painted."""

    beats: float
    times: list[float]
    keys: dict[str, list[Key]]
    # From when to when a paw is in the air; else it stands, and may not slide.
    air: dict[str, list[tuple[float, float]]] = field(default_factory=dict)
    faces: list[tuple[float, str]] = field(default_factory=lambda: [(0.0, "open")])
    # How lively the ears, the scarf and the tail follow.
    loose: float = 1

    def poses(self) -> list[Pose]:
        tracks = {name: track(keys) for name, keys in self.keys.items()}

        def value(name: str, t: float) -> float:
            return tracks[name](t) if name in tracks else 0.0

        times = np.array(self.times)
        seconds = self.beats * SECONDS_PER_BEAT

        def nod(t: float) -> float:
            return value("pitch", t) + value("neck", t) + value("head", t) - 0.09 * value("y", t)

        def rump(t: float) -> float:
            return value("pitch", t) + value("spine", t) - 0.05 * value("y", t)

        # At the beginning and at the end, they hang as painted.
        calm = np.clip(np.minimum(times / 0.08, (1 - times) / 0.12), 0, 1)
        ears = (trailing(nod, times, seconds, 3.2, 0.35, False) - [nod(t) for t in times]) * calm * self.loose
        scarf = (trailing(nod, times, seconds, 1.7, 0.3, False) - [nod(t) for t in times]) * calm * self.loose
        tail = (trailing(rump, times, seconds, 1.6, 0.4, False) - [rump(t) for t in times]) * calm * self.loose
        poses = []
        for i, t in enumerate(times):
            t = float(t)
            steps, planted = {}, set()
            for leg in LEGS:
                pair = leg.split("-")[0]
                named = {part: value(f"{pair} {part}", t) + value(f"{leg} {part}", t) for part in ("x", "up", "tilt")}
                steps[leg] = Step(named["x"], named["up"], math.radians(named["tilt"]))
                if not any(a < t < b for name in (leg, pair) for a, b in self.air.get(name, [])):
                    planted.add(leg)
                    if abs(named["up"]) > 0.5:
                        raise ValueError(f"At {t}, {leg} is said to stand, but it is {named['up']:.0f} up.")
            turns = {
                "Spine": value("spine", t),
                "Neck": value("neck", t),
                "Head": value("head", t),
                "Ear.R": value("ears", t) + 0.7 * ears[i],
                "Ear.L": value("ears", t) + 0.55 * ears[i],
                "Scarf": value("scarf", t) + float(np.clip(0.8 * scarf[i], -30, 30)),
                "Tail.01": value("tail", t) * 1.3 + 0.4 * tail[i],
                # NOTE: More would fold the painted tail, which is thick.
                "Tail.02": min(value("tail", t) * 0.1 + 0.3 * tail[i] + value("wag", t) * 0.5, 10),
                "Tail.03": min(value("wag", t) + 0.25 * tail[i], 14),
                "Tail.04": min(value("wag", t) + 0.25 * tail[i], 14),
            }
            eyes = [kind for since, kind in self.faces if since <= t + 1e-9][-1]
            # Steps of 6 degrees, as each opening is painted on its own.
            face = Face(eyes, 6 * round(value("mouth", t) / 6))
            poses.append(
                pose_with(steps, (value("x", t), -value("y", t)), math.radians(value("pitch", t)), {bone: math.radians(a) for bone, a in turns.items()}, value("breath", t), face, planted)
            )
        # NOTE: Exactly as painted, so that it follows the standing fox without a jump.
        return [REST if t in (0.0, 1.0) else pose for t, pose in zip(self.times, poses, strict=True)]


def even(count: int) -> list[float]:
    return [i / (count - 1) for i in range(count)]


# --- Standing ---


def breathe() -> Movement:
    """Two breaths in 8 beats, and the eyes blink once."""
    unique = 10

    def drawn(phase: float) -> float:
        # In for two fifths, out for three fifths, with a short rest at the end.
        return 0.5 - 0.5 * math.cos(math.pi * phase / 0.4) if phase < 0.4 else 0.5 + 0.5 * math.cos(math.pi * min((phase - 0.4) / 0.5, 1))

    times = np.arange(unique) / unique
    seconds = 4 * SECONDS_PER_BEAT
    late = trailing(drawn, times, seconds, 0.7, 0.8, True)
    poses = []
    for i, t in enumerate(times):
        full = drawn(float(t))
        turns = {"Neck": -1.6 * full, "Head": 0.8 * full, "Ear.R": -2.0 * late[i], "Ear.L": -1.6 * late[i], "Tail.01": 1.5 * late[i],
                 "Tail.02": 1.5 * late[i], "Tail.03": 2.5 * late[i], "Tail.04": 3 * late[i], "Scarf": 2.5 * full}
        poses.append(pose_with({leg: Step() for leg in LEGS}, (0, -2.5 * full), 0, {b: math.radians(a) for b, a in turns.items()}, 11 * full, Face(), set()))
    poses[0] = REST
    # A blink, while the chest goes down.
    at = 7
    blink = [Pose(poses[at].move, poses[at].turn, poses[at].turns, poses[at].breath, Face(eyes)) for eyes in ("half", "closed")]
    order = [*range(unique), *range(at), unique, unique + 1, unique, at, at + 1, at + 2]
    # The blink takes about a fifth of a second out of the time of the picture where it happens.
    durations = [1.0] * unique + [1.0] * at + [0.2, 0.35, 0.2, 0.25, 1.0, 1.0]
    return Movement([*poses, *blink], beats=8, loop=True, order=order, durations=durations)


# --- The run ---

# How far the fox gets with one stride. Its short legs cannot reach farther while a paw is on the ground.
STRIDE = 800.0
RUN_LEGS = {"hind-near": "hind-trailing", "hind-far": "hind-leading", "front-far": "front-trailing", "front-near": "front-leading"}
# The round begins when the first of the forepaws touches down, so that it can follow a jump.
BEGIN = gallop.LAGS["front-trailing"]


def _running(leg: str, phase: float) -> tuple[Step, bool]:
    """The paw at this phase of its own stride, seen from its place in the painting; and whether it stands."""
    chain = leg.split("-")[0]
    duty = gallop.DUTIES[RUN_LEGS[leg]]
    way = duty * STRIDE
    # On the ground, the paw goes back with the ground. The middle of its way lies as in the dogs, seen from the hip.
    size = reach(LEGS[leg])
    ahead, behind = gallop.paw(chain, 0)[0], gallop.paw(chain, duty)[0]
    middle = LEGS[leg].hip[0] + (ahead + behind) / 2 * size * 0.6 - LEGS[leg].ankle[0]
    start, end = middle + way / 2, middle - way / 2
    if chain == "hind":
        start, end = start + 20, end + 20
    # The heel comes up as the lowest part of the leg turns in the dogs; ours has shorter paws.
    part, much = ("foot", 0.55) if chain == "hind" else ("hand", 0.5)
    tilt = much * (gallop.angle(part, 0) - gallop.angle(part, phase))
    if phase < duty:
        share = phase / duty
        rolling = float(np.clip((share - 0.45) / 0.55, 0, 1))
        return Step(start - share * way, 0, math.radians(max(tilt, 0) * rolling)), True
    x0, x1 = behind, gallop.paw(chain, 1)[0]
    x, y = gallop.paw(chain, phase)
    share = (phase - duty) / (1 - duty)
    ground = gallop.paw(chain, duty)[1] * (1 - share) + gallop.paw(chain, 1)[1] * share
    # The dogs lift the paws by up to a third of the leg. Off the ground at both ends of the way, on every picture.
    up = max((ground - y) * size, 0) * 1.0 + 26 * math.sin(math.pi * share) ** 0.7
    return Step(end + (x - x0) * (start - end) / (x1 - x0), up, math.radians(max(tilt, -8))), False


def run() -> Movement:
    """A rotary gallop, two strides for each beat. One stride is painted, and shown twice."""
    unique = 12
    times = np.arange(unique) / unique

    def wave(t: float, top: float) -> float:
        return math.cos(math.tau * (t - top))

    # Measured is only that the back bends and stretches once in a stride; how much, and the pitch, are ours.
    def pitch(t: float) -> float:
        return 2 + 8 * wave(t, 0.27)

    def spine(t: float) -> float:
        return 1 + 13 * wave(t, 0.06)

    def lift(t: float) -> float:
        return -4 + 26 * wave(t, 0.53)

    seconds = SECONDS_PER_BEAT / 2
    ears = trailing(lambda t: lift(t) * 0.45 - pitch(t), times, seconds, 2.6, 0.4, True)
    scarf = trailing(lambda t: lift(t) * 0.7, times, seconds, 2.0, 0.4, True)
    tail = [trailing(lambda t: spine(t) + pitch(t) + 0.35 * lift(t), times, seconds, hertz, 0.45, True) for hertz in (2.6, 2.0, 1.6)]
    poses = []
    for i, t in enumerate(times):
        t = float(t)
        steps, planted = {}, set()
        for leg, role in RUN_LEGS.items():
            steps[leg], stands = _running(leg, (t + BEGIN - gallop.LAGS[role]) % 1)
            if stands:
                planted.add(leg)
        turns = {"Spine": spine(t), "Neck": 9 - 0.7 * pitch(t), "Head": -6 - 0.3 * pitch(t), "Ear.R": -13 + ears[i], "Ear.L": -10 + 0.8 * ears[i],
                 "Scarf": 26 + scarf[i], "Tail.01": -20 + 0.8 * tail[0][i], "Tail.02": -20 + 1.0 * tail[1][i], "Tail.03": -10 + 1.4 * tail[2][i], "Tail.04": 1.4 * tail[2][i]}
        poses.append(pose_with(steps, (0, -lift(t)), math.radians(pitch(t)), {b: math.radians(a) for b, a in turns.items()}, 0, Face(), planted))
    return Movement(poses, beats=1, loop=True, order=[*range(unique)] * 2, still=1, travel=round(2 * STRIDE / 1030, 3))


# --- The jump ---

TAKE_OFF, LANDING = 0.24, 0.80


def jump() -> Movement:
    """Up from standing, and down on the forepaws. All of it takes one beat; the game may stretch the flight."""
    flight = LANDING - TAKE_OFF

    def fly(share: float) -> float:
        return TAKE_OFF + share * flight

    # A thrown body: a parabola, 300 high for the middle of the fox, seen from where it leaves the ground.
    arc = [(fly(s / 10), 6 + 300 * 4 * (s / 10) * (1 - s / 10)) for s in range(11)]
    script = Script(
        beats=1,
        times=[0, 0.07, 0.13, 0.18, 0.215, *(fly(s) for s in (0, 0.11, 0.24, 0.38, 0.53, 0.68, 0.84)), LANDING, 0.86, 0.93, 1],
        keys={
            "y": [(0, 0), (0.10, -58), (0.14, -58), (0.19, -14), *arc, (0.86, -52), (0.92, -30), (1, 0)],
            "x": [(0, 0), (0.12, -22), (0.21, 40), (TAKE_OFF, 62), (fly(0.35), 20), (LANDING, -36), (0.86, -6), (1, 0)],
            # The dogs left the ground with the back 38 degrees up, were level after 55% of the flight, and landed 37 degrees down.
            "pitch": [(0, 0), (0.09, 4), (0.17, -16), (TAKE_OFF, -30), (fly(0.25), -17), (fly(0.55), 0), (LANDING, 25), (0.86, 14), (0.93, 2), (1, 0)],
            "spine": [(0, 0), (0.12, -12), (TAKE_OFF, 10), (fly(0.3), 8), (fly(0.75), -10), (LANDING, -8), (0.9, -8), (1, 0)],
            "neck": [(0, 0), (0.10, 12), (TAKE_OFF, 10), (fly(0.55), 2), (LANDING, -12), (0.87, 6), (1, 0)],
            "head": [(0, 0), (0.10, -8), (TAKE_OFF, 14), (fly(0.55), 2), (LANDING, -10), (0.87, -6), (1, 0)],
            "tail": [(0, 0), (0.12, 6), (TAKE_OFF, -18), (fly(0.5), -10), (LANDING, 10), (1, 0)],
            "hind x": [(0, 0), (0.21, 0), (TAKE_OFF, 0), (fly(0.16), -80), (fly(0.4), -60), (fly(0.75), 40), (LANDING, 40), (0.86, 18), (0.915, 0), (1, 0)],
            "hind up": [(0, 0), (TAKE_OFF, 0), (fly(0.16), 90), (fly(0.4), 290), (fly(0.62), 315), (fly(0.84), 215), (LANDING, 112), (0.86, 24), (0.915, 0), (1, 0)],
            "hind tilt": [(0, 0), (0.15, 0), (TAKE_OFF, 48), (fly(0.25), 62), (fly(0.6), 40), (LANDING, 10), (0.9, 0), (1, 0)],
            "front x": [(0, 0), (0.15, 0), (0.21, 40), (TAKE_OFF, 70), (fly(0.35), 45), (fly(0.65), 45), (fly(0.88), 24), (LANDING, 0), (1, 0)],
            "front up": [(0, 0), (0.15, 0), (0.18, 40), (TAKE_OFF, 195), (fly(0.25), 360), (fly(0.5), 370), (fly(0.75), 205), (fly(0.92), 60), (LANDING, 0), (1, 0)],
            "front tilt": [(0, 0), (0.15, 0), (TAKE_OFF, 62), (fly(0.4), 66), (fly(0.75), 12), (LANDING, 0), (1, 0)],
            # The legs of a pair leave and reach the ground a little one after the other.
            "front-far x": [(0, 0), (0.15, 0), (TAKE_OFF, -22), (fly(0.8), 20), (LANDING, 0), (1, 0)],
            "hind-far x": [(0, 0), (TAKE_OFF, 0), (fly(0.3), -24), (fly(0.8), 20), (LANDING, 14), (0.915, 0), (1, 0)],
        },
        air={"front": [(0.15, LANDING - 1e-9)], "hind": [(TAKE_OFF + 1e-9, 0.915)]},
        loose=0.8,
    )
    return Movement(script.poses(), beats=1, durations=_durations(script.times), still=9, moments={"takeOff": 5, "landing": 12})


def _durations(times: list[float]) -> list[float]:
    """Each picture is shown until the next one; the last one for as long as the one before it, but within the movement."""
    gaps = np.diff([*times[:-1], 1.0])
    # The very last picture is the standing fox: half of the last gap is its own.
    return [round(float(g), 4) for g in [*gaps[:-1], gaps[-1] / 2, gaps[-1] / 2]]


# --- Oh! ---


def stumble() -> Movement:
    """A forepaw steps into nothing, the fox goes down on its chest with the rump up, looks surprised, and gets up."""
    script = Script(
        beats=2,
        times=[0, 0.05, 0.09, 0.13, 0.17, 0.21, 0.25, 0.30, 0.36, 0.43, 0.50, 0.57, 0.64, 0.70, 0.76, 0.82, 0.88, 0.94, 1],
        keys={
            "x": [(0, 0), (0.09, 14), (0.21, 46), (0.30, 40), (0.6, 36), (0.82, 0), (1, 0)],
            "y": [(0, 0), (0.09, -8), (0.17, -26), (0.25, -70), (0.33, -58), (0.60, -58), (0.76, -16), (0.84, 5), (0.92, 0), (1, 0)],
            "pitch": [(0, 0), (0.09, 6), (0.17, 17), (0.25, 27), (0.31, 21), (0.60, 20), (0.76, 3), (0.84, -3), (0.93, 0), (1, 0)],
            "spine": [(0, 0), (0.17, 4), (0.25, 10), (0.36, 4), (0.60, 4), (0.78, -3), (1, 0)],
            "neck": [(0, 0), (0.09, -4), (0.19, 10), (0.26, 14), (0.33, -4), (0.43, -14), (0.60, -14), (0.76, -2), (1, 0)],
            "head": [(0, 0), (0.09, -8), (0.19, 6), (0.26, 10), (0.33, -4), (0.43, -8), (0.50, -2), (0.60, -8), (0.70, 9), (0.76, -9), (0.82, 7), (0.88, -4), (1, 0)],
            "ears": [(0, 0), (0.17, -8), (0.26, 24), (0.36, -8), (0.45, 0), (0.70, 12), (0.76, -12), (0.82, 10), (0.88, -5), (1, 0)],
            "tail": [(0, 0), (0.17, 14), (0.27, 32), (0.43, 12), (0.60, 14), (0.80, -4), (1, 0)],
            "wag": [(0, 0), (0.25, 5), (0.36, -10), (0.5, 3), (0.8, 0), (1, 0)],
            # The paw goes ahead to step, finds nothing, and is drawn up quickly; then both catch the fox, far ahead.
            "front-near x": [(0, 0), (0.05, 40), (0.09, 82), (0.13, 70), (0.17, 78), (0.21, 128), (0.64, 128), (0.70, 60), (0.76, 0), (1, 0)],
            "front-near up": [(0, 0), (0.05, 46), (0.09, 6), (0.13, 74), (0.17, 66), (0.21, 0), (0.64, 0), (0.70, 26), (0.76, 0), (1, 0)],
            "front-near tilt": [(0, 0), (0.05, 34), (0.09, -8), (0.13, 66), (0.17, 40), (0.21, 0), (0.64, 0), (0.70, 26), (0.76, 0), (1, 0)],
            "front-far x": [(0, 0), (0.13, 0), (0.19, 60), (0.25, 104), (0.70, 104), (0.76, 40), (0.82, 0), (1, 0)],
            "front-far up": [(0, 0), (0.13, 0), (0.19, 42), (0.25, 0), (0.70, 0), (0.76, 26), (0.82, 0), (1, 0)],
            "front-far tilt": [(0, 0), (0.13, 0), (0.19, 30), (0.25, 0), (0.70, 0), (0.76, 24), (0.82, 0), (1, 0)],
            # The hind paws come off the ground for a moment.
            "hind-near x": [(0, 0), (0.17, 0), (0.25, -22), (0.33, 0), (1, 0)],
            "hind-near up": [(0, 0), (0.17, 0), (0.25, 74), (0.33, 0), (1, 0)],
            "hind-near tilt": [(0, 0), (0.09, 0), (0.17, 26), (0.25, 48), (0.33, 0), (1, 0)],
            "hind-far x": [(0, 0), (0.18, 0), (0.26, -30), (0.36, 0), (1, 0)],
            "hind-far up": [(0, 0), (0.18, 0), (0.26, 56), (0.36, 0), (1, 0)],
            "hind-far tilt": [(0, 0), (0.09, 0), (0.18, 22), (0.26, 44), (0.36, 0), (1, 0)],
            "mouth": [(0, 0), (0.09, 0), (0.13, 13), (0.21, 13), (0.30, 0), (1, 0)],
        },
        air={"front-near": [(0, 0.21), (0.64, 0.76)], "front-far": [(0.13, 0.25), (0.70, 0.82)], "hind-near": [(0.17, 0.33)], "hind-far": [(0.18, 0.36)]},
        faces=[(0, "open"), (0.17, "closed"), (0.43, "half"), (0.50, "open"), (0.57, "closed"), (0.64, "open"), (0.70, "closed"), (0.88, "open")],
        loose=0.8,
    )
    return Movement(script.poses(), beats=2, durations=_durations(script.times), still=8)


# --- Digging ---


def dig() -> Movement:
    """Down with the head, scratch with the forepaws in turn, twice for each beat, and up again."""
    down, strokes, up = 4, 8, 4
    # The digging pose is reached, and left, at the same place of the stroke.
    pose = {"x": -14.0, "y": -20.0, "pitch": 19.0, "spine": 3.0, "neck": 22.0, "head": 6.0, "tail": 22.0, "ears": -6.0}

    def paws(phase: float) -> dict[str, float]:
        """Each forepaw pulls back through the earth, and swings ahead above it, half a stroke after the other."""
        way = {}
        for leg, late, ahead in (("front-near", 0.0, 0), ("front-far", 0.5, 25)):
            p = (phase + late) % 1
            pull = 0.55
            if p < pull:
                s = p / pull
                x, high, tilt = 125 - 200 * s, 2 + 8 * s, 10 + 45 * s
            else:
                s = (p - pull) / (1 - pull)
                x, high, tilt = -75 + 200 * (0.5 - 0.5 * math.cos(math.pi * s)), 10 - 8 * s + 42 * math.sin(math.pi * s), 55 - 45 * s + 20 * math.sin(math.pi * s)
            way |= {f"{leg} x": x + ahead, f"{leg} up": high, f"{leg} tilt": tilt}
        return way

    poses = []

    def add(share: float, phase: float) -> None:
        now = {name: value * share for name, value in pose.items()} | {name: value * share for name, value in paws(phase).items()}
        # On the way into the pose and out of it, the forepaws step instead of sliding.
        for leg in ("front-near", "front-far"):
            now[f"{leg} up"] += 30 * math.sin(math.pi * share)
        swing = math.sin(math.tau * phase)
        double = math.sin(2 * math.tau * phase + 0.6)
        late = math.sin(math.tau * phase - 1.1)
        steps, planted = {}, set()
        for leg in LEGS:
            steps[leg] = Step(now.get(f"{leg} x", 0), now.get(f"{leg} up", 0), math.radians(now.get(f"{leg} tilt", 0)))
            if leg.startswith("hind"):
                planted.add(leg)
        turns = {"Spine": now["spine"] + 1.5 * double * share, "Neck": now["neck"] + 2 * double * share, "Head": now["head"] - 2.5 * double * share,
                 "Ear.R": now["ears"] - 6 * math.sin(2 * math.tau * phase - 0.8) * share, "Ear.L": now["ears"] - 5 * math.sin(2 * math.tau * phase - 0.8) * share,
                 "Scarf": (8 + 7 * late) * share, "Tail.01": now["tail"] + 6 * swing * share, "Tail.02": (2 + 5 * late) * share, "Tail.03": 8 * late * share,
                 "Tail.04": 10 * math.sin(math.tau * phase - 1.9) * share}
        move = (now["x"] + 5 * swing * share, -(now["y"] + 5 * double * share))
        poses.append(pose_with(steps, move, math.radians(now["pitch"] + 1.5 * double * share), {b: math.radians(a) for b, a in turns.items()}, 0, Face(), planted))

    ease = lambda s: s * s * (3 - 2 * s)  # noqa: E731
    poses.append(REST)
    for i in range(1, down):
        add(ease(i / down), 1 - (down - i) / 8)
    for i in range(strokes):
        add(1, i / strokes)
    for i in range(1, up):
        add(ease(1 - i / up), i / 8)
    poses.append(REST)
    first = down
    round_ = [*range(first, first + strokes)]
    # Two strokes for each beat: so each picture takes 1/16 of a beat, and the stroke comes 5 times.
    rising = [first, *range(first + strokes, len(poses))]
    order = [*range(down), *round_ * 5, *rising]
    durations = [1.5] * down + [1.0] * strokes * 5 + [2.0] * len(rising)
    return Movement(poses, beats=round(sum(durations) / 16, 4), order=order, durations=durations, still=first + 2,
                    moments={"digging": down, "rising": down + 5 * strokes})


# --- Hooray! ---


def cheer() -> Movement:
    """Up on the hind legs, twice, with the forepaws in the air."""
    script = Script(
        beats=2,
        times=[0, 0.05, 0.10, 0.15, 0.20, 0.25, 0.30, 0.36, 0.42, 0.48, 0.54, 0.60, 0.66, 0.72, 0.79, 0.86, 0.93, 1],
        keys={
            "y": [(0, 0), (0.08, -44), (0.12, -40), (0.20, 26), (0.27, 72), (0.34, 34), (0.42, -34), (0.48, -30), (0.57, 40), (0.62, 58), (0.68, 30), (0.79, -26), (0.90, 0), (1, 0)],
            "x": [(0, 0), (0.08, -10), (0.25, -72), (0.42, -8), (0.60, -66), (0.79, 0), (1, 0)],
            "pitch": [(0, 0), (0.08, 6), (0.20, -26), (0.27, -36), (0.34, -24), (0.42, 5), (0.48, 2), (0.57, -26), (0.62, -31), (0.69, -18), (0.79, 5), (0.90, 0), (1, 0)],
            "spine": [(0, 0), (0.08, -6), (0.25, 10), (0.42, -5), (0.60, 9), (0.79, -4), (1, 0)],
            "neck": [(0, 0), (0.08, 6), (0.25, 4), (0.42, 5), (0.60, 4), (0.79, 3), (1, 0)],
            "head": [(0, 0), (0.08, 0), (0.25, 10), (0.42, -4), (0.60, 9), (0.79, -4), (1, 0)],
            "wag": [(0, 0), (0.10, 16), (0.20, -16), (0.30, 18), (0.40, -16), (0.50, 18), (0.60, -16), (0.70, 16), (0.80, -12), (0.90, 6), (1, 0)],
            "tail": [(0, 0), (0.15, 12), (0.42, 4), (0.60, 14), (0.86, 4), (1, 0)],
            "ears": [(0, 0), (0.25, -6), (0.42, 4), (0.60, -6), (0.86, 2), (1, 0)],
            "mouth": [(0, 0), (0.10, 0), (0.18, 18), (0.33, 18), (0.42, 12), (0.55, 18), (0.68, 18), (0.84, 6), (0.93, 0), (1, 0)],
            "front x": [(0, 0), (0.10, 0), (0.20, 10), (0.25, 0), (0.42, 0), (0.48, 0), (0.60, 0), (0.75, 0), (1, 0)],
            "front up": [(0, 0), (0.10, 0), (0.17, 100), (0.25, 262), (0.31, 215), (0.37, 80), (0.42, 0), (0.48, 0), (0.54, 120), (0.61, 235), (0.67, 170), (0.79, 0), (1, 0)],
            "front tilt": [(0, 0), (0.10, 0), (0.17, 55), (0.25, 55), (0.36, 25), (0.42, 0), (0.48, 0), (0.54, 55), (0.66, 45), (0.79, 0), (1, 0)],
            # The forepaws paddle.
            "front-near x": [(0, 0), (0.15, 0), (0.20, 30), (0.25, -18), (0.30, 32), (0.36, 0), (0.48, 0), (0.54, 26), (0.60, -18), (0.66, 28), (0.75, 0), (1, 0)],
            "front-far x": [(0, 0), (0.15, 0), (0.20, -22), (0.25, 30), (0.30, -18), (0.36, 0), (0.48, 0), (0.54, -18), (0.60, 30), (0.66, -14), (0.75, 0), (1, 0)],
            "front-near up": [(0, 0), (0.15, 0), (0.20, 24), (0.25, -16), (0.30, 26), (0.36, 0), (0.48, 0), (0.54, 20), (0.60, -16), (0.66, 20), (0.72, 0), (1, 0)],
            "hind up": [(0, 0), (0.22, 0), (0.27, 40), (0.32, 0), (0.58, 0), (0.62, 24), (0.66, 0), (1, 0)],
            "hind tilt": [(0, 0), (0.13, 0), (0.22, 24), (0.27, 34), (0.34, 0), (0.48, 0), (0.58, 24), (0.62, 30), (0.68, 0), (1, 0)],
        },
        air={"front": [(0.10, 0.42), (0.48, 0.79)], "hind": [(0.22, 0.32), (0.58, 0.66)]},
        faces=[(0, "open"), (0.10, "happy"), (0.93, "open")],
        loose=0.7,
    )
    return Movement(script.poses(), beats=2, durations=_durations(script.times), still=5)


# --- Tired ---


def yawn() -> Movement:
    """The jaws open slowly with the breath, the head goes back, a short strain at the widest, then they close faster."""
    script = Script(
        beats=4,
        times=[0, 0.05, 0.10, 0.15, 0.20, 0.25, 0.30, 0.35, 0.40, 0.46, 0.52, 0.57, 0.61, 0.65, 0.69, 0.74, 0.80, 0.86, 0.93, 1],
        keys={
            "breath": [(0, 0), (0.15, 2), (0.45, 15), (0.55, 14), (0.70, 0), (0.80, -3), (1, 0)],
            "y": [(0, 0), (0.14, -5), (0.46, 5), (0.55, 5), (0.72, -9), (0.85, -4), (1, 0)],
            "x": [(0, 0), (0.46, -14), (0.55, -14), (0.75, 4), (1, 0)],
            "pitch": [(0, 0), (0.14, 1.5), (0.46, -4), (0.55, -4), (0.72, 1.5), (1, 0)],
            "neck": [(0, 0), (0.14, 6), (0.30, -4), (0.48, -12), (0.55, -11), (0.70, 5), (0.80, 7), (1, 0)],
            "head": [(0, 0), (0.14, 4), (0.30, -7), (0.48, -14), (0.55, -13), (0.70, 3), (0.80, 5), (1, 0)],
            "mouth": [(0, 0), (0.12, 0), (0.22, 9), (0.32, 24), (0.42, 40), (0.48, 42), (0.55, 42), (0.62, 22), (0.68, 6), (0.72, 0), (1, 0)],
            "ears": [(0, 0), (0.15, -3), (0.46, -13), (0.55, -13), (0.68, -4), (0.76, 4), (1, 0)],
            "tail": [(0, 0), (0.2, -4), (0.5, 8), (0.75, -6), (1, 0)],
            "wag": [(0, 0), (0.3, 4), (0.5, 12), (0.75, -5), (1, 0)],
        },
        faces=[(0, "open"), (0.05, "half"), (0.25, "closed"), (0.69, "half"), (0.80, "closed"), (0.86, "half"), (0.93, "open")],
    )
    return Movement(script.poses(), beats=4, durations=_durations(script.times), still=10)


MOVEMENTS: dict[str, Callable[[], Movement]] = {
    "stand": lambda: Movement([REST], beats=1),
    "breathe": breathe,
    "run": run,
    "jump": jump,
    "stumble": stumble,
    "dig": dig,
    "cheer": cheer,
    "yawn": yawn,
}
