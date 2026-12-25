// Characters away from the court: shared loading, portraits for custom avatars, and the live preview in the editor.
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as THREE from 'three';
import { lowPower } from '../app/device.js';
import { prepareCharacters } from './body.js';
import { Character } from './character.js';
import { avatarGeometry, setColors } from './avatar.js';

let ready = null;
/** Loads bodies and motion once, for whoever needs them first. */
export function bodies(step = (p) => p) {
  return (ready ??= Promise.all([
    step(
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`/assets/characters${lowPower ? '-lo' : ''}.glb`),
    ),
    step(
      fetch('/assets/motion.bin').then((r) => {
        if (!r.ok) throw new Error('motion');
        return r.arrayBuffer();
      }),
    ),
  ])
    .then(([g, m]) => prepareCharacters(g, m))
    .catch((e) => {
      ready = null;
      throw e;
    }));
}

function set(renderer) {
  renderer.toneMapping = THREE.NoToneMapping;
  const s = new THREE.Scene(),
    sun = new THREE.DirectionalLight('#fff0d8', 2.4),
    back = new THREE.DirectionalLight('#bfe9ff', 1.1);
  sun.position.set(-2.4, 4, 4);
  back.position.set(3, 3, -4);
  s.add(new THREE.HemisphereLight('#e2f4ff', '#a98a70', 2.1), sun, back);
  // a small photo studio: pale walls, a warm window and a floor that bounces a little light
  const room = new THREE.Scene(),
    add = (g, c, ...p) => {
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
      m.position.set(...p);
      room.add(m);
    };
  add(new THREE.BoxGeometry(10, 7, 10), '#a9bcc0', 0, 2.5, 0);
  add(new THREE.BoxGeometry(9.9, 0.1, 9.9), '#a89684', 0, -0.9, 0);
  add(new THREE.BoxGeometry(3.4, 3, 0.1), new THREE.Color(5, 4.6, 4), -2.2, 3.6, 4.8);
  add(new THREE.BoxGeometry(0.1, 3, 3), new THREE.Color(2.2, 2.6, 3), 4.8, 3, -2);
  const P = new THREE.PMREMGenerator(renderer);
  s.userData.env = P.fromScene(room, 0.03).texture;
  P.dispose();
  room.traverse((o) => {
    if (o.isMesh) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
  return s;
}

let booth = null;
const shots = new Map();
/** A head-and-shoulders picture of any look, as a data URL. */
export async function portrait(code, size = 224) {
  const key = `${code}@${size}`;
  if (shots.has(key)) return shots.get(key);
  await bodies();
  if (shots.has(key)) return shots.get(key);
  if (!booth) {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    booth = { r, s: set(r), cam: new THREE.PerspectiveCamera(17, 1, 0.1, 20) };
  }
  const { r, s, cam } = booth,
    c = new Character(code, 0);
  c.mesh.geometry = avatarGeometry(code, false);
  setColors(c.mat, code, '#19a89c');
  c.setLight(s.userData.env);
  c.heading = c.yaw = 0.32;
  c.seed = 1;
  s.add(c.root);
  for (let i = 0; i < 30; i++) c.update({ x: 0, z: 0, vx: 0, vz: 0 }, i / 60, 1 / 60, 5 + i / 60, { face: -0.2 });
  c.root.updateMatrixWorld(true);
  const head = c.b.head.getWorldPosition(new THREE.Vector3()),
    animal = c.av.base > 0,
    y = head.y + (animal ? 0.13 : 0.105) * c.size,
    d = (animal ? 2.95 : 2.75) * c.size;
  cam.position.set(head.x, y + 0.1, head.z + d);
  cam.lookAt(head.x, y, head.z);
  r.setPixelRatio(1);
  r.setSize(size, size, false);
  r.render(s, cam);
  const url = r.domElement.toDataURL('image/webp', 0.9);
  c.dispose();
  if (shots.size > 80) shots.delete(shots.keys().next().value);
  shots.set(key, url);
  return url;
}

export class Stage {
  /** Drag to turn. `focus` 0 shows the whole body, 1 the head. */
  constructor(canvas, code, team = 0) {
    this.canvas = canvas;
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }));
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    r.shadowMap.enabled = true;
    this.s = set(r);
    const sun = this.s.children.find((l) => l.isDirectionalLight);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(1024);
    sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2.6, bottom: -1.4 });
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.86, 0.92, 0.1, 48),
      new THREE.MeshLambertMaterial({ color: '#fffdf2' }),
    );
    pad.position.y = -0.05;
    pad.receiveShadow = true;
    this.s.add(pad);
    this.cam = new THREE.PerspectiveCamera(24, 1, 0.1, 40);
    this.c = new Character(code, team);
    this.c.setLight(this.s.userData.env);
    this.c.heading = this.c.yaw = 0.35;
    this.s.add(this.c.root);
    this.focus = this.z = 0;
    this.t = 0;
    this.last = 0;
    this.on = true;
    let from = null;
    const move = (e) => {
      if (from === null) return;
      this.c.heading += (e.clientX - from) * 0.012;
      from = e.clientX;
    };
    canvas.addEventListener('pointerdown', (e) => {
      from = e.clientX;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', move);
    for (const k of ['pointerup', 'pointercancel'])
      canvas.addEventListener(k, () => {
        from = null;
      });
    const tick = (n) => {
      if (!this.on) return;
      requestAnimationFrame(tick);
      const dt = Math.min(0.05, (n - this.last) / 1000 || 0.016);
      this.last = n;
      this.frame(dt);
    };
    requestAnimationFrame(tick);
  }
  look(code) {
    if (code !== this.c.char) this.c.setLook(code);
  }
  /** A small show, for big changes. */
  act(mood = 'win') {
    this.c.mood = '';
    this.c.setMood(mood, this.t);
    this.until = this.t + 1.5;
  }
  frame(dt) {
    const { canvas: k, c } = this,
      w = k.clientWidth,
      h = k.clientHeight;
    if (!w || !h) return;
    this.t += dt;
    if (this.until && this.t > this.until) {
      this.until = 0;
      c.setMood('idle', this.t);
    }
    c.update({ x: 0, z: 0, vx: 0, vz: 0 }, this.t, dt, this.t, { face: Math.sin(this.t * 0.5) * 0.25 });
    if (this.w !== w || this.h !== h) {
      this.w = w;
      this.h = h;
      this.r.setSize(w, h, false);
    }
    this.z += (this.focus - this.z) * (1 - Math.exp(-7 * dt));
    const z = this.z,
      top = c.top,
      asp = w / h,
      span = (top + 0.42) * (1 - z) + 1.12 * z,
      y =
        (top / 2 - 0.02) * (1 - z) +
        ((this.hy =
          this.hy === undefined
            ? c.b.head.getWorldPosition((this.p ??= new THREE.Vector3())).y
            : this.hy + (c.b.head.getWorldPosition(this.p).y - this.hy) * Math.min(1, dt * 5)) +
          0.1) *
          z;
    const wide = Math.max(1, (1.75 * (1 - z) + 1.08 * z) / (span * asp)),
      d = (span * wide) / 2 / Math.tan((12 * Math.PI) / 180);
    this.cam.aspect = asp;
    this.cam.position.set(0, y + d * 0.1, d);
    this.cam.lookAt(0, y, 0);
    this.cam.updateProjectionMatrix();
    this.r.render(this.s, this.cam);
  }
  dispose() {
    this.on = false;
    this.c.dispose();
    this.r.dispose();
    this.r.forceContextLoss();
  }
}
