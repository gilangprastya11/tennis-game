// Sizes of the body, and the poses every character shares.
import { B, BONES, clip, loadClips, mix, newPose, sample } from './anim.js';
import { prepareAvatars, rigSource } from './avatar.js';
import { Q, V, basis } from './maths.js';

export const SCALE = 1.14; // characters are a little larger than life so they read from the far baseline
export const TALL = [0.94, 1, 1.055];
export const PAR = BONES.map(
  (n) =>
    ({
      hips: -1,
      spine: B.hips,
      chest: B.spine,
      neck: B.chest,
      head: B.neck,
      clavL: B.chest,
      clavR: B.chest,
      armL: B.clavL,
      armR: B.clavR,
      foreL: B.armL,
      foreR: B.armR,
      handL: B.foreL,
      handR: B.foreR,
      legL: B.hips,
      legR: B.hips,
      shinL: B.legL,
      shinR: B.legR,
      footL: B.shinL,
      footR: B.shinR,
      toeL: B.footL,
      toeR: B.footR,
    })[n],
);

export const LOWER = new Set(
  ['hips', 'legL', 'legR', 'shinL', 'shinR', 'footL', 'footR', 'toeL', 'toeR'].map((n) => B[n]),
);
export const GRIP = 0.42,
  STRINGS = 0.455; // see tools/blender/rig.py

export let R = null; // rest offsets and frames, shared by everyone
export function prepareCharacters(gltf, motion) {
  loadClips(motion);
  prepareAvatars(gltf);
  const src = rigSource(),
    pos = {};
  src.bones.forEach((b) => {
    pos[b.name] = b.position.clone();
  });
  const off = BONES.map((n) => pos[n]),
    arm = { L: pos.foreL.clone().normalize(), R: pos.foreR.clone().normalize() },
    z = V(0, 0, 1);
  R = {
    pos,
    off,
    arm,
    upper: pos.foreL.length(),
    fore: pos.handL.length(),
    thigh: pos.shinL.length(),
    shin: pos.footL.length(),
    ankle: 0.078,
    grip: pos.racket.clone(),
    gripL: V(-pos.racket.x, pos.racket.y, pos.racket.z),
  };
  const d0 = z.clone().multiplyScalar(Math.cos(GRIP)).addScaledVector(arm.R, Math.sin(GRIP)),
    n = V(0.678, -0.735, 0);
  R.side = V().crossVectors(n, d0).normalize();
  R.racketRest = basis(Q(), d0, R.side).invert();
  R.d0 = d0;
  R.armRest = { L: basis(Q(), arm.L, z).invert(), R: basis(Q(), arm.R, z).invert() };
  // a ready stance leans on nobody's better side: average it with its mirror image
  const a = sample('ready', 0, newPose()),
    b = sample('ready', 0, newPose(), true);
  R.ready = mix(newPose(), a, b, 0.5);
  const up = sample('idle', 0.4, newPose()),
    un = sample('idle', 0.4, newPose(), true);
  mix(up, up, un, 0.5);
  mix(R.ready, R.ready, up, (j) => (LOWER.has(j) ? 0.22 : 0.5));
  R.ready.p[0] = R.ready.p[2] = 0;
  R.stride = Object.fromEntries(
    ['walk', 'jog', 'sprint', 'shuffle'].map((n) => [
      n,
      Math.hypot(...clip(n).ground) *
        clip(n).dur *
        (globalThis.__k?.[n] ?? { walk: 0.52, jog: 0.75, sprint: 0.6, shuffle: 0.7 }[n]),
    ]),
  );
}

export const arr = () => ({ g: [0, 0, 0], d: [0, 1, 0], n: [0, 0, 1], l: [0, 0, 0], on: 0 });
export const FIELDS = ['g', 'd', 'n', 'l'];
export const ELBOW = { R: V(-0.62, -0.7, -0.42), L: V(0.62, -0.7, -0.42) };
