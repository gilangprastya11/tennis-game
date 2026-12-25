"""Centre court at sunset: grass, a full bowl of seats, a canopy. The crowd is added by the game (client/src/venues.js uses the same row numbers). Built by venue.py."""
import kit
from kit import *

LIGHT = dict(sky=((.60, .62, .92), .95), sun=((1, .72, .46), 4.6, (-.80, -.34, .62), 1.4), base=(-.4, (.10, .22, .12)))
NAVY, GREEN2, GOLD, SEATS = '#1d3a5f', '#1f5b42', '#f2b632', ['#2b6b8f', '#2f7a9c']
IN_X, IN_Y, CORNER, ROWS, DEPTH, RISE, FIRST = 12.6, 21.3, 5.0, 15, .86, .54, 1.45   # inner wall, rows of seats


def loop(off, n=30):
    """Rounded rectangle, `off` metres outside the inner wall, counter-clockwise."""
    pts = []; cx, cy, r = IN_X - CORNER, IN_Y - CORNER, CORNER + off
    for q, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for i in range(n // 3 + 1): a = math.pi / 2 * (q + i / (n // 3)); pts.append(Vector((sx * cx + math.cos(a) * r, sy * cy + math.sin(a) * r, 0)))
        nx, ny = [(-1, 1), (-1, -1), (1, -1), (1, 1)][q]; end = pts[-1]; a = math.pi / 2 * (q + 1); nxt = Vector((nx * cx + math.cos(a) * r, ny * cy + math.sin(a) * r, 0)); m = 12 if q % 2 else 7
        for i in range(1, m): pts.append(end.lerp(nxt, i / m))
    return pts


def band(b, a, za, c, zc, m, tint=1, every=None):
    """Strip between two loops; faces look inward and up."""
    n = len(a)
    for k in range(n):
        j = (k + 1) % n; mm = m if every is None else every(k); b.mesh([(a[k].x, a[k].y, za), (a[j].x, a[j].y, za), (c[j].x, c[j].y, zc), (c[k].x, c[k].y, zc)], [(3, 2, 1, 0)], mm, tint, loc=[(k, 0, za), (k + 1, 0, za), (k + 1, 1, zc), (k, 1, zc)])


def ground():
    g = B('ground'); q = lambda x0, y0, x1, y1, z, c, k='court': g.mesh([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [(0, 1, 2, 3)], mat(c, k), 1)
    q(-DECK_X, -DECK_Y, DECK_X, DECK_Y, 0, '#2c6b48'); n = 20
    for i in range(n): y0, y1 = -17.4 + i * 34.8 / n, -17.4 + (i + 1) * 34.8 / n; q(-8.7, y0, 8.7, y1, .004, '#6fae48' if i % 2 else '#589a3f', 'clay')
    for s in (-1, 1):
        q(-3.1, min(s * 11.2, s * 12.7), 3.1, max(s * 11.2, s * 12.7), .006, '#8fae55', 'clay')      # worn patch on the baseline
        g.box((s * 8.78, 0, .01), (.10, 35, .05), mat('#f4f1e8', 'paint'), ch=.01); g.box((0, s * 17.48, .01), (17.6, .10, .05), mat('#f4f1e8', 'paint'), ch=.01)
    return g


def flag(s, b, x, y, z, col, h=3.0):
    b.tube([(x, y, z), (x, y, z + h)], .05, mat('#e8e2d2', 'paint'), 6); w = 7; vs = []
    for k in range(w): t = k / (w - 1); vs += [(x + t * 1.7, y + .15 * math.sin(t * 5), z + h - .05 - .08 * t), (x + t * 1.7, y + .15 * math.sin(t * 5 + .4), z + h - 1.05)]
    fs = [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(w - 1)]; s.mesh(vs, fs, mat(col, 'cloth'), 1); s.mesh([Vector(v) + Vector((0, .012, 0)) for v in vs], [f[::-1] for f in fs], mat(col, 'cloth'), 1)


def near():
    b, s = B('near'), B('sway'); base = loop(0); n = len(base)
    # front wall with boards, then the seats
    band(b, base, -.02, base, FIRST - .25, mat(GREEN2, 'paint')); band(b, loop(-.06), FIRST - .27, loop(.30), FIRST - .25, mat('#f4f1e8', 'paint')); band(b, loop(-.06), FIRST - .38, loop(-.06), FIRST - .27, mat('#f4f1e8', 'paint'))
    aisle = {k for k in range(0, n, 6)}
    for r in range(ROWS):
        z = FIRST + r * RISE; o = .30 + r * DEPTH; up = mat(SEATS[(r // 5) % 2], 'cloth'); step = mat('#c9c4b6', 'rock'); a, c, d = loop(o), loop(o + .02), loop(o + DEPTH)
        band(b, a, z - RISE if r else FIRST - .25, c, z, step, .92, lambda k: step if k in aisle else up); band(b, c, z, d, z, step, 1.0, lambda k: step if k in aisle else mat(SEATS[(r // 5) % 2], 'cloth'))
    top = FIRST + (ROWS - 1) * RISE; o = .30 + ROWS * DEPTH; band(b, loop(o), top, loop(o + .02), top + 1.2, mat(NAVY, 'paint')); band(b, loop(o + .02), top + 1.2, loop(o + 1.4), top + 1.2, mat('#c9c4b6', 'rock'))
    # canopy: columns, underside, striped fascia
    cz = top + 4.1; inner, outer = loop(o - 4.2), loop(o + 1.3)
    for k in range(0, n, 3): p = loop(o + .7)[k]; b.tube([(p.x, p.y, top + 1.1), (p.x, p.y, cz - .1)], .13, mat('#f4f1e8', 'paint'), 8); q = loop(o - 3.4)[k]; b.tube([(p.x, p.y, top + 2.2), (q.x, q.y, cz - .16)], .07, mat('#f4f1e8', 'paint'), 6)
    vs = lambda a, z: [(p.x, p.y, z) for p in a]
    for k in range(n):
        j = (k + 1) % n; col = '#f4f1e8' if (k // 2) % 2 else '#d9d3c2'; b.mesh([*[(inner[i].x, inner[i].y, cz + .55) for i in (k, j)], *[(outer[i].x, outer[i].y, cz - .1) for i in (j, k)]], [(0, 1, 2, 3)], mat(col, 'cloth'), 1); b.mesh([*[(inner[i].x, inner[i].y, cz + .62) for i in (k, j)], *[(outer[i].x, outer[i].y, cz - .03) for i in (j, k)]], [(3, 2, 1, 0)], mat(col, 'cloth'), 1)
        b.mesh([(inner[k].x, inner[k].y, cz + .20), (inner[j].x, inner[j].y, cz + .20), (inner[j].x, inner[j].y, cz + .66), (inner[k].x, inner[k].y, cz + .66)], [(3, 2, 1, 0)], mat(GOLD if k % 2 else NAVY, 'cloth'), 1)
        if k % 2 == 0: m = (inner[k] + inner[j]) / 2; b.box((m.x, m.y, cz + .10), (.34, .34, .14), mat('#fff0cf', 'glow'), ch=.03)
    for k in range(0, n, 4): p = loop(o - 1.2)[k]; flag(s, b, p.x, p.y, cz + .2, [GOLD, '#7a5cf0', '#f4f1e8', '#e2483a', TEAL][(k // 4) % 5])
    # sponsor boards along the wall
    words = [('DERMAGA OPEN', NAVY, '#ffffff'), ('ES KELAPA', '#1f8a5a', '#fff3c9'), ('KOPI SMASH', '#a8322a', '#ffe7c0'), ('WARUNG DEUCE', '#e0a020', '#2a1c00'), ('TOKO BOLA', '#5a3fc0', '#ffffff')]
    for sd in (1, -1):
        for i, x in enumerate((-5.2, 0, 5.2)):
            w, c, t = words[1 + (i + 2 * (sd > 0)) % 4] if i != 1 else words[0]
            with b.at(x, sd * (IN_Y - .05), 0, 0 if sd > 0 else math.pi): b.box((0, -.03, .62), (4.9, .08, .86), mat(c, 'paint'), ch=.03); b.M = b.M @ Matrix.Translation((0, -.09, .62)); b.text(w, .56, mat(t, 'plain'), .012)
        for i, y in enumerate((-13.4, -8.0, 8.0, 13.4)):
            w, c, t = words[(i + (0 if sd > 0 else 2)) % 5]
            with b.at(sd * (IN_X - .05), y, 0, -sd * math.pi / 2): b.box((0, -.03, .62), (5.0, .08, .86), mat(c, 'paint'), ch=.03); b.M = b.M @ Matrix.Translation((0, -.09, .62)); b.text(w, .56, mat(t, 'plain'), .012)
        # players' tunnel, and a big screen above the end stand
        with b.at(sd * (IN_X - .02), 0, 0, -sd * math.pi / 2): b.box((0, .3, 1.15), (3.4, .9, 2.3), mat(NAVY, 'paint'), ch=.05); b.box((0, -.13, 1.0), (2.4, .06, 2.0), mat('#0d1420', 'plain')); b.box((0, -.2, 2.42), (3.8, .5, .2), mat(GOLD, 'paint'))
        with b.at(0, sd * 34.2, 0, 0 if sd > 0 else math.pi):
            for x in (-3.2, 3.2): b.tube([(x, .5, top - 1.6), (x, .5, 14.4)], .14, mat(NAVY, 'paint'), 8)
            b.box((0, .2, 13.1), (9.4, .5, 3.5), mat(NAVY, 'paint'), ch=.08); b.box((0, -.08, 13.1), (8.8, .06, 2.95), mat('#12324a', 'paint'))
            with b.at(0, -.13, 13.6): b.text('DERMAGA', 1.35, mat('#ffd76a', 'glow'), .03)
            with b.at(0, -.13, 12.35): b.text('OPEN', 1.1, mat('#bfeaff', 'glow'), .03)
        for i in range(7): pot_plant(b, -7.8 + i * 2.6, sd * 20.7, 0, .9, '#f4f1e8')
        for y in (-5.2, 5.2): umbrella_table(b, sd * 11.2, y, 0, '#f4f1e8', GOLD if y > 0 else '#7a5cf0')
    courtside(b, bench='#d9d3c2', seat=NAVY, frame='#f4f1e8')
    return b, s
