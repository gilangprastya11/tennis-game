// Motion check sheets: node tools/lab.js <out folder> [scene names]
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { launchChrome } from './chrome.js';
const out = process.argv[2] ?? 'shots', only = process.argv.slice(3); mkdirSync(out, { recursive: true });
const still = '({x:0,z:0,vx:0,vz:0})', go = (vx, vz) => `({x:${vx}*Math.max(0,t),z:${vz}*Math.max(0,t),vx:t>0?${vx}:0,vz:t>0?${vz}:0})`;
const stroke = (kind, c, o = {}) => ({ path: o.path ?? still, from: 0, to: 1.75, shots: 14, events: [{ at: 0.9, swing: { kind, tHit: 1.0, c } }], opt: `({alert:true, tc:t<1.1?1.0:0, hitAt:t<1.1?V(${c}):null, ball:t<1.0?V(${c[0]}+0.3*(1-t),${c[1]},${c[2]}+9*(1-t)):V(${c[0]}-3*(t-1),${c[1]},${c[2]}+12*(t-1)) ${o.extra ?? ''}})` });
const S = {
  rest: { shots: 6, to: 2, opt: '({})' }, ready: { shots: 6, to: 1, opt: '({alert:true, ball:V(0,1.2,8)})' },
  fore: stroke('fore', [-0.75, 1.0, 0.5]), back: stroke('back', [0.7, 0.95, 0.5]), low: stroke('fore', [-1.0, 0.35, 0.5]), high: stroke('fore', [-0.7, 1.6, 0.4]), wide: stroke('back', [1.5, 0.8, 0.4]), volleyF: stroke('volleyF', [-0.7, 1.3, 0.5]), volleyB: stroke('volleyB', [0.6, 1.25, 0.5]), smash: stroke('smash', [-0.2, 2.5, 0.2]),
  serve: { from: -0.3, to: 1.7, shots: 14, opt: '({alert:t>1, toss:0, tc:t>=0&&t<1.05?0.98:0, hitAt:t>=0&&t<1.05?V(-0.15,2.35,0.25):null, ball:t>=0&&t<0.98?V(-0.12,1.25+5.42*t-0.5*9.0*0.62*t*t*1.0,0.35):null})', events: [{ at: 0.88, swing: { kind: 'serve', tHit: 0.98, c: [-0.15, 2.35, 0.25] } }] },
  run: { path: go(0, 4.6), from: 0, to: 1.5, shots: 12, opt: '({alert:true})' }, jog: { path: go(0, 2.4), from: 0, to: 1.5, shots: 12, opt: '({alert:true})' }, side: { path: go(2.4, 0), from: 0, to: 1.5, shots: 12, opt: '({alert:true, ball:V(0,1,9)})' }, sideR: { path: go(-2.4, 0), from: 0, to: 1.5, shots: 12, opt: '({alert:true, ball:V(0,1,9)})' }, sprint: { path: go(5.2, 0), from: 0, to: 1.2, shots: 12, opt: '({alert:true, ball:V(0,1,9)})' }, back2: { path: go(0, -2.6), from: 0, to: 1.5, shots: 12, opt: '({alert:true, ball:V(0,3,9)})' },
  stop: { path: '({x:t<1?4*Math.max(0,t):4,z:0,vx:t>0&&t<1?4:0,vz:0})', from: 0.8, to: 1.6, shots: 12, opt: '({alert:true, ball:V(4,1,9)})' }, runfore: stroke('fore', [-4.8, 0.9, 0.5], { path: '({x:-4*Math.min(1.05,Math.max(0,t)),z:0,vx:t>0&&t<1.05?-4:0,vz:0})' }),
  win0: { events: [{ at: 0, mood: 'win', variant: 0 }], to: 1.6, shots: 12 }, win1: { events: [{ at: 0, mood: 'win', variant: 1 }], to: 1.6, shots: 12 }, win2: { events: [{ at: 0, mood: 'win', variant: 2 }], to: 1.6, shots: 12 }, lose: { events: [{ at: 0, mood: 'lose' }], to: 1.6, shots: 8 }, wave: { events: [{ at: 0, mood: 'wave' }], to: 1.6, shots: 8 }, sit: { events: [{ at: -1, sit: true }], to: 1, shots: 4 },
};
for (const p of ['ayu', 'bagas', 'komo', 'otan', 'loreng', 'bekan', 'tari', 'jambul']) S[`who-${p}`] = { avatar: p, shots: 1, w: 420, h: 620, views: [0.45, 3.6], to: 0.5, dist: 5.6, ty: 0.98 };
// every hat and hair together, from the avatar code itself
const { encode, decode } = await import('../shared/avatar.js'); const base = decode('bagas'); let i = 0; for (const [hair, hat] of [[1, 3], [1, 2], [2, 5], [4, 1], [4, 2], [5, 4], [6, 0], [7, 4], [8, 0], [5, 3]]) S[`hat-${i++}`] = { avatar: encode({ ...base, hair, hat, top: i % 3, bottom: i % 3, beard: i % 3, eyewear: i % 4, face: i % 3, hatc: 3, trim: 2 }), shots: 1, w: 300, h: 430, views: [0.45, 3.6], to: 0.5, dist: 5.6, ty: 0.98 };
// joints bent to their limits, for every body and cut of clothes: rest, arms up, elbows, one knee up, crouch, twist, reach across, lunge
const EL = [-0.678, -0.735, 0], ER = [-0.678, 0.735, 0], POSES = [{},
  { clavL: [0, 0, 1, 22], clavR: [0, 0, 1, -22], armL: [0, 0, 1, 98], armR: [0, 0, 1, -98] },
  { foreL: [...EL, 135], foreR: [...ER, 135] },
  { legL: [1, 0, 0, -100], shinL: [1, 0, 0, 110], foreR: [...ER, 90] },
  { legL: [1, 0.25, 0, -108], legR: [1, -0.25, 0, -108], shinL: [1, 0, 0, 132], shinR: [1, 0, 0, 132], footL: [1, 0, 0, -26], footR: [1, 0, 0, -26], spine: [1, 0, 0, 24], drop: 0.45 },
  { spine: [0, 1, 0, 30], chest: [0, 1, 0, 30], neck: [0, 1, 0, 20], head: [0, 1, 0, 40], armL: [0, 0, 1, 40], armR: [0, 0, 1, -40] },
  { clavR: [0, 1, 0, -18], armR: [0.3, -1, 0, 85], foreR: [...ER, 40], armL: [1, 0, 0, 55], foreL: [...EL, 70] },
  { legL: [1, 0, 0, -75], shinL: [1, 0, 0, 80], legR: [1, 0, 0, 45], shinR: [1, 0, 0, 25], footR: [1, 0, 0, 20], spine: [1, 0, 0, 18], drop: 0.25 }];
for (const [n, o] of Object.entries({ tee: { base: 0, top: 1, bottom: 0 }, long: { base: 0, top: 2, bottom: 2 }, tank: { base: 0, top: 0, bottom: 1 }, komo: 'komo', bekan: 'bekan', tari: 'tari', jambul: 'jambul' })) S[`pose-${n}`] = { avatar: typeof o === 'string' ? o : encode({ ...base, ...o }), poses: POSES, shots: POSES.length, w: 300, h: 330, views: [0.6, 2.7], to: 1, dist: 6.2, ty: 0.98 };
S.zoom = { avatar: 'ayu', shots: 1, w: 900, h: 700, views: [0.6, 3.5], to: 0.5, dist: 2.6, ty: 1.2 };
const v = await createServer({ server: { port: 0 }, logLevel: 'error' }); await v.listen(); const b = await launchChrome(), pg = await b.newPage(); pg.on('pageerror', (e) => console.error('PAGE', e.stack ?? e.message)); pg.on('console', (m) => m.type() === 'error' && console.error('LOG', m.text())); await pg.goto(`http://localhost:${v.httpServer.address().port}/?lab`); await pg.waitForFunction(() => window.__ready, null, { timeout: 40000 });
for (const [n, s] of Object.entries(S)) { if (only.length && !only.some((o) => n === o || (o.endsWith('*') && n.startsWith(o.slice(0, -1))))) continue; const q = await pg.evaluate((s) => window.lab(s), s); writeFileSync(`${out}/${n}.png`, Buffer.from(q.png.split(',')[1], 'base64')); console.log(n.padEnd(10), 'foot slide', q.slide, 'm/s, pulled', q.pull, q.hit === null ? '' : `| strings to ball ${q.hit} m`, q.thin ? `| least thickness left ${JSON.stringify(q.thin)}` : '', '| peak accel', Object.entries(q.worst).map(([k, [t, a]]) => `${k} ${a}@${t}`).join(' ')); }
await b.close(); await v.close(); process.exit(0);
