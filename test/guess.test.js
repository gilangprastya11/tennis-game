import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guessShot } from '../client/src/court/guess.js';
import { LEAD, Match } from '../shared/match.js';

const DT = 1 / 60,
  LAG = 18; // steps, 0.3 s
/** A far-away player: sees the match LAG steps late. Compares what their screen guesses with what the server decides. */
function play(seed, off) {
  const m = new Match({ doubles: false, games: 2, seed, level: 'medium' });
  m.addPlayer({ id: 'h', name: 'H', char: 'ayu', team: 0 });
  m.start();
  const past = [],
    out = [];
  let armed = 0,
    rally = 0,
    open = null;
  for (let i = 0; i < 60 * 90 && m.phase !== 'over'; i++) {
    m.step(DT);
    for (const e of m.flush()) {
      if (e.e === 'hit') rally = e.rally;
      if (e.e === 'phase' && e.phase !== 'rally') rally = 0;
      if (e.e === 'ball' && e.by === 'h' && e.type !== 'toss' && open) {
        out.push({ guess: open, real: e });
        open = null;
      }
    }
    const p = m.players.get('h');
    past.push({ t: m.t, path: m.ball && { ...m.ball }, phase: m.phase, second: m.second, rally, tc: p.tc });
    const v = past[i - LAG];
    if (!v) continue;
    if (v.phase === 'serve' && m.phase === 'serve' && m.serving === 'h') m.swing('h', {});
    else if (v.tc && armed !== v.tc && v.t >= v.tc - LEAD + off && (v.phase === 'rally' || m.serving === 'h')) {
      armed = v.tc;
      if (open) out.push({ guess: open, real: null });
      const inp = { type: 'drive', aim: { x: 0.4, z: 0 }, power: 0.5 };
      const player = { id: 'h', team: 0, x: p.x, z: p.z, tc: v.tc };
      open = guessShot({ ...v, t: m.t, k: m.k, cfg: m.cfg, player }, inp, v.t);
      const before = p.swing;
      m.swing('h', inp, v.t);
      if (!open && p.swing !== before && p.swing?.q !== 'miss') out.push({ guess: null, real: p.swing });
    }
  }
  return out;
}

test('hits shown before the server answers are nearly always the real thing', () => {
  const all = [1, 2, 3, 4, 5, 6].flatMap((s) => play(s, [0, 0.04, -0.06][s % 3]));
  const right = all.filter((h) => h.guess && h.real?.segs);
  assert.ok(all.length > 40, `${all.length} swings`);
  assert.ok(right.length / all.length > 0.9, `${right.length} of ${all.length}`);
  for (const { guess, real } of right)
    assert.ok(Math.abs(guess.ball.segs[0].t0 - real.segs[0].t0) < 0.08, 'same moment of contact');
  const miss = right
    .filter((h) => h.guess.ball.land && h.real.land)
    .map((h) => Math.hypot(h.guess.ball.land.x - h.real.land.x, h.guess.ball.land.z - h.real.land.z))
    .sort((a, b) => a - b);
  assert.ok(miss[miss.length >> 1] < 0.8, `usually lands ${miss[miss.length >> 1]} m from the guess`);
});
test('a swing at nothing is not shown as a hit', () => {
  const player = { id: 'h', team: 0, x: 0, z: 12, tc: 0 };
  assert.equal(guessShot({ t: 5, k: 0.8, cfg: { doubles: false }, phase: 'rally', path: null, player }, {}, 5), null);
});
test('the serve you see at once is as strong as the one the server plays', () => {
  for (const power of [0, 0.4, 1]) {
    const m = new Match({ doubles: false, games: 1, seed: 9 });
    m.addPlayer({ id: 'h', name: 'H', char: 'ayu', team: 0 });
    m.start();
    for (let i = 0; i < 600 && !(m.phase === 'serve' && m.t - m.since > 1); i++) m.step(DT);
    m.toss('h', power);
    const p = m.players.get('h');
    while (m.t < p.tc - LEAD) m.step(DT);
    const inp = { type: 'drive', aim: { x: 0.3, z: 0 }, power: 0.5 };
    const player = { id: 'h', team: 0, x: p.x, z: p.z, tc: p.tc };
    const now = { t: m.t, k: m.k, cfg: m.cfg, phase: 'toss', second: false, charge: power, rally: 0, path: m.ball };
    const g = guessShot({ ...now, player }, inp, m.t);
    m.flush();
    m.swing('h', inp, m.t);
    for (let i = 0; i < 20; i++) m.step(DT);
    const hit = m.flush().find((e) => e.e === 'hit');
    assert.equal(g.hit.q, hit.q);
    assert.ok(Math.abs(g.hit.kmh - hit.kmh) < 5, `${g.hit.kmh} and ${hit.kmh} km/h`);
  }
});
