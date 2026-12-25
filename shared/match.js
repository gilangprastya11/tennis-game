// Authoritative tennis match. No DOM, no Node APIs: the server runs it for rooms
// and the browser runs it for the demo match behind the home screen.
import { CHARACTERS, CHAR_NAMES, LATE_NEWS, PACES, rng } from './rules.js';
import { COURT, inCourt, inServiceBox, sideOf } from './court.js';
import { shots } from './match-shots.js';
import { bots } from './match-bots.js';
import { moves } from './match-moves.js';
export { PACES, CHARACTERS, CHAR_NAMES, LEAD, TOSS_IDEAL } from './rules.js';

export class Match {
  constructor({
    doubles = true,
    pace = 'normal',
    games = 2,
    level = 'medium',
    seed = (Math.random() * 2 ** 32) >>> 0,
  } = {}) {
    this.cfg = { doubles, pace, games, level };
    this.k = PACES[pace];
    this.slots = doubles ? 2 : 1;
    this.rand = rng(seed);
    this.t = 0;
    this.players = new Map();
    this.court = [[], []];
    this.bench = [[], []];
    this.points = [0, 0];
    this.games = [0, 0];
    this.phase = 'idle';
    this.until = 0;
    this.ball = null;
    this.seq = 0;
    this.swingSeq = 0;
    this.fillers = 0;
    this.events = [];
    this.serving = null;
    this.second = false;
    this.rally = 0;
    this.longest = 0;
    this.winner = null;
  }

  // ------------------------------------------------------------- people
  addPlayer({ id, name, char, team, filler = false, bot = filler, assist = true }) {
    const p = {
      id,
      name,
      char,
      team,
      filler,
      bot,
      assist,
      gone: false,
      x: 0,
      z: sideOf(team) * 12,
      vx: 0,
      vz: 0,
      input: { x: 0, z: 0 },
      manualUntil: 0,
      plan: null,
      tc: 0,
      ai: null,
      swing: null,
      cool: 0,
      reactAt: 0,
      home: null,
      front: false,
      stats: { score: 0, winners: 0, aces: 0, perfect: 0, hits: 0, errors: 0, points: 0 },
    };
    this.players.set(id, p);
    if (this.phase === 'idle') (this.court[team].length < this.slots ? this.court : this.bench)[team].push(id);
    else this.bench[team].push(id); // promoted in _lineup()
    if (this.phase !== 'idle') this._emitLineup();
    return p;
  }

  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    p.gone = true;
    p.bot = true;
    if (this.bench[p.team].includes(id)) {
      this.bench[p.team] = this.bench[p.team].filter((q) => q !== id);
      this.players.delete(id);
      this._emitLineup();
    } else this._think(p);
  }

  /** A dropped player keeps their place; a bot plays for them until they return. */
  setAway(id, away) {
    const p = this.players.get(id);
    if (!p || p.gone || p.filler) return;
    p.bot = away;
    p.input = { x: 0, z: 0 };
    if (away) this._think(p);
    else p.ai = null;
    this._emitLineup();
  }

  _addFiller(team) {
    const used = new Set([...this.players.values()].map((p) => p.char));
    const free = CHARACTERS.filter((c) => !used.has(c));
    const char = free.length ? free[Math.floor(this.rand() * free.length)] : CHARACTERS[Math.floor(this.rand() * 8)];
    const id = `bot${++this.fillers}`;
    const p = {
      id,
      name: CHAR_NAMES[char],
      char,
      team,
      filler: true,
      bot: true,
      assist: true,
      gone: false,
      x: 0,
      z: sideOf(team) * 12,
      vx: 0,
      vz: 0,
      input: { x: 0, z: 0 },
      manualUntil: 0,
      plan: null,
      tc: 0,
      ai: null,
      swing: null,
      cool: 0,
      reactAt: 0,
      home: null,
      front: false,
      stats: { score: 0, winners: 0, aces: 0, perfect: 0, hits: 0, errors: 0, points: 0 },
    };
    this.players.set(id, p);
    return id;
  }

  /** Settles who is on court. Humans replace bots; the bench rotates in after each game. */
  _lineup(rotate) {
    for (const team of [0, 1]) {
      const old = this.court[team];
      let on = old.filter((id) => !this.players.get(id).gone);
      const bench = this.bench[team];
      const drop = (id) => {
        if (this.players.get(id)?.filler || this.players.get(id)?.gone) this.players.delete(id);
      };
      old.filter((id) => !on.includes(id)).forEach(drop);
      for (let i = 0; i < on.length && bench.length; i++) {
        if (this.players.get(on[i]).filler) {
          const out = on[i];
          on[i] = bench.shift();
          drop(out);
        }
      }
      while (on.length < this.slots && bench.length) on.push(bench.shift());
      if (rotate && bench.length) {
        const n = Math.min(bench.length, on.length);
        for (let i = 0; i < n; i++) {
          bench.push(on.shift());
          on.push(bench.shift());
        }
      }
      while (on.length < this.slots) on.push(this._addFiller(team));
      this.court[team] = on;
      for (const id of on)
        if (!old.includes(id)) {
          const p = this.players.get(id);
          p.x = 7.6 * (this.rand() < 0.5 ? -1 : 1);
          p.z = sideOf(team) * 5;
          p.vx = p.vz = 0;
        }
    }
    this._emitLineup();
  }

  onCourt() {
    return [...this.court[0], ...this.court[1]].map((id) => this.players.get(id));
  }
  mates(p) {
    return this.court[p.team].map((id) => this.players.get(id));
  }
  foes(p) {
    return this.court[1 - p.team].map((id) => this.players.get(id));
  }

  // ------------------------------------------------------------- flow
  start() {
    this._lineup(false);
    for (const team of [0, 1])
      this.court[team].forEach((id, i) => {
        const p = this.players.get(id);
        p.x = this.slots === 1 ? 0 : i ? 1.6 : -1.6;
        p.z = sideOf(team) * 5;
      });
    this._setPhase('intro', 2.6);
  }
  _setPhase(phase, dur = Infinity) {
    this.phase = phase;
    this.since = this.t;
    this.until = this.t + dur;
    this._emit('phase', { phase, serving: this.serving, second: this.second });
  }
  _emit(e, d = {}) {
    this.events.push({ e, t: this.t, ...d });
  }
  _emitLineup() {
    this._emit('lineup', this.lineup());
  }
  flush() {
    const e = this.events;
    this.events = [];
    return e;
  }

  _setupPoint() {
    const total = this.games[0] + this.games[1];
    const team = total % 2,
      s = sideOf(team);
    const server = this.court[team][Math.floor(total / 2) % this.slots];
    const even = (this.points[0] + this.points[1]) % 2 === 0;
    const right = even ? 1 : -1;
    const sx = s * right * (this.cfg.doubles ? 1.9 : 1.0);
    this.boxX = -Math.sign(sx);
    this.serving = server;
    this.charge = 0.5;
    this.tossAsked = false;
    const receiver = this.court[1 - team][this.slots === 1 ? 0 : even ? 0 : 1];
    this.receiver = receiver;
    for (const p of this.onCourt()) {
      p.plan = p.ai = null;
      p.tc = 0;
      p.swing = null;
      p.cool = 0;
      const ps = sideOf(p.team);
      if (p.id === server) {
        p.home = { x: sx, z: s * (COURT.halfLength + 0.45) };
        p.front = false;
      } else if (p.team === team) {
        p.home = { x: this.boxX * 2.7, z: s * 3.7 };
        p.front = true;
      } else if (p.id === receiver) {
        p.home = { x: this.boxX * (this.cfg.doubles ? 3.5 : 2.9), z: ps * (COURT.halfLength + 0.7) };
        p.front = false;
      } else {
        p.home = { x: -this.boxX * 2.6, z: ps * 5.6 };
        p.front = true;
      }
    }
    this.ball = null;
    this.rally = 0;
    this._emit('ball', { segs: null });
    this._setPhase('serve');
    const sv = this.players.get(server);
    this.tossAt = this.t + (sv.bot ? 1.35 + this.rand() * 0.5 : 10);
  }

  step(dt) {
    this.t += dt;
    if (this.phase === 'idle' || this.phase === 'over') return;
    if (this.phase === 'intro' && this.t >= this.until) this._setupPoint();
    else if (this.phase === 'serve') this._maybeToss();
    else if (this.phase === 'toss') this._tossStep();
    else if (this.phase === 'fault' && this.t >= this.until) {
      this.second = true;
      this._setupPoint();
    } else if (this.phase === 'point' && this.t >= this.until) {
      if (this.winner !== null) {
        this._setPhase('over');
        this._emit('over', this.result());
        return;
      }
      this._lineup(this.gameJustEnded);
      this.gameJustEnded = false;
      this._setupPoint();
    }
    const people = this.onCourt();
    for (const p of people) this._ai(p);
    for (const p of people) this._move(p, dt);
    for (const p of people) if (p.swing && !p.swing.done && this.t >= p.swing.tHit) this._contact(p);
    if (this.phase === 'rally') this._ballEvents();
  }

  // ------------------------------------------------------------- rally rulings
  _ballEvents() {
    const team = this.ball.team,
      by = this.players.get(this.ball.by),
      serve = this.ball.type === 'serve';
    if (this.t >= this.netAt) return serve ? this._fault('net') : this._endPoint(1 - team, 'net', by);
    const b = this.bounceList[this.bounceIdx];
    if (!b) return;
    // Remote swings are judged slightly in the past, so wait a moment before calling a second bounce.
    const person = this.court[1 - team].some((id) => !this.players.get(id).bot),
      grace = this.bounceIdx === 1 ? (person ? LATE_NEWS : 0.14) : 0;
    if (this.t < b.t + grace) return;
    if (this.bounceIdx === 0) {
      const ok = serve ? inServiceBox(b.x, b.z, 1 - team, this.boxX) : inCourt(b.x, b.z, 1 - team, this.cfg.doubles);
      this.bounceIdx = 1;
      if (!ok) return serve ? this._fault('out') : this._endPoint(1 - team, 'out', by);
    } else {
      if (
        this.court[1 - team].some((id) => {
          const sw = this.players.get(id).swing;
          return sw && !sw.done;
        })
      )
        return;
      this._endPoint(team, serve ? 'ace' : 'winner', by);
    }
  }

  _fault(why) {
    if (this.second) return this._endPoint(1 - this.ball.team, 'double fault', this.players.get(this.ball.by));
    this._emit('fault', { why });
    for (const p of this.onCourt()) {
      p.plan = p.ai = null;
      p.tc = 0;
    }
    this._setPhase('fault', 1.3);
  }

  _endPoint(team, reason, by) {
    this.longest = Math.max(this.longest, this.rally);
    const good = reason === 'ace' || reason === 'winner';
    if (good) {
      by.stats.score += reason === 'ace' ? 80 : 50;
      by.stats[reason === 'ace' ? 'aces' : 'winners']++;
    } else by.stats.errors++;
    for (const id of this.court[team]) {
      const st = this.players.get(id).stats;
      st.score += 100;
      st.points++;
    }
    const P = this.points,
      G = this.games;
    P[team]++;
    let game = false;
    if (P[team] >= 4 && P[team] - P[1 - team] >= 2) {
      game = true;
      G[team]++;
      P[0] = P[1] = 0;
      if (G[team] >= this.cfg.games) this.winner = team;
    }
    for (const p of this.onCourt()) {
      p.plan = p.ai = null;
      p.tc = 0;
      if (p.swing && !p.swing.done) p.swing.done = true;
    }
    this.gameJustEnded = game;
    this.second = false;
    this._emit('point', {
      team,
      reason,
      by: by.id,
      rally: this.rally,
      game,
      match: this.winner !== null,
      score: this.score(),
    });
    this._setPhase('point', this.winner !== null ? 3.4 : game ? 3.4 : 2.5);
  }

  score() {
    const [a, b] = this.points;
    const lab = (x, y) => (x >= 3 && y >= 3 ? (x > y ? 'AD' : '40') : ['0', '15', '30', '40'][x]);
    return { points: [lab(a, b), lab(b, a)], games: [...this.games], deuce: a >= 3 && a === b };
  }
  /** Long rallies heat up: the ball gets faster and timing stricter, so every point ends. */
  _heat() {
    return Math.max(0, this.rally - 4);
  }
  _gauss() {
    return Math.sqrt(-2 * Math.log(1 - this.rand())) * Math.cos(2 * Math.PI * this.rand());
  }

  // ------------------------------------------------------------- what the network sees
  lineup() {
    return {
      court: this.court.map((t) => [...t]),
      bench: this.bench.map((t) => [...t]),
      people: [...this.players.values()].map((p) => ({
        id: p.id,
        name: p.name,
        char: p.char,
        team: p.team,
        bot: p.bot,
        filler: p.filler,
      })),
    };
  }
  snapshot() {
    const r = (v) => Math.round(v * 1000) / 1000;
    return { t: r(this.t), p: this.onCourt().map((p) => [p.id, r(p.x), r(p.z), r(p.vx), r(p.vz), p.tc ? r(p.tc) : 0]) };
  }
  state() {
    return {
      cfg: this.cfg,
      k: this.k,
      t: this.t,
      phase: this.phase,
      serving: this.serving,
      second: this.second,
      score: this.score(),
      lineup: this.lineup(),
      snap: this.snapshot(),
      ball: this.ball
        ? {
            segs: this.ball.segs,
            type: this.ball.type,
            by: this.ball.by,
            team: this.ball.team,
            q: this.ball.q,
            heavy: this.ball.heavy,
            land: this.ball.type === 'toss' || this.netAt < Infinity ? null : (this.bounceList[0] ?? null),
          }
        : null,
    };
  }
  result() {
    return {
      winner: this.winner,
      games: [...this.games],
      longest: this.longest,
      table: [...this.players.values()]
        .filter((p) => !p.gone)
        .map((p) => ({ id: p.id, name: p.name, char: p.char, team: p.team, filler: p.filler, ...p.stats }))
        .sort((a, b) => b.score - a.score),
    };
  }
}
Object.assign(Match.prototype, shots, bots, moves);
