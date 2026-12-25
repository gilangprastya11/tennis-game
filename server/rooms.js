// Every room on this server, by PIN.
import { randomInt } from 'node:crypto';
import { Room } from '../shared/room.js';
export { cleanName, send } from '../shared/room.js';

const MAX_ROOMS = 400;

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
