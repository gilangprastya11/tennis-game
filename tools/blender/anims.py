"""Moves recorded human motion onto the game skeleton.

blender -b --factory-startup -P tools/blender/anims.py -- <out.bin>
Sources (see tools/blender/mocap/README.md): CMU motion capture database, Quaternius Universal Animation Library 1 and 2 (CC0).
Output: uint32 header length, JSON header, then int16 data: per frame, hips x y z (x 8192) and one quaternion (x 32767) per bone.
"""
import sys, os, json, struct, math
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy
import numpy as np
from mathutils import Quaternion, Vector
from mocap_lib import UAL1, UAL2, load_bvh, load_glb, use_action
from rig import ANIMATED, BONES, CHILD
OUT = sys.argv[-1]; M = os.path.join(HERE, 'mocap')
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.scene.render.fps = 30
REST = {n: Vector(p) for n, (_, p) in BONES.items()}
LEG = sum((REST[a] - REST[b]).length for a, b in (('legL', 'shinL'), ('shinL', 'footL')))
JOINT = dict(hips='hips', spine='spine', chest='upper', neck='neck', head='head')  # the game has one bone less in the back
CLIPS = {}


def smooth_quats(q, sigma):
    if not sigma: return q
    r = int(sigma * 3) + 1; k = np.exp(-.5 * (np.arange(-r, r + 1) / sigma) ** 2); k /= k.sum(); p = np.concatenate([q[:1].repeat(r, 0), q, q[-1:].repeat(r, 0)])
    out = sum(p[i:i + len(q)] * k[i] for i in range(2 * r + 1)); return out / np.linalg.norm(out, axis=-1, keepdims=True) if q.shape[-1] == 4 else out


def add(name, src, ref, frames, fps, loop=False, hands=True, smooth=0, yaw=0, inplace=True, blend=0, face=False):
    """ref: a sampled pose standing straight with arms out. frames: source frame numbers."""
    S = [src.sample(f) for f in frames]; rp = {j: v[0] for j, v in ref.items()}; rq = {j: v[1].inverted() for j, v in ref.items()}
    if face:  # turn the clip so the chest looks forward on average
        fw = sum(((f['upper'][1] @ rq['upper']) @ Vector((0, 0, 1)) for f in S), Vector()); yaw = -math.atan2(fw.x, fw.z)
    ratio = LEG / sum((rp[a] - rp[b]).length for a, b in (('legL', 'shinL'), ('shinL', 'footL'))); align = {}
    for n in ANIMATED:
        c = CHILD.get(n)
        align[n] = (REST[c] - REST[n]).rotation_difference(rp[c] - rp[n]) if c else Quaternion()
    for s in 'LR': align[f'hand{s}'] = align[f'fore{s}'].copy()
    turn = Quaternion((0, 1, 0), yaw); pos, quat = [], []
    for f in S:
        G = {}
        for n in ANIMATED:
            j = JOINT.get(n, n)
            if not hands and n.startswith('hand'): j = 'fore' + n[-1]
            G[n] = turn @ (f[j][1] @ rq[j]) @ align[n]
        row = []
        for n in ANIMATED:
            p = BONES[n][0]; q = (G[p].inverted() @ G[n]) if p in G else G[n]; row.append((q.x, q.y, q.z, q.w))
        # the hip bone sits between the hip joints in every source
        mid = (f['legL'][0] + f['legR'][0]) / 2; up = G['hips'] @ (REST['hips'] - (REST['legL'] + REST['legR']) / 2); quat.append(row); pos.append((turn @ mid) * ratio + up)
    quat = np.array(quat); pos = np.array([tuple(p) for p in pos])
    for i in range(1, len(quat)): quat[i][(quat[i] * quat[i - 1]).sum(-1) < 0] *= -1
    quat, pos = smooth_quats(quat, smooth), smooth_quats(pos, smooth)
    N = len(pos); vel = (pos[-1] - pos[0]) * fps / (N - 1)
    if inplace:
        if loop: pos[:, 0] -= np.linspace(pos[0, 0], pos[-1, 0], N); pos[:, 2] -= np.linspace(pos[0, 2], pos[-1, 2], N)
        pos[:, 0] -= pos[:, 0].mean(); pos[:, 2] -= pos[:, 2].mean()
    if loop and blend:  # ease the last frames onto the first
        for i in range(N):
            w = max(0, (i - (N - 1 - blend)) / blend); w = w * w * (3 - 2 * w) * .5; w2 = max(0, (blend - i) / blend); w2 = w2 * w2 * (3 - 2 * w2) * .5
            if w: quat[i] = quat[i] * (1 - w) + quat0[0] * np.sign((quat[i] * quat0[0]).sum(-1, keepdims=True)) * w; pos[i, 1] = pos[i, 1] * (1 - w) + pos0[0, 1] * w
            if w2: quat[i] = quat[i] * (1 - w2) + quat0[-1] * np.sign((quat[i] * quat0[-1]).sum(-1, keepdims=True)) * w2; pos[i, 1] = pos[i, 1] * (1 - w2) + pos0[-1, 1] * w2
        quat /= np.linalg.norm(quat, axis=-1, keepdims=True)
    # put the lowest foot on the floor
    fk = feet(quat, pos); low = np.percentile(fk['low'], 2); pos[:, 1] -= low
    fk = feet(quat, pos); CLIPS[name] = dict(q=quat, p=pos, fps=fps, loop=loop)
    # speed of the ground under the planted foot
    sp = []
    for s in 'LR':
        h, x = fk[s + 'y'], fk[s]; d = np.diff(x, axis=0) * fps; on = (h[1:] < .02) & (h[:-1] < .02)
        if on.any(): sp.append(d[on].mean(0))
    CLIPS[name]['ground'] = [round(float(-v), 3) for v in np.mean(sp, 0)] if sp else [0, 0]
    print('CLIP', name, N, 'frames', round((N - 1) / fps, 2), 's  moved', vel.round(2), 'ground', CLIPS[name]['ground'], 'hips', round(float(pos[:, 1].min()), 3), round(float(pos[:, 1].max()), 3))


quat0 = pos0 = None


def feet(quat, pos):
    idx = {n: i for i, n in enumerate(ANIMATED)}; out = {k: [] for k in ('L', 'R', 'Ly', 'Ry', 'low')}
    for q, p in zip(quat, pos):
        Q = lambda n: Quaternion((q[idx[n]][3], *q[idx[n]][:3])); low = 9; h = Q('hips')
        for s in 'LR':
            w = Vector(p) + h @ (REST['leg' + s] - REST['hips']); g = h
            for a, b in (('leg', 'shin'), ('shin', 'foot')): g = g @ Q(a + s); w = w + g @ (REST[b + s] - REST[a + s])
            f = g @ Q('foot' + s); heel = w + f @ Vector((0, -.078, -.035)); toe = w + f @ (REST['toe' + s] - REST['foot' + s] + Vector((0, -.030, 0))); y = min(heel.y, toe.y)
            out[s].append(((heel.x + toe.x) / 2, (heel.z + toe.z) / 2)); out[s + 'y'].append(y); low = min(low, y)
        out['low'].append(low)
    return {k: np.array(v) for k, v in out.items()}


def cycle(src, ref, a, b, lo, hi):
    """Finds the start and length of the most repeatable stretch between frames a and b."""
    J = ['footL', 'footR', 'shinL', 'shinR', 'handL', 'handR', 'head']; P = []
    for f in range(a, b + 1): s = src.sample(f); P.append([tuple(s[j][0] - Vector((s['hips'][0].x, 0, s['hips'][0].z))) for j in J])
    P = np.array(P); Vv = np.gradient(P, axis=0) * 8; best = (1e9, 0, 0)
    for T in range(lo, hi + 1):
        for i in range(0, len(P) - T): e = ((P[i] - P[i + T]) ** 2).sum() + ((Vv[i] - Vv[i + T]) ** 2).sum(); best = min(best, (e, a + i, T))
    print('CYCLE', best); return best[1], best[2]


def looped(name, src, ref, a, T, fps, step, **k):
    global quat0, pos0
    fr = [a + i * step for i in range(int(round(T / step)) + 1)]; add(name, src, ref, fr, fps, loop=True, **k); c = CLIPS[name]; quat0, pos0 = c['q'].copy(), c['p'].copy()
    add(name, src, ref, fr, fps, loop=True, blend=max(2, len(fr) // 4), **k)


# ---- recordings of people, 120 frames a second
s, _ = load_bvh(f'{M}/102_27.bvh'); ref = s.sample(1)
a, T = cycle(s, ref, 50, 172, 48, 72); looped('shuffle', s, ref, a, T, 60, 2, hands=False, smooth=1, face=True)
add('ready', s, ref, [18, 22], 30, hands=False, face=True)
s, _ = load_bvh(f'{M}/124_07.bvh'); ref = s.sample(1); add('swing', s, ref, range(180, 521, 2), 60, hands=False, smooth=1.2)
s, _ = load_bvh(f'{M}/76_11.bvh'); ref = s.sample(1); add('back_raw', s, ref, range(20, 511, 4), 30, hands=False, smooth=.6)
# ---- hand-made loops
s = load_glb(f'{M}/ual1.glb', UAL1); use_action(s, 'A_TPose'); ref = s.sample(0)
for n, act, loop in (('idle', 'Idle_Loop', 1), ('walk', 'Walk_Loop', 1), ('jog', 'Jog_Fwd_Loop', 1), ('sprint', 'Sprint_Loop', 1), ('sit', 'Sitting_Idle_Loop', 1), ('dance', 'Dance_Loop', 1), ('jump', 'Jump_Start', 0), ('land', 'Jump_Land', 0)):
    f0, f1 = use_action(s, act); add(n, s, ref, np.arange(f0, f1 + .01), 30, loop=bool(loop))
s = load_glb(f'{M}/ual2.glb', UAL2); use_action(s, 'A_TPose'); ref = s.sample(0)
for n, act, loop in (('throw', 'OverhandThrow', 0), ('no', 'Idle_No_Loop', 1), ('fold', 'Idle_FoldArms_Loop', 1)):
    f0, f1 = use_action(s, act); st = .5 if n == 'throw' else 1; add(n, s, ref, np.arange(f0, f1 + .01, st), 30 / st, loop=bool(loop))

if '--raw' not in sys.argv: CLIPS.pop('back_raw', None)
head, blob = {'bones': ANIMATED, 'clips': {}}, b''
for n, c in CLIPS.items():
    d = np.concatenate([np.clip(c['p'] * 8192, -32767, 32767), (c['q'].reshape(len(c['q']), -1) * 32767)], 1).round().astype('<i2'); head['clips'][n] = {'at': len(blob) // 2, 'n': len(d), 'fps': c['fps'], 'loop': c['loop'], 'ground': c['ground']}; blob += d.tobytes()
j = json.dumps(head, separators=(',', ':')).encode(); j += b' ' * (-(len(j) + 4) % 4); open(OUT, 'wb').write(struct.pack('<I', len(j)) + j + blob); print('CLIPS written', len(blob))
