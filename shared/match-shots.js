// Serving, swinging, and where the ball goes.
import { COURT, halfWidth, sideOf } from './court.js';
import {
  EARLY,
  LATE,
  LATE_NEWS,
  LEAD,
  MAX_LAG,
  LUNGE,
  MARGIN,
  POWER,
  QUALITY,
  REACH,
  SCATTER,
  SERVE,
  TOSS_IDEAL,
  TOSS_K,
  TOSS_V,
  TOSS_Y,
  clamp,
  serveAt,
} from './rules.js';
import { SHOT_TYPES, ballAt, bounces, launch, netHit, tracePath } from './ball.js';

/** Part of Match, which is put together in match.js. */
export const shots = {
  /** The server let go of the button. power 0..1 decides how hard the serve will be. */
  toss(id, power = 0.5) {
    if (id !== this.serving || this.phase !== 'serve' || this.tossAsked) return;
    this.tossAsked = true;
    this.charge = clamp(power, 0, 1);
    this._maybeToss();
  },
  /** Tosses when asked and in place, or when the server has waited too long. */
  _maybeToss() {
    const p = this.players.get(this.serving),
      ready = this.tossAsked && this.t - this.since > 0.7 && this._near(p, 0.8);
    if (ready || this.t >= this.tossAt) this._toss();
  },
  _toss() {
    const p = this.players.get(this.serving),
      s = sideOf(p.team);
    if (this.phase !== 'serve') return;
    p.vx = p.vz = 0;
    const g = 9.81 * TOSS_K * TOSS_K;
    const from = { x: p.x + s * 0.3, y: TOSS_Y, z: p.z - s * 0.3 };
    this._setBall(
      tracePath({ t0: this.t, p: from, v: { x: 0, y: TOSS_V * TOSS_K, z: 0 }, g, c: 0 }, { bounce: 0.5, keep: 0.5 }),
      { type: 'toss', by: p.id, team: p.team, q: 'ok' },
    );
    this._setPhase('toss');
    p.tc = this.t + TOSS_IDEAL;
    if (p.bot) this.charge = this._level(p).serve * (this.second ? 0.7 : 1);
    if (p.bot)
      p.ai = {
        pressAt: p.tc - LEAD + this._gauss() * this._level(p).sigma * 0.6,
        type: 'drive',
        aim: { x: this.rand() * 2 - 1, z: 0 },
      };
  },
  _tossStep() {
    const p = this.players.get(this.serving);
    // Nobody swung: serve anyway. A person's swing may still be on its way here, so give it time to arrive.
    const last = p.tc + 0.24;
    if (!p.swing && this.t > last + (p.bot ? 0 : LATE_NEWS)) this._swingServe(p, { aim: { x: 0, z: 0 } }, last - LEAD);
  },
  _swingServe(p, inp, tp) {
    const err = tp + LEAD - p.tc;
    if (p.swing || err < -0.32) return;
    const charge = inp.motion ? (inp.power ?? 0.5) : this.charge; // a swung phone is as strong as the swing
    const a = Math.abs(err) / serveAt(SERVE.timing, charge);
    let q = a < 0.05 ? 'perfect' : a < 0.12 ? 'good' : a < 0.2 ? 'ok' : 'poor';
    if (inp.motion && q === 'ok') q = 'good';
    const aim = inp.aim ?? { x: clamp(err / 0.13, -1, 1) * sideOf(p.team), z: 0 };
    this._startSwing(p, {
      type: 'serve',
      kind: 'serve',
      charge,
      q,
      off: err,
      tp,
      tHit: Math.max(tp + LEAD, tp + 0.06),
      aim,
      fh: true,
    });
  },
  _serveHit(p, sw) {
    const s = sideOf(p.team),
      from = ballAt(this.ball.segs, sw.tHit),
      chill = this.cfg.pace === 'chill';
    from.y = Math.max(from.y, 1.5);
    const m = MARGIN[sw.q] * 0.5;
    const half = COURT.halfWidthSingles / 2;
    const want = clamp(this.boxX * half + sw.aim.x * half, Math.min(0, this.boxX * 4.1), Math.max(0, this.boxX * 4.1));
    const sc = SCATTER[sw.q] * (chill ? 0.4 : 0.6);
    let x =
      clamp(
        want,
        this.boxX > 0 ? m * 0.6 : -COURT.halfWidthSingles + m,
        this.boxX > 0 ? COURT.halfWidthSingles - m : -m * 0.6,
      ) +
      this._gauss() * sc * 0.5;
    let z = -s * (COURT.service - 0.55 - m * 0.8 + this._gauss() * sc * 0.4);
    const bold = Math.max(0, sw.charge * 2 - 1), // 0 up to normal power, 1 at full power
      base = { perfect: 0, good: bold * 0.02, ok: 0.07, poor: 0.2 }[sw.q],
      mercy = this.second ? 0.4 + 0.6 * bold : 1; // a second serve is safer, unless you go for it again
    const risk = chill ? 0 : base * serveAt(SERVE.risk, sw.charge) * mercy;
    const fail = this.rand() < risk;
    const intoNet = fail && this.rand() < 0.5;
    if (fail && !intoNet) z -= s * (0.9 + this.rand());
    else if (!fail) {
      // a clean serve is always in
      x = this.boxX * clamp(x * this.boxX, 0.05, COURT.halfWidthSingles - 0.05);
      z = -s * clamp(Math.abs(z), 3, COURT.service - 0.08);
    }
    const power =
      { perfect: 1.14, good: 1, ok: 0.86, poor: 0.68 }[sw.q] *
      serveAt(SERVE.power, sw.charge) *
      (this.second ? 0.88 : 1);
    this._shoot(p, sw, 'serve', from, { x, z }, { power, intoNet });
  },
  /** inp: { type, aim: {x,z} in world axes or null for timing aim, power 0..1, motion } ; at: when the player saw themselves press */
  swing(id, inp = {}, at = this.t) {
    const p = this.players.get(id);
    if (!p || !this.court[p.team].includes(id)) return false;
    const tp = clamp(Number.isFinite(at) ? at : this.t, this.t - MAX_LAG, this.t);
    if (id === this.serving && this.phase === 'serve') {
      this.toss(id, inp.motion ? 0.5 : inp.power);
      return true;
    }
    if (id === this.serving && this.phase === 'toss') {
      this._swingServe(p, inp, tp);
      return true;
    }
    if (this.phase !== 'rally' || tp < p.cool) return false;
    const type = SHOT_TYPES.includes(inp.type) ? inp.type : 'drive';
    const hit = this.ball.team !== p.team ? this._bestContact(p, tp) : null;
    if (!hit) {
      p.cool = tp + 0.36;
      this._startSwing(p, { type, kind: 'fore', q: 'miss', tp, tHit: tp + LEAD, fh: true, done: true });
      return true;
    }
    const kk = (this.k / 0.8) * (this.ball.heavy ?? 1),
      err = tp + LEAD - hit.t,
      a = Math.abs(err) * kk * (1 + Math.min(1.6, this._heat() * 0.11));
    let qi = a < 0.055 ? 3 : a < 0.13 ? 2 : a < 0.22 ? 1 : 0;
    const timed = !inp.aim;
    if (timed) qi = a > 0.26 ? 1 : (inp.power ?? 0.5) > 0.8 || a < 0.045 ? 3 : 2;
    if (hit.d > REACH) qi = Math.max(0, qi - 1);
    const s = sideOf(p.team);
    const aim = inp.aim ?? { x: clamp((err * kk) / 0.14, -1, 1) * s, z: 0 };
    const tHit = clamp(Math.max(tp + 0.06, clamp(tp + LEAD, hit.t - 0.12 / kk, hit.t + 0.1 / kk)), hit.lo, hit.hi);
    const b = ballAt(this.ball.segs, tHit);
    const st = this._stance(p, b);
    const fresh = this.bounceIdx === 0;
    const kind =
      b.y > 1.95 ? 'smash' : fresh && Math.abs(b.z) < 8 ? (st.fh ? 'volleyF' : 'volleyB') : st.fh ? 'fore' : 'back';
    this._startSwing(p, {
      type,
      kind,
      q: QUALITY[qi],
      off: err * kk,
      tp,
      tHit,
      fh: st.fh,
      aim,
      power: inp.power ?? 0.5,
      stretch: hit.d > REACH,
      stance: st,
      cx: b.x,
      cy: b.y,
      cz: b.z,
    });
    p.cool = tHit + 0.3;
    return true;
  },
  _startSwing(p, sw) {
    p.swing = { n: ++this.swingSeq, done: false, ...sw };
    const { n, type, kind, q, tp, tHit, fh, stretch, cx, cy, cz, off } = p.swing;
    this._emit('swing', { id: p.id, n, type, kind, q, tp, tHit, fh, stretch: !!stretch, cx, cy, cz, off });
  },
  /** Where the player should stand to hit a ball at b, on whichever wing is closer. */
  _stance(p, b, x = p.x, z = p.z) {
    const s = sideOf(p.team);
    const zz = b.z + s * 0.35;
    const f = { x: b.x - s * 0.72, z: zz, fh: true },
      k = { x: b.x + s * 0.6, z: zz, fh: false };
    f.d = Math.hypot(f.x - x, f.z - z);
    k.d = Math.hypot(k.x - x, k.z - z);
    if (b.y > 1.95) {
      const o = { x: b.x - s * 0.25, z: zz, fh: true };
      o.d = Math.hypot(o.x - x, o.z - z);
      return o;
    }
    return f.d <= k.d + 0.3 ? f : k;
  },
  /** Times at which this team may play the ball: on its side, before the second bounce, serve must bounce. */
  _playable(team) {
    const s = sideOf(team),
      bs = this.bounceList;
    const serve = this.ball.type === 'serve';
    const lo = serve ? (bs[0]?.t ?? Infinity) + 0.03 : this.ball.segs[0].t0 + 0.08;
    const hi = (bs[1]?.t ?? bs[0]?.t ?? 0) - 0.01;
    return { lo, hi, ok: (b) => b.z * s > 0.2 && b.y > 0.16 && b.y < 2.8 };
  },
  _bestContact(p, tp) {
    const w = this._playable(p.team),
      kk = (this.k / 0.8) * (this.ball.heavy ?? 1);
    const a = Math.max(w.lo, tp + LEAD - LATE / kk),
      z = Math.min(w.hi, tp + LEAD + EARLY / kk);
    let best = null;
    for (let u = a; u <= z; u += 0.012) {
      const b = ballAt(this.ball.segs, u);
      if (!w.ok(b)) continue;
      const st = this._stance(p, b);
      const d = Math.max(0, st.d - this._speed(p, true) * Math.max(0, u - this.t));
      let cost = d + 0.3 * Math.abs(b.y - 1.05) + Math.max(0, d - REACH) * 3;
      if (p.tc && Math.abs(u - p.tc) < 0.007) cost -= 0.6; // agree with the ring the player is watching
      if (!best || cost < best.cost) best = { t: u, d, cost, lo: w.lo, hi: w.hi };
    }
    return best && best.d <= LUNGE ? best : null;
  },
  _contact(p) {
    const sw = p.swing;
    sw.done = true;
    if (sw.kind === 'serve') {
      if (this.phase === 'toss') this._serveHit(p, sw);
      return;
    }
    if (this.phase !== 'rally' || this.ball.team === p.team) return;
    const s = sideOf(p.team),
      chill = this.cfg.pace === 'chill';
    const from = ballAt(this.ball.segs, sw.tHit);
    let type = sw.type;
    if (from.y > 1.95 && type === 'drive') type = 'smash';
    const hw = halfWidth(this.cfg.doubles),
      m = MARGIN[sw.q];
    const deep = clamp(-(sw.aim.z || 0) * s, -1, 1);
    const depth = {
      drive: 9.5 + deep * 1.3,
      slice: 8.4 + deep * 1.8,
      lob: 10 + deep * 0.6,
      drop: 2.5 + deep * 0.6,
      smash: 8.2 + deep * 1.6,
    }[type];
    let sc = SCATTER[sw.q] * (chill ? 0.45 : 1) + (sw.stretch ? 0.35 : 0);
    let netRisk = { perfect: 0, good: 0, ok: 0.05, poor: 0.2 }[sw.q],
      longRisk = { perfect: 0, good: 0, ok: 0.03, poor: 0.12 }[sw.q];
    if (type === 'drop' && Math.abs(from.z) > 9) {
      netRisk += 0.12;
      sc += 0.3;
    }
    const heat = this._heat(),
      tired = { perfect: 0, good: 0.006, ok: 0.025, poor: 0.05 }[sw.q] * heat;
    // the return of a strong serve goes wrong more often when it is rushed
    const rushed = Math.max(0, (this.ball.heavy ?? 1) - 1) * { perfect: 0, good: 0.05, ok: 0.22, poor: 0.4 }[sw.q];
    netRisk += rushed * 0.65;
    longRisk += rushed * 0.35;
    if (chill) netRisk = longRisk = 0;
    netRisk += Math.min(0.3, tired);
    longRisk += Math.min(0.2, tired * 0.6);
    sc += Math.min(0.6, heat * 0.03);
    let x = clamp(sw.aim.x, -1, 1) * (hw - m) + this._gauss() * sc * 0.75;
    if (!sw.aim.x) x += -from.x * 0.15;
    let z = -s * (Math.min(depth, COURT.halfLength - m * 0.75) + this._gauss() * sc * 0.8);
    const r = this.rand();
    const intoNet = r < netRisk;
    if (!intoNet && r < netRisk + longRisk) z = -s * (COURT.halfLength + 0.5 + this.rand() * 1.2);
    if (chill || sw.q === 'perfect') {
      x = clamp(x, -hw + 0.15, hw - 0.15);
      z = -s * clamp(Math.abs(z), 1.6, COURT.halfLength - 0.2);
    }
    const power =
      POWER[sw.q] * (0.93 + 0.14 * (sw.power ?? 0.5)) * (sw.stretch ? 0.86 : 1) * (1 + Math.min(0.55, heat * 0.036));
    const curve = type === 'slice' ? (sw.fh ? 1 : -1) * s * 2.2 : 0;
    this._shoot(p, sw, type, from, { x, z }, { power, curve, intoNet });
  },
  _shoot(p, sw, type, from, to, opt) {
    const segs = launch(type, { x: from.x, y: from.y, z: from.z }, to, sw.tHit, { pace: this.k, ...opt });
    this.rally++;
    p.stats.hits++;
    if (sw.q === 'perfect') {
      p.stats.perfect++;
      p.stats.score += 10;
    }
    // a strong, well-timed serve is hard to return; a soft or mistimed one is not
    const heavy =
      type !== 'serve'
        ? 1
        : serveAt(SERVE.heavy, sw.q === 'poor' || sw.q === 'ok' ? Math.min(0.5, sw.charge) : sw.charge);
    this._setBall(segs, { type, by: p.id, team: p.team, q: sw.q, heavy });
    const v = segs[0].v;
    this._emit('hit', {
      id: p.id,
      type,
      q: sw.q,
      x: from.x,
      y: from.y,
      z: from.z,
      kmh: Math.round((Math.hypot(v.x, v.y, v.z) / this.k) * 3.6 * 1.45),
      rally: this.rally,
    });
    if (this.phase !== 'rally') this._setPhase('rally');
    p.tc = 0;
    p.plan = null;
    p.ai = null;
    this._planReceive(1 - p.team);
  },
  _setBall(segs, meta) {
    this.ball = { segs, ...meta };
    this.bounceList = bounces(segs);
    this.netAt = netHit(segs)?.t1 ?? Infinity;
    this.bounceIdx = 0;
    this._emit('ball', {
      segs,
      ...meta,
      seq: ++this.seq,
      land: meta.type === 'toss' || this.netAt < Infinity ? null : (this.bounceList[0] ?? null),
    });
  },
  _retime(p) {
    if (this.t < (p.nextRetime ?? 0)) return;
    p.nextRetime = this.t + 0.08;
    if (this.netAt < Infinity) return;
    const w = this._playable(p.team);
    let best = null;
    for (let u = Math.max(w.lo, this.t); u <= w.hi; u += 0.03) {
      const b = ballAt(this.ball.segs, u);
      if (!w.ok(b)) continue;
      const d = Math.max(0, this._stance(p, b).d - this._speed(p, true) * 0.5 * (u - this.t));
      const c = d + 0.3 * Math.abs(b.y - 1.05);
      if (!best || c < best.c) best = { c, u, d, st: this._stance(p, b) };
    }
    if (best && best.d < LUNGE) {
      p.tc = best.u;
      p.plan = { t: best.u, x: best.st.x, z: best.st.z, y: 1 };
      for (const m of this.mates(p))
        if (m !== p && m.bot && m.plan && !(m.swing && !m.swing.done) && best.d < 0.6) {
          m.plan = m.ai = null;
          m.tc = 0;
        } // the bot leaves it to you
    } else if (p.plan) {
      p.tc = 0;
    }
  },
};
