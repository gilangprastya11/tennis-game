import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createApp } from '../server/app.js';
import { cleanName } from '../server/rooms.js';

let app, url;
before(async () => {
  app = createApp({ dist: 'nope' });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  url = `ws://127.0.0.1:${app.server.address().port}/ws`;
});
after(() => app.close());

function client(opts) {
  return new Promise((ok, no) => {
    const ws = new WebSocket(url, opts),
      log = [];
    const waits = new Set();
    const c = {
      ws,
      log,
      send: (m) => ws.send(JSON.stringify(m)),
      close: () => ws.close(),
      wait: (f, ms = 4000) => {
        const hit = log.find(f);
        if (hit) return Promise.resolve(hit);
        return new Promise((r, j) => {
          const w = { f, r };
          waits.add(w);
          setTimeout(() => {
            waits.delete(w);
            j(new Error(`timeout: ${f}`));
          }, ms).unref();
        });
      },
      next: (f, ms) => {
        log.length = 0;
        return c.wait(f, ms);
      },
    };
    ws.on('message', (d) => {
      const m = JSON.parse(d);
      log.push(m);
      for (const w of waits)
        if (w.f(m)) {
          waits.delete(w);
          w.r(m);
        }
    });
    ws.on('open', () => ok(c));
    ws.on('error', no);
  });
}
const host = async (o = {}) => {
  const c = await client();
  c.send({ k: 'host', plays: false, ...o });
  c.me = await c.wait((m) => m.k === 'welcome');
  return c;
};
const join = async (pin, o = {}) => {
  const c = await client();
  c.send({ k: 'join', pin, name: 'Sari', ...o });
  c.me = await c.wait((m) => m.k === 'welcome' || m.k === 'error');
  return c;
};

test('host gets a 6-digit PIN and players join with it', async () => {
  const h = await host();
  assert.match(h.me.pin, /^\d{6}$/);
  const a = await join(h.me.pin, { name: 'Sari', char: 'komo' }),
    b = await join(h.me.pin, { name: 'Sari' });
  const r = await h.wait((m) => m.k === 'room' && m.room.people.filter((p) => p.plays).length === 2);
  const ps = r.room.people.filter((p) => p.plays);
  assert.deepEqual(
    ps.map((p) => p.name),
    ['Sari', 'Sari 2'],
  );
  assert.deepEqual(
    ps.map((p) => p.team),
    [0, 1],
  );
  assert.equal(ps[0].char, 'komo');
  [h, a, b].forEach((c) => c.close());
});
test('a wrong PIN is refused', async () => {
  const c = await join('000000');
  assert.equal(c.me.code, 'no-room');
  c.close();
});
test('only the host can start; everyone receives the match', async () => {
  const h = await host(),
    a = await join(h.me.pin);
  a.send({ k: 'start' });
  await new Promise((r) => setTimeout(r, 150));
  assert.ok(!h.log.some((m) => m.k === 'match'));
  h.send({ k: 'cfg', pace: 'chill', doubles: false, games: 1, level: 'bogus' });
  const r = await a.wait((m) => m.k === 'room' && m.room.cfg.pace === 'chill');
  assert.equal(r.room.cfg.level, 'medium');
  h.send({ k: 'start' });
  const m = await a.wait((x) => x.k === 'match');
  assert.equal(m.match.lineup.court[0][0], a.me.you);
  const s1 = await a.wait((x) => x.k === 's');
  a.log.length = 0;
  const t0 = Date.now();
  await new Promise((r2) => setTimeout(r2, 1000));
  const n = a.log.filter((x) => x.k === 's').length;
  const secs = (Date.now() - t0) / 1000;
  assert.ok(s1.p.length === 2 && n / secs > 24 && n / secs < 45, `${n / secs} snapshots/s`);
  h.close();
  a.close();
});
test('refreshing keeps your place; a bot covers meanwhile', async () => {
  const h = await host(),
    a = await join(h.me.pin);
  h.send({ k: 'start' });
  await a.wait((m) => m.k === 'match');
  a.close();
  await h.wait(
    (m) => m.k === 's' && m.ev?.some((e) => e.e === 'lineup' && e.people.find((p) => p.id === a.me.you)?.bot),
  );
  const b = await join(h.me.pin, { token: a.me.token });
  assert.equal(b.me.you, a.me.you);
  assert.ok(b.me.match);
  await h.wait(
    (m) => m.k === 's' && m.ev?.some((e) => e.e === 'lineup' && e.people.find((p) => p.id === a.me.you)?.bot === false),
  );
  h.close();
  b.close();
});
test('joining mid-match and kicking', async () => {
  const h = await host();
  h.send({ k: 'start' });
  await h.wait((m) => m.k === 'match');
  const a = await join(h.me.pin);
  assert.ok(a.me.match.lineup.bench.flat().includes(a.me.you));
  h.send({ k: 'kick', id: a.me.you });
  await a.wait((m) => m.k === 'kicked');
  h.close();
});
test('room holds 12 players and refuses the 13th', async () => {
  const h = await host();
  const all = [];
  for (let i = 0; i < 12; i++) all.push(await join(h.me.pin, { name: `P${i}` }));
  assert.ok(all.every((c) => c.me.k === 'welcome'));
  const x = await join(h.me.pin);
  assert.equal(x.me.code, 'full');
  [h, x, ...all].forEach((c) => c.close());
});
test('junk messages are ignored and the server survives', async () => {
  const h = await host();
  for (const raw of [
    '',
    '{',
    'null',
    '[]',
    '"x"',
    '{"k":"in","x":"a"}',
    '{"k":"sw","a":[null,1],"t":"x"}',
    '{"k":"cfg","doubles":7}',
    '{"k":"kick"}',
    '{"k":"__proto__"}',
  ])
    h.ws.send(raw);
  h.send({ k: 'start' });
  await h.wait((m) => m.k === 'match');
  for (const raw of ['{"k":"in","x":1e99,"z":{}}', '{"k":"sw","s":"constructor","a":[9,9],"p":-4}']) h.ws.send(raw);
  await h.next((m) => m.k === 's');
  h.close();
});
test('sockets from another website are refused', async () => {
  await assert.rejects(client({ headers: { Origin: 'https://evil.example' } }));
  const ok = await client({ headers: { Origin: url.replace('ws', 'http').replace('/ws', '') } });
  ok.close();
});
test('PIN guessing is slowed down', async () => {
  const c = await client();
  for (let i = 0; i < 25; i++) c.send({ k: 'join', pin: String(100000 + i) });
  await c.wait((m) => m.code === 'slow-down');
  c.close();
});
test('names are cleaned', () => {
  assert.equal(cleanName('  a\u202Eb\n  c  '), 'ab c');
  assert.equal([...cleanName('x'.repeat(50))].length, 14);
  assert.equal(cleanName(null), '');
});
test('people who did not pick a character get different ones', async () => {
  const h = await host(),
    a = await join(h.me.pin, { char: 'komo', auto: true }),
    b = await join(h.me.pin, { char: 'komo', auto: true }),
    c = await join(h.me.pin, { char: 'komo' });
  const of = (x) => x.me.room.people.find((p) => p.id === x.me.you).char;
  assert.equal(of(a), 'komo');
  assert.notEqual(of(b), 'komo');
  assert.equal(of(c), 'komo', 'a deliberate choice is kept');
  [h, a, b, c].forEach((x) => x.close());
});
test('only the host computer is told the home network address', async () => {
  const http = await import('node:http'),
    port = app.server.address().port,
    ask = (headers) =>
      new Promise((ok) =>
        http.get({ port, host: '127.0.0.1', path: '/api/info', headers }, (r) => {
          let d = '';
          r.on('data', (x) => {
            d += x;
          });
          r.on('end', () => ok(JSON.parse(d)));
        }),
      );
  assert.equal((await ask({ Host: 'play.example.com' })).lan, null);
  assert.equal((await ask({ Host: 'localhost:3000', 'X-Forwarded-For': '1.2.3.4' })).lan, null);
  assert.ok('lan' in (await ask({ Host: 'localhost:3000' })));
});
test('works behind an HTTPS proxy: same-site sockets only, guesses limited per visitor', async () => {
  process.env.TRUST_PROXY = '1';
  try {
    const via = (ip, origin = 'https://play.example.com') =>
      client({ headers: { Host: 'play.example.com', Origin: origin, 'X-Forwarded-For': ip } });
    const a = await via('5.5.5.1');
    for (let i = 0; i < 25; i++) a.send({ k: 'join', pin: String(200000 + i) });
    await a.wait((m) => m.code === 'slow-down');
    const b = await via('5.5.5.2');
    b.send({ k: 'join', pin: '000000' });
    assert.equal((await b.wait((m) => m.k === 'error')).code, 'no-room', 'other visitors are not locked out');
    await assert.rejects(via('5.5.5.3', 'https://evil.example'));
    a.close();
    b.close();
  } finally {
    delete process.env.TRUST_PROXY;
  }
});
