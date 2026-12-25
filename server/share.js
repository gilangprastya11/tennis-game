// Opens a temporary public HTTPS address for the game with a Cloudflare quick tunnel.
// HTTPS also unlocks the phone motion sensors. The address stops working when you press Ctrl+C.
import { execFileSync, spawn } from 'node:child_process';
const port = Number(process.env.PORT) || 3000;
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const tun = spawn(
  npx,
  ['--yes', 'cloudflared@latest', 'tunnel', '--no-autoupdate', '--url', `http://localhost:${port}`],
  { stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32' },
);
let game = null,
  log = '';
let done = false;
function stop() {
  if (done) return;
  done = true;
  game?.kill();
  // On Windows, npx is a wrapper: end what it started too, so the game never stays public by accident.
  if (process.platform === 'win32') {
    try {
      execFileSync('taskkill', ['/pid', String(tun.pid), '/T', '/F'], { stdio: 'ignore' });
    } catch {
      /* already gone */
    }
  } else tun.kill();
  process.exit(0);
}
const seen = (d) => {
  log += d;
  const url = log.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)?.[0];
  if (!url || game) return;
  game = spawn(process.execPath, ['server/index.js'], {
    stdio: 'inherit',
    env: { ...process.env, PORT: String(port), PUBLIC_URL: url, TRUST_PROXY: '1' },
  });
  game.on('exit', stop);
  setTimeout(
    () =>
      console.log(
        `  Anyone, anywhere: ${url}\n  Give it a few seconds to come online. Press Ctrl+C to stop sharing.\n`,
      ),
    1200,
  );
};
tun.stdout.on('data', seen);
tun.stderr.on('data', seen);
tun.on('exit', (c) => {
  if (!game) {
    console.error(`Could not open a public address (code ${c}).\n${log.slice(-800)}`);
    process.exit(1);
  }
  stop();
});
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
console.log('Opening a public address...');
