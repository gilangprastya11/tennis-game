// A host who only watches decides to play, on a computer mid-match and on a phone from the lobby.
// npm run build && node test/e2e-join.js   (set SHOTS=folder to keep screenshots)
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createApp } from '../server/app.js';
import { launchChrome } from '../tools/chrome.js';

const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const app = createApp();
await new Promise((r) => app.server.listen(0, r));
const site = `http://localhost:${app.server.address().port}`,
  browser = await launchChrome(),
  errors = [];
const DESK = { viewport: { width: 1280, height: 720 } },
  PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

async function open(name, o, path = '/?debug') {
  const p = await (await browser.newContext(o)).newPage();
  p.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`));
  await p.goto(site + path);
  await p.waitForSelector('body.ready', { timeout: 40000 });
  return p;
}
const snap = (p, n) => shots && p.screenshot({ path: `${shots}/${n}.png` });
const onCourt = (p) =>
  p.waitForFunction(() => window.__game.S.lineup?.court.flat().includes(window.__game.S.you), null, { timeout: 60000 });
/** Fails when a button is cut off or covered by something else. */
async function reachable(p, sel) {
  const ok = await p.locator(sel).evaluate((e) => {
    const r = e.getBoundingClientRect(),
      hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return r.left >= 0 && r.right <= innerWidth && e.contains(hit);
  });
  assert.ok(ok, `${sel} can be pressed`);
}
async function fillIn(p, name) {
  await p.fill('dialog input.text', name);
  await p.click('text=Start playing');
}

async function computerMidMatch() {
  const host = await open('host', DESK);
  await host.click('text=Host a match');
  await host.waitForSelector('.lobby');
  const pin = await host.evaluate(() => window.__game.S.pin);
  const { WebSocket } = await import('ws');
  const kina = new WebSocket(site.replace('http', 'ws') + '/ws', { origin: site });
  await new Promise((r) => kina.once('open', r));
  kina.send(JSON.stringify({ k: 'join', pin, name: 'kina', char: 'ayu', device: 'screen' }));
  await host.waitForSelector('text=kina');
  await reachable(host, '.joinin');
  await snap(host, 'join-1-lobby');
  await host.click('text=Start match');
  await host.waitForSelector('.hud .joinin', { timeout: 20000 });
  await reachable(host, '.joinin');
  await snap(host, 'join-2-watching');
  await host.click('.joinin');
  await snap(host, 'join-3-window');
  await fillIn(host, 'Gil');
  await host.waitForSelector('.hud .joinin', { state: 'detached' });
  await host.waitForSelector('.hint.on:has-text("You take over from a bot")');
  await snap(host, 'join-4-waiting');
  await onCourt(host);
  const seat = await host.evaluate(() => {
    const { S } = window.__game;
    return {
      mine: S.lineup.people.find((p) => p.id === S.you).team,
      kina: S.lineup.people.find((p) => p.name === 'kina').team,
    };
  });
  assert.notEqual(seat.mine, seat.kina, 'the host plays against the guest');
  const spot = () => host.evaluate(() => ({ ...window.__game.view.chars.get(window.__game.S.you).pos }));
  await host.waitForFunction(() => window.__game.S.phase === 'rally', null, { timeout: 40000 });
  const a = await spot();
  await host.keyboard.down('a');
  await host.waitForTimeout(700);
  const b = await spot();
  await host.keyboard.up('a');
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.3, 'the keys move the new player');
  await snap(host, 'join-5-playing');
  kina.close();
  console.log('computer: joined mid-match, on the other side from the guest, and can move');
}

async function phoneHost() {
  const host = await open('phone host', PHONE);
  await host.click('text=Host a match');
  await host.waitForSelector('.lobby');
  await host.locator('.joinin').scrollIntoViewIfNeeded();
  await reachable(host, '.joinin');
  await snap(host, 'join-6-phone-lobby');
  await host.click('text=Start match');
  await host.waitForSelector('.hud .joinin', { timeout: 20000 });
  await reachable(host, '.joinin');
  await reachable(host, '.hud .corner [title=Menu]');
  await snap(host, 'join-7-phone-watching');
  await host.click('.joinin');
  await fillIn(host, 'Gil');
  await host.waitForSelector('.zone.right');
  await onCourt(host);
  assert.equal(await host.locator('.zone.right').count(), 1, 'one set of touch controls');
  await snap(host, 'join-8-phone-playing');
  console.log('phone: joined mid-match and got touch controls');
}

/** Joining in the lobby: the player drops in and waves. No arm joint may spin round in a single frame. */
async function welcomeWave() {
  const p = await open('wave', DESK);
  await p.click('text=Host a match');
  await p.waitForSelector('.lobby');
  await p.evaluate(() => {
    const { S, net, view } = window.__game,
      frame = view.frame.bind(view),
      last = {};
    window.__spin = 0;
    window.__waved = 0;
    view.frame = (dt) => {
      frame(dt);
      const c = view.chars.get(S.you);
      if (!c) return;
      window.__waved++;
      for (const n of ['armR', 'foreR', 'handR', 'armL', 'foreL', 'handL']) {
        const q = c.b[n].quaternion.toArray(),
          same = last[n] ? Math.abs(q.reduce((sum, v, i) => sum + v * last[n][i], 0)) : 1;
        if (window.__waved > 3 && dt < 0.04)
          window.__spin = Math.max(window.__spin, (2 * Math.acos(Math.min(1, same)) * 180) / Math.PI);
        last[n] = q;
      }
    };
    net.send({ k: 'play', char: 'jambul' });
  });
  for (let i = 0; i < 12; i++) {
    await p.waitForTimeout(120);
    await snap(p, `wave-${String(i).padStart(2, '0')}`);
  }
  await p.waitForTimeout(1200);
  const { spin, waved } = await p.evaluate(() => ({ spin: window.__spin, waved: window.__waved }));
  assert.ok(waved > 60, `${waved} frames seen`);
  assert.ok(spin < 35, `an arm turned ${spin.toFixed(0)} degrees in one frame`);
  console.log(`lobby: the welcome wave is smooth, at most ${spin.toFixed(0)} degrees a frame`);
}

try {
  await Promise.all([computerMidMatch(), phoneHost(), welcomeWave()]);
  assert.deepEqual(errors, []);
  console.log('all good');
} finally {
  await browser.close();
  app.server.close();
  setTimeout(() => process.exit(), 200);
}
