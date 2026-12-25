// Prints rally statistics for bot matches: node tools/balance.js
import { Match } from '../shared/match.js';
for (const doubles of [false, true]) for (const pace of ['chill', 'normal', 'pro']) for (const level of ['easy', 'medium', 'hard']) {
  const why = {}; let pts = 0, hits = 0, time = 0, faults = 0; const q = {};
  for (let s = 0; s < 4; s++) { const m = new Match({ doubles, pace, level, games: 1, seed: s + 1 }); m.start(); while (m.phase !== 'over' && m.t < 1500) { m.step(1 / 60); for (const e of m.flush()) { if (e.e === 'point') { pts++; hits += e.rally; why[e.reason] = (why[e.reason] ?? 0) + 1; } if (e.e === 'fault') faults++; if (e.e === 'hit') q[e.q] = (q[e.q] ?? 0) + 1; } } time += m.t; }
  console.log(doubles ? '2v2' : '1v1', pace.padEnd(6), level.padEnd(6), `rally ${(hits / pts).toFixed(1)}`.padEnd(11), `game ${(time / 4).toFixed(0)}s`.padEnd(10), `faults/pt ${(faults / pts).toFixed(2)}`, JSON.stringify(why), JSON.stringify(q));
}

// People instead of bots: they swing when the ring closes, with a typical timing error, and let auto-run move them.
const g = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
for (const doubles of [false, true]) for (const pace of ['chill', 'normal', 'pro']) for (const [who, sigma] of [['skilled', 0.03], ['casual', 0.075]]) {
  const R = []; let time = 0; const why = {};
  for (let s = 0; s < 3; s++) {
    const m = new Match({ doubles, pace, games: 1, seed: s + 1 }), ids = []; for (let i = 0; i < (doubles ? 4 : 2); i++) { m.addPlayer({ id: `p${i}`, name: `P${i}`, char: 'ayu', team: i % 2 }); ids.push(`p${i}`); } m.start(); const plan = new Map(); let last = 0;
    while (m.phase !== 'over' && m.t < 1200) {
      m.step(1 / 60); for (const e of m.flush()) if (e.e === 'point') { R.push(e.rally); why[e.reason] = (why[e.reason] ?? 0) + 1; }
      for (const id of ids) { const tc = m.players.get(id).tc; if ((m.phase === 'serve') && m.serving === id && m.t - last > 1.2) { last = m.t; m.swing(id, { type: 'drive', aim: { x: 0, z: 0 } }, m.t); } if (!tc) { plan.delete(id); continue; } const q = plan.get(id); if (!q || Math.abs(q.tc - tc) > 0.05) plan.set(id, { tc, at: tc - 0.1 + g() * sigma, done: q?.done && Math.abs(q.tc - tc) < 0.3 }); const w = plan.get(id); if (!w.done && m.t >= w.at) { w.done = true; m.swing(id, { type: Math.random() < 0.08 ? 'drop' : Math.random() < 0.08 ? 'lob' : 'drive', aim: { x: Math.random() * 2 - 1, z: 0 }, power: 0.5 }, m.t); } }
    } time += m.t;
  }
  R.sort((a, b) => a - b); console.log('people', doubles ? '2v2' : '1v1', pace.padEnd(6), who.padEnd(7), `points ${R.length}`.padEnd(10), `median ${R[R.length >> 1]} p90 ${R[Math.floor(R.length * 0.9)]} max ${R.at(-1)}`.padEnd(30), `game ${(time / 3).toFixed(0)}s`, JSON.stringify(why));
}
