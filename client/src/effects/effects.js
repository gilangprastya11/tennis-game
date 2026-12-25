// Dust, sparks, marks on the ground and the sweep of a racket.
// Everything lives in four fixed pools, one draw call each, so a busy rally costs the same as a quiet one.
import { Pool, R, RING, SMOKE, _c, puffTexture, shader, spread } from './pool.js';
import { moments } from './moments.js';
import { swoosh } from './swoosh.js';

export class Effects {
  constructor(scene, { low = false } = {}) {
    this.scene = scene;
    this.k = low ? 0.55 : 1;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // things that face the camera: smoke, flash rings, glows
    this.air = new Pool(
      scene,
      low ? 110 : 280,
      { aPos: 3, aCol: 4, aDat: 4 },
      shader(
        `
      attribute vec3 aPos; attribute vec4 aCol, aDat; varying vec4 vC; varying vec3 vU; varying float vY;
      void main(){ float c = cos(aDat.y), s = sin(aDat.y); vec2 q = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * aDat.x;
        vec4 mv = viewMatrix * vec4(aPos, 1.); mv.xy += q; vY = aPos.y + q.y * viewMatrix[1][1]; vC = aCol; vU = vec3(position.xy, aDat.z); gl_Position = projectionMatrix * mv; }`,
        `
      uniform sampler2D uMap; varying vec4 vC; varying vec3 vU; varying float vY;
      void main(){ vec3 c = vC.rgb; float a = vC.a, r = length(vU.xy);
        if (vU.z < 4.) { vec2 t = texture2D(uMap, vec2((clamp(vU.x, -.97, .97) * .5 + .5 + floor(vU.z)) / 4., vU.y * .5 + .5)).rg; c *= .86 + .24 * t.g; a *= t.r * smoothstep(.0, .16, vY); }
        else if (vU.z < 5.) { float w = fract(vU.z); a *= smoothstep(1., .94, r) * smoothstep(1. - w - .16, 1. - w * .5, r); }
        else { float g = max(0., 1. - r); a *= g * g * (.55 + .45 * g); c = mix(c, vec3(1.), g * g * .7); }
        if (a < .004) discard; gl_FragColor = vec4(c, a); }`,
        { uMap: { value: puffTexture() } },
      ),
      7,
    );
    // grit, sparks, grass and fuzz: streaks along the way they fly
    this.bits = new Pool(
      scene,
      low ? 120 : 300,
      { aPos: 3, aVel: 3, aCol: 4, aDat: 2 },
      shader(
        `
      attribute vec3 aPos, aVel; attribute vec4 aCol; attribute vec2 aDat; varying vec4 vC; varying vec2 vU;
      void main(){ vec4 mv = viewMatrix * vec4(aPos, 1.); vec3 v = (viewMatrix * vec4(aVel, 0.)).xyz; float l = length(v.xy); vec2 d = l > .001 ? v.xy / l : vec2(1., 0.);
        mv.xy += d * position.x * (aDat.x + l * aDat.y) + vec2(-d.y, d.x) * position.y * aDat.x; vC = aCol; vU = position.xy; gl_Position = projectionMatrix * mv; }`,
        `
      varying vec4 vC; varying vec2 vU; void main(){ float a = vC.a * smoothstep(1., .55, length(vU)); if (a < .01) discard; gl_FragColor = vec4(vC.rgb, a); }`,
      ),
      6,
    );
    // flat on the ground: spreading rings, ball marks, skid marks
    this.floor = new Pool(
      scene,
      low ? 40 : 90,
      { aPos: 3, aCol: 4, aDat: 4 },
      shader(
        `
      attribute vec3 aPos; attribute vec4 aCol, aDat; varying vec4 vC; varying vec3 vU;
      void main(){ float c = cos(aDat.z), s = sin(aDat.z); vec2 q = position.xy * aDat.xy; vC = aCol; vU = vec3(position.xy, aDat.w); gl_Position = projectionMatrix * viewMatrix * vec4(aPos.x + q.x * c + q.y * s, aPos.y, aPos.z - q.x * s + q.y * c, 1.); }`,
        `
      varying vec4 vC; varying vec3 vU; float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5); }
      void main(){ float r = length(vU.xy), a = vC.a;
        if (vU.z < 1.) a *= smoothstep(1., .82, r) * smoothstep(.42, .9, r);
        else if (vU.z < 2.) a *= smoothstep(1., .5, r) * (.75 + .25 * h(floor(vU.xy * 9.)));
        else a *= smoothstep(1., .55, abs(vU.y)) * smoothstep(1., .3, abs(vU.x)) * (.55 + .45 * h(vec2(floor(vU.y * 7.), 3.)));
        if (a < .004) discard; gl_FragColor = vec4(vC.rgb, a); }`,
        {},
        { polygonOffset: true, polygonOffsetFactor: -3 },
      ),
      2,
    );
    this._ribbons();
  }

  clear() {
    this.air.clear();
    this.bits.clear();
    this.floor.clear();
    for (const r of this.rib) {
      r.who = null;
      r.pts.length = 0;
      r.mesh.visible = false;
    }
  }
  /** look: the venue's `ground`, see places.js. */
  surface(look) {
    this.look = look;
  }
  /** Colours and strength of the ground at a point: the court, or what is around it. */
  _ground(x, z) {
    const i = Math.abs(x) < 6.3 && Math.abs(z) < 12.9 ? 0 : 1;
    const g = this.look.ground[i];
    return { cols: this.look.dust[i], g, bits: g.bits ?? this.look.dust[i] };
  }

  // ------------------------------------------------------------- building blocks
  smoke(
    x,
    y,
    z,
    {
      n = 3,
      col = '#fff',
      a = 0.4,
      size = 0.2,
      grow = 2.2,
      v = [0, 0.5, 0],
      sp = 0.5,
      life = 0.6,
      wait = 0,
      drag = 3.2,
    } = {},
  ) {
    const m = n * this.k,
      count = Math.floor(m) + (R() < m % 1 ? 1 : 0);
    _c.set(col);
    for (let i = 0; i < count; i++) {
      const q = R() * 6.283,
        u = Math.sqrt(R()),
        s = size * (0.7 + R() * 0.7);
      this.air.add({
        x: x + Math.cos(q) * u * size * 0.7,
        y: Math.max(y, s * 0.35),
        z: z + Math.sin(q) * u * size * 0.7,
        vx: v[0] + Math.cos(q) * sp * u,
        vy: v[1] * (0.5 + R()),
        vz: v[2] + Math.sin(q) * sp * u,
        s,
        grow: grow * (0.8 + R() * 0.5),
        rot: q,
        spin: spread(0.9),
        kind: SMOKE,
        map: Math.floor(R() * 4),
        r: _c.r,
        g: _c.g,
        b: _c.b,
        a: a * (0.75 + R() * 0.5),
        life: life * (0.75 + R() * 0.6),
        drag,
        wait: wait * R(),
      });
    }
  }
  flash(p, col, size, life = 0.22, kind = RING) {
    _c.set(col);
    this.air.add({
      x: p.x,
      y: p.y,
      z: p.z,
      vx: 0,
      vy: 0,
      vz: 0,
      s: size,
      rot: 0,
      spin: 0,
      kind,
      r: _c.r,
      g: _c.g,
      b: _c.b,
      a: kind === RING ? 0.8 : 0.9,
      life,
      drag: 0,
    });
  }
  grit(
    x,
    y,
    z,
    {
      n = 6,
      cols = ['#fff'],
      sp = 2,
      up = 1.6,
      dir = null,
      cone = 1,
      size = 0.02,
      stretch = 0.012,
      life = 0.5,
      g = 9.8,
      a = 1,
      bounce = 0.25,
    } = {},
  ) {
    const m = Math.round(n * (0.6 + 0.4 * this.k));
    for (let i = 0; i < m; i++) {
      const q = R() * 6.283,
        u = 0.3 + R() * 0.7;
      _c.set(cols[i % cols.length]);
      const d = dir ?? [0, 0, 0];
      this.bits.add({
        x,
        y: Math.max(0.03, y),
        z,
        vx: d[0] * u + Math.cos(q) * sp * u * cone,
        vy: d[1] * u + up * (0.35 + R() * 0.85),
        vz: d[2] * u + Math.sin(q) * sp * u * cone,
        s: size * (0.6 + R() * 0.8),
        stretch,
        r: _c.r,
        g: _c.g,
        b: _c.b,
        a,
        life: life * (0.6 + R() * 0.7),
        grav: g,
        bounce,
      });
    }
  }
  ring(x, z, { size = 0.7, col = '#fff', a = 0.5, life = 0.4 } = {}) {
    _c.set(col);
    this.floor.add({ x, y: 0.028, z, sx: size, sz: size, rot: 0, kind: 0.5, r: _c.r, g: _c.g, b: _c.b, a, life });
  }
  mark(x, z, { long = 0.13, wide = 0.075, rot = 0, col = '#000', a = 0.3, life = 7, kind = 1.5 } = {}) {
    _c.set(col);
    this.floor.add({ x, y: 0.02 + R() * 0.003, z, sx: wide, sz: long, rot, kind, r: _c.r, g: _c.g, b: _c.b, a, life });
  }

  frame(dt, now) {
    this.air.step(
      dt,
      (p) => {
        const d = Math.exp(-p.drag * dt);
        p.vx *= d;
        p.vz *= d;
        p.vy *= d;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.rot += p.spin * dt;
      },
      (p, i) => {
        const u = p.age / p.life,
          { aPos, aCol, aDat } = this.air.a;
        aPos.setXYZ(i, p.x, p.y, p.z);
        if (p.kind === SMOKE) {
          aCol.setXYZW(i, p.r, p.g, p.b, p.a * Math.min(1, u * 9) * (1 - u) ** 1.4);
          aDat.setXYZW(i, p.s * (1 + (p.grow - 1) * (1 - (1 - u) ** 2)), p.rot, p.map + 0.01, 0);
        } else if (p.kind === RING) {
          const e = 1 - (1 - u) ** 3;
          aCol.setXYZW(i, p.r, p.g, p.b, p.a * (1 - u) ** 1.2);
          aDat.setXYZW(i, p.s * (0.25 + 0.75 * e), 0, 4 + 0.3 * (1 - u) + 0.03, 0);
        } else {
          aCol.setXYZW(i, p.r, p.g, p.b, p.a * (1 - u));
          aDat.setXYZW(i, p.s * (0.7 + 0.5 * u), 0, 5.5, 0);
        }
      },
    );
    this.bits.step(
      dt,
      (p) => {
        p.vy -= p.grav * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.y < 0.025 && p.vy < 0) {
          p.y = 0.025;
          p.vy *= -p.bounce;
          p.vx *= 0.5;
          p.vz *= 0.5;
        }
      },
      (p, i) => {
        const u = p.age / p.life,
          { aPos, aVel, aCol, aDat } = this.bits.a;
        aPos.setXYZ(i, p.x, p.y, p.z);
        aVel.setXYZ(i, p.vx, p.vy, p.vz);
        aCol.setXYZW(i, p.r, p.g, p.b, p.a * Math.min(1, (1 - u) * 3));
        aDat.setXY(i, p.s * (1 - u * 0.5), p.stretch);
      },
    );
    this.floor.step(
      dt,
      () => {},
      (p, i) => {
        const u = p.age / p.life,
          { aPos, aCol, aDat } = this.floor.a,
          ring = p.kind < 1,
          s = ring ? 0.2 + 0.8 * (1 - (1 - u) ** 2.4) : 1;
        aPos.setXYZ(i, p.x, p.y, p.z);
        aCol.setXYZW(i, p.r, p.g, p.b, p.a * (ring ? (1 - u) ** 1.3 : Math.min(1, (1 - u) * 2.5)));
        aDat.setXYZW(i, p.sx * s, p.sz * s, p.rot, p.kind);
      },
    );
    this._sweeps(now);
  }
}
Object.assign(Effects.prototype, moments, swoosh);
