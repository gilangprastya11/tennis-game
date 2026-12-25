// The court and the place around it: baked scenery, sky, net and lights. Venues can be swapped while running.
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as THREE from 'three';
import { COURT, netHeight } from '../../../shared/court.js';
import { lowPower } from '../app/device.js';
import { LOOKS } from './places.js';

const DECK = { x: 12.9, z: 21.6 };
async function loadVenue(id, step = (p) => p) {
  const gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),
    tl = new THREE.TextureLoader(),
    q = lowPower ? '-lo' : '',
    at = `/assets/venues/${id}/`,
    wide = LOOKS[id].far !== false;
  const tex = async (n) => {
    const t = await tl.loadAsync(`${at}${n}${q}.webp`);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = lowPower ? 4 : 12;
    if (n !== 'ground') t.flipY = false;
    return t;
  };
  const [near, groundT, nearT, far, farT] = await Promise.all([
    step(gl.loadAsync(`${at}near.glb`)),
    step(tex('ground')),
    step(tex('near')),
    wide ? step(gl.loadAsync(`${at}far.glb`)) : null,
    wide ? step(tex('far')) : null,
  ]);
  return { near, far, groundT, nearT, farT };
}

const scrap = (A) => {
  for (const t of [A.groundT, A.nearT, A.farT]) t?.dispose();
  for (const g of [A.near, A.far])
    g?.scene.traverse((o) => {
      if (o.isMesh) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
};

export class World {
  constructor(canvas) {
    this.canvas = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    }));
    r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.maxRatio = Math.min(devicePixelRatio || 1, lowPower ? 1.6 : 2);
    this.ratio = this.maxRatio;
    const s = (this.scene = new THREE.Scene());
    s.fog = new THREE.Fog('#c9ecec', 42, 165);
    this.time = { value: 0 };
    this.hype = { value: 0 };
    this.venue = null;
    this.look = LOOKS.harbour;
    this._lights();
    this._ground();
    this._sky();
    this._net();
    this.resize();
    addEventListener('resize', () => this.resize());
    this.slow = 0;
    this.frames = 0;
  }

  /** Loads a venue and swaps it in. The old one stays up until the new one is ready. */
  setVenue(id, step) {
    if (this.want === id) return this.job;
    this.want = id;
    return (this.job = loadVenue(id, step).then(
      (A) => {
        if (this.want !== id) return scrap(A);
        this._mount(id, A);
      },
      (e) => {
        if (this.want === id) this.want = this.venue;
        throw e;
      },
    ));
  }
  _mount(id, A) {
    const L = (this.look = LOOKS[id]),
      s = this.scene,
      old = this.place;
    const g = (this.place = new THREE.Group());
    g.userData.A = A;
    this.venue = id;
    this._scenery(g, A);
    g.userData.off = L.extras?.(g, { time: this.time, hype: this.hype, lowPower, haze: L.haze, DECK });
    s.fog.color.set(L.haze);
    [s.fog.near, s.fog.far] = L.fog;
    this.hemi.color.set(L.hemi[0]);
    this.hemi.groundColor.set(L.hemi[1]);
    this.hemi.intensity = L.hemi[2];
    this.sun.color.set(L.sun[0]);
    this.sun.intensity = L.sun[1];
    this.sun.position
      .set(...L.sun[2])
      .normalize()
      .multiplyScalar(34);
    this.onGround?.(L);
    this.court.map = A.groundT;
    this.tone.value.set(...L.tone);
    this.line.value = L.line ?? 0.34;
    this.shade.color.set(L.shade[0]);
    this.shade.opacity = L.shade[1];
    this.netMat.color.set(L.net[0]);
    this.postMat.color.set(L.net[1]);
    const u = this.sky.uniforms;
    u.uHaze.value.set(L.haze);
    u.uTop.value.set(...L.sky.top);
    u.uCloud.value.set(...L.sky.cloud);
    u.uGlow.value.set(...L.sky.glow);
    u.uSunDir.value.set(...L.sky.dir).normalize();
    u.uStars.value = L.sky.stars ?? 0;
    s.add(g);
    this._bounce(old);
    if (old) {
      old.removeFromParent();
      old.userData.off?.();
      scrap(old.userData.A);
    }
    this.frames = 0;
    this.slow = 0;
  }
  /** What the scenery looks like from mid-court, blurred: it lights the players from every side. */
  _bounce(old) {
    const s = this.scene,
      hidden = s.children.filter((o) => o.visible && (o === old || o.userData.people));
    hidden.forEach((o) => {
      o.visible = false;
    });
    const P = (this.pmrem ??= new THREE.PMREMGenerator(this.renderer)),
      last = this.envTarget;
    this.envTarget = P.fromScene(s, 0.03, 0.3, 600, { position: new THREE.Vector3(0, 2.2, 5) });
    this.env = this.envTarget.texture;
    last?.dispose();
    hidden.forEach((o) => {
      o.visible = true;
    });
  }
  /** Once a frame. */
  tick(now, dt) {
    this.time.value = now;
    this.hype.value *= Math.exp(-dt * 0.55);
  }
  /** The crowd gets louder: 0 to 1. */
  cheer(k) {
    this.hype.value = Math.min(1, this.hype.value + k);
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth,
      h = this.canvas.clientHeight || innerHeight;
    this.w = w;
    this.h = h;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
  }
  /** Lowers the resolution if the device cannot keep up. */
  adapt(dt) {
    if (document.hidden || dt > 0.2) return;
    this.slow = this.slow * 0.97 + dt * 0.03;
    this.frames++;
    if (this.frames > 150 && this.slow > 1 / 42 && this.ratio > 0.7) {
      this.ratio = Math.max(0.7, this.ratio * 0.82);
      this.frames = 0;
      this.resize();
    }
  }

  _lights() {
    const s = this.scene;
    s.add((this.hemi = new THREE.HemisphereLight('#d6f0ff', '#b98a63', 2.1)));
    const d = (this.sun = new THREE.DirectionalLight('#ffe9c4', 2.5)); // each venue sets it to match its baked sun
    d.position.set(-0.62, 0.88, 0.3).multiplyScalar(34);
    d.castShadow = true;
    d.shadow.mapSize.setScalar(lowPower ? 1024 : 2048);
    Object.assign(d.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 5, far: 70 });
    d.shadow.bias = -0.0008;
    d.shadow.normalBias = 0.03;
    d.shadow.radius = 3;
    s.add(d, d.target);
  }

  _ground() {
    const white = new THREE.DataTexture(new Uint8Array([90, 140, 130, 255]), 1, 1);
    white.needsUpdate = true;
    const m = (this.court = new THREE.MeshBasicMaterial({ map: white, toneMapped: false }));
    this.tone = { value: new THREE.Vector4(1, 1, 1, 1) };
    this.line = { value: 0.34 };
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTone = this.tone;
      sh.uniforms.uLine = this.line;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xz;');
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
        varying vec2 vW; uniform vec4 uTone; uniform float uLine;
        float box(vec2 p, vec2 c, vec2 h, vec2 fw){ vec2 d = abs(p - c) - h; vec2 a = 1. - smoothstep(-fw * .55, fw * .55, d); vec2 thin = clamp(h * 2.4 / fw, 0., 1.); return a.x * a.y * min(thin.x, thin.y); }`,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
        { vec2 p = abs(vW), f = max(fwidth(vW), vec2(1e-4)); const float w = .038; float m = 0.;
          m = max(m, box(p, vec2(${COURT.halfWidthDoubles}, 0.), vec2(w, ${COURT.halfLength} + w), f));
          m = max(m, box(p, vec2(${COURT.halfWidthSingles}, 0.), vec2(w, ${COURT.halfLength} + w), f));
          m = max(m, box(p, vec2(0., ${COURT.halfLength}), vec2(${COURT.halfWidthDoubles} + w, w * 1.4), f));
          m = max(m, box(p, vec2(0., ${COURT.service.toFixed(1)}), vec2(${COURT.halfWidthSingles}, w), f));
          m = max(m, box(p, vec2(0.), vec2(w, ${COURT.service.toFixed(1)}), f));
          m = max(m, box(p, vec2(0., ${COURT.halfLength} - .12), vec2(w, .12), f));
          float l = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
          diffuseColor.rgb = mix(vec3(l), diffuseColor.rgb, uTone.a) * uTone.rgb;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.98, .99, .94) * clamp(l / .36, uLine, 1.), m * .96); }`,
        );
    };
    const g = new THREE.Mesh(new THREE.PlaneGeometry(DECK.x * 2, DECK.z * 2).rotateX(-Math.PI / 2), m);
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 40).rotateX(-Math.PI / 2),
      (this.shade = new THREE.ShadowMaterial({ color: '#062a33', opacity: 0.42 })),
    );
    sh.position.y = 0.012;
    sh.receiveShadow = true;
    sh.renderOrder = 1;
    this.scene.add(g, sh);
  }

  _scenery(group, { near, far, nearT, farT }) {
    const mk = (map) => new THREE.MeshBasicMaterial({ map, toneMapped: false });
    const a = mk(nearT),
      sway = mk(nearT);
    sway.onBeforeCompile = (s) => {
      s.uniforms.uT = this.time;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace(
        '#include <project_vertex>',
        `
        vec4 mvPosition = vec4(transformed, 1.); mvPosition = modelMatrix * mvPosition;
        float k = .035 + .26 * smoothstep(5., 13., mvPosition.y); float ph = mvPosition.x * .35 + mvPosition.z * .22;
        mvPosition.x += sin(uT * 1.25 + ph) * k; mvPosition.z += sin(uT * 1.7 + ph * 1.7) * k * .6; mvPosition.y += sin(uT * 2.3 + mvPosition.x * 1.3 + mvPosition.z) * k * .28;
        mvPosition = viewMatrix * mvPosition; gl_Position = projectionMatrix * mvPosition;`,
      );
    };
    near.scene.traverse((o) => {
      if (o.isMesh) o.material = o.name.startsWith('sway') || o.parent?.name.startsWith('sway') ? sway : a;
    });
    group.add(near.scene);
    if (far) {
      const b = mk(farT);
      far.scene.traverse((o) => {
        if (o.isMesh) o.material = b;
      });
      group.add(far.scene);
    }
  }

  _sky() {
    const v3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) });
    const m = (this.sky = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uT: this.time,
        uHaze: { value: new THREE.Color('#c9ecec') },
        uTop: v3(0.095, 0.46, 0.8),
        uCloud: { value: new THREE.Vector4(1, 0.985, 0.955, 0.92) },
        uGlow: v3(),
        uSunDir: v3(0, 1, 0),
        uStars: { value: 0 },
      },
      vertexShader:
        'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `
        varying vec3 vD; uniform float uT, uStars; uniform vec3 uHaze, uTop, uGlow, uSunDir; uniform vec4 uCloud;
        float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++){ s += a * n(p); p = p * 2.03 + 3.1; a *= .5; } return s; }
        void main(){ vec3 d = normalize(vD); float y = max(d.y, 0.); vec3 c = mix(uHaze, uTop, smoothstep(.02, .62, y));
          float s = max(dot(d, uSunDir), 0.); c += uGlow * (pow(s, 6.) * .35 + pow(s, 60.) * .6);
          if (uStars > 0.) { vec2 g = vec2(atan(d.x, d.z) * 42., d.y * 60.), i = floor(g); float r = h(i); vec2 o = vec2(h(i + 3.1), h(i + 7.7)) * .7 + .15; c += uStars * step(.86, r) * smoothstep(.09, .0, length(fract(g) - o)) * (.6 + .4 * sin(uT * 2. + r * 90.)) * smoothstep(.06, .3, y); float moon = smoothstep(.9988, .9991, dot(d, uSunDir)); c = mix(c, vec3(.95, .93, .80), moon); }
          vec2 q = d.xz / (y + .22) * 1.3 + uT * .006; float cl = smoothstep(.50, .74, fbm(q * 1.25)) * smoothstep(.03, .20, y); c = mix(c, uCloud.rgb, cl * uCloud.a);
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    }));
    const s = new THREE.Mesh(new THREE.SphereGeometry(200, 32, 20), m);
    s.frustumCulled = false;
    s.renderOrder = -10;
    this.scene.add(s);
  }

  _net() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    x.strokeStyle = '#fff';
    x.lineWidth = 9;
    x.strokeRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    const W = COURT.postX;
    this.netKick = { value: new THREE.Vector4(0, 0, 0, -10) }; // x, y, strength, time
    const wave = (m) => {
      m.onBeforeCompile = (s) => {
        s.uniforms.uK = this.netKick;
        s.uniforms.uT = this.time;
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nuniform vec4 uK; uniform float uT;')
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
      { float a = uT - uK.w; float d = length(position.xy - uK.xy); transformed.z += uK.z * exp(-a * 3.2) * exp(-d * d * .55) * cos(a * 15.) * step(0., a); transformed.z += sin(position.x * 1.3 + uT * 1.4) * .012 * smoothstep(0., .4, position.y) ; }`,
          );
      };
      return m;
    };
    const shape = (y0, y1, segY) => {
      const g = new THREE.PlaneGeometry(W * 2, 1, 60, segY),
        p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const px = p.getX(i),
          k = p.getY(i) + 0.5,
          top = netHeight(px);
        p.setY(i, (y0 < 0 ? top + y0 : y0) * (1 - k) + (top + y1) * k);
      }
      return g;
    };
    const mesh = new THREE.Mesh(
      shape(0.04, -0.03, 6),
      wave(
        (this.netMat = new THREE.MeshBasicMaterial({
          map: t,
          color: '#123c3a',
          transparent: true,
          opacity: 0.86,
          side: THREE.DoubleSide,
          depthWrite: false,
          alphaMap: null,
        })),
      ),
    );
    // the canvas holds white lines on nothing, so its own alpha cuts the holes
    const uv = mesh.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 104, uv.getY(i) * 8);
    mesh.renderOrder = 3;
    const tape = new THREE.Mesh(
      shape(-0.075, 0.0, 1),
      wave(new THREE.MeshBasicMaterial({ color: '#fbfdf6', side: THREE.DoubleSide })),
    );
    tape.renderOrder = 4;
    const strap = new THREE.Mesh(
      new THREE.PlaneGeometry(0.06, COURT.netCentre).translate(0, COURT.netCentre / 2, 0.012),
      new THREE.MeshBasicMaterial({ color: '#f4f8ee', side: THREE.DoubleSide }),
    );
    const pm = (this.postMat = new THREE.MeshLambertMaterial({ color: '#c98d50' }));
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 1.16, 12), pm);
      p.position.set(s * W, 0.58, 0);
      p.castShadow = true;
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 12, 8),
        new THREE.MeshLambertMaterial({ color: '#ffcf4a' }),
      );
      cap.position.set(s * W, 1.18, 0);
      this.scene.add(p, cap);
    }
    this.scene.add(mesh, tape, strap);
  }
  hitNet(x, y, dir) {
    this.netKick.value.set(x, y, 0.28 * dir, this.time.value);
  }
}
