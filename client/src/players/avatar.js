// Turns an avatar code into one skinned mesh by merging the chosen parts.
import * as THREE from 'three';
import { COATS, COLORS, HAIR, SKIN, SPECIES, decode } from '../../../shared/avatar.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lowPower } from '../app/device.js';

const HAIRS = [null, 'crop', 'bob', 'bun', 'pony', 'long', 'curly', 'spiky', 'hijab'],
  HATS = [null, 'visor', 'cap', 'capback', 'headband', 'bucket'],
  FACES = ['smile', 'grin', 'cool'],
  EYES = [null, 'round', 'sun', 'sport'],
  TOPS = ['tank', 'tee', 'long'],
  BOTTOMS = ['shorts', 'skirt', 'pants'],
  BEARDS = [null, 'moustache', 'full'];

const ZONES = 12;
let parts = null,
  rig = null;

const cache = new Map();
export function prepareAvatars(gltf) {
  parts = {};
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    parts[o.name.replace(/_\d+$/, '')] = o.geometry; // the loader renames the racket mesh, since a bone has that name too
    rig ??= o.skeleton;
  });
  addHalves();
  cache.clear();
  const f = parts.hair_crop;
  f.computeBoundingBox();
  const c = f.boundingBox;
  skull = {
    y: (rig.bones.find((b) => b.name === 'head').getWorldPosition(new THREE.Vector3()).y + c.max.y) / 2 - 0.005,
    z: (c.min.z + c.max.z) / 2,
    r: ((c.max.x - c.min.x) / 2) * 0.95,
  };
}

export const rigSource = () => rig;
// A joint skinned to two bones caves in when it bends far. Each one gets a third bone that turns half as much,
// and the skin right at the joint follows that one, so a bent elbow or knee keeps its thickness.
export const HALVES = ['L', 'R'].flatMap((s) =>
  [
    ['arm', ['clav' + s, 'chest']],
    ['fore', ['arm' + s]],
    ['hand', ['fore' + s]],
    ['leg', ['hips', 'spine']],
    ['shin', ['leg' + s]],
    ['foot', ['shin' + s]],
  ].map(([c, from]) => [`half_${c}${s}`, c + s, from]),
);

function addHalves() {
  if (rig.bones.some((b) => b.name === HALVES[0][0])) return;
  const at = (n) => rig.bones.findIndex((b) => b.name === n),
    J = [];
  for (const [name, child, from] of HALVES) {
    const c = at(child),
      src = rig.bones[c],
      b = new THREE.Bone();
    b.name = name;
    b.position.copy(src.position);
    src.parent.add(b);
    rig.bones.push(b);
    rig.boneInverses.push(rig.boneInverses[c].clone());
    J.push([rig.bones.length - 1, c, from.map(at)]);
  }
  const E = 0.15,
    done = new Map();
  for (const g of Object.values(parts)) {
    const I = g.attributes.skinIndex,
      W = g.attributes.skinWeight;
    if (done.has(I)) {
      [g.attributes.skinIndex, g.attributes.skinWeight] = done.get(I);
      continue;
    }
    const ni = new Uint8Array(I.count * 4),
      nw = new Uint16Array(I.count * 4),
      w = new Float32Array(rig.bones.length);
    for (let v = 0; v < I.count; v++) {
      w.fill(0);
      for (let k = 0; k < 4; k++) w[I.getComponent(v, k)] += W.getComponent(v, k);
      for (const [h, c, from] of J) {
        let p = 0;
        for (const f of from) p += w[f];
        const s = p + w[c];
        if (p < 0.01 || w[c] < 0.01) continue;
        const d = (w[c] - p) / s,
          m = (Math.sqrt(1 + E * E) - Math.sqrt(d * d + E * E)) * s;
        w[h] = m;
        w[c] -= m / 2;
        for (const f of from) w[f] *= (p - m / 2) / p;
      }
      const top = [];
      for (let j = 0; j < w.length; j++) if (w[j] > 0.002) top.push(j);
      top.sort((a, b) => w[b] - w[a]);
      top.length = Math.min(4, top.length);
      let sum = 0;
      for (const j of top) sum += w[j];
      top.forEach((j, k) => {
        ni[v * 4 + k] = j;
        nw[v * 4 + k] = Math.round((w[j] / sum) * 65535);
      });
    }
    const A = [new THREE.BufferAttribute(ni, 4), new THREE.BufferAttribute(nw, 4, true)];
    done.set(I, A);
    [g.attributes.skinIndex, g.attributes.skinWeight] = A;
  }
}

/** Hats sit on heads, not on top of tall hair or ears. */
function outfit(a, racket) {
  const human = a.base === 0,
    covers = [2, 3, 5].includes(a.hat);
  let hair = a.hair,
    hat = a.hat;
  if (hair === 8) hat = 0;
  if (covers && [3, 6, 7].includes(hair)) hair = hair === 3 ? 2 : 1;
  const L = [`body_${SPECIES[a.base]}`, 'bands', 'shoes', `top_${TOPS[a.top]}`, `bot_${BOTTOMS[a.bottom]}`];
  if (racket) L.push('racket');
  if (human) {
    L.push(`face_${FACES[a.face]}`);
    if (hair) L.push(`hair_${HAIRS[hair]}`);
    if (a.beard && a.hair !== 8) L.push(`beard_${BEARDS[a.beard]}`);
    if (hat) L.push(`hat_${HATS[hat]}`);
    if (a.eyewear) L.push(`eyewear_${EYES[a.eyewear]}`);
  } else L.push(`head_${SPECIES[a.base]}`);
  return L;
}

/** How far out a hat is in each direction from the middle of the head, so hair can be tucked in under it. Brims, and the part of a cap buried in the head, do not count. */
const AZ = 48,
  EL = 40;

let skull = null;
const polar = (x, y, z) => {
  y -= skull.y;
  z -= skull.z;
  const r = Math.hypot(x, y, z);
  return [
    Math.floor(((Math.atan2(x, z) / (Math.PI * 2) + 1) % 1) * AZ) % AZ,
    Math.min(EL - 1, Math.floor((Math.asin(y / (r || 1)) / Math.PI + 0.5) * EL)),
    r,
  ];
};

function cover(p) {
  const a = p.attributes.position,
    I = p.index.array,
    m = new Float32Array(AZ * EL),
    N = 5;
  for (let i = 0; i < I.length; i += 3)
    for (let u = 0; u <= N; u++)
      for (let v = 0; v <= N - u; v++) {
        const k = [1 - (u + v) / N, u / N, v / N];
        let x = 0,
          y = 0,
          z = 0;
        for (let j = 0; j < 3; j++) {
          x += a.getX(I[i + j]) * k[j];
          y += a.getY(I[i + j]) * k[j];
          z += a.getZ(I[i + j]) * k[j];
        }
        const [q, e, r] = polar(x, y, z),
          n = q * EL + e;
        if (r > m[n] && r < skull.r * 1.12) m[n] = r;
      }
  return m.map((r) => (r < skull.r * 0.94 ? 9 : r - 0.012));
}

function tuck(p, hat) {
  const a = p.attributes.position,
    out = new Float32Array(a.count * 3);
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i),
      y = a.getY(i),
      z = a.getZ(i),
      [q, e, r] = polar(x, y, z),
      lim = hat[q * EL + e],
      k = r > lim && r < skull.r * 1.5 ? lim / r : 1;
    out[i * 3] = x * k;
    out[i * 3 + 1] = skull.y + (y - skull.y) * k;
    out[i * 3 + 2] = skull.z + (z - skull.z) * k;
  }
  return new THREE.BufferAttribute(out, 3);
}

export function avatarGeometry(code, racket = true) {
  const list = outfit(decode(code), racket),
    key = list.join();
  let g = cache.get(key);
  if (g) return g;
  const hat = list.find((n) => /hat_(cap|capback|bucket)/.test(n)),
    brim = hat ? cover(parts[hat]) : null;
  g = mergeGeometries(
    list.map((n) => {
      const p = parts[n];
      if (!p) throw new Error(`missing part ${n}`);
      const c = new THREE.BufferGeometry();
      for (const k of ['position', 'normal', 'color', 'uv', 'skinIndex', 'skinWeight'])
        c.setAttribute(k, p.attributes[k]);
      if (brim && n.startsWith('hair_')) c.setAttribute('position', tuck(p, brim));
      c.setIndex(p.index);
      return c;
    }),
  );
  if (cache.size > 40) {
    const [k, old] = cache.entries().next().value;
    cache.delete(k);
    old.dispose();
  }
  cache.set(key, g);
  return g;
}

const lin = (h) => new THREE.Color(h);
export function setColors(material, code, shirt) {
  const a = decode(code),
    u = material.userData.u,
    set = (i, h) => u.uPal.value[i].copy(lin(h));
  const [, shirtI, trim, bot, shoe, skin, hair, hat, band, racket, white] = Array.from({ length: ZONES }, (_, i) => i);
  set(shirtI, shirt);
  set(trim, COLORS[a.trim]);
  set(bot, COLORS[a.bottomc]);
  set(shoe, COLORS[a.shoes]);
  set(skin, SKIN[a.skin]);
  set(hair, HAIR[a.hairc]);
  set(hat, COLORS[a.hatc]);
  set(band, COLORS[a.band]);
  set(racket, COLORS[a.racket]);
  set(white, '#ffffff');
  const c = COATS[a.coat];
  u.uCoat.value.set(...(c ? lin(c).toArray() : [0, 0, 0]), c ? 1 : 0);
  u.uPat.value = a.pattern;
}

/**
 * One material for the whole player. Skin glows a little where light turns to shade, cloth has a soft edge and a fine knit,
 * hair and shoes shine. `envMap` is the light arriving from the place around the player; without it the plain sky light is used.
 */
const FINE = !lowPower;
export function avatarMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0 });
  const u = (m.userData.u = {
    uPal: { value: Array.from({ length: ZONES }, () => new THREE.Color(1, 1, 1)) },
    uCoat: { value: new THREE.Vector4() },
    uPat: { value: 0 },
  });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform vec3 uPal[${ZONES}]; uniform vec4 uCoat; varying vec4 vShirt;`,
      )
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
        { int zone = int(uv.x * 16.); vec3 base = vColor.rgb / .82; vShirt = vec4(position, float(zone));
          if (zone == 0 || zone == 11) { if (zone == 11 && uCoat.a > .5) { float l = dot(base, vec3(.3, .55, .15)); base = mix(uCoat.rgb * min(l / .16, 1.35), vec3(l), smoothstep(.34, .8, l)); } vColor.rgb = base; }
          else vColor.rgb = base * uPal[zone]; }`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec4 vShirt; uniform vec3 uPal[${ZONES}]; uniform int uPat; float cloth, skin, hair, fur, shine;
        float knit(vec3 p) { return sin(p.y * 900.) * sin((p.x + p.z) * 900.); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        int zone = int(vShirt.w + .5); cloth = float(zone == 1 || zone == 2 || zone == 3 || zone == 7 || zone == 8); skin = float(zone == 5); hair = float(zone == 6); fur = float(zone == 11); shine = float(zone == 4 || zone == 9);
        if (zone == 1 && uPat > 0) { vec3 q = vShirt.xyz; float k = 0., e = .0035;
          if (uPat == 1) k = smoothstep(.108 - e, .108 + e, abs(q.x)) * (1. - smoothstep(.136, .136 + e, abs(q.x))) * step(q.y, 1.12);
          else if (uPat == 2) k = smoothstep(-.12, .12, sin(q.y * 78.)) * step(abs(q.x), .19);
          else if (uPat == 3) { float d = abs((q.x * .82 + (q.y - .97) * .57)); k = 1. - smoothstep(.036 - e, .036 + e, d); }
          else k = (1. - smoothstep(.040 - e, .040 + e, abs(q.y - 1.0))) * step(abs(q.x), .185);
          float shade = dot(vColor.rgb, vec3(1.)) / max(.01, dot(uPal[1], vec3(1.))); diffuseColor.rgb = mix(diffuseColor.rgb, uPal[2] * shade, k); }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = zone == 0 ? .28 : cloth * .92 + skin * .52 + hair * .46 + fur * .80 + shine * .38 + float(zone == 10) * .7;',
      )
      .replace(
        '#include <normal_fragment_maps>',
        FINE
          ? `#include <normal_fragment_maps>
        { float k = 1. - smoothstep(.0008, .0030, fwidth(vShirt.y) + fwidth(vShirt.x)); if (cloth > .5 && k > 0.) { float h = knit(vShirt.xyz) * .00042 * k; vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1); normal = normalize(abs(det) * normal + sign(det) * (dFdx(h) * r1 + dFdy(h) * r2)); } }`
          : '#include <normal_fragment_maps>',
      )
      .replace(
        '#include <lights_fragment_begin>',
        `#include <lights_fragment_begin>
        #ifdef USE_ENVMAP
          irradiance *= .42;
        #endif`,
      )
      .replace(
        '#include <lights_fragment_maps>',
        `
        vec3 sky = irradiance;
        #include <lights_fragment_maps>
        #ifdef USE_ENVMAP
          vec3 around = irradiance - sky; irradiance = sky + mix(around, vec3(dot(around, vec3(.3, .5, .2))), .2 + .4 * skin); // coloured courts should tint faces, not dye them
        #endif`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
        float ndv = saturate(dot(normalize(vViewPosition), normal)), rim = pow(1. - ndv, 3.), up = .35 + .65 * saturate(normal.y + .4);
        #if NUM_DIR_LIGHTS > 0
          float ndl = dot(normal, directionalLights[0].direction); outgoingLight += skin * diffuseColor.rgb * vec3(.20, .06, .035) * smoothstep(-.35, .10, ndl) * (1. - smoothstep(.05, .55, ndl));
        #endif
        outgoingLight += (cloth * .55 + fur * .7) * diffuseColor.rgb * pow(1. - ndv, 2.) * up + rim * vec3(.24, .28, .27) * up * (cloth * .35 + skin * .6 + hair * .7 + fur * .8 + shine);
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'avatar3';
  return m;
}

let blob = null;
/** A soft shadow where a foot meets the ground. */
export function footShadow() {
  if (!blob) {
    const N = 64,
      d = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const r = Math.min(1, Math.hypot(x - 31.5, y - 31.5) / 31.5);
        d[(y * N + x) * 4 + 3] = 255 * (1 - r) ** 1.7;
      }
    const t = new THREE.DataTexture(d, N, N);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    blob = { g: new THREE.PlaneGeometry(0.3, 0.42).rotateX(-Math.PI / 2), t };
  }
  const m = new THREE.Mesh(
    blob.g,
    new THREE.MeshBasicMaterial({
      map: blob.t,
      color: '#0a1c20',
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  m.renderOrder = 4;
  return m;
}
