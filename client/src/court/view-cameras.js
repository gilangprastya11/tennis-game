// Cameras, and where the listener is.
import { setEar } from '../sound/audio.js';
import { setCalm } from '../sound/places.js';
import { _v, _w, clamp, damp, sm } from './helpers.js';

/** Part of View, which is put together in view.js. */
export const cameras = {
  /** Ears are at the camera, or in the middle when two are shown. */
  _listen() {
    const c = this.cams[0];
    if (this.split) setEar({ x: 0, y: 12, z: 14 }, 0, 0);
    else {
      const m = c.matrixWorld.elements;
      setEar(c.position, m[0], m[2]);
    }
    setCalm(this.mode !== 'match');
  },
  _cameras(dt, ball) {
    const W = this.world.w,
      H = this.world.h,
      wide = W >= H,
      n = this.split ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const c = this.cams[i],
        u = c.userData,
        w = n === 2 && wide ? W / 2 : W,
        h = n === 2 && !wide ? H / 2 : H,
        asp = w / h,
        L = _w;
      let fov = 40,
        k = 3.2;
      const P = _v;
      if (this.mode === 'home') {
        const a = this.now * 0.045 + 0.55;
        P.set(Math.sin(a) * 6.5, 5.4 + Math.sin(a * 1.7) * 0.8, 19.5 + Math.cos(a) * 1.2);
        L.set(Math.sin(a) * 1.2, 0.2, asp > 1 ? 1.5 : 0);
        fov = asp > 1 ? 42 : 60;
        k = 1.2;
      } else if (this.mode === 'lobby' || this.mode === 'podium') {
        const half = this.lobbyWidth ?? 3;
        const pod = this.mode === 'podium';
        fov = 32;
        const usable = pod && asp > 1.1 ? 0.52 : 0.92;
        const dist = Math.max(pod ? 8.5 : 9.2, half / (Math.tan((fov * Math.PI) / 360) * asp * usable));
        P.set(pod && asp > 1.1 ? dist * 0.155 * asp : 0, pod ? 2.9 : 2.5 + dist * 0.05, 3 + dist);
        L.set(P.x, pod ? 1.55 : asp > 1 ? 1.38 + (dist - 9.2) * 0.03 : 1.5 + dist * 0.13, 3);
        k = 3;
        if (!pod && this.band) {
          const [top, end] = this.band,
            T = Math.tan((fov * Math.PI) / 360),
            far = Math.max(2.75 / (2 * T * (end - top)), half / (T * asp * 0.92));
          P.set(0, 2.3 + far * 0.05, 3 + far);
          L.set(0, 1.2 + ((top + end) / 2 - 0.5) * 2 * T * far, 3);
        }
      } else {
        const mode = this.split ? String(i) : this.cam;
        const s = mode === '1' ? -1 : 1,
          bx = ball ? ball.x : 0,
          bz = ball ? ball.z : 0,
          me = this.chars.get(this.me),
          fx =
            me && !me.sit && this.info.get(this.me)?.team === (s > 0 ? 0 : 1) ? me.pos.x * 0.55 + bx * 0.2 : bx * 0.42;
        if (mode === 'tv') {
          P.set(-9.6, 14.5, clamp(bz * 0.12, -1.5, 1.5));
          L.set(0.9, 0, clamp(bz * 0.16, -2, 2));
          fov = clamp((2 * Math.atan(Math.tan(0.74) / asp) * 180) / Math.PI, 40, 80);
        } else {
          const vf = clamp((2 * Math.atan(Math.tan(0.5) / asp) * 180) / Math.PI, 38, 74);
          fov = vf;
          const tall = sm(1.45, 0.6, asp);
          P.set(fx * 0.72, 8.7 + tall * 6, s * (24.4 - tall * 1.4));
          L.set(fx * 0.5, 0, s * (this.split ? 0.6 : 2.4 + tall * 1.5));
        }
        if (this.phase === 'intro') {
          const q = sm(2.6, 0, this.rt);
          P.x += q * 7 * s;
          P.y += q * 3;
          P.z += q * s * -3;
          k = 6;
        }
      }
      if (!u.init) {
        u.init = true;
        c.position.copy(P);
        u.look.copy(L);
        u.fov = fov;
      }
      c.position.x = damp(c.position.x, P.x, k, dt);
      c.position.y = damp(c.position.y, P.y, k, dt);
      c.position.z = damp(c.position.z, P.z, k, dt);
      u.look.x = damp(u.look.x, L.x, k, dt);
      u.look.y = damp(u.look.y, L.y, k, dt);
      u.look.z = damp(u.look.z, L.z, k, dt);
      u.fov = damp(u.fov, fov, 4, dt);
      u.shake = Math.max(0, u.shake - dt * 0.8);
      c.fov = u.fov;
      c.aspect = asp;
      c.updateProjectionMatrix();
      c.lookAt(u.look);
      if (u.shake && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        c.rotateX((Math.random() - 0.5) * u.shake * 0.05);
        c.rotateY((Math.random() - 0.5) * u.shake * 0.05);
      }
      c.updateMatrixWorld();
    }
  },
};
