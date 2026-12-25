"""The harbour: a pier over a lagoon, stilt shops, boats and islands. Built by venue.py."""
from kit import *

LIGHT = dict(sky=((.50, .74, 1.0), .95), sun=((1, .90, .74), 4.3, (-.62, -.30, .88), .9), base=(WATER, (.03, .42, .45)))


# ------------------------------------------------------------------ layout
def ground():
    g = B('ground')
    g.mesh([(-CLAY_X, -CLAY_Y, 0), (CLAY_X, -CLAY_Y, 0), (CLAY_X, CLAY_Y, 0), (-CLAY_X, CLAY_Y, 0)], [(0, 1, 2, 3)], mat('#c65f48', 'clay'), 1)
    X, Y = 6.35, 12.95                                             # painted green, slightly larger than the lines
    g.mesh([(-X, -Y, .004), (X, -Y, .004), (X, Y, .004), (-X, Y, .004)], [(0, 1, 2, 3)], mat('#2f9a68', 'court'), 1)
    for s in (-1, 1):
        planks_deck(g, *sorted((s * CLAY_X, s * DECK_X)), -DECK_Y, DECK_Y, .03, 'x'); planks_deck(g, -CLAY_X, CLAY_X, *sorted((s * CLAY_Y, s * DECK_Y)), .03, 'y')
        g.box((s * CLAY_X, 0, .03), (.24, 2 * CLAY_Y + .24, .16), mat(WOOD, 'wood')); g.box((0, s * CLAY_Y, .03), (2 * CLAY_X, .24, .16), mat(WOOD, 'wood'))
    return g


PALMS = [(-11.7, -13.6, 9.2, 3.4, .5), (-11.9, 5.4, 10.2, 3.6, -.25), (11.9, 12.8, 9.4, 3.2, 3.5), (12.0, -5.6, 10.4, 3.3, 2.9), (-16.5, -5, 8.0, 1.5, 2.2), (17.5, 4, 8.6, 1.6, .4), (-15.5, 17.5, 8.8, 2.2, -.7), (15.8, -17.2, 8.6, 2.2, 2.4)]


def near():
    b, s = B('near'), B('sway')
    # pier skirt and pilings
    for sx in (-1, 1):
        for i in range(17): y = -DECK_Y + .4 + i * (2 * DECK_Y - .8) / 16; b.tube([(sx * (DECK_X - .1), y, WATER - .8), (sx * (DECK_X - .1), y, .02)], [.20, .17], mat(DARKW, 'wood'), 8, smooth=False)
        b.box((sx * (DECK_X + .02), 0, -.18), (.14, 2 * DECK_Y, .34), mat(WOOD, 'wood')); b.box((0, sx * (DECK_Y + .02), -.18), (2 * DECK_X, .14, .34), mat(WOOD, 'wood'))
        for i in range(9): x = -DECK_X + .4 + i * (2 * DECK_X - .8) / 8; b.tube([(x, sx * (DECK_Y - .1), WATER - .8), (x, sx * (DECK_Y - .1), .02)], [.20, .17], mat(DARKW, 'wood'), 8, smooth=False)
    # fences: inner along the clay, outer at both ends
    for sx in (-1, 1):
        rope_fence(b, [(sx * 9.55, 4.2), (sx * 9.55, 17.0)], .03, 2.13, 3); rope_fence(b, [(sx * 9.55, -17.0), (sx * 9.55, -4.2)], .03, 2.13, 3)
        rope_fence(b, [(-12.6, sx * 21.3), (12.6, sx * 21.3)], .03, 2.29, 4)
    # houses: (side, y, kwargs). Each one faces the court.
    rows = [
        (1, -12.4, dict(w=5.6, wall=TEAL, txt='WARUNG DEUCE', scol='#b8322a', aw=(CREAM, '#2aa06a'))),
        (1, -4.2, dict(w=4.4, wall='#e9b44c', trim=CREAM, roof='thatch', front='home', scol=BLUE, aw=(CREAM, RED))),
        (1, 4.0, dict(w=5.4, wall='#d9573f', txt='SEWA RAKET', scol='#1c5f7a', aw=(CREAM, '#e2603c'))),
        (1, 12.2, dict(w=5.0, wall='#4fa3b8', roof='thatch', txt='ES KELAPA', scol='#2d7a4a', aw=(YEL, CREAM))),
    ]
    for side in (1, -1):
        for i, (sd, y, kw) in enumerate(rows):
            kw = dict(kw)
            if side < 0: kw.update([dict(wall='#c94f3d', txt='KOPI SMASH', aw=(CREAM, RED), scol='#234a5e'), dict(wall='#3aa38c', roof='tile', scol=RED), dict(wall='#ead9a8', trim='#2b8a80', txt='IKAN BAKAR', scol='#d6402f', roof='thatch', aw=(CREAM, TEAL)), dict(wall='#efa63c', txt='TOKO BOLA', roof='tile', rcol='#c9502e', scol='#6a3fa0', aw=(CREAM, '#6a3fa0'))][i])
            yy = y * side
            with b.at(side * 14.35, yy, 0, side * -math.pi / 2): house(b, **kw)
            # hanging lanterns on the porch
            for k in (-1, 1): lantern(b, side * 13.35, yy + k * 1.9, 2.15, R.choice(['#ffcf5e', '#ff9a5a', '#fff0c0']))
    # palms
    for i, (x, y, h, l, az) in enumerate(PALMS):
        top = palm_trunk(b, x, y, 0 if abs(x) < 13 else WATER, h if abs(x) < 13 else h + 1.7, l, az); palm_crown(s, top)
        if abs(x) < 13:
            for k in range(8): a = TAU * k / 8; b.ball((x + math.cos(a) * .55, y + math.sin(a) * .55, .08), (.2, .2, .17), mat('#cfc3ae', 'rock'), 8)
            b.ball((x, y, .02), (.55, .55, .12), mat('#7a5a3a', 'rock'), 12)
            for k in range(7): a = TAU * k / 7; leaf(b, Vector((x + math.cos(a) * .3, y + math.sin(a) * .3, .1)), Vector((math.cos(a) * .7, math.sin(a) * .7, .8)).normalized(), .55, .1, '#4fae4a')
    # props on the boardwalk
    for side in (-1, 1):
        pot_plant(b, side * 10.2, side * -8.4, .03, 1.15); pot_plant(b, side * 12.3, side * -9.0, .03, 1.0, BLUE); pot_plant(b, side * 10.2, side * 8.6, .03, 1.1, '#e0a030'); pot_plant(b, side * 12.4, side * .2, .03, 1.2)
        barrel(b, side * 12.2, side * -16.2, .03); barrel(b, side * 11.4, side * -16.9, .03, WOOD2); barrel(b, side * 12.3, side * 8.0, .03)
        crate(b, side * 12.2, side * 1.2, .03, .62, .2, ['#f28a1e', '#ffb03a']); crate(b, side * 11.4, side * 16.6, .03, .7, .4, ['#d9f24a', '#e8ff5a']); crate(b, side * 12.2, side * 16.4, .03, .62, -.1); crate(b, side * 12.1, side * 16.45, .66, .5, .5, ['#5fae3a', '#8bc34a'])
        umbrella_table(b, side * 11.4, side * -1.2, .03, CREAM, RED if side > 0 else BLUE); umbrella_table(b, side * 11.3, side * 9.7, .03, YEL, CREAM)
        surfboard(b, side * 13.05, side * 8.9, .03, side * -math.pi / 2, '#ffd45e', '#ff6f59'); surfboard(b, side * 13.05, side * 8.2, .03, side * -math.pi / 2, '#7fd6d2', '#ffffff')
        for y in (-17.4, -8.3, .1, 8.3, 17.4): pole(b, side * 12.75, y)
        for y0, y1 in ((-17.4, -8.3), (-8.3, .1), (.1, 8.3), (8.3, 17.4)): bunting(s, (side * 12.75, y0, 4.45), (side * 12.75, y1, 4.45), .7)
        # flags on the end rails
        for x in (-8.2, 8.2):
            b.tube([(x, side * 21.3, 0), (x, side * 21.3, 4.3)], .06, mat(CREAM, 'paint'), 8); w = 7; vs, fs = [], []
            for k in range(w): t = k / (w - 1); vs += [(x + t * 1.6, side * 21.3 + .14 * math.sin(t * 5), 4.2 - .1 * t), (x + t * 1.6, side * 21.3 + .14 * math.sin(t * 5 + .5), 3.15 - .05 * t)]
            fs = [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(w - 1)]; c = YEL if side < 0 else '#6a4be0'; s.mesh(vs, fs, mat(c, 'cloth'), 1); s.mesh([Vector(v) + Vector((0, .012, 0)) for v in vs], [f[::-1] for f in fs], mat(c, 'cloth'), 1)
    courtside(b)
    # moored boats by the pier
    with b.at(-17.6, -20.5, WATER + .35, 1.2): boat(b, 5, '#2f7fb8', YEL, sail=RED)
    with b.at(17.4, 20.6, WATER + .35, 4.2): boat(b, 5, '#d6402f', CREAM, sail=TEAL)
    with b.at(-17.2, 22.0, WATER + .35, -.4): boat(b, 4.6, '#1f9e8f', CREAM)
    with b.at(17.0, -22.4, WATER + .35, 2.8): boat(b, 4.6, '#f4b82e', RED)
    return b, s


def far():
    b = B('far'); cols = [TEAL, '#d9573f', '#e9b44c', '#4fa3b8', '#ead9a8', '#c94f3d', '#3aa38c']
    for sg in (1, -1):
        for i, x in enumerate((-31, -21.5, -12.5, -3.5, 5, 13.5, 22.5, 32)):
            y = sg * (40 + 3.5 * math.sin(i * 2.1) + abs(x) * .12);
            with b.at(x + R.uniform(-.8, .8), y, .35, (0 if sg > 0 else math.pi) + R.uniform(-.22, .22), 1.12): house(b, w=R.uniform(4.2, 5.6), d=3.6, h=2.6, wall=cols[(i + (sg > 0)) % 7], roof='thatch' if (i + (sg > 0)) % 2 else 'tile', front='home' if i % 3 else 'shop', aw=(CREAM, cols[(i + 3) % 7]), lod=2, porch=1.6)
        for x0, x1 in ((-29, -13), (-11, 4), (6, 22)):           # walkways between huts
            planks_deck(b, x0, x1, *sorted((sg * 38.1, sg * 39.3)), .30, 'y', .6)
            for k in range(6): x = x0 + (x1 - x0) * k / 5; b.tube([(x, sg * 38.1, WATER - .5), (x, sg * 38.1, 1.1)], .10, mat(DARKW, 'wood'), 6)
        for x, y, rz, h, st, sl in ((-17, 30, .3, RED, CREAM, YEL), (9.5, 32, 2.7, BLUE, YEL, None), (24, 29, .8, TEAL, CREAM, RED), (-34, 33, -.5, YEL, RED, None)):
            with b.at(x, sg * y, WATER + .38, rz): boat(b, 5.6, h, st, sail=sl)
        for x, y, r, h in ((-46, 72, 17, 11), (-14, 92, 20, 15), (24, 84, 18, 10), (54, 70, 15, 13)):   # islands
            f = lambda d: 1 + .30 * noise.noise(d * 1.7 + Vector((x, y, 0))) + .10 * noise.noise(d * 5)
            b.ball((x, sg * y, WATER - .5), (r, r * .75, h), mat('#5aa864', 'rock'), 28, 1, f); b.ball((x, sg * y, WATER - .4), (r * 1.14, r * .9, 1.1), mat('#efdcae', 'rock'), 24, 1, f)
            for k in range(6): px, py = x + R.uniform(-.75, .75) * r, sg * (y - r * .62); top = palm_trunk(b, px, py, WATER, R.uniform(6, 8.5), R.uniform(-1.5, 1.5), 0); palm_crown(b, top, 9, 3.4, 3)
        for k in range(9): x, y = R.uniform(-28, 28), sg * R.uniform(25.5, 30); b.ball((x, y, WATER), (R.uniform(.4, 1), R.uniform(.4, .8), R.uniform(.3, .7)), mat('#8d8f8a', 'rock'), 9, fn=lambda d: 1 + .3 * noise.noise(d * 2.5 + Vector((x, 0, 0))))
    for sx in (1, -1):      # side islands so the flanks are not empty
        for y, r, h in ((-38, 14, 9), (6, 17, 13), (44, 13, 8)):
            x = sx * 62; f = lambda d: 1 + .30 * noise.noise(d * 1.7 + Vector((x, y, 5))); b.ball((x, y, WATER - .5), (r * .8, r, h), mat('#5aa864', 'rock'), 28, 1, f); b.ball((x, y, WATER - .4), (r * .95, r * 1.12, 1.1), mat('#efdcae', 'rock'), 24, 1, f)
    return b


