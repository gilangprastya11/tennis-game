// Avatars, courts and bot practice in real Chrome windows. Run after npm run build. Set SHOTS=folder to keep screenshots.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createApp } from '../server/app.js';
import { launchChrome } from '../tools/chrome.js';
import { VENUE_IDS, VENUES } from '../shared/venues.js';
import { decode, isAvatar } from '../shared/avatar.js';

const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const app = createApp();
await new Promise((r) => app.server.listen(0, r));
const url = `http://localhost:${app.server.address().port}`,
  browser = await launchChrome(),
  errors = [],
  t0 = Date.now(),
  log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a),
  wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function open(name, o, path = '/?debug') {
  const p = await (await browser.newContext(o)).newPage();
  p.setDefaultTimeout(20000);
  p.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  p.on('console', (m) => {
    if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text()))
      errors.push(`${name}: ${m.text()}`);
  });
  await p.goto(url + path);
  return p;
}
const snap = async (p, n) => {
  if (shots) await p.screenshot({ path: `${shots}/${n}.png` });
};
const room = (pin) => app.rooms.rooms.get(pin),
  pinOf = (p) => p.evaluate(() => window.__game.S.pin);
const until = async (f, what, ms = 15000) => {
  const t = Date.now();
  for (;;) {
    const v = await f();
    if (v) return v;
    if (Date.now() - t > ms) throw new Error(`Timed out: ${what}`);
    await wait(50);
  }
};
const DESK = { viewport: { width: 1280, height: 720 } },
  PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  LAND = { ...PHONE, viewport: { width: 844, height: 390 } };

async function practice() {
  const p = await open('solo', DESK);
  let sockets = 0;
  p.on('websocket', () => sockets++);
  await p.waitForSelector('body.ready');
  await p.click('text=Play against bots');
  assert.equal(await p.textContent('.solo .seg [aria-pressed=true]'), 'Medium', 'bots start on Medium');
  await p.click('.make');
  await p.waitForSelector('.editor.ready');
  await p.click('.fields button:text-is("Person")');
  await p.click('.fields [title="Tone 6"]');
  await p.click('[role=tab]:has-text("Head")');
  await p.click('.fields button:text-is("Hijab")');
  assert.equal(await p.locator('legend:text-is("Headwear")').count(), 0, 'no hat choices with a headscarf');
  await p.click('.fields button:text-is("Curly")');
  await p.click('.fields button:text-is("Beard")');
  await wait(900);
  await snap(p, '30-editor-head');
  await p.click('[role=tab]:has-text("Clothes")');
  await p.click('.fields button:text-is("Sash")');
  await wait(700);
  await snap(p, '31-editor-clothes');
  await p.click('.editor .btn.go');
  const own = await until(() => p.evaluate(() => localStorage.own), 'the look to be saved');
  assert.ok(isAvatar(own));
  const a = decode(own);
  assert.deepEqual([a.base, a.skin, a.hair, a.beard, a.pattern], [0, 5, 6, 2, 3]);
  await p.click(`.venues button:has-text("${VENUES.rooftop.name}")`);
  await p.waitForFunction(() => window.__game.world.venue === 'rooftop');
  await wait(300);
  await snap(p, '32-solo');
  await p.click('.solo .btn.go');
  await p.waitForFunction(() => window.__game?.S.screen === 'match' && window.__game.view?.snaps.length > 5);
  const r = await p.evaluate(() => window.__game.S.room);
  assert.equal(r.cfg.level, 'medium');
  assert.equal(r.cfg.venue, 'rooftop');
  assert.equal(r.people[0].char, own);
  assert.equal(sockets, 0, 'no room on the server');
  assert.equal(await p.locator('.hud .pin').count(), 0, 'no PIN on screen');
  assert.equal(await p.evaluate(() => window.__game.view.chars.get(window.__game.S.you).char), own);
  await wait(2500);
  await snap(p, '33-solo-match');
  // switching to another tab pauses the match, and coming back continues it
  const tab = (hidden) =>
    p.evaluate((v) => {
      Object.defineProperty(document, 'hidden', { value: v, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      return window.__game.net.practice.room.match.t;
    }, hidden);
  const left = await tab(true);
  await wait(1500);
  const back = await tab(false);
  assert.ok(back - left < 0.1, 'the match waits while you are away');
  await wait(700);
  const behind = await p.evaluate(() => window.__game.net.practice.room.match.t - window.__game.view.rt);
  assert.ok(behind > -0.05 && behind < 0.3, `the picture is ${behind} s behind after coming back`);
  // jump to the last point, then look at the choices afterwards
  const finish = () =>
    p.evaluate(() => {
      const m = window.__game.net.practice.room.match;
      m.games = [1, 0];
      m.points = [3, 0];
      m._endPoint(0, 'winner', m.onCourt()[0]);
    });
  await finish();
  await p.waitForSelector('.results', { timeout: 15000 });
  assert.equal(await p.locator('text=Back to lobby').count(), 0, 'practice has no lobby');
  await wait(1200);
  await snap(p, '34-solo-results');
  await p.click('text=Play again');
  await p.waitForFunction(() => window.__game.S.screen === 'match' && window.__game.S.phase === 'serve', null, {
    timeout: 15000,
  });
  await finish();
  await p.waitForSelector('.results', { timeout: 15000 });
  await p.click('text=Change settings');
  await p.waitForSelector('form.solo');
  await p.click('.solo .btn.go');
  await p.waitForSelector('.hud .score');
  await p.click('.corner [title=Menu]');
  await p.click('text=End match');
  await p.waitForSelector('.home');
  assert.equal(sockets, 0, 'still no room on the server');
  log('practice: own player, chosen court, medium bots, rematch and settings, never a room');
  await p.context().close();
}
async function together() {
  const host = await open('host', DESK);
  await host.waitForSelector('body.ready');
  await host.click('text=Host a match');
  await host.waitForSelector('.lobby');
  const pin = await pinOf(host);
  const [phone, far] = await Promise.all([
    open('phone', PHONE, `/?pin=${pin}&debug`),
    open('far', LAND, `/?pin=${pin}&debug`),
  ]);
  await phone.fill('.text', 'Raka');
  await phone.click('.choice >> nth=0');
  await far.fill('.text', 'Sinta');
  await far.click('.choice >> nth=1');
  await Promise.all([phone, far].map((p) => p.waitForSelector('.mine')));
  await phone.click('.make');
  await phone.waitForSelector('.editor.ready');
  await phone.click('text=Surprise me');
  await phone.click('[role=tab]:has-text("Gear")');
  await wait(500);
  await snap(phone, '34-editor-phone');
  await phone.click('.editor .btn.go');
  const raka = await until(
    () => [...room(pin).people.values()].find((q) => q.name === 'Raka' && isAvatar(q.char)),
    'the new look to reach the server',
  );
  await Promise.all(
    [host, far].map((p) =>
      p.waitForFunction(([id, c]) => window.__game.view?.chars.get(id)?.char === c, [raka.id, raka.char]),
    ),
  );
  log('a phone player made an avatar and every screen shows it');
  await far.click('.make');
  await far.waitForSelector('.editor');
  await wait(900);
  await snap(far, '35-editor-landscape');
  const box = await far.locator('.editor .btn.go').boundingBox();
  assert.ok(box.y + box.height <= 390 && box.y > 0, 'Done stays on screen on a sideways phone');
  await far.click('.editor .btn.go');
  for (const v of VENUE_IDS.filter((x) => x !== 'harbour')) {
    await host.click('.place button');
    await host.click(`dialog .venues button:has-text("${VENUES[v].name}")`);
    await Promise.all([host, far].map((p) => p.waitForFunction((x) => window.__game.world?.venue === x, v)));
    await wait(500);
    await snap(host, `36-lobby-${v}`);
  }
  log('the host changes the court for everyone');
  await far.evaluate(() => window.__game.net.send({ k: 'cfg', venue: 'harbour' }));
  await phone.evaluate(() => window.__game.net.send({ k: 'me', char: '<img src=x>' }));
  await wait(300);
  assert.equal(room(pin).cfg.venue, 'stadium', 'only the host picks the court');
  assert.ok(isAvatar(raka.char), 'nonsense looks are refused');
  await phone.click('text=Change');
  await phone.waitForSelector('.editor.ready');
  await phone.click('[role=tab]:has-text("Gear")');
  await phone.click('.fields [title="Pink"] >> nth=0');
  await host.click('text=Start match');
  await phone.waitForSelector('.pad');
  await host.waitForFunction(() => window.__game.S.screen === 'match' && window.__game.view?.snaps.length > 20);
  await wait(1500);
  await snap(host, '37-stadium-match');
  await snap(phone, '38-pad');
  const fps = await host.evaluate(
    () =>
      new Promise((ok) => {
        let n = 0;
        const t = performance.now(),
          f = () => {
            n++;
            performance.now() - t > 1500 ? ok(Math.round(n / 1.5)) : requestAnimationFrame(f);
          };
        f();
      }),
  );
  log('full stadium runs at', fps, 'frames per second on this computer');
  room(pin).match.games = [room(pin).cfg.games - 1, 0];
  room(pin).match.points = [3, 0];
  await host.evaluate(() => window.__game.net.send({ k: 'lobby' }));
  await phone.waitForSelector('.mine');
  await until(() => decode(raka.char).racket === 11, 'the look finished during the start to count in the next lobby');
  log('editing while the host starts loses nothing');
}
try {
  await Promise.all([practice(), together()]);
  assert.deepEqual(
    errors.filter((e) => !/favicon/.test(e)),
    [],
    'no errors in any console',
  );
  log('ALL LOOK AND COURT CHECKS PASSED');
} catch (e) {
  console.error('FAILED', e.stack.split('\n').slice(0, 9).join('\n'), errors.slice(0, 10));
  process.exitCode = 1;
} finally {
  await browser.close();
  await app.close();
  process.exit();
}
