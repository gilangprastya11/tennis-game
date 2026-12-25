"""City rooftop at night: a blue hard court under floodlights and string lights. The skyline is drawn by the game. Built by venue.py."""
import kit
from kit import *

kit.GLOW = 3.0
LIGHT = dict(sky=((.07, .10, .24), 1.0), sun=((.55, .68, 1.0), .35, (.4, .5, .8), 2), base=None, lamps=[((sx * 13.4, sy * 12.5, 9.6), (sx * 1.0, sy * 5.0, 0), (1, .93, .80), 2300, 1.6) for sx in (-1, 1) for sy in (-1, 1)] + [((0, sy * 26, 6), (0, sy * 14, 0), (1, .52, .70), 420, 4) for sy in (-1, 1)])
kit.WATER = .2
CON, CON2, STEEL, PINK, CYAN, AMBER = '#8c90a0', '#6c7082', '#4a5164', '#ff5fa2', '#4fe0ff', '#ffc45a'
EX, EY = 15.6, 24.6                                                # half extents of the roof


def ground():
    g = B('ground')
    g.mesh([(-DECK_X, -DECK_Y, 0), (DECK_X, -DECK_Y, 0), (DECK_X, DECK_Y, 0), (-DECK_X, DECK_Y, 0)], [(0, 1, 2, 3)], mat('#9196a6', 'clay'), 1)
    q = lambda x0, y0, x1, y1, z, c: g.mesh([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [(0, 1, 2, 3)], mat(c, 'court'), 1)
    q(-9.3, -18.6, 9.3, 18.6, .003, '#1d8a94'); q(-6.35, -12.95, 6.35, 12.95, .006, '#2a55b8')
    for s in (-1, 1):                                              # street-court paint at each end
        for k, (c, r) in enumerate((('#ff7a59', 5.2), ('#ffc93a', 3.9), ('#f4f1e8', 2.7))):
            n = 30; vs = [(0, s * 18.6, .005 + k * .002)] + [(math.cos(math.pi * i / n) * r, s * (18.6 - math.sin(math.pi * i / n) * r * .82), .005 + k * .002) for i in range(n + 1)]; g.mesh(vs, [(0, i + 1, i + 2) if s < 0 else (0, i + 2, i + 1) for i in range(n)], mat(c, 'court'), 1)
        for i in range(15): x = -DECK_X + i * 1.86; g.mesh([(x, s * 19.4, .004), (x + .9, s * 19.4, .004), (x + 1.5, s * 20.2, .004), (x + .6, s * 20.2, .004)], [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], mat('#ffc93a', 'court'), 1)
        for i in range(21): y = -DECK_Y + 1 + i * 2.08; g.box((s * 11.2, y, -.028), (3.3, .03, .06), mat(CON2, 'rock'), ch=.004)
    return g


def neon(b, pts, col, r=.045): b.tube(pts, r, mat(col, 'glow'), 7)


def sign_glow(b, txt, size, col, z, w, h, back='#232a40'):
    b.box((0, .12, z), (w, .16, h), mat(back, 'paint'), ch=.05)
    with b.at(0, -.02, z): b.text(txt, size, mat(col, 'glow'), .05)
    x, y = w / 2 - .16, h / 2 - .16; neon(b, [(-x, 0, z - y), (x, 0, z - y), (x, 0, z + y), (-x, 0, z + y), (-x, 0, z - y)], PINK if col != PINK else CYAN, .035)


def mast(b, x, y, h=9.4):
    b.tube([(x, y, 0), (x, y, .4), (x, y, .45), (x, y, h)], [.22, .22, .12, .08], mat(STEEL, 'paint'), 10); sx, sy = -math.copysign(1, x), -math.copysign(1, y)
    a = math.atan2(sy * .45, sx) + math.pi / 2
    with b.at(x, y, h, a):
        b.box((0, 0, .1), (2.1, .12, 1.0), mat(STEEL, 'paint'))
        for i in range(4):
            for j in range(2): b.box((-.75 + i * .5, -.10, -.13 + j * .46), (.42, .12, .38), mat('#fff3d6', 'glow'), ch=.03)


def ac(b, x, y, rz=0, s=1):
    with b.at(x, y, 0, rz, s):
        b.box((0, 0, .62), (1.5, .8, 1.05), mat('#c7ccd6', 'paint'), ch=.05)
        for q in (-.55, .55): b.box((q, 0, .06), (.12, .8, .12), mat(STEEL, 'paint'))
        b.tube([(-.28, -.40, .66), (-.28, -.44, .66)], .38, mat('#3a4152', 'paint'), 18); b.torus((-.28, -.45, .66), .38, .025, mat('#e6e9ef', 'paint'), 'Y', 18, 5)
        for k in range(5): b.box((-.28, -.46, .36 + k * .15), (.72, .02, .02), mat('#e6e9ef', 'paint'), ch=.004)
        for k in range(6): b.box((.45, -.41, .30 + k * .14), (.42, .03, .05), mat('#9aa1b0', 'paint'), ch=.01)


def tank(b, x, y):
    for q in (0, 1, 2, 3): a = TAU * q / 4 + .78; b.tube([(x + math.cos(a) * 1.0, y + math.sin(a) * 1.0, 0), (x + math.cos(a) * .85, y + math.sin(a) * .85, 1.6)], .07, mat(STEEL, 'paint'), 7)
    for i in range(18): a = TAU * i / 18; b.box((x + math.cos(a) * 1.05, y + math.sin(a) * 1.05, 2.55), (.10, .37, 1.9), mat('#a8713f', 'wood'), rot=(0, 0, a), ch=.02, tint=R.uniform(.75, 1.1))
    for z in (1.9, 2.6, 3.3): b.torus((x, y, z), 1.12, .03, mat(STEEL, 'paint'), 'Z', 24, 5)
    b.tube([(x, y, 3.5), (x, y, 3.56), (x, y, 4.2)], [1.2, 1.2, .05], mat('#5d4a3a', 'wood'), 18)


def sofa(b, x, y, rz, col):
    with b.at(x, y, 0, rz):
        b.box((0, 0, .25), (1.9, .8, .32), mat(col, 'cloth'), ch=.10); b.box((0, .36, .55), (1.9, .22, .55), mat(col, 'cloth'), ch=.09)
        for q in (-1, 1): b.box((q * .92, 0, .42), (.22, .8, .40), mat(col, 'cloth'), ch=.09); b.ball((q * .5, .12, .52), (.24, .12, .22), mat(R.choice([AMBER, PINK, CREAM]), 'cloth'), 10)


def bar(b, txt, col, wall):
    """Rooftop kiosk, front to -y."""
    b.box((0, 1.5, 1.35), (5.0, 2.6, 2.7), mat(wall, 'paint'), ch=.06); b.box((0, .16, 1.75), (4.2, .10, 1.35), mat('#ffd9a0', 'glow')); b.box((0, -.05, .98), (4.7, .7, .12), mat(WOOD2, 'wood')); b.box((0, .1, .48), (4.5, .3, .95), mat('#2c3450', 'paint'))
    for i in range(9): b.box((-1.85 + i * .46, .10, 1.42 + .05 * (i % 3)), (.14, .10, .34 + .1 * (i % 3)), mat(['#e2483a', '#35b4d8', '#46b45a', '#ffc93a'][i % 4], 'cloth'), ch=.03)
    b.box((0, .10, 1.24), (4.2, .16, .05), mat(WOOD, 'wood'))
    with b.at(0, .18, 0): awning(b, 5.0, 1.15, 2.72, .42, CREAM, col)
    with b.at(0, .9, 0): sign_glow(b, txt, .52, col, 3.35, 4.2, .95)
    for i in range(4):
        x = -1.65 + i * 1.1; b.tube([(x, -.85, 0), (x, -.85, .62)], [.16, .04], mat(STEEL, 'paint'), 8); b.tube([(x, -.85, .62), (x, -.85, .72)], .20, mat(col, 'cloth'), 12)


def bulbs(b, s, a, c, sag=.8, n=11):
    a, c = Vector(a), Vector(c); f = lambda t: a.lerp(c, t) - Vector((0, 0, sag * 4 * t * (1 - t))); s.tube([f(i / 16) for i in range(17)], .014, mat('#20263a', 'cloth'), 4, cap=False)
    for i in range(n): p = f((i + .5) / n); s.tube([p, p - Vector((0, 0, .10))], .022, mat('#20263a', 'cloth'), 5); s.ball(p - Vector((0, 0, .17)), .078, mat(AMBER if i % 3 else '#ffe9c0', 'glow'), 8)


def near():
    b, s = B('near'), B('sway')
    for q in (-1, 1):                                              # roof apron, parapet, building sides
        x0, x1 = sorted((q * DECK_X, q * EX)); b.mesh([(x0, -EY, -.01), (x1, -EY, -.01), (x1, EY, -.01), (x0, EY, -.01)], [(0, 1, 2, 3)], mat('#7e8393', 'clay'), 1)
        y0, y1 = sorted((q * DECK_Y, q * EY)); b.mesh([(-DECK_X, y0, -.01), (DECK_X, y0, -.01), (DECK_X, y1, -.01), (-DECK_X, y1, -.01)], [(0, 1, 2, 3)], mat('#7e8393', 'clay'), 1)
        b.box((q * EX, 0, .35), (.36, 2 * EY + .36, .9), mat(CON, 'rock'), ch=.03); b.box((q * EX, 0, .84), (.50, 2 * EY + .5, .10), mat('#b9bdca', 'rock')); b.box((0, q * EY, .35), (2 * EX, .36, .9), mat(CON, 'rock'), ch=.03); b.box((0, q * EY, .84), (2 * EX + .5, .50, .10), mat('#b9bdca', 'rock'))
        n = 14
        for i in range(n + 1): b.tube([(q * EX, -EY + 2 * EY * i / n, .85), (q * EX, -EY + 2 * EY * i / n, 1.75)], .035, mat(STEEL, 'paint'), 6)
        for i in range(10): b.tube([(-EX + 2 * EX * i / 9, q * EY, .85), (-EX + 2 * EX * i / 9, q * EY, 1.75)], .035, mat(STEEL, 'paint'), 6)
        for z in (1.3, 1.75): b.tube([(q * EX, -EY, z), (q * EX, EY, z)], .04, mat(STEEL, 'paint'), 6); b.tube([(-EX, q * EY, z), (EX, q * EY, z)], .04, mat(STEEL, 'paint'), 6)
        neon(b, [(q * (EX - .22), -EY + .3, .72), (q * (EX - .22), EY - .3, .72)], CYAN if q > 0 else PINK, .035); neon(b, [(-EX + .3, q * (EY - .22), .72), (EX - .3, q * (EY - .22), .72)], PINK if q > 0 else CYAN, .035)
        # big sign beyond each baseline
        with b.at(0, q * 23.6, 0, 0 if q > 0 else math.pi):
            for x in (-3.9, -1.3, 1.3, 3.9): b.tube([(x, .2, 0), (x, .2, 3.2)], .07, mat(STEEL, 'paint'), 7); b.tube([(x, .2, 2.6), (x, .95, 0)], .05, mat(STEEL, 'paint'), 6)
            sign_glow(b, 'DERMAGA OPEN', 1.18, AMBER, 3.35, 9.6, 1.9)
        for y in (-13.0, 13.0): mast(b, q * 12.4, y)
        # planters between court and lounge
        for y0, y1 in ((4.6, 10.6), (-10.6, -4.6)):
            b.box((q * 9.75, (y0 + y1) / 2, .26), (.6, y1 - y0, .52), mat(WOOD, 'wood'), ch=.03)
            for i in range(9): x, y = q * 9.75, y0 + (i + .5) * (y1 - y0) / 9; b.ball((x, y, .68), (.34, .42, .32), mat(R.choice(['#3f8a4a', '#4f9f55', '#357a48']), 'rock'), 10, fn=lambda d: 1 + .25 * noise.noise(d * 3 + Vector((y, 0, 0))))
        for y0, y1 in ((-20.5, -13), (-13, -6.5), (-6.5, 0), (0, 6.5), (6.5, 13), (13, 20.5)): bulbs(b, s, (q * 12.4, y0, 4.3), (q * 12.4, y1, 4.3))
        for y in (-20.5, -6.5, 0, 6.5, 20.5): b.tube([(q * 12.4, y, 0), (q * 12.4, y, 4.35)], .05, mat(STEEL, 'paint'), 7)
    for side in (1, -1):
        a = side * -math.pi / 2
        with b.at(side * 13.1, side * -9.6, 0, a): bar(b, 'KOPI 24 JAM' if side > 0 else 'SATE LANGIT', AMBER if side > 0 else PINK, '#39415e' if side > 0 else '#57304f')
        with b.at(side * 13.4, side * 9.9, 0, a):                 # stair house with a lit door
            b.box((0, 1.2, 1.5), (4.0, 2.3, 3.0), mat(CON, 'rock'), ch=.05); b.box((0, 1.2, 3.06), (4.4, 2.7, .16), mat('#b9bdca', 'rock')); b.box((-.9, .02, 1.05), (1.1, .08, 2.1), mat('#ffcf8a', 'glow')); b.box((-.9, -.02, 2.2), (1.4, .16, .12), mat(STEEL, 'paint'))
            for x in (-1.5, -.9, -.3): b.box((x, -.03, 1.05), (.06, .06, 2.1), mat(STEEL, 'paint'))
            with b.at(1.0, -.02, 1.75): b.text('RAKET', .50, mat(CYAN, 'glow'), .04)
            with b.at(1.0, -.02, 1.15): b.text('CLUB', .50, mat(PINK, 'glow'), .04)
        tank(b, side * 14.0, side * 16.6); ac(b, side * 14.3, side * 5.4, a); ac(b, side * 14.3, side * 3.6, a); ac(b, side * 13.9, side * -16.2, a); ac(b, side * 13.9, side * -18.0, a)
        sofa(b, side * 12.7, side * .9, a, '#d8547c' if side > 0 else '#2fa0a6'); sofa(b, side * 11.3, side * -1.9, math.pi if side > 0 else 0, '#5a68c8'); b.tube([(side * 11.4, side * .4, .0), (side * 11.4, side * .4, .36)], [.42, .46], mat(WOOD2, 'wood'), 14); b.ball((side * 11.4, side * .4, .46), .12, mat(AMBER, 'glow'), 8)
        for y in (-13.6, 7.2, 19.4): pot_plant(b, side * 11.6, side * y, 0, 1.5, '#3a4260')
        for k in range(3): b.tube([(side * (13.6 + k * .4), side * 20.6, 0), (side * (13.6 + k * .4), side * 20.6, .9 + k * .25), (side * (13.6 + k * .4), side * (20.2), 1.2 + k * .25)], .12, mat('#aab0bf', 'paint'), 9)
        # satellite dish
        dx, dy = side * 14.4, side * -21.4; b.tube([(dx, dy, 0), (dx, dy, 1.5)], .06, mat(STEEL, 'paint'), 7); n = 16; c = Vector((dx, dy, 1.9)); ax = Vector((-side * .5, -side * .3, .8)).normalized(); u = ax.cross(Vector((0, 0, 1))).normalized(); w = ax.cross(u)
        for fl in (1, -1): b.mesh([c] + [c + (u * math.cos(TAU * i / n) + w * math.sin(TAU * i / n)) * .85 + ax * .28 for i in range(n)], [(0, 1 + i, 1 + (i + 1) % n)[::fl] for i in range(n)], mat('#dfe3ea', 'paint'), 1)
    courtside(b, bench='#b9bdca', seat='#e2483a', frame='#dfe3ea')
    return b, s
