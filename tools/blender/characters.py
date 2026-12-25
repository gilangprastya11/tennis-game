"""Builds every part an avatar can be made of, on one shared skeleton.

Run: blender -b --factory-startup -P tools/blender/characters.py -- <out_dir> [--preview]

Each part is its own skinned mesh; the game merges the chosen ones into a single
mesh. Vertex colour = shade * ambient occlusion. UV.x says which of the player's
colours to multiply it with (ZONES). Heads are drawn in an older, larger space
(z up, facing -y) and moved onto the body by old_to_game().
"""
import bpy, sys, math, os, random
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree
from rig import ARM, BONES, FORE, GRIP, ORDER, PALM_N, SHOULDER, UPPER
import sculpt as sc

argv = sys.argv[sys.argv.index('--') + 1:]
OUT = os.path.abspath(argv[0])
PREVIEW = '--preview' in argv
os.makedirs(OUT, exist_ok=True)
ZONES = ['fixed', 'shirt', 'trim', 'bottoms', 'shoes', 'skin', 'hair', 'hat', 'band', 'racket', 'white', 'coat']
Z = {n: i for i, n in enumerate(ZONES)}


def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)


def mix(a, b, t):
    t = max(0, min(1, t))
    return tuple(a[i] * (1 - t) + b[i] * t for i in range(3))


def sstep(a, b, x):
    t = max(0, min(1, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


class Body:
    """Collects verts/faces/colours/weights for one mesh."""

    def __init__(self):
        self.v, self.f, self.c, self.m, self.w = [], [], [], [], []

    def add(self, p, col, mask, w):
        self.v.append(Vector(p)); self.c.append(col); self.m.append(mask); self.w.append(w)
        return len(self.v) - 1

    def grid(self, rings, close_ends=True):
        for a, b in zip(rings, rings[1:]):
            n = len(a)
            for i in range(n):
                self.f.append((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))

    def ellipsoid(self, c, r, bone, col, mask=0, seg=20, rot=None, fn=None, cfn=None):
        """fn(unit dir)->radius scale or Vector; cfn(world pos, unit dir)->(col, mask)"""
        c = Vector(c); R = rot.to_matrix() if rot else Matrix.Identity(3)
        rows = max(6, seg * 2 // 3); rings = []
        w = bone if isinstance(bone, dict) else {bone: 1}
        for j in range(rows + 1):
            th = math.pi * j / rows; ring = []
            for i in range(seg):
                ph = 2 * math.pi * i / seg
                d = Vector((math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph), -math.cos(th)))
                s = fn(d) if fn else 1
                q = Vector((d.x * r[0], d.y * r[1], d.z * r[2]))
                q = q * s if not isinstance(s, Vector) else q + s
                p = c + R @ q
                cc, mm = cfn(p, d) if cfn else (col, mask)
                ring.append(self.add(p, cc, mm, w))
            rings.append(ring)
        self.grid(rings)

    def tube(self, pts, radii, wfn, col, mask=0, seg=14, cap=True, cfn=None, flat=1.0):
        """Tube through pts. wfn(i,t)->weights. flat squashes along local binormal."""
        pts = [Vector(p) for p in pts]; n = len(pts); rings = []; closed = not cap and n > 3 and (pts[0] - pts[-1]).length < 1e-5
        up = Vector((0, 1, 0))
        def frame(i):
            t = ((pts[i + 1] if i < n - 1 else pts[1] if closed else pts[i]) - (pts[i - 1] if i else pts[-2] if closed else pts[0])).normalized()
            u = up if abs(t.dot(up)) < .95 else Vector((1, 0, 0))
            a = t.cross(u).normalized(); b = a.cross(t).normalized()
            return t, a, b
        def ring(p, r, a, b, i, t):
            out = []
            for k in range(seg):
                an = 2 * math.pi * k / seg
                q = p + a * math.cos(an) * r + b * math.sin(an) * r * flat
                cc, mm = cfn(q, t, an) if cfn else (col, mask)
                out.append(self.add(q, cc, mm, wfn(i, t)))
            return out
        for i in range(n):
            t, a, b = frame(i); r = radii[i]; T = i / (n - 1)
            if i == 0 and cap:
                for s in (0.02, .5, .85):
                    rings.append(ring(pts[0] - t * r * math.sqrt(1 - s * s) * .8, r * s, a, b, 0, 0))
            rings.append(rings[0] if closed and i == n - 1 else ring(pts[i], r, a, b, i, T))
            if i == n - 1 and cap:
                for s in (.85, .5, .02):
                    rings.append(ring(pts[-1] + t * r * math.sqrt(1 - s * s) * .8, r * s, a, b, i, 1))
        self.grid([g[::-1] for g in rings])

    def trim(self):
        """Drops the parts of a shell that are well inside the head."""
        deep = [((v.x - HEAD_C.x) / HEAD_R.x) ** 2 + ((v.y - HEAD_C.y) / HEAD_R.y) ** 2 + ((v.z - HEAD_C.z) / HEAD_R.z) ** 2 < .925 for v in self.v]; self.f = [f for f in self.f if not all(deep[i] for i in f)]

    def lathe(self, prof, wfn, cfn, seg=28):
        """prof: [(z, rx, ry, yoff)]"""
        rings = []
        for i, (z, rx, ry, yo) in enumerate(prof):
            ring = []
            for k in range(seg):
                a = 2 * math.pi * k / seg
                ca, sa = math.cos(a), math.sin(a)
                e = .86  # slightly boxy cross-section reads more like a jersey
                x = math.copysign(abs(ca) ** e, ca) * rx; y = math.copysign(abs(sa) ** e, sa) * ry + yo
                p = Vector((x, y, z)); cc, mm = cfn(p, a)
                ring.append(self.add(p, cc, mm, wfn(z)))
            rings.append(ring)
        self.grid(rings)



WHITE, INK = srgb('#f4f1e8'), srgb('#141722')
ONE = (1, 1, 1)
HEAD_C, HEAD_R = Vector((0, 0, 1.27)), Vector((.292, .275, .272))
HEAD_K, HEAD_AT = .77, Vector((0, 1.428, .010))


def old_to_game(p, w):
    if any(k.startswith('tail') for k in w): return Vector((p.x * .92, .80 + (p.z - .555) * .95, -.064 - (p.y - .12) * .90))
    q = p - HEAD_C; return HEAD_AT + Vector((q.x, q.z, -q.y)) * HEAD_K


# the animals below describe their fur here; the body itself comes from sculpt.py
def torso(b, shorts, back=None): b.shorts = shorts
def arms(b, skin, fur=None, sleeve=None): b.arm = fur or (lambda p: skin)
def legs(b, skin, shoe, shorts, sock=None, fur=None): b.leg = fur or (lambda p: skin); b.shoe = shoe


def eyes(b, x=.105, z=1.285, r=.046, tall=1.25, white=None, iris=INK, y=None):
    for s in (1, -1):
        px = x * s
        yy = y if y is not None else -HEAD_R.y * math.sqrt(max(0, 1 - (px / HEAD_R.x) ** 2 - ((z - HEAD_C.z) / HEAD_R.z) ** 2))
        rot = Matrix.Rotation(px * 2.2, 4, 'Z').to_euler()
        if white:
            b.ellipsoid((px, yy + .012, z), (r * white, r * .5, r * white * tall), 'eyes', WHITE, seg=18, rot=rot)
        b.ellipsoid((px, yy - (.012 if white else -.004), z), (r, r * .42, r * tall), 'eyes', iris, seg=16, rot=rot)
        b.ellipsoid((px + .014, yy - (.03 if white else .014), z + r * .5), (r * .3, r * .16, r * .34), 'eyes', (1, 1, 1), seg=8, rot=rot)


def surf(ax, az, out=0):
    """Point on the head surface at angle ax (left/right) and az (up/down) from the front."""
    d = Vector((math.sin(ax) * math.cos(az), -math.cos(ax) * math.cos(az), math.sin(az)))
    return HEAD_C + Vector((d.x * (HEAD_R.x + out), d.y * (HEAD_R.y + out), d.z * (HEAD_R.z + out)))


def brows(b, col, z=.34, tilt=.10, thick=.011, spread=.38):
    for s in (1, -1):
        pts = [surf(s * (spread - .17 + .34 * t), z + tilt * math.sin(t * math.pi) * .8, .006) for t in (0, .25, .5, .75, 1)]
        b.tube(pts, [thick * .7, thick, thick * 1.1, thick, thick * .6], lambda i, t: {'head': 1}, col, seg=8)


def smile(b, col=INK, z=-.36, w=.22, out=.002, r=.008, c0=None):
    pts = [surf(w * (t * 2 - 1), z - .09 * math.sin(t * math.pi), out) for t in [i / 6 for i in range(7)]]
    b.tube(pts, [r * .6, r, r, r, r, r, r * .6], lambda i, t: {'head': 1}, col, seg=8)


def cheeks(b, col, z=-.16, a=.62):
    for s in (1, -1):
        p = surf(s * a, z, -.008); b.ellipsoid(p, (.045, .018, .03), 'head', col, seg=12, rot=Matrix.Rotation(s * a, 4, 'Z').to_euler())


def head(b, col, cfn=None, fn=None, r=HEAD_R):
    b.ellipsoid(HEAD_C, r, 'head', col, seg=36, fn=fn, cfn=cfn)


def hair_shell(b, col, line=.32, back=-.55, r=1.09, side=.9, wave=0):
    """A shell that hides inside the head wherever the face should show."""
    def fn(d):
        ang = abs(math.atan2(d.x, -d.y))            # 0 = front, pi = back
        cut = line + (back - line) * sstep(side, side + .55, ang) + wave * math.sin(ang * 9)
        return .9 + (r - .9) * sstep(cut - .05, cut + .07, d.z)
    b.ellipsoid(HEAD_C + Vector((0, .008, .012)), HEAD_R, 'head', col, seg=44, fn=fn,
                cfn=lambda p, d: (mix(col, tuple(min(1, x * 1.7 + .01) for x in col), sstep(.3, 1, d.z) * .35), 0))


def tail(b, r0, r1, col, cfn=None, length=1.0, curl=0.0, seg=12, puff=0):
    N = 19; pts = []; rad = []
    for i in range(N):
        t = i / (N - 1)
        pts.append((0, .12 + .64 * length * t, .555 + curl * t * t)); rad.append(r0 + (r1 - r0) * t + puff * sstep(.7, .95, t))
    def w(i, t):
        y = pts[i][1]; k1 = sstep(.28, .44, y); k2 = sstep(.48, .64, y)
        return {'tail1': 1 - k1, 'tail2': k1 * (1 - k2), 'tail3': k1 * k2}
    b.tube(pts, rad, w, col, seg=seg, cfn=cfn)


def noise_mix(a, b_, scale=9, amt=.5):
    return lambda p: mix(a, b_, (noise.noise(Vector(p) * scale) * .5 + .5) * amt)


# ------------------------------------------------------------------ animals
def komo():
    g, belly, dark = srgb('#6f9a4a'), srgb('#e3d9a0'), srgb('#3d6236')
    fur = noise_mix(g, dark, 14, .55)
    b = Body(); torso(b, srgb('#3a3f58')); arms(b, g, fur); legs(b, g, srgb('#f2b134'), srgb('#3a3f58'), fur=fur)
    head(b, g, cfn=lambda p, d: (mix(fur(p), belly, sstep(-.25, -.45, d.z) * sstep(.3, -.2, d.y)), 0))
    b.ellipsoid((0, -.27, 1.195), (.195, .205, .115), 'head', g, seg=28, cfn=lambda p, d: (mix(fur(p), belly, sstep(-.05, -.3, d.z)), 0))
    pts = [Vector((math.sin(a) * .197, -.27 - math.cos(a) * .207, 1.172 + .018 * abs(a))) for a in [-1.45 + 2.9 * i / 14 for i in range(15)]]
    b.tube(pts, [.007] * 15, lambda i, t: {'head': 1}, INK, seg=6)
    for s in (1, -1):
        b.ellipsoid((s * .062, -.452, 1.245), (.016, .012, .012), 'head', INK, seg=8)
        b.ellipsoid((s * .135, -.155, 1.43), (.085, .085, .085), 'head', g, seg=16)
    eyes(b, x=.142, z=1.44, r=.046, white=1.45, y=-.215)
    b.ellipsoid((0, -.475, 1.14), (.03, .05, .009), 'head', srgb('#e8506a'), seg=10)
    for i in range(6):   # back ridge
        a = .15 + i * .36; p = HEAD_C + Vector((0, math.sin(a) * (HEAD_R.y), math.cos(a) * HEAD_R.z))
        b.ellipsoid(p, (.022, .055, .062), 'head', srgb('#f2b134'), seg=10, rot=Matrix.Rotation(-a, 4, 'X').to_euler())
    tail(b, .105, .02, g, lambda q, t, a: (mix(fur(q), dark, .7 * (math.sin(t * 38) > .35)), 0), 1.12)
    return b


def otan():
    f, d2, face = srgb('#c8551b'), srgb('#8a3410'), srgb('#c79a78')
    fur = noise_mix(f, d2, 16, .8)
    b = Body(); torso(b, srgb('#f0ead8')); arms(b, f, fur); legs(b, f, srgb('#4b7bec'), srgb('#f0ead8'), fur=fur)
    head(b, f, cfn=lambda p, d: (fur(p), 0), fn=lambda d: 1 + .025 * math.sin(d.x * 24) * sstep(-.2, .5, d.z))
    # cheek flanges and muzzle
    b.ellipsoid((0, -.135, 1.27), (.268, .15, .222), 'head', face, seg=30)
    b.ellipsoid((0, -.255, 1.185), (.142, .105, .098), 'head', srgb('#dcb592'), seg=22)
    for s in (1, -1):
        b.ellipsoid((s * .245, -.08, 1.255), (.082, .06, .165), 'head', srgb('#96664a'), seg=18, rot=Matrix.Rotation(s * -.25, 4, 'Z').to_euler())
        b.ellipsoid((s * .025, -.352, 1.222), (.011, .008, .013), 'head', INK, seg=8)
    pts = [Vector((math.sin(a) * .12, -.25 - math.cos(a) * .108, 1.165 + .02 * abs(a))) for a in [-1 + 2 * i / 10 for i in range(11)]]
    b.tube(pts, [.007] * 11, lambda i, t: {'head': 1}, INK, seg=6)
    eyes(b, x=.082, z=1.325, r=.036, y=-.268)
    for i, (x, y, h, l) in enumerate(((0, .0, .10, 0), (.07, .03, .08, .3), (-.07, .03, .08, -.3), (.03, -.07, .09, .15), (-.04, .09, .08, -.2))):
        b.tube([(x, y, 1.50), (x + l * .1, y + .015, 1.56 + h * .3), (x + l * .22, y + .05, 1.56 + h)], [.05, .036, .008], lambda i, t: {'crest': 1}, f, seg=10)
    return b


def loreng():
    o, k, cream = srgb('#f28a1e'), srgb('#1f1a1c'), srgb('#fbf0dc')
    def stripes(p, k1=30):
        v = math.sin(p.z * k1 + noise.noise(Vector(p) * 6) * 2.2); return mix(o, k, sstep(.62, .78, v))
    b = Body(); torso(b, srgb('#28304a')); arms(b, o, lambda q: stripes(q, 42)); legs(b, o, srgb('#d7263d'), srgb('#28304a'), fur=lambda q: stripes(q, 42))
    def hc(p, d):
        if d.y < -.1 and d.z < -.08 and abs(d.x) < .62: return mix(o, cream, sstep(-.08, -.2, d.z)), 0
        ang = math.atan2(abs(d.x), d.z)            # stripes radiate from the crown
        s = math.sin(ang * 9 + 1.6 + noise.noise(d * 3) * 1.4) if (abs(d.x) > .42 or d.y > .15) else math.sin(d.x * 34 + math.pi / 2) * (d.z > .55)
        return mix(o, k, sstep(.45, .80, s)), 0
    b.ellipsoid(HEAD_C, HEAD_R, 'head', o, seg=72, cfn=hc)
    for s in (1, -1):
        b.ellipsoid((s * .19, .01, 1.50), (.088, .045, .092), 'head', k, seg=18, rot=Matrix.Rotation(s * .45, 4, 'Y').to_euler())
        b.ellipsoid((s * .187, -.026, 1.495), (.052, .025, .058), 'head', cream, seg=14, rot=Matrix.Rotation(s * .45, 4, 'Y').to_euler())
        b.ellipsoid((s * .062, -.272, 1.185), (.078, .055, .058), 'head', cream, seg=16)
        for j in (-.12, .12):
            p = Vector((s * .125, -.275, 1.185)); b.tube([p, p + Vector((s * .10, .0, j * .16)), p + Vector((s * .19, .03, j * .34))], [.0045, .004, .002], lambda i, t: {'head': 1}, WHITE, seg=5)
    b.ellipsoid((0, -.318, 1.225), (.036, .024, .024), 'head', srgb('#e8707a'), seg=12)
    eyes(b, z=1.30, r=.043); smile(b, z=-.42, w=.16, out=.034)
    tail(b, .045, .04, o, lambda q, t, a: (k if math.sin(t * 34) > .25 or t > .9 else o, 0), 1.0, .22)
    return b


def bekan():
    f, face, grey = srgb('#a9602e'), srgb('#e2a47e'), srgb('#d8cfc0')
    fur = noise_mix(f, srgb('#7d421c'), 14, .7)
    b = Body(); torso(b, srgb('#2c5d63')); arms(b, grey, noise_mix(grey, srgb('#a89c8a'), 12, .7)); legs(b, grey, srgb('#ffcf40'), srgb('#2c5d63'), fur=noise_mix(grey, srgb('#a89c8a'), 12, .7))
    head(b, f, cfn=lambda p, d: (fur(p), 0))
    b.ellipsoid((0, -.12, 1.255), (.225, .17, .205), 'head', face, seg=28)
    # the famous nose
    b.ellipsoid((0, -.335, 1.20), (.066, .085, .118), 'head', srgb('#d98660'), seg=20, rot=Matrix.Rotation(-.35, 4, 'X').to_euler(), fn=lambda d: 1 - .28 * sstep(-.2, 1, d.z))
    for s in (1, -1):
        b.ellipsoid((s * .285, .0, 1.27), (.03, .05, .06), 'head', face, seg=12)
        b.ellipsoid((s * .026, -.36, 1.10), (.014, .012, .010), 'head', srgb('#8c4a30'), seg=8)
    eyes(b, x=.095, z=1.318, r=.038, y=-.272)
    brows(b, srgb('#6b3515'), z=.42, thick=.016, spread=.36); smile(b, z=-.62, w=.26, out=.012)
    b.ellipsoid((0, .03, 1.455), (.215, .205, .105), 'head', srgb('#7d421c'), seg=26)
    b.ellipsoid((0, .03, 1.075), (.225, .205, .075), 'head', grey, seg=26)
    tail(b, .032, .026, grey, None, 1.15, .16, puff=.02)
    return b


def tari():
    f, lt = srgb('#8d7462'), srgb('#d9c4a6'); fur = noise_mix(f, srgb('#5f4b40'), 15, .7)
    b = Body(); torso(b, srgb('#5b3b8c')); arms(b, f, fur); legs(b, f, srgb('#46d39a'), srgb('#5b3b8c'), fur=fur)
    head(b, f, cfn=lambda p, d: (mix(fur(p), lt, sstep(-.05, -.35, d.z) * sstep(.1, -.3, d.y)), 0))
    for s in (1, -1):
        p = Vector((s * .135, -.178, 1.30))
        rot = Matrix.Rotation(s * .42, 4, 'Z').to_euler()
        b.ellipsoid(p, (.142, .095, .142), 'head', lt, seg=24, rot=rot)
        b.ellipsoid(p + Vector((s * .012, -.032, 0)), (.122, .085, .122), 'eyes', srgb('#f29a2e'), seg=24, rot=rot)
        b.ellipsoid(p + Vector((s * .018, -.093, 0)), (.058, .034, .062), 'eyes', INK, seg=18, rot=rot)
        b.ellipsoid(p + Vector((s * .018 + .03, -.122, .034)), (.018, .01, .02), 'eyes', (1, 1, 1), seg=8)
        b.ellipsoid((s * .29, .03, 1.42), (.105, .035, .125), 'head', f, seg=20, rot=Matrix.Rotation(s * .7, 4, 'Y').to_euler())
        b.ellipsoid((s * .292, .004, 1.418), (.072, .022, .09), 'head', srgb('#e5a08a'), seg=16, rot=Matrix.Rotation(s * .7, 4, 'Y').to_euler())
    b.ellipsoid((0, -.292, 1.215), (.03, .03, .022), 'head', srgb('#5a3a32'), seg=12); smile(b, z=-.40, w=.16, out=.01)
    tail(b, .026, .02, srgb('#6b5548'), None, 1.25, .30, puff=.045)
    return b


def jambul():
    w, y, grey = srgb('#fbf8ef'), srgb('#ffc81f'), srgb('#4a4d57')
    b = Body(); torso(b, srgb('#e2603c')); arms(b, w); legs(b, srgb('#7b7f8a'), srgb('#e2603c'), srgb('#e2603c'))
    head(b, w)
    for s in (1, -1):
        cheek = surf(s * .78, -.12, -.006); b.ellipsoid(cheek, (.058, .024, .05), 'head', srgb('#ffd866'), seg=14, rot=Matrix.Rotation(s * .78, 4, 'Z').to_euler())
    # hooked beak
    b.tube([(0, -.235, 1.262), (0, -.315, 1.262), (0, -.368, 1.222), (0, -.372, 1.165)], [.072, .066, .044, .010], lambda i, t: {'head': 1}, grey, seg=18)
    b.ellipsoid((0, -.275, 1.185), (.045, .055, .032), 'head', srgb('#33353d'), seg=14)
    eyes(b, x=.125, z=1.315, r=.037, tall=1.1)
    for i in range(6):   # crest fan
        t = i / 5; a = -.75 + t * 1.55; l = .30 - .10 * abs(t - .45) * 2
        base = Vector((0, -.07 + .13 * t, 1.50)); dirv = Vector((0, math.sin(a), math.cos(a)))
        b.tube([base, base + dirv * l * .55, base + dirv * l * .9 + Vector((0, -.035, .01)), base + dirv * l + Vector((0, -.075, .0))], [.026, .034, .026, .006], lambda i, t: {'crest': 1}, y, seg=10, flat=1.5)
    tail(b, .05, .075, w, lambda q, t, a: (y if t > .72 else w, 0), .62, -.12)
    return b


# ------------------------------------------------------------------ people: a face, then hair, hats and so on to choose from
def face(mouth):
    b = Body(); S = Z['skin']
    b.ellipsoid(HEAD_C, HEAD_R, 'head', ONE, S, seg=36, fn=lambda d: 1 - .05 * sstep(-.35, -1, d.z) * abs(d.x))
    eyes(b, z=1.262, r=.041)
    for s in (1, -1):
        b.ellipsoid((s * .288, .0, 1.24), (.030, .044, .056), 'head', ONE, S, seg=12); b.ellipsoid((s * .300, -.008, 1.24), (.022, .028, .036), 'head', (.80, .66, .62), S, seg=10)
        p = surf(s * .62, -.20, -.008); b.ellipsoid(p, (.045, .018, .03), 'head', (1.12, .70, .66), S, seg=12, rot=Matrix.Rotation(s * .62, 4, 'Z').to_euler())
        if mouth != 'cool':
            pts = [surf(s * (.21 + .34 * t), .22 + .085 * math.sin(t * math.pi) + (.05 * (1 - t) if mouth == 'grin' else 0), .006) for t in (0, .25, .5, .75, 1)]
        else: pts = [surf(s * (.20 + .34 * t), .17 + .06 * t, .008) for t in (0, .25, .5, .75, 1)]
        b.tube(pts, [.008, .012, .013, .011, .006], lambda i, t: {'head': 1}, (.75, .75, .75), Z['hair'], seg=8)
    b.ellipsoid(surf(0, -.12, .004), (.022, .022, .017), 'head', (.93, .82, .78), S, seg=10)
    if mouth == 'smile': smile(b, w=.24)
    elif mouth == 'cool': pts = [surf(-.10 + .28 * t, -.40 + .07 * t * t, .003) for t in [i / 6 for i in range(7)]]; b.tube(pts, [.005, .008, .008, .008, .008, .008, .005], lambda i, t: {'head': 1}, INK, seg=8)
    else:
        c = surf(0, -.40, -.012); b.ellipsoid(c, (.070, .020, .042), 'head', srgb('#5a1f22'), seg=18, fn=lambda d: 1 - .55 * sstep(.05, .5, d.z)); b.ellipsoid(c + Vector((0, -.006, .006)), (.056, .017, .015), 'head', srgb('#fffdf4'), seg=14); b.ellipsoid(c + Vector((0, -.006, -.026)), (.034, .014, .013), 'head', srgb('#e2606a'), seg=12)
    return b


H = Z['hair']
def shell(b, line=.40, back=-.45, r=1.08, side=.9, zone=H, col=ONE, wave=0, dy=.008):
    """A cap of hair: outside the head above the hairline, inside it below."""
    def fn(d):
        ang = abs(math.atan2(d.x, -d.y)); cut = line + (back - line) * sstep(side, side + .55, ang) + wave * math.sin(ang * 9); return .93 + (r - .93) * sstep(cut - .08, cut + .10, d.z)
    b.ellipsoid(HEAD_C + Vector((0, dy, .012)), HEAD_R, 'head', col, zone, seg=72, fn=fn, cfn=lambda p, d: (tuple(x * (1 + .45 * sstep(.2, 1, d.z)) for x in col), zone)); b.trim()
def fringe(b, ks=(-.52, -.26, 0, .26, .52), az=.50, r=(.062, .03, .055), out=.012):
    for a in ks: b.ellipsoid(surf(a, az, out), r, 'head', ONE, H, seg=12, rot=Matrix.Rotation(a, 4, 'Z').to_euler())
def hair_crop():
    b = Body(); shell(b, .42, -.40, 1.075, 1.0)
    for i, a in enumerate((-.50, -.24, .04, .32)): b.ellipsoid(surf(a, .58, .018), (.080, .045, .050), 'head', (1.1, 1.1, 1.1), H, seg=14, rot=(Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(.35, 4, 'Y')).to_euler())
    return b
def hair_bob(): b = Body(); shell(b, .42, -.72, 1.10, .72); fringe(b); return b
def hair_bun():
    b = hair_bob(); b.ellipsoid((0, .12, 1.595), (.118, .114, .108), 'crest', (1.1, 1.1, 1.1), H, seg=20); b.tube([(math.cos(a) * .072, .115 + math.sin(a) * .068, 1.525) for a in [i * math.pi * 2 / 16 for i in range(17)]], [.020] * 17, lambda i, t: {'crest': 1}, ONE, Z['band'], seg=8, cap=False); return b
def hair_pony():
    b = Body(); shell(b, .44, -.36, 1.065, .95); fringe(b, (-.42, -.16, .14), .56, (.075, .03, .045), .010)
    b.tube([(0, .245, 1.385), (0, .345, 1.43), (0, .425, 1.37), (0, .450, 1.24), (0, .435, 1.10), (0, .410, .99)], [.045, .062, .082, .084, .062, .014], lambda i, t: {'pony': 1}, (1.05, 1.05, 1.05), H, seg=16)
    b.tube([(0, .255 + math.cos(a) * .02 + .012, 1.392 + math.sin(a) * .058) if False else (math.cos(a) * .052, .285 - math.sin(a) * .022, 1.402 + math.sin(a) * .048) for a in [i * math.tau / 14 for i in range(15)]], [.017] * 15, lambda i, t: {'pony': 1}, ONE, Z['band'], seg=8, cap=False); return b
def hair_curly():
    b = Body(); shell(b, .36, -.55, 1.06, .85); rnd = random.Random(5); n = 74
    for i in range(n):
        z = 1 - (i + .5) / n * 1.42; a = i * 2.39996; r = math.sqrt(max(0, 1 - z * z)); d = Vector((r * math.cos(a), r * math.sin(a), z)); ang = abs(math.atan2(d.x, -d.y)); lim = .34 + (-.42 - .34) * sstep(.75, 1.3, ang)
        if d.z < lim: continue
        s = rnd.uniform(.068, .086); o = len(b.f); b.ellipsoid(HEAD_C + Vector((d.x * .318, d.y * .30 + .01, d.z * .325 + .012)), (s, s, s), 'head', (1 + .25 * max(0, d.z),) * 3, H, seg=16); mid = HEAD_C + Vector((d.x * .318, d.y * .30 + .01, d.z * .325 + .012)); b.f[o:] = [f for f in b.f[o:] if any((b.v[k] - mid).dot(d) > -.25 * s for k in f)]
    return b
def hair_long():
    b = Body(); shell(b, .43, -.80, 1.10, .74); fringe(b, (-.56, -.32, .36, .58), .47, (.070, .03, .062))
    b.ellipsoid((0, .165, 1.10), (.250, .105, .300), {'pony': .65, 'head': .35}, ONE, H, seg=28, fn=lambda d: 1 + .02 * math.sin(d.x * 20)); return b
def hair_spiky():
    b = Body(); shell(b, .42, -.42, 1.06, 1.0); rnd = random.Random(3)
    for i in range(22):
        z = .98 - i * .034; a = i * 2.39996 + .4; r = math.sqrt(max(0, 1 - z * z)); d = Vector((r * math.cos(a), r * math.sin(a) * .95, z)).normalized()
        if d.y < -.45 and d.z < .55: continue
        base = HEAD_C + Vector((d.x * .27, d.y * .26, d.z * .26)); up = (d + Vector((0, -.25, .55))).normalized(); l = rnd.uniform(.12, .17); b.tube([base, base + up * l * .55, base + up * l + Vector((0, -.02, 0))], [.066, .044, .006], lambda i, t: {'head': 1}, (1.08, 1.08, 1.08), H, seg=10)
    return b
def hair_hijab():
    b = Body(); g = lambda d: .92 + .195 * (1 - sstep(.77, .90, -d.y * .97 + .02 - .10 * max(0, -d.z)))   # everything but the face
    b.ellipsoid(HEAD_C + Vector((0, .014, .004)), HEAD_R, 'head', ONE, H, seg=96, fn=g)
    b.tube([surf(math.sin(a) * .66, .02 + math.cos(a) * .62, .020) for a in [i * math.tau / 36 for i in range(37)]], [.015] * 37, lambda i, t: {'head': 1}, (.88, .88, .88), H, seg=8, cap=False)
    b.trim(); return b


def hat_visor():
    b = Body(); C = Z['hat']; ring = [HEAD_C + Vector((math.sin(a) * (HEAD_R.x + .034), -math.cos(a) * (HEAD_R.y + .036) + .008, .125 + .03 * (1 - math.cos(a)) * .5)) for a in [i * 2 * math.pi / 40 for i in range(41)]]
    b.tube(ring, [.026] * 41, lambda i, t: {'head': 1}, ONE, C, seg=10, cap=False); brim(b, 1); return b
def brim(b, s, z=1.402, col=(.86, .86, .86)):
    if s > 0: b.ellipsoid((0, -.315, z), (.205, .165, .018), 'head', ONE, Z['hat'], seg=26, rot=Matrix.Rotation(.20, 4, 'X').to_euler(), fn=lambda d: Vector((0, 0, -.05 * d.x * d.x)))
    else: b.ellipsoid((0, .36, 1.36), (.18, .15, .02), 'head', col, Z['hat'], seg=24, rot=Matrix.Rotation(.30, 4, 'X').to_euler(), fn=lambda d: Vector((0, 0, -.05 * d.x * d.x)))
def cap(back):
    b = Body(); k = 1 if back else -1; fn = lambda d: .9 + .245 * sstep(.20, .30, d.z - .10 * d.y * k)
    b.ellipsoid(HEAD_C + Vector((0, .008, .008)), HEAD_R, 'head', ONE, Z['hat'], seg=44, fn=fn, cfn=lambda p, d: ((.80, .80, .80) if min(abs(math.sin(math.atan2(d.x, d.y) * 3)), 1) < .07 and d.z < .97 else ONE, Z['hat'])); b.ellipsoid((0, .008, 1.592), (.026, .026, .017), 'head', (.8, .8, .8), Z['hat'], seg=10); brim(b, -1 if back else 1, 1.375); return b
def hat_cap(): return cap(False)
def hat_capback(): return cap(True)
def hat_headband():
    b = Body(); ring = [HEAD_C + Vector((math.sin(a) * (HEAD_R.x + .018), -math.cos(a) * (HEAD_R.y + .020) + .008, .120 + .012 * (1 - math.cos(a)))) for a in [i * math.tau / 40 for i in range(41)]]; b.tube(ring, [.036] * 41, lambda i, t: {'head': 1}, ONE, Z['hat'], seg=10, cap=False, flat=1); return b
def hat_bucket():
    b = Body(); prof = [(1.355, .335, .325, .008), (1.362, .425, .410, .004), (1.380, .428, .413, .004), (1.440, .325, .312, .008), (1.520, .285, .272, .008), (1.585, .262, .250, .008), (1.606, .235, .222, .008), (1.612, .02, .02, .008)]
    b.lathe(prof, lambda z: {'head': 1}, lambda p, a: ((.84, .84, .84) if 1.425 < p.z < 1.445 else ONE, Z['hat']), seg=44); return b


def glasses(kind):
    b = Body(); dark = srgb('#171a24')
    if kind == 'sport':
        for t in range(13):
            pass
        pts = [surf(-.92 + 1.84 * i / 16, -.035, .030) for i in range(17)]; b.tube(pts, [.030 + .022 * math.sin(math.pi * i / 16) for i in range(17)], lambda i, t: {'head': 1}, srgb('#22304a'), seg=14); b.tube([p + Vector((0, 0, .050)) for p in pts], [.011] * 17, lambda i, t: {'head': 1}, ONE, Z['band'], seg=8)
    else:
        for s in (1, -1):
            c = surf(s * .37, -.03, .034); rot = Matrix.Rotation(s * .37, 3, 'Z'); r = .078; ring = [c + rot @ Vector((math.cos(a) * r, 0, math.sin(a) * r * (.94 if kind == 'round' else .84))) for a in [i * math.tau / 24 for i in range(25)]]; b.tube(ring, [.010 if kind == 'round' else .012] * 25, lambda i, t: {'head': 1}, dark, seg=8, cap=False)
            if kind == 'sun': b.ellipsoid(c, (r, .012, r * .84), 'head', srgb('#0e1420'), seg=20, rot=Matrix.Rotation(s * .37, 4, 'Z').to_euler()); b.ellipsoid(c + rot @ Vector((-.022, -.010, .024)), (.022, .006, .012), 'head', srgb('#5d7390'), seg=10, rot=Matrix.Rotation(s * .37, 4, 'Z').to_euler())
            b.tube([c + rot @ Vector((s * r, 0, .01)), surf(s * .95, .02, .022), surf(s * 1.45, .02, .018)], [.009] * 3, lambda i, t: {'head': 1}, dark, seg=8)
        b.tube([surf(-.12, .0, .040), surf(0, .03, .044), surf(.12, .0, .040)], [.009] * 3, lambda i, t: {'head': 1}, dark, seg=8)
    return b


def beard(full):
    b = Body()
    for s in (1, -1): b.tube([surf(s * .02, -.235, .012), surf(s * .13, -.25, .016), surf(s * .25, -.32, .006)], [.017, .018, .005], lambda i, t: {'head': 1}, ONE, H, seg=10)
    if full:
        def fn(d): ang = abs(math.atan2(d.x, -d.y)); lip = 1 - sstep(.24, .48, math.hypot(d.x / .9, (d.z + .37) / .62)) ; k = (1 - sstep(-.46 + .46 * sstep(.35, 1.15, ang), -.22 + .46 * sstep(.35, 1.15, ang), d.z)) * (1 - sstep(1.20, 1.50, ang)); return .93 + .125 * k * (1 - lip)
        b.ellipsoid(HEAD_C + Vector((0, 0, -.004)), HEAD_R, 'head', ONE, H, seg=96, fn=fn); b.trim()
    return b


def racket():
    b = Body(); N = 44; K = Z['racket']
    ring = lambda k: Vector((math.sin(k) * .122, 0, .455 - math.cos(k) * .152)); W = lambda i, t: {'racket': 1}
    b.tube([ring(i * 2 * math.pi / N) for i in range(N + 1)], [.0135] * (N + 1), W, ONE, K, seg=8, cap=False, flat=1.5)
    for s in (1, -1): b.tube([(0, 0, .17), (s * .022, 0, .23), (s * .062, 0, .328)], [.012, .010, .011], W, ONE, K, seg=8)
    b.tube([(0, 0, -.075), (0, 0, -.01), (0, 0, .09), (0, 0, .18)], [.0195, .0175, .0165, .013], W, INK, seg=12); b.ellipsoid((0, 0, -.078), (.024, .024, .012), 'racket', ONE, K, seg=12); st = srgb('#fdfbe8')
    for i in range(-4, 5): x = i * .025; h = .148 * math.sqrt(max(0, 1 - (x / .120) ** 2)); b.tube([(x, 0, .455 - h), (x, 0, .455 + h)], [.0022] * 2, W, st, seg=4, cap=False)
    for i in range(-5, 6): z = i * .026; h = .118 * math.sqrt(max(0, 1 - (z / .149) ** 2)); b.tube([(-h, 0, .455 + z), (h, 0, .455 + z)], [.0022] * 2, W, st, seg=4, cap=False)
    # the handle runs through the closed right hand
    a, t = Vector((-ARM.x, ARM.y, 0)), Vector((0, 0, 1)); d = (t * math.cos(GRIP) + a * math.sin(GRIP)).normalized(); n = Vector((-PALM_N.x, PALM_N.y, 0)); o = Vector(BONES['racket'][1]); side = n.cross(d); b.v = [o + side * p.y + d * p.z + n * p.x for p in b.v]; b.game = True; return b


# ------------------------------------------------------------------ parts in game space
class Part:
    def __init__(self, name, v, f, c, z, w): self.name, self.v, self.f, self.c, self.z, self.w = name, [Vector(map(float, p)) for p in v], [tuple(map(int, q)) for q in f], c, z, w


def from_old(name, b, coat=False):
    keep = (WHITE, INK, ONE, (1, 1, 1)); z = [(Z['coat'] if coat and m == 0 and c not in keep and 'eyes' not in w else m) for c, m, w in zip(b.c, b.m, b.w)]
    v = b.v if getattr(b, 'game', False) else [old_to_game(p, w) for p, w in zip(b.v, b.w)]; return Part(name, v, b.f, b.c, z, b.w)


def join(name, *ps):
    v, f, c, z, w = [], [], [], [], []
    for p in ps: o = len(v); v += p.v; f += [tuple(i + o for i in q) for q in p.f]; c += p.c; z += p.z; w += p.w
    return Part(name, v, f, c, z, w)


bpy.ops.wm.read_factory_settings(use_empty=True)
MAT = bpy.data.materials.new('toon'); MAT.use_nodes = True; nt = MAT.node_tree; bs = nt.nodes['Principled BSDF']; at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'Col'; nt.links.new(at.outputs['Color'], bs.inputs['Base Color'])
WT = sc.Weights(); A, S0 = np.array(ARM[:]), np.array(SHOULDER[:]); LEN = UPPER + FORE
mir = lambda p: np.where(p[..., :1] < 0, sc.flip(p), p)


def sculpted(name, field, lo, hi, vox, zone, col=ONE, planes=None, lip=.012, cfn=None, both=False, wfn=None, seams=None, pre=None):
    v, q = sc.mesh(field, lo, hi, vox)
    if pre: v, q = sc.cut(v, q, pre, 0, False)
    if planes: v, q = sc.cut(v, q, planes, lip)
    if seams: v, q = sc.cut(v, q, seams, 0, False)      # an edge loop exactly where two colours meet
    v = np.asarray(v, 'f8')
    if both: n = len(v); v = np.concatenate([v, v * [-1, 1, 1]]); q = [tuple(x) for x in q] + [tuple(int(i) + n for i in x)[::-1] for x in q]
    c, z = [], []
    for p in v: a = cfn(p) if cfn else (col, zone); c.append(a[0]); z.append(a[1])
    w = [wfn(p) if wfn else WT.at(p) for p in v]
    if len(set(z)) > 1:                                  # every face has one colour zone; points on a border are doubled
        v = list(v); twin = {}; out = []
        for f in q:
            a = cfn(sum(v[int(i)] for i in f) / len(f)); g = []
            for i in map(int, f):
                if z[i] != a[1]:
                    if (i, a[1]) not in twin: twin[i, a[1]] = len(v); v.append(v[i]); c.append(a[0]); z.append(a[1]); w.append(w[i])
                    i = twin[i, a[1]]
                g.append(i)
            out.append(tuple(g))
        q = out
    return Part(name, v, q, c, z, w)


def along(p): return float((np.array([abs(p[0]), p[1], p[2]]) - S0) @ A)     # distance down the arm


def limb_colour(b):
    """Fur patterns were written for hanging arms and straight legs; feed them matching coordinates."""
    def f(p):
        t = along(p); arm = abs(p[0]) > .17 and p[1] > .60
        q = Vector((.205 * np.sign(p[0]), -p[2], .90 - .92 * t)) if arm else Vector((p[0], -p[2], p[1] * .75)); return (b.arm if arm else b.leg)(q), Z['coat']
    return f


OPEN = lambda p: np.maximum(np.maximum(sc.person(p), np.where(np.abs(p[..., 0]) > .28, (np.abs(p[..., 0]) - .158) * A[0] - (p[..., 1] - 1.118) * .678 - (LEN - .012), -1.)), .092 - p[..., 1])   # stops inside wristbands and socks
def hidden(p): r = math.hypot(p[0], p[2] + .004); return .60 < p[1] < 1.10 and abs(p[0]) < .150 - .3 * max(0, p[1] - 1.0) and not (p[1] < .70 and abs(p[0]) > .15)
def body(name, cfn=None):
    p = sculpted(name, OPEN, (-.56, .06, -.18), (.56, 1.34, .19), .0115, Z['skin'], cfn=cfn); keep = [not hidden(x) for x in p.v]; fs = [q for q in p.f if any(keep[i] for i in q)]; used = sorted({i for q in fs for i in q}); m = {o: i for i, o in enumerate(used)}
    p = Part(name, [p.v[i] for i in used], [tuple(m[i] for i in q) for q in fs], [p.c[i] for i in used], [p.z[i] for i in used], [p.w[i] for i in used]); return p
def hands(name, cfn=None): return sculpted(name, lambda p: np.maximum(sc.hand(p), -((p @ A.astype('f4')) - (S0 @ A) - LEN + .035)), (.42, .62, -.10), (.66, .84, .12), .0062, Z['skin'], both=True, cfn=(lambda p: (cfn(p)[0], Z['coat'])) if cfn else None)
def bands(name='bands'):
    a = lambda k: S0 + A * (LEN - .012 + k); prof = [(-.030, .034), (-.026, .0405), (.0, .042), (.020, .0405), (.024, .033)]; b = Body()
    for s, S in ((1, 'L'), (-1, 'R')): b.tube([(a(k)[0] * s, a(k)[1], a(k)[2]) for k, _ in prof], [r for _, r in prof], lambda i, t, S=S: {'fore' + S: 1}, ONE, Z['band'], cap=False, seg=20)
    b.game = True; return from_old(name, b)


def on_arm(p, k=0):
    """Close to the arm's own line, so the side of the chest is never taken for a sleeve."""
    q = np.array([p[0] * k if k else abs(p[0]), p[1], p[2]]) - S0; return q[0] > -.05 and float(np.linalg.norm(q - A * (q @ A))) < .088


def shirt(sleeve):
    g = .013; prof = [(.772, .158, .120, -.004), (.800, .152, .118, -.004), (.865, .147, .111, .001), (.945, .150, .112, .003), (1.040, .163, .118, .005), (1.095, .160, .109, .002), (1.138, .134, .094, -.004), (1.172, .086, .077, -.006), (1.215, .058, .062, -.006), (1.30, .058, .062, -.006)]
    s = np.array(sc.J['armL']); n = np.array([A[0], A[1], 0.]); L = sleeve or .02; end = s + n * L
    def f(p):
        q = mir(p); d = sc.column(p, prof, 2.3); r0, r1 = (.064, .068) if sleeve < .3 else (.064, .046); d = sc.smin(d, sc.cone(q, s - [.02, .006, 0], s + n * .10, .061, .064), .075)
        if sleeve > .3: d = sc.smin(d, sc.cone(q, s, sc.J['foreL'], .069, .058), .03); d = sc.smin(d, sc.cone(q, sc.J['foreL'], end + n * .04, .058, .046), .03)
        else: d = sc.smin(d, sc.cone(q, s, end + n * .05, r0, r1 + .004), .04)
        return sc.smin(d, sc.cone(q, (.055, 1.060, .068), (.095, 1.075, .054), .034, .030), .07)
    return f, s, n, L, end


def tee(sleeve):
    """sleeve: how far down the arm the cloth goes, 0 for none"""
    f, s, n, L, end = shirt(sleeve)
    if sleeve: cuts = [(end * [k, 1, 1], n * [k, 1, 1], (lambda c, k=k: on_arm(c, k))) for k in (1, -1)]
    else: cuts = [((.128 * k, 1.12, 0), (.90 * k, .30, 0), (lambda c, k=k: c.x * k > .02)) for k in (1, -1)]
    cuts += [((0, .790, 0), (0, -1, 0), None), *[((0, 1.176, 0), (-.27 * k, 1, -.32), (lambda c, k=k: c.x * k > -1e-4 and abs(c.x) < .135)) for k in (1, -1)]]
    def colour(p):
        if abs(p[0]) < .092 and abs(p[2]) < .115 and p[1] > 1.154 + .32 * p[2] + .27 * abs(p[0]): return ONE, Z['trim']
        if sleeve and on_arm(p) and along(p) > L - .020: return ONE, Z['trim']
        if not sleeve and abs(p[0]) * .90 + (p[1] - 1.12) * .30 > .128 * .90 - .012: return ONE, Z['trim']
        return ONE, Z['shirt']
    return sculpted({0: 'top_tank', .135: 'top_tee', .45: 'top_long'}[sleeve], f, (-.56, .74, -.18), (.56, 1.26, .19), .0115, Z['shirt'], planes=cuts, cfn=colour, seams=[((s + n * (L - .020)) * [k, 1, 1], n * [k, 1, 1], (lambda c, k=k: on_arm(c, k))) for k in (1, -1)] * bool(sleeve) + [((.1147 * k, 1.12, 0), (.9 * k, .3, 0), (lambda c, k=k: c.x * k > .05 and c.y > .95)) for k in (1, -1)] * (not sleeve) + [((0, 1.154, 0), (-.27 * k, 1, -.32), (lambda c, k=k: c.x * k > -1e-4 and math.hypot(c.x, c.z + .006) < .13)) for k in (1, -1)] + [((.092 * k, 1.15, 0), (k, 0, 0), (lambda c, k=k: c.x * k > .04 and c.y > 1.12)) for k in (1, -1)], pre=[((0, 1.1, 0), (1, 0, 0), lambda c: c.y > 1.06)])


def scarf():
    """The part of the headscarf that lies over neck, shoulders and chest."""
    f, s, _, _, _ = shirt(.135); fold = lambda p: ((.93 + .07 * math.sin(math.atan2(p[2], p[0]) * 7 + p[1] * 40),) * 3, Z['hair']); smax = lambda a, b, k: -sc.smin(-a, -b, k)
    def g(p):
        d = sc.smin(f(p) - .017, sc.cone(p, (0, 1.13, .004), (0, 1.30, .006), .092, .118), .07); arm = (np.abs(p[..., 0]) - s[0]) * A[0] + (p[..., 1] - s[1]) * A[1] - .085
        return smax(smax(d, arm, .02), 1.020 + .35 * p[..., 2] - p[..., 1], .02)
    return sculpted('scarf', g, (-.40, .90, -.22), (.40, 1.40, .24), .0115, Z['hair'], planes=[((0, 1.315, 0), (0, 1, 0), None)], cfn=fold)


def pelvis(p, g): return sc.column(p, [(.680, .080, .075, -.004), (.725, .128 + g, .104 + g, -.006), (.785, .137 + g, .108 + g, -.008), (.868, .116 + g, .089 + g, .002), (.905, .112 + g, .086 + g, .002)], 2.25)
def bottoms(kind):
    g = .010; h, k, a = (np.array(sc.J[j]) for j in ('legL', 'shinL', 'footL')); hem = {'shorts': .525, 'pants': .112, 'skirt': .60}[kind]
    def f(p):
        q = mir(p); d = pelvis(p, g); r = {'shorts': (.098, .085), 'pants': (.093, .062), 'skirt': (.086, .060)}[kind]; d = sc.smin(d, sc.cone(q, h + [.006, -.03, 0], k, *r), .025); d = sc.smin(d, sc.cone(q, (.060, .762, -.052), (.070, .735, -.050), .062, .056), .085)
        if kind == 'pants': d = sc.smin(d, sc.cone(q, k + [0, .01, .003], k + (a - k) * .35 + [0, 0, -.010], .060, .064), .03); d = sc.smin(d, sc.cone(q, k + (a - k) * .35 + [0, 0, -.010], a, .063, .050), .03)
        return np.maximum(d, np.minimum(.005 - q[..., 0], .668 - p[..., 1]))      # two separate legs below the crotch
    lace = lambda p: (ONE, Z['trim']) if kind == 'shorts' and abs(p[0]) > .128 and abs(p[2]) < .022 and p[1] < .80 else (ONE, Z['bottoms']); seams = [((0, 0, z), (0, 0, 1), lambda c: abs(c.x) > .1) for z in (-.022, .022)] * (kind == 'shorts')
    p = sculpted('bot_' + kind, f, (-.30, .06, -.20), (.30, .93, .20), .0115, Z['bottoms'], planes=[((0, hem, 0), (0, -1, 0), None), ((0, .885, 0), (0, 1, 0), None)], cfn=lace, seams=seams)
    if kind != 'skirt': return p
    b = Body(); rows = [(.845, .131, .104), (.80, .164, .130), (.74, .194, .156), (.67, .212, .178), (.60, .229, .198), (.555, .240, .209), (.552, .228, .197)]; rings = []; n = 66
    for y, rx, rz in rows:
        ring = []
        for i in range(n):
            t = math.tau * i / n; w = 1 + .045 * math.sin(t * 11) * sstep(.84, .66, y); q = Vector((math.cos(t) * rx * w, y, math.sin(t) * rz * w)); lg = sstep(.82, .55, y) * .78; side = sstep(-.5, .5, q.x / .16)
            ring.append(b.add(q, (.86 + .14 * (w - .955) / .09,) * 3, Z['trim'] if y < .5535 + .02 and y > .54 and False else Z['bottoms'], {'hips': 1 - lg, 'legL': lg * side, 'legR': lg * (1 - side)}))
        rings.append(ring)
    b.grid(rings); inner = [[b.add(b.v[i] * 1 - Vector((b.v[i][0], 0, b.v[i][2])) * .012, (.7,) * 3, Z['bottoms'], b.w[i]) for i in r] for r in rings]; b.grid([r[::-1] for r in inner]); b.game = True; sk = from_old('x', b); return join('bot_skirt', p, sk)


def shoes():
    def colour(p):
        if p[1] < .024: return (.96, .96, .93), Z['white']
        if p[1] > .112: return (.96, .96, .93), Z['white']
        if p[2] > -.01 and p[1] > .070 and abs(abs(p[0]) - .126) < .020: return (.95, .95, .93), Z['white']
        if p[2] < -.052 and p[1] > .06: return (.82, .82, .82), Z['shoes']
        return ONE, Z['shoes']
    def f(p): a = sc.J['footL']; return np.minimum(sc.shoe(p), np.maximum(sc.cone(p, a + [0, 0, 0], a + [-.003, .085, .004], .044, .047), p[..., 1] - .158))
    return sculpted('shoes', f, (.05, -.01, -.13), (.21, .17, .18), .0085, Z['shoes'], both=True, cfn=colour, seams=[((0, y, 0), (0, 1, 0), None) for y in (.024, .112)] + [((x, 0, 0), (1, 0, 0), lambda c: c.y > .05) for x in (.106, .146)] + [((0, .070, 0), (0, 1, 0), lambda c: c.z > -.02)])


# ------------------------------------------------------------------ build
SPECIES = dict(komo=komo, otan=otan, loreng=loreng, bekan=bekan, tari=tari, jambul=jambul)
parts = [body('body_human'), hands('hands_human'), bands(), tee(0), tee(.135), tee(.45), bottoms('shorts'), bottoms('skirt'), bottoms('pants'), shoes(), from_old('racket', racket())]
parts[0] = join('body_human', parts[0], parts[1]); parts.pop(1)
parts += [from_old('face_' + k, face(k)) for k in ('smile', 'grin', 'cool')]
parts += [from_old('hair_' + k, globals()['hair_' + k]()) for k in ('crop', 'bob', 'bun', 'pony', 'long', 'curly', 'spiky')] + [join('hair_hijab', from_old('x', hair_hijab()), scarf())]
parts += [from_old('hat_' + k, globals()['hat_' + k]()) for k in ('visor', 'cap', 'capback', 'headband', 'bucket')]
parts += [from_old('eyewear_' + k, glasses(k)) for k in ('round', 'sun', 'sport')] + [from_old('beard_moustache', beard(False)), from_old('beard_full', beard(True))]
for n, fn in SPECIES.items():
    b = fn(); cf = limb_colour(b); parts.append(join('body_' + n, body('x', cf), hands('y', cf))); parts.append(from_old('head_' + n, b, True))
    if n == 'jambul':
        q = Body()
        for s in (1, -1):
            for j in range(4): c = S0 + A * (UPPER * .75 + .075 * j) + np.array([-.02, -.045, -.02]); q.ellipsoid((c[0] * s, c[1], c[2]), (.030, .062, .020), 'fore' + ('L' if s > 0 else 'R'), srgb('#fbf8ef'), Z['coat'], seg=12, rot=Matrix.Rotation(s * -.75, 4, 'Z').to_euler())
        q.game = True; parts[-2] = join('body_jambul', parts[-2], from_old('x', q))
P = {p.name: p for p in parts}


def normals(p):
    n = [Vector() for _ in p.v]
    for f in p.f:
        a = Vector()
        for i in range(1, len(f) - 1): a += (p.v[f[i]] - p.v[f[0]]).cross(p.v[f[i + 1]] - p.v[f[0]])
        for i in f: n[i] += a
    key = [tuple(round(c, 5) for c in x) for x in p.v]; tot = {}
    for k, x in zip(key, n): tot[k] = tot.get(k, Vector()) + x
    n = [tot[k] if x.dot(tot[k]) > .3 * x.length * tot[k].length else x for k, x in zip(key, n)]      # doubled points still shade as one surface
    return [x.normalized() if x.length > 1e-12 else Vector((0, 1, 0)) for x in n]


def shade(p, others, dist=.28, samples=36, strength=.60):
    v, f = [], []
    for q in {id(x): x for x in (p, *others)}.values(): o = len(v); v += q.v; f += [tuple(i + o for i in k) for k in q.f]
    bvh = BVHTree.FromPolygons(v, f); rnd = random.Random(4); dirs = []
    while len(dirs) < samples:
        d = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))
        if .1 < d.length < 1: dirs.append(d.normalized())
    out = []
    for x, n in zip(p.v, normals(p)):
        occ = tot = 0; o = x + n * .005
        for d in dirs:
            k = d.dot(n); d = -d if k < 0 else d; k = abs(k); tot += k; h = bvh.ray_cast(o, d, dist)
            if h[0] is not None: occ += k * (1 - h[3] / dist)
        out.append(max(.34, (1 - strength * 1.3 * occ / tot) * (.94 + .06 * n.y)))
    # a soft pass, so shading never looks speckled
    at = {}; same = [at.setdefault(tuple(round(c, 5) for c in x), i) for i, x in enumerate(p.v)]; nb = [set() for _ in p.v]      # doubled points on a colour border count as one
    for q in p.f:
        for i in q: nb[same[i]].update(same[j] for j in q if same[j] != same[i])
    for _ in range(4 if p.name.startswith(('top', 'bot')) else 2): out = [(out[same[i]] + sum(out[j] for j in nb[same[i]])) / (1 + len(nb[same[i]])) for i in range(len(out))]
    p.c = [tuple(min(1, x * a * .82) for x in c) for c, a in zip(p.c, out)]    # .82 leaves room for shades above one


ctx = lambda *n: [P[i] for i in n]
for p in parts:
    k = p.name.split('_')[0]; dress = ctx('top_tee', 'bot_shorts', 'shoes', 'bands'); o = {'body': dress + ctx('face_smile'), 'top': ctx('body_human', 'bot_shorts', 'face_smile'), 'bot': ctx('body_human', 'top_tee'), 'hair': ctx('face_smile', 'top_tee'), 'hat': ctx('face_smile'), 'eyewear': [], 'beard': ctx('face_smile'), 'face': ctx('top_tee'), 'head': ctx('top_tee'), 'shoes': ctx('body_human'), 'bands': [], 'racket': []}[k]; shade(p, o)

ad = bpy.data.armatures.new('rig'); arm = bpy.data.objects.new('rig', ad); bpy.context.collection.objects.link(arm); bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
for n in ORDER:
    par, h = BONES[n]; e = ad.edit_bones.new(n); h = Vector((h[0], -h[2], h[1])); e.head = h; e.tail = h + Vector((0, 0, .08)); e.roll = 0
    if par: e.parent = ad.edit_bones[par]
bpy.ops.object.mode_set(mode='OBJECT'); objs = []; total = 0
for p in parts:
    me = bpy.data.meshes.new(p.name); me.from_pydata([(v.x, -v.z, v.y) for v in p.v], [], p.f); me.validate(); me.update(); col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); col.data.foreach_set('color', np.array([(*c, 1) for c in p.c], 'f4').ravel()); me.color_attributes.active_color = col; uv = me.uv_layers.new(name='UVMap')
    for l in me.loops: uv.data[l.index].uv = ((p.z[l.vertex_index] + .5) / 16, .5)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); ob = bpy.data.objects.new(p.name, me); bpy.context.collection.objects.link(ob); me.materials.append(MAT); gs = {}
    for i, w in enumerate(p.w):
        for b, x in w.items():
            if x > 0:
                if b not in gs: gs[b] = ob.vertex_groups.new(name=b)
                gs[b].add([i], x, 'REPLACE')
    ob.parent = arm; ob.modifiers.new('Armature', 'ARMATURE').object = arm; objs.append(ob); total += len(p.v); print('CHAR', p.name, len(p.v), 'verts')
print('CHAR total', total)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'characters.glb'), export_format='GLB', use_selection=True, export_animations=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_yup=True, export_skins=True, export_materials='EXPORT')
print('EXPORTED')
