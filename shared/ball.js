// The ball follows an analytic path: a list of parabolas split at each bounce.
// Server and clients evaluate the same path, so only shot events cross the network.
import { BALL_R, netHeight } from './court.js';

const G = 9.81;

/** Shot character at full speed. speed m/s, g gravity factor (spin), bounce/keep restitution, curve sideways accel. */
export const SHOTS = {
  drive: { speed: 18.5, g: 1.3, bounce: 0.8, keep: 0.8, clear: 0.28 },
  slice: { speed: 14.5, g: 0.82, bounce: 0.5, keep: 0.62, clear: 0.2 },
  lob: { speed: 9.6, g: 1.0, bounce: 0.72, keep: 0.62, clear: 1.6 },
  drop: { speed: 9.2, g: 1.0, bounce: 0.42, keep: 0.34, clear: 0.22 },
  smash: { speed: 27, g: 1.25, bounce: 0.86, keep: 0.86, clear: 0.12 },
  serve: { speed: 23, g: 1.35, bounce: 0.78, keep: 0.82, clear: 0.14 },
};
export const SHOT_TYPES = ['drive', 'slice', 'lob', 'drop'];

const pos = (s, dt) => ({
  x: s.p.x + s.v.x * dt + 0.5 * s.c * dt * dt,
  y: s.p.y + s.v.y * dt - 0.5 * s.g * dt * dt,
  z: s.p.z + s.v.z * dt,
});

/** Extends a launch into segments. `events` holds bounce times and places. */
export function tracePath(first, { bounce, keep }, maxBounces = 6) {
  const segs = [];
  let s = first;
  for (let i = 0; i <= maxBounces; i++) {
    // time until the ball centre comes down to BALL_R
    const h = s.p.y - BALL_R;
    const dur = (s.v.y + Math.sqrt(Math.max(0, s.v.y * s.v.y + 2 * s.g * h))) / s.g;
    // a ball that meets the net stops there and drops
    const tn = s.v.z !== 0 ? -s.p.z / s.v.z : -1;
    if (tn > 1e-4 && tn < dur) {
      const n = pos(s, tn);
      if (n.y < netHeight(n.x) + BALL_R * 0.4 && Math.abs(n.x) < 6.5) {
        segs.push({ ...s, t1: s.t0 + tn, end: 'net' });
        s = {
          t0: s.t0 + tn,
          p: { ...n, z: -Math.sign(s.v.z) * 0.12 },
          v: { x: s.v.x * 0.12, y: Math.min(0, s.v.y) * 0.1, z: -s.v.z * 0.05 },
          g: s.g,
          c: 0,
        };
        bounce = 0.4;
        keep = 0.5;
        continue;
      }
    }
    const e = pos(s, dur);
    segs.push({ ...s, t1: s.t0 + dur, end: 'bounce' });
    const vy = (s.g * dur - s.v.y) * bounce;
    if (vy < 0.25) break;
    s = {
      t0: s.t0 + dur,
      p: { x: e.x, y: BALL_R, z: e.z },
      v: { x: (s.v.x + s.c * dur) * keep, y: vy, z: s.v.z * keep },
      g: s.g,
      c: 0,
    };
    bounce *= 0.94;
  }
  return segs;
}

export function ballAt(segs, t) {
  if (!segs.length) return null;
  let s = segs[0];
  for (const q of segs) if (t >= q.t0) s = q;
  const dt = Math.max(0, Math.min(t, s.t1) - s.t0);
  const p = pos(s, dt);
  return { ...p, vx: s.v.x + s.c * dt, vy: s.v.y - s.g * dt, vz: s.v.z, resting: t > segs[segs.length - 1].t1 };
}
export const bounces = (segs) =>
  segs.filter((s) => s.end === 'bounce').map((s) => ({ t: s.t1, ...pos(s, s.t1 - s.t0) }));
export const netHit = (segs) => segs.find((s) => s.end === 'net');

/**
 * Finds a launch from `from` that lands on `to`.
 * pace scales time: 0.6 plays the same arc in slow motion.
 * intoNet aims the ball at the tape on purpose (a mishit).
 */
export function launch(type, from, to, t0, { pace = 1, power = 1, curve = 0, intoNet = false } = {}) {
  const S = SHOTS[type];
  const g = G * S.g;
  const dx = to.x - from.x,
    dz = to.z - from.z;
  let T = Math.max(0.24, Math.hypot(dx, dz) / (S.speed * power));
  const c = curve;
  let v;
  for (let i = 0; i < 80; i++) {
    v = { x: dx / T - 0.5 * c * T, y: (BALL_R - from.y + 0.5 * g * T * T) / T, z: dz / T };
    const tn = -from.z / v.z;
    if (intoNet || !(tn > 0 && tn < T)) break;
    const y = from.y + v.y * tn - 0.5 * g * tn * tn,
      x = from.x + v.x * tn + 0.5 * c * tn * tn;
    if (y >= netHeight(x) + BALL_R + S.clear) break;
    T *= 1.035;
  }
  if (intoNet) {
    const tn = Math.abs(from.z / v.z);
    v.y = (0.5 - from.y + 0.5 * g * tn * tn) / tn;
  }
  const k = pace;
  return tracePath({ t0, p: { ...from }, v: { x: v.x * k, y: v.y * k, z: v.z * k }, g: g * k * k, c: c * k * k }, S);
}
