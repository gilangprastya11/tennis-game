"""Builds one part of a venue and bakes its lighting.

blender -b --factory-startup -P venue.py -- <out_dir> <venue> <job> [--draft] [--font path.ttf]
venues: harbour, terraces, rooftop, stadium (one script each, on top of kit.py)
jobs: ground   top-down render of the court and its surround, with shadows
      near     geometry + baked atlas for everything around the court
      far      geometry + baked atlas for the distance (not every venue has one)
      preview  one render from the game camera
Each writes <job>.glb and/or <job>.png to out_dir.
"""
import bpy, sys, os, math, importlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import kit

VENUE, JOB = argv[1], argv[2]
bpy.ops.wm.read_factory_settings(use_empty=True); V = importlib.import_module(VENUE); sc = setup(V.LIGHT); SPP = 24 if DRAFT else 160


def built(x): return [o.build() for o in (x if isinstance(x, tuple) else (x,)) if o.v]


def camera(**k): c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera = c; c.data.clip_end = 400; return c


if JOB == 'ground':
    g = V.ground().build()
    for o in built(V.near()): o.visible_camera = False
    if 'base' in bpy.data.objects: bpy.data.objects['base'].visible_camera = False
    H = 2048 if DRAFT else 4096; W = int(H * DECK_X / DECK_Y) // 4 * 4; cam = camera(); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2 * DECK_Y; cam.location = (0, 0, 60)
    render_float(sc, W, H, 32 if DRAFT else 128, 'ground')
elif JOB == 'near': g = V.ground().build(); bake(sc, built(V.near()), 2048 if DRAFT else 4096, SPP, 'near', [g])
elif JOB == 'far': bake(sc, built(V.far()), 2048, SPP, 'far')
elif JOB == 'preview':
    built(V.ground()); built(V.near())
    if hasattr(V, 'far'): built(V.far())
    cam = camera(); cam.data.angle = math.radians(62); cam.location = (0, -21.5, 8.6); cam.rotation_euler = (math.radians(74), 0, 0); render_float(sc, 1600, 900, 40, 'preview')
print(f'[{time.time() - T0:5.1f}s] DONE {VENUE} {JOB}')
