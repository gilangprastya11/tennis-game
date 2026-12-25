// How each venue is lit and coloured in the game, and its moving parts: water, crowd, city lights.
// Sun directions match the baked ones in tools/blender/<venue>.py (there y runs the other way).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const rng = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

const free =
  (...o) =>
  () => {
    for (const x of o) {
      x.geometry?.dispose();
      x.material?.dispose();
      x.dispose?.();
    }
  };

function water(group, { time, haze, DECK }) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: time, uHaze: { value: new THREE.Color(haze) } },
    vertexShader:
      'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
        varying vec3 vW; uniform float uT; uniform vec3 uHaze;
        vec2 h2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
        float cell(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 8., b = 8.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 g = vec2(float(x), float(y)), o = h2(i + g); o = .5 + .42 * sin(uT * .8 + 6.283 * o); float d = length(g + o - f); if (d < a){ b = a; a = d; } else if (d < b) b = d; } return b - a; }
        void main(){
          vec2 p = vW.xz; float dist = length(cameraPosition - vW);
          vec2 warp = vec2(sin(p.y * .35 + uT * .5), cos(p.x * .3 + uT * .4)) * .35;
          float c = cell(p * .42 + warp); float lines = 1. - smoothstep(.0, .11, c); float fine = 1. - smoothstep(0., .08, cell(p * 1.05 - warp + 7.));
          vec3 deep = vec3(.000, .205, .260), mid = vec3(.004, .400, .430), shal = vec3(.050, .640, .600);
          vec2 e = abs(p) - vec2(${DECK.x}, ${DECK.z}); float pier = length(max(e, 0.)) + min(max(e.x, e.y), 0.);
          float swell = .5 + .5 * sin(p.x * .13 + uT * .35 + sin(p.y * .09) * 2.);
          vec3 col = mix(mid, shal, .30 * swell + .45 * exp(-pier * .10)); col = mix(col, deep, .55 * smoothstep(3., -1.5, pier));
          float fade = exp(-dist * .022); col += (lines * .20 + fine * .07) * fade * vec3(.75, 1., .95);
          float foam = smoothstep(.34, .0, abs(pier - .30 - .13 * sin(uT * .9 + p.x * .9 + p.y * .8))) * step(0., pier); col = mix(col, vec3(.80, .97, .95), foam * .55);
          col = mix(col, uHaze, smoothstep(40., 170., dist));
          gl_FragColor = vec4(col, 1.);
          #include <colorspace_fragment>
        }`,
  });
  const w = new THREE.Mesh(new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2), m);
  w.position.y = -1.7;
  group.add(w);
  return free(w);
}

// The same bowl as tools/blender/stadium.py: keep the numbers in step.
const IN = { x: 12.6, z: 21.3, corner: 5, rows: 15, depth: 0.86, rise: 0.54, first: 1.45 };
function loop(off, n = 30) {
  const pts = [],
    cx = IN.x - IN.corner,
    cz = IN.z - IN.corner,
    r = IN.corner + off,
    s = [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ];
  for (let q = 0; q < 4; q++) {
    for (let i = 0; i <= n / 3; i++) {
      const a = (Math.PI / 2) * (q + i / (n / 3));
      pts.push([s[q][0] * cx + Math.cos(a) * r, s[q][1] * cz + Math.sin(a) * r]);
    }
    const [nx, nz] = s[(q + 1) % 4],
      a = (Math.PI / 2) * (q + 1),
      e = pts.at(-1),
      t = [nx * cx + Math.cos(a) * r, nz * cz + Math.sin(a) * r],
      m = q % 2 ? 12 : 7;
    for (let i = 1; i < m; i++) pts.push([e[0] + ((t[0] - e[0]) * i) / m, e[1] + ((t[1] - e[1]) * i) / m]);
  }
  return pts;
}

function crowd(group, { time, hype, lowPower }) {
  const part = (g, zone, arm = 0) => {
    const c = new THREE.BufferGeometry(),
      n = g.attributes.position.count;
    c.setAttribute('position', g.attributes.position);
    c.setAttribute('normal', g.attributes.normal);
    c.setAttribute(
      'aZone',
      new THREE.BufferAttribute(
        new Float32Array(n * 2).map((_, i) => (i % 2 ? arm : zone)),
        2,
      ),
    );
    c.setIndex(g.index);
    return c;
  };
  const body = mergeGeometries([
    part(new THREE.CylinderGeometry(0.17, 0.235, 0.56, 6, 1).translate(0, 0.3, 0), 0),
    part(new THREE.SphereGeometry(0.155, 7, 5).translate(0, 0.72, 0.01), 1),
    part(new THREE.SphereGeometry(0.172, 7, 2, 0, 6.3, 0, 1.45).rotateX(-0.35).translate(0, 0.735, -0.015), 2),
    ...[-1, 1].map((k) =>
      part(
        new THREE.CylinderGeometry(0.05, 0.06, 0.42, 4, 1, true).rotateZ(k * -0.35).translate(k * 0.27, 0.34, 0.04),
        0,
        k,
      ),
    ),
  ]);
  const r = rng(77),
    seats = [];
  for (let row = 0; row < IN.rows; row++) {
    const L = loop(0.3 + row * IN.depth + 0.46),
      y = IN.first + row * IN.rise;
    for (let k = 0; k < L.length; k++) {
      if (k % 6 === 0) continue;
      const a = L[k],
        b = L[(k + 1) % L.length],
        len = Math.hypot(b[0] - a[0], b[1] - a[1]),
        n = Math.floor(len / 0.6);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        if (r() < (lowPower ? 0.5 : 0.09)) continue;
        seats.push([
          a[0] + (b[0] - a[0]) * t,
          y,
          a[1] + (b[1] - a[1]) * t,
          Math.atan2(-(b[1] - a[1]), b[0] - a[0]),
          row,
        ]);
      }
    }
  }
  const mesh = new THREE.InstancedMesh(
    body,
    new THREE.ShaderMaterial({
      uniforms: { uT: time, uHype: hype },
      vertexShader: `attribute vec2 aZone; attribute vec4 aWho; uniform float uT, uHype; varying vec3 vC;
      vec3 pick(float h){ return h < .2 ? vec3(.80, .52, .33) : h < .5 ? vec3(.55, .29, .15) : h < .8 ? vec3(.36, .17, .08) : vec3(.16, .07, .035); }
      void main(){ vec3 p = position; float s = aWho.x, up = clamp(uHype * 1.7 - s * .55, 0., 1.), beat = abs(sin(uT * (6. + s * 2.) + s * 40.));
        if (aZone.y != 0.) { p.y += up * (.36 + .10 * beat); p.x += aZone.y * up * .02; }
        p.y += up * beat * .24 + sin(uT * 1.3 + s * 30.) * .006; p.x += sin(uT * .9 + s * 50.) * .014 * p.y;
        vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.); vec3 n = normalize(mat3(instanceMatrix) * normal);
        vec3 c = aZone.x < .5 ? instanceColor : aZone.x < 1.5 ? pick(aWho.y) : mix(vec3(.018, .012, .010), vec3(.20, .09, .03), step(.8, aWho.z));
        float lit = max(dot(n, normalize(vec3(-.80, .62, .34))), 0.), sunny = smoothstep(-6., 14., w.x) * (1. - smoothstep(8., 12., aWho.w)); 
        vC = c * (vec3(.34, .36, .50) * (.75 + .35 * n.y) + vec3(1.15, .80, .50) * lit * (.18 + .82 * sunny)) * (1. - .28 * smoothstep(6., 14., aWho.w)); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: 'varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 1.);\n#include <colorspace_fragment>\n}',
    }),
    seats.length,
  );
  const who = new Float32Array(seats.length * 4),
    o = new THREE.Object3D(),
    c = new THREE.Color(),
    shirts = [
      '#ffb81c',
      '#7a5cf0',
      '#f4f1e8',
      '#f4f1e8',
      '#e2483a',
      '#35b4d8',
      '#1e9e8f',
      '#f07aa8',
      '#2f6fd0',
      '#ffd98a',
      '#22375c',
    ];
  seats.forEach(([x, y, z, a, row], i) => {
    o.position.set(x, y, z);
    o.rotation.y = a + (r() - 0.5) * 0.5;
    o.scale.setScalar(0.92 + r() * 0.2);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, c.set(shirts[Math.floor(r() * shirts.length)]));
    who.set([r(), r(), r(), row], i * 4);
  });
  body.setAttribute('aWho', new THREE.InstancedBufferAttribute(who, 4));
  mesh.frustumCulled = false;
  mesh.material.defines = { USE_INSTANCING_COLOR: '' };
  group.add(mesh);
  return free(mesh);
}

function city(group, { time, haze, lowPower }) {
  const r = rng(4242),
    H = 118,
    list = [];
  for (let ring = 0; ring < 4; ring++) {
    const n = [16, 30, 44, 56][ring];
    for (let i = 0; i < n; i++) {
      const a = ((i + r() * 0.7) / n) * Math.PI * 2,
        d = [48, 82, 124, 172][ring] * (0.92 + r() * 0.22),
        w = 11 + r() * 12,
        z = 11 + r() * 12,
        top = [-34, -14, 2, 10][ring] + r() * [24, 34, 40, 44][ring] * (r() < 0.25 ? 1.5 : 0.8);
      list.push([Math.sin(a) * d * 0.95, Math.cos(a) * d * 1.05, w, z, top, r()]);
    }
  }
  const fogged = `float f = smoothstep(50., 230., distance(cameraPosition, vW)); c = mix(c, uHaze * .85, f * .8);`,
    U = { uT: time, uHaze: { value: new THREE.Color(haze) } };
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    new THREE.ShaderMaterial({
      uniforms: U,
      vertexShader:
        'attribute float aSeed; varying vec3 vW, vN; varying float vS, vTop; void main(){ vec4 w = instanceMatrix * vec4(position, 1.); vW = w.xyz; vN = normal; vS = aSeed; vTop = (instanceMatrix * vec4(0., 1., 0., 1.)).y; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 vW, vN; varying float vS, vTop; uniform float uT; uniform vec3 uHaze;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5); }
      void main(){ vec3 base = mix(vec3(.018, .024, .060), vec3(.045, .035, .085), vS); vec3 c = base * (.7 + .5 * abs(vN.x));
        if (abs(vN.y) < .5) { float u = abs(vN.x) > .5 ? vW.z : vW.x; vec2 g = vec2(u / mix(1.5, 2.6, vS), vW.y / 3.1), i = floor(g), q = fract(g); float k = h(i + vS * 91.), floorOn = step(.34, h(vec2(i.y, vS * 17.)));
          float on = step(mix(.62, .84, vS), k) * floorOn, w = smoothstep(.14, .20, q.x) * smoothstep(.86, .80, q.x) * smoothstep(.22, .28, q.y) * smoothstep(.80, .74, q.y);
          float far = smoothstep(.22, .75, max(fwidth(g.x), fwidth(g.y))); w = mix(w, .38, far); on = mix(on, .16, smoothstep(.5, 1.4, max(fwidth(g.x), fwidth(g.y))));
          vec3 lamp = k > .93 ? vec3(.45, .85, 1.) : k > .86 ? vec3(1., .42, .62) : vec3(1., .72, .36); c += lamp * on * w * (.30 + .45 * h(i + 5.)) + base * w * .6;
          c += vec3(.55, .24, .10) * exp((-vW.y - ${H}.) * .045) * .8; if (vTop - vW.y < .9 && vS > .72) c += vec3(1., .30, .62); else if (vTop - vW.y < .9 && vS < .16) c += vec3(.20, .75, 1.); }
        ${fogged} gl_FragColor = vec4(c, 1.);\n#include <colorspace_fragment>\n}`,
    }),
    list.length,
  );
  const o = new THREE.Object3D(),
    seed = new Float32Array(list.length);
  list.forEach(([x, z, w, d, top, s], i) => {
    o.position.set(x, -H, z);
    o.scale.set(w, top + H, d);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    seed[i] = s;
  });
  mesh.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
  mesh.frustumCulled = false;
  const streets = new THREE.Mesh(
    new THREE.PlaneGeometry(520, 520).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: U,
      vertexShader:
        'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 vW; uniform float uT; uniform vec3 uHaze; float road(float a, float b, float s){ float d = abs(fract(a / 34.) - .5) * 34.; float lane = smoothstep(4., 2.5, d), car = step(.62, fract(b / 9. + s * uT * .9 + floor(a / 34.) * .37)) * smoothstep(2.6, 1.6, d); return lane * .28 + car * .9; }
      void main(){ vec3 c = vec3(.02, .02, .05) + vec3(1., .55, .22) * road(vW.x, vW.z, 1.) + vec3(1., .70, .45) * road(vW.z, vW.x, -1.); ${fogged} gl_FragColor = vec4(c, 1.);\n#include <colorspace_fragment>\n}`,
    }),
  );
  streets.position.y = -H;
  // soft halos around the floodlights, and red lights on the tallest towers
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const x = cv.getContext('2d'),
    gr = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, '#fff');
  gr.addColorStop(0.25, '#ffffff60');
  gr.addColorStop(1, '#ffffff00');
  x.fillStyle = gr;
  x.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(cv);
  const glow = (color, opacity) =>
      new THREE.SpriteMaterial({
        map,
        color,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
        transparent: true,
      }),
    warm = glow('#ffdca0', 0.55),
    red = glow('#ff3b30', 0.9);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const p = new THREE.Sprite(warm);
      p.position.set(sx * 12.3, 9.6, sz * 13);
      p.scale.setScalar(4.2);
      group.add(p);
    }
  if (!lowPower)
    for (const [bx, bz, , , top] of [...list].sort((a, b) => b[4] - a[4]).slice(0, 16)) {
      const p = new THREE.Sprite(red);
      p.position.set(bx, top + 1.6, bz);
      p.scale.setScalar(4.5);
      p.onBeforeRender = () => {
        red.opacity = 0.35 + 0.65 * Math.max(0, Math.sin(time.value * 2.4));
      };
      group.add(p);
    }
  group.add(mesh, streets);
  return free(mesh, streets, map, warm, red);
}

/** sky.top, cloud and glow are linear colours; tone tints the court (r, g, b, saturation); dust is the colours of the ground when it flies up, on the court and around it; ground is
 *  how those two sound (audio.js), how much dust and grit they give (0 to 1), and the mark a ball or a shoe leaves. */
export const LOOKS = {
  harbour: {
    haze: '#c9ecec',
    fog: [42, 165],
    hemi: ['#d6f0ff', '#b98a63', 2.1],
    sun: ['#ffe9c4', 2.5, [-0.62, 0.88, 0.3]],
    tone: [1.06, 0.97, 0.97, 0.88],
    shade: ['#062a33', 0.42],
    net: ['#123c3a', '#c98d50'],
    dust: [
      ['#9be0bd', '#e9fff4'],
      ['#f0a58c', '#ffe0d4'],
    ],
    ground: [
      { sound: 'hard', dust: 0.42, grit: 0.3, mark: '#0c3a2c', markA: 0.16 },
      { sound: 'hard', dust: 0.45, grit: 0.3, mark: '#5a1c10', markA: 0.16 },
    ],
    sky: { top: [0.095, 0.46, 0.8], cloud: [1, 0.985, 0.955, 0.92], glow: [0, 0, 0], dir: [0, 1, 0] },
    extras: water,
  },
  terraces: {
    haze: '#dcebd8',
    fog: [52, 215],
    hemi: ['#e4f2ff', '#8a8a4a', 2.05],
    sun: ['#ffe2b4', 2.6, [-0.7, 0.72, -0.34]],
    tone: [0.98, 0.98, 0.98, 0.94],
    shade: ['#2a1408', 0.4],
    net: ['#26301c', '#cfae5c'],
    dust: [
      ['#f0a07c', '#ffd9c2'],
      ['#b9d97a', '#f2f7d8'],
    ],
    ground: [
      { sound: 'clay', dust: 1, grit: 1, mark: '#ffe3cf', markA: 0.34 },
      { sound: 'grass', bits: ['#5d8f2c', '#86b545'], dust: 0.4, grit: 0.7, mark: '#39551c', markA: 0.2 },
    ],
    sky: { top: [0.17, 0.49, 0.74], cloud: [1, 0.98, 0.93, 0.95], glow: [0.5, 0.36, 0.16], dir: [-0.7, 0.35, -0.6] },
  },
  rooftop: {
    bounce: 1.7,
    far: false,
    line: 0.82,
    haze: '#4a3f86',
    fog: [70, 260],
    hemi: ['#b9c4ff', '#54608c', 1.75],
    sun: ['#fff0d6', 2.3, [-0.5, 1, 0.42]],
    tone: [1, 1, 1, 0.95],
    shade: ['#050a24', 0.5],
    net: ['#0b1330', '#dfe3ea'],
    dust: [
      ['#8fb4ff', '#ffffff'],
      ['#7fe6e0', '#ffffff'],
    ],
    ground: [
      { sound: 'hard', dust: 0.42, grit: 0.3, mark: '#050a24', markA: 0.22 },
      { sound: 'hard', dust: 0.42, grit: 0.3, mark: '#050a24', markA: 0.22 },
    ],
    sky: {
      top: [0.008, 0.013, 0.06],
      cloud: [0.16, 0.09, 0.26, 0.5],
      glow: [0.1, 0.1, 0.16],
      dir: [0.42, 0.34, -0.84],
      stars: 0.9,
    },
    extras: city,
  },
  stadium: {
    far: false,
    haze: '#ffcfa4',
    fog: [90, 520],
    hemi: ['#dfe2ff', '#7f8f58', 2.0],
    sun: ['#ffd0a0', 2.7, [-0.8, 0.62, 0.34]],
    tone: [1, 1, 1, 0.94],
    shade: ['#0a2412', 0.42],
    net: ['#16241c', '#1d3a5f'],
    dust: [
      ['#d9efb0', '#ffffff'],
      ['#a9d6b8', '#ffffff'],
    ],
    ground: [
      { sound: 'grass', bits: ['#6f9c35', '#97bf55', '#c9b777'], dust: 0.5, grit: 0.9, mark: '#3d4a16', markA: 0.22 },
      { sound: 'grass', bits: ['#2f7d4b', '#55a56d'], dust: 0.45, grit: 0.9, mark: '#123a24', markA: 0.2 },
    ],
    sky: { top: [0.13, 0.25, 0.6], cloud: [1, 0.62, 0.5, 0.75], glow: [0.75, 0.38, 0.12], dir: [-0.8, 0.22, 0.34] },
    extras: crowd,
  },
};
