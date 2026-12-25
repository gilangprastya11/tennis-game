// A player: recorded motion underneath, then feet kept on the ground, the
// racket brought to the ball, and every limb solved so the joints stay joined.
import { decode } from '../../../shared/avatar.js';
import * as THREE from 'three';
import { TEAM } from '../../../shared/venues.js';
import { FIELDS, LOWER, PAR, R, SCALE, TALL, arr } from './body.js';
import { HALVES, avatarGeometry, avatarMaterial, footShadow, rigSource, setColors } from './avatar.js';
import { B, BONES, clip, copyPose, mix, newPose, sample } from './anim.js';
import { Q, V, _a, _c, _eu, _q, _r, _s, _z, clamp, damp, lerp, sm } from './maths.js';
import { READY, STROKES, curve, track } from './strokes.js';
import { legs } from './character-legs.js';
import { arms } from './character-arms.js';

export class Character {
  constructor(char, team) {
    this.char = char;
    this.team = team;
    this.av = decode(char);
    this.size = SCALE * TALL[this.av.tall];
    this.root = new THREE.Group();
    this.root.scale.setScalar(this.size);
    this.mat = avatarMaterial();
    setColors(this.mat, char, TEAM[team].color);
    const src = rigSource(),
      map = new Map();
    src.bones.forEach((b) => {
      const n = new THREE.Bone();
      n.name = b.name;
      n.position.copy(b.position);
      map.set(b, n);
    });
    src.bones.forEach((b) => {
      const p = map.get(b.parent);
      if (p) p.add(map.get(b));
      else this.root.add(map.get(b));
    });
    this.b = {};
    map.forEach((n) => {
      this.b[n.name] = n;
    });
    this.mesh = new THREE.SkinnedMesh(avatarGeometry(char), this.mat);
    this.root.add(this.mesh);
    this.mesh.bind(
      new THREE.Skeleton(
        src.bones.map((b) => map.get(b)),
        src.boneInverses,
      ),
      new THREE.Matrix4(),
    );
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.soles = ['L', 'R'].map((f) => {
      const m = footShadow();
      this.root.add(m);
      return [m, B['foot' + f]];
    });
    this.G = BONES.map(Q);
    this.P = BONES.map(() => V()); // model-space rotation and position of every bone
    this.pose = newPose();
    this.base = newPose();
    this.loco = newPose();
    this.t1 = newPose();
    this.t2 = newPose();
    this.last = null;
    this.offQ = new Float32Array(BONES.length * 4);
    this.offP = [0, 0, 0];
    this.offA = arr();
    this.offAt = 9;
    this.offFor = 0.2;
    this.arms = arr();
    this.key = arr();
    this.lastArms = null;
    this.aw = 0;
    this.lastAw = 0;
    this.heading = team === 0 ? Math.PI : 0;
    this.yaw = this.heading;
    this.phase = Math.random();
    this.speed = 0;
    this.vl = V();
    this.acc = V();
    this.lastV = V();
    this.tilt = V();
    this.turn = 0;
    this.alert = 0;
    this.mood = 'idle';
    this.moodAt = 0;
    this.swing = null;
    this.kind = 'fore';
    this.u = 0;
    this.wound = 0;
    this.fh = true;
    this.seed = Math.random() * 10;
    this.headY = 0;
    this.headP = 0;
    this.lag = V();
    this.contact = V();
    this.shift = V();
    this.lift = 0;
    this.sit = false;
    this.feet = { L: this._foot(), R: this._foot() };
    this.landed = [];
    this.state = '';
    this.racketQ = Q();
    this.jump = 0;
    this.side = 0;
    this.fore = { L: R.arm.L.clone(), R: R.arm.R.clone() };
  }
  _foot() {
    return { at: V(), yaw: 0, from: V(), fromYaw: 0, k: 1, corr: V(), fresh: true, planted: false };
  }
  /** Changes clothes, hair or species without interrupting the movement. */
  setLook(char) {
    this.char = char;
    this.av = decode(char);
    this.size = SCALE * TALL[this.av.tall];
    this.root.scale.setScalar(this.size);
    this.mesh.geometry = avatarGeometry(char);
    setColors(this.mat, char, TEAM[this.team].color);
  }
  /** Light from the surroundings, as a prefiltered environment map. */
  setLight(env, k = 1) {
    if (this.mat.envMap === env) return;
    if (!this.mat.envMap !== !env) this.mat.needsUpdate = true;
    this.mat.envMap = env;
    this.mat.envMapIntensity = k;
  }
  setTeam(t) {
    this.team = t;
    setColors(this.mat, this.char, TEAM[t].color);
  }
  setMood(m, now) {
    if (this.mood !== m) {
      this.mood = m;
      this.moodAt = now;
      this.variant = Math.floor(Math.random() * 3);
    }
  }
  dispose() {
    this.root.removeFromParent();
    this.mat.dispose();
    for (const [m] of this.soles) m.material.dispose();
    this.mesh.skeleton.dispose();
  }

  /**
   * s: { x, z, vx, vz } on court; t: match time; dt: frame time; now: wall clock for idle motion
   * opt: { tc, ball: Vector3|null (where the ball is), hitAt: Vector3|null (where it will be met), alert, toss: when the toss began, serving }
   */
  update(s, t, dt, now, opt = {}) {
    const { root, b } = this,
      pose = this.pose;
    dt = Math.max(1e-4, dt);
    this.dt = dt;
    root.position.set(s.x, 0, s.z);
    const sp = Math.hypot(s.vx, s.vz);
    this.speed = damp(this.speed, sp, 16, dt);
    const cs = Math.cos(this.heading),
      sn = Math.sin(this.heading);
    this.vl.x = damp(this.vl.x, s.vx * cs - s.vz * sn, 14, dt);
    this.vl.z = damp(this.vl.z, s.vx * sn + s.vz * cs, 14, dt);
    _a.subVectors(this.vl, this.lastV).divideScalar(Math.max(dt, 0.008));
    this.lastV.copy(this.vl);
    this.acc.x = damp(this.acc.x, clamp(_a.x, -30, 30), 9, dt);
    this.acc.z = damp(this.acc.z, clamp(_a.z, -30, 30), 9, dt);
    this.alert = damp(this.alert, opt.alert && !this.sit ? 1 : 0, 6, dt);
    const m = now - this.moodAt;

    // ---- which stroke, and where in it are we?
    const sw = this.swing;
    let tau = null,
      u = 0;
    const live = sw && t < sw.tHit + 0.85;
    if (sw && !live) this.swing = null;
    if (live) {
      this.kind = STROKES[sw.kind] ? sw.kind : 'fore';
      const S = STROKES[this.kind],
        lead = (sw.lead ??= Math.max(0.09, sw.tHit - t));
      sw.from ??= this.u > 0.25 ? Math.min(S.hold, this.tau ?? S.hold) : S.hold;
      const h = t - sw.tHit;
      tau = h < 0 ? lerp(sw.from, 0, clamp(1 + h / lead, 0, 1) ** 1.25) : h;
      u = h < 0 ? Math.max(this.u, sm(-lead, -lead * 0.25, h)) : 1 - sm(S.end * 0.82, S.end * 0.82 + S.out, h);
    } else if (opt.tc && opt.hitAt && t < opt.tc + 0.2 && !this.sit) {
      this.contact.copy(opt.hitAt);
      this._toModel(this.contact);
      const over = opt.toss !== undefined ? 'serve' : opt.hitAt.y > 1.95 ? 'smash' : null;
      const lead = over === 'serve' ? opt.tc - opt.toss : over ? 0.75 : 0.72,
        w = clamp(1 - (opt.tc - 0.13 - t) / Math.max(0.3, lead - 0.13), 0, 1);
      if (this.u < 0.2 || over) {
        this.fh = this.contact.x < 0.1;
        this.kind = over ?? (this.fh ? 'fore' : 'back');
      }
      const S = STROKES[this.kind];
      if (w > 0) {
        tau = lerp(S.load, S.hold, S.over ? w : w * w * (3 - 2 * w));
        u =
          Math.max(this.kind === 'serve' ? this.u : 0, sm(0, this.kind === 'serve' ? 0.12 : 0.45, w)) *
          (1 - sm(opt.tc + 0.02, opt.tc + 0.2, t));
      }
    } else if (opt.serving && !this.sit) {
      this.kind = 'serve';
      tau = STROKES.serve.load;
      u = Math.min(1, this.u + dt * 2.6);
    }
    const S = STROKES[this.kind];
    if (tau === null) {
      tau = this.tau ?? S.hold;
      u = Math.max(0, this.u - dt * 5);
    }
    this.tau = tau;
    this.u = u;

    // ---- legs and body from recorded motion
    const run = sm(0.25, 1.3, this.speed);
    const want =
      u > 0.3 || this.sit
        ? 0
        : sm(2.3, 4.6, this.speed) *
          clamp(Math.atan2(this.vl.x, Math.max(0.5, Math.abs(this.vl.z)) * (this.vl.z < -1.2 ? -1 : 1)), -1.25, 1.25) *
          (this.vl.z < -1.2 ? 0 : 0.92);
    this.turn = damp(this.turn, want, 9, dt);
    let spin = 0;
    const mood = live || opt.tc ? 'idle' : this.mood;
    if (mood === 'win' && this.variant === 1) spin = sm(0.15, 0.85, m) * Math.PI * 2;
    this.yaw = this.heading + this.turn + spin;
    root.rotation.set(0, this.yaw, 0);
    const ct = Math.cos(-this.turn),
      st = Math.sin(-this.turn),
      wx = this.vl.x * ct + this.vl.z * st,
      wz = -this.vl.x * st + this.vl.z * ct,
      hs = Math.hypot(wx, wz);
    sample('idle', now + this.seed, this.base);
    if (this.alert > 0.01) mix(this.base, this.base, R.ready, this.alert);
    if (!this.sit)
      for (const [n, a] of [
        ['armL', 0.13],
        ['armR', -0.13],
      ]) {
        const j = B[n] * 4;
        _q.setFromAxisAngle(_z.set(0, 0, 1), a)
          .multiply(_r.fromArray(this.base.q, j))
          .toArray(this.base.q, j);
      } // clear of the hips
    let feetFree = 0,
      armsUp = 0;
    if (this.sit) {
      sample('sit', now + this.seed, this.base);
      this.base.p[1] = 0.565;
    } else if (mood === 'win') {
      const k = sm(0, 0.18, m);
      if (this.variant === 2) {
        sample('dance', m * 1.25, this.t1);
        mix(this.base, this.base, this.t1, k);
      } else {
        feetFree = 1;
      }
      armsUp = k;
    } else if (mood === 'lose') {
      sample('no', m * 1.15, this.t1);
      mix(this.base, this.base, this.t1, sm(0, 0.35, m));
    }
    copyPose(pose, this.base);
    if (run > 0.001 && !this.sit) this._locomotion(wx / this.size, wz / this.size, hs / this.size, run, dt);
    // the stroke takes over the upper body; it takes the legs too when standing
    const stay = u * (1 - 0.92 * sm(0.9, 2.6, this.speed));
    if (u > 0.001) {
      sample(S.clip, curve(S.body, tau) / clip(S.clip).fps, this.t2, S.mirror);
      if (S.hips) this.t2.p[1] += curve(S.hips, tau);
      const soft = S.soft ?? 1;
      if (S.soft) mix(this.t2, this.base, this.t2, soft);
      this._fk(this.t2);
      const chest = _s.copy(this.G[B.chest]);
      mix(pose, pose, this.t2, (j) => (LOWER.has(j) ? stay : u));
      // keep the recorded shoulder turn even when the hips are busy running
      this._fk(pose);
      _r.copy(this.G[B.chest]).invert().multiply(chest);
      const k = u * (1 - stay / Math.max(u, 1e-3));
      if (k > 0.01) {
        const tw = 2 * Math.atan2(_r.y, _r.w),
          a = clamp(Math.atan2(Math.sin(tw), Math.cos(tw)), -1.05, 1.05) * k;
        for (const n of ['spine', 'chest']) this._twist(pose, B[n], a / 2);
      }
    } else if (this.alert > 0.3 && Math.abs(this.turn) > 0.05)
      for (const n of ['spine', 'chest']) this._twist(pose, B[n], -this.turn * 0.24);
    if (mood === 'lose') {
      const k = sm(0, 0.5, m);
      this._pitch(pose, B.spine, 0.16 * k);
      this._pitch(pose, B.chest, 0.2 * k);
    }

    // ---- small living movements
    const br = Math.sin(now * (1.7 + this.alert * 1.5) + this.seed);
    this._pitch(pose, B.chest, br * 0.014);
    const bounce = this.alert * (1 - run) * (1 - u);
    pose.p[1] += bounce * (0.012 + 0.014 * Math.sin(now * 5.2 + this.seed));
    pose.p[0] += bounce * 0.018 * Math.sin(now * 2.6 + this.seed);

    // ---- arms: a goal for the racket and the left hand, and how much to insist on it
    const A = this.arms,
      key = this.key;
    for (const f of FIELDS) for (let i = 0; i < 3; i++) A[f][i] = READY[f][i];
    A.on = READY.on;
    let aw = this.alert * (1 - run * 0.55) * (this.sit ? 0 : 1),
      at = READY.at;
    const breathe = br * 0.006 + bounce * 0.012 * Math.sin(now * 5.2 + this.seed - 0.7);
    A.g[1] += breathe;
    A.l[1] += breathe;
    if (u > 0.001) {
      track(S.keys, tau, key);
      this._meet(key, S, sw, live, tau);
      const k = Math.min(1, u * 1.15);
      for (const f of FIELDS) for (let i = 0; i < 3; i++) A[f][i] = lerp(A[f][i], key[f][i], k);
      A.on = lerp(A.on, key.on, k);
      at = lerp(at, S.at, k);
      aw = lerp(aw, 1, k);
    } else {
      this.shift.multiplyScalar(Math.exp(-9 * dt));
    }
    this.loose = live ? 1 - sm(-0.13, -0.03, tau) * (1 - sm(0.03, 0.14, tau)) : 1;
    let lift = live && u > 0 ? this.jump * sm(-0.16, -0.01, tau) * (1 - sm(0.05, 0.26, tau)) : 0;
    if (armsUp && !live) {
      const w = Math.sin(m * 7.4),
        k = armsUp;
      if (this.variant === 0) {
        const c = Math.abs(Math.sin(m * 4.4));
        lift += c * 0.17 * k;
        pose.p[1] -= (1 - c) ** 3 * 0.1 * k;
        this._goal(A, k, [-0.3, 1.42 + w * 0.03, 0.1], [-0.18, 0.96, 0.12], [0.2, 0, 1], [0.3, 1.4 + w * 0.03, 0.12]);
      } else if (this.variant === 1) {
        this._goal(A, k, [-0.4, 1.22, 0.12], [-0.45, 0.88, 0.1], [0.2, 0, 1], [0.42, 1.24, 0.12]);
        lift += Math.sin(sm(0.12, 0.8, m) * Math.PI) * 0.16;
        if (m > 0.9) {
          const c = Math.abs(Math.sin((m - 0.9) * 5));
          lift += c * 0.07;
          A.g[1] += c * 0.09;
          A.l[1] += c * 0.09;
        }
      } else {
        const p = Math.max(0, w);
        this._goal(
          A,
          k * 0.9,
          [-0.26, 1.02 + p * 0.16, 0.26],
          [-0.1, 0.92, 0.35],
          [0.9, 0, 0.2],
          [0.24, 1.02 + p * 0.16, 0.28],
        );
      }
      aw = Math.max(aw, armsUp);
      A.on *= 1 - armsUp;
    }
    let wave = 0;
    if (mood === 'wave') {
      // only the free arm waves; the racket arm keeps doing what it was doing
      wave = sm(0, 0.3, m) * (1 - sm(1.4, 2, m));
      // from a relaxed stance the hand goes straight back to the side, not to the racket first
      const share = (wave + 1e-4) / (wave + 1e-4 + aw * (1 - wave)),
        hand = [0.36 + Math.sin(m * 11) * 0.075, 1.4, 0.14];
      for (let i = 0; i < 3; i++) A.l[i] = lerp(A.l[i], hand[i], share);
      A.on *= 1 - share;
      if (m > 2.4) this.mood = 'idle';
    }

    // ---- when the plan changes, carry the old momentum instead of snapping
    const state = `${this.sit}|${mood === 'idle' ? '' : mood + this.variant}|${u > 0.02 ? this.kind : ''}|${live}`;
    if (state !== this.state) {
      if (this.last && this.state !== '') this._carry(pose, A, live && tau < 0 ? 0.1 : 0.26);
      this.state = state;
    }
    this._settle(pose, A, dt);
    this.last ??= newPose();
    copyPose(this.last, pose);
    this.lastArms ??= arr();
    for (const f of FIELDS) for (let i = 0; i < 3; i++) this.lastArms[f][i] = A[f][i];
    this.aw = damp(this.aw, aw, live ? 60 : 16, dt);
    this.awL = damp(this.awL ?? 0, Math.max(aw, wave), live ? 60 : 16, dt); // the left arm, which can wave by itself

    // ---- skeleton in model space; feet first, because the ground does not move
    this._fk(pose);
    for (const f of ['L', 'R']) {
      const F = this.feet[f];
      F.goal ??= V();
      F.rot ??= Q();
      F.knee ??= V();
      F.goal.copy(this.P[B['foot' + f]]);
      F.rot.copy(this.G[B['foot' + f]]);
      F.knee.copy(this.P[B['shin' + f]]);
      F.toe = pose.q.subarray(B['toe' + f] * 4, B['toe' + f] * 4 + 4);
    }
    const free = this.sit || feetFree || lift > 0.01 ? 1 : 0;
    this._plant(run, stay, free, dt, tau, u);
    this.lift = damp(this.lift, lift, 30, dt);
    this.tilt.x = damp(this.tilt.x, clamp(this.acc.x * 0.011, -0.2, 0.2) * run, 8, dt);
    this.tilt.z = damp(this.tilt.z, clamp(this.acc.z * 0.01, -0.16, 0.16) * run, 8, dt);
    this.P[B.hips].x += this.shift.x + this.tilt.x * 0.45;
    this.P[B.hips].z += this.shift.z + this.tilt.z * 0.45;
    this.P[B.hips].y += this.shift.y + this.lift;
    _q.setFromEuler(_eu.set(this.tilt.z + this.shift.z * 0.25, 0, -this.tilt.x - this.shift.x * 0.55, 'YXZ'));
    this.G[B.hips].premultiply(_q);
    this._reachable();
    this._fk(pose, true);
    for (const f of ['L', 'R']) this._leg(f);
    this._head(opt, now, dt, mood, m);
    this._arms(at);
    this._write(now, dt, wx, wz, mood);
  }

  _fk(p, keepHips = false) {
    const { G, P } = this;
    if (!keepHips) {
      G[0].fromArray(p.q, 0);
      P[0].fromArray(p.p);
    }
    for (let j = 1; j < BONES.length; j++) {
      const k = PAR[j];
      G[j].fromArray(p.q, j * 4).premultiply(G[k]);
      P[j].copy(R.off[j]).applyQuaternion(G[k]).add(P[k]);
    }
  }

  _head(opt, now, dt, mood, m) {
    const G = this.G,
      P = this.P;
    let y = Math.sin(now * 0.5 + this.seed) * 0.22,
      p = Math.sin(now * 0.37 + this.seed * 2) * 0.05,
      w = 0.5;
    const ch = _c.set(0, 0, 1).applyQuaternion(G[B.chest]),
      chy = Math.atan2(ch.x, ch.z);
    if (opt.ball && mood !== 'lose') {
      this._toModel(_a.copy(opt.ball));
      _a.sub(P[B.head]);
      _a.y -= 0.12;
      y = Math.atan2(_a.x, _a.z);
      p = clamp(-Math.atan2(_a.y, Math.hypot(_a.x, _a.z)), -0.75, 0.5);
      w = 1;
    } else if (opt.face !== undefined) {
      y = opt.face;
      w = 1;
    } else y += chy;
    if (mood === 'lose' || mood === 'win') w = 0;
    let d = Math.atan2(Math.sin(y - chy), Math.cos(y - chy));
    d = clamp(d, -1.25, 1.25);
    this.headY = damp(this.headY, d, 11, dt);
    this.headP = damp(this.headP, p, 11, dt);
    this.headW = damp(this.headW ?? w, w, 8, dt);
    _q.setFromEuler(_eu.set(this.headP, chy + this.headY, Math.sin(now * 0.9 + this.seed) * 0.02, 'YXZ'));
    G[B.neck].slerp(_r.copy(G[B.chest]).slerp(_q, 0.5), this.headW);
    P[B.head].copy(R.off[B.head]).applyQuaternion(G[B.neck]).add(P[B.neck]);
    G[B.head].slerp(_q, this.headW);
  }
  get top() {
    return ((this.sit ? 1.52 : 1.8) + (this.av.base === 6 ? 0.12 : 0)) * this.size;
  }

  _write(now, dt, wx, wz, mood) {
    const { b, G, P } = this;
    b.root.position.set(0, 0, 0);
    b.hips.position.copy(P[0]);
    b.hips.quaternion.copy(G[0]);
    for (let j = 1; j < BONES.length; j++) b[BONES[j]].quaternion.copy(G[PAR[j]]).invert().multiply(G[j]);
    b.racket.quaternion.copy(G[B.handR]).invert().multiply(this.racketQ);
    this.halve();
    for (const s of this.soles) {
      const [m, j] = s,
        p = P[j],
        h = p.y - R.ankle,
        up = clamp(h / 0.34, 0, 1);
      if (h > 0.045) {
        s.air = Math.max(s.air ?? 0, h);
      } else if (h < 0.018 && s.air) {
        this.landed.push(this._toWorld(V().copy(p)));
        s.air = 0;
      } // a foot has come down: see View._feet
      const f = _a.set(0, 0, 1).applyQuaternion(G[j]);
      m.position.set(p.x + f.x * 0.035, 0.022, p.z + f.z * 0.035);
      m.rotation.y = Math.atan2(f.x, f.z);
      m.scale.setScalar(1 + up * 0.7);
      m.material.opacity = 0.62 * (1 - up) ** 1.6;
      m.visible = up < 1;
    }
    const bl = (now * 0.9 + this.seed) % 3.4;
    b.eyes.scale.set(1, bl < 0.13 ? 0.12 : 1, 1);
    this.lag.x = damp(this.lag.x, -wx * 0.06, 7, dt);
    this.lag.z = damp(this.lag.z, -wz * 0.05 + this.lift * 1.2, 7, dt);
    const bob = Math.sin(this.phase * Math.PI * 4) * Math.min(1, this.speed / 3) * 0.1;
    b.crest.quaternion.setFromEuler(
      _eu.set(this.lag.z * 0.6 + Math.sin(now * 3 + this.seed) * 0.02, 0, -this.lag.x * 0.8),
    );
    b.pony.quaternion.setFromEuler(
      _eu.set(clamp(-this.lag.z * 1.1 + bob, -0.5, 0.7) * 1, this.headY * -0.25, -this.lag.x * 1.2),
    );
    const wag = Math.sin(now * (mood === 'win' ? 14 : 2.4) + this.seed) * (mood === 'win' ? 0.4 : 0.16);
    b.tail1.quaternion.setFromEuler(_eu.set(-this.lag.z * 0.5, wag * 0.5 - this.lag.x, 0));
    b.tail2.quaternion.setFromEuler(_eu.set(-0.12, wag * 0.7 - this.lag.x, 0));
    b.tail3.quaternion.setFromEuler(_eu.set(-0.16, wag - this.lag.x, 0));
  }
  /** The in-between bones: see HALVES. */
  halve() {
    for (const [h, c] of HALVES) this.b[h].quaternion.identity().slerp(this.b[c].quaternion, 0.5);
  }
}
Object.assign(Character.prototype, legs, arms);
