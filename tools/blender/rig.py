"""The skeleton every character shares, in game space: x = the person's left, y = up, z = forward.

Every bone rests with an identity rotation, so poses are easy to mirror and mix in code.
"""
from mathutils import Vector
V = Vector
BONES = {  # name: (parent, joint position)
    'root': (None, (0, 0, 0)),
    'hips': ('root', (0, .770, 0)), 'spine': ('hips', (0, .865, .004)), 'chest': ('spine', (0, .985, .002)), 'neck': ('chest', (0, 1.196, -.008)), 'head': ('neck', (0, 1.262, .004)),
    'eyes': ('head', (0, 1.42, .15)), 'crest': ('head', (0, 1.60, -.04)), 'pony': ('head', (0, 1.50, -.185)),
    'tail1': ('hips', (0, .80, -.10)), 'tail2': ('tail1', (0, .80, -.28)), 'tail3': ('tail2', (0, .80, -.46)),
    'racket': ('handR', (0, 0, 0)),  # placed below
}
ARM = V((.735, -.678, 0))  # arms rest out and down
CLAV, SHOULDER = V((.035, 1.128, .012)), V((.158, 1.118, -.006))
UPPER, FORE, PALM = .246, .226, .070
for s, S in ((1, 'L'), (-1, 'R')):
    m = lambda p: (p[0] * s, p[1], p[2]); e = SHOULDER + ARM * UPPER; w = e + ARM * FORE
    BONES[f'clav{S}'] = ('chest', m(CLAV)); BONES[f'arm{S}'] = (f'clav{S}', m(SHOULDER)); BONES[f'fore{S}'] = (f'arm{S}', m(e)); BONES[f'hand{S}'] = (f'fore{S}', m(w))
    BONES[f'leg{S}'] = ('hips', m((.086, .735, 0))); BONES[f'shin{S}'] = (f'leg{S}', m((.086, .402, .008))); BONES[f'foot{S}'] = (f'shin{S}', m((.086, .078, -.012))); BONES[f'toe{S}'] = (f'foot{S}', m((.086, .030, .098)))
PALM_N = V((-.678, -.735, 0))  # the left palm faces the thigh
g = SHOULDER + ARM * (UPPER + FORE + PALM) + PALM_N * .030; BONES['racket'] = ('handR', (-g[0], g[1], g[2]))
GRIP = .42  # how far the handle leans from straight across the palm toward the fingers
ORDER = []
while len(ORDER) < len(BONES): ORDER += [n for n, (p, _) in BONES.items() if n not in ORDER and (p is None or p in ORDER)]
ANIMATED = ['hips', 'spine', 'chest', 'neck', 'head'] + [f'{b}{S}' for S in 'LR' for b in ('clav', 'arm', 'fore', 'hand', 'leg', 'shin', 'foot', 'toe')]
CHILD = {**{f'{a}{S}': f'{b}{S}' for S in 'LR' for a, b in (('clav', 'arm'), ('arm', 'fore'), ('fore', 'hand'), ('leg', 'shin'), ('shin', 'foot'), ('foot', 'toe'))}}
