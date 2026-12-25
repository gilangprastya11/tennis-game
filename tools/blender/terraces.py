"""Rice terraces: a red clay court on a stone-walled shelf in the hills. Built by venue.py."""
import kit
from kit import *

BASE = -2.6
LIGHT = dict(sky=((.60, .78, .95), .95), sun=((1, .86, .66), 4.4, (-.70, .34, .72), 1.2), base=(BASE - 1.5, (.16, .30, .08)))
kit.WATER = 0.35  # houses stand on firm ground here, so their posts are short
STONE, MOSS, BAMBOO, GOLD = '#a9a18f', '#7d9a55', '#cfae5c', '#f2b632'
GRASS = ['#7fb04a', '#8fbf50', '#6ea344']


def ground():
    g = B('ground')
    g.mesh([(-DECK_X, -DECK_Y, 0), (DECK_X, -DECK_Y, 0), (DECK_X, DECK_Y, 0), (-DECK_X, DECK_Y, 0)], [(0, 1, 2, 3)], mat('#739b48', 'clay'), 1)
    X, Y = 7.6, 15.6
    g.mesh([(-X, -Y, .004), (X, -Y, .004), (X, Y, .004), (-X, Y, .004)], [(0, 1, 2, 3)], mat('#c4603e', 'clay'), 1)
    for s in (-1, 1):                                              # rows of stepping stones around the clay
        for i in range(34): y = -Y + (i + .5) * 2 * Y / 34; g.box((s * (X + .32), y, .02), (.52, .86, .10), mat(STONE, 'rock'), rot=(0, 0, R.uniform(-.06, .06)), ch=.05, wonk=.02, tint=R.uniform(.8, 1.12))
        for i in range(17): x = -X + (i + .5) * 2 * X / 17; g.box((x, s * (Y + .32), .02), (.84, .52, .10), mat(STONE, 'rock'), rot=(0, 0, R.uniform(-.06, .06)), ch=.05, wonk=.02, tint=R.uniform(.8, 1.12))
        for i in range(46):                                        # paved walk to the pavilions
            for j in range(3): g.box((s * (10.6 + j * .82 + R.uniform(-.04, .04)), -DECK_Y + (i + .5) * 2 * DECK_Y / 46, .015), (.74, .84, .08), mat(STONE, 'rock'), rot=(0, 0, R.uniform(-.1, .1)), ch=.06, wonk=.03, tint=R.uniform(.72, 1.1))
    return g


def tuft(b, x, y, z, s=1, cols=('#5f9a3a', '#7db548', '#93c255'), n=7):
    for i in range(n): a = TAU * i / n + R.uniform(-.3, .3); el = R.uniform(.7, 1.3); leaf(b, Vector((x, y, z)), Vector((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el))), R.uniform(.35, .7) * s, .06 * s, R.choice(cols), .5)


def banana(b, s, x, y, z, h=2.2):
    b.tube([(x, y, z), (x + .05, y, z + h * .5), (x, y + .05, z + h)], [.17, .14, .10], mat('#8fa34a', 'paint'), 9)
    for i in range(8): a = TAU * i / 8 + R.uniform(-.2, .2); el = R.uniform(.45, 1.1); leaf(s, Vector((x, y, z + h - .1)), Vector((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el))), R.uniform(1.7, 2.4), .36, R.choice(['#58a83c', '#6dbb46', '#48963a']), .75)


def penjor(b, s, x, y, side, h=8.4):
    """Tall arched bamboo pole hung with palm-leaf ornaments."""
    f = lambda t: Vector((x - side * (max(0, t - .45) / .55) ** 2 * 2.5, y, h * (t if t < .8 else .8 + (t - .8) * .35)))
    s.tube([f(i / 14) for i in range(15)], [.075 - .058 * i / 14 for i in range(15)], mat(BAMBOO, 'paint'), 7)
    for i in range(9):
        t = .42 + i * .062; p = f(t); L = .55 + .18 * (i % 2)
        for k in (0, 1): s.mesh([p + Vector((0, -.12, 0)), p + Vector((0, .12, 0)), p + Vector((0, .05, -L)), p + Vector((0, 0, -L - .16)), p + Vector((0, -.05, -L))], [(0, 1, 2, 3, 4)[::(1 if k else -1)]], mat([GOLD, CREAM, '#d9532c'][i % 3], 'cloth'), 1)
    e = f(1); s.tube([e, e - Vector((0, 0, .9))], .015, mat(CREAM, 'cloth'), 5); s.ball(e - Vector((0, 0, 1.05)), (.20, .20, .28), mat(GOLD, 'cloth'), 10); s.ball(e - Vector((0, 0, 1.42)), (.10, .10, .22), mat('#d9532c', 'cloth'), 8)
    b.ball((x, y, .05), (.34, .34, .22), mat(STONE, 'rock'), 10)


def bale(b, w=4.6, d=3.4, h=2.35, cush=(RED, GOLD)):
    """Open pavilion: raised floor, carved posts, thatch."""
    b.box((0, d / 2, .20), (w + .5, d + .5, .42), mat(STONE, 'rock'), ch=.06); b.box((0, -.55, .10), (1.6, .7, .20), mat(STONE, 'rock'), ch=.05)
    planks_deck(b, -w / 2, w / 2, .1, d - .1, .54, 'x', .30, WOOD)
    for x in (-w / 2 + .15, w / 2 - .15):
        for y in (.2, d - .2):
            b.tube([(x, y, .5), (x, y, .8), (x, y, .85), (x, y, h + .4)], [.15, .15, .10, .09], mat(DARKW, 'wood'), 10); b.torus((x, y, .95), .11, .035, mat(GOLD, 'paint'), 'Z', 12, 6); b.torus((x, y, h + .15), .10, .035, mat(GOLD, 'paint'), 'Z', 12, 6)
    b.box((0, d - .2, 1.02), (w - .3, .06, .12), mat(WOOD, 'wood')); b.box((0, .2, h + .42), (w + .2, .14, .16), mat(DARKW, 'wood')); b.box((0, d - .2, h + .42), (w + .2, .14, .16), mat(DARKW, 'wood'))
    with b.at(0, d / 2, 0): thatch_roof(b, w + 1.5, d / 2 + .8, 1.75, h + .30)
    b.box((0, d * .55, .74), (1.5, .8, .22), mat(WOOD2, 'wood'))
    for k, x in enumerate((-w * .32, w * .32)):
        for q in range(2): b.ball((x + q * .1, d * (.35 + .32 * q), .70), (.34, .34, .15), mat(cush[(k + q) % 2], 'cloth'), 12)
    for x in (-w / 2 + .15, w / 2 - .15): lantern(b, x, -.05, h - .05, '#ffcf6a')


def parasol(b, x, y, c1, c2, h=2.9):
    """Two-tier ceremonial umbrella with a fringe."""
    b.tube([(x, y, 0), (x, y, h + .5)], .035, mat(GOLD, 'paint'), 7); n = 14
    for z, r in ((h - .55, .92), (h, .62)):
        for i in range(n):
            a0, a1 = TAU * i / n, TAU * (i + 1) / n; p = lambda a, rr, zz: Vector((x + math.cos(a) * rr, y + math.sin(a) * rr, zz)); vs = [Vector((x, y, z + .34)), p(a0, r, z), p(a1, r, z), p(a0, r, z - .20), p(a1, r, z - .20)]; fs = [(0, 1, 2), (1, 3, 4, 2)]
            b.mesh(vs, fs, mat(c1 if i % 2 else c2, 'cloth'), 1); b.mesh([v - Vector((0, 0, .015)) for v in vs], [f[::-1] for f in fs], mat(c1 if i % 2 else c2, 'cloth'), .75)
    b.ball((x, y, h + .52), (.07, .07, .12), mat(GOLD, 'cloth'), 8)


def shrine(b, x, y):
    for w, z, h in ((1.0, .15, .3), (.8, .42, .26), (.55, .95, .85), (.85, 1.45, .16), (.6, 1.85, .7), (.9, 2.26, .16), (.62, 2.42, .18), (.36, 2.58, .16)): b.box((x, y, z), (w, w, h), mat(STONE if h != .85 else '#c17a4a', 'rock'), ch=.04)
    b.ball((x, y, 2.75), (.12, .12, .2), mat(STONE, 'rock'), 8); b.box((x, y, 1.05), (.58, .58, .28), mat('#1b2233', 'cloth')); b.box((x, y, .92), (.60, .60, .05), mat(CREAM, 'cloth'))


def stone_wall(b, x0, x1, y0, y1, z0, z1, m=STONE):
    along = abs(x1 - x0) > abs(y1 - y0); L = abs(x1 - x0) if along else abs(y1 - y0); rows = max(1, round((z1 - z0) / .42)); rh = (z1 - z0) / rows
    for r in range(rows):
        t = -R.uniform(0, .6)
        while t < L:
            w = R.uniform(.6, 1.15); a, c = max(0, t), min(L, t + w); t += w
            if c - a < .12: continue
            mid = (a + c) / 2; p = (min(x0, x1) + mid, y0, z0 + (r + .5) * rh) if along else (x0, min(y0, y1) + mid, z0 + (r + .5) * rh); b.box(p, (c - a - .03, .42, rh - .025) if along else (.42, c - a - .03, rh - .025), mat(MOSS if R.random() < .16 else m, 'rock'), ch=.05, wonk=.025, tint=R.uniform(.74, 1.12))


def near():
    b, s = B('near'), B('sway')
    # the shelf the court stands on
    for sx in (-1, 1):
        x0, x1 = sorted((sx * DECK_X, sx * 21)); b.mesh([(x0, -27, -.01), (x1, -27, -.01), (x1, 27, -.01), (x0, 27, -.01)], [(0, 1, 2, 3)], mat('#6f9845', 'clay'), 1)
        y0, y1 = sorted((sx * DECK_Y, sx * 27)); b.mesh([(-DECK_X, y0, -.01), (DECK_X, y0, -.01), (DECK_X, y1, -.01), (-DECK_X, y1, -.01)], [(0, 1, 2, 3)], mat('#6f9845', 'clay'), 1)
        stone_wall(b, sx * 21, sx * 21, -27, 27, BASE - .5, .25); stone_wall(b, -21, 21, sx * 27, sx * 27, BASE - .5, .25)
        # low wall and flowers behind each baseline
        stone_wall(b, -8.2, 8.2, sx * 21.0, sx * 21.0, 0, .62)
        for i in range(24):
            x = -8 + i * .7
            tuft(b, x, sx * 21.45, .3, 1.0)
            if i % 2: b.ball((x + R.uniform(-.1, .1), sx * 21.42, .82 + R.uniform(-.06, .1)), .10, mat(R.choice(['#ff8a3c', '#ffd23f', '#e2463a', '#fff3da']), 'cloth'), 8)
        # bamboo rail along the clay
        for y0, y1 in ((4.4, 15.2), (-15.2, -4.4)):
            n = 6
            for i in range(n + 1): y = y0 + (y1 - y0) * i / n; b.tube([(sx * 9.6, y, 0), (sx * 9.6, y, .98)], .062, mat(BAMBOO, 'paint'), 8)
            for z in (.42, .84): b.tube([(sx * 9.6, y0 - .2, z), (sx * 9.6, y1 + .2, z)], .045, mat(BAMBOO, 'paint'), 7)
    # pavilions and houses facing the court
    for side in (1, -1):
        for y, kind in ((-13.2, 'bale'), (-4.6, 'house'), (4.6, 'bale'), (13.2, 'house')):
            y *= side
            with b.at(side * 14.6, y, 0, side * -math.pi / 2):
                if kind == 'bale': bale(b, cush=(RED, GOLD) if side > 0 else (TEAL, '#ff8f5a'))
                else:
                    with b.at(0, 0, .34): house(b, w=4.8, d=3.2, h=2.45, wall=['#c08a50', '#d8b06a'][y > 0], trim=DARKW, roof='thatch' if y * side > 0 else 'tile', front='shop' if y * side > 0 else 'home', txt='ES CENDOL' if side > 0 else 'KOPI TUBRUK', scol='#2d6a3a' if side > 0 else '#7a3a22', aw=(CREAM, GOLD if side > 0 else '#c4532e'))
        for y in (-17.8, -8.9, 0, 8.9, 17.8): penjor(b, s, side * 12.85, y * side + side * .4, side)
        for y, c in ((-10.4, (GOLD, '#fff3da')), (-1.4, (RED, GOLD)), (7.6, ('#fff3da', GOLD)), (16.4, (GOLD, RED))): parasol(b, side * 10.15, y * side, *c)
        shrine(b, side * 12.2, side * 20.1); shrine(b, side * -12.2, side * 20.1)
        for y in (-16.6, -9.6, -.4, 9.4): banana(b, s, side * 16.8, y * side + .4, 0, R.uniform(2.0, 2.8)); banana(b, s, side * 17.9, y * side - .9, 0, R.uniform(1.6, 2.4))
        for k in range(26): tuft(b, side * R.uniform(13.2, 20), R.uniform(-26, 26), 0, R.uniform(.8, 1.5))
        for k in range(12): tuft(b, R.uniform(-12, 12), side * R.uniform(22.4, 26.5), 0, R.uniform(.9, 1.6))
        pot_plant(b, side * 10.2, side * -6.9, .03, 1.1, '#8a4b30'); pot_plant(b, side * 10.2, side * 12.0, .03, 1.1, '#8a4b30'); crate(b, side * 12.3, side * 8.4, .03, .62, .2, ['#f28a1e', '#ffb03a']); barrel(b, side * 12.4, side * -7.9, .03)
        # gong on a stand
        gx, gy = side * 12.3, side * 1.6
        for q in (-1, 1): b.tube([(gx, gy + q * .75, 0), (gx, gy + q * .75, 1.9)], .06, mat('#a8322a', 'paint'), 8)
        b.box((gx, gy, 1.94), (.16, 1.9, .14), mat('#a8322a', 'paint')); b.tube([(gx - .05, gy, 1.12), (gx + .05, gy, 1.12)], .55, mat(GOLD, 'cloth'), 24); b.ball((gx - side * .06, gy, 1.12), .15, mat('#b8862a', 'cloth'), 10)
        top = palm_trunk(b, side * 18.6, side * 6.8, 0, 9.4, 2.2, 1.2 + side); palm_crown(s, top); top = palm_trunk(b, side * 18.2, side * -18.8, 0, 8.6, 2.0, 2.6 * side); palm_crown(s, top)
    courtside(b, seat='#b8432e', frame=BAMBOO)
    return b, s


LEVELS, SEG = 16, 132
STEP = [0] + [round(random.Random(5 + i).uniform(.50, .74) + i * .012, 3) for i in range(LEVELS)]      # rise of each terrace
WIDE = [round(random.Random(90 + i).uniform(2.5, 3.9), 3) for i in range(LEVELS + 1)]


def rim(level, a):
    """Outer edge point of a terrace: a wavy rounded rectangle around the court."""
    off = sum(WIDE[:level]); c, s_ = math.cos(a), math.sin(a); n = 5.0; r = ((abs(c) / 21.6) ** n + (abs(s_) / 27.6) ** n) ** (-1 / n)
    wob = noise.noise(Vector((c * 2.1, s_ * 2.1, level * .16))) * 3.4 + noise.noise(Vector((c * 5, s_ * 5, 4 + level * .22))) * 1.1
    return (r + off + wob * min(1, level / 3)) * c, (r + off + wob * min(1, level / 3)) * s_


def level_z(level): return BASE + sum(STEP[:level + 1])


def height(x, y):
    a = math.atan2(y, x); d = math.hypot(x, y); lv = 0
    for l in range(1, LEVELS + 1):
        if math.hypot(*rim(l, a)) < d: lv = l
    return level_z(lv), lv


def far():
    b = B('far'); paddies = ['#86c144', '#a5cf4c', '#74b544', '#c3d657', '#94c94a', '#d8d05a', '#8fc7c4']; ang = [TAU * i / SEG for i in range(SEG)]
    rims = [[rim(l, a) for a in ang] for l in range(LEVELS + 2)]
    for l in range(LEVELS + 1):
        z = level_z(l); rr = random.Random(40 + l); edge = []; i = rr.randrange(6)
        while i < SEG: edge.append(i); i += rr.randrange(5, 12)
        cell = 0; col = rr.choice(paddies)
        for i in range(SEG):
            j = (i + 1) % SEG
            if i in edge:                                          # a low bank between two paddies
                cell += 1; col = rr.choice([c for c in paddies if c != col]); p, q = Vector((*rims[l][i], z + .05)), Vector((*rims[l + 1][i], z + .05)); b.tube([p.lerp(q, .04), p.lerp(q, .96)], .17, mat('#8c9a48', 'rock'), 6)
            p, q, u, v = rims[l][i], rims[l + 1][i], rims[l + 1][j], rims[l][j]; m = lambda A, C, t: (A[0] + (C[0] - A[0]) * t, A[1] + (C[1] - A[1]) * t, z)
            for t in range(3): b.mesh([m(p, q, t / 3), m(p, q, (t + 1) / 3), m(v, u, (t + 1) / 3), m(v, u, t / 3)], [(0, 1, 2, 3)], mat(col, 'cloth'), .93 + .07 * (t % 2) + (cell % 3) * .03)
            if l:                                                  # grassy bank down to the terrace below, with a rounded lip
                z0 = level_z(l - 1); b.mesh([(*rims[l][i], z0), (*rims[l][j], z0), (*rims[l][j], z), (*rims[l][i], z)], [(3, 2, 1, 0)], mat(['#86a944', '#7a9f3e', '#93b04c'][l % 3], 'clay'), 1); b.tube([(*rims[l][i], z), (*rims[l][j], z)], .15, mat('#b9cf66', 'clay'), 5, cap=False)
            if l < 5 and col != '#8fc7c4':                         # rows of rice shoots
                for t in (.25, .5, .75): c = m(m(p, q, t), m(v, u, t), .5); tuft(b, c[0], c[1], z, .95, ('#a8d450', '#8cc63f', '#c2dc62'), 4)
    placed = 0
    while placed < 74:                                              # palms, bushes and field huts on the steps
        x, y = R.uniform(-68, 68), R.uniform(-74, 74)
        if abs(x) < 27 and abs(y) < 33: continue
        z, _ = height(x, y); placed += 1
        if placed % 9 == 0:
            with b.at(x, y, z + .1, math.atan2(-x, y) if abs(y) > abs(x) else (-math.pi / 2 if x > 0 else math.pi / 2), 1.1): bale(b, 3.4, 2.6, 2.0)
        elif placed % 3 == 0: top = palm_trunk(b, x, y, z, R.uniform(5.5, 8), R.uniform(-1.6, 1.6), R.uniform(0, 6)); palm_crown(b, top, 9, 3.1, 3)
        else: r = R.uniform(.9, 2.0); b.ball((x, y, z + r * .5), (r, r, r * .85), mat(R.choice(['#5fae48', '#4c9a3e', '#7cba50']), 'cloth'), 12, fn=lambda d: 1 + .22 * noise.noise(d * 2.4 + Vector((x, y, 0))))
    for x, y, r, h, c in ((-52, 118, 42, 34, '#6d9a86'), (18, 132, 60, 52, '#6a93a0'), (70, 112, 36, 26, '#719c7c'), (-30, -126, 56, 46, '#6a93a0'), (44, -116, 42, 32, '#6d9a86'), (118, 10, 40, 34, '#6a93a0'), (-118, -14, 44, 38, '#6a93a0')):   # volcanoes in the haze
        vs2, fs2 = [], []; A, Q = 40, 12
        for q in range(Q + 1):
            t = q / Q
            for a in range(A): an = TAU * a / A; rr = r * (1 - t) ** 1.35 * (1 + .10 * noise.noise(Vector((math.cos(an) * 2.6, math.sin(an) * 2.6, t * 3 + x)))) + 3.2 * t; vs2.append((x + math.cos(an) * rr, y + math.sin(an) * rr, BASE + h * t - (1.8 if q == Q else 0)))
        fs2 = [(q * A + a, q * A + (a + 1) % A, (q + 1) * A + (a + 1) % A, (q + 1) * A + a) for q in range(Q) for a in range(A)]; b.mesh(vs2, fs2, mat(c, 'rock'), 1, smooth=True)
    return b
