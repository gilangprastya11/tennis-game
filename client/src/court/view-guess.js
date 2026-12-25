// Shows your own hit at once, then lets the server have the last word.
import * as THREE from 'three';
import { sfx } from '../sound/sfx.js';
import { guessShot } from './guess.js';

/** Part of View, which is put together in view.js. */
export const guesses = {
  /** You pressed swing at match time tp. Returns the expected shot, or null. */
  _guess(inp, tp) {
    const c = this.chars.get(this.me);
    if (!c || this.guess || (this.phase === 'toss' && this.serving !== this.me)) return null;
    const lag = this.delay + this.rtt;
    const g = guessShot(
      {
        t: this.rt + lag, // the server gets to see the swing this much later
        k: this.k,
        cfg: this.cfg,
        phase: this.phase,
        second: this.second,
        charge: this.charge ?? 0.5,
        rally: this.rally,
        path: this.path,
        player: { id: this.me, team: c.team, x: c.pos.x, z: c.pos.z, tc: this.tc.get(this.me) || 0 },
      },
      inp,
      tp,
    );
    if (!g) return null;
    this.guess = { ...g, shown: false, giveUp: g.swing.tHit + lag + 0.3 };
    this.heardHit = g.swing.tHit;
    sfx('hit', g.hit.q, g.hit.type, { p: { x: g.hit.x, y: g.hit.y, z: g.hit.z }, wait: g.swing.tHit - this.rt });
    return { kind: g.swing.kind, tHit: g.swing.tHit, c: new THREE.Vector3(g.hit.x, g.hit.y, g.hit.z) };
  },
  /** Every frame: turns the ball around at the moment of contact, and undoes it if the server never agrees. */
  _guessStep() {
    const g = this.guess;
    if (!g) return;
    if (!g.shown && this.rt >= g.swing.tHit) {
      g.shown = true;
      g.before = this.path;
      this._setPath(g.ball);
      this._hitFx(g.hit);
    } else if (this.rt > g.giveUp) this._guessWrong();
  },
  _guessWrong() {
    const g = this.guess;
    this.guess = null;
    if (g?.shown && !g.agreed && g.before) this._setPath(g.before, true);
  },
  /** The server's ball replaces the guess. Returns true when it only corrects a hit you have already seen. */
  _guessBall(e) {
    const g = this.guess;
    if (g?.shown && e.segs && e.by === this.me && e.type !== 'toss') {
      g.agreed = true;
      return true;
    }
    this.guess = null;
    return false;
  },
};
