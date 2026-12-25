// Moves your own player the moment you press, instead of after the trip to the server and back.
const ACCEL = 40; // the same as in shared/match-moves.js

/**
 * The server's picture of you is `lag` seconds old. This remembers the steps you took in that time,
 * so the screen can add them on top. Each step drops out just as the server's picture starts to include it.
 */
export class Predictor {
  constructor() {
    this.reset();
  }
  reset() {
    this.steps = [];
    this.vx = this.vz = 0;
    this.x = this.z = 0;
    this.now = 0;
  }
  /** input: where you steer, -1 to 1 each way. speed: how fast that moves you, 0 while the game moves you itself. */
  update(dt, input, lag, speed) {
    this.now += dt;
    const steer = speed > 0 && Math.hypot(input.x, input.z) > 0.18;
    const ax = (steer ? input.x * speed : 0) - this.vx,
      az = (steer ? input.z * speed : 0) - this.vz,
      a = Math.hypot(ax, az),
      f = a > ACCEL * dt ? (ACCEL * dt) / a : 1;
    this.vx = speed > 0 ? this.vx + ax * f : 0;
    this.vz = speed > 0 ? this.vz + az * f : 0;
    if (this.vx || this.vz) this.steps.push({ t: this.now, x: this.vx * dt, z: this.vz * dt });
    while (this.steps.length && this.now - this.steps[0].t >= lag) this.steps.shift();
    this.x = this.z = 0;
    for (const s of this.steps) {
      this.x += s.x;
      this.z += s.z;
    }
  }
}
