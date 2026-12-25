import { Practice } from './practice.js';

// One socket, automatic reconnection, and a memory of your seat in the room.
const seat = {
  get: () => {
    try {
      return JSON.parse(sessionStorage.getItem('seat'));
    } catch {
      return null;
    }
  },
  set: (v) => (v ? sessionStorage.setItem('seat', JSON.stringify(v)) : sessionStorage.removeItem('seat')),
};

export class Net {
  constructor(on) {
    this.on = on;
    this.ws = null;
    this.rtt = 0.04;
    this.pongs = 0;
    this.want = null;
    this.tries = 0;
    setInterval(() => this._ping(), 2000);
    addEventListener('online', () => this.want && !this.open && this._dial());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.want && !this.open) this._dial();
    });
  }
  get open() {
    return this.ws?.readyState === 1;
  }
  static seat = seat;
  /** first: the message that gets us into a room. Repeated with the seat token after a drop. */
  enter(first) {
    this._endPractice();
    this.want = first;
    this.tries = 0;
    this._dial();
  }
  /** A match against bots, played on this device alone: no room on the server and no delay. */
  practise(o) {
    this.leave();
    this.rtt = 0;
    this.practice = new Practice((m) => this.on(m), o);
  }
  _endPractice() {
    this.practice?.stop();
    this.practice = null;
  }
  leave() {
    this._endPractice();
    this.send({ k: 'leave' });
    this.want = null;
    seat.set(null);
    clearTimeout(this.timer);
    const w = this.ws;
    this.ws = null;
    w?.close();
  }
  send(m) {
    if (this.practice) return this.practice.handle(m);
    if (this.open) this.ws.send(JSON.stringify(m));
  }
  _ping() {
    this.send({ k: 'ping', c: performance.now() });
  }
  _dial() {
    clearTimeout(this.timer);
    if (this.ws && this.ws.readyState < 2) {
      const w = this.ws;
      this.ws = null;
      w.close();
    }
    const ws = (this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`));
    ws.onopen = () => ws.send(JSON.stringify(this.want));
    ws.onmessage = (e) => {
      if (ws !== this.ws) return;
      const m = JSON.parse(e.data);
      if (m.k === 'pong') {
        const trip = (performance.now() - m.c) / 1000;
        this.rtt = this.pongs++ ? this.rtt + (trip - this.rtt) * 0.3 : trip; // trust the first one at once
        return;
      }
      if (m.k === 'welcome') {
        this.tries = 0;
        this.pongs = 0;
        this._ping();
        seat.set({ pin: m.pin, token: m.token });
        this.want = { ...this.want, k: 'join', pin: m.pin, token: m.token };
      }
      if (m.k === 'error' || m.k === 'kicked' || m.k === 'replaced') {
        this.want = null;
        if (m.k !== 'replaced') seat.set(null);
      }
      this.on(m);
    };
    ws.onclose = () => {
      if (ws !== this.ws || !this.want) return;
      this.on({ k: 'offline' });
      this.timer = setTimeout(() => this._dial(), Math.min(4000, 400 * 1.6 ** this.tries++));
    };
  }
}
