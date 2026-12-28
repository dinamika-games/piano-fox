"""Read the movement of the skeleton from the 3D model of the fox. Runs inside Blender, without a window:

    blender -b --disable-autoexec fox.blend -P tools/fox/poses.py -- Walk poses.json

Of the model, only the bones are used: how each one turns in the plane of the picture, seen from the
fox's right side, and where its joint is. The model itself never gets into the game.
"""

import json
import math
import sys

import bpy

action_name, target = sys.argv[sys.argv.index("--") + 1 :]
scene = bpy.context.scene
rig = next(thing for thing in scene.objects if thing.type == "ARMATURE")
if action_name not in bpy.data.actions:
    sys.exit(f"The model has no action {action_name!r}, but {sorted(action.name for action in bpy.data.actions)}.")
action = bpy.data.actions[action_name]
rig.animation_data_create()
# NOTE: The model may play several actions at once in its tracks. We want this one alone.
for track in rig.animation_data.nla_tracks:
    track.mute = True
for bone in rig.pose.bones:
    bone.matrix_basis.identity()
rig.animation_data.action = action
if getattr(action, "slots", None):
    rig.animation_data.action_slot = action.slots[0]

to_world = rig.matrix_world
turn_of_rig = to_world.to_quaternion()


def place(point) -> list[float]:
    """To the right and up, as in the picture: the fox looks along +x, and we stand at -y."""
    world = to_world @ point
    return [world.x, world.z]


first, last = (int(round(end)) for end in action.frame_range)
frames = []
for number in range(first, last + 1):
    scene.frame_set(number)
    bones = {}
    for bone in rig.pose.bones:
        turned = turn_of_rig @ (bone.matrix.to_quaternion() @ bone.bone.matrix_local.to_quaternion().inverted()) @ turn_of_rig.inverted()
        # The part of the turn around the axis which points into the picture. Clockwise on the screen is positive.
        angle = 2 * math.atan2(turned.y, turned.w)
        bones[bone.name] = {"angle": math.remainder(angle, math.tau), "at": place(bone.head)}
    frames.append(bones)

result = {
    "action": action_name,
    "framesPerSecond": scene.render.fps / scene.render.fps_base,
    "parents": {bone.name: bone.parent.name if bone.parent else None for bone in rig.data.bones},
    "rest": {bone.name: place(bone.head_local) for bone in rig.data.bones},
    # The last frame may repeat the first one: whether it does is up to `make.py`.
    "frames": frames,
}
with open(target, "w", encoding="utf-8") as file:
    json.dump(result, file)
