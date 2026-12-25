// How bots decide and play.
import { ballAt } from './ball.js';
import { COURT, inCourt, inServiceBox, sideOf } from './court.js';
import { LEAD, LEVELS } from './rules.js';

/** Part of Match, which is put together in match.js. */
export const bots = {
  _planFor(p) {
    const w = this._playable(p.team),
      speed = this._speed(p);
    const react = (p.bot ? this._level(p).react : 0.16) * (0.8 / this.k);
    let best = null,
      late = null;
    for (let u = Math.max(w.lo, this.t + 0.12); u <= w.hi; u += 0.03) {
      const b = ballAt(this.ball.segs, u);
      if (!w.ok(b) || Math.abs(b.z) > COURT.boundZ - 0.4) continue;
      const st = this._stance(p, b);
      const slack = u - this.t - react - st.d / speed;
      const volley = u < (this.bounceList[0]?.t ?? 0);
      let v = -0.75 * Math.abs(b.y - 1.02) - 0.22 * st.d - 0.12 * (u - this.t) + Math.min(0.3, slack) * 0.8;
      if (volley) v += b.y > 1.95 && Math.abs(b.z) < 7.5 ? 1.1 : p.front ? 0.5 : -0.9;
      const c = { t: u, x: st.x, z: st.z, v, slack, d: st.d, y: b.y };
      if (slack >= 0) {
        if (!best || v > best.v) best = c;
      } else if (!late || slack > late.slack) late = c;
    }
    return best ?? (late && { ...late, v: -10 + late.slack, late: true });
  },
  _planReceive(team) {
    const list = this.court[team].map((id) => this.players.get(id));
    for (const p of list) {
      p.plan = p.ai = null;
      p.tc = 0;
      const surprise = Math.max(0, (this.ball.heavy ?? 1) - 1) * 0.25; // a strong serve is on you before you move
      p.reactAt = this.t + ((p.bot ? this._level(p).react : 0.16) + surprise) * (0.8 / this.k);
    }
    const land = this.bounceList[0];
    if (this.netAt < Infinity || !land) return;
    const serve = this.ball.type === 'serve';
    const scored = list
      .filter((p) => !serve || p.id === this.receiver)
      .map((p) => {
        const plan = this._planFor(p);
        return { p, plan, v: plan ? plan.v + (!p.bot && !plan.late ? 0.35 : 0) : -99 };
      })
      .filter((c) => c.plan)
      .sort((a, b) => b.v - a.v);
    if (!scored.length) return;
    const { p, plan } = scored[0];
    p.plan = plan;
    p.tc = plan.t;
    const isIn = serve
      ? inServiceBox(land.x, land.z, team, this.boxX)
      : inCourt(land.x, land.z, team, this.cfg.doubles);
    const L = this._level(p);
    p.leave = !isIn && plan.t > land.t && this.rand() < 0.4 + L.smart * 0.6;
    this._think(p);
  },
  /** Lets a bot decide what to do with the ball it has been given. */
  _think(p) {
    p.ai = null;
    if (!p.bot || !p.plan || this.phase === 'point' || p.leave) return;
    const L = this._level(p),
      s = sideOf(p.team);
    if (this.rand() < L.miss * (1 + this.rally * 0.22) && this.rally > 1) {
      p.ai = {
        pressAt: p.plan.t - LEAD + (this.rand() < 0.5 ? -0.66 : 0.34) * (0.8 / this.k),
        type: 'drive',
        aim: { x: 0, z: 0 },
      };
      return;
    }
    const foes = this.foes(p),
      avgX = foes.reduce((a, f) => a + f.x, 0) / foes.length;
    const allBack = foes.every((f) => Math.abs(f.z) > 9),
      someNet = foes.some((f) => Math.abs(f.z) < 5);
    const r = this.rand();
    let type = r < 0.72 ? 'drive' : r < 0.93 ? 'slice' : 'lob';
    if (allBack && r > 0.88 && Math.abs(p.plan.z) < 9) type = 'drop';
    if (someNet && this.rand() < 0.14 * L.smart * 2) type = 'lob';
    if (p.plan.y > 1.95) type = 'drive';
    const smart = this.rand() < L.smart;
    const ax = smart ? -Math.sign(avgX || this.rand() - 0.5) * (0.5 + this.rand() * 0.5) : (this.rand() * 2 - 1) * 0.8;
    p.ai = {
      pressAt: p.plan.t - LEAD + this._gauss() * (0.8 / this.k) * L.sigma * (1 + this.rally * 0.04),
      type,
      aim: { x: ax, z: -s * (this.rand() - 0.3) },
    };
  },
  _ai(p) {
    if (!p.bot || !p.ai || this.t < p.ai.pressAt) return;
    const a = p.ai;
    p.ai = null;
    this.swing(p.id, { type: a.type, aim: a.aim, power: 0.5 });
  },
  _level(p) {
    return LEVELS[p.filler ? this.cfg.level : 'medium'];
  },
  _near(p, d) {
    return Math.hypot(p.x - p.home.x, 0) < d + 1.6 && Math.abs(p.z - p.home.z) < d;
  },
};
