// Renders character portraits, court thumbnails and the home poster from the real 3D scene.
// Needs Chrome. Run after "npm run assets": node tools/faces.js
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { createServer } from 'vite';
import { createApp } from '../server/app.js';
import { VENUE_IDS } from '../shared/venues.js';
import { launchChrome } from './chrome.js';
let vite; const app = createApp({ middleware: (q, s) => vite.middlewares(q, s) }); vite = await createServer({ server: { middlewareMode: true, hmr: { server: app.server } }, appType: 'spa', logLevel: 'error' });
await new Promise((r) => app.server.listen(0, r)); const url = `http://localhost:${app.server.address().port}`, b = await launchChrome(), to = 'client/public/assets';
let bad = 0; const oops = (k, m) => { bad++; console.error(k, m.slice(0, 600)); }, check = () => { if (bad) { console.error('Nothing more was written: fix the errors above first.'); process.exit(1); } };
const page = async (path) => { const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); p.on('pageerror', (e) => oops('PAGE', e.message)); p.on('console', (m) => m.type() === 'error' && oops('LOG', m.text())); await p.goto(url + path); return p; };
const p = await page('/?faces'); await p.waitForFunction(() => window.__faces, null, { timeout: 60000 }); const f = await p.evaluate(() => window.__faces); check(); mkdirSync(`${to}/faces`, { recursive: true });
await Promise.all(Object.entries(f).map(([k, v]) => sharp(Buffer.from(v.split(',')[1], 'base64')).webp({ quality: 90 }).toFile(`${to}/faces/${k}.webp`))); await p.close();
const only = process.argv.slice(2), g = await page('/?debug'); await g.waitForSelector('body.ready', { timeout: 60000 }); await g.addStyleTag({ content: '#ui,#tags{display:none}' });
for (const v of VENUE_IDS.filter((x) => !only.length || only.includes(x))) {
  await g.evaluate((x) => window.__game.world.setVenue(x), v); await g.waitForTimeout(2600); const s = await g.screenshot(); check(); await sharp(s).resize(480, 270).webp({ quality: 80 }).toFile(`${to}/venues/${v}/thumb.webp`);
  if (v === 'harbour') await sharp(s).webp({ quality: 74 }).toFile(`${to}/poster.webp`);
}
console.log('portraits, thumbnails and poster written'); await b.close(); await vite.close(); await app.close(); process.exit(0);
