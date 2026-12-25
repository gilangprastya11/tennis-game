// What happens in a match, as it arrives from the server.
import { ballAt, bounces, netHit } from '../../../shared/ball.js';
import { sideOf } from '../../../shared/court.js';
import * as THREE from 'three';
import { TEAM } from '../../../shared/venues.js';
import { LEAD } from '../../../shared/rules.js';
import { SHOT_COLOR, clamp } from './helpers.js';
import { setHush } from '../sound/places.js';
import { sfx } from '../sound/sfx.js';

/** Part of View, which is put together in view.js. */
export const events = {
  feed(m) {
    const now = performance.now() / 1000,
      o = m.t - now;
    if (this.off === null) this.off = o;
    else if (o > this.off) this.off += (o - this.off) * 0.35;
    else {
      this.jit = Math.max(this.jit * 0.992, Math.min(0.25, this.off - o));
      this.off -= (this.off - o) * 0.004;
    }
    this.snaps.push(m);
    if (this.snaps.length > 40) this.snaps.shift();
    if (m.ev) for (const e of m.ev) this.queue.push(e);
  },
  /** glide: the ball was already shown on nearly this path, so ease onto it. */
  _setPath(e, glide = false) {
    const old = this.path && this.ball.visible ? this.ball.position.clone() : null;
    if (!e.segs) {
      this.path = null;
      this.ball.visible = this.blob.visible = this.land.visible = false;
      return;
    }
    this.path = { ...e, bs: bounces(e.segs), net: netHit(e.segs), bi: 0, t0: e.segs[0].t0 };
    while (this.path.bs[this.path.bi] && this.path.bs[this.path.bi].t < this.rt - 0.3) this.path.bi++;
    this.path.si = this.path.bi;
    if (this.path.net && this.path.net.t1 < this.rt - 0.3) this.path.netDone = this.path.netHeard = true;
    if (old) {
      const p = ballAt(e.segs, this.rt);
      this.slip.set(old.x - p.x, old.y - p.y, old.z - p.z);
      if (this.slip.length() > (glide ? 9 : 4)) this.slip.set(0, 0, 0);
      this.slipRate = glide ? 6 : 15;
    } else this.slip.set(0, 0, 0);
    this.trailCol.set(SHOT_COLOR[e.type] ?? '#fff');
    for (const m of [this.landRing, this.landDot, this.landIn]) m.material.color.copy(this.trailCol);
  },
  _lineup(l) {
    this.court = l.court;
    this.bench = l.bench;
    const by = new Map(l.people.map((p) => [p.id, p])),
      seen = new Set();
    if (by.has(this.me)) this.myTeam = by.get(this.me).team;
    for (const team of [0, 1]) {
      for (const id of l.court[team]) {
        const p = by.get(id);
        if (!p) continue;
        seen.add(id);
        const c = this._char(p);
        c.sit = false;
        c.seat = null;
        c.heading = team === 0 ? Math.PI : 0;
      }
      l.bench[team].forEach((id, i) => {
        const p = by.get(id);
        if (!p || !l.court.flat().length) return;
        seen.add(id);
        const c = this._char(p),
          sx = i % 2 ? -1 : 1,
          row = Math.floor(i / 2);
        c.sit = true;
        c.seat = { x: sx * 8.2, z: sideOf(team) * (3.6 + (row - 1) * 0.86) };
        c.heading = (-sx * Math.PI) / 2;
        c.setMood('idle', this.now);
      });
    }
    this._prune(seen);
    this.on('lineup', l);
  },
  _event(e) {
    switch (e.e) {
      case 'lineup':
        this._lineup(e);
        break;
      case 'phase':
        this.phase = e.phase;
        this.phaseAt = e.t ?? this.rt;
        this.serving = e.serving;
        this.second = e.second;
        if (e.phase !== 'rally') this.rally = 0;
        setHush(e.phase === 'toss' || e.phase === 'rally');
        if (e.phase === 'serve') for (const id of this.court.flat()) this.chars.get(id)?.setMood('idle', this.now);
        this.on('phase', e);
        break;
      case 'ball':
        this._setPath(e, this._guessBall(e));
        break;
      case 'swing': {
        const c = this.chars.get(e.id);
        if (!c) break;
        const sw = {
          kind: e.kind,
          tp: e.tp,
          tHit: e.tHit,
          q: e.q,
          c:
            e.cx !== undefined
              ? new THREE.Vector3(e.cx, e.cy, e.cz)
              : e.kind === 'serve' && this.path
                ? (() => {
                    const b = ballAt(this.path.segs, e.tHit);
                    return new THREE.Vector3(b.x, Math.max(1.6, b.y), b.z);
                  })()
                : null,
        };
        if (!this._ownSwing(c, sw)) c.swing = sw;
        if (!c.mine && !this.quiet)
          sfx('whoosh', { p: c.root.position, v: e.q === 'miss' ? 1 : 0.55, wait: e.tHit - 0.02 - this.rt });
        if (e.q === 'miss') {
          if (c.mine) this._guessWrong();
          this.on('miss', e);
        }
        break;
      }
      case 'hit': {
        const c = this.chars.get(e.id),
          seen = c?.mine && this.guess?.shown,
          heard = c?.mine && Math.abs(e.t - (this.heardHit ?? -9)) < 0.4;
        this.rally = e.rally;
        if (c?.mine) this.guess = null;
        if (!this.quiet && !heard) sfx('hit', e.q, e.type, { p: { x: e.x, y: e.y, z: e.z }, wait: e.t - this.rt });
        this.on('hit', { ...e, mine: c?.mine });
        if (!seen) this._at(e.t, () => this._hitFx(e));
        break;
      }
      case 'fault':
        this.on('fault', e);
        break;
      case 'point': {
        this._guessWrong();
        for (const t of [0, 1])
          for (const id of [...this.court[t], ...this.bench[t]])
            this.chars.get(id)?.setMood(t === e.team ? 'win' : 'lose', this.now);
        this.land.visible = false;
        this.world.cheer(Math.min(1, 0.45 + e.rally * 0.05 + (e.game ? 0.4 : 0)));
        if (e.game) {
          this.confettiUntil = this.now + (e.match ? 4 : 1.6);
          this._cannons(e.match ? 3 : 1, TEAM[e.team].color);
        }
        if (!this.quiet) {
          const mine = this.info.get(this.me);
          sfx(e.match ? 'match' : e.game ? 'game' : mine && mine.team !== e.team ? 'aww' : 'point');
          if (!e.game && e.rally > 3 && (e.reason === 'net' || e.reason === 'out'))
            sfx('gasp', Math.min(1, e.rally * 0.09));
          else sfx('crowd', Math.min(1, 0.3 + e.rally * 0.05 + (e.game ? 0.4 : 0)));
        }
        this.on('point', e);
        break;
      }
      case 'over':
        this.on('over', e);
        break;
      default:
    }
  },
  /** Starts my swing at once instead of waiting for the server to confirm it. */
  /** Sparks, squash and camera shake where racket and ball meet. */
  _hitFx(e) {
    const big = e.q === 'perfect',
      v = this.path?.segs[0].v ?? { x: 0, y: 0, z: -1 },
      l = Math.hypot(v.x, v.y, v.z) || 1,
      col = SHOT_COLOR[e.type];
    this.fx.hit(e, { x: v.x / l, y: v.y / l, z: v.z / l }, e.q, e.type, col);
    this.squash = 1;
    this.squashUp = false;
    if (big || e.type === 'smash') this._star(e, big ? '#ffe45c' : '#fff7c9', big ? 0.46 : 0.36, true);
    if (e.type === 'smash' || (e.type === 'serve' && (big || e.kmh > 160)))
      this.cams.forEach((k) => (k.userData.shake = 0.16));
  },
  /** inp and tp: what was sent to the server. */
  localSwing(inp, tp) {
    const c = this.chars.get(this.me),
      tc = this.tc.get(this.me);
    if (!c || (c.swing && this.rt < c.swing.tHit + 0.2) || c.sit) return;
    const hit = this._guess(inp, tp);
    if (hit) {
      c.swing = { local: true, ...hit };
      sfx('whoosh', { p: c.root.position, wait: Math.max(0, hit.tHit - this.rt - 0.02) });
      return;
    }
    if (this.phase === 'toss' && this.serving === this.me && this.path) {
      const h = this.rt + LEAD,
        b = ballAt(this.path.segs, h);
      c.swing = { local: true, kind: 'serve', tHit: h, c: new THREE.Vector3(b.x, Math.max(1.6, b.y), b.z) };
    } else if (this.phase === 'rally') {
      const near = tc && Math.abs(tc - this.rt - LEAD) < 0.35 && c.hitAt;
      c.swing = {
        local: true,
        kind: near ? (c.hitAt.y > 1.95 ? 'smash' : c.fh ? 'fore' : 'back') : 'fore',
        tHit: near ? Math.max(this.rt + LEAD, tc - 0.12) : this.rt + LEAD,
        c: near ? c.hitAt.clone() : null,
      };
    }
    sfx('whoosh', { p: c.root.position, wait: LEAD - 0.02 });
  },
  cheer(id) {
    const c = this.chars.get(id);
    if (!c) return;
    this.world.cheer(0.25);
    if (!this.quiet) sfx('cheer');
    c.setMood('wave', this.now);
    this._burst(c.root.position.x, c.root.position.z, TEAM[c.team].color, 2, 12, 0.45);
  },
  /** Runs something when the match clock reaches t. */
  _at(t, f) {
    if (t <= this.rt) f();
    else this.later.push([t, f]);
  },
  _sample(dt) {
    const S = this.snaps;
    let i = S.length - 1;
    while (i > 0 && S[i].t > this.rt) i--;
    const a = S[i],
      b = S[i + 1] ?? a,
      f = b === a ? 0 : clamp((this.rt - a.t) / (b.t - a.t || 1), 0, 1);
    for (const pa of a.p) {
      const c = this.chars.get(pa[0]);
      if (c?.sit) c.shown = null;
      if (!c || c.sit) continue;
      const pb = b.p.find((q) => q[0] === pa[0]) ?? pa,
        L = (j) => pa[j] + (pb[j] - pa[j]) * f;
      Object.assign(c.pos, { x: L(1), z: L(2), vx: L(3), vz: L(4) });
      if (Math.hypot(pb[1] - pa[1], pb[2] - pa[2]) > 2) Object.assign(c.pos, { x: pb[1], z: pb[2] });
      this.tc.set(pa[0], pb[5] || pa[5]);
      if (c.mine) this._own(c, dt);
    }
  },
};
