// Your own player on your own screen: reacts at once, and never snaps when the server answers late.
import { COURT, halfWidth, sideOf } from '../../../shared/court.js';
import { HUMAN_SPEED } from '../../../shared/rules.js';
import { clamp } from './helpers.js';

const CATCH_UP = 24, // how quickly the picture follows the predicted place, per second
  CATCH_UP_SWING = 9; // gentler in a swing, when the server steps you into the ball

/** Part of View, which is put together in view.js. */
export const own = {
  /** How fast steering moves you right now. Mirrors _move() in shared/match-moves.js. */
  _steerSpeed(c) {
    const serving = this.serving === this.me,
      atLine = Math.abs(c.pos.z) > COURT.halfLength; // a server first walks to the baseline by themselves
    if (c.swing && this.rt < c.swing.tHit) return 0;
    if (this.phase === 'rally' || (this.phase === 'serve' && !serving)) return HUMAN_SPEED * Math.sqrt(this.k / 0.8);
    if (this.phase === 'point' || this.phase === 'intro') return 3;
    if (this.phase === 'serve') return atLine && this.rt - this.phaseAt > 0.6 ? 3 : 0;
    return 0;
  },
  /** Called with c.pos fresh from the server; replaces it with what to show. */
  _own(c, dt) {
    const p = c.pos,
      side = sideOf(c.team),
      serving = this.phase === 'serve' && this.serving === this.me,
      input = serving ? { x: this.input.x, z: 0 } : this.input;
    this.lead.update(dt, input, Math.min(0.45, this.delay + this.rtt), this._steerSpeed(c));
    let x = clamp(p.x + this.lead.x, -COURT.boundX, COURT.boundX);
    if (serving && Math.abs(p.z) > COURT.halfLength) {
      const half = Math.sign(p.x) || 1,
        edge = halfWidth(this.cfg.doubles) - 0.4;
      x = half * clamp(x * half, Math.min(0.35, Math.abs(p.x)), Math.max(edge, Math.abs(p.x)));
    }
    const z = side * clamp((p.z + this.lead.z) * side, 0.9, COURT.boundZ);
    const s = c.shown;
    if (!s || Math.hypot(x - s.x, z - s.z) > 2.5) {
      c.shown = { x, z };
      Object.assign(p, { x, z });
      return;
    }
    c.catchUp = c.swing ? CATCH_UP_SWING : Math.min(CATCH_UP, (c.catchUp ?? CATCH_UP) + 30 * dt); // eases back after a swing
    const f = 1 - Math.exp(-c.catchUp * dt),
      dx = (x - s.x) * f,
      dz = (z - s.z) * f;
    s.x += dx;
    s.z += dz;
    // The legs run at the speed you see, not at the speed the server last reported.
    const t = Math.max(dt, 0.004);
    Object.assign(p, { x: s.x, z: s.z, vx: dx / t, vz: dz / t });
  },
  /** Your swing already started when you pressed. Keep it going and only take over what the server decided. */
  _ownSwing(c, sw) {
    const old = c.swing;
    if (!c.mine || !old?.local || Math.abs(old.tHit - sw.tHit) > 0.4) return false;
    old.q = sw.q;
    old.local = false;
    if (this.rt < old.tHit - 0.05 && sw.kind === old.kind && sw.c) {
      old.tHit = Math.max(sw.tHit, this.rt + 0.05);
      old.c = sw.c;
    }
    return true;
  },
};
