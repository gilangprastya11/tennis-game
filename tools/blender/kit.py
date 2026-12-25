"""Shared scenery kit: materials, mesh builder, props, baking. Used by the venue scripts next to it.
Blender axes: x right, y along the court, z up.
"""
import bpy, sys, math, os, random, time
import numpy as np
from mathutils import Vector, Matrix, noise

argv = sys.argv[sys.argv.index('--') + 1:]
OUT = os.path.abspath(argv[0])
DRAFT = '--draft' in argv
FONT = os.path.abspath(argv[argv.index('--font') + 1]) if '--font' in argv else None
os.makedirs(OUT, exist_ok=True)
T0 = time.time()
R = random.Random(11)
WATER = -1.7
CLAY_X, CLAY_Y, DECK_X, DECK_Y = 9.3, 18.6, 12.9, 21.6      # half extents
TAU = math.tau


def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)


# ------------------------------------------------------------------ materials
MATS = {}
GLOW = 2.6


def mat(col, kind='paint'):
    key = (col, kind)
    if key in MATS: return MATS[key]
    m = bpy.data.materials.new(f'{kind}_{col}'); m.use_nodes = True; nt = m.node_tree; N, L = nt.nodes, nt.links
    N.clear(); out = N.new('ShaderNodeOutputMaterial'); bs = N.new('ShaderNodeBsdfDiffuse'); L.new(bs.outputs[0], out.inputs[0])
    base = srgb(col)
    if kind == 'glow':                                      # lamps, neon, lit windows
        em = N.new('ShaderNodeEmission'); em.inputs[0].default_value = (*base, 1); em.inputs[1].default_value = GLOW; L.new(em.outputs[0], out.inputs[0]); MATS[key] = m; return m

    def math_(op, a, b=None, clamp=False):
        n = N.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
        for i, v in enumerate((a, b)):
            if v is None: continue
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: L.new(v, n.inputs[i])
        return n.outputs[0]

    def mixc(f, a, b):
        n = N.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.clamp_factor = True
        if isinstance(f, (int, float)): n.inputs[0].default_value = f
        else: L.new(f, n.inputs[0])
        for i, v in ((6, a), (7, b)):
            if isinstance(v, tuple): n.inputs[i].default_value = (*v[:3], 1)
            else: L.new(v, n.inputs[i])
        return n.outputs[2]

    def nz(vec, scale, detail=3, rough=.55):
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough
        L.new(vec, n.inputs['Vector']); return n.outputs[0]

    def scaled(vec, s):
        n = N.new('ShaderNodeVectorMath'); n.operation = 'MULTIPLY'; L.new(vec, n.inputs[0]); n.inputs[1].default_value = s; return n.outputs[0]

    def ramp(v, a, b): return math_('MULTIPLY', math_('SUBTRACT', v, a), 1 / (b - a), True)

    loc = N.new('ShaderNodeAttribute'); loc.attribute_name = 'loc'; loc = loc.outputs['Vector']
    tint = N.new('ShaderNodeAttribute'); tint.attribute_name = 'tint'; tint = tint.outputs['Fac']
    geo = N.new('ShaderNodeNewGeometry'); pos = geo.outputs['Position']; pt = geo.outputs['Pointiness']
    dk = lambda k: tuple(x * k for x in base)
    lt = lambda k: tuple(min(1, x + (1 - x) * k) for x in base)
    c = base
    if kind in ('wood', 'paint'):
        grain = nz(scaled(loc, (1.1, 15, 15)), 1.6, 4, .6)
        if kind == 'wood':
            c = mixc(ramp(grain, .36, .66), dk(.52), lt(.13)); knots = nz(scaled(loc, (1.6, 5, 5)), 1.1, 1)
            c = mixc(ramp(knots, .66, .76), c, dk(.42))
        else:
            c = mixc(ramp(grain, .3, .72), dk(.80), lt(.06)); worn = nz(scaled(loc, (1.6, 7, 7)), 1.3, 5, .7)
            c = mixc(math_('MULTIPLY', ramp(worn, .60, .67), .75), c, srgb('#c79a66'))
    elif kind == 'thatch':
        a = nz(scaled(loc, (2, 42, 42)), 1.0, 3, .7); b = nz(pos, 1.4, 3)
        c = mixc(ramp(a, .32, .68), dk(.42), lt(.22)); c = mixc(math_('MULTIPLY', ramp(b, .4, .7), .45), c, srgb('#8a6a35'))
    elif kind == 'tile':
        a = nz(pos, 5, 4, .6); c = mixc(ramp(a, .3, .7), dk(.66), lt(.10)); c = mixc(math_('MULTIPLY', ramp(nz(pos, 1.1, 2), .55, .72), .4), c, srgb('#7a4632'))
    elif kind == 'leaf':
        s = N.new('ShaderNodeSeparateXYZ'); L.new(loc, s.inputs[0]); c = mixc(ramp(s.outputs[0], 0, 1), dk(.62), lt(.14)); c = mixc(math_('MULTIPLY', ramp(nz(pos, 3), .4, .7), .3), c, srgb('#c7cf4d'))
    elif kind == 'clay':
        a = nz(pos, .32, 5, .62); b = nz(pos, 3.2, 6, .72); f = nz(scaled(pos, (1, .2, 1)), 2.0, 4, .6)
        c = mixc(ramp(a, .34, .66), dk(.80), lt(.10)); c = mixc(math_('MULTIPLY', ramp(b, .5, .72), .42), c, lt(.24)); c = mixc(math_('MULTIPLY', ramp(f, .55, .72), .30), c, dk(.70))
        c = mixc(math_('MULTIPLY', ramp(nz(pos, 26, 2), .58, .72), .22), c, lt(.35))
    elif kind == 'court':
        a = nz(pos, .22, 4, .6); b = nz(pos, 1.6, 6, .7); f = nz(scaled(pos, (1, .16, 1)), 1.3, 4)
        c = mixc(ramp(a, .32, .68), dk(.90), lt(.045)); c = mixc(math_('MULTIPLY', ramp(b, .5, .75), .30), c, lt(.10)); c = mixc(math_('MULTIPLY', ramp(f, .56, .75), .25), c, dk(.82))
    elif kind == 'cloth':
        c = mixc(ramp(nz(scaled(loc, (3, 3, 3)), 2, 3), .3, .7), dk(.84), lt(.05))
    elif kind == 'rock':
        c = mixc(ramp(nz(pos, 1.2, 6, .65), .35, .65), dk(.55), lt(.18))
    # painterly finish: lighter worn edges, darker creases, per-piece tint
    c = mixc(math_('MULTIPLY', ramp(pt, .52, .66), .13), c, lt(.5)); c = mixc(math_('MULTIPLY', ramp(math_('SUBTRACT', 1.0, pt), .52, .62), .35), c, dk(.35))
    h = N.new('ShaderNodeHueSaturation'); L.new(c, h.inputs['Color']); L.new(tint, h.inputs['Value']); L.new(h.outputs[0], bs.inputs[0])
    MATS[key] = m
    return m


# ------------------------------------------------------------------ mesh builder
class B:
    def __init__(self, name):
        self.name = name; self.v, self.f, self.mi, self.loc, self.tint, self.mats, self.sm = [], [], [], [], [], [], []
        self.M = Matrix.Identity(4)

    def at(self, x=0, y=0, z=0, rz=0, s=1): return _Push(self, Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Scale(s, 4))

    def mesh(self, vs, fs, m, tint=None, loc=None, smooth=False):
        o = len(self.v); t = tint if tint is not None else R.uniform(.88, 1.1); off = Vector((R.uniform(0, 50), R.uniform(0, 50), R.uniform(0, 50)))
        if m not in self.mats: self.mats.append(m)
        k = self.mats.index(m)
        for i, p in enumerate(vs):
            self.v.append(self.M @ Vector(p)); self.tint.append(t); self.loc.append(Vector(loc[i]) if loc else Vector(p) + off)
        flip = self.M.determinant() < 0
        for f in fs:
            f = tuple(o + i for i in f); self.f.append(f[::-1] if flip else f); self.mi.append(k); self.sm.append(smooth)

    def box(self, c, s, m, rot=(0, 0, 0), ch=.02, wonk=0, tint=None, taper=1, skip_bottom=False):
        """Chamfered box, grain runs along its longest side."""
        hx, hy, hz = s[0] / 2, s[1] / 2, s[2] / 2; ch = min(ch, hx * .6, hy * .6, hz * .6)
        Rm = Matrix.Rotation(rot[2], 3, 'Z') @ Matrix.Rotation(rot[1], 3, 'Y') @ Matrix.Rotation(rot[0], 3, 'X'); C = Vector(c)
        ax = max(range(3), key=lambda i: s[i]); order = [ax] + [i for i in range(3) if i != ax]
        off = Vector((R.uniform(0, 60), R.uniform(0, 60), R.uniform(0, 60)))
        vs, lc, idx = [], [], {}
        jit = {(a, b, d): Vector((R.uniform(-wonk, wonk) for _ in range(3))) if wonk else Vector() for a in (-1, 1) for b in (-1, 1) for d in (-1, 1)}
        for a in (-1, 1):
            for b in (-1, 1):
                for d in (-1, 1):
                    tp = taper if d > 0 else 1
                    for k in range(3):
                        p = Vector((a * (hx * tp - (ch if k != 0 else 0)), b * (hy * tp - (ch if k != 1 else 0)), d * (hz - (ch if k != 2 else 0)))) + jit[(a, b, d)]
                        idx[(a, b, d, k)] = len(vs); vs.append(C + Rm @ p); lc.append(Vector([p[i] for i in order]) + off)
        F = []; q = lambda *k: F.append([idx[i] for i in k])
        for k in range(3):
            u, w = [i for i in range(3) if i != k]
            for sg in (-1, 1):
                def key(su, sw):
                    e = [0, 0, 0]; e[k] = sg; e[u] = su; e[w] = sw; return (*e, k)
                if skip_bottom and k == 2 and sg < 0: continue
                q(key(-1, -1), key(1, -1), key(1, 1), key(-1, 1))
        for k in range(3):       # edges along axis k
            u, w = [i for i in range(3) if i != k]
            for su in (-1, 1):
                for sw in (-1, 1):
                    def key(sk, f):
                        e = [0, 0, 0]; e[k] = sk; e[u] = su; e[w] = sw; return (*e, f)
                    q(key(-1, u), key(1, u), key(1, w), key(-1, w))
        for a in (-1, 1):
            for b in (-1, 1):
                for d in (-1, 1): q((a, b, d, 0), (a, b, d, 1), (a, b, d, 2))
        # consistent outward winding
        G = []
        for f in F:
            n = (vs[f[1]] - vs[f[0]]).cross(vs[f[2]] - vs[f[0]]); mid = sum((vs[i] for i in f), Vector()) / len(f) - C
            G.append(f if n.dot(mid) > 0 else f[::-1])
        self.mesh(vs, G, m, tint, lc)

    def tube(self, pts, rad, m, seg=8, tint=None, cap=True, smooth=True):
        pts = [Vector(p) for p in pts]; n = len(pts); rad = rad if isinstance(rad, (list, tuple)) else [rad] * n
        vs, lc, fs = [], [], []; L = 0; off = R.uniform(0, 40)
        t0 = (pts[1] - pts[0]).normalized(); a = t0.cross(Vector((0, 0, 1)) if abs(t0.z) < .9 else Vector((1, 0, 0))).normalized()
        for i in range(n):
            t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized(); a = (a - t * a.dot(t)).normalized(); b = t.cross(a)
            if i: L += (pts[i] - pts[i - 1]).length
            for k in range(seg):
                an = TAU * k / seg; vs.append(pts[i] + (a * math.cos(an) + b * math.sin(an)) * rad[i]); lc.append((L + off, math.cos(an) * rad[i] + off, math.sin(an) * rad[i]))
        for i in range(n - 1):
            for k in range(seg): fs.append((i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k))
        if cap: fs.append(tuple(range(seg))[::-1]); fs.append(tuple((n - 1) * seg + k for k in range(seg)))
        self.mesh(vs, fs, m, tint, lc, smooth)

    def ball(self, c, r, m, seg=12, tint=None, fn=None, rot=None):
        r = r if isinstance(r, (tuple, list)) else (r, r, r); rows = max(4, seg // 2); vs, fs = [], []; Rm = rot or Matrix.Identity(3)
        for j in range(rows + 1):
            th = math.pi * (j + .001) / (rows + .002)
            for i in range(seg):
                ph = TAU * i / seg; d = Vector((math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph), -math.cos(th))); k = fn(d) if fn else 1
                vs.append(Vector(c) + Rm @ Vector((d.x * r[0] * k, d.y * r[1] * k, d.z * r[2] * k)))
        for j in range(rows):
            for i in range(seg): fs.append((j * seg + i, j * seg + (i + 1) % seg, (j + 1) * seg + (i + 1) % seg, (j + 1) * seg + i))
        self.mesh(vs, fs, m, tint, smooth=True)

    def torus(self, c, R0, r, m, axis='Y', seg=20, sides=8, colfn=None):
        for k in range(seg if colfn else 1):
            rng = (k, k + 1) if colfn else (0, seg); pts = []
            for i in range(rng[0], rng[1] + 1):
                a = TAU * i / seg; u, w = math.cos(a) * R0, math.sin(a) * R0; pts.append(Vector(c) + (Vector((u, 0, w)) if axis == 'Y' else Vector((0, u, w)) if axis == 'X' else Vector((u, w, 0))))
            if colfn: pts = [pts[0], (pts[0] + pts[1]) / 2 * 1.0, pts[1]]
            self.tube(pts, r, colfn(k) if colfn else m, sides, 1, cap=False)

    def rope(self, a, b, sag, r, m, n=9):
        a, b = Vector(a), Vector(b); self.tube([a.lerp(b, i / (n - 1)) - Vector((0, 0, sag * 4 * (i / (n - 1)) * (1 - i / (n - 1)))) for i in range(n)], r, m, 6, cap=False)

    def text(self, s, size, m, depth=.02):
        """Upright text facing -Y, centred on the current origin."""
        cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.size = size; cu.extrude = depth; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.resolution_u = 3
        if FONT: cu.font = bpy.data.fonts.load(FONT, check_existing=True)
        ob = bpy.data.objects.new('t', cu); bpy.context.collection.objects.link(ob); bpy.context.view_layer.update()
        me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        self.mesh([Vector((v.co.x, -v.co.z, v.co.y)) for v in me.vertices], [tuple(p.vertices) for p in me.polygons], m, 1)
        bpy.data.objects.remove(ob)

    def build(self):
        me = bpy.data.meshes.new(self.name); me.from_pydata(self.v, [], self.f)
        for m in self.mats: me.materials.append(m)
        me.polygons.foreach_set('material_index', self.mi); me.polygons.foreach_set('use_smooth', self.sm)
        a = me.attributes.new('loc', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', np.array(self.loc, dtype='f').ravel())
        a = me.attributes.new('tint', 'FLOAT', 'POINT'); a.data.foreach_set('value', np.array(self.tint, dtype='f'))
        me.update(); ob = bpy.data.objects.new(self.name, me); bpy.context.collection.objects.link(ob)
        print(f'[{time.time() - T0:5.1f}s] {self.name}: {len(self.v)} verts {len(self.f)} faces'); return ob


class _Push:
    def __init__(self, b, m): self.b, self.m = b, m
    def __enter__(self): self.old = self.b.M; self.b.M = self.old @ self.m; return self.b
    def __exit__(self, *a): self.b.M = self.old


WOOD, WOOD2, DARKW = '#a8713f', '#c08d54', '#6b4427'
ROPE = '#dcc390'
TEAL, RED, CREAM, YEL, BLUE, GREEN = '#1f9e8f', '#d6402f', '#f5e8c8', '#f4b82e', '#2f7fb8', '#3f9a54'


# ------------------------------------------------------------------ kit
def planks_deck(b, x0, x1, y0, y1, z, along='x', w=.30, col=WOOD2, t=.09):
    """Deck between bounds; planks run along the given axis."""
    a0, a1 = (y0, y1) if along == 'x' else (x0, x1); n = max(1, round((a1 - a0) / w)); s = (a1 - a0) / n
    for i in range(n):
        c = a0 + (i + .5) * s; ln = (x1 - x0) if along == 'x' else (y1 - y0); mid = (x0 + x1) / 2 if along == 'x' else (y0 + y1) / 2; j = R.uniform(-.05, .05)
        b.box((mid + j, c, z - t / 2 + R.uniform(-.008, .008)) if along == 'x' else (c, mid + j, z - t / 2 + R.uniform(-.008, .008)),
              (ln + R.uniform(-.08, .08), s - .028, t) if along == 'x' else (s - .028, ln + R.uniform(-.08, .08), t), mat(col, 'wood'), rot=(0, 0, R.uniform(-.004, .004)), ch=.016, tint=R.uniform(.74, 1.14))


def tile_roof(b, w, run, rise, z, col='#e2632c', step=.30, lod=1):
    """Gable roof, ridge along x, centred on origin, eaves at y = +-run."""
    L = math.hypot(run, rise); ang = math.atan2(rise, run); rows = max(3, round(L / (.36 * lod))); cols = max(3, round(w / (step * lod))); s = w / cols; rl = L / rows
    for sd in (1, -1):
        b.box((0, sd * run / 2, z + rise / 2 - .06), (w - .06, L, .06), mat(DARKW, 'wood'), rot=(-sd * ang, 0, 0))
        for r in range(rows):
            for c in range(cols):
                x = -w / 2 + (c + .5) * s; d = (r + .5) * rl; y = sd * (run - d * math.cos(ang)); zz = z + d * math.sin(ang)
                sl = Vector((0, -sd * math.cos(ang), math.sin(ang))); nr = Vector((0, sd * math.sin(ang), math.cos(ang))); sx = Vector((1, 0, 0)); p = Vector((x + R.uniform(-.012, .012), y, zz)); vs, fs = [], []; K = 5
                for e, lift, k in ((-.62, .085, 1.08), (.55, .03, .92)):
                    for i in range(K):
                        an = math.pi * i / (K - 1); vs.append(p + sl * rl * e + sx * math.cos(an) * s * .53 * k + nr * (lift + math.sin(an) * s * .34 * k))
                for i in range(K - 1): fs.append((i, i + 1, K + i + 1, K + i) if sd > 0 else (i + 1, i, K + i, K + i + 1))
                fs.append(tuple(range(K))[::-1] if sd > 0 else tuple(range(K)))
                b.mesh(vs, fs, mat(col, 'tile'), R.uniform(.78, 1.16), smooth=False)
    n = max(3, round(w / .42))
    for i in range(n): b.tube([(-w / 2 + w * i / n - .03, 0, z + rise + .06), (-w / 2 + w * (i + 1) / n, 0, z + rise + .09)], [.15, .125], mat(col, 'tile'), 8, R.uniform(.8, 1.1))


def thatch_roof(b, w, run, rise, z, col='#cfa455', lod=1):
    L = math.hypot(run, rise); ang = math.atan2(rise, run); rows = 5 if lod == 1 else 3; rl = L / rows
    for sd in (1, -1):
        for r in range(rows):
            cols = max(4, round(w / (.34 * lod)))
            for c in range(cols + 1):
                x = -w / 2 + c * w / cols + R.uniform(-.05, .05); d = (r + .35) * rl
                b.box((x, sd * (run - d * math.cos(ang) + .02), z + d * math.sin(ang) + .10), (w / cols * 1.5, rl * 1.65, .17), mat(col, 'thatch'), rot=(-sd * (ang - .10 + R.uniform(-.05, .05)), 0, R.uniform(-.07, .07)), ch=.05, wonk=.035, tint=R.uniform(.76, 1.12))
    b.tube([(-w / 2 - .1, 0, z + rise + .16), (0, 0, z + rise + .12), (w / 2 + .1, 0, z + rise + .16)], .16, mat(col, 'thatch'), 8, .8)
    for i in range(int(w / .9) + 1):
        x = -w / 2 + .1 + i * .9
        for sd in (1, -1): b.tube([(x + .14, 0, z + rise + .34), (x, sd * .42, z + rise - .16)], .035, mat(WOOD, 'wood'), 6)


def awning(b, w, dep, z, drop, c1, c2, n=None):
    """Striped scalloped awning. Back edge at y=0, front at y=-dep."""
    n = n or max(4, round(w / .42)); s = w / n; K = 6
    for i in range(n):
        x0, x1 = -w / 2 + i * s, -w / 2 + (i + 1) * s; vs, fs = [], []
        prof = [(-dep * t, z - drop * (t ** 1.6) + .10 * math.sin(t * math.pi)) for t in [k / (K - 1) for k in range(K)]]
        for (y, zz) in prof: vs += [(x0, y, zz), (x1, y, zz)]
        for k in range(K - 1): fs.append((2 * k, 2 * k + 2, 2 * k + 3, 2 * k + 1))
        o = len(vs); y, zz = prof[-1]; Q = 7                       # scallop
        for q in range(Q):
            a = q / (Q - 1); vs += [(x0 + s * a, y, zz), (x0 + s * a, y - .015, zz - .10 - .15 * math.sin(a * math.pi))]
        for q in range(Q - 1): fs.append((o + 2 * q, o + 2 * q + 1, o + 2 * q + 3, o + 2 * q + 2))
        b.mesh(vs, fs, mat(c1 if i % 2 else c2, 'cloth'), R.uniform(.96, 1.04), smooth=False)
        b.mesh([Vector(v) - Vector((0, 0, .02)) for v in vs], [f[::-1] for f in fs], mat(c1 if i % 2 else c2, 'cloth'), .8)
    for sx in (-1, 1): b.tube([(sx * (w / 2 - .08), -dep + .06, z - drop), (sx * (w / 2 - .08), -.02, z - drop - .75)], .035, mat(WOOD, 'wood'), 6)


def pot_plant(b, x, y, z, s=1, col='#c4623f'):
    b.tube([(x, y, z), (x, y, z + .05 * s), (x, y, z + .34 * s), (x, y, z + .36 * s), (x, y, z + .42 * s)], [.15 * s, .16 * s, .21 * s, .25 * s, .25 * s], mat(col, 'paint'), 12)
    for i in range(11):
        a = TAU * i / 11 + R.uniform(-.2, .2); l = R.uniform(.4, .75) * s; el = R.uniform(.5, 1.25); leaf(b, Vector((x, y, z + .40 * s)), Vector((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el))), l, .15 * s, R.choice(['#3f9a3f', '#58b04a', '#2f8550']))


def leaf(b, p, d, l, w, col, droop=.35):
    side = d.cross(Vector((0, 0, 1))).normalized(); vs, lc, fs = [], [], []; K = 5
    for i in range(K):
        t = i / (K - 1); c = p + d * l * t - Vector((0, 0, droop * l * t * t)); ww = w * math.sin(math.pi * min(1, .12 + t * .88)) ** .8 + .004; up = side.cross(d).normalized()
        vs += [c - side * ww + up * ww * .35, c, c + side * ww + up * ww * .35]; lc += [(t, 0, 0)] * 3
    for i in range(K - 1): k = 3 * i; fs += [(k, k + 1, k + 4, k + 3), (k + 1, k + 2, k + 5, k + 4)]
    b.mesh(vs, fs, mat(col, 'leaf'), R.uniform(.88, 1.12), lc)


def palm_trunk(b, x, y, z, h, lean, az):
    pts, rad = [], []; N = 16
    for i in range(N):
        t = i / (N - 1); q = lean * t * t; pts.append((x + math.cos(az) * q, y + math.sin(az) * q, z + h * t)); rad.append((.25 - .11 * t + (.10 * (1 - t * 6) if t < .16 else 0)) * (1.09 if i % 2 else .96))
    b.tube(pts, rad, mat('#b08a5c', 'wood'), 10, smooth=False)
    return Vector(pts[-1])


def palm_crown(b, top, n=13, size=3.3, lod=1):
    for k in range(3): a = k * 2.1; b.ball(top + Vector((math.cos(a) * .23, math.sin(a) * .23, -.18)), .15, mat('#7b9a3a' if k else '#9a6a35', 'paint'), 10)
    for i in range(n):
        a = TAU * i / n + R.uniform(-.16, .16); el = R.choice([.75, .35, .05]) + R.uniform(-.1, .1); l = size * R.uniform(.86, 1.1); d = Vector((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el))); side = Vector((-math.sin(a), math.cos(a), 0))
        cur = lambda t: top + d * l * t - Vector((0, 0, .52 * l * t ** 2.1)); col = R.choice(['#3d9b3a', '#5bb23c', '#2d8745']); tn = R.uniform(.88, 1.12); S = 15 // lod
        b.tube([cur(t / 6) for t in range(7)], [.045, .04, .034, .028, .022, .015, .006], mat('#8fae4a', 'paint'), 5)
        vs, fs, lc = [], [], []
        for j in range(1, S + 1):
            t = j / S; c = cur(t); fwd = (cur(min(1, t + .03)) - cur(t - .03)).normalized(); w = l * .30 * math.sin(math.pi * (.16 + .80 * t)) ** .75; st = l / S * .72
            for sg in (1, -1):
                o = len(vs); tip = c + side * sg * w * .82 + fwd * w * .62 - Vector((0, 0, w * .42)); m = c.lerp(tip, .5) + Vector((0, 0, w * .10))
                vs += [c - fwd * st * .5, c + fwd * st * .5, m + fwd * st * .42, m - fwd * st * .5, tip]; lc += [(.05 + .4 * t, 0, 0)] * 2 + [(.5 + .3 * t, 0, 0)] * 2 + [(1, 0, 0)]; q = [(0, 1, 2, 3), (3, 2, 4)]
                fs += [tuple(o + i_ for i_ in (f if sg < 0 else f[::-1])) for f in q]
        b.mesh(vs, fs, mat(col, 'leaf'), tn, lc)


def barrel(b, x, y, z, col=WOOD, s=1):
    for i in range(10):
        a = TAU * i / 10; pts = [(x + math.cos(a) * r * s, y + math.sin(a) * r * s, z + h * s) for r, h in ((.25, 0), (.31, .22), (.33, .40), (.31, .58), (.25, .80))]; b.tube(pts, .098 * s, mat(col, 'wood'), 6)
    for h, r in ((.17, .385), (.63, .385)): b.torus((x, y, z + h * s), r * s, .024 * s, mat('#4a5560', 'paint'), 'Z', 18, 6)
    b.tube([(x, y, z + .70 * s), (x, y, z + .76 * s)], .27 * s, mat(DARKW, 'wood'), 12)


def crate(b, x, y, z, s=.6, rz=0, fill=None):
    with b.at(x, y, z, rz):
        for h in (0, 1, 2):
            for sd in (-1, 1): b.box((0, sd * s / 2, s * (.17 + h * .32)), (s, .035, s * .27), mat(WOOD2, 'wood')); b.box((sd * s / 2, 0, s * (.17 + h * .32)), (.035, s, s * .27), mat(WOOD2, 'wood'))
        for sx in (-1, 1):
            for sy in (-1, 1): b.box((sx * s * .46, sy * s * .46, s / 2), (.06, .06, s), mat(WOOD, 'wood'))
        b.box((0, 0, s * .62), (s * .93, s * .93, .03), mat(DARKW, 'wood'))
        if fill:
            for i in range(14): b.ball((R.uniform(-.36, .36) * s, R.uniform(-.36, .36) * s, s * (.72 + R.uniform(0, .2))), s * .15, mat(R.choice(fill), 'cloth'), 10)


def lifebuoy(b, x, y, z, axis='X', r=.30):
    b.torus((x, y, z), r, .088, None, axis, 16, 8, colfn=lambda k: mat('#fff6e6' if (k // 2) % 2 else '#e8452f', 'cloth'))


def rope_fence(b, pts, z=0, gap=2.1, buoys=0):
    pts = [Vector((*p, z)) for p in pts]
    for a, c in zip(pts, pts[1:]):
        n = max(1, round((c - a).length / gap)); d = (c - a).normalized()
        for i in range(n + 1):
            p = a.lerp(c, i / n); h = R.uniform(.98, 1.08); b.tube([p, p + Vector((R.uniform(-.03, .03), R.uniform(-.03, .03), h))], [.095, .082], mat(WOOD, 'wood'), 9, smooth=False); b.ball(p + Vector((0, 0, h)), (.115, .115, .06), mat(WOOD2, 'wood'), 10)
            b.torus(p + Vector((0, 0, h - .16)), .10, .028, mat(ROPE, 'cloth'), 'Z', 10, 5)
            if i < n: q = a.lerp(c, (i + 1) / n); b.rope(p + Vector((0, 0, h - .16)), q + Vector((0, 0, .86)), .20, .032, mat(ROPE, 'cloth')); b.rope(p + Vector((0, 0, h - .55)), q + Vector((0, 0, .47)), .16, .026, mat(ROPE, 'cloth'))
            if buoys and i % buoys == 1: ax = 'X' if abs(d.y) > .5 else 'Y'; nrm = Vector((-1 if p.x > 0 else 1, 0, 0)) if ax == 'X' else Vector((0, -1 if p.y > 0 else 1, 0)); q = p + nrm * .15; lifebuoy(b, q.x, q.y, z + .62, ax, .25)


def lantern(b, x, y, z, col='#ffcf5e'):
    b.ball((x, y, z), (.17, .17, .20), mat(col, 'cloth'), 12, 1.25); b.tube([(x, y, z + .18), (x, y, z + .24)], .07, mat(DARKW, 'wood'), 8); b.tube([(x, y, z - .23), (x, y, z - .18)], .07, mat(DARKW, 'wood'), 8)


def sign(b, w, h, txt, col, tcol, size, z):
    b.box((0, 0, z), (w, .09, h), mat(col, 'paint'), ch=.05); b.box((0, .01, z), (w + .12, .06, h + .12), mat(WOOD, 'wood'), ch=.03)
    with b.at(0, -.055, z): b.text(txt, size, mat(tcol, 'plain'), .035)


def house(b, w=5, d=3.6, h=2.7, wall=TEAL, trim=CREAM, roof='tile', rcol=None, aw=(CREAM, TEAL), txt=None, scol=RED, tcol=CREAM, front='shop', lod=1, porch=1.2, balcony=False):
    """Front faces -Y; origin at front-centre of the wall at floor level."""
    for x in (-w / 2 + .2, 0, w / 2 - .2):
        for y in (-porch + .15, d / 2, d - .2): b.tube([(x, y, WATER - .9), (x + R.uniform(-.05, .05), y, .0)], [.15, .13], mat(DARKW, 'wood'), 8, smooth=False)
    planks_deck(b, -w / 2 - .2, w / 2 + .2, -porch, d + .1, 0, 'x', .34 * lod, WOOD)
    pw = .30 * lod
    def wallrun(x0, x1, y, z0, z1, axis):
        n = max(1, round((x1 - x0) / pw)); s = (x1 - x0) / n
        for i in range(n):
            c = x0 + (i + .5) * s; sz = (s - .012, .09, z1 - z0) if axis == 'x' else (.09, s - .012, z1 - z0); b.box((c, y, (z0 + z1) / 2) if axis == 'x' else (y, c, (z0 + z1) / 2), sz, mat(wall, 'paint'), ch=.016, tint=R.uniform(.88, 1.08))
    wallrun(0, d, -w / 2, 0, h, 'y'); wallrun(0, d, w / 2, 0, h, 'y'); wallrun(-w / 2, w / 2, d, 0, h, 'x')
    if front == 'shop':
        o = w * .33; wallrun(-w / 2, -o, 0, 0, h, 'x'); wallrun(o, w / 2, 0, 0, h, 'x'); wallrun(-o, o, 0, 0, .85, 'x'); wallrun(-o, o, 0, 2.05, h, 'x')
        b.box((0, d * .5, 1.45), (2 * o + .1, .05, 1.5), mat('#3a2a26', 'paint')); b.box((0, -.12, .90), (2 * o + .3, .52, .09), mat(WOOD2, 'wood'), ch=.03)
        for x in (-o, o): b.box((x, -.03, 1.45), (.13, .16, 1.3), mat(trim, 'paint'), ch=.03)
        for r, zz in ((.35, 1.30), (.35, 1.72)):
            b.box((0, d * .5 - .2, zz), (2 * o, .3, .04), mat(WOOD, 'wood'))
            for i in range(8): b.tube([(-o + .22 + i * (2 * o - .4) / 7, d * .5 - .22, zz + .02), (-o + .22 + i * (2 * o - .4) / 7, d * .5 - .22, zz + .26)], [.07, .05], mat(R.choice([YEL, RED, GREEN, BLUE, CREAM]), 'cloth'), 8)
        for i in range(4): b.ball((-o + .35 + i * .27, -.14, 1.05), .12, mat(R.choice(['#f28a1e', '#7ab648', '#d6402f', '#f4d03f']), 'cloth'), 10)
        if aw:
            with b.at(0, -.05, 0): awning(b, 2 * o + 1.0, 1.15, 2.42, .55, *aw)
    else:
        dx = -w * .24; wallrun(-w / 2, dx - .45, 0, 0, h, 'x'); wallrun(dx + .45, w / 2, 0, 0, h, 'x'); wallrun(dx - .45, dx + .45, 0, 2.05, h, 'x')
        for i in range(3): b.box((dx - .28 + i * .28, .03, 1.02), (.26, .06, 2.02), mat(scol, 'paint'))
        b.ball((dx + .28, -.04, 1.0), .05, mat(YEL, 'cloth'), 8); wx = w * .2
        b.box((wx, -.05, 1.45), (1.0, .06, 1.0), mat('#35505c', 'paint'))
        for sx in (-1, 1):
            b.box((wx + sx * .78, -.08, 1.45), (.5, .06, 1.08), mat(trim, 'paint'))
            for k in range(5): b.box((wx + sx * .78, -.12, 1.08 + k * .185), (.4, .03, .10), mat(scol, 'paint'), rot=(.35, 0, 0))
        for zz in (.93, 1.97): b.box((wx, -.09, zz), (1.12, .13, .09), mat(trim, 'paint'))
        b.box((wx, -.09, 1.45), (.06, .09, 1.0), mat(trim, 'paint')); b.box((wx, -.22, .82), (1.1, .26, .22), mat(WOOD, 'wood'))
        for i in range(7): leaf(b, Vector((wx - .45 + i * .15, -.22, .9)), Vector((R.uniform(-.3, .3), -.5, .8)).normalized(), .34, .07, '#4fae4a'); b.ball((wx - .42 + i * .14, -.30, 1.08 + R.uniform(-.05, .08)), .055, mat(R.choice(['#ff7aa2', '#ffd23f', '#ffffff']), 'cloth'), 6)
        if aw:
            with b.at(dx, -.05, 0): awning(b, 1.5, .85, 2.42, .4, *aw)
    for x in (-w / 2, w / 2):
        for y in (0, d): b.box((x, y, h / 2), (.2, .2, h + .05), mat(trim, 'paint'), ch=.04)
    run, rise = d / 2 + .55, (1.55 if roof == 'tile' else 1.9)
    with b.at(0, d / 2, 0):
        (tile_roof if roof == 'tile' else thatch_roof)(b, w + .9, run, rise, h - .22, rcol or ('#e2632c' if roof == 'tile' else '#cfa455'), lod=lod)
        for sx in (-1, 1):                       # gable infill
            n = 7
            for i in range(n): y = -d / 2 + d * (i + .5) / n; hh = rise * (1 - abs(y) / run) + .02; b.box((sx * w / 2, y, h - .2 + hh / 2), (.09, d / n - .01, hh), mat(trim, 'paint'), tint=R.uniform(.9, 1.06))
            for sd in (-1, 1): L = math.hypot(run, rise); b.box((sx * (w / 2 + .44), sd * run / 2, h - .2 + rise / 2 - .02), (.08, L + .12, .2), mat(wall, 'paint'), rot=(-sd * math.atan2(rise, run), 0, 0))
    if porch > .8:
        for x in (-w / 2 + .05, w / 2 - .05): b.tube([(x, -porch + .1, 0), (x, -porch + .1, 1.0)], .07, mat(WOOD, 'wood'), 8)
    if txt:
        with b.at(0, -.72, 0): sign(b, min(w * .92, .34 * len(txt) + .7), .62, txt, scol, tcol, .46, h + .32)


def umbrella_table(b, x, y, z, c1, c2):
    b.tube([(x, y, z), (x, y, z + 2.45)], .04, mat(CREAM, 'paint'), 8); n = 12
    for i in range(n):
        a0, a1 = TAU * i / n, TAU * (i + 1) / n; am = (a0 + a1) / 2; T = Vector((x, y, z + 2.55)); p = lambda a, r, h: Vector((x + math.cos(a) * r, y + math.sin(a) * r, z + h)); vs = [T, p(a0, .8, 2.35), p(a1, .8, 2.35), p(a0, 1.45, 2.0), p(a1, 1.45, 2.0), p(am, 1.49, 1.84)]; fs = [(0, 1, 2), (1, 3, 4, 2), (3, 5, 4)]
        b.mesh(vs, fs, mat(c1 if i % 2 else c2, 'cloth'), 1); b.mesh([v - Vector((0, 0, .02)) for v in vs], [f[::-1] for f in fs], mat(c1 if i % 2 else c2, 'cloth'), .75)
    b.tube([(x, y, z + .70), (x, y, z + .76)], .52, mat(WOOD2, 'wood'), 16)
    for a in (.6, 2.7, 4.8): b.tube([(x + math.cos(a) * .85, y + math.sin(a) * .85, z), (x + math.cos(a) * .85, y + math.sin(a) * .85, z + .42)], [.17, .20], mat(R.choice([RED, YEL, TEAL]), 'paint'), 10)
    for a in (0, 2.2): b.tube([(x + math.cos(a) * .25, y + math.sin(a) * .25, z + .76), (x + math.cos(a) * .25, y + math.sin(a) * .25, z + .95)], [.05, .065], mat('#8fd14f', 'cloth'), 8)


def boat(b, L=5.2, hull=RED, stripe=CREAM, inner=WOOD2, sail=None, cabin=True):
    N, K = 15, 9; prof = []
    for i in range(N):
        t = i / (N - 1) * 2 - 1; w = 1.02 * (1 - abs(t) ** 2.6) + .03; keel = -.42 + .62 * abs(t) ** 3; sheer = .46 + .62 * abs(t) ** 2.4; prof.append([(t * L / 2, math.sin((k / (K - 1) * 2 - 1) * math.pi / 2) * w * (.72 + .28 * abs(k / (K - 1) * 2 - 1)), keel + (sheer - keel) * abs(k / (K - 1) * 2 - 1) ** 1.7) for k in range(K)])
    vs = [p for r in prof for p in r]; bands = {0: stripe, K - 2: stripe}
    for k in range(K - 1): b.mesh(vs, [(i * K + k, i * K + k + 1, (i + 1) * K + k + 1, (i + 1) * K + k) for i in range(N - 1)][::1], mat(bands.get(k, hull), 'paint'), 1)
    ins = [(x * .96, y * .90, z + .03) for x, y, z in vs]; b.mesh(ins, [((i + 1) * K + k, (i + 1) * K + k + 1, i * K + k + 1, i * K + k) for i in range(N - 1) for k in range(K - 1)], mat(inner, 'wood'), .8)
    for k in (0, K - 1): b.tube([prof[i][k] for i in range(N)], .06, mat(WOOD, 'wood'), 6)
    for x in (-L * .22, L * .08): b.box((x, 0, .30), (.34, 1.55, .07), mat(WOOD2, 'wood'))
    if cabin:
        b.box((-L * .12, 0, .85), (1.35, 1.1, 1.0), mat(CREAM, 'paint'), ch=.05); b.box((-L * .12, 0, 1.42), (1.7, 1.4, .12), mat(hull, 'paint'), ch=.05)
        for sy in (-1, 1): b.box((-L * .12, sy * .56, .98), (.75, .04, .40), mat('#35505c', 'paint'))
    b.tube([(L * .2, 0, 0), (L * .2, 0, 3.4)], [.07, .045], mat(WOOD, 'wood'), 8)
    if sail:
        for i in range(5): z0, z1 = .8 + i * .5, .8 + (i + 1) * .5; f = lambda z: 1.75 * (1 - (z - .8) / 2.6) + .02; b.mesh([(L * .2 + .06, 0, z0), (L * .2 + .06 + f(z0), .22, z0), (L * .2 + .06 + f(z1), .20, z1), (L * .2 + .06, 0, z1)], [(0, 1, 2, 3), (3, 2, 1, 0)][:1], mat(sail if i % 2 else CREAM, 'cloth'), 1); b.mesh([(L * .2 + .06, .02, z0), (L * .2 + .06 + f(z0), .24, z0), (L * .2 + .06 + f(z1), .22, z1), (L * .2 + .06, .02, z1)], [(3, 2, 1, 0)], mat(sail if i % 2 else CREAM, 'cloth'), .9)


def bunting(b, a, c, sag=.6, n=None):
    a, c = Vector(a), Vector(c); n = n or max(6, int((c - a).length / .42)); cols = [YEL, RED, CREAM, TEAL, '#ff8f5a', BLUE]; f = lambda t: a.lerp(c, t) - Vector((0, 0, sag * 4 * t * (1 - t)))
    b.tube([f(i / 14) for i in range(15)], .014, mat(CREAM, 'cloth'), 4, cap=False)
    for i in range(n):
        p, q = f((i + .12) / n), f((i + .88) / n); m = (p + q) / 2 - Vector((0, 0, .36)); b.mesh([p, q, m], [(0, 1, 2)], mat(cols[i % 6], 'cloth'), 1); d = (q - p).cross(Vector((0, 0, 1))).normalized() * .006; b.mesh([p + d, q + d, m + d], [(2, 1, 0)], mat(cols[i % 6], 'cloth'), 1)


def pole(b, x, y, h=4.6): b.tube([(x, y, 0), (x, y, h)], [.09, .06], mat(WOOD, 'wood'), 8); b.ball((x, y, h + .06), .12, mat(YEL, 'cloth'), 10)


def surfboard(b, x, y, z, rz, c1, c2, tilt=.2):
    with b.at(x, y, z, rz):
        for k, (c, s) in enumerate(((c1, 1), (c2, .55))): b.ball((0, -.04 * k + .20, 1.02), (.27 * s, .045, 1.0 * (1 if k == 0 else .92)), mat(c, 'cloth'), 16, 1, rot=Matrix.Rotation(-tilt, 3, 'X'))


def courtside(b, bench=WOOD2, seat=TEAL, frame=CREAM):
    """Team benches, umpire chair and ball baskets: the same places in every venue."""
    for side in (-1, 1):
        for k in (-1, 1):
            x, y = side * 8.35, k * 3.6
            for q in range(3): b.box((x + (q - 1) * .17, y, .46), (.15, 2.6, .06), mat(bench, 'wood'))
            for q in (-1, 1): b.box((x, y + q * 1.05, .22), (.44, .10, .44), mat(YEL if k < 0 else '#6a4be0', 'paint'))
    # umpire chair at the net
    ux = -7.55
    for sy in (-1, 1):
        for sx in (-1, 1): b.tube([(ux + sx * .42, sy * .45, 0), (ux + sx * .25, sy * .30, 1.9)], .045, mat(frame, 'paint'), 8)
        b.tube([(ux + .26, sy * .33, 2.35), (ux - .24, sy * .33, 2.35)], .04, mat(frame, 'paint'), 6); b.tube([(ux - .24, sy * .33, 1.9), (ux - .28, sy * .33, 2.9)], .04, mat(frame, 'paint'), 6)
    for k in range(5): z = .35 + k * .34; t = z / 1.9; b.box((ux + .42 - .17 * t, 0, z), (.07, .82 - .26 * t, .05), mat(WOOD2, 'wood'))
    b.box((ux, 0, 1.92), (.62, .74, .07), mat(seat, 'paint')); b.box((ux - .27, 0, 2.6), (.06, .7, .5), mat(seat, 'paint'))
    # ball baskets
    for k in (-1, 1):
        x, y = -8.4, k * 6.4
        b.tube([(x, y, 0), (x, y, .55)], [.24, .32], mat('#d7b37a', 'thatch'), 14)
        for i in range(16): b.ball((x + R.uniform(-.2, .2), y + R.uniform(-.2, .2), .55 + R.uniform(0, .12)), .075, mat('#d8f23c', 'cloth'), 8)


# ------------------------------------------------------------------ rendering
def setup(L):
    """L: sky (rgb, strength), sun (rgb, energy, direction, angle) or None, base (z, rgb) or None, lamps [(position, target, rgb, watts, size)]"""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.use_adaptive_sampling = True; sc.cycles.max_bounces = 4; sc.cycles.diffuse_bounces = 3
    try:
        p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
        for d in p.devices: d.use = d.type == 'OPTIX'
        sc.cycles.device = 'GPU'
    except Exception as e: print('CPU render:', e)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (*L['sky'][0], 1); bg.inputs[1].default_value = L['sky'][1]
    if L.get('sun'):
        col, energy, d, ang = L['sun']; l = bpy.data.lights.new('sun', 'SUN'); l.energy = energy; l.color = col; l.angle = math.radians(ang); o = bpy.data.objects.new('sun', l); o.rotation_euler = Vector(d).to_track_quat('Z', 'Y').to_euler(); sc.collection.objects.link(o)
    for i, (p, t, col, watts, size) in enumerate(L.get('lamps', ())):
        l = bpy.data.lights.new(f'lamp{i}', 'AREA'); l.energy = watts; l.color = col; l.size = size; o = bpy.data.objects.new(f'lamp{i}', l); o.location = p; o.rotation_euler = (Vector(p) - Vector(t)).to_track_quat('Z', 'Y').to_euler(); sc.collection.objects.link(o)
    if L.get('base'):
        z, col = L['base']; me = bpy.data.meshes.new('base'); me.from_pydata([(-150, -150, z), (150, -150, z), (150, 150, z), (-150, 150, z)], [], [(0, 1, 2, 3)]); wo = bpy.data.objects.new('base', me); sc.collection.objects.link(wo)
        m = bpy.data.materials.new('base'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*col, 1); m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .9; me.materials.append(m)
    sc.view_settings.view_transform = 'Raw'; return sc


def fill_gaps(a, mask):
    """Push-pull: spreads baked colour into empty texels so mipmaps never pull in black."""
    levels = [(a * mask[..., None], mask.astype('f'))]
    while levels[-1][1].shape[0] > 1:
        c, m = levels[-1]; h, w = m.shape; f = lambda q: q.reshape(h // 2, 2, w // 2, 2, *q.shape[2:]).sum(axis=(1, 3)); c2, m2 = f(c), f(m); k = np.maximum(m2, 1e-6); on = m2 > 0
        levels.append((np.where(on[..., None], c2 / k[..., None], 0), on.astype('f')))
    c, _ = levels[-1]
    for fc, fm in reversed(levels[:-1]): up = c.repeat(2, 0).repeat(2, 1); c = np.where(fm[..., None] > 0, fc, up)
    return c


def cull_hidden(obs, occluders):
    """Removes faces that no in-game camera can see: undersides, wall backs, covered tiles."""
    from mathutils.bvhtree import BVHTree
    vs, fs = [], []
    for o in {*obs, *occluders}:
        k = len(vs); vs += [v.co.copy() for v in o.data.vertices]; fs += [tuple(k + i for i in p.vertices) for p in o.data.polygons]
    bvh = BVHTree.FromPolygons(vs, fs); rr = random.Random(2)
    eyes = [Vector((x, y, z)) for y in (-25, -20, -13, -5, 5, 13, 20, 25) for x in (-8.5, 0, 8.5) for z in (2, 6.5, 13)]
    import bmesh
    for o in obs:
        bm = bmesh.new(); bm.from_mesh(o.data); dead = []
        for f in bm.faces:
            c = f.calc_center_median(); n = f.normal; big = f.calc_area() > .05; pts = [c] + ([c.lerp(v.co, .85) for v in f.verts] if big else [c.lerp(f.verts[0].co, .7)]); seen = False
            es = [e for e in eyes if (e - c).dot(n) > 0]; rr.shuffle(es)
            size = math.sqrt(f.calc_area())
            if size > 1 and es: continue  # sampling is unreliable on big faces, such as hills
            lift = max(.004, size * .04)  # bent quads would otherwise hide themselves
            for e in es:
                for p in pts:
                    d = p + n * lift - e; L = d.length; h = bvh.ray_cast(e, d / L, L - .012)
                    if h[0] is None: seen = True; break
                if seen: break
            if not seen: dead.append(f)
        total = len(bm.faces); bmesh.ops.delete(bm, geom=dead, context='FACES'); bm.to_mesh(o.data); bm.free(); print(f'[{time.time() - T0:5.1f}s] {o.name}: kept {len(o.data.polygons)} of {total} faces')


def finish(px, w, h, path, fill=False):
    """Tone map a linear float image with a soft shoulder and save as sRGB PNG."""
    a = np.asarray(px, dtype='f').reshape(h, w, 4); c = a[..., :3]
    if fill: c = fill_gaps(c, c.max(axis=2) > 0)
    c = np.clip(c, 0, None) * .98
    lum = (c @ np.array([.2126, .7152, .0722], dtype='f'))[..., None]; c = np.clip(lum + (c - lum) * 1.16, 0, None)
    k = .62; c = np.where(c > k, k + (1 - k) * (1 - np.exp(-(c - k) / (1 - k))), c); c = np.where(c <= .0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 1e-6), 1 / 2.4) - .055)
    im = bpy.data.images.new('out', w, h, alpha=False, float_buffer=False); im.colorspace_settings.name = 'Non-Color'
    o = np.ones((h, w, 4), dtype='f'); o[..., :3] = c; im.pixels.foreach_set(o.ravel()); im.filepath_raw = path; im.file_format = 'PNG'; im.save(); print(f'[{time.time() - T0:5.1f}s] wrote {path}')


def render_float(sc, w, h, spp, name):
    sc.render.resolution_x, sc.render.resolution_y = w, h; sc.cycles.samples = spp; sc.cycles.use_denoising = True; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '32'; p = os.path.join(OUT, name + '.exr'); sc.render.filepath = p
    bpy.ops.render.render(write_still=True); im = bpy.data.images.load(p); im.colorspace_settings.name = 'Non-Color'; px = np.empty(w * h * 4, dtype='f'); im.pixels.foreach_get(px); finish(px, w, h, os.path.join(OUT, name + '.png')); os.remove(p)


def bake(sc, obs, size, spp, name, occ=()):
    cull_hidden(obs, occ)
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in obs: o.select_set(True)
    act = obs[0]; bpy.context.view_layer.objects.active = act
    for o in obs: o.data.uv_layers.new(name='UVMap')
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=1.2 / size, area_weight=0, correct_aspect=False, scale_to_bounds=False); print(f'[{time.time() - T0:5.1f}s] unwrapped')
    bpy.ops.object.mode_set(mode='OBJECT')
    im = bpy.data.images.new('bake', size, size, alpha=False, float_buffer=True)
    for o in obs:
        for m in o.data.materials:
            if 'BakeT' not in m.node_tree.nodes: n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.name = 'BakeT'; n.image = im
            m.node_tree.nodes.active = m.node_tree.nodes['BakeT']
    sc.cycles.samples = spp; sc.cycles.use_denoising = False
    bpy.ops.object.bake(type='COMBINED', pass_filter={'DIRECT', 'INDIRECT', 'COLOR', 'DIFFUSE', 'EMIT'}, margin=4, use_clear=True); print(f'[{time.time() - T0:5.1f}s] baked')
    px = np.empty(size * size * 4, dtype='f'); im.pixels.foreach_get(px); finish(px, size, size, os.path.join(OUT, name + '.png'), True)
    dummy = bpy.data.materials.new('baked')
    for o in obs:
        o.data.materials.clear(); o.data.materials.append(dummy); o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons))
        for a in ('loc', 'tint'): o.data.attributes.remove(o.data.attributes[a])
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), export_format='GLB', use_selection=True, export_normals=False, export_animations=False, export_yup=True)


