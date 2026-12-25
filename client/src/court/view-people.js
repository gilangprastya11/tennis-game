// The players: who is on court, where they stand, their steps, and their name tags.
import * as THREE from 'three';
import { TEAM } from '../../../shared/venues.js';
import { ballAt } from '../../../shared/ball.js';
import { LEAD } from '../../../shared/rules.js';
import { Character } from '../players/character.js';
import { _v, clamp, damp, flat } from './helpers.js';
import { sfx } from '../sound/sfx.js';

/** Part of View, which is put together in view.js. */
export const people = {
  _char(p) {
    let c = this.chars.get(p.id);
    if (c && c.char !== p.char) {
      c.setLook(p.char);
      if (this.mode === 'lobby') {
        c.mood = '';
        c.setMood('win', this.now);
        c.variant = 1;
        c.showing = this.now;
      }
    }
    if (!c) {
      c = new Character(p.char, p.team);
      c.root.userData.people = true;
      this.scene.add(c.root);
      c.gear = new THREE.Group();
      c.disc = flat(new THREE.CircleGeometry(0.56, 40), TEAM[p.team].color, 0.42);
      c.edge = flat(new THREE.RingGeometry(0.54, 0.62, 48), '#fff', 0.95);
      c.timer = flat(new THREE.RingGeometry(0.955, 1.0, 56), '#fff', 0, 4);
      c.gear.add(c.disc, c.edge, c.timer);
      c.gear.position.y = 0.022;
      this.scene.add(c.gear);
      c.tags = this.cams.map(() => {
        const e = document.createElement('div');
        e.className = 'tag';
        e.innerHTML = '<b></b><i></i>';
        this.layer.append(e);
        return e;
      });
      c.pos = { x: 0, z: 0, vx: 0, vz: 0 };
      this.chars.set(p.id, c);
    }
    if (c.team !== p.team) c.setTeam(p.team);
    c.disc.material.color.set(TEAM[p.team].color);
    this.info.set(p.id, p);
    const mine = p.id === this.me;
    for (const e of c.tags) {
      e.firstChild.textContent = p.name;
      e.className = `tag t${p.team}${mine ? ' me' : ''}${p.bot ? ' bot' : ''}`;
    }
    c.edge.material.color.set(mine ? '#ffffff' : TEAM[p.team].color);
    c.mine = mine;
    return c;
  },
  _prune(ids) {
    for (const [id, c] of this.chars)
      if (!ids.has(id)) {
        c.dispose();
        c.gear.removeFromParent();
        c.tags.forEach((t) => t.remove());
        this.chars.delete(id);
        this.info.delete(id);
      }
  },
  _person(id, c, dt, ball) {
    const p = c.pos;
    if (c.showing && this.now - c.showing > 1.4) {
      c.showing = 0;
      if (this.mode === 'lobby') c.setMood('idle', this.now);
    }
    if (c.spot && this.mode !== 'match' && this.mode !== 'home') {
      const dx = c.spot.x - p.x,
        dz = c.spot.z - p.z,
        d = Math.hypot(dx, dz);
      if (this.mode === 'lobby' && d > 0.02) {
        const v = Math.min(3.4, d / Math.max(dt, 0.09));
        p.vx = (dx / d) * v;
        p.vz = (dz / d) * v;
        p.x += p.vx * dt;
        p.z += p.vz * dt;
      } else p.vx = p.vz = 0;
    } else if (c.seat) {
      p.x = c.seat.x;
      p.z = c.seat.z;
      p.vx = p.vz = 0;
    }
    const tc = c.sit ? 0 : this.tc.get(id),
      live = this.snaps.length > 0;
    c.hitAt = null;
    if (tc && this.path && this.rt < tc + 0.1) {
      const b = ballAt(this.path.segs, tc);
      c.hitAt = (c._hit ??= new THREE.Vector3()).set(b.x, this.path.type === 'toss' ? Math.max(2.2, b.y) : b.y, b.z);
    }
    c.update(p, this.rt, dt, this.now, {
      tc: tc || 0,
      ball: live && this.phase !== 'intro' ? ball : null,
      hitAt: c.hitAt,
      alert:
        !c.sit &&
        live &&
        (this.phase === 'rally' || this.phase === 'serve' || this.phase === 'toss') &&
        !(this.phase === 'serve' && id === this.serving),
      serving: this.phase === 'serve' && id === this.serving && Math.abs(p.vx) + Math.abs(p.vz) < 0.4,
      toss: this.path?.type === 'toss' && id === this.serving ? this.path.t0 : undefined,
      face: live ? undefined : Math.sin(this.now * 0.4 + c.seed) * 0.3,
    });
    if (c.drop > 0) {
      c.drop = Math.max(0, c.drop - dt * 1.8);
      const k = 1 - c.drop,
        y = k < 0.55 ? 7 * (1 - (k / 0.55) ** 2) : Math.abs(Math.sin(((k - 0.55) / 0.45) * Math.PI)) * 0.35 * (1 - k);
      c.root.position.y = y;
      if (k >= 0.55 && !c.thud) {
        c.thud = true;
        this.fx.land(p.x, p.z, 1);
        if (!this.quiet) sfx('land', 1, { p: c.root.position });
      }
    } else c.root.position.y = (c.baseY ?? 0) + (c.sit ? 0.06 : 0);
    c.setLight(this.world.env, this.world.look.bounce ?? 1);
    c.gear.visible = !c.sit && this.mode !== 'podium';
    c.gear.position.x = p.x;
    c.gear.position.z = p.z;
    this._feet(c, dt);
    const sw = c.swing,
      h = sw ? this.rt - sw.tHit : 9;
    if (h > -0.16 && h < 0.24 && !c.sit) {
      const q = (c._bl ??= [new THREE.Vector3(), new THREE.Vector3()]);
      c.blade(...q);
      this.fx.sweep(
        id,
        this.now,
        q[0],
        q[1],
        sw.q === 'perfect' ? '#ffd84a' : '#ffffff',
        sw.kind === 'smash' || sw.kind === 'serve' ? 1.25 : 1,
      );
    }
    // timing ring: closes onto the disc at the moment to swing
    const T = c.timer,
      press = tc - LEAD,
      left = press - this.rt,
      human = !this.info.get(id)?.bot;
    const show = tc && human && !this.quiet && left < 0.95 && left > -0.16 && !c.swing;
    T.visible = !!show;
    if (show) {
      const k = clamp(left / 0.95, 0, 1);
      T.scale.setScalar(0.6 + k * 1.75);
      const hot = Math.abs(left) < 0.06;
      T.material.color.set(hot ? '#fff36b' : left < 0.16 ? '#ffffff' : '#dff6ff');
      T.material.opacity = hot ? 1 : 0.35 + 0.6 * (1 - k);
      c.edge.scale.setScalar(hot ? 1.12 : 1);
      c.disc.material.opacity = hot ? 0.85 : 0.42;
    } else {
      c.edge.scale.setScalar(1);
      c.disc.material.opacity = 0.42;
    }
  },
  /** Feet meeting the ground: a puff and a tap for each step, a scuff for a hard stop, a thump after a jump. */
  _feet(c, dt) {
    const p = c.pos,
      sp = Math.hypot(p.vx, p.vz),
      at = c.root.position,
      F = (c.fxs ??= { x: 0, z: 0, wait: 0, up: 0 }),
      loud = this.quiet ? 0 : c.mine ? 1 : this.mode === 'lobby' ? 0.5 : 0.62;
    for (const f of c.landed) {
      if (c.sit || at.y > 0.02 || F.up > 0.07) continue;
      if (sp > 0.5) {
        this.fx.step(f.x, f.z, p.vx, p.vz);
        if (loud) sfx('step', this._sound(f.x, f.z), clamp(sp / 4.6, 0, 1), { p: f, v: loud });
      }
    }
    c.landed.length = 0;
    // what the body was doing a moment ago, against what it does now
    const dx = F.x - p.vx,
      dz = F.z - p.vz,
      was = Math.hypot(F.x, F.z),
      lost = was > 0.1 ? (dx * F.x + dz * F.z) / was : 0;
    F.wait -= dt;
    if (was > 2.7 && lost > 1.9 && F.wait <= 0 && !c.sit && this.snaps.length) {
      F.wait = 0.55;
      const k = clamp((lost - 1.4) / 3.4, 0.25, 1),
        ux = F.x / was,
        uz = F.z / was;
      this.fx.skid(at.x, at.z, ux, uz, k);
      if (loud && this.now > (this.scuffAt ?? 0)) {
        this.scuffAt = this.now + 1.1 + Math.random() * 1.4;
        sfx('skid', this._sound(at.x, at.z), 0.4 + k * 0.6, { p: at, v: loud });
      }
    } // the puff every time, the squeak now and then
    F.x = damp(F.x, p.vx, 9, dt);
    F.z = damp(F.z, p.vz, 9, dt);
    if (c.lift > 0.09) F.up = Math.max(F.up, c.lift);
    else if (c.lift < 0.025 && F.up) {
      if (at.y < 0.02) {
        const k = clamp(F.up / 0.35, 0.35, 1);
        this.fx.land(at.x, at.z, k);
        if (loud) sfx('land', k, { p: at, v: loud });
      }
      F.up = 0;
    }
  },
  _sound(x, z) {
    return this.fx._ground(x, z).g.sound;
  },
  _tags(i, x, y, w, h) {
    const cam = this.cams[i],
      hide = this.mode === 'home' || this.hideTags;
    for (const [id, c] of this.chars) {
      const e = c.tags[i];
      if (hide || (c.sit && c.root.position.distanceTo(cam.position) > 24)) {
        e.style.display = 'none';
        continue;
      }
      _v.set(c.root.position.x, c.root.position.y + c.top, c.root.position.z).project(cam);
      if (_v.z > 1 || Math.abs(_v.x) > 1.05 || Math.abs(_v.y) > 1.1) {
        e.style.display = 'none';
        continue;
      }
      const d = c.root.position.distanceTo(cam.position),
        s = clamp(15 / d, 0.62, 1.12) * (w < 520 ? 0.82 : 1);
      e.style.display = '';
      e.style.transform = `translate(${x + ((_v.x + 1) / 2) * w}px, ${y + ((1 - _v.y) / 2) * h}px) translate(-50%, -100%) scale(${s.toFixed(3)})`;
      const busy = c.swing && this.rt < c.swing.tHit + 0.25;
      e.style.opacity = busy ? 0.25 : 1;
    }
  },
};
