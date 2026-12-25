"""Bodies as distance fields: one smooth surface, no separate tubes at the joints."""
import numpy as np, openvdb, bpy, bmesh, math
from mathutils import Vector
from rig import ARM, BONES, FORE, PALM, PALM_N, SHOULDER, UPPER

A3 = lambda v: np.array(tuple(v), dtype='f4')
J = {n: A3(p) for n, (_, p) in BONES.items()}


def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)


def cone(p, a, b, ra, rb, squash=None):
    """Capsule with two radii. squash = (axis, factor) flattens it along a direction."""
    a, b = A3(a), A3(b); d = b - a; q = p - a; t = np.clip((q @ d) / (d @ d), 0, 1)[..., None]; v = q - t * d
    if squash is not None: n, k = A3(squash[0]), squash[1]; v = v + (v @ n)[..., None] * n * (1 / k - 1)
    return np.linalg.norm(v, axis=-1) - (ra + (rb - ra) * t[..., 0])


def column(p, prof, box=2.0):
    """Upright shape from (height, half width, half depth, forward shift), with a slightly boxy section."""
    prof = sorted(prof); y = p[..., 1]; ys, rx, rz, oz = (np.array(c, dtype='f4') for c in zip(*prof))
    def curve(v):
        i = np.clip(np.searchsorted(ys, y) - 1, 0, len(ys) - 2); h = ys[i + 1] - ys[i]; t = np.clip((y - ys[i]) / h, 0, 1); m = np.gradient(v, ys); t2, t3 = t * t, t * t * t
        return (2 * t3 - 3 * t2 + 1) * v[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * v[i + 1] + (t3 - t2) * h * m[i + 1]
    a, b, o = curve(rx), curve(rz), curve(oz); r = (np.abs(p[..., 0] / a) ** box + np.abs((p[..., 2] - o) / b) ** box) ** (1 / box)
    d = (r - 1) * np.minimum(a, b); return np.maximum(d, np.maximum(ys[0] - y, y - ys[-1]))


def mesh(field, lo, hi, vox):
    """Returns vertices and quads of the zero surface of field(points)."""
    n = [int(math.ceil((h - l) / vox)) + 1 for l, h in zip(lo, hi)]; ax = [l + np.arange(k, dtype='f4') * vox for l, k in zip(lo, n)]
    P = np.stack(np.meshgrid(*ax, indexing='ij'), -1); f = np.clip(field(P), -vox * 4, vox * 4)
    g = openvdb.FloatGrid(vox * 4); g.copyFromArray(f.astype('f4')); v, q = g.convertToQuads(0.0); v = v * vox + np.array(lo)
    vol = np.einsum('ij,ij->', v[q[:, 0]], np.cross(v[q[:, 1]], v[q[:, 2]]) + np.cross(v[q[:, 2]], v[q[:, 3]])) / 6  # outward faces enclose a positive volume; skin weights depend on it
    return v, (q if vol > 0 else q[:, ::-1])


# ---- the person
TORSO = [(.690, .070, .070, -.004), (.735, .118, .096, -.006), (.785, .134, .104, -.008), (.865, .112, .083, .002), (.945, .124, .090, .004), (1.040, .148, .102, .006), (1.095, .142, .094, .002), (1.135, .104, .076, -.004), (1.175, .062, .058, -.008), (1.215, .049, .050, -.006), (1.330, .050, .052, .002)]


def flip(p): return p * np.array([-1, 1, 1], dtype='f4')


def arm(p, grow=0.0):
    s, e, w = J['armL'], J['foreL'], J['handL']; d = smin(cone(p, s, s + A3(ARM) * .10, .060 + grow, .053 + grow), cone(p, s, e, .050 + grow, .041 + grow), .03)
    b = e + (w - e) * .28; d = smin(d, cone(p, e, b, .040 + grow, .044 + grow), .025); return smin(d, cone(p, b, w, .043 + grow, .030 + grow), .025)


def leg(p, grow=0.0):
    h, k, a = J['legL'], J['shinL'], J['footL']; d = cone(p, h + [.004, -.02, 0], k, .084 + grow, .052 + grow); c = k + (a - k) * .30 + [0, 0, -.012]
    d = smin(d, cone(p, k + [0, -.01, .002], c, .048 + grow, .055 + grow), .03); return smin(d, cone(p, c, a, .053 + grow, .035 + grow), .03)


def hand(p):
    """A left hand curled round a handle."""
    w, a, n, t = J['handL'], A3(ARM), A3(PALM_N), np.array([0, 0, 1], dtype='f4'); at = lambda f, u, q: w + a * f + t * u + n * q
    d = smin(cone(p, w - a * .05, w + a * .012, .031, .027), cone(p, at(.022, .004, .000), at(.060, .002, -.002), .036, .038, (n, .62)), .02)
    for i in range(4):
        u = .034 - .0225 * i; r = .0135 - .0008 * i; L = (1, 1.05, 1, .86)[i]; k = [at(.066, u, -.001), at(.094 * (.6 + .4 * L), u, .006), at(.104 * (.55 + .45 * L), u - .002, .034), at(.080, u - .003, .054), at(.058, u - .003, .050)]
        f = cone(p, k[0], k[1], r * 1.08, r)
        for q in range(1, 4): f = smin(f, cone(p, k[q], k[q + 1], r, r * .94), .006)
        d = smin(d, f, .010)
    th = [at(.018, .026, .006), at(.044, .050, .020), at(.066, .046, .044), at(.080, .030, .058)]; f = cone(p, th[0], th[1], .019, .016)
    for q in (1, 2): f = smin(f, cone(p, th[q], th[q + 1], .0155, .0135), .008)
    return smin(d, f, .014)


def person(p):
    q = np.where(p[..., :1] < 0, p * np.array([-1, 1, 1], dtype='f4'), p); d = smin(column(p, TORSO, 2.25), arm(q), .05); d = smin(d, leg(q), .035)
    pec = cone(q, (.055, 1.060, .064), (.095, 1.075, .050), .034, .028); d = smin(d, pec, .06); glute = cone(q, (.064, .760, -.062), (.070, .735, -.055), .060, .052); return smin(d, glute, .05)


def shoe(p):
    a = J['footL']; x = a[0] + .003; sole = np.maximum(cone(p, (x, .046, -.045), (x + .007, .040, .100), .050, .047, ((0, 1, 0), .9)), -(p[..., 1] - .004))
    up = smin(sole, cone(p, (x, .070, -.030), (x + .003, .056, .050), .047, .042), .03); up = smin(up, cone(p, (x, .085, -.022), (x - .001, .118, -.016), .044, .043), .025); return up


def to_blender(v): v = np.asarray(v); return np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)


# ---- skin weights, solved once on the whole body and then looked up by every part
SEG = dict(hips=((0, .735, 0), (0, .865, 0)), spine=((0, .865, .004), (0, .985, .002)), chest=((0, .985, .002), (0, 1.185, -.006)), neck=((0, 1.196, -.008), (0, 1.262, .004)), head=((0, 1.262, .004), (0, 1.45, .01)))
for S, s in (('L', 1), ('R', -1)):
    for a, b in (('clav', 'arm'), ('arm', 'fore'), ('fore', 'hand'), ('leg', 'shin'), ('shin', 'foot'), ('foot', 'toe')): SEG[a + S] = (J[a + S], J[b + S])
    SEG['hand' + S] = (J['hand' + S], J['hand' + S] + A3(ARM) * [s, 1, 1] * .10); SEG['toe' + S] = (J['toe' + S], J['toe' + S] + [0, 0, .06])


class Weights:
    def __init__(self):
        from mathutils.bvhtree import BVHTree
        f = lambda p: np.minimum(np.minimum(person(p), hand(np.where(p[..., :1] < 0, flip(p), p))), shoe(np.where(p[..., :1] < 0, flip(p), p)))
        v, q = mesh(f, (-.60, -.02, -.20), (.60, 1.36, .22), .014); me = bpy.data.meshes.new('w'); me.from_pydata([tuple(x) for x in to_blender(v)], [], [tuple(map(int, x)) for x in q]); ob = bpy.data.objects.new('w', me); bpy.context.collection.objects.link(ob)
        ad = bpy.data.armatures.new('wr'); arm = bpy.data.objects.new('wr', ad); bpy.context.collection.objects.link(arm); bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
        for n, (a, b) in SEG.items(): e = ad.edit_bones.new(n); e.head, e.tail = (Vector((float(c[0]), -float(c[2]), float(c[1]))) for c in (a, b))
        bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); arm.select_set(True); bpy.ops.object.parent_set(type='ARMATURE_AUTO')
        self.names = [g.name for g in ob.vertex_groups]; W = np.zeros((len(me.vertices), len(self.names)), 'f4')
        for i, x in enumerate(me.vertices):
            for g in x.groups: W[i, g.group] = g.weight
        bad = W.sum(1) < .01; print('WEIGHTS', len(W), 'verts,', int(bad.sum()), 'unweighted'); assert bad.mean() < .01
        side = np.array([x[0] for x in v]); L = [i for i, n in enumerate(self.names) if n in ('shinL', 'armL')]; assert W[side < -.05][:, L].max() < .2, 'left and right are mixed up'
        ed = np.array([e.vertices[:] for e in me.edges]); 
        for _ in range(5):   # relax, so joints bend over a wider band
            acc = W.copy(); cnt = np.ones(len(W)); np.add.at(acc, ed[:, 0], W[ed[:, 1]]); np.add.at(acc, ed[:, 1], W[ed[:, 0]]); np.add.at(cnt, ed.ravel(), 1); W = acc / cnt[:, None]
        y = np.array([x[1] for x in v]); t = np.clip((y - .700) / .085, 0, 1); keep = 1 - t * t * (3 - 2 * t); hip = self.names.index('hips')   # a waistband stays with the pelvis when a thigh lifts
        for n in ('legL', 'legR'): i = self.names.index(n); W[:, hip] += W[:, i] * (1 - keep); W[:, i] *= keep
        W /= np.maximum(W.sum(1, keepdims=True), 1e-6); self.W = W; tri = []
        for x in q: tri += [(int(x[0]), int(x[1]), int(x[2])), (int(x[0]), int(x[2]), int(x[3]))]
        self.tri, self.v = tri, [Vector(map(float, x)) for x in v]; self.bvh = BVHTree.FromPolygons(self.v, tri); bpy.data.objects.remove(ob); bpy.data.objects.remove(arm)

    def at(self, p):
        from mathutils.interpolate import poly_3d_calc
        c, _, i, _ = self.bvh.find_nearest(Vector(p)); t = self.tri[i]; k = poly_3d_calc([self.v[j] for j in t], c); w = sum(self.W[j] * x for j, x in zip(t, k)); o = np.argsort(-w)[:4]; s = w[o].sum(); return {self.names[j]: float(w[j] / s) for j in o if w[j] / s > .01}


def cut(v, q, planes, lip=.012, clear=True):
    """Trims a surface with planes [(point, normal, test)] and rolls the cut edge inward so cloth looks thick."""
    bm = bmesh.new(); vs = [bm.verts.new(x) for x in v]
    for f in q:
        try: bm.faces.new([vs[i] for i in f])
        except ValueError: pass
    bm.normal_update()
    for co, no, test in planes:
        g = [f for f in bm.faces if test is None or all(test(x.co) for x in f.verts)]; g = list({x for f in g for x in (*f.verts, *f.edges, f)}); bmesh.ops.bisect_plane(bm, geom=g, plane_co=co, plane_no=no, clear_outer=clear, dist=1e-4)
    bmesh.ops.delete(bm, geom=[x for x in bm.verts if not x.link_faces], context='VERTS')
    bmesh.ops.remove_doubles(bm, verts=[x for x in bm.verts if x.is_boundary], dist=.004); bm.normal_update(); edge = [e for e in bm.edges if e.is_boundary]; rim = {x for e in edge for x in e.verts}; back = {}
    if lip:
        inn = {x: x.normal.copy() for x in rim}
        for r in (0, 1):
            ex = bmesh.ops.extrude_edge_only(bm, edges=edge)['geom']; new = [x for x in ex if isinstance(x, bmesh.types.BMVert)]
            for x in new: x.co -= min(((o.other_vert(x).co - x.co).length, inn[o.other_vert(x)]) for o in x.link_edges if o.other_vert(x) in inn)[1] * lip * (.6 if r == 0 else 1) if any(o.other_vert(x) in inn for o in x.link_edges) else Vector()
            for x in new:
                s = next((o.other_vert(x) for o in x.link_edges if o.other_vert(x) in inn), None)
                if s: inn[x] = inn[s]
            edge = [x for x in ex if isinstance(x, bmesh.types.BMEdge)]
    bm.verts.index_update(); bm.verts.ensure_lookup_table(); V = np.array([x.co[:] for x in bm.verts]); F = [tuple(x.index for x in f.verts) for f in bm.faces]; bm.free(); return V, F
