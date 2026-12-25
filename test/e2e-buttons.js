// Walks through every screen on a computer, a phone and a phone held sideways, and checks every button on the way:
// readable, big enough to press, not cut off and not covered. SHOTS=folder keeps a picture of each screen.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createApp } from '../server/app.js';
import { launchChrome } from '../tools/chrome.js';

const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const app = createApp();
await new Promise((r) => app.server.listen(0, r));
const site = `http://localhost:${app.server.address().port}`;
const browser = await launchChrome();
const phone = { hasTouch: true, isMobile: true };
const DEVICES = {
  computer: { viewport: { width: 1536, height: 760 } },
  phone: { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, ...phone },
  sideways: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 1.5, ...phone },
};
const problems = [];

/** Runs in the page. Returns a line of text for every button with something wrong. */
function inspect() {
  const bad = [];
  const rgba = (c) => (c.match(/[\d.]+/g) ?? [0, 0, 0, 0]).map(Number);
  const light = ([r, g, b]) =>
    [r, g, b]
      .map((v) => v / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  /** The colour behind an element, or null when it lies on the 3D court or a picture. */
  const behind = (e) => {
    const layers = [];
    for (let p = e; p; p = p.parentElement) {
      const [r, g, b, a = 1] = rgba(getComputedStyle(p).backgroundColor);
      if (a > 0) layers.push([r, g, b, a]);
      if (a > 0.85)
        return layers.reduceRight(
          (under, [r, g, b, a]) => [r, g, b].map((v, i) => v * a + under[i] * (1 - a)),
          [r, g, b],
        );
    }
    return null;
  };
  const open = document.querySelector('dialog[open]');
  for (const e of (open ?? document).querySelectorAll('button, input')) {
    const box = e.getBoundingClientRect(),
      style = getComputedStyle(e),
      name = (e.textContent || e.title || e.ariaLabel || e.className).trim().slice(0, 30);
    if (!box.width || style.visibility === 'hidden') continue;
    const say = (what) => bad.push(`"${name}" ${what}`);
    if (Math.min(box.width, box.height) < 28) say(`is only ${box.width.toFixed(0)} by ${box.height.toFixed(0)}`);
    if (e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 1) say('has its text cut off');
    if (box.left < -1 || box.right > innerWidth + 1) say('sticks out of the screen');
    const back = behind(e),
      textual = e.textContent.trim() || e.querySelector('svg');
    if (back && textual) {
      const inner = e.querySelector('b, span, svg') ?? e,
        [a, b] = [light(rgba(getComputedStyle(inner).color)), light(back)].sort((x, y) => y - x),
        contrast = (a + 0.05) / (b + 0.05);
      if (contrast < 4.5) say(`is hard to read, contrast ${contrast.toFixed(1)}`);
    }
    // what scrolls may be out of sight; everything else has to be in reach right away
    let scrolls = false;
    for (let p = e.parentElement; p; p = p.parentElement)
      if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) scrolls = true;
    if (scrolls) continue;
    const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    if (!top) say('is below or above the screen');
    else if (!e.contains(top) && !e.closest('label')?.contains(top))
      say(`is covered by .${top.className || top.tagName}`);
  }
  const hint = document.querySelector('.hint.on')?.getBoundingClientRect(),
    arms = document.querySelector('.arms')?.getBoundingClientRect();
  if (hint && arms && hint.bottom > arms.top && hint.right > arms.left) bad.push('the shot buttons cover the hint');
  const go = [...(open ?? document).querySelectorAll('.btn.go')].filter((e) => e.offsetWidth);
  if (go.length > 1) bad.push(`${go.length} yellow buttons at once`);
  return bad;
}

async function walk(device) {
  const open = async (path = '') => {
    const p = await (await browser.newContext(DEVICES[device])).newPage();
    p.setDefaultTimeout(30000);
    p.on('pageerror', (e) => problems.push(`${device}: page error ${e.message}`));
    await p.goto(`${site}/?debug${path}`);
    return p;
  };
  let step = 0;
  const check = async (p, screen) => {
    await p.mouse.move(2, 400); // off the buttons, so nothing is highlighted
    await p.waitForTimeout(400);
    if (shots) await p.screenshot({ path: `${shots}/${device}-${String(++step).padStart(2, '0')}-${screen}.png` });
    problems.push(...(await p.evaluate(inspect)).map((line) => `${device}, ${screen}: ${line}`));
  };
  const small = device !== 'computer';

  const host = await open();
  await host.waitForSelector('body.ready');
  await check(host, 'home');
  await host.click('text=Play against bots');
  await check(host, 'bots');
  await host.click('.make');
  await host.waitForSelector('.editor.ready');
  for (const tab of ['Body', 'Clothes', 'Gear']) {
    await host.click(`[role=tab]:has-text("${tab}")`);
    await check(host, `editor-${tab.toLowerCase()}`);
  }
  await host.click('text=Surprise me');
  await host.click('.editor .btn.go');
  await check(host, 'bots-own-player');
  await host.click('.solofoot .btn:has-text("Back")');

  await host.click('text=Host a match');
  await host.waitForSelector('.qr svg');
  await check(host, 'lobby-empty');
  assert.ok((await host.locator('.qr').boundingBox()).width >= 64, 'the QR code is big enough to scan');
  await host.click('.place button');
  await check(host, 'courts');
  await host.click('dialog [title=Close]');

  const pin = await host.evaluate(() => window.__game.S.pin);
  const join = async (name, how) => {
    const p = await open(`&pin=${pin}`);
    await p.waitForSelector('.join');
    if (name === 'kina') await check(p, 'join');
    await p.fill('.join input', name);
    await p.click(small ? `.choice >> nth=${how}` : '.join .btn.go');
    await p.waitForSelector('.mine');
    await p.waitForTimeout(600);
    await check(p, `guest-${name}`);
    return p;
  };
  await join('kina', 1);
  const racket = small ? await join('budi', 0) : null;

  await host.click('.joinin');
  await check(host, 'join-in');
  await host.click('dialog .btn.go');
  await host.waitForTimeout(1200);
  await check(host, 'lobby-full');
  await host.click('.corner [title=Menu]');
  await check(host, 'menu-lobby');
  await host.click('dialog [title=Close]');
  await host.click('text=Start match');
  await host.waitForSelector('.hud .score');
  await host.waitForTimeout(3500);
  await check(host, 'match');
  if (racket) await check(racket, 'racket');
  await host.click('.cambtn');
  await check(host, 'cameras');
  await host.click('.cams button >> nth=0');
  await host.click('.corner [title=Menu]');
  await check(host, 'menu-match');
  await host.click('dialog [title=Close]');

  // the results screen, without playing a whole match
  await host.evaluate(() => {
    const { S, net } = window.__game,
      table = S.lineup.court.flat().map((id, i) => {
        const { name, char } = S.lineup.people.find((p) => p.id === id);
        const team = S.lineup.court[0].includes(id) ? 0 : 1;
        return { id, name, char, team, score: 1840 - i * 310, winners: 6 - i, aces: 2, perfect: 9 - i };
      });
    net.on({ k: 'result', result: { winner: 0, games: [2, 0], longest: 14, table } });
    net.on({ k: 'room', room: { ...S.room, stage: 'podium' } });
  });
  await host.waitForTimeout(900);
  await check(host, 'results');
  const again = await host.locator('.results .btn.go').boundingBox();
  assert.ok(again.y + again.height <= DEVICES[device].viewport.height, `${device}: Play again is on screen`);
  console.log(`${device}: every screen seen`);
}

try {
  await Promise.all(Object.keys(DEVICES).map(walk));
  assert.deepEqual(problems, [], 'every button is readable, whole and in reach');
  console.log('all good');
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close();
  await app.close();
  process.exit();
}
