// Small helpers for the 3D match.
import * as THREE from 'three';

export const SHOT_COLOR = {
  drive: '#ff8a1f',
  slice: '#38b6ff',
  lob: '#ffe14a',
  drop: '#ff6fb1',
  smash: '#ff4133',
  serve: '#ffffff',
  toss: '#ffffff',
};

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  sm = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const _v = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  _o = new THREE.Object3D();

export function starShape(n, r0, r1) {
  const s = new THREE.Shape();
  for (let i = 0; i <= n * 2; i++) {
    const r = i % 2 ? r1 : r0,
      a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2;
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ShapeGeometry(s);
}

export const flat = (g, color, o = 1, order = 2) => {
  const m = new THREE.Mesh(
    g.rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false, fog: false }),
  );
  m.renderOrder = order;
  return m;
};
