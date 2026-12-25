// Opened as /?lab by tools/lab.js: draws characters doing things, for checking motion by eye and by number.
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as THREE from 'three';
import { prepareCharacters } from '../players/body.js';
import { Character } from '../players/character.js';

const lo = new URLSearchParams(location.search).has('lo') ? '-lo' : '';
const [g, m] = await Promise.all([
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`/assets/characters${lo}.glb`),
  fetch('/assets/motion.bin').then((r) => r.arrayBuffer()),
]);

prepareCharacters(g, m);
const cv = document.createElement('canvas'),
  r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true }),
  s = new THREE.Scene();

s.background = new THREE.Color('#b9d8d6');
r.shadowMap.enabled = true;
s.add(new THREE.HemisphereLight('#d6f0ff', '#b98a63', 2.1));
const sun = new THREE.DirectionalLight('#ffe9c4', 2.5);
sun.position.set(-3, 6, 4);
sun.castShadow = true;
sun.shadow.normalBias = 0.02;
s.add(sun);
const fl = new THREE.Mesh(
  new THREE.PlaneGeometry(200, 200, 1, 1).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: '#4c9a76' }),
);

fl.receiveShadow = true;
s.add(fl, new THREE.GridHelper(40, 80, '#ffffff', '#6fb495'));
s.children.at(-1).position.y = 0.002;
const ball = new THREE.Mesh(new THREE.SphereGeometry(0.09), new THREE.MeshBasicMaterial({ color: '#eaff3a' }));
s.add(ball);
/** scene: { avatar, path(t) -> {x,z,vx,vz}, opt(t, c), before(c), from, to, shots, view: angle } */
window.lab = (sc) => {
  const W = sc.w ?? 230,
    H = sc.h ?? 300,
    n = sc.shots ?? 12,
    views = sc.views ?? [0.5, Math.PI / 2],
    cols = sc.cols ?? n,
    rows = Math.ceil(n / cols);
  r.setSize(W * cols, H * rows * views.length, false);
  r.setScissorTest(true);
  const c = new Character(sc.avatar ?? 'ayu', 0);
  c.heading = c.yaw = 0;
  c.seed = 1;
  c.phase = 0;
  s.add(c.root);
  const P = new Function('t', `return ${sc.path ?? '({x:0,z:0,vx:0,vz:0})'}`),
    O = new Function('t', 'c', 'V', `return ${sc.opt ?? '({})'}`);
  const V = (x, y, z) => new THREE.Vector3(x, y, z),
    ev = sc.events ?? [];
  let done = 0;
  const cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 100);
  const log = { slide: [], pull: [], jerk: [], elbow: [], gap: 0, hit: null, frames: 0 };
  const prev = {},
    dt = 1 / 60,
    wp = V(0, 0, 0);
  let shot = 0;
  const N = Math.round(((sc.to ?? 2) + 1) * 60),
    from = sc.from ?? 0,
    span = (sc.to ?? 2) - from;
  for (let i = 0; i <= N; i++) {
    const t = -1 + i * dt;
    for (; done < ev.length && ev[done].at <= t; done++) {
      const e = ev[done];
      if (e.swing) c.swing = { ...e.swing, c: e.swing.c ? V(...e.swing.c) : null };
      if (e.mood) {
        c.mood = 'x';
        c.setMood(e.mood, t + 20);
        if (e.variant !== undefined) c.variant = e.variant;
      }
      if (e.sit !== undefined) c.sit = e.sit;
    }
    const o = O(t, c, V);
    c.update(P(t), t, dt, t + 20, o);
    if (o.y) c.root.position.y = o.y;
    c.root.updateMatrixWorld(true);
    ball.visible = !!o.ball;
    if (o.ball) ball.position.copy(o.ball);
    if (sc.poses) strike(c, sc.poses[Math.min(shot, sc.poses.length - 1)], log); // extreme poses instead of motion
    if (t >= 0) {
      // how smooth, how planted, how far from the ball
      log.frames++;
      if (t > 0.5) for (const f of ['L', 'R']) if (c.feet[f].pin) log.pull.push(c.feet[f].corr.length());
      for (const f of ['L', 'R']) {
        c.b['foot' + f].getWorldPosition(wp);
        const p = prev[f];
        if (p && wp.y < 0.108 * c.size && p.y < 0.108 * c.size) log.slide.push(Math.hypot(wp.x - p.x, wp.z - p.z) / dt);
        prev[f] = wp.clone();
      }
      for (const k of ['handR', 'handL', 'head', 'foreR', 'shinL']) {
        c.b[k].getWorldPosition(wp);
        const q = (prev[k] ??= []);
        q.push(wp.clone());
        if (q.length > 3) q.shift();
        if (q.length === 3) {
          const a = q[2].clone().addScaledVector(q[1], -2).add(q[0]).length() / dt / dt;
          log.jerk.push([k, +t.toFixed(3), a]);
        }
      }
      const h = c.swing?.tHit;
      if (h !== undefined && c.swing.c && Math.abs(t - h) <= dt / 2 + 1e-6) {
        const st = c.b.racket.localToWorld(racketCentre(c));
        log.hit = +st.distanceTo(c.swing.c).toFixed(3);
      }
    }
    if (shot < n && t >= from + (span * shot) / Math.max(1, n - 1) - 1e-6) {
      const col = shot % cols,
        row = Math.floor(shot / cols);
      views.forEach((a, v) => {
        const y = (rows * views.length - 1 - (row * views.length + v)) * H,
          X = W * col,
          d = sc.dist ?? 6.4,
          ty = sc.ty ?? 1.05;
        cam.position.set(c.root.position.x + Math.sin(a) * d, sc.cy ?? 1.7, c.root.position.z + Math.cos(a) * d);
        cam.lookAt(c.root.position.x, ty, c.root.position.z);
        r.setViewport(X, y, W, H);
        r.setScissor(X, y, W, H);
        r.render(s, cam);
      });
      shot++;
    }
  }
  c.dispose();
  const avg = (l) => l.reduce((a, b) => a + b, 0) / (l.length || 1),
    worst = {};
  for (const [k, t, a] of log.jerk) if (!worst[k] || a > worst[k][1]) worst[k] = [t, Math.round(a)];
  return {
    png: cv.toDataURL('image/png'),
    slide: +avg(log.slide).toFixed(3),
    pull: +avg(log.pull).toFixed(3),
    hit: log.hit,
    worst,
    thin: log.thin,
  };
};
/** Bends joints to their limits: pose = { bone: [axis x, y, z, degrees] }. Measures how much of each joint's thickness is left. */
function strike(c, pose, log) {
  for (const [n, b] of Object.entries(c.b)) {
    b.quaternion.identity();
    const p = pose[n];
    if (p) b.quaternion.setFromAxisAngle(new THREE.Vector3(p[0], p[1], p[2]).normalize(), (p[3] * Math.PI) / 180);
    if (n === 'hips') b.position.y = c.restHips ??= b.position.y;
  }
  c.halve();
  c.root.updateMatrixWorld(true);
  if (pose.drop) {
    c.b.hips.position.y -= pose.drop;
  }
  c.root.updateMatrixWorld(true);
  if (c.struck === pose) {
    if (pose.drop) c.b.hips.position.y += 0;
    return;
  }
  c.struck = pose;
  const g = c.mesh.geometry,
    P = g.attributes.position,
    zone = g.attributes.uv,
    bones = c.mesh.skeleton.bones,
    inv = c.mesh.skeleton.boneInverses,
    v = new THREE.Vector3(),
    a = new THREE.Vector3(),
    b = new THREE.Vector3();
  log.thin ??= {};
  for (const [joint, r] of [
    ['foreL', 0.07],
    ['foreR', 0.07],
    ['shinL', 0.09],
    ['shinR', 0.09],
    ['handL', 0.05],
  ]) {
    const i = bones.indexOf(c.b[joint]),
      rest = new THREE.Vector3().setFromMatrixPosition(inv[i].clone().invert());
    c.mesh.worldToLocal(c.b[joint].getWorldPosition(b));
    let lo = 9,
      n = 0;
    for (let k = 0; k < P.count; k++) {
      a.fromBufferAttribute(P, k);
      const d = a.distanceTo(rest);
      if (d > r) continue;
      c.mesh.getVertexPosition(k, v);
      lo = Math.min(lo, v.distanceTo(b) / d);
      n++;
    }
    if (n) log.thin[joint] = Math.min(log.thin[joint] ?? 9, +lo.toFixed(2));
  }
}

function racketCentre() {
  return window.__rc.clone();
}

// strings sit this far along the handle in the racket bone's own rest frame
{
  const G = 0.42,
    a = new THREE.Vector3(-0.735, -0.678, 0);
  window.__rc = new THREE.Vector3(0, 0, 1)
    .multiplyScalar(Math.cos(G))
    .addScaledVector(a, Math.sin(G))
    .normalize()
    .multiplyScalar(0.455);
}
window.__ready = true;
