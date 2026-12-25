// Fixed pools of particles drawn by the graphics card.
import * as THREE from 'three';

export const R = Math.random,
  spread = (k) => (R() - 0.5) * 2 * k,
  clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const _c = new THREE.Color(),
  _v = new THREE.Vector3(),
  _w = new THREE.Vector3();

/** Four different puffs side by side. Red is how thick the dust is, green how much light it catches. */
export function puffTexture() {
  const N = 64,
    d = new Uint8Array(N * 4 * N * 4),
    h = (x, y) => {
      const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
      return s - Math.floor(s);
    };
  const noise = (x, y) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      f = x - i,
      g = y - j,
      u = f * f * (3 - 2 * f),
      v = g * g * (3 - 2 * g);
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
  };
  const fbm = (x, y) => noise(x, y) * 0.5 + noise(x * 2.1 + 5, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3 + 9) * 0.2;
  const thick = (k, x, y) => {
    const r = Math.hypot(x, y),
      n = fbm(x * 2.4 + k * 17 + 40, y * 2.4 + k * 31 + 40);
    return clamp((1 - r - (n - 0.32) * 1.05) * 2.1, 0, 1) * clamp((1 - r) * 4, 0, 1);
  };
  for (let k = 0; k < 4; k++)
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const u = (x / (N - 1)) * 2 - 1,
          v = (y / (N - 1)) * 2 - 1,
          t = thick(k, u, v),
          lit = clamp(0.55 + v * 0.3 + (t - thick(k, u - 0.12, v + 0.16)) * 1.3, 0, 1),
          o = (y * N * 4 + k * N + x) * 4;
        d[o] = t * 255;
        d[o + 1] = lit * 255;
        d[o + 3] = 255;
      }
  const t = new THREE.DataTexture(d, N * 4, N);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** A pool of quads. attrs: { name: size }. Each particle is a plain object; `write` copies it to the GPU arrays. */
export class Pool {
  constructor(scene, n, attrs, mat, order) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = {};
    for (const [k, s] of Object.entries(attrs)) {
      const b = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s);
      b.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(k, b);
      this.a[k] = b;
    }
    this.n = n;
    this.live = [];
    this.free = Array.from({ length: n }, () => ({}));
    g.instanceCount = 0;
    this.g = g;
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  /** Takes the oldest one if all are in use. */
  add(o) {
    const p = this.free.pop() ?? this.live.shift();
    for (const k in p) delete p[k];
    Object.assign(p, o);
    p.age = -(o.wait ?? 0);
    this.live.push(p);
    return p;
  }
  step(dt, move, write) {
    let k = 0;
    const L = this.live;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.free.push(p);
        continue;
      }
      L[k++] = p;
    }
    L.length = k;
    let n = 0;
    for (const p of L) {
      if (p.age < 0) continue;
      move(p, dt);
      write(p, n++);
    }
    this.g.instanceCount = n;
    this.mesh.visible = n > 0;
    if (n)
      for (const b of Object.values(this.a)) {
        b.clearUpdateRanges();
        b.addUpdateRange(0, n * b.itemSize);
        b.needsUpdate = true;
      }
  }
  clear() {
    this.free.push(...this.live);
    this.live.length = 0;
    this.g.instanceCount = 0;
    this.mesh.visible = false;
  }
}

const OUT = '\n#include <colorspace_fragment>\n';
export const shader = (vertexShader, fragmentShader, uniforms = {}, o = {}) =>
  new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader: `${fragmentShader.replace(/\}\s*$/, '')} ${OUT} }`,
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    ...o,
  });

export const SMOKE = 0,
  RING = 1,
  GLOW = 2;
