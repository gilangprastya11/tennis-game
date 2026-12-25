// Works out your shot on your own device, with the server's own rules, so a hit does not wait for the connection.
import { bounces, netHit } from '../../../shared/ball.js';
import { Match } from '../../../shared/match.js';

/** A match that lasts one swing: no luck, no mishits, and it only remembers what the swing did to the ball. */
class OneSwing extends Match {
  rand() {
    return 0.999;
  }
  _gauss() {
    return 0;
  }
  _emit(e, data) {
    this.seen[e] = data;
  }
  _setPhase() {}
  _planReceive() {}
}

/**
 * now: { t, k, cfg, phase, second, charge, rally, path, player: { id, team, x, z, tc } }, inp: the swing, tp: when it was pressed.
 * Returns { swing, ball, hit }, or null when the swing would miss.
 */
export function guessShot(now, inp, tp) {
  const { path, player } = now;
  if (!path || (now.phase !== 'rally' && now.phase !== 'toss')) return null;
  const m = Object.create(OneSwing.prototype),
    list = bounces(path.segs);
  const p = {
    ...player,
    vx: 0,
    vz: 0,
    cool: 0,
    swing: null,
    bot: false,
    stats: { hits: 0, perfect: 0, score: 0 },
  };
  Object.assign(m, {
    seen: {},
    seq: 0,
    swingSeq: 0,
    t: now.t,
    k: now.k,
    cfg: now.cfg,
    phase: now.phase,
    second: now.second,
    charge: now.charge ?? 0.5,
    rally: now.rally,
    serving: now.phase === 'toss' ? p.id : null,
    boxX: -Math.sign(p.x),
    ball: { segs: path.segs, type: path.type, team: path.team, by: path.by, q: path.q, heavy: path.heavy },
    bounceList: list,
    bounceIdx: list.filter((b) => b.t <= tp).length,
    netAt: netHit(path.segs)?.t1 ?? Infinity,
    players: new Map([[p.id, p]]),
    court: p.team === 0 ? [[p.id], []] : [[], [p.id]],
  });
  if (m.netAt < Infinity && now.phase === 'rally') return null;
  m.swing(p.id, inp, tp);
  if (!p.swing || p.swing.q === 'miss' || p.swing.done) return null;
  m._contact(p);
  if (!m.seen.ball || !m.seen.hit) return null;
  return { swing: p.swing, ball: m.seen.ball, hit: { ...m.seen.hit, t: p.swing.tHit } };
}
