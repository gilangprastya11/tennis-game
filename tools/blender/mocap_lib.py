"""Reads motion sources and gives, per frame, the world position and rotation of standard joints.

Everything comes out in one space: x = the person's left, y = up, z = forward, metres.
"""
import bpy, math
from mathutils import Matrix, Quaternion, Vector

UAL1 = dict(hips='DEF-hips', spine='DEF-spine.001', chest='DEF-spine.002', upper='DEF-spine.003', neck='DEF-neck', head='DEF-head',
            **{f'{a}{s}': f'DEF-{b}.{s}' for s in 'LR' for a, b in (('clav', 'shoulder'), ('arm', 'upper_arm'), ('fore', 'forearm'), ('hand', 'hand'), ('leg', 'thigh'), ('shin', 'shin'), ('foot', 'foot'), ('toe', 'toe'))})
UAL2 = dict(hips='pelvis', spine='spine_01', chest='spine_02', upper='spine_03', neck='neck_01', head='Head',
            **{f'{a}{s}': f'{b}_{s.lower()}' for s in 'LR' for a, b in (('clav', 'clavicle'), ('arm', 'upperarm'), ('fore', 'lowerarm'), ('hand', 'hand'), ('leg', 'thigh'), ('shin', 'calf'), ('foot', 'foot'), ('toe', 'ball'))})
CMU = dict(hips='Hips', spine='LowerBack', chest='Spine', upper='Spine1', neck='Neck', head='Head',
           **{f'{a}{s}': f'{w}{b}' for s, w in (('L', 'Left'), ('R', 'Right')) for a, b in (('clav', 'Shoulder'), ('arm', 'Arm'), ('fore', 'ForeArm'), ('hand', 'Hand'), ('leg', 'UpLeg'), ('shin', 'Leg'), ('foot', 'Foot'), ('toe', 'ToeBase'))})
# Blender is z up with characters facing -y
TO = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))


class Source:
    """One armature with its rest pose; sample(action, frame) -> {joint: (position, rotation change from rest)}"""

    def __init__(self, arm, names, scale=1.0):
        self.arm, self.names, self.scale = arm, names, scale
        for j, n in names.items():
            if n not in arm.data.bones: raise KeyError(f'{j}: {n} not in {[b.name for b in arm.data.bones]}')
        w = arm.matrix_world.to_3x3().normalized()
        self.rest = {j: (w @ arm.data.bones[n].matrix_local.to_3x3()).normalized() for j, n in names.items()}
        self.rest_pos = {j: (arm.matrix_world @ arm.data.bones[n].head_local) * scale for j, n in names.items()}

    def sample(self, frame):
        sc = bpy.context.scene; f = math.floor(frame); sc.frame_set(f, subframe=frame - f)
        ev = self.arm.evaluated_get(bpy.context.evaluated_depsgraph_get()); mw = ev.matrix_world; out = {}
        for j, n in self.names.items():
            m = mw @ ev.pose.bones[n].matrix; r = m.to_3x3().normalized() @ self.rest[j].transposed()
            out[j] = (TO @ (m.translation * self.scale), (TO @ r @ TO.transposed()).to_quaternion())
        return out


def load_glb(path, names):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path)
    arm = next(o for o in bpy.data.objects if o not in before and o.type == 'ARMATURE')
    for t in (arm.animation_data.nla_tracks if arm.animation_data else []): t.mute = True
    if arm.animation_data is None: arm.animation_data_create()
    arm.data.pose_position = 'POSE'
    return Source(arm, names)


def use_action(src, name):
    a = bpy.data.actions[name]; src.arm.animation_data.action = a
    if hasattr(src.arm.animation_data, 'action_slot') and a.slots: src.arm.animation_data.action_slot = a.slots[0]
    for b in src.arm.pose.bones: b.matrix_basis = Matrix.Identity(4)
    return a.frame_range


def load_bvh(path):
    before = set(bpy.data.objects)
    bpy.ops.import_anim.bvh(filepath=path, axis_forward='-Z', axis_up='Y', use_fps_scale=False, update_scene_fps=False, update_scene_duration=False, rotate_mode='NATIVE')
    arm = next(o for o in bpy.data.objects if o not in before and o.type == 'ARMATURE'); bpy.context.view_layer.update()
    # the recordings use their own unit; scale by a 0.88 m hip height
    b = arm.data.bones; leg = sum((b[n].tail_local - b[n].head_local).length for n in ('LeftUpLeg', 'LeftLeg'))
    return Source(arm, CMU, .82 / leg), arm.animation_data.action.frame_range
