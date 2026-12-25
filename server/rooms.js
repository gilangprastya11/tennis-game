// Rooms: PIN, people, lobby settings, and the running match.
import { randomInt, randomUUID } from 'node:crypto';
import { Match, PACES, CHARACTERS } from '../shared/match.js';
import { isLook } from '../shared/avatar.js';
import { VENUE_IDS } from '../shared/venues.js';

export const MAX_PEOPLE = 12;
const MAX_ROOMS = 400;
const TICK = 1 / 60,
  SNAP = 2 * TICK; // people get the match 30 times a second
const EMPTY_TTL = 90_000; // everyone gone
const AWAY_TTL = 60_000; // one person gone
const HOST_TTL = 25_000; // then someone else may run the room

export function cleanName(v) {
  const s = String(v ?? '')
    .normalize('NFC')
    .replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  return [...s].slice(0, 14).join('');
}
const pick = (v, list, d) => (list.includes(v) ? v : d);

export class Rooms {
  constructor() {
    this.rooms = new Map();
    this.last = performance.now();
    this.timer = setInterval(() => this.tick(), 8); // often, because Windows timers only fire every 15.6 ms
  }
  close() {
    clearInterval(this.timer);
  }
  create() {
    if (this.rooms.size >= MAX_ROOMS) return null;
    let pin;
    do pin = String(randomInt(100000, 1000000));
    while (this.rooms.has(pin));
    const room = new Room(pin);
    this.rooms.set(pin, room);
    return room;
  }
  tick() {
    const now = performance.now(),
      dt = Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    for (const room of this.rooms.values()) {
      try {
        room.update(dt);
      } catch (err) {
        console.error(`room ${room.pin}`, err);
        room.abort();
      }
      if (room.dead) {
        room.closeAll();
        this.rooms.delete(room.pin);
      }
    }
  }
}

export class Room {
  constructor(pin) {
    this.pin = pin;
    this.people = new Map(); // id -> person
    this.hostId = null;
    this.cfg = { doubles: true, pace: 'normal', games: 2, level: 'medium', venue: 'harbour' };
    this.match = null;
    this.stage = 'lobby'; // lobby | match | podium
    this.acc = 0;
    this.sinceSnap = 0;
    this.emptyAt = Date.now();
    this.dead = false;
    this.view = 'auto';
    this.result = null;
  }

  // ------------------------------------------------------------- people
  /** kind: 'host' runs the big screen and does not play unless they ask to. */
  join(sock, { name, char, auto, team, token, host = false, plays = true, device = 'screen' }) {
    const back = token && [...this.people.values()].find((p) => p.token === token);
    if (back) {
      if (back.sock && back.sock !== sock) {
        back.sock.person = null;
        send(back.sock, { k: 'replaced' });
        back.sock.close(4001, 'replaced');
      }
      back.sock = sock;
      back.awayAt = 0;
      back.device = pick(device, ['screen', 'pad'], back.device);
      this.match?.setAway(back.id, false);
      this._welcome(back);
      return { person: back };
    }
    if (this.people.size >= MAX_PEOPLE + 1) return { error: 'full' };
    const nm = cleanName(name) || (host ? 'Host' : 'Player');
    const same = [...this.people.values()].filter(
      (p) => p.name.toLowerCase() === nm.toLowerCase() || p.name.toLowerCase().startsWith(`${nm.toLowerCase()} `),
    ).length;
    const person = {
      id: randomUUID().slice(0, 8),
      token: randomUUID(),
      sock,
      name: same ? `${nm} ${same + 1}` : nm,
      char:
        isLook(char) && !(auto && [...this.people.values()].some((p) => p.plays && p.char === char))
          ? char
          : this._freeChar(),
      team: 0,
      plays: false,
      device: pick(device, ['screen', 'pad'], 'screen'),
      awayAt: 0,
      joined: Date.now(),
    };
    this.people.set(person.id, person);
    if (host || !this.hostId) this.hostId = person.id;
    if (plays) {
      const err = this._enter(person, team);
      if (err) {
        this.people.delete(person.id);
        if (this.hostId === person.id) this.hostId = null;
        return { error: err };
      }
    }
    this._welcome(person);
    return { person };
  }
  _players() {
    return [...this.people.values()].filter((p) => p.plays);
  }
  _freeChar() {
    const used = new Set(this._players().map((p) => p.char));
    return CHARACTERS.find((c) => !used.has(c)) ?? CHARACTERS[randomInt(8)];
  }
  _enter(p, team) {
    const list = this._players();
    if (list.length >= MAX_PEOPLE) return 'full';
    const n = [0, 1].map((t) => list.filter((q) => q.team === t && q !== p).length);
    p.team = team === 0 || team === 1 ? (n[team] < MAX_PEOPLE / 2 ? team : 1 - team) : n[0] <= n[1] ? 0 : 1;
    p.plays = true;
    this.match?.addPlayer({ id: p.id, name: p.name, char: p.char, team: p.team });
    return null;
  }
  _welcome(p) {
    send(p.sock, {
      k: 'welcome',
      you: p.id,
      token: p.token,
      pin: this.pin,
      room: this.info(),
      match: this.match?.state() ?? null,
      result: this.result,
    });
    this.sync();
  }
  drop(p) {
    p.sock = null;
    p.awayAt = Date.now();
    p.input = null;
    if (this.stage === 'lobby' && p.id !== this.hostId) this.remove(p, 8000);
    else this.match?.setAway(p.id, true);
    this.sync();
  }
  remove(p, delay = 0) {
    if (delay) {
      p.removeAt = Date.now() + delay;
      return;
    }
    this.people.delete(p.id);
    if (p.plays) this.match?.removePlayer(p.id);
    if (p.id === this.hostId) this._newHost();
    this.sync();
  }
  _newHost() {
    const next = [...this.people.values()].filter((q) => q.sock).sort((a, b) => a.joined - b.joined)[0];
    this.hostId = next?.id ?? null;
  }

  // ------------------------------------------------------------- messages
  handle(p, m) {
    const host = p.id === this.hostId;
    switch (m.k) {
      case 'in':
        if (this.match && p.plays) this.match.input(p.id, +m.x, +m.z);
        break;
      case 'sw': {
        if (!this.match || !p.plays) break;
        const aim =
          m.a && Number.isFinite(m.a[0]) && Number.isFinite(m.a[1])
            ? { x: Math.max(-1, Math.min(1, m.a[0])), z: Math.max(-1, Math.min(1, m.a[1])) }
            : null;
        const power = Number.isFinite(m.p) ? Math.max(0, Math.min(1, m.p)) : 0.5;
        // t is the match time the player was looking at. Pads have no view of their own, so they send none.
        this.match.swing(
          p.id,
          { type: m.s, aim, power, motion: !!m.m },
          Number.isFinite(m.t) ? m.t : this.match.t - 0.05,
        );
        break;
      }
      case 'ping':
        send(p.sock, { k: 'pong', c: m.c, t: this.match?.t ?? 0 });
        break;
      case 'me': {
        if (this.stage === 'match' && (m.team !== undefined || m.char !== undefined)) break;
        if (m.name !== undefined) p.name = cleanName(m.name) || p.name;
        if (isLook(m.char)) p.char = m.char;
        if (
          (m.team === 0 || m.team === 1) &&
          this._players().filter((q) => q.team === m.team && q !== p).length < MAX_PEOPLE / 2
        )
          p.team = m.team;
        this.sync();
        break;
      }
      case 'device':
        p.device = pick(m.device, ['screen', 'pad'], p.device);
        this.sync();
        break;
      case 'assist': {
        const q = this.match?.players.get(p.id);
        p.assist = !!m.on;
        if (q) q.assist = p.assist;
        break;
      }
      case 'play':
        if (!p.plays) {
          if (isLook(m.char)) p.char = m.char;
          this._enter(p, m.team);
          this.sync();
        }
        break;
      case 'watch':
        if (p.plays && p.id === this.hostId && this.stage !== 'match') {
          p.plays = false;
          this.sync();
        }
        break;
      case 'cheer': {
        const now = Date.now();
        if (now - (p.cheerAt ?? 0) > 700) {
          p.cheerAt = now;
          this.cast({ k: 'cheer', id: p.id });
        }
        break;
      }
      case 'leave': {
        const s = p.sock;
        p.sock = null;
        if (s) s.person = null;
        this.remove(p);
        break;
      }
      // host only
      case 'cfg':
        if (host && this.stage !== 'match') {
          this.configure(m);
          this.sync();
        }
        break;
      case 'view':
        if (host) {
          this.view = pick(m.view, ['auto', '0', '1', 'split', 'tv'], 'auto');
          this.sync();
        }
        break;
      case 'start':
        if (host && this.stage !== 'match') this.start();
        break;
      case 'lobby':
        if (host) this.toLobby();
        break;
      case 'kick':
        if (host && m.id !== p.id) {
          const q = this.people.get(m.id);
          if (q) {
            const s = q.sock;
            if (s) {
              s.person = null;
              send(s, { k: 'kicked' });
              s.close(4002, 'kicked');
            }
            q.sock = null;
            this.remove(q);
          }
        }
        break;
      default:
    }
  }

  /** Takes over the settings that make sense and keeps the rest. */
  configure(m) {
    const c = this.cfg;
    if (!m || typeof m !== 'object') return;
    this.cfg = {
      doubles: typeof m.doubles === 'boolean' ? m.doubles : c.doubles,
      pace: pick(m.pace, Object.keys(PACES), c.pace),
      games: pick(m.games, [1, 2, 3], c.games),
      level: pick(m.level, ['easy', 'medium', 'hard'], c.level),
      venue: pick(m.venue, VENUE_IDS, c.venue),
    };
  }

  // ------------------------------------------------------------- match
  start() {
    this.result = null;
    this.match = new Match(this.cfg);
    for (const p of this._players()) {
      this.match.addPlayer({ id: p.id, name: p.name, char: p.char, team: p.team, assist: p.assist !== false });
      if (!p.sock) this.match.setAway(p.id, true);
    }
    this.match.start();
    this.match.flush();
    this.stage = 'match';
    this.acc = 0;
    this.sinceSnap = 0;
    this.sync();
    this.cast({ k: 'match', match: this.match.state() });
  }
  toLobby() {
    this.match = null;
    this.stage = 'lobby';
    this.result = null;
    for (const p of [...this.people.values()]) if (!p.sock) this.remove(p);
    this.sync();
  }
  abort() {
    this.match = null;
    this.stage = 'lobby';
    this.cast({ k: 'notice', text: 'The match hit a problem and was stopped. Start a new one from the lobby.' });
    this.sync();
  }

  update(dt) {
    const now = Date.now();
    const live = [...this.people.values()].some((p) => p.sock);
    if (live) this.emptyAt = 0;
    else if (!this.emptyAt) this.emptyAt = now;
    else if (now - this.emptyAt > EMPTY_TTL) {
      this.dead = true;
      return;
    }
    for (const p of [...this.people.values()]) {
      if (p.sock) {
        p.removeAt = 0;
        continue;
      }
      if (p.id === this.hostId && live && now - p.awayAt > HOST_TTL) {
        this._newHost();
        this.sync();
      }
      if ((p.removeAt && now > p.removeAt) || (live && now - p.awayAt > AWAY_TTL)) this.remove(p);
    }
    if (!this.match || this.stage !== 'match' || !live) return;
    this.acc += dt;
    while (this.acc >= TICK) {
      this.match.step(TICK);
      this.acc -= TICK;
      this.sinceSnap += TICK;
    }
    const ev = this.match.flush();
    const snap = this.sinceSnap >= SNAP - 1e-6;
    if (ev.length || snap) this.cast({ k: 's', ...this.match.snapshot(), ...(ev.length ? { ev } : {}) });
    if (snap) this.sinceSnap %= SNAP; // what is left counts towards the next one, so the rate stays even
    const over = ev.find((e) => e.e === 'over');
    if (over) {
      this.stage = 'podium';
      this.result = this.match.result();
      this.match = null;
      this.cast({ k: 'result', result: this.result });
      this.sync();
    }
  }

  // ------------------------------------------------------------- output
  info() {
    return {
      pin: this.pin,
      stage: this.stage,
      cfg: this.cfg,
      host: this.hostId,
      view: this.view,
      people: [...this.people.values()].map((p) => ({
        id: p.id,
        name: p.name,
        char: p.char,
        team: p.team,
        plays: p.plays,
        device: p.device,
        away: !p.sock,
      })),
    };
  }
  sync() {
    this.cast({ k: 'room', room: this.info() });
  }
  cast(m) {
    const s = JSON.stringify(m);
    for (const p of this.people.values()) send(p.sock, s);
  }
  closeAll() {
    for (const p of this.people.values()) p.sock?.close(4000, 'room closed');
  }
}

export function send(sock, m) {
  if (!sock || sock.readyState !== 1) return;
  // A stalled phone must not queue minutes of old snapshots.
  if (sock.bufferedAmount > 256 * 1024) {
    sock.terminate();
    return;
  }
  sock.send(typeof m === 'string' ? m : JSON.stringify(m));
}
