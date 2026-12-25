// One effect for each thing that happens on court. Change how a hit, a step or a bounce looks here.
import { COURT } from '../../../shared/court.js';
import { GLOW, RING, clamp, spread } from './pool.js';

/** Part of Effects, which is put together in effects.js. */
export const moments = {
  /** A foot comes down. v: how fast the player is moving. */
  step(x, z, vx, vz) {
    const sp = Math.hypot(vx, vz),
      { cols, g, bits } = this._ground(x, z),
      run = clamp((sp - 0.9) / 3.2, 0, 1),
      k = run * (0.45 + 0.55 * g.dust);
    if (k <= 0.03) return;
    this.smoke(x - vx * 0.02, 0.06, z - vz * 0.02, {
      n: 1.5 + 3 * k,
      col: cols[1],
      a: 0.26 + 0.4 * k,
      size: 0.13 + 0.12 * k,
      grow: 2.9,
      v: [-vx * 0.12, 0.4 + 0.45 * k, -vz * 0.12],
      sp: 0.5,
      life: 0.6 + 0.4 * k,
    });
    if (k > 0.3)
      this.grit(x, 0.05, z, {
        n: 1 + 4 * k * g.grit,
        cols: bits,
        sp: 0.7,
        up: 1.3,
        dir: [-vx * 0.28, 0, -vz * 0.28],
        size: 0.014,
        life: 0.35,
      });
  },
  /** Shoes slide: a hard stop or a sharp turn. dir is where the body was going. */
  skid(x, z, dx, dz, k = 1) {
    const { cols, g, bits } = this._ground(x, z),
      yaw = Math.atan2(dx, dz);
    this.smoke(x + dx * 0.16, 0.06, z + dz * 0.16, {
      n: 8 * (0.45 + g.dust * 0.55),
      col: cols[1],
      a: 0.34 + 0.26 * g.dust,
      size: 0.17,
      grow: 2.7,
      v: [dx * 1.7 * k, 0.75, dz * 1.7 * k],
      sp: 0.7,
      life: 0.8,
      wait: 0.12,
    });
    this.grit(x + dx * 0.2, 0.05, z + dz * 0.2, {
      n: 4 + 10 * g.grit,
      cols: bits,
      sp: 0.8,
      up: 1.7,
      dir: [dx * 2.6, 0, dz * 2.6],
      size: 0.016,
      life: 0.45,
    });
    this.mark(x + dx * 0.12, z + dz * 0.12, {
      long: 0.34 + 0.22 * k,
      wide: 0.06,
      rot: yaw,
      col: g.mark,
      a: g.markA,
      life: 9,
      kind: 2.5,
    });
  },
  /** Both feet land after a jump. */
  land(x, z, k = 1) {
    const { cols, g, bits } = this._ground(x, z),
      n = Math.round(9 * this.k),
      m = 0.45 + 0.55 * g.dust;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + spread(0.2),
        c = Math.cos(a),
        s = Math.sin(a);
      this.smoke(x + c * 0.18, 0.05, z + s * 0.18, {
        n: 1 / this.k,
        col: cols[1],
        a: 0.42 * m,
        size: 0.15 * k,
        grow: 2.4,
        v: [c * 1.9 * k, 0.4, s * 1.9 * k],
        sp: 0.2,
        life: 0.6,
        drag: 4.5,
      });
    }
    this.ring(x, z, { size: 0.9 * k, col: cols[1], a: 0.4 * m, life: 0.35 });
    this.grit(x, 0.05, z, { n: 7 * g.grit + 2, cols: bits, sp: 1.8 * k, up: 1.5, size: 0.015, life: 0.4 });
  },
  /** The ball meets the court. k: how hard, 0 to 1. line: it caught the chalk. */
  bounce(q, v, k, first) {
    const { cols, g, bits } = this._ground(q.x, q.z),
      m = 0.4 + 0.6 * g.dust,
      flat = Math.hypot(v.vx, v.vz) || 1,
      dx = v.vx / flat,
      dz = v.vz / flat,
      line = first && onLine(q.x, q.z),
      col = line ? '#ffffff' : cols[1];
    this.ring(q.x, q.z, { size: 0.32 + 0.75 * k, col, a: 0.28 + 0.4 * k, life: 0.26 + 0.16 * k });
    this.smoke(q.x, 0.05, q.z, {
      n: 2 + 6 * k + (line ? 5 : 0),
      col,
      a: (0.24 + 0.34 * k) * (line ? 1.25 : m + 0.1),
      size: 0.09 + 0.11 * k,
      grow: 2.6,
      v: [dx * 0.9 * k, 0.55 + 0.5 * k, dz * 0.9 * k],
      sp: 0.5 + 0.9 * k,
      life: 0.45 + 0.35 * k,
    });
    this.grit(q.x, 0.05, q.z, {
      n: 3 + 9 * k * (0.4 + g.grit),
      cols: line ? ['#ffffff', '#f3f6ef'] : bits,
      sp: 0.8 + 1.4 * k,
      up: 1.4 + 1.6 * k,
      dir: [dx * 2 * k, 0, dz * 2 * k],
      size: 0.017,
      life: 0.45,
    });
    if (first || k > 0.4)
      this.mark(q.x, q.z, {
        long: 0.1 + 0.1 * k,
        wide: 0.07,
        rot: Math.atan2(dx, dz),
        col: g.mark,
        a: g.markA * (0.6 + 0.6 * k),
        life: 8,
      });
    return line;
  },
  /** Strings meet the ball. dir: unit direction the ball leaves in. */
  hit(p, dir, q, type, col) {
    const big = q === 'perfect',
      hard = type === 'smash' || type === 'serve',
      k = big ? 1 : q === 'good' ? 0.7 : q === 'ok' ? 0.5 : 0.3,
      power = type === 'drop' || type === 'lob' ? 0.55 : hard ? 1.25 : 1;
    this.flash(p, big ? '#ffe45c' : '#fff7d8', (0.3 + 0.55 * k) * power, 0.17 + 0.07 * k, GLOW);
    if (q !== 'poor') this.flash(p, big ? '#fff3a8' : '#ffffff', (0.26 + 0.5 * k) * power, 0.2 + 0.08 * k, RING);
    if (big && hard) this.flash(p, col, 1.15, 0.34, RING);
    const s = 4 + 7 * k * power;
    this.grit(p.x, p.y, p.z, {
      n: 4 + 14 * k,
      cols: big ? ['#ffe45c', '#ffffff', col] : ['#ffffff', col],
      sp: 2.2 + 1.6 * k,
      up: 0.5,
      dir: [dir.x * s, dir.y * s, dir.z * s],
      cone: 0.9,
      size: 0.016 + 0.01 * k,
      stretch: 0.022,
      life: 0.24 + 0.1 * k,
      g: 4,
    });
    this.grit(p.x, p.y, p.z, {
      n: 3 + 4 * k,
      cols: ['#e6ff3a', '#f4ffa0'],
      sp: 0.7,
      up: 0.5,
      size: 0.011,
      stretch: 0.002,
      life: 0.7,
      g: 1.4,
      a: 0.9,
    }); // felt off the ball
    if (hard || big)
      this.smoke(p.x, p.y, p.z, {
        n: hard ? 5 : 3,
        col: '#ffffff',
        a: 0.26,
        size: 0.13,
        grow: 2.4,
        v: [dir.x * 1.6, dir.y * 1.6, dir.z * 1.6],
        sp: 0.8,
        life: 0.36,
      });
  },
  /** A fast ball pulls a little air along. */
  wake(p, col) {
    this.smoke(p.x, p.y, p.z, { n: 1, col, a: 0.13, size: 0.08, grow: 2.2, v: [0, 0.1, 0], sp: 0.1, life: 0.3 });
  },
  net(p, side) {
    this.smoke(p.x, p.y, p.z, {
      n: 6,
      col: '#f4f6ee',
      a: 0.34,
      size: 0.13,
      grow: 2.3,
      v: [0, 0.3, side * 0.8],
      sp: 0.6,
      life: 0.55,
    });
    this.flash(p, '#ffffff', 0.5, 0.2, RING);
    this.grit(p.x, p.y, p.z, {
      n: 10,
      cols: ['#ffffff', '#e6ff3a', '#dfe5da'],
      sp: 1.4,
      up: 1.1,
      dir: [0, 0, side * 1.2],
      size: 0.013,
      life: 0.6,
      g: 5,
    });
  },
  /** Paper and sparks shot into the air beside the court. */
  cannon(x, z, cols) {
    const d = -Math.sign(x) * 2.2;
    this.smoke(x, 0.5, z, {
      n: 8,
      col: '#ffffff',
      a: 0.4,
      size: 0.24,
      grow: 2.6,
      v: [d * 0.6, 2.4, 0],
      sp: 0.7,
      life: 0.9,
    });
    this.flash({ x, y: 0.8, z }, '#ffe9a0', 1.1, 0.22, GLOW);
    this.grit(x, 0.6, z, { n: 26, cols, sp: 1.6, up: 9, dir: [d, 0, 0], size: 0.026, stretch: 0.014, life: 1.1, g: 8 });
  },
};

/** Did a ball landing here touch paint? */
export function onLine(x, z) {
  const X = Math.abs(x),
    Z = Math.abs(z),
    t = 0.1,
    len = Z <= COURT.halfLength + t;
  return (
    (len && (Math.abs(X - COURT.halfWidthSingles) < t || Math.abs(X - COURT.halfWidthDoubles) < t)) ||
    (X <= COURT.halfWidthDoubles + t && Math.abs(Z - COURT.halfLength) < t) ||
    (X <= COURT.halfWidthSingles + t && Math.abs(Z - COURT.service) < t) ||
    (X < t && Z < COURT.service)
  );
}
