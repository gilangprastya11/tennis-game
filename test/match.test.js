import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, LEAD, TOSS_IDEAL, PACES } from '../shared/match.js';
import { ballAt, bounces, launch, netHit, SHOTS } from '../shared/ball.js';
import { COURT, inCourt, inServiceBox, netHeight, sideOf } from '../shared/court.js';

const DT = 1 / 60;
function run(m, seconds, each) {
  const ev = [];
  for (let i = 0; i < seconds * 60; i++) {
    m.step(DT);
    const e = m.flush();
    ev.push(...e);
    if (each?.(m, e) === false) break;
  }
  return ev;
}
function play(cfg, seed) {
  const m = new Match({ ...cfg, seed });
  m.start();
  const ev = run(m, 3600, (q) => q.phase !== 'over');
  return { m, ev };
}

test('every shot type lands on its target and clears the net at every pace', () => {
  for (const type of Object.keys(SHOTS))
    for (const pace of Object.values(PACES))
      for (const z of [12, 8, 3])
        for (const tx of [-4, 0, 4]) {
          const y = type === 'smash' || type === 'serve' ? 2.4 : 0.8,
            to = { x: tx, z: type === 'drop' ? -2.5 : type === 'serve' ? -5 : -9 };
          const segs = launch(type, { x: 1, y, z }, to, 5, { pace });
          assert.equal(netHit(segs), undefined, `${type} from ${z} hit the net`);
          const b = bounces(segs)[0];
          assert.ok(Math.hypot(b.x - to.x, b.z - to.z) < 0.02, `${type} landed at ${b.x},${b.z}`);
          const c = segs[0],
            tn = c.t0 - c.p.z / c.v.z,
            n = ballAt(segs, tn);
          assert.ok(n.y > netHeight(n.x));
        }
});
test('pace changes time, not the shape of the shot', () => {
  const a = launch('drive', { x: 0, y: 1, z: 11 }, { x: 2, z: -9 }, 0, { pace: 1 }),
    b = launch('drive', { x: 0, y: 1, z: 11 }, { x: 2, z: -9 }, 0, { pace: 0.5 });
  assert.ok(Math.abs(a[0].t1 * 2 - b[0].t1) < 1e-6);
  assert.ok(Math.abs(ballAt(a, 0.4).y - ballAt(b, 0.8).y) < 1e-6);
});
test('a mishit into the net stays on the hitter side', () => {
  const s = launch('drive', { x: 0, y: 1, z: 10 }, { x: 0, z: -9 }, 0, { intoNet: true });
  assert.ok(netHit(s));
  assert.ok(bounces(s).every((b) => b.z > 0));
});
test('ball path is continuous', () => {
  const s = launch('slice', { x: 1, y: 1, z: 11 }, { x: -3, z: -8 }, 0, { curve: 2.2 });
  let p = ballAt(s, 0);
  for (let t = 0.005; t < 4; t += 0.005) {
    const q = ballAt(s, t);
    assert.ok(Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) < 0.3);
    p = q;
  }
});
test('lines count as in', () => {
  assert.ok(inCourt(COURT.halfWidthSingles + 0.05, 5, 0, false));
  assert.ok(!inCourt(COURT.halfWidthSingles + 0.4, 5, 0, false));
  assert.ok(inCourt(5, 5, 0, true));
  assert.ok(!inCourt(0, -5, 0, true));
  assert.ok(inServiceBox(2, -5, 1, 1));
  assert.ok(!inServiceBox(-2, -5, 1, 1));
  assert.ok(!inServiceBox(2, -7, 1, 1));
});
test('tennis scoring: 15, 30, 40, deuce, advantage, game', () => {
  const m = new Match({ games: 2, seed: 1 });
  m.start();
  run(m, 5, (q) => q.phase !== 'serve');
  const by = m.players.get(m.court[0][0]);
  const win = (t) => {
    m.phase = 'rally';
    m._endPoint(t, 'winner', by);
    return m.score();
  };
  assert.deepEqual(win(0).points, ['15', '0']);
  win(0);
  assert.deepEqual(win(0).points, ['40', '0']);
  win(1);
  win(1);
  let s = win(1);
  assert.deepEqual(s.points, ['40', '40']);
  assert.ok(s.deuce);
  assert.deepEqual(win(1).points, ['40', 'AD']);
  assert.ok(win(0).deuce);
  win(0);
  s = win(0);
  assert.deepEqual(s.games, [1, 0]);
  assert.deepEqual(s.points, ['0', '0']);
});
for (const doubles of [true, false])
  for (const pace of ['chill', 'normal', 'pro'])
    test(`bots finish a ${pace} ${doubles ? 'doubles' : 'singles'} match`, () => {
      const { m, ev } = play({ doubles, pace, games: 1, level: 'medium' }, 7);
      assert.equal(m.phase, 'over');
      assert.ok(m.winner === 0 || m.winner === 1);
      assert.equal(m.games[m.winner], 1);
      assert.ok(ev.filter((e) => e.e === 'point').length >= 4);
      assert.ok(m.result().table.length >= (doubles ? 4 : 2));
    });
test('serve goes diagonally, alternates sides, and never counts when out', () => {
  const m = new Match({ seed: 3, games: 1 });
  m.start();
  let last = null;
  run(m, 400, (q, ev) => {
    for (const e of ev)
      if (e.e === 'phase' && e.phase === 'serve') {
        const sv = q.players.get(q.serving);
        assert.equal(Math.sign(sv.home.x), -q.boxX);
        if (last && last.pts !== q.points.join()) assert.notEqual(last.box, q.boxX);
        last = { box: q.boxX, pts: q.points.join() };
      }
    return q.games[0] + q.games[1] === 0 && q.phase !== 'over';
  });
  assert.ok(last);
});
test('players stay on their own side', () => {
  const m = new Match({ seed: 5, games: 1 });
  m.start();
  run(m, 600, (q) => {
    for (const p of q.onCourt()) {
      assert.ok(p.z * sideOf(p.team) > 0.5);
      assert.ok(Number.isFinite(p.x + p.z));
    }
    return q.phase !== 'over';
  });
});

function humanMatch(opts = {}) {
  const m = new Match({ doubles: false, games: 1, seed: 9, level: 'easy', ...opts });
  m.addPlayer({ id: 'h', name: 'H', char: 'ayu', team: 0 });
  m.start();
  run(m, 6, (q) => q.phase !== 'serve');
  run(m, 1);
  return m;
}
test('a human serves with two swings and good timing is perfect', () => {
  const m = humanMatch();
  assert.equal(m.serving, 'h');
  m.swing('h', { type: 'drive', aim: { x: 0, z: 0 } });
  assert.equal(m.phase, 'toss');
  run(m, 2, (q) => q.t < q.players.get('h').tc - LEAD);
  m.swing('h', { type: 'drive', aim: { x: 0, z: 0 } });
  const ev = run(m, 1, (q) => q.phase !== 'rally' || true);
  const hit = ev.find((e) => e.e === 'hit');
  assert.equal(hit.id, 'h');
  assert.equal(hit.q, 'perfect');
});
test('a human who tosses and freezes still serves', () => {
  const m = humanMatch();
  m.swing('h', {});
  const ev = run(m, TOSS_IDEAL + 1);
  assert.ok(ev.some((e) => e.e === 'hit' && e.id === 'h'));
});
test('an absent server never stalls the match', () => {
  const m = humanMatch();
  const ev = run(m, 14);
  assert.ok(ev.some((e) => e.e === 'hit' && e.id === 'h'));
});

/** Plays a human who presses `off` seconds away from the ring, seeing the world `lag` late. */
function returner({ off = 0, lag = 0, motion = false, seed = 21, pace = 'normal' }) {
  const m = new Match({ doubles: false, games: 3, seed, level: 'medium', pace });
  m.addPlayer({ id: 'h', name: 'H', char: 'ayu', team: 0 });
  m.start();
  const hits = [];
  let armed = null;
  for (let i = 0; i < 60 * 240 && m.phase !== 'over'; i++) {
    m.step(DT);
    for (const e of m.flush()) if (e.e === 'hit' && e.id === 'h' && e.type !== 'serve') hits.push(e);
    const p = m.players.get('h');
    if (p.tc && armed !== p.tc && m.t - lag >= p.tc - LEAD + off) {
      armed = p.tc;
      m.swing('h', { type: 'drive', aim: motion ? null : { x: 0.3, z: 0 }, motion }, m.t - lag);
    } else if (m.phase === 'serve' && m.serving === 'h') m.swing('h', {});
  }
  return hits;
}
test('swinging on the ring is perfect, off the ring is worse', () => {
  const on = returner({}),
    off = returner({ off: -0.17 });
  assert.ok(on.length > 10, `${on.length} hits`);
  assert.ok(on.filter((h) => h.q === 'perfect').length / on.length > 0.7);
  assert.ok(off.length > 5);
  assert.ok(off.every((h) => h.q !== 'perfect'));
});
test('lag compensation: 150 ms of delay does not spoil good timing', () => {
  const h = returner({ lag: 0.15 });
  assert.ok(h.length > 10);
  assert.ok(h.filter((x) => x.q === 'perfect').length / h.length > 0.6);
});
test('a player far from the server (230 ms) still gets perfect hits', () => {
  const h = returner({ lag: 0.3 });
  assert.ok(h.length > 10);
  assert.ok(h.filter((x) => x.q === 'perfect').length / h.length > 0.6);
});
test('timing aim: early goes left, late goes right from the player view', () => {
  const m = new Match({ doubles: false, seed: 2 });
  const aims = [-0.12, 0.1].map((off) => {
    let sum = 0,
      n = 0;
    const mm = new Match({ doubles: false, games: 3, seed: 33, level: 'medium' });
    mm.addPlayer({ id: 'h', name: 'H', char: 'ayu', team: 0 });
    mm.start();
    let armed;
    for (let i = 0; i < 60 * 120 && mm.phase !== 'over'; i++) {
      mm.step(DT);
      for (const e of mm.flush())
        if (e.e === 'ball' && e.by === 'h' && e.type !== 'toss' && e.type !== 'serve' && e.land) {
          sum += e.land.x;
          n++;
        }
      const p = mm.players.get('h');
      if (p.tc && armed !== p.tc && mm.t >= p.tc - LEAD + off) {
        armed = p.tc;
        mm.swing('h', { aim: null, motion: true, power: 0.5 });
      }
    }
    return sum / n;
  });
  assert.ok(m && aims[0] < -0.8 && aims[1] > 0.8, aims.join());
});
test('whiffing far too early costs a moment but not the point', () => {
  const m = humanMatch();
  m.phase = 'rally';
  m.ball = {
    segs: launch('drive', { x: 0, y: 1, z: -11 }, { x: 0, z: 9 }, m.t, { pace: 0.8 }),
    team: 1,
    by: m.court[1][0],
    type: 'drive',
  };
  m._setBall(m.ball.segs, m.ball);
  m.flush();
  m.swing('h', { aim: { x: 0, z: 0 } });
  assert.equal(m.flush().find((e) => e.e === 'swing').q, 'miss');
});

test('late joiner takes over from a bot at the next point', () => {
  const m = new Match({ seed: 4, games: 2 });
  m.addPlayer({ id: 'a', name: 'A', char: 'ayu', team: 0 });
  m.start();
  run(m, 4);
  m.addPlayer({ id: 'b', name: 'B', char: 'komo', team: 0 });
  assert.ok(m.bench[0].includes('b'));
  run(m, 60, (q) => !q.court[0].includes('b'));
  assert.ok(m.court[0].includes('a') && m.court[0].includes('b'));
  assert.equal(m.court[0].length, 2);
});
test('bench rotates in after every game and everyone plays', () => {
  const m = new Match({ seed: 4, games: 3, level: 'easy' });
  for (let i = 0; i < 8; i++) {
    m.addPlayer({ id: `p${i}`, name: `P${i}`, char: 'ayu', team: i % 2 });
    m.setAway(`p${i}`, true);
  }
  m.start();
  const seen = new Set(m.court.flat());
  run(m, 3000, (q) => {
    q.court.flat().forEach((x) => seen.add(x));
    return q.phase !== 'over';
  });
  assert.equal(seen.size, 8);
  assert.equal(m.fillers, 0);
});
test('leaving mid-match hands the spot to a bot, then a replacement', () => {
  const m = new Match({ seed: 4, games: 2 });
  m.addPlayer({ id: 'a', name: 'A', char: 'ayu', team: 0 });
  m.start();
  run(m, 5);
  m.removePlayer('a');
  run(m, 60, (q) => q.court[0].includes('a'));
  assert.ok(!m.players.has('a'));
  assert.equal(m.court[0].length, 2);
});
test('bad input cannot corrupt the match', () => {
  const m = humanMatch();
  m.input('h', NaN, 1);
  m.input('h', 1e9, 1e9);
  m.swing('h', { type: '__proto__', aim: { x: 0, z: 0 } }, NaN);
  m.swing('nobody', {});
  run(m, 3);
  const p = m.players.get('h');
  assert.ok(Number.isFinite(p.x) && Math.hypot(p.input.x, p.input.z) <= 1.0001);
});
/** People who swing when the ring closes. aim(player, foes) picks a direction from -1 to 1. */
function people({ pace, doubles = false, seed, sigma, aim = () => 0 }) {
  let a = seed * 7919;
  const r = () => {
      a = (a * 48271) % 2147483647;
      return a / 2147483647;
    },
    g = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const m = new Match({ pace, doubles, games: 1, seed }),
    ids = ['a', 'b', 'c', 'd'].slice(0, doubles ? 4 : 2),
    plan = new Map(),
    pts = [];
  let last = 0;
  ids.forEach((id, i) => m.addPlayer({ id, name: id, char: 'ayu', team: i % 2 }));
  m.start();
  run(m, 1500, (q, ev) => {
    for (const e of ev) if (e.e === 'point') pts.push(e);
    for (const id of ids) {
      const p = q.players.get(id),
        tc = p.tc;
      if (q.phase === 'serve' && q.serving === id && q.t - last > 1.2) {
        last = q.t;
        q.swing(id, { type: 'drive', aim: { x: 0, z: 0 } }, q.t);
      }
      if (!tc) {
        plan.delete(id);
        continue;
      }
      const o = plan.get(id);
      if (!o || Math.abs(o.tc - tc) > 0.05)
        plan.set(id, { tc, at: tc - LEAD + g() * sigma, done: o?.done && Math.abs(o.tc - tc) < 0.3 });
      const w = plan.get(id);
      if (!w.done && q.t >= w.at) {
        w.done = true;
        q.swing(
          id,
          {
            type: 'drive',
            aim: {
              x: aim(
                p,
                ids.map((i) => q.players.get(i)).filter((f) => f.team !== p.team),
                r,
              ),
              z: 0,
            },
            power: 0.6,
          },
          q.t,
        );
      }
    }
    return q.phase !== 'over';
  });
  return { m, pts };
}
test('rallies between skilled people always end, at every pace', () => {
  for (const pace of Object.keys(PACES))
    for (const doubles of [false, true]) {
      const { m, pts } = people({ pace, doubles, seed: 3, sigma: 0.03, aim: (p, f, r) => r() * 2 - 1 });
      assert.equal(m.phase, 'over', `${pace} never finished`);
      assert.ok(Math.max(...pts.map((p) => p.rally)) < 100);
    }
});
test('aiming at the open court beats hitting at random', () => {
  let won = 0,
    all = 0,
    clean = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const { pts } = people({
      pace: 'normal',
      seed,
      sigma: 0.05,
      aim: (p, foes, r) => (p.team === 0 ? (foes[0].x > 0 ? -1 : 1) : r() * 2 - 1),
    });
    for (const p of pts) {
      all++;
      if (p.team === 0) {
        won++;
        if (p.reason === 'winner') clean++;
      }
    }
  }
  assert.ok(won / all > 0.6, `aimer won only ${won}/${all}`);
  assert.ok(clean > 5, `only ${clean} clean winners`);
});
test('a server who steers while walking to their spot is not snapped sideways', () => {
  const m = new Match({ doubles: false, games: 2, seed: 5 });
  m.addPlayer({ id: 'h', name: 'H', char: 'ayu', team: 0 });
  m.start();
  run(m, 20, (q) => q.phase !== 'serve');
  assert.equal(m.serving, 'h');
  const p = m.players.get('h');
  Object.assign(p, { x: -4, z: 5 }); // still far from the baseline
  m.input('h', 1, 0);
  let jump = 0;
  for (let i = 0; i < 120; i++) {
    const x = p.x,
      z = p.z;
    m.step(DT);
    jump = Math.max(jump, Math.hypot(p.x - x, p.z - z));
  }
  assert.ok(jump < 0.2, `moved ${jump} m in one step`);
  assert.ok(Math.abs(p.z - p.home.z) < 0.3, 'reaches the baseline');
});

/** Serves once at this power, pressing `off` seconds away from the perfect moment. Returns the hit. */
function serve(power, off = 0, seed = 9) {
  const m = humanMatch({ seed });
  m.toss('h', power);
  assert.equal(m.phase, 'toss');
  run(m, 2, (q) => q.t < q.players.get('h').tc - LEAD + off);
  m.swing('h', { type: 'drive', aim: { x: 0, z: 0 } }, m.players.get('h').tc - LEAD + off);
  const hit = run(m, 1, (q) => q.phase === 'toss').find((e) => e.e === 'hit');
  return { ...hit, land: m.bounceList[0], box: m.boxX };
}
test('holding longer serves harder, and a perfect serve is in at any power', () => {
  const speeds = [0, 0.25, 0.5, 0.75, 1].map((v) => serve(v));
  const kmh = speeds.map((s) => s.kmh);
  for (let i = 1; i < kmh.length; i++) assert.ok(kmh[i] > kmh[i - 1] + 8, `each step is faster: ${kmh}`);
  for (const s of speeds) {
    assert.equal(s.q, 'perfect');
    assert.ok(inServiceBox(s.land.x, s.land.z, 1, s.box));
  }
});
test('a full-power serve needs better timing than a soft one', () => {
  assert.equal(serve(0, 0.055).q, 'perfect');
  assert.equal(serve(0.5, 0.055).q, 'good');
  assert.equal(serve(0.5, 0.1).q, 'good');
  assert.equal(serve(1, 0.1).q, 'ok');
});
test('a badly timed serve goes out more often at full power', () => {
  const faults = (v) => {
    let n = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const m = humanMatch({ seed });
      m.toss('h', v);
      run(m, 2, (q) => q.t < q.players.get('h').tc - LEAD + 0.12);
      m.swing('h', { aim: { x: 0, z: 0 } }, m.players.get('h').tc - LEAD + 0.12);
      if (run(m, 2.5, (q) => q.phase === 'toss' || q.rally < 2).some((e) => e.e === 'fault')) n++;
    }
    return n;
  };
  const soft = faults(0),
    full = faults(1);
  assert.ok(full > soft + 15, `${soft} soft and ${full} full-power faults`);
});
test('letting go early waits until the server is in place, and only the server can toss', () => {
  const m = new Match({ doubles: false, games: 1, seed: 9 });
  m.addPlayer({ id: 'h', name: 'H', char: 'ayu', team: 0 });
  m.start();
  run(m, 6, (q) => q.phase !== 'serve');
  m.toss(m.court[1][0], 1);
  assert.equal(m.tossAsked, false);
  m.toss('h', 0.9);
  m.toss('h', 0.1);
  assert.equal(m.phase, 'serve');
  run(m, 3, (q) => q.phase === 'serve');
  assert.equal(m.phase, 'toss');
  assert.equal(m.charge, 0.9, 'the first press counts');
});
