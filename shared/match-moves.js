// Moving players around the court.
import { COURT, halfWidth, sideOf } from './court.js';
import { ballAt } from './ball.js';
import { ASSIST_SPEED, HUMAN_SPEED, clamp } from './rules.js';

/** Part of Match, which is put together in match.js. */
export const moves = {
  input(id, x, z) {
    const p = this.players.get(id);
    if (!p || p.bot) return;
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    const m = Math.hypot(x, z),
      k = m > 1 ? 1 / m : 1;
    p.input = { x: x * k, z: z * k };
  },
  _target(p) {
    if (this.phase === 'rally' && p.plan) return p.plan;
    const s = sideOf(p.team);
    if (this.phase === 'rally') {
      const b = ballAt(this.ball.segs, this.t),
        bx = b.x;
      if (!this.cfg.doubles) return { x: bx * 0.22, z: s * (COURT.halfLength + 0.25) };
      const mate = this.mates(p).find((m) => m !== p);
      if (p.front) return { x: clamp(Math.sign(p.home.x) * 2.3 + bx * 0.22, -4.2, 4.2), z: s * 4.4 };
      const cover = mate?.front ? -Math.sign(mate.home.x) * 1.9 : Math.sign(p.home.x) * 2.4;
      return { x: clamp(cover + bx * 0.24, -4.6, 4.6), z: s * (COURT.halfLength - 0.1) };
    }
    return p.home;
  },
  _move(p, dt) {
    const s = sideOf(p.team);
    let wx = 0,
      wz = 0,
      acc = 40;
    const steer = !p.bot && Math.hypot(p.input.x, p.input.z) > 0.18;
    if (steer) p.manualUntil = this.t + 0.45;
    const sw = p.swing;
    const go = (tx, tz, speed) => {
      const dx = tx - p.x,
        dz = tz - p.z,
        d = Math.hypot(dx, dz);
      if (d < 0.02) return;
      const v = Math.min(speed, d / Math.max(dt, 0.05));
      wx = (dx / d) * v;
      wz = (dz / d) * v;
    };
    if (this.phase === 'toss' && p.id === this.serving) {
      p.vx = p.vz = 0;
      return;
    }
    if (sw && !sw.done && sw.stance) {
      // last step into the ball
      const left = Math.max(dt, sw.tHit - this.t),
        d = Math.hypot(sw.stance.x - p.x, sw.stance.z - p.z);
      go(sw.stance.x, sw.stance.z, Math.min(11, d / left));
      acc = 130;
    } else if (this.phase === 'serve' || this.phase === 'fault') {
      if (p.id === this.serving && steer && this.t - this.since > 0.6) {
        // move the spot to serve from, so a server who is still on the way there keeps walking
        const side = Math.sign(p.home.x);
        p.home.x = side * clamp(p.home.x * side + p.input.x * side * 3 * dt, 0.35, halfWidth(this.cfg.doubles) - 0.4);
      }
      if (steer && p.id !== this.serving && this.phase === 'serve') {
        wx = p.input.x * this._speed(p, true);
        wz = p.input.z * this._speed(p, true);
      } else if (!(p.manualUntil > this.t - 6 && p.id !== this.serving && this.t - this.since > 1.6))
        go(p.home.x, p.home.z, 7.2);
    } else if (this.phase === 'point' || this.phase === 'intro') {
      if (steer) {
        wx = p.input.x * 3;
        wz = p.input.z * 3;
      }
    } else if (steer) {
      wx = p.input.x * this._speed(p, true);
      wz = p.input.z * this._speed(p, true);
    } else if ((p.bot || p.assist) && this.t >= p.reactAt && this.t >= p.manualUntil) {
      const g = this._target(p);
      go(g.x, g.z, this._speed(p));
    }
    const ax = wx - p.vx,
      az = wz - p.vz,
      a = Math.hypot(ax, az),
      lim = acc * dt;
    const f = a > lim ? lim / a : 1;
    p.vx += ax * f;
    p.vz += az * f;
    p.x = clamp(p.x + p.vx * dt, -COURT.boundX, COURT.boundX);
    p.z = s * clamp((p.z + p.vz * dt) * s, 0.9, COURT.boundZ);
    // Steering changes where the ball can be met, so refresh the timing ring.
    if (this.phase === 'rally' && !p.bot && this.t < p.manualUntil && this.ball.team !== p.team && !(sw && !sw.done))
      this._retime(p);
  },
  /** Bots slow down with the ball so rallies keep their shape; people keep a little extra in chill. */
  _speed(p, manual = false) {
    const r = this.k / 0.8;
    return p.bot ? this._level(p).speed * r : (manual ? HUMAN_SPEED : ASSIST_SPEED[+this.cfg.doubles]) * Math.sqrt(r);
  },
};
