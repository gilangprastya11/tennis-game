// Arms, and bringing the racket to the ball.
import {
  Q,
  V,
  _a,
  _b,
  _c,
  _d,
  _e,
  _el,
  _f,
  _fw,
  _g1,
  _g2,
  _gd,
  _gg,
  _gl,
  _gn,
  _hd,
  _hf,
  _pf,
  _pl,
  _pn,
  _pp,
  _q,
  _r,
  _s,
  _th,
  _up,
  _wr,
  _x,
  _y,
  basis,
  clamp,
  lerp,
  nearest,
  sm,
} from './maths.js';
import { track } from './strokes.js';
import { ELBOW, FIELDS, R, STRINGS, arr } from './body.js';
import { B, BONES } from './anim.js';

/** Part of Character, which is put together in character.js. */
export const arms = {
  _local(p, j, q) {
    _q.fromArray(p.q, j * 4)
      .multiply(q)
      .toArray(p.q, j * 4);
  },
  /** Bends the stroke so the strings are on the ball at the moment of contact. */
  _meet(key, S, sw, live, tau) {
    const c = live && sw.c ? this._toModel(_a.copy(sw.c)) : null;
    if (!c) {
      this.shift.multiplyScalar(0.9);
      if (live && !sw.c) this.jump = 0;
      return;
    }
    if (!sw.plan) {
      // work this out once, from where the body will be at contact
      const hit = track(S.keys, 0, arr()),
        sh = S.over ? _b.set(-0.12, 1.2, 0.06) : S.mirror ? _b.set(-0.06, 1.09, 0.12) : _b.set(-0.15, 1.09, 0.1),
        dir = _c.subVectors(c, sh),
        far = dir.length();
      dir.normalize();
      const d = _d
        .fromArray(hit.d)
        .lerp(dir, S.over ? 0.35 : 0.45)
        .normalize();
      const reach = R.upper + R.fore + 0.05 + STRINGS,
        need = clamp(far - reach * 0.93, 0, 1.3);
      sw.plan = {
        d: d.toArray(),
        move: V(clamp(dir.x * need, -0.62, 0.62), clamp(dir.y * need, -0.24, 0), clamp(dir.z * need, -0.25, 0.35)),
      };
      sw.jump = Math.max(0, dir.y * need) + (S.over ? 0.03 : 0);
      if (!S.over) sw.plan.move.y -= Math.max(0, 0.72 - c.y) * 0.34;
      if (!S.over) {
        const gap = _e.set(c.x - d.x * STRINGS - sh.x, c.y - d.y * STRINGS - sh.y, c.z - d.z * STRINGS - sh.z),
          l = gap.length(),
          room = clamp(0.47 - l, 0, 0.3);
        if (room > 0) {
          gap.y = 0;
          gap.z += 0.12;
          gap.normalize();
          sw.plan.move.x -= gap.x * room;
          sw.plan.move.z -= gap.z * room;
        }
      } // step back from a ball that jams the arm
      sw.plan.g0 = hit.g;
      sw.plan.d0 = hit.d;
    }
    this.jump = Math.min(0.5, sw.jump);
    const p = sw.plan,
      w = tau < 0 ? sm(-0.15, 0, tau) : 1 - sm(0.03, 0.24, tau),
      body = tau < 0 ? sm(-0.17, -0.01, tau) : 1 - sm(0.12, 0.5, tau);
    this.shift.set(p.move.x * body, p.move.y * body, p.move.z * body);
    const gx = c.x - p.d[0] * STRINGS,
      gy = c.y - p.d[1] * STRINGS,
      gz = c.z - p.d[2] * STRINGS;
    const mv = [gx - p.g0[0], gy - p.g0[1], gz - p.g0[2]];
    for (let i = 0; i < 3; i++) {
      key.g[i] += mv[i] * w;
      key.d[i] += (p.d[i] - p.d0[i]) * w;
      key.l[i] += mv[i] * w * 0.35;
    }
  },
  // ---- momentum: remember the difference at a change of plan and let it fade
  _carry(pose, A, time) {
    const q = this.offQ;
    for (let j = 0; j < BONES.length; j++) {
      _q.fromArray(pose.q, j * 4)
        .invert()
        .premultiply(_r.fromArray(this.last.q, j * 4));
      if (_q.w < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w);
      _q.toArray(q, j * 4);
    }
    for (let i = 0; i < 3; i++) this.offP[i] = this.last.p[i] - pose.p[i];
    for (const f of FIELDS) for (let i = 0; i < 3; i++) this.offA[f][i] = this.lastArms[f][i] - A[f][i];
    this.offAt = 0;
    this.offFor = time;
  },
  _arms(at) {
    const { P, G } = this,
      A = this.arms,
      w = this.aw,
      hand = G[B.handR],
      palm = _hd.copy(R.grip).applyQuaternion(hand).add(P[B.handR]);
    const goal = _gg.fromArray(A.g);
    goal.lerpVectors(palm, goal, w);
    const d = _gd.fromArray(A.d).normalize();
    _hd.copy(R.d0).applyQuaternion(hand);
    if (!this.sit) _hd.lerp(_a.set(-0.1, -0.8, 0.58), 0.62 * (1 - this.alert)).normalize();
    d.lerpVectors(_hd, d, w).normalize();
    const loose = _gl.copy(R.side).applyQuaternion(hand);
    this._armTo('R', goal, d, w);
    // strings face where the stroke wants them, or wherever a relaxed hand leaves them
    const n = _gn.fromArray(A.n);
    n.addScaledVector(d, -n.dot(d)).normalize();
    basis(_g1, d, n).multiply(R.racketRest);
    basis(_g2, d, loose).multiply(R.racketRest);
    this.racketQ.copy(_g2).slerp(_g1, w);
    // the left hand is free, or holds the racket `at` metres up from the right one
    const wl = this.awL,
      on = A.on * wl,
      left = _gg.fromArray(A.l);
    _hd.copy(R.grip).applyQuaternion(G[B.handR]).add(P[B.handR]).addScaledVector(d, at);
    left.lerp(_hd, A.on);
    _hd.copy(R.gripL).applyQuaternion(G[B.handL]).add(P[B.handL]);
    left.lerpVectors(_hd, left, wl);
    this._armTo('L', left, on > 0.02 ? d : null, wl, on);
  },
  /** Puts the palm of one hand on `goal`. d: direction of the handle it closes around. */
  _armTo(S, goal, d, w, on = 1) {
    const { P, G } = this,
      ia = B['arm' + S],
      ie = B['fore' + S],
      ih = B['hand' + S],
      ic = B['clav' + S],
      l1 = R.upper,
      l2 = R.fore,
      rest = R.arm[S],
      off = S === 'L' ? R.gripL : R.grip;
    // raising the arm lifts the collarbone too
    const cl = _a.copy(R.off[ia]).applyQuaternion(G[ic]).normalize(),
      to = _b.subVectors(goal, P[ia]).normalize();
    _q.setFromUnitVectors(
      cl,
      _c
        .copy(cl)
        .addScaledVector(to, 0.1 + 0.34 * Math.max(0, to.y))
        .normalize(),
    );
    _q.slerp(_r.set(0, 0, 0, 1), 1 - w);
    G[ic].premultiply(_q);
    P[ia].copy(R.off[ia]).applyQuaternion(G[ic]).add(P[ic]);
    const s = P[ia];
    const chestF = _a.set(0, -0.25, 1).applyQuaternion(G[B.chest]),
      near = goal.distanceTo(s);
    if (near < 0.36) goal.addScaledVector(chestF, (0.36 - near) * 0.9 * w * (S === 'L' ? 1 : this.loose));
    const elbowFree = _pf.subVectors(P[ie], s),
      chest = G[B.chest],
      pole = _pp.copy(ELBOW[S]).applyQuaternion(chest);
    if (elbowFree.lengthSq() > 1e-6) pole.multiplyScalar(w).addScaledVector(elbowFree.normalize(), 1 - w);
    const h = this.fore[S],
      thumb = _th.set(0, 0, 1).applyQuaternion(G[ih]),
      hf = _hf.copy(rest).applyQuaternion(G[ih]);
    const memo = (this['pole' + S] ??= V()),
      had = memo.lengthSq() > 0;
    const last = _pl.copy(memo).applyQuaternion(chest);
    const q = (this['handQ' + S] ??= Q()),
      wrist = _wr,
      elbow = _el,
      up = _up;
    for (let k = 0; k < 3; k++) {
      // hand points along the forearm, but turns with the handle within what a wrist can do
      const fwd = _fw.copy(h);
      if (d) {
        const ang = Math.acos(clamp(fwd.dot(d), -1, 1)),
          want = lerp(ang, clamp(ang, 0.62, 1.95), on),
          axis = _x.crossVectors(d, fwd);
        if (axis.lengthSq() > 1e-6 && Math.abs(want - ang) > 1e-3)
          fwd.copy(_f.copy(d).applyAxisAngle(axis.normalize(), want));
        up.copy(d);
      } else up.copy(thumb);
      fwd.lerpVectors(hf, fwd, w).normalize();
      if (d) up.lerpVectors(thumb, d, w * on);
      basis(q, fwd, up).multiply(R.armRest[S]);
      wrist.copy(off).applyQuaternion(q).negate().add(goal);
      const dir = _a.subVectors(wrist, s);
      let L = dir.length();
      dir.divideScalar(L || 1);
      L = clamp(L, 0.15, (l1 + l2) * 0.998);
      const ca = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1),
        bend = l1 * Math.sqrt(1 - ca * ca),
        n = _b.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
      if (had) this._swivel(n, last, dir);
      elbow
        .copy(s)
        .addScaledVector(dir, l1 * ca)
        .addScaledVector(n, bend);
      wrist.copy(s).addScaledVector(dir, L);
      h.subVectors(wrist, elbow).normalize();
      up.copy(n);
    }
    memo.copy(up).applyQuaternion(_q.copy(chest).invert());
    const n = _pn.copy(up).negate();
    basis(_q, _a.subVectors(elbow, s), n).multiply(R.armRest[S]);
    G[ia].copy(_q);
    basis(_r, h, n).multiply(R.armRest[S]);
    // a free hand turns on its wrist gently, also while the arm goes from raised to hanging
    const bend = _s.copy(_r).invert().multiply(q),
      eased = (this['wrist' + S] ??= Q().copy(bend));
    eased.slerp(bend, d ? 1 : 1 - Math.exp(-14 * this.dt));
    if (!d) q.copy(_r).multiply(eased);
    // the forearm takes half of the wrist's roll, as the two bones in it do
    const u1 = _c.set(0, 0, 1).applyQuaternion(_r),
      u2 = _e.set(0, 0, 1).applyQuaternion(q);
    u2.addScaledVector(h, -u2.dot(h));
    if (u2.lengthSq() > 1e-4) {
      u2.normalize();
      const roll = Math.atan2(_x.crossVectors(u1, u2).dot(h), u1.dot(u2));
      this['roll' + S] = nearest(roll, this['roll' + S] ?? 0);
      _r.premultiply(_s.setFromAxisAngle(h, clamp(this['roll' + S], -2.4, 2.4) * 0.5));
    }
    G[ie].copy(_r);
    G[ih].copy(q);
    P[ie].copy(elbow);
    P[ih].copy(wrist);
  },
  /** Turns the elbow plane toward `n` no faster than a shoulder can. */
  _swivel(n, last, dir) {
    const o = _f.copy(last).addScaledVector(dir, -last.dot(dir));
    if (o.lengthSq() < 1e-4) return;
    o.normalize();
    const a = Math.atan2(_x.crossVectors(o, n).dot(dir), o.dot(n)),
      m = 13 * this.dt,
      k = Math.abs(a) < 1e-4 ? 1 : Math.min(1, m / Math.abs(a), 1 - Math.exp(-26 * this.dt));
    n.copy(o).applyAxisAngle(dir, a * k);
  },
  _toModel(p) {
    p.x -= this.root.position.x;
    p.z -= this.root.position.z;
    const c = Math.cos(-this.yaw),
      s = Math.sin(-this.yaw),
      x = p.x * c + p.z * s,
      z = -p.x * s + p.z * c;
    return p.set(x / this.size, p.y / this.size, z / this.size);
  },
  /** The throat and the tip of the racket's head, in world space. */
  blade(a, b) {
    for (const [o, r] of [
      [a, 0.31],
      [b, 0.61],
    ])
      this._toWorld(
        o
          .copy(R.d0)
          .multiplyScalar(r)
          .applyQuaternion(this.racketQ)
          .add(_a.copy(R.grip).applyQuaternion(this.G[B.handR]))
          .add(this.P[B.handR]),
      );
  },
  /** Where a ball sits in the left hand, in world space. */
  palm(out) {
    return out
      .copy(R.gripL)
      .applyQuaternion(this.G[B.handL])
      .add(this.P[B.handL])
      .add(_a.set(0, 0.055, 0.03))
      .multiplyScalar(this.size)
      .applyAxisAngle(_y.set(0, 1, 0), this.yaw)
      .add(this.root.position);
  },
  _toWorld(p) {
    return p
      .multiplyScalar(this.size)
      .applyAxisAngle(_y.set(0, 1, 0), this.yaw)
      .add(this.root.position);
  },
};
