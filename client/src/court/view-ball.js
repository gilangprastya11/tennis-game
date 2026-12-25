// The ball: flight, bounces, net, trail and landing mark.
import { ballAt } from '../../../shared/ball.js';
import * as THREE from 'three';
import { lag } from '../sound/audio.js';
import { sfx } from '../sound/sfx.js';
import { _v, _w, clamp } from './helpers.js';

/** Part of View, which is put together in view.js. */
export const ball = {
  _ball(dt) {
    const P = this.path;
    if (!P) return null;
    const b = ballAt(P.segs, this.rt);
    this.slip.multiplyScalar(Math.exp(-(this.slipRate ?? 15) * dt));
    this.ball.visible = this.blob.visible = true;
    this.ball.position.set(b.x, b.y, b.z).add(this.slip);
    const sp = Math.hypot(b.vx, b.vy, b.vz);
    if (!b.resting) {
      this.felt.rotation.x += b.vz * dt * 3;
      this.felt.rotation.z -= b.vx * dt * 3;
    }
    this._shape(b, sp, dt);
    this.blob.position.set(this.ball.position.x, 0.026, this.ball.position.z);
    this.blob.scale.setScalar(1 + this.ball.position.y * 0.16);
    this.blob.material.opacity = 0.55 / (1 + this.ball.position.y * 0.28);
    while (P.bs[P.bi] && this.rt >= P.bs[P.bi].t) {
      const q = P.bs[P.bi++];
      if (P.bi < 6 && Math.abs(q.x) < 13 && Math.abs(q.z) < 21.5) {
        const v = ballAt(P.segs, q.t - 0.005),
          k = this._thump(P, q, P.bi - 1);
        this.fx.bounce(q, v, k, P.bi === 1 && P.type !== 'toss');
        if (k > 0.25) {
          this.squash = 0.4 + k * 0.6;
          this.squashUp = true;
        }
        if (P.type === 'smash' && P.bi === 1)
          this.cams.forEach((c) => (c.userData.shake = Math.max(c.userData.shake, 0.09)));
      }
    }
    while (P.bs[P.si] && this.rt >= P.bs[P.si].t - 0.06 - lag()) {
      const q = P.bs[P.si];
      if (!this.quiet && P.si < 6 && q.t > this.rt - 0.1 && Math.abs(q.x) < 13 && Math.abs(q.z) < 21.5)
        sfx('bounce', this._sound(q.x, q.z), this._thump(P, q, P.si), {
          p: { x: q.x, y: 0, z: q.z },
          wait: q.t - this.rt,
        });
      P.si++;
    }
    if (P.net && !P.netHeard && this.rt >= P.net.t1 - 0.05 - lag()) {
      P.netHeard = true;
      const n = ballAt(P.segs, P.net.t1);
      if (!this.quiet && P.net.t1 > this.rt - 0.1)
        sfx('net', clamp(Math.abs(P.net.v.z) / 22, 0.2, 1), { p: n, wait: P.net.t1 - this.rt });
    }
    if (P.net && !P.netDone && this.rt >= P.net.t1) {
      P.netDone = true;
      const n = ballAt(P.segs, P.net.t1);
      this.world.hitNet(n.x, n.y, -Math.sign(P.net.p.z));
      this.fx.net({ x: n.x, y: n.y, z: Math.sign(P.net.p.z) * 0.1 }, Math.sign(P.net.p.z));
    }
    if (sp > 17 && this.phase === 'rally' && !P.bi) {
      this.wake = (this.wake ?? 0) + dt;
      if (this.wake > 0.028) {
        this.wake = 0;
        this.fx.wake(this.ball.position, '#ffffff');
      }
    }
    const L = P.land,
      show = L && this.rt < L.t && this.phase === 'rally';
    this.land.visible = !!show;
    if (show) {
      this.land.position.x = L.x;
      this.land.position.z = L.z;
      const left = (L.t - this.rt) / Math.max(0.3, L.t - P.t0);
      this.landIn.scale.setScalar(0.45 + left * 1.5);
      this.landIn.material.opacity = 0.85 * (1 - left * 0.6);
      this.landDot.material.opacity = 0.18 + 0.22 * (1 - left);
    }
    // trail
    const on = P.type !== 'toss' && !b.resting && sp > 2 && P.bi < 3;
    this.trails.forEach((tr, v) => {
      tr.visible = on && (v === 0 || this.split);
      if (!tr.visible) return;
      const pos = tr.geometry.attributes.position,
        col = tr.geometry.attributes.color,
        eye = this.cams[v].position,
        w0 = P.q === 'perfect' ? 0.2 : 0.13,
        span = P.q === 'perfect' ? 0.34 : 0.22;
      let prev = null;
      for (let i = 0; i < this.N; i++) {
        const t = Math.max(P.t0, this.rt - (i / (this.N - 1)) * span),
          q = ballAt(P.segs, t),
          k = 1 - i / (this.N - 1);
        _v.set(q.x, q.y, q.z).addScaledVector(this.slip, 1);
        if (!prev) {
          prev = new THREE.Vector3(q.vx, q.vy, q.vz);
        } else prev.set(q.vx, q.vy, q.vz);
        _w.subVectors(eye, _v)
          .cross(prev)
          .normalize()
          .multiplyScalar(w0 * k * (0.6 + 0.4 * k));
        pos.setXYZ(i * 2, _v.x + _w.x, _v.y + _w.y, _v.z + _w.z);
        pos.setXYZ(i * 2 + 1, _v.x - _w.x, _v.y - _w.y, _v.z - _w.z);
        const c = this.trailCol,
          h = Math.max(0, k - 0.7) * 2,
          al = k * k * 0.85;
        for (const j of [i * 2, i * 2 + 1]) col.setXYZW(j, c.r + h, c.g + h, c.b + h, al);
      }
      pos.needsUpdate = col.needsUpdate = true;
    });
    return this.ball.position;
  },
  /** How hard the ball lands, 0 to 1. */
  _thump(P, q, i) {
    const v = ballAt(P.segs, q.t - 0.005);
    return clamp((Math.abs(v.vy) - 0.6) / 8.5 + Math.hypot(v.vx, v.vz) / 60, 0.04, 1) * (i ? 0.85 : 1);
  },
  /** Flat for an instant at each impact, a little long when it flies fast. */
  _shape(b, sp, dt) {
    this.squash = Math.max(0, this.squash - dt * 11);
    const s = this.squash,
      long = s > 0 ? -0.42 * s : clamp((sp - 9) / 26, 0, 1) * 0.42;
    if (s > 0 && this.squashUp) _v.set(0, 1, 0);
    else if (sp > 0.5) _v.set(b.vx, b.vy, b.vz).divideScalar(sp);
    else _v.set(0, 1, 0);
    // turn the group so its z runs along the flight, without turning the spin of the ball inside with it
    this.ball.quaternion.setFromUnitVectors(_w.set(0, 0, 1), _v);
    const thin = 1 / Math.sqrt(1 + long);
    this.ball.scale.set(thin, thin, 1 + long);
  },
};
