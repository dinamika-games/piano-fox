"""Do the movements keep to what was measured, and do the paws stand still on the ground? See docs/FOX.md.

    python tools/fox/check_movements.py [run ...]

It looks at the poses alone, so it needs neither Blender nor the painting.
"""

import math
import sys
from collections.abc import Iterator

import numpy as np

import gallop
from movements import MOVEMENTS, RUN_LEGS, STRIDE, Movement, _running
from puppet import BODY, LEGS, REST, Pose, carry, paws

PAINTED_HEIGHT = 1030


def sole(pose: Pose, leg: str) -> np.ndarray:
    return carry(np.array(LEGS[leg].sole), leg, pose)


def joint(pose: Pose, leg: str) -> float:
    """The angle at the hock or wrist: 180 degrees when the leg is stretched. Negative if it bends the wrong way."""
    points = LEGS[leg]
    turn = pose.turns.get(points.bones[1], 0.0)
    a, b = np.subtract(points.hip, points.knee), np.subtract(points.ankle, points.knee)
    painted = math.atan2(a[0] * b[1] - a[1] * b[0], a @ b)
    inside = math.degrees(painted + turn) % 360
    # The hind leg bends backwards, the front leg forwards.
    return inside if leg.startswith("hind") else 360 - inside


def shown(movement: Movement) -> tuple[list[Pose], list[float]]:
    order = movement.order or list(range(len(movement.poses)))
    durations = movement.durations or [1.0] * len(order)
    return [movement.poses[i] for i in order], [d / sum(durations) for d in durations]


def slides(movement: Movement) -> Iterator[tuple[str, int, float]]:
    """How far each standing paw gets, from a picture to the next, beyond the ground that goes by. In pixels of fox.png."""
    poses, shares = shown(movement)
    for i in range(len(poses) - (0 if movement.loop else 1)):
        a, b = poses[i], poses[(i + 1) % len(poses)]
        ground = movement.travel * PAINTED_HEIGHT * shares[i]
        for leg in set(paws(a)) & set(paws(b)):
            # The toes: the heel may come up.
            yield leg, i, float(sole(b, leg)[1, 0] - sole(a, leg)[1, 0] + ground)


def the_run() -> bool:
    movement = MOVEMENTS["run"]()
    poses = movement.poses
    print("  The run, against the dogs of Catavitello et al. (2015):")
    good = True
    begin = gallop.LAGS["front-trailing"]
    lands = {}
    for leg, role in sorted(RUN_LEGS.items(), key=lambda pair: gallop.LAGS[pair[1]]):
        # Finer than the pictures: a hundredth of a stride.
        ground = [_running(leg, (i / 1000 - gallop.LAGS[role]) % 1)[1] for i in range(1000)]
        lands[role] = next(i for i in range(1000) if ground[i] and not ground[i - 1]) / 1000
        share = sum(ground) / 1000
        pictures = sum(leg in paws(pose) for pose in poses) / len(poses)
        angles = [joint(pose, leg) for pose in poses]
        good &= abs(share - gallop.DUTIES[role]) < 0.002 and abs(pictures - share) <= 1 / len(poses) + 1e-9
        print(f"    {leg:10} ({role:14}) lands at {lands[role]:.0%} (dogs {gallop.LAGS[role]:.0%}), on the ground for {share:.1%} (dogs {gallop.DUTIES[role]:.1%}),"
              f" in the pictures {pictures:.0%}; its joint goes from {min(angles):.0f} to {max(angles):.0f} degrees")
    good &= list(lands) == ["hind-trailing", "hind-leading", "front-trailing", "front-leading"]
    air = [i for i, pose in enumerate(poses) if not paws(pose)]
    flight = 1 - (gallop.LAGS["front-leading"] + gallop.DUTIES["front-leading"])
    print(f"    in the air in {len(air)} of {len(poses)} pictures (dogs {flight:.0%} of the stride), at {begin + air[0] / len(poses):.0%} of the stride, with the legs gathered" if air else "    never in the air")
    good &= bool(air)
    print(f"    speed: {STRIDE / PAINTED_HEIGHT:.2f} heights of the fox for each stride; strides per second at 50, 80 and 120 beats: "
          + ", ".join(f"{2 * beats / 60:.1f}" for beats in (50, 80, 120)) + f" (dogs of 35 kg {1 / gallop.STRIDE:.1f})")
    return good


def main() -> None:
    good = True
    for name in sys.argv[1:] or MOVEMENTS:
        movement = MOVEMENTS[name]()
        poses, shares = shown(movement)
        print(f"{name}: {len(movement.poses)} pictures, shown {len(poses)} times in {movement.beats:g} beats; the longest for {max(shares) * movement.beats * 0.75:.2f} s at 80 beats a minute")
        worst = max(slides(movement), key=lambda slide: abs(slide[2]), default=("no paw", 0, 0.0))
        print(f"  a paw on the ground slides by at most {abs(worst[2]) / PAINTED_HEIGHT:.2%} of the height, from picture to picture ({worst[0]}, {worst[1]})")
        below = max(float(sole(pose, leg)[:, 1].max()) - max(point[1] for point in LEGS[leg].sole) for pose in poses for leg in LEGS)
        joints = [joint(pose, leg) for pose in poses for leg in LEGS]
        print(f"  a paw is at most {below / PAINTED_HEIGHT:.2%} of the height below the ground; joints between {min(joints):.0f} and {max(joints):.0f} degrees")
        fine = abs(worst[2]) < 6 and below < 8 and min(joints) > 30 and max(joints) < 186
        if not movement.loop:
            ends = poses[0] == REST and poses[-1] == REST
            print(f"  begins and ends as painted: {ends}")
            fine &= ends
        backs = [math.degrees(pose.turn) for pose in poses]
        middle = [(carry(np.array([BODY]), "scarf", pose)[0]) for pose in poses]
        print(f"  the back is between {-max(backs):.0f} and {-min(backs):.0f} degrees up; the body between {(BODY[1] - max(m[1] for m in middle)) / PAINTED_HEIGHT:.2f} and {(BODY[1] - min(m[1] for m in middle)) / PAINTED_HEIGHT:.2f} heights above standing")
        if name == "run":
            fine &= the_run()
        print("  fine" if fine else "  NOT FINE")
        good &= fine
    sys.exit(0 if good else 1)


if __name__ == "__main__":
    main()
