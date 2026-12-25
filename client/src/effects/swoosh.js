// The ribbon behind a swinging racket.
import * as THREE from 'three';
import { _v, clamp, shader } from './pool.js';

/** Part of Effects, which is put together in effects.js. */
export const swoosh = {
  _ribbons() {
    this.S = 40;
    this.rib = Array.from({ length: 6 }, () => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.S * 6), 3));
      g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(this.S * 4), 2));
      const ix = [];
      for (let i = 0; i < this.S - 1; i++) {
        const a = i * 2;
        ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      g.setIndex(ix);
      const m = new THREE.Mesh(
        g,
        shader(
          'attribute vec2 aA; varying vec2 vA; void main(){ vA = aA; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
          'uniform vec3 uCol; varying vec2 vA; void main(){ float e = vA.y; gl_FragColor = vec4(mix(uCol, vec3(1.), .35 + .65 * e * e), vA.x * (.22 + .78 * e * e)); }',
          { uCol: { value: new THREE.Color('#fff') } },
        ),
      );
      m.frustumCulled = false;
      m.renderOrder = 5;
      m.visible = false;
      this.scene.add(m);
      return { mesh: m, pts: [], who: null };
    });
  },
  /** Call every frame while a racket is being swung: a and b are the throat and tip of its head. */
  sweep(who, now, a, b, col, k = 1) {
    let r = this.rib.find((q) => q.who === who);
    if (!r) {
      r = this.rib.find((q) => !q.who);
      if (!r) return;
      r.who = who;
      r.pts.length = 0;
    }
    r.mesh.material.uniforms.uCol.value.set(col);
    r.k = k;
    r.pts.push({ t: now, a: a.clone(), b: b.clone() });
    if (r.pts.length > 30) r.pts.shift();
  },
  _sweeps(now) {
    const LIFE = 0.19;
    for (const r of this.rib) {
      if (!r.who) continue;
      while (r.pts.length && now - r.pts[0].t > LIFE) r.pts.shift();
      const P = r.pts,
        n = P.length;
      if (n < 2) {
        r.mesh.visible = false;
        if (!n) r.who = null;
        continue;
      }
      const pos = r.mesh.geometry.attributes.position,
        al = r.mesh.geometry.attributes.aA;
      for (let i = 0; i < this.S; i++) {
        const u = (i / (this.S - 1)) * (n - 1),
          j = Math.min(n - 2, Math.floor(u)),
          f = u - j,
          at = (k) => P[clamp(k, 0, n - 1)];
        const age = (now - (P[j].t + (P[j + 1].t - P[j].t) * f)) / LIFE,
          fast = clamp((P[j].b.distanceTo(P[j + 1].b) / Math.max(0.004, P[j + 1].t - P[j].t) - 5) / 12, 0, 1);
        for (const [q, e] of [
          ['a', 0],
          ['b', 1],
        ]) {
          cr(_v, at(j - 1)[q], at(j)[q], at(j + 1)[q], at(j + 2)[q], f);
          pos.setXYZ(i * 2 + e, _v.x, _v.y, _v.z);
          al.setXY(i * 2 + e, Math.max(0, 1 - age) * fast * 0.85 * r.k, e);
        }
      }
      pos.needsUpdate = al.needsUpdate = true;
      r.mesh.visible = true;
    }
  },
};

/** Catmull-Rom through four points. */
function cr(o, a, b, c, d, t) {
  const t2 = t * t,
    t3 = t2 * t;
  for (const k of ['x', 'y', 'z'])
    o[k] =
      0.5 *
      (2 * b[k] +
        (c[k] - a[k]) * t +
        (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 +
        (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3);
  return o;
}
