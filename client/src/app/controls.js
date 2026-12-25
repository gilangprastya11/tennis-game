// Keyboard, gamepad, touch and motion. Everything ends up as:
//   move(x, y)  -1..1 in screen space (right, down)
//   swing({ type, aim: [x, y] | null, power, motion, at })  aim in screen space
const KEYS = {
  ArrowLeft: 'l',
  KeyA: 'l',
  ArrowRight: 'r',
  KeyD: 'r',
  ArrowUp: 'u',
  KeyW: 'u',
  ArrowDown: 'd',
  KeyS: 'd',
};

const SHOTS = {
  Space: 'drive',
  KeyJ: 'drive',
  Enter: 'drive',
  KeyK: 'slice',
  KeyL: 'lob',
  KeyI: 'drop',
  Semicolon: 'drop',
};

export const buzz = (p) => {
  try {
    navigator.vibrate?.(p);
  } catch {
    /* not supported */
  }
};

export class Controls {
  /** serve: { ready(), start(), letGo(), cancel() }, used when a press should fill the power bar instead of swinging */
  constructor({ move, swing, cheer, active, serve }) {
    this.cb = { move, swing, cheer, active, serve };
    this.holding = null;
    this.held = {};
    this.stick = { x: 0, y: 0 };
    this.pad = { x: 0, y: 0 };
    this.sent = '0,0';
    this.armed = null;
    this.btn = {};
    // a button clicked with the mouse must not keep the keyboard, or Space would press it again instead of swinging
    addEventListener('click', (e) => {
      if (e.detail && active()) e.target.closest?.('button')?.blur();
    });
    addEventListener('keydown', (e) => {
      if (!active() || e.target.closest?.('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
      // someone who reached a button with Tab wants to press it, not swing
      if ((e.code === 'Enter' || e.code === 'Space') && e.target.closest?.('button:focus-visible')) return;
      if (KEYS[e.code]) {
        this.held[KEYS[e.code]] = true;
        this._move();
        e.preventDefault();
      } else if (SHOTS[e.code]) {
        e.preventDefault();
        if (!this._hold(e.code) && !e.repeat) this.fire(SHOTS[e.code]);
      } else if (e.code === 'KeyC' && !e.repeat) cheer();
    });
    addEventListener('keyup', (e) => {
      this._letGo(e.code);
      if (KEYS[e.code]) {
        this.held[KEYS[e.code]] = false;
        this._move();
      }
    });
    addEventListener('blur', () => this.release());
    document.addEventListener('visibilitychange', () => document.hidden && this.release());
  }
  /** Returns true when this press belongs to a serve. */
  _hold(key) {
    if (this.holding !== null) return true;
    if (!this.cb.serve?.ready()) return false;
    this.holding = key;
    this.cb.serve.start();
    return true;
  }
  _letGo(key) {
    if (this.holding !== key) return false;
    this.holding = null;
    this.cb.serve.letGo();
    return true;
  }
  release() {
    this.holding = null;
    this.cb.serve?.cancel();
    this.held = {};
    this.stick = { x: 0, y: 0 };
    this.pad = { x: 0, y: 0 };
    this._move();
  }
  get dir() {
    const h = this.held;
    let x = (h.r ? 1 : 0) - (h.l ? 1 : 0) + this.stick.x + this.pad.x,
      y = (h.d ? 1 : 0) - (h.u ? 1 : 0) + this.stick.y + this.pad.y;
    const m = Math.hypot(x, y);
    if (m > 1) {
      x /= m;
      y /= m;
    }
    return [x, y];
  }
  _move() {
    const [x, y] = this.dir,
      k = `${x.toFixed(2)},${y.toFixed(2)}`;
    if (k !== this.sent) {
      this.sent = k;
      this.cb.move(x, y);
    }
  }
  fire(type, o = {}) {
    const t = this.armed ?? type;
    if (this.armed) this.arm(null);
    this.cb.swing({ type: t, aim: this.dir, power: 0.5, ...o });
  }
  arm(t) {
    this.armed = t;
    this.onArm?.(t);
  }
  /** Call every frame. */
  poll() {
    const g = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected && p.buttons.length >= 4);
    if (!g || !this.cb.active()) return;
    const dz = (v) => (Math.abs(v) < 0.22 ? 0 : v),
      b = (i) => g.buttons[i]?.pressed;
    this.pad = {
      x: dz(g.axes[0] ?? 0) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0),
      y: dz(g.axes[1] ?? 0) + (b(13) ? 1 : 0) - (b(12) ? 1 : 0),
    };
    this._move();
    for (const [i, t] of [
      [0, 'drive'],
      [1, 'slice'],
      [3, 'lob'],
      [2, 'drop'],
    ]) {
      if (b(i) && !this.btn[i] && !this._hold(`pad${i}`)) this.fire(t);
      if (!b(i)) this._letGo(`pad${i}`);
      this.btn[i] = b(i);
    }
  }

  /** Left thumb steers, right thumb taps or flicks. Flick direction is where the ball goes. */
  touch(moveEl, swingEl, knob) {
    let sid = null,
      sx = 0,
      sy = 0;
    const R = 52;
    moveEl.addEventListener('pointerdown', (e) => {
      if (sid !== null) return;
      sid = e.pointerId;
      moveEl.setPointerCapture(sid);
      sx = e.clientX;
      sy = e.clientY;
      const r = moveEl.getBoundingClientRect();
      knob.style.left = `${sx - r.left}px`;
      knob.style.top = `${sy - r.top}px`;
      knob.classList.add('on');
      e.preventDefault();
    });
    moveEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== sid) return;
      let x = (e.clientX - sx) / R,
        y = (e.clientY - sy) / R;
      const m = Math.hypot(x, y);
      if (m > 1) {
        x /= m;
        y /= m;
      }
      this.stick = { x, y };
      knob.firstElementChild.style.transform = `translate(${x * 34}px, ${y * 34}px)`;
      this._move();
    });
    const end = (e) => {
      if (e.pointerId !== sid) return;
      sid = null;
      this.stick = { x: 0, y: 0 };
      knob.classList.remove('on');
      knob.firstElementChild.style.transform = '';
      this._move();
    };
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) moveEl.addEventListener(n, end);
    let f = null;
    swingEl.addEventListener('pointerdown', (e) => {
      swingEl.setPointerCapture(e.pointerId);
      e.preventDefault();
      if (this._hold(`touch${e.pointerId}`)) return;
      f = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
    });
    swingEl.addEventListener('pointermove', (e) => {
      if (!f || e.pointerId !== f.id) return;
      const dx = e.clientX - f.x,
        dy = e.clientY - f.y,
        d = Math.hypot(dx, dy);
      if (d < 34) return;
      const ms = Math.max(16, performance.now() - f.t),
        speed = d / ms;
      const down = dy > Math.abs(dx) * 1.1;
      this._mark(swingEl, f, dx, dy);
      f = null;
      buzz(18);
      this.fire(down ? 'drop' : 'drive', {
        aim: [Math.max(-1, Math.min(1, (dx / d) * 1.35)), down ? 0 : dy / d],
        power: Math.min(1, speed / 2.2),
        at: ms < 160 ? ms : 0,
      });
    });
    const up = (e) => {
      if (this._letGo(`touch${e.pointerId}`)) return;
      if (!f || e.pointerId !== f.id) return;
      const ms = performance.now() - f.t;
      f = null;
      buzz(18);
      this.fire('drive', { at: Math.min(ms, 160) });
    };
    swingEl.addEventListener('pointerup', up);
    swingEl.addEventListener('pointercancel', (e) => {
      f = null;
      if (this.holding === `touch${e.pointerId}`) this.release();
    });
  }
  _mark(el, f, dx, dy) {
    const r = el.getBoundingClientRect(),
      m = document.createElement('i');
    m.className = 'flick';
    m.style.left = `${f.x - r.left}px`;
    m.style.top = `${f.y - r.top}px`;
    m.style.rotate = `${Math.atan2(dy, dx)}rad`;
    el.append(m);
    setTimeout(() => m.remove(), 350);
  }

  static get motionPossible() {
    return typeof DeviceMotionEvent !== 'undefined' && isSecureContext && matchMedia('(pointer: coarse)').matches;
  }
  /** Must be called from a tap. Resolves to 'on', 'denied' or 'silent' (no sensor data arrived). */
  async motion(enable) {
    if (this.mo) {
      removeEventListener('devicemotion', this.mo);
      this.mo = null;
    }
    if (!enable) return 'off';
    if (typeof DeviceMotionEvent.requestPermission === 'function') {
      try {
        if ((await DeviceMotionEvent.requestPermission()) !== 'granted') return 'denied';
      } catch {
        return 'denied';
      }
    }
    let rest = 0,
      last = 0,
      heard = false,
      g = [0, 0, 0],
      peak = 0,
      pend = 0;
    this.mo = (e) => {
      let a = e.acceleration;
      const q = e.accelerationIncludingGravity;
      if ((!a || a.x === null) && q && q.x !== null) {
        g = [0.9 * g[0] + 0.1 * q.x, 0.9 * g[1] + 0.1 * q.y, 0.9 * g[2] + 0.1 * q.z];
        a = { x: q.x - g[0], y: q.y - g[1], z: q.z - g[2] };
      }
      if (!a || a.x === null) return;
      heard = true;
      const w = e.rotationRate,
        spin = w && w.alpha !== null ? Math.hypot(w.alpha, w.beta, w.gamma) : 0,
        m = Math.hypot(a.x, a.y, a.z) + spin * 0.012,
        now = performance.now();
      if (pend) {
        peak = Math.max(peak, m);
        if (now - pend > 45) {
          const p = Math.min(1, Math.max(0, (peak - 15) / 30));
          pend = 0;
          last = now;
          buzz(25);
          this.fire('drive', { aim: null, motion: true, power: p, at: 45 });
        }
        return;
      }
      if (m < 9) rest = now;
      if (m > 17 && now - last > 420 && rest > last) {
        pend = now;
        peak = m;
      }
    };
    addEventListener('devicemotion', this.mo);
    await new Promise((r) => setTimeout(r, 700));
    if (!heard) {
      this.motion(false);
      return 'silent';
    }
    return 'on';
  }
}
