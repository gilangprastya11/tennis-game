// Walking, running and planting the feet.
import { V, _a, _b, _c, _d, _e, _f, _q, _r, _s, _x, _y, clamp, damp, lerp, sm } from './maths.js';
import { FIELDS, R } from './body.js';
import { B, BONES, clip, copyPose, mix, sample } from './anim.js';

/** Part of Character, which is put together in character.js. */
export const legs = {
  _goal(A, k, g, d, n, l) {
    for (let i = 0; i < 3; i++) {
      A.g[i] = lerp(A.g[i], g[i], k);
      A.d[i] = lerp(A.d[i], d[i], k);
      A.n[i] = lerp(A.n[i], n[i], k);
      A.l[i] = lerp(A.l[i], l[i], k);
    }
  },
  /** Walk, run, shuffle and backpedal share one clock so they can be mixed freely. */
  _locomotion(x, z, v, w, dt) {
    const T = this.t1,
      c = z / (v || 1),
      s = x / (v || 1);
    this.side = v < 3.3 ? s : 0;
    const wf = Math.max(0, c) ** 2,
      wb = Math.max(0, -c) ** 2,
      ws = s * s;
    const jog = sm(1.0, 2.4, v),
      fast = sm(3.4, 4.8, v);
    const stride =
      wf * lerp(lerp(R.stride.walk, R.stride.jog, jog), R.stride.sprint, fast) +
      wb * lerp(R.stride.walk, R.stride.jog * 0.62, jog) +
      ws * R.stride.shuffle * lerp(0.8, 1.25, sm(1.5, 3.5, v));
    const cad = Math.min(2.6, Math.max(v, 0.5) / (stride || 1));
    this.phase = (this.phase + cad * dt) % 1;
    const L = this.loco;
    let sum = 0;
    const add = (n, p, k, mirror) => {
      if (k < 0.004) return;
      sample(n, p * clip(n).dur, T, mirror);
      sum += k;
      if (sum === k) copyPose(L, T);
      else mix(L, L, T, k / sum);
    };
    add('walk', this.phase, wf * (1 - jog));
    add('jog', this.phase, wf * jog * (1 - fast));
    add('sprint', this.phase, wf * jog * fast);
    add('walk', 1 - this.phase, wb * (1 - jog));
    add('jog', 1 - this.phase, wb * jog);
    add('shuffle', this.phase, ws, s > 0);
    mix(this.pose, this.pose, L, w);
  },
  _twist(p, j, a) {
    this._local(p, j, _r.setFromAxisAngle(_y.set(0, 1, 0), a));
  },
  _pitch(p, j, a) {
    this._local(p, j, _r.setFromAxisAngle(_x.set(1, 0, 0), a));
  },
  _settle(pose, A, dt) {
    if (this.offAt >= this.offFor) return;
    const x = this.offAt / this.offFor,
      k = 1 - x * x * x * (x * (x * 6 - 15) + 10);
    this.offAt += dt;
    for (let j = 0; j < BONES.length; j++) {
      _q.set(0, 0, 0, 1)
        .slerp(_r.fromArray(this.offQ, j * 4), k)
        .multiply(_s.fromArray(pose.q, j * 4))
        .toArray(pose.q, j * 4);
    }
    for (let i = 0; i < 3; i++) pose.p[i] += this.offP[i] * k;
    for (const f of FIELDS) for (let i = 0; i < 3; i++) A[f][i] += this.offA[f][i] * k;
  },
  /** Standing feet stay exactly where they were put down, and move by taking a step. */
  _plant(run, stay, free, dt) {
    const cy = Math.cos(this.yaw),
      sy = Math.sin(this.yaw),
      k = this.size,
      W = (o, p) =>
        o.set((p.x * cy + p.z * sy) * k + this.root.position.x, p.y, (-p.x * sy + p.z * cy) * k + this.root.position.z),
      M = (o, p) => {
        const x = (p.x - this.root.position.x) / k,
          z = (p.z - this.root.position.z) / k;
        return o.set(x * cy - z * sy, p.y, x * sy + z * cy);
      };
    const moving = run > 0.3 || free;
    for (const f of ['L', 'R']) {
      const F = this.feet[f],
        O = this.feet[f === 'L' ? 'R' : 'L'],
        D = W(_a, F.goal);
      _q.copy(F.rot);
      const yaw = this.yaw + 2 * Math.atan2(_q.y, _q.w),
        raised = F.goal.y > R.ankle + 0.055;
      if (F.fresh || D.distanceTo(F.at) > 1.2) {
        F.at.copy(D);
        F.yaw = yaw;
        F.k = 1;
        F.corr.set(0, 0, 0);
        F.fresh = false;
      }
      let y = F.goal.y;
      if (moving || raised) {
        const vf = F.was ? Math.hypot(D.x - F.was.x, D.z - F.was.z) / dt : 0;
        const down = !free && F.goal.y < R.ankle + 0.034 && (Math.abs(this.side) < 0.6 || vf < this.speed + 0.3);
        F.k = 1;
        F.planted = false; // (a side-step skims the ground, so its swing foot looks low too)
        if (down && F.pin) {
          F.corr.set(F.at.x - D.x, 0, F.at.z - D.z);
          const l = F.corr.length();
          if (l > 0.34) {
            F.corr.multiplyScalar(0.34 / l);
          }
        } else {
          F.corr.multiplyScalar(Math.exp(-(moving ? 13 : 16) * dt));
          F.yaw = yaw;
        }
        F.pin = down;
        F.at.copy(D).add(F.corr);
        F.at.y = D.y;
      } else {
        const dx = D.x - F.at.x,
          dz = D.z - F.at.z,
          off = Math.hypot(dx, dz),
          dy = Math.atan2(Math.sin(yaw - F.yaw), Math.cos(yaw - F.yaw));
        if (F.k >= 1 && (off > 0.085 || Math.abs(dy) > 0.5) && (O.k >= 1 || off > 0.32)) {
          F.k = 0;
          F.from.copy(F.at);
          F.fromYaw = F.yaw;
        }
        if (F.k < 1) {
          F.k = Math.min(1, F.k + dt / 0.21);
          const e = F.k * F.k * (3 - 2 * F.k);
          F.at.x = lerp(F.from.x, D.x, e);
          F.at.z = lerp(F.from.z, D.z, e);
          F.yaw = F.fromYaw + Math.atan2(Math.sin(yaw - F.fromYaw), Math.cos(yaw - F.fromYaw)) * e;
          y += Math.sin(F.k * Math.PI) * 0.055;
        }
        F.corr.set(F.at.x - D.x, 0, F.at.z - D.z);
        F.planted = true;
        F.pin = true;
      }
      (F.was ??= V()).copy(D);
      M(_b, _c.set(F.at.x, 0, F.at.z));
      F.goal.set(_b.x, Math.max(R.ankle - 0.004, y), _b.z);
      if (F.planted) {
        const dy = F.yaw - yaw;
        F.rot.premultiply(_r.setFromAxisAngle(_y.set(0, 1, 0), dy));
      }
      if (free && !this.sit) F.goal.y += this.lift;
    }
  },
  /** Lowers the hips until both feet can touch their marks. */
  _reachable() {
    const H = this.P[B.hips],
      L = (R.thigh + R.shin) * 0.996;
    let drop = 0;
    for (const f of ['L', 'R']) {
      const F = this.feet[f];
      _a.copy(R.off[B['leg' + f]])
        .applyQuaternion(this.G[B.hips])
        .add(H);
      const flat = Math.hypot(_a.x - F.goal.x, _a.z - F.goal.z),
        max = F.goal.y + Math.sqrt(Math.max(0.01, L * L - Math.min(flat, L * 0.92) ** 2));
      drop = Math.max(drop, _a.y - max);
      if (flat > L * 0.92) {
        const k = 1 - (L * 0.92) / flat;
        F.goal.x += (_a.x - F.goal.x) * k;
        F.goal.z += (_a.z - F.goal.z) * k;
      }
    }
    this.sag = damp(this.sag ?? 0, drop, drop > (this.sag ?? 0) ? 60 : 14, 1 / 60);
    H.y -= Math.max(drop, Math.min(this.sag, drop + 0.05));
  },
  _leg(f) {
    const F = this.feet[f],
      a = B['leg' + f],
      b = B['shin' + f],
      c = B['foot' + f],
      h = this.P[a],
      g = F.goal,
      l1 = R.thigh,
      l2 = R.shin,
      dir = _a.subVectors(g, h);
    const L = clamp(dir.length(), 0.18, (l1 + l2) * 0.9995);
    dir.normalize();
    const ca = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L),
      bend = l1 * Math.sqrt(Math.max(0, 1 - ca * ca));
    // the knee keeps pointing where the recording had it, and never backwards
    const pole = _b.subVectors(F.knee, h).addScaledVector(dir, -_b.dot(dir));
    if (pole.lengthSq() < 4e-4) pole.set(0, 0, 0.02);
    _c.set(f === 'L' ? 0.25 : -0.25, 0, 1)
      .applyQuaternion(F.rot)
      .setY(0)
      .normalize();
    pole.addScaledVector(_c, 0.05);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const knee = _d
        .copy(h)
        .addScaledVector(dir, l1 * ca)
        .addScaledVector(pole, bend),
      foot = _e.copy(h).addScaledVector(dir, L);
    const rest = R.off[b],
      G1 = this.G[a],
      G2 = this.G[b];
    _q.setFromUnitVectors(_f.copy(rest).applyQuaternion(G1).normalize(), _c.subVectors(knee, h).normalize());
    G1.premultiply(_q);
    G2.premultiply(_q);
    _q.setFromUnitVectors(_f.copy(R.off[c]).applyQuaternion(G2).normalize(), _c.subVectors(foot, knee).normalize());
    G2.premultiply(_q);
    // let the shin and thigh share a hinge
    this._hinge(G1, rest, pole);
    this._hinge(G2, R.off[c], pole);
    this.P[b].copy(knee);
    this.P[c].copy(foot);
    this.G[c].copy(F.rot);
    this.G[B['toe' + f]].fromArray(F.toe).premultiply(F.rot);
  },
  _hinge(G, rest, pole) {
    const ax = _f.copy(rest).normalize().applyQuaternion(G),
      now = _c.set(0, 0, 1).applyQuaternion(G);
    now.addScaledVector(ax, -now.dot(ax)).normalize();
    const p = _x.copy(pole).addScaledVector(ax, -pole.dot(ax));
    if (p.lengthSq() < 1e-5) return;
    p.normalize();
    const a = Math.atan2(_y.crossVectors(now, p).dot(ax), now.dot(p));
    G.premultiply(_q.setFromAxisAngle(ax, clamp(a, -1.2, 1.2)));
  },
};
