import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sirv from 'sirv';
import { WebSocketServer } from 'ws';
import { Rooms, send } from './rooms.js';

const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');

function lanAddress() {
  const score = (n, a) =>
    (/^(vEthernet|docker|br-|WSL|VirtualBox|VMware|Tailscale|utun|tun)/i.test(n) ? 0 : 2) +
    (/^192\.168\./.test(a) ? 1 : 0);
  return (
    Object.entries(os.networkInterfaces())
      .flatMap(([n, l]) =>
        l.filter((i) => i.family === 'IPv4' && !i.internal).map((i) => ({ a: i.address, s: score(n, i.address) })),
      )
      .sort((x, y) => y.s - x.s)[0]?.a ?? null
  );
}

/** Counts events per key in a sliding window. */
class Limiter {
  constructor(max, ms) {
    this.max = max;
    this.ms = ms;
    this.m = new Map();
  }
  hit(key) {
    const now = Date.now();
    if (this.m.size > 5000) this.m.clear();
    const e = this.m.get(key);
    if (!e || now > e.r) {
      this.m.set(key, { n: 1, r: now + this.ms });
      return true;
    }
    return ++e.n <= this.max;
  }
}

export function createApp({ dist = DIST, middleware } = {}) {
  const rooms = new Rooms();
  const files = existsSync(dist)
    ? sirv(dist, {
        single: true,
        gzip: false,
        etag: true,
        setHeaders(res, p) {
          res.setHeader(
            'Cache-Control',
            p.startsWith('/js/')
              ? 'public, max-age=31536000, immutable'
              : p.startsWith('/assets/')
                ? 'public, max-age=3600'
                : 'no-cache',
          );
        },
      })
    : null;

  const server = http.createServer((req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    if (req.url === '/api/info') {
      // only the host's own computer is told its network address
      const own =
        /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? '') && !req.headers['x-forwarded-for'];
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify({ lan: own ? lanAddress() : null, publicUrl: process.env.PUBLIC_URL || null }));
      return;
    }
    if (req.url === '/healthz') {
      res.end('ok');
      return;
    }
    if (middleware) return middleware(req, res);
    if (files)
      return files(req, res, () => {
        res.statusCode = 404;
        res.end('Not found');
      });
    res.statusCode = 503;
    res.end('Run "npm run build" first.');
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  const guesses = new Limiter(20, 60_000),
    creates = new Limiter(12, 60_000);
  server.on('upgrade', (req, sock, head) => {
    if (req.url !== '/ws') {
      if (!middleware) sock.destroy();
      return;
    }
    // Browsers always send Origin. Only pages we served may open a socket.
    const origin = req.headers.origin;
    if (origin) {
      let ok = false;
      try {
        ok = new URL(origin).host === (req.headers['x-forwarded-host'] ?? req.headers.host);
      } catch {
        /* bad origin */
      }
      if (!ok) {
        sock.destroy();
        return;
      }
    }
    wss.handleUpgrade(req, sock, head, (ws) => {
      const via = process.env.TRUST_PROXY
        ? (req.headers['cf-connecting-ip'] ??
          String(req.headers['x-forwarded-for'] ?? '')
            .split(',')[0]
            .trim())
        : '';
      connect(ws, via || req.socket.remoteAddress);
    });
  });

  function connect(ws, ip) {
    ws.person = null;
    ws.room = null;
    ws.alive = true;
    let budget = 120,
      last = Date.now();
    ws.on('pong', () => {
      ws.alive = true;
    });
    ws.on('error', () => {});
    ws.on('close', () => {
      if (ws.person && ws.person.sock === ws) ws.room.drop(ws.person);
    });
    ws.on('message', (raw, bin) => {
      const now = Date.now();
      budget = Math.min(120, budget + (now - last) * 0.09);
      last = now; // 90 messages a second, with a burst
      if (--budget < 0) {
        if (budget < -400) ws.close(4008, 'too many messages');
        return;
      }
      if (bin) return;
      let m;
      try {
        m = JSON.parse(raw);
      } catch {
        return;
      }
      if (!m || typeof m !== 'object') return;
      ws.alive = true;
      if (ws.person) {
        ws.room.handle(ws.person, m);
        return;
      }
      if (m.k === 'host') {
        if (!creates.hit(ip)) return send(ws, { k: 'error', code: 'busy' });
        const room = rooms.create();
        if (!room) return send(ws, { k: 'error', code: 'busy' });
        room.configure(m.cfg);
        enter(room, { ...pickJoin(m), host: true });
      } else if (m.k === 'join') {
        const room = rooms.rooms.get(String(m.pin ?? '').replace(/\D/g, ''));
        if (!room) {
          const ok = guesses.hit(ip);
          return send(ws, { k: 'error', code: ok ? 'no-room' : 'slow-down' });
        }
        enter(room, pickJoin(m));
      } else if (m.k === 'check') {
        const ok = guesses.hit(ip);
        send(
          ws,
          ok
            ? { k: 'check', ok: rooms.rooms.has(String(m.pin ?? '').replace(/\D/g, '')) }
            : { k: 'error', code: 'slow-down' },
        );
      }
    });
    function enter(room, o) {
      const r = room.join(ws, o);
      if (r.error) return send(ws, { k: 'error', code: r.error });
      ws.person = r.person;
      ws.room = room;
    }
  }
  const pickJoin = (m) => ({
    name: m.name,
    char: m.char,
    auto: !!m.auto,
    team: m.team,
    token: typeof m.token === 'string' ? m.token : undefined,
    plays: m.plays !== false,
    device: m.device,
  });

  // Drop sockets that vanished without closing (phone locked, wifi lost).
  const beat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) {
        ws.terminate();
        continue;
      }
      ws.alive = false;
      ws.ping();
    }
  }, 10_000);
  return {
    server,
    rooms,
    wss,
    close: () =>
      new Promise((ok) => {
        clearInterval(beat);
        rooms.close();
        for (const c of wss.clients) c.terminate();
        server.close(ok);
      }),
  };
}

export function banner(port) {
  const lan = lanAddress();
  console.log(
    `\n  Dermaga Open is running\n  This computer   http://localhost:${port}${lan ? `\n  Same wifi       http://${lan}:${port}` : ''}\n  Play over the internet: npm run share\n`,
  );
}
