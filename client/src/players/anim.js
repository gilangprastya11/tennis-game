// Recorded human motion: loading, sampling and mixing poses. No three.js objects
// here, just arrays, so a dozen players cost next to nothing.
// A pose is { p: [x, y, z] of the hips, q: Float32Array(4 per bone) } with parent-relative rotations.
export const BONES = [
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  ...['L', 'R'].flatMap((s) => ['clav', 'arm', 'fore', 'hand', 'leg', 'shin', 'foot', 'toe'].map((b) => b + s)),
];

export const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
const N = BONES.length,
  FLIP = BONES.map((n) => (/[LR]$/.test(n) && n !== 'L' ? B[n.slice(0, -1) + (n.endsWith('L') ? 'R' : 'L')] : B[n]));

export const newPose = () => {
  const q = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) q[i * 4 + 3] = 1;
  return { p: new Float32Array(3), q };
};

let clips = null;
export function loadClips(buffer) {
  const len = new DataView(buffer).getUint32(0, true),
    head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, len))),
    data = new Int16Array(buffer, 4 + len);
  if (head.bones.join() !== BONES.join()) throw new Error('motion file does not match the skeleton');
  clips = {};
  for (const [k, c] of Object.entries(head.clips))
    clips[k] = { ...c, d: data.subarray(c.at, c.at + c.n * (3 + N * 4)), dur: (c.n - 1) / c.fps };
  return clips;
}

export const clip = (n) => clips[n];
/** Pose of a clip at a time in seconds. Loops wrap; others hold their ends. */
export function sample(name, time, out, mirror = false) {
  const c = clips[name],
    W = 3 + N * 4;
  let f = time * c.fps;
  if (c.loop) {
    f %= c.n - 1;
    if (f < 0) f += c.n - 1;
  } else f = Math.max(0, Math.min(c.n - 1, f));
  const i = Math.min(c.n - 2, Math.floor(f)),
    t = f - i,
    a = i * W,
    b = a + W,
    d = c.d;
  for (let k = 0; k < 3; k++) out.p[k] = (d[a + k] + (d[b + k] - d[a + k]) * t) / 8192;
  for (let j = 0; j < N; j++) {
    const o = a + 3 + j * 4,
      r = b + 3 + j * 4;
    let x = d[o] + (d[r] - d[o]) * t,
      y = d[o + 1] + (d[r + 1] - d[o + 1]) * t,
      z = d[o + 2] + (d[r + 2] - d[o + 2]) * t,
      w = d[o + 3] + (d[r + 3] - d[o + 3]) * t;
    const l = 1 / Math.hypot(x, y, z, w);
    const e = (mirror ? FLIP[j] : j) * 4;
    out.q[e] = x * l;
    out.q[e + 1] = (mirror ? -y : y) * l;
    out.q[e + 2] = (mirror ? -z : z) * l;
    out.q[e + 3] = w * l;
  }
  if (mirror) out.p[0] = -out.p[0];
  return out;
}

export function copyPose(o, a) {
  o.p.set(a.p);
  o.q.set(a.q);
  return o;
}

/** o = a moved toward b. weight: a number, or a function of the bone index. */
export function mix(o, a, b, w) {
  const fn = typeof w === 'function',
    h = fn ? w(0) : w;
  for (let k = 0; k < 3; k++) o.p[k] = a.p[k] + (b.p[k] - a.p[k]) * h;
  for (let j = 0; j < N; j++) qmix(o.q, a.q, b.q, j * 4, fn ? w(j) : w);
  return o;
}

function qmix(o, a, b, e, w) {
  const s = a[e] * b[e] + a[e + 1] * b[e + 1] + a[e + 2] * b[e + 2] + a[e + 3] * b[e + 3] < 0 ? -w : w,
    u = 1 - w,
    x = a[e] * u + b[e] * s,
    y = a[e + 1] * u + b[e + 1] * s,
    z = a[e + 2] * u + b[e + 2] * s,
    q = a[e + 3] * u + b[e + 3] * s,
    l = 1 / (Math.hypot(x, y, z, q) || 1);
  o[e] = x * l;
  o[e + 1] = y * l;
  o[e + 2] = z * l;
  o[e + 3] = q * l;
}
