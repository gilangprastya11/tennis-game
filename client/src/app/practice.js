// A match against bots that runs on this device alone. It answers like the server does, but without a trip there.
import { Room } from '../../../shared/room.js';

export class Practice {
  /** on(message) gets the same messages the server would send. o: { name, char, cfg } */
  constructor(on, o) {
    this.room = new Room('');
    this.room.configure(o.cfg);
    this.sock = {
      readyState: 1,
      bufferedAmount: 0,
      send: (text) => queueMicrotask(() => this.sock.readyState === 1 && on(JSON.parse(text))),
      close() {},
      terminate() {},
    };
    this.person = this.room.join(this.sock, { name: o.name, char: o.char, host: true }).person;
    this.handle({ k: 'start' });
    this.last = performance.now();
    this.timer = setInterval(() => this._tick(), 8);
  }
  handle(m) {
    if (this.sock.readyState === 1) this.room.handle(this.person, m);
  }
  _tick() {
    const now = performance.now(),
      dt = Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    if (document.hidden) return; // wait for the player to come back
    try {
      this.room.update(dt);
    } catch (e) {
      console.error(e);
      this.room.abort();
    }
  }
  stop() {
    this.sock.readyState = 3;
    clearInterval(this.timer);
  }
}
