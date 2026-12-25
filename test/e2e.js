// Plays the built game in real Chrome windows: npm run build && npm run test:e2e
// Set SHOTS=folder to keep screenshots.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createApp } from '../server/app.js';
import { launchChrome } from '../tools/chrome.js';

const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const app = createApp();
await new Promise((r) => app.server.listen(0, r));
const URL_ = `http://localhost:${app.server.address().port}`,
  browser = await launchChrome();
const wait = (ms) => new Promise((r) => setTimeout(r, ms)),
  errors = [],
  started = Date.now();
const log = (...a) => console.log(`[${((Date.now() - started) / 1000).toFixed(1)}s]`, ...a);
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  LAND = { ...PHONE, viewport: { width: 844, height: 390 } },
  DESK = { viewport: { width: 1440, height: 810 } };
async function open(name, o, path = '/?debug') {
  const ctx = await browser.newContext(o),
    p = await ctx.newPage();
  p.label = name;
  p.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(`${name}: ${m.text()}`);
  });
  await p.goto(URL_ + path);
  return p;
}
const snap = async (p, n) => {
  if (shots) await p.screenshot({ path: `${shots}/${n}.png` });
};
const until = async (f, what, ms = 15000) => {
  const t = Date.now();
  for (;;) {
    const v = await f();
    if (v) return v;
    if (Date.now() - t > ms) throw new Error(`Timed out: ${what}`);
    await wait(60);
  }
};
/** Swings like a careful human: presses when the ring closes. */
const autoplay = (p, pad) =>
  p.evaluate((pad) => {
    const g = window.__game;
    let done = 0,
      served = 0;
    window.__pops = [];
    new MutationObserver(() => {
      const e = document.querySelector('.pop.on');
      if (e && e.textContent !== window.__lp) {
        window.__pops.push(e.textContent);
      }
      window.__lp = e?.textContent;
    }).observe(document.body, { subtree: true, attributes: true, childList: true });
    const old = g.net.on;
    let tcPad = 0;
    if (pad)
      g.net.on = (m) => {
        if (m.k === 's') tcPad = m.p.find((q) => q[0] === g.S.you)?.[5] ?? 0;
        old(m);
      };
    setInterval(() => {
      const now = pad ? g.S.off + performance.now() / 1000 - 0.08 : g.view.rt,
        tc = pad ? tcPad : g.view.tc.get(g.S.you);
      if (g.S.phase === 'serve' && g.S.serving === g.S.you) {
        if (performance.now() - served > 1600) {
          served = performance.now();
          g.controls.fire('drive');
        }
        return;
      }
      if (tc && tc !== done && now >= tc - 0.1 - 0.008) {
        done = tc;
        g.controls.fire('drive', { aim: [Math.random() * 1.4 - 0.7, -0.3] });
      }
    }, 4);
  }, pad);

try {
  const host = await open('host', DESK);
  await host.waitForSelector('body.ready', { timeout: 40000 });
  await wait(1800);
  await snap(host, '01-home');
  const small = await open('small', PHONE);
  await small.waitForSelector('.home');
  await wait(2500);
  await snap(small, '02-home-phone');
  await small.fill('.pinbox input', '000000');
  await small.click('.joinrow .btn');
  await small.waitForSelector('.join');
  await small.fill('.text', 'Raka');
  await small.click('.choice >> nth=0');
  await until(
    () =>
      small
        .locator('#toast.on')
        .textContent()
        .catch(() => ''),
    'wrong PIN message',
  );
  assert.match(await small.locator('#toast').textContent(), /No room has that PIN/);
  log('wrong PIN is explained');

  await host.click('text=Host a match');
  await host.waitForSelector('.lobby');
  const pin = await host.evaluate(() => window.__game.S.pin);
  assert.match(pin, /^\d{6}$/);
  await host.waitForSelector('.qr svg');
  await wait(700);
  await snap(host, '03-lobby-empty');
  await small.waitForSelector('.home');
  await small.fill('.pinbox input', pin);
  await small.click('.joinrow .btn');
  await small.waitForSelector('.join');
  await small.fill('.text', 'Raka');
  await small.click('[title="Komo"]').catch(() => small.click('.chars button >> nth=2'));
  await snap(small, '04-join-phone');
  await small.click('.choice >> nth=0');
  await small.waitForSelector('.mine');
  const [far, laptop, spare] = await Promise.all([
    open('far', LAND, `/?pin=${pin}&debug`),
    open('laptop', DESK, `/?pin=${pin}&debug`),
    open('spare', PHONE, `/?pin=${pin}&debug`),
  ]);
  await far.fill('.text', 'Sinta');
  await far.click('.choice >> nth=1');
  await laptop.fill('.text', 'Bima');
  await snap(laptop, '05-join-laptop');
  await laptop.click('.join .btn.go');
  await spare.fill('.text', 'Dewi');
  await spare.click('.choice >> nth=0');
  await Promise.all([far, laptop, spare].map((p) => p.waitForSelector('.mine')));
  assert.equal(app.rooms.rooms.get(pin).people.size, 5);
  await wait(2600);
  await snap(host, '06-lobby-full');
  await snap(small, '07-lobby-phone');
  await snap(laptop, '08-lobby-laptop');
  await snap(far, '09-lobby-landscape');
  log('four players joined by PIN and link');

  await host.click('text=Start match');
  await Promise.all([host, laptop, far].map((p) => p.waitForSelector('.hud .score', { timeout: 20000 })));
  await small.waitForSelector('.pad');
  await laptop.waitForFunction(() => window.__game.view?.snaps.length > 5);
  await far.waitForFunction(() => window.__game.view?.snaps.length > 5, null, { timeout: 30000 });
  await Promise.all([autoplay(small, true), autoplay(spare, true), autoplay(laptop, false), autoplay(far, false)]);
  await wait(900);
  await snap(host, '10-intro');
  const room = app.rooms.rooms.get(pin),
    M = () => room.match;
  await until(() => M().phase === 'rally' && M().rally >= 3, 'a rally', 40000);
  await Promise.all([
    snap(host, '11-host-rally'),
    snap(laptop, '12-laptop-rally'),
    snap(far, '13-landscape-rally'),
    snap(small, '14-pad'),
  ]);
  log('rally is running, host view is', await host.evaluate(() => window.__game.view.cam));

  // every device must show the ball where the server has it, slightly in the past
  const drift = await Promise.all(
    [host, laptop, far].map((p) =>
      p.evaluate(async () => {
        const v = window.__game.view,
          d = [];
        for (let i = 0; i < 90; i++) {
          await new Promise(requestAnimationFrame);
          d.push(v.snaps.at(-1).t - v.rt);
        }
        d.sort((a, b) => a - b);
        return { behind: +d[45].toFixed(3), worst: +d[88].toFixed(3) };
      }),
    ),
  );
  log('behind server (s)', JSON.stringify(drift));
  for (const d of drift) assert.ok(d.behind > -0.1 && d.behind < 0.35, `render clock off by ${d.behind}`);
  const fps = await Promise.all(
    [host, laptop, far].map((p) =>
      p.evaluate(
        () =>
          new Promise((ok) => {
            let n = 0;
            const t = performance.now(),
              f = () => {
                n++;
                performance.now() - t > 2000 ? ok(Math.round(n / 2)) : requestAnimationFrame(f);
              };
            f();
          }),
      ),
    ),
  );
  log('frames per second with five windows open: host, laptop, phone', fps.join(', '));
  // the timing ring sits on your feet, so they must stay on screen
  const feet = await Promise.all(
    [laptop, far].map((p) =>
      p.evaluate(async () => {
        const g = window.__game,
          v = g.view;
        let worst = -2;
        for (let i = 0; i < 60; i++) {
          await new Promise(requestAnimationFrame);
          const c = v.chars.get(v.me),
            q = c.root.position.clone().project(v.cams[0]);
          worst = Math.max(worst, -q.y);
        }
        return +worst.toFixed(2);
      }),
    ),
  );
  log('lowest foot position, 1 is the screen edge', feet.join(', '));
  for (const f of feet) assert.ok(f < 1, 'own feet are on screen');
  await wait(4000);
  await snap(host, '15-host-later');
  await snap(laptop, '16-laptop-later');
  const pops = {};
  for (const p of [small, spare, laptop, far]) pops[p.label] = await p.evaluate(() => window.__pops);
  log('timing words', JSON.stringify(pops));
  const all = Object.values(pops)
      .flat()
      .filter((t) => !/km/.test(t)),
    sharp = all.filter((t) => /Perfect|Good/.test(t));
  assert.ok(all.length >= 3, 'players hit the ball');
  assert.ok(sharp.length / all.length > 0.7, `on-time swings should score well, got ${sharp.length}/${all.length}`);

  // sound: the recordings load, reach the speakers and follow the ball
  const heard = await laptop.evaluate(async () => {
    const o = window.__game.output(),
      a = o.ctx.createAnalyser(),
      d = new Float32Array(2048);
    a.fftSize = 2048;
    o.end.connect(a);
    let peak = 0;
    for (let i = 0; i < 90; i++) {
      await new Promise(requestAnimationFrame);
      a.getFloatTimeDomainData(d);
      for (const x of d) peak = Math.max(peak, Math.abs(x));
    }
    return {
      loaded: o.loaded.sort(),
      peak: +peak.toFixed(2),
      names: [...new Set(window.__game.played.map((p) => p[0]))],
    };
  });
  log('sound', JSON.stringify(heard));
  assert.deepEqual(heard.loaded, ['hits', 'places']);
  assert.ok(heard.peak > 0.01 && heard.peak < 1, 'sound comes out and does not clip');
  assert.ok(
    heard.names.some((n) => /^step/.test(n)),
    'steps are heard',
  );
  assert.ok(
    heard.names.some((n) => /^(hit|slam|brush|frame|hard|clay|grass)$/.test(n)),
    'the ball is heard',
  );

  const cheered = host.evaluate(
    () =>
      new Promise((ok) => {
        const v = window.__game.view,
          old = v.cheer.bind(v);
        v.cheer = (id) => {
          try {
            old(id);
            ok('fine');
          } catch (e) {
            ok(e.message);
          }
          v.cheer = old;
        };
        setTimeout(() => ok('no cheer arrived'), 5000);
      }),
  );
  await wait(100);
  await laptop.evaluate(() => window.__game.net.send({ k: 'cheer' }));
  assert.equal(await cheered, 'fine');
  log('cheering shows on the host');

  // reload in the middle of a match keeps the seat
  const id = await laptop.evaluate(() => window.__game.S.you);
  await laptop.goto(`${URL_}/?pin=${pin}&debug`);
  await laptop.waitForFunction((i) => window.__game?.S.you === i && window.__game.view?.snaps.length > 5, id, {
    timeout: 30000,
  });
  log('reload returns to the same seat');
  await autoplay(laptop, false);
  // touch: steer with the left thumb, flick with the right
  const before = await far.evaluate(() => window.__game.S.you);
  const box = { x: 160, y: 250 };
  const cdp = await far.context().newCDPSession(far);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...box, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 215, y: 250, id: 1 }] });
  await wait(80);
  assert.ok((await far.evaluate(() => window.__game.controls.dir))[0] > 0.8, 'left thumb steers');
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: 215, y: 250, id: 1 },
      { x: 640, y: 240, id: 2 },
    ],
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [
      { x: 215, y: 250, id: 1 },
      { x: 700, y: 200, id: 2 },
    ],
  });
  await snap(far, '17-touch');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await wait(80);
  assert.deepEqual(await far.evaluate(() => window.__game.controls.dir), [0, 0]);
  assert.ok(before);
  log('two thumbs work together');
  for (const v of ['split', 'tv', '1']) {
    await host.click('.cambtn');
    await host.click(`.cams [data-cam="${v}"]`);
    assert.equal(await host.locator('.cams').count(), 0, 'the panel closes after a choice');
    await host.waitForFunction((x) => window.__game.view.cam === x, v);
    await wait(900);
    await snap(host, `18-view-${v}`);
  }

  // jump to match point, then finish for real
  await Promise.all(
    [spare, far].map((p) =>
      p.evaluate(() => {
        window.__game.controls.fire = () => {};
      }),
    ),
  );
  room.match.games = [room.cfg.games - 1, 0];
  room.match.points = [3, 0];
  await until(() => room.match?.winner !== null || room.stage === 'podium', 'the final point', 45000);
  await wait(500);
  await snap(host, '19-match-point');
  await Promise.all([host, small, laptop].map((p) => p.waitForSelector('.results', { timeout: 15000 })));
  const sunk = await host.evaluate(
    () =>
      new Promise((ok) => {
        const v = window.__game.view,
          f = v.frame.bind(v);
        let low = 0;
        v.frame = (dt) => {
          f(dt);
          for (const c of v.chars.values()) low = Math.min(low, c.root.position.y - c.baseY);
        };
        setTimeout(() => {
          v.frame = f;
          ok(low);
        }, 1600);
      }),
  );
  assert.ok(sunk > -0.01, `podium players stand on their steps, not ${sunk} m below`);
  await snap(host, '20-podium');
  await snap(small, '21-podium-phone');
  await snap(laptop, '22-podium-laptop');
  log('match finished and the podium shows');
  await host.click('text=Play again');
  await small.waitForSelector('.pad .zone, .pad .cheerbtn');
  await wait(600);
  await host.click('.corner [title=Menu]');
  await wait(200);
  await snap(host, '23-menu');
  await host.click('text=End match, back to lobby');
  await small.waitForSelector('.mine');
  log('rematch and back to lobby');
  await small.click('[title=Menu]');
  await small.click('text=Leave the room');
  await small.waitForSelector('.home');
  await until(() => room.people.size === 4, 'the seat to free up');
  log('leaving frees the seat');
  // solo practice in one click
  const solo = await open('solo', DESK);
  await solo.waitForSelector('body.ready', { timeout: 40000 });
  await solo.click('text=Play against bots');
  await solo.click('.solo .btn.go');
  await solo.waitForFunction(() => window.__game.view?.snaps.length > 5 && window.__game.S.screen === 'match', null, {
    timeout: 20000,
  });
  await wait(4500);
  await snap(solo, '24-solo');
  await solo.keyboard.down('KeyD');
  await wait(60);
  assert.equal((await solo.evaluate(() => window.__game.controls.dir))[0], 1);
  await solo.keyboard.up('KeyD');
  log('solo practice starts in one click');
  const bad = errors.filter((e) => !/favicon|WebSocket/.test(e));
  assert.deepEqual(bad, [], 'no errors in any browser console');
  log('ALL BROWSER CHECKS PASSED');
} catch (e) {
  console.error('FAILED', e.message, '\nconsole errors:', errors.slice(0, 12));
  process.exitCode = 1;
} finally {
  await browser.close();
  await app.close();
  process.exit();
}
