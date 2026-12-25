// Vectors and helpers shared by the parts of a character.
import * as THREE from 'three';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  Q = () => new THREE.Quaternion();

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  sm = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

export const lerp = (a, b, t) => a + (b - a) * t,
  damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

export const _m = new THREE.Matrix4(),
  _x = V(),
  _y = V(),
  _z = V();

/** Rotation whose y axis is `y` and whose z axis is as close as possible to `z`. */
export function basis(out, y, z) {
  _y.copy(y).normalize();
  _x.crossVectors(_y, z);
  if (_x.lengthSq() < 1e-8) _x.set(1, 0.01, 0).cross(_y);
  _x.normalize();
  _z.crossVectors(_x, _y);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

export const _a = V(),
  _b = V(),
  _c = V(),
  _d = V(),
  _e = V(),
  _f = V(),
  _q = Q(),
  _r = Q(),
  _s = Q(),
  _eu = new THREE.Euler(0, 0, 0, 'YXZ');

export const nearest = (a, prev) => {
  while (a - prev > Math.PI) a -= 2 * Math.PI;
  while (a - prev < -Math.PI) a += 2 * Math.PI;
  return Math.abs(a) > 3.6 ? a - Math.sign(a) * 2 * Math.PI : a;
};

export const _gd = V(),
  _gn = V(),
  _gl = V(),
  _hd = V(),
  _gg = V(),
  _pf = V(),
  _pp = V(),
  _th = V(),
  _hf = V(),
  _wr = V(),
  _el = V(),
  _up = V(),
  _fw = V(),
  _pn = V(),
  _pl = V(),
  _g1 = Q(),
  _g2 = Q();
