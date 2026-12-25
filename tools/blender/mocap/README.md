# Recorded motion

`anims.py` reads these files and writes the game's clips. Players never download them.

| File | Used for | Source and terms |
| --- | --- | --- |
| `102_27.bvh`, `124_07.bvh` (and `76_11.bvh`, a backward run kept for comparison with `--raw`, not in the game) | side-steps, ready stance, the body turn in ground strokes | [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu), from the [BVH copy](https://github.com/una-dinosauria/cmu-mocap). Free to use, including in products; the recordings themselves may not be resold. |
| `ual1.glb`, `ual2.glb` | idle, walk, jog, sprint, sit, dance, serve and more | [Universal Animation Library](https://opengameart.org/content/universal-animation-library) and [Library 2](https://opengameart.org/content/universal-animation-library-2) by Quaternius, CC0 |

The CMU data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

No freely licensed recording of tennis strokes was found, so the racket paths are written by hand in `client/src/players/strokes.js`.
