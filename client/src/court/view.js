// Draws a match (or lobby, or podium) from network messages.
import * as THREE from 'three';
import { Effects } from '../effects/effects.js';
import { lowPower } from '../app/device.js';
import { setPlace } from '../sound/places.js';
import { _o, clamp, flat, starShape } from './helpers.js';
import { sfx } from '../sound/sfx.js';
import { events } from './view-events.js';
import { ball } from './view-ball.js';
import { people } from './view-people.js';
import { party } from './view-party.js';
import { cameras } from './view-cameras.js';
import { own } from './view-own.js';
import { guesses } from './view-guess.js';
import { Predictor } from './predict.js';

export class View {
  /** on(event, data) reports what the HUD should show, at the moment it is seen. */
  constructor(world, layer, on = () => {}) {
    this.world = world;
    this.on = on;
    this.layer = layer;
    this.scene = world.scene;
    this.chars = new Map();
    this.info = new Map();
    this.me = null;
    this.myTeam = 0;
    this.mode = 'home';
    this.band = null;
    this.cam = '0';
    this.quiet = false;
    this.cams = [0, 1].map(() => {
      const c = new THREE.PerspectiveCamera(40, 1, 0.3, 420);
      c.userData = { look: new THREE.Vector3(), init: false, shake: 0 };
      return c;
    });
    this.fx = new Effects(world.scene, { low: lowPower });
    this.fx.surface(world.look);
    world.onGround = (look) => {
      this.fx.clear();
      this.fx.surface(look);
      setPlace(world.venue);
    };
    setPlace(world.venue);
    this.later = [];
    this.input = { x: 0, z: 0 };
    this.lead = new Predictor();
    this.rtt = 0.04;
    this.now = 0;
    this._props();
    this.resetMatch();
  }
  _props() {
    const s = this.scene;
    this.ball = new THREE.Group();
    this.felt = new THREE.Mesh(
      new THREE.SphereGeometry(0.105, 20, 14),
      new THREE.MeshStandardMaterial({
        color: '#e6ff3a',
        emissive: '#a8c800',
        emissiveIntensity: 0.55,
        roughness: 0.8,
      }),
    );
    this.felt.castShadow = true;
    this.ball.add(this.felt);
    this.squash = 0;
    const seam = new THREE.Mesh(
      new THREE.TorusGeometry(0.1, 0.009, 6, 28),
      new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    );
    this.felt.add(seam);
    this.blob = flat(new THREE.CircleGeometry(0.17, 24), '#04242c', 0.5, 3);
    this.land = new THREE.Group();
    this.landRing = flat(new THREE.RingGeometry(0.4, 0.5, 40), '#fff', 0.95, 3);
    this.landDot = flat(new THREE.CircleGeometry(0.4, 32), '#fff', 0.25, 3);
    this.landIn = flat(new THREE.RingGeometry(0.93, 1.0, 48), '#fff', 0.9, 3);
    this.land.add(this.landRing, this.landDot, this.landIn);
    this.land.position.y = 0.03;
    // trail ribbon
    this.N = 26;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.N * 6), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.N * 8), 4));
    const ix = [];
    for (let i = 0; i < this.N - 1; i++) {
      const a = i * 2;
      ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    g.setIndex(ix);
    const uv = new Float32Array(this.N * 4);
    for (let i = 0; i < this.N; i++) uv[i * 4 + 2] = 1;
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const px = new Uint8Array(64 * 4);
    for (let i = 0; i < 64; i++)
      px.set([255, 255, 255, 255 * Math.min(1, (1 - Math.abs(i / 31.5 - 1)) * 1.7) ** 1.3], i * 4);
    const soft = new THREE.DataTexture(px, 64, 1);
    soft.magFilter = soft.minFilter = THREE.LinearFilter;
    soft.needsUpdate = true;
    this.trails = this.cams.map(() => {
      const t = new THREE.Mesh(
        g.clone(),
        new THREE.MeshBasicMaterial({
          map: soft,
          vertexColors: true,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          fog: false,
        }),
      );
      t.frustumCulled = false;
      t.renderOrder = 5;
      s.add(t);
      return t;
    });
    this.trailCol = new THREE.Color();
    // pooled stars and particles
    const star = starShape(5, 1, 0.45),
      burst = starShape(8, 1, 0.28);
    this.stars = Array.from({ length: 8 }, () => {
      const m = new THREE.Mesh(
        star,
        new THREE.MeshBasicMaterial({
          transparent: true,
          depthWrite: false,
          depthTest: false,
          side: THREE.DoubleSide,
          fog: false,
        }),
      );
      m.userData = { t: 9, star, burst };
      m.visible = false;
      m.renderOrder = 8;
      s.add(m);
      return m;
    });
    this.P = 220;
    this.parts = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, fog: false }),
      this.P,
    );
    this.parts.frustumCulled = false;
    this.parts.renderOrder = 6;
    this.pd = Array.from({ length: this.P }, () => ({ life: 0 }));
    this.pi = 0;
    const c = new THREE.Color('#fff');
    for (let i = 0; i < this.P; i++) {
      this.parts.setColorAt(i, c);
      _o.scale.setScalar(0);
      _o.updateMatrix();
      this.parts.setMatrixAt(i, _o.matrix);
    }
    // podium steps
    this.podium = new THREE.Group();
    [
      [0, 1.05, '#ffb81c'],
      [-1.75, 0.7, '#dfe9ec'],
      [1.75, 0.42, '#d98b52'],
    ].forEach(([x, h, col]) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.6, h, 1.4), new THREE.MeshLambertMaterial({ color: col }));
      b.position.set(x, h / 2, 3);
      b.castShadow = b.receiveShadow = true;
      const top = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 0.09, 1.5),
        new THREE.MeshLambertMaterial({ color: '#fffdf2' }),
      );
      top.position.set(x, h, 3);
      this.podium.add(b, top);
    });
    this.podium.visible = false;
    s.add(this.ball, this.blob, this.land, this.parts, this.podium);
  }

  resetMatch() {
    this.scuffAt = 0;
    this.snaps = [];
    this.queue = [];
    this.later = [];
    this.fx.clear();
    this.squash = 0;
    this.path = null;
    this.nextPath = null;
    this.off = null;
    this.rt = 0;
    this.delay = 0.08;
    this.jit = 0;
    this.phase = 'idle';
    this.phaseAt = 0;
    this.serving = null;
    this.slip = new THREE.Vector3();
    this.ball.visible = this.blob.visible = this.land.visible = false;
    this.trails.forEach((t) => (t.visible = false));
    this.court = [[], []];
    this.bench = [[], []];
    this.tc = new Map();
  }
  clear() {
    for (const c of this.chars.values()) {
      c.dispose();
      c.gear.removeFromParent();
      c.tags.forEach((t) => t.remove());
    }
    this.chars.clear();
    this.info.clear();
  }

  /** Lobby: everyone lines up in front of the net, one team on each side. */
  showLobby(people) {
    if (this.mode !== 'lobby') {
      this.mode = 'lobby';
      this.resetMatch();
      this.cams[0].userData.init = false;
      this.podium.visible = false;
    }
    const list = people.filter((p) => p.plays),
      seen = new Set(list.map((p) => p.id)),
      n = [0, 0];
    this._prune(seen);
    for (const p of list) {
      const fresh = !this.chars.has(p.id),
        c = this._char({ ...p, bot: false }),
        i = n[p.team]++;
      c.spot = { x: (p.team ? 1 : -1) * (0.95 + i * 1.28), z: 3 + (i % 2) * 0.35 };
      c.sit = false;
      c.swing = null;
      c.heading = 0;
      if (fresh) {
        Object.assign(c.pos, c.spot);
        c.drop = 1;
        c.setMood('wave', this.now);
        if (!this.quiet) {
          sfx('join');
        }
      }
    }
    this.lobbyWidth = Math.max(2.4, 0.95 + (Math.max(n[0], n[1]) - 0.4) * 1.28);
  }
  showPodium(result) {
    this.mode = 'podium';
    this.resetMatch();
    this.clear();
    this.podium.visible = true;
    const top = result.table.slice(0, 3);
    this.cams[0].userData.init = false;
    [
      [0, 1.05],
      [-1.75, 0.7],
      [1.75, 0.42],
    ].forEach(([x, h], i) => {
      const p = top[i];
      if (!p) return;
      const c = this._char({ ...p, bot: false });
      c.spot = { x, z: 3 };
      c.pos = { x, z: 3, vx: 0, vz: 0 };
      c.heading = 0;
      c.baseY = h + 0.045;
      c.setMood('win', this.now + i * 0.13);
    });
    this.lobbyWidth = 3.4;
    this.confettiUntil = this.now + 7;
    this.world.cheer(1);
  }

  // ------------------------------------------------------------- match messages
  startMatch(st, me = null) {
    this.mode = this.mode === 'home' && this.quiet ? 'home' : 'match';
    this.resetMatch();
    this.podium.visible = false;
    this.me = me;
    this.k = st.k;
    this.cfg = st.cfg;
    this._lineup(st.lineup);
    this.phase = st.phase;
    this.phaseAt = st.t;
    this.second = st.second;
    this.rally = 0;
    this.guess = null;
    this.heardHit = -9;
    this.serving = st.serving;
    if (st.ball) this._setPath(st.ball);
    this.cams.forEach((c) => (c.userData.init = false));
    this.feed({ ...st.snap });
    this.rt = st.t - this.delay;
    this.lead.reset();
    for (const c of this.chars.values()) {
      c.baseY = 0;
      c.setMood('idle', this.now);
    }
  }

  // ------------------------------------------------------------- frame
  frame(dt) {
    this.now += dt;
    this.world.tick(this.now, dt);
    const live = this.snaps.length > 0;
    let ballPos = null;
    if (live) {
      this.delay += (clamp(0.05 + this.jit * 1.1, 0.06, 0.2) - this.delay) * Math.min(1, dt);
      const goal = performance.now() / 1000 + this.off - this.delay;
      this.rt += dt;
      const err = goal - this.rt;
      this.rt += Math.abs(err) > 0.35 ? err : err * Math.min(1, dt * 4);
      const last = this.snaps[this.snaps.length - 1];
      if (this.rt > last.t + 0.25) this.rt = last.t + 0.25;
      this.queue = this.queue.filter((e) => {
        const at = e.e === 'ball' && e.segs ? e.segs[0].t0 : e.e === 'swing' ? e.tp : e.e === 'hit' ? e.t - 0.05 : e.t;
        if (at > this.rt) return true;
        this._event(e);
        return false;
      });
      this._sample(dt);
      this._guessStep();
      ballPos = this._ball(dt);
    }
    for (const [id, c] of this.chars) this._person(id, c, dt, ballPos);
    if (live && this.phase === 'serve') {
      const c = this.chars.get(this.serving),
        on = c && !c.sit && c.u > 0.5;
      this.ball.visible = !!on;
      this.blob.visible = false;
      if (on) {
        c.palm(this.ball.position);
        this.ball.scale.setScalar(1);
      }
    }
    if (this.later.length) {
      const due = this.later.filter((q) => q[0] <= this.rt);
      this.later = this.later.filter((q) => q[0] > this.rt);
      for (const q of due) q[1]();
    }
    this._confetti(dt);
    this._fx(dt);
    this.fx.frame(dt, this.now);
    this._cameras(dt, ballPos);
    this._listen();
  }

  // ------------------------------------------------------------- cameras
  get split() {
    return this.mode === 'match' && this.cam === 'split';
  }
  render() {
    const r = this.world.renderer,
      W = this.world.w,
      H = this.world.h,
      wide = W >= H;
    if (!this.split) {
      r.setScissorTest(false);
      r.setViewport(0, 0, W, H);
      r.render(this.scene, this.cams[0]);
      this._tags(0, 0, 0, W, H);
      for (const c of this.chars.values()) c.tags[1].style.display = 'none';
      return;
    }
    r.setScissorTest(true);
    for (let i = 0; i < 2; i++) {
      const x = wide ? (i * W) / 2 : 0,
        y = wide ? 0 : ((1 - i) * H) / 2,
        w = wide ? W / 2 : W,
        h = wide ? H : H / 2;
      r.setViewport(x, y, w, h);
      r.setScissor(x, y, w, h);
      this.trails[1 - i].visible && (this.trails[1 - i].userData.v = true);
      const a = this.trails[0].visible,
        b = this.trails[1].visible;
      this.trails[0].visible = a && i === 0;
      this.trails[1].visible = b && i === 1;
      r.shadowMap.autoUpdate = i === 0;
      r.render(this.scene, this.cams[i]);
      this.trails[0].visible = a;
      this.trails[1].visible = b;
      this._tags(i, x, wide ? 0 : (i * H) / 2, w, h);
    }
    r.shadowMap.autoUpdate = true;
    r.setScissorTest(false);
  }
}
Object.assign(View.prototype, events, own, guesses, ball, people, party, cameras);
