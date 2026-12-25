// Stars, confetti and cannons.
import * as THREE from 'three';
import { sfx } from '../sound/sfx.js';
import { _o } from './helpers.js';

/** Part of View, which is put together in view.js. */
export const party = {
  _cannons(n, col) {
    for (let i = 0; i < n; i++)
      this._at(this.rt + i * 0.55, () => {
        for (const x of [-7, 7]) {
          this.fx.cannon(x, (i % 2 ? -1 : 1) * 6, [col, '#ffffff', '#ffe45c']);
          this._burst(x, i % 2 ? -6 : 6, col);
          if (!this.quiet) sfx('pop', { p: { x, y: 1, z: i % 2 ? -6 : 6 } });
        }
      });
  },
  _burst(x, z, col, y = 0.7, n = 26, k = 1) {
    const cols = [col, '#ffffff', '#ffb81c', '#19b5a5', '#ff5d48'];
    for (let i = 0; i < n; i++) {
      const d = this.pd[(this.pi = (this.pi + 1) % this.P)];
      Object.assign(d, {
        x,
        y,
        z,
        vx: k < 1 ? (Math.random() - 0.5) * 4 : -Math.sign(x) * (1 + Math.random() * 3.4),
        vy: (6 + Math.random() * 5) * k,
        vz: (Math.random() - 0.5) * 4,
        life: 2.6 + Math.random(),
        max: 3.4,
        size: 0.14,
        g: 7,
        r: Math.random() * 6,
        vr: (Math.random() - 0.5) * 12,
        flat: true,
      });
      this.parts.setColorAt(this.pi, new THREE.Color(cols[i % 5]));
    }
    this.parts.instanceColor.needsUpdate = true;
  },
  _star(p, col, size, spiky) {
    const s = this.stars.reduce((a, b) => (a.userData.t > b.userData.t ? a : b));
    s.geometry = spiky ? s.userData.burst : s.userData.star;
    s.position.set(p.x, p.y, p.z);
    s.material.color.set(col);
    s.userData.t = 0;
    s.userData.size = size;
    s.userData.rot = Math.random() * 3;
    s.visible = true;
  },
  _confetti(dt) {
    if (this.now > (this.confettiUntil ?? 0)) return;
    this.cf = (this.cf ?? 0) + dt * 46;
    const cols = ['#ffb81c', '#7a5cf0', '#ff5d48', '#19b5a5', '#ffffff'];
    const close = this.mode === 'podium';
    while (this.cf > 1) {
      this.cf--;
      const d = this.pd[(this.pi = (this.pi + 1) % this.P)];
      Object.assign(d, {
        x: (Math.random() - 0.5) * (close ? 11 : 15),
        y: 6 + Math.random() * 2,
        z: close ? 3 + (Math.random() - 0.5) * 5 : (Math.random() - 0.5) * 24,
        vx: (Math.random() - 0.5) * 1.5,
        vy: -1,
        vz: (Math.random() - 0.5) * 1.5,
        life: 3.6,
        max: 3.6,
        size: 0.15,
        g: 1.3,
        r: Math.random() * 6,
        vr: (Math.random() - 0.5) * 12,
        flat: true,
      });
      this.parts.setColorAt(this.pi, new THREE.Color(cols[this.pi % 5]));
    }
    this.parts.instanceColor.needsUpdate = true;
  },
  _fx(dt) {
    for (const s of this.stars) {
      if (!s.visible) continue;
      const u = (s.userData.t += dt),
        k = u / 0.3;
      if (k > 1) {
        s.visible = false;
        continue;
      }
      s.scale.setScalar(s.userData.size * (0.35 + 0.9 * Math.sqrt(k)) * (1 - k * k * 0.55));
      s.material.opacity = 1 - k * k;
      s.quaternion.copy(this.cams[0].quaternion);
      s.rotateZ(s.userData.rot + k * 0.7);
    }
    for (let i = 0; i < this.P; i++) {
      const d = this.pd[i];
      if (d.life <= 0) {
        if (d.on) {
          d.on = false;
          _o.scale.setScalar(0);
          _o.updateMatrix();
          this.parts.setMatrixAt(i, _o.matrix);
        }
        continue;
      }
      d.on = true;
      d.life -= dt;
      d.vy -= d.g * dt;
      if (d.flat) d.vy = Math.max(d.vy, -1.7);
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      if (d.y < 0.03) {
        d.y = 0.03;
        d.vx *= 0.8;
        d.vz *= 0.8;
        d.vy = 0;
        d.vr *= 0.7;
      }
      d.r += d.vr * dt;
      _o.position.set(d.x, d.y, d.z);
      _o.rotation.set(d.r, d.r * 0.7, d.r * 1.3);
      const q = d.size * Math.min(1, d.life / (d.max * 0.35));
      _o.scale.set(q, q * (d.flat ? 0.6 : 1), q);
      _o.updateMatrix();
      this.parts.setMatrixAt(i, _o.matrix);
    }
    this.parts.instanceMatrix.needsUpdate = true;
  },
};
