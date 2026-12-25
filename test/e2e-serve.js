// Holding to choose the power of a serve, with a keyboard, a finger, a gamepad and a phone used as a racket.
// Run after npm run build. Set SHOTS=folder to keep screenshots.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createApp } from '../server/app.js';
import { launchChrome } from '../tools/chrome.js';

const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const app = createApp();
await new Promise((r) => app.server.listen(0, r));
const url = `http://localhost:${app.server.address().port}`,
  browser = await launchChrome(),
  errors = [],
  wait = (ms) => new Promise((r) => setTimeout(r, ms));
const DESK = { viewport: { width: 1280, height: 720 } },
  PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  LAND = { ...PHONE, viewport: { width: 844, height: 390 } };

async function open(name, o, path = '/?debug') {
  const p = await (await browser.newContext(o)).newPage();
  p.setDefaultTimeout(20000);
  p.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  await p.goto(url + path);
  if (!path.includes('pin')) await p.waitForSelector('body.ready');
  return p;
}
const snap = async (p, n) => {
  if (shots) await p.screenshot({ path: `${shots}/${n}.png` });
};
const until = async (f, what, ms = 20000) => {
  for (const t = Date.now(); Date.now() - t < ms; await wait(20)) {
    const v = await f();
    if (v) return v;
  }
  throw new Error(`Timed out: ${what}`);
};

/** A match against bots, with ways to start a fresh serve and to read what happened. */
async function solo(name, o) {
  const p = await open(name, o);
  await p.click('text=Play against bots');
  await p.click('.solo .btn.go');
  await p.waitForSelector('.hud .score');
  await p.evaluate(() => {
    const m = window.__game.net.practice.room.match,
      emit = m._emit;
    window.__hits = [];
    m._emit = function (e, d) {
      if (e === 'hit' && d.type === 'serve') window.__hits.push({ ...d, charge: m.charge });
      return emit.call(this, e, d);
    };
  });
  return p;
}
/** Puts the player back on the line with an empty power bar. */
async function newServe(p) {
  await p.waitForFunction(() => window.__game.net.practice.room.match.phase !== 'intro');
  await p.evaluate(() => {
    const m = window.__game.net.practice.room.match;
    window.__hits.length = 0;
    m.games = [0, 0];
    m.points = [0, 0];
    m.second = false;
    m._setupPoint();
  });
  await p.waitForFunction(() => {
    const g = window.__game,
      m = g.net.practice.room.match;
    return g.S.phase === 'serve' && g.S.serving === g.S.you && m.t - m.since > 0.9;
  });
}
/** Holds for `ms`, lets go, and presses again at the ring. Returns the serve as it was played. */
async function serve(p, ms, down, up, photo) {
  await newServe(p);
  await down();
  await wait(ms);
  if (photo) await snap(p, photo);
  const bar = await p.evaluate(() => {
    const r = document.querySelector('.power')?.getBoundingClientRect();
    return r && { word: document.querySelector('.power b').textContent, x: r.x, y: r.y, w: r.width, h: r.height };
  });
  const before = await p.evaluate(() => window.__game.net.practice.room.match.phase);
  await up();
  assert.equal(before, 'serve', 'nothing is tossed while the button is held');
  // the browser itself waits for the ring, so a slow test machine does not spoil the timing
  await p.evaluate(
    () =>
      new Promise((done) => {
        const id = setInterval(() => {
          const g = window.__game,
            tc = g.view.tc.get(g.S.you);
          if (g.view.phase !== 'toss' || !tc || g.view.rt < tc - 0.105) return;
          clearInterval(id);
          g.controls.fire('drive', { aim: [0, 0] });
          done();
        }, 2);
      }),
  );
  const hit = await until(() => p.evaluate(() => window.__hits[0]), 'the serve');
  await until(() => p.evaluate(() => !document.querySelector('.power')), 'the power bar to go away');
  return { ...hit, bar };
}
const inside = (bar, o) =>
  assert.ok(
    bar && bar.x >= 0 && bar.y >= 0 && bar.x + bar.w <= o.viewport.width && bar.y + bar.h <= o.viewport.height,
    `the bar is on screen: ${JSON.stringify(bar)}`,
  );

async function keyboard() {
  const p = await solo('keyboard', DESK),
    down = () => p.keyboard.down('Space'),
    up = () => p.keyboard.up('Space');
  const soft = await serve(p, 60, down, up),
    half = await serve(p, 420, down, up),
    full = await serve(p, 1300, down, up, 'serve-full');
  inside(full.bar, DESK);
  assert.equal(full.bar.word, 'Full power');
  assert.equal(full.charge, 1);
  assert.ok(soft.charge < 0.3 && half.charge > soft.charge && half.charge < 0.9, `${soft.charge}, ${half.charge}`);
  assert.ok(soft.kmh < half.kmh && half.kmh < full.kmh, `${soft.kmh}, ${half.kmh}, ${full.kmh} km/h`);
  // in a rally the same key still swings the moment it goes down
  await p.evaluate(() => {
    const g = window.__game;
    window.__sw = 0;
    const send = g.net.send;
    g.net.send = (m) => {
      if (m.k === 'sw') window.__sw++;
      return send.call(g.net, m);
    };
  });
  await until(() => p.evaluate(() => window.__game.S.phase !== 'serve'), 'the rally');
  await down();
  assert.equal(await p.evaluate(() => window.__sw), 1, 'a rally swing does not wait for the key to come up');
  await up();
  // losing the window while holding must not toss, and must not leave the bar behind
  await newServe(p);
  await down();
  await wait(200);
  await p.evaluate(() => dispatchEvent(new Event('blur')));
  assert.equal(await p.locator('.power').count(), 0);
  await up();
  await wait(200);
  assert.equal(await p.evaluate(() => window.__game.net.practice.room.match.phase), 'serve');
  console.log(`keyboard: ${soft.kmh}, ${half.kmh} and ${full.kmh} km/h for a tap, half and full`);
  await p.context().close();
}
async function finger(name, o) {
  const p = await solo(name, o),
    cdp = await p.context().newCDPSession(p),
    at = [{ x: o.viewport.width * 0.8, y: o.viewport.height * 0.5 }];
  const down = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at }),
    up = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const soft = await serve(p, 50, down, up),
    full = await serve(p, 1200, down, up, `serve-${name}`);
  inside(full.bar, o);
  assert.equal(full.charge, 1);
  assert.ok(soft.charge < 0.4 && soft.kmh < full.kmh, `${soft.kmh}, ${full.kmh} km/h`);
  console.log(`${name}: ${soft.kmh} and ${full.kmh} km/h`);
  await p.context().close();
}
async function gamepad() {
  const p = await solo('gamepad', DESK);
  await p.evaluate(() => {
    window.__a = false;
    const pad = () => ({
      connected: true,
      axes: [0, 0],
      buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === 0 && window.__a })),
    });
    navigator.getGamepads = () => [pad()];
  });
  const press = (v) => () => p.evaluate((on) => (window.__a = on), v);
  const full = await serve(p, 1200, press(true), press(false));
  assert.equal(full.charge, 1);
  console.log(`gamepad: ${full.kmh} km/h`);
  await p.context().close();
}
async function racket() {
  const host = await open('host', DESK);
  await host.click('text=Host a match');
  await host.waitForSelector('.lobby');
  const pin = await host.evaluate(() => window.__game.S.pin),
    p = await open('racket', PHONE, `/?pin=${pin}&debug`);
  await p.fill('.text', 'Raka');
  await p.click('.choice >> nth=0');
  await p.waitForSelector('.mine');
  await host.click('text=Start match');
  await p.waitForSelector('.pad');
  const m = await until(() => app.rooms.rooms.get(pin).match, 'the match');
  await until(() => m.phase === 'serve' && m.t - m.since > 0.9, 'the serve');
  assert.equal(m.players.get(m.serving).name, 'Raka');
  await p.waitForFunction(() => window.__game.S.phase === 'serve');
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 300, y: 500 }] });
  await wait(1200);
  await snap(p, 'serve-racket');
  inside(
    await p
      .evaluate(() => document.querySelector('.power').getBoundingClientRect().toJSON())
      .then((r) => ({ ...r, w: r.width, h: r.height })),
    PHONE,
  );
  await p.setViewportSize(LAND.viewport);
  await wait(300);
  await snap(p, 'serve-racket-sideways');
  const [text, bar] = await p.evaluate(() =>
    ['.padstate', '.power'].map((q) => {
      const r = document.createRange(); // the words themselves, not the full-width box around them
      const e = document.querySelector(q);
      if (q === '.padstate') r.selectNodeContents(e);
      else r.selectNode(e);
      return r.getBoundingClientRect().toJSON();
    }),
  );
  assert.ok(text.bottom <= bar.top || bar.right <= text.left, 'the bar does not cover the text on a sideways phone');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await until(() => m.phase === 'toss', 'the toss');
  assert.equal(m.charge, 1);
  console.log('phone as a racket: full power reached the server');
  await Promise.all([host.context().close(), p.context().close()]);
}

try {
  const parts = {
    keyboard,
    portrait: () => finger('portrait', PHONE),
    sideways: () => finger('sideways', LAND),
    gamepad,
    racket,
  };
  for (const [name, part] of Object.entries(parts)) if (!process.env.ONLY || process.env.ONLY === name) await part();
  assert.deepEqual(errors, []);
  console.log('serve power works everywhere');
} finally {
  await browser.close();
  app.server.close();
}
process.exit(0);
