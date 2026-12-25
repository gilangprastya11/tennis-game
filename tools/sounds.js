// Builds the game's sounds from open recordings: node tools/sounds.js (needs ffmpeg)
// Sources are public domain or CC0, listed in docs/SOUNDS.md, and are fetched from archive.org the first time.
// Out: client/public/assets/{hits,places}.mp3 and client/src/sounds.json, which says where each clip starts.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
const SR = 44100, RAW = process.env.SOUND_CACHE ?? 'tools/sounds/', OUT = 'client/public/assets/';

const SRC = {
  cedars: ['aporee_53167_60753', 'CedarsTennisResort.mp3'], poznan: ['aporee_18754_21765', 'tennis35.mp3'], heathcote: ['aporee_20115_23423', 'TennisFieldRecording.mp3'], vilnius: ['aporee_54069_61801', 'TenisoKortas.mp3'],
  haggerston: ['aporee_64071_73888', 'HaggerstonR260005220240508223909.mp3'], fukutsu: ['aporee_71475_83387', 'NamasunosatoTennisM.mp3'],
  swings: ['SSE_Library_SPORTS', 'FIELD/SPRTField_Golf swings_CS_USC.mp3'], run: ['Red_Library_Footsteps_3', 'R11-11-Running on Dirt.mp3'], jog: ['Red_Library_Footsteps_1', 'R10-18-Steady Jog on Dirt.mp3'], slide: ['Red_Library_Footsteps_1', 'R10-10-Sliding Steps on Gravel.mp3'],
  golfclap: ['Red_Library_Sports', 'R19-34-Golf Crowd Applauds.mp3'], applause: ['Red_Library_Crowds_Applause', 'R02-06-Medium Crowd Applause.mp3'], roar: ['Red_Library_Crowds_Applause', 'R07-29-Loud Applause and Cheering.mp3'], oohs: ['SSE_Library_CROWDS', 'REACTION/CRWDReac_Crowd reactions; oohs; ahh; cheering; laughing;_CS_USC.mp3'],
  jetty: ['aporee_63004_72471', '240220Oceanhamnenvagor.mp3'], sawah: ['aporee_50167_57241', 'Apikricefieldkachnykejhajcikadyvoda.mp3'], traffic: ['GOLD_TAPE_16_17_18_Ambience', 'G16-19-Medium Perspective City Traffic.mp3'], stands: ['GOLD_TAPE_28_29_30_Crowds', 'G28-18-Noisy Expectant Sports Crowd.mp3'],
};

// A clip is a stack of layers. at: where the impact is in the source (found exactly to the sample); d: length kept;
// g: level against the loudest layer; hp, lp: filters in Hz; rate: pitch and speed; wait: starts later; pre: kept before the impact.
const L = (src, at, g = 1, o = {}) => ({ src, at, g, ...o }), snap = (at, g, o) => L('vilnius', at, g, { hp: 1700, d: 0.07, ...o }), body = (src, at, g, o) => L(src, at, g, { lp: 620, d: 0.13, ...o });
const HITS = {
  // strings: the ring of the racket (heard from the side of the court), the crack of a close one, and its weight
  hit: [
    [L('cedars', 33.486, 1, { d: 0.26 }), snap(155.252, 0.42), body('haggerston', 56.581, 0.5)],
    [L('cedars', 34.921, 1, { d: 0.21 }), snap(324.39, 0.4), body('heathcote', 118.773, 0.5)],
    [L('cedars', 29.144, 1, { d: 0.26 }), snap(70.163, 0.36), body('haggerston', 143.274, 0.5)],
    [L('cedars', 22.152, 1, { d: 0.26 }), snap(123.449, 0.36), body('haggerston', 36.617, 0.5)],
    [L('poznan', 10.875, 1, { d: 0.26 }), snap(442.656, 0.4), body('heathcote', 118.773, 0.45)],
    [L('heathcote', 118.773, 1, { d: 0.24 }), L('cedars', 31.503, 0.6, { d: 0.2 }), snap(138.795, 0.3)],
  ],
  // serves and smashes: lower, harder, with the court answering
  slam: [
    [L('cedars', 34.921, 1, { d: 0.22, rate: 0.9 }), snap(88.788, 0.62), body('haggerston', 56.581, 0.95, { d: 0.18 }), L('poznan', 116.81, 0.45, { d: 0.42 })],
    [L('cedars', 33.486, 1, { d: 0.26, rate: 0.88 }), snap(155.252, 0.6), body('haggerston', 288.202, 0.95, { d: 0.18 }), L('poznan', 63.241, 0.45, { d: 0.42 })],
    [L('heathcote', 118.773, 1, { d: 0.26, rate: 0.93 }), snap(87.895, 0.55), body('haggerston', 143.274, 0.9, { d: 0.18 }), L('poznan', 109.035, 0.45, { d: 0.42 })],
  ],
  // slices and drops: the strings brush under the ball
  brush: [
    [L('cedars', 20.222, 1, { d: 0.2, lp: 3200 }), L('swings', 36.95, 0.16, { d: 0.12, pre: 0.02, hp: 900, rate: 1.3 })],
    [L('cedars', 17.994, 1, { d: 0.2, lp: 3200 }), L('swings', 22.59, 0.16, { d: 0.12, pre: 0.02, hp: 900, rate: 1.3 })],
    [L('poznan', 110.337, 1, { d: 0.2, lp: 3200 }), L('swings', 42.07, 0.16, { d: 0.12, pre: 0.02, hp: 900, rate: 1.3 })],
  ],
  // off the frame: a dull clack
  frame: [
    [L('vilnius', 324.39, 1, { d: 0.09, rate: 0.62, hp: 500, lp: 3000 }), L('fukutsu', 319.372, 0.8, { d: 0.12, lp: 1500 })],
    [L('vilnius', 155.252, 1, { d: 0.09, rate: 0.58, hp: 500, lp: 3000 }), L('fukutsu', 141.571, 0.7, { d: 0.12, lp: 1500 })],
  ],
  // the ball on hard court, clay and grass
  hard: [476.809, 517.696, 523.191, 177.681, 493.276].map((t) => [L('heathcote', t, 1, { d: 0.16 })]),
  clay: [[476.809, 9.26], [517.696, 21.08], [523.191, 23.18], [493.276, 10.49]].map(([t, s]) => [L('heathcote', t, 1, { d: 0.14, lp: 1900 }), L('slide', s, 0.2, { d: 0.09, hp: 1300, pre: 0.01 })]),
  grass: [476.809, 517.696, 523.191].map((t, i) => [L('heathcote', t, 1, { d: 0.12, lp: 760, rate: 0.9 }), L('jog', [8.05, 10.03, 12.76][i], 0.14, { d: 0.09, hp: 1500, lp: 6000 })]),
  // into the net: a soft thump, the cords, and the cable shaking
  net: [[0.78, 89.26], [0.72, 89.5], [0.85, 89.75]].map(([rate, t], i) => [L('heathcote', [476.809, 517.696, 523.191][i], 1, { d: 0.17, lp: 420, rate }), L('synth', 'cords', 0.55, { d: 0.32 }), L('heathcote', t, 0.09, { d: 0.42, hp: 1800, lp: 6500, pre: 0.01, raw: true })]),
  whoosh: [9.72, 13.70, 22.59, 36.95, 42.07].map((t) => [L('swings', t, 1, { d: 0.2, pre: 0.09, rate: 0.86, hp: 220, raw: true })]),
  // shoes
  stepHard: [0.65, 1.51, 6.14, 6.42, 8.06, 8.60].map((t) => [L('run', t, 1, { d: 0.09, pre: 0.008, hp: 110 })]),
  stepClay: [8.05, 8.66, 10.03, 10.93, 12.76, 15.60].map((t) => [L('jog', t, 1, { d: 0.12, pre: 0.02, hp: 160 })]),
  stepGrass: [8.05, 10.03, 12.76, 15.60].map((t, i) => [L('jog', t, 0.8, { d: 0.11, pre: 0.02, hp: 300, lp: 2600, rate: 0.9 }), L('run', [6.14, 6.42, 8.06, 8.60][i], 0.6, { d: 0.09, pre: 0.008, lp: 420 })]),
  squeak: [[1500, 2050, 0.11], [1850, 1500, 0.09], [1250, 1900, 0.15], [2100, 2300, 0.07]].map((p, i) => [L('synth', 'squeak', 1, { d: p[2] + 0.02, p }), L('run', [6.42, 8.06, 8.60, 6.14][i], 0.5, { d: 0.1, pre: 0.008 })]),
  slide: [9.26, 10.49, 21.08, 23.18].map((t) => [L('slide', t, 1, { d: 0.34, pre: 0.06, hp: 300, raw: true })]),
  land: [[3.31, 8.06], [0.65, 6.14]].map(([a, b]) => [L('run', a, 1, { d: 0.14, pre: 0.008, rate: 0.85 }), L('run', b, 0.7, { d: 0.12, pre: 0.008, wait: 0.03 })]),
};
const long = (src, from, d, o = {}) => ({ src, at: from, d, g: 1, long: true, ...o });
const PLACES = {
  claps: [[long('golfclap', 8.7, 5.0, { hp: 200, fade: 1.4 })]], applause: [[long('applause', 0.75, 5.6, { hp: 150, fade: 2.2 })]],
  ooh: [[long('oohs', 5.15, 3.2, { hp: 170, fade: 1.3 })]], cheer: [[long('oohs', 34.7, 3.8, { hp: 170, fade: 1.6 })]], ovation: [[long('oohs', 13.42, 6.2, { hp: 150, fade: 2.0 })]], roar: [[long('roar', 0.35, 6.8, { hp: 150, fade: 2.6 })]],
  harbour: [[long('jetty', 24, 14, { loop: 1.5, hp: 120 })]], terraces: [[long('sawah', 98, 14, { loop: 1.5, hp: 260 })]], rooftop: [[long('traffic', 29, 13, { loop: 1.5, hp: 60, lp: 1500 })]], stadium: [[long('stands', 3.2, 14.8, { loop: 1.5, hp: 140, lp: 3400 })]],
};

// ------------------------------------------------------------------ sound arithmetic
const cache = {}; let noiseSeed = 7; const rnd = () => ((noiseSeed = (noiseSeed * 16807) % 2147483647) / 1073741824) - 1;
async function fetchSource(k) {
  const [id, f] = SRC[k], file = `${RAW}${k}.mp3`; if (existsSync(file)) return; mkdirSync(RAW, { recursive: true }); console.log('fetching', id, f);
  for (let i = 0; ; i++) { const r = await fetch(`https://archive.org/download/${id}/${f.split('/').map(encodeURIComponent).join('/')}`).catch(() => null); if (r?.ok) { writeFileSync(file, Buffer.from(await r.arrayBuffer())); return; } if (i > 3) throw new Error(`could not fetch ${id}/${f}: ${r?.status ?? 'no connection'}`); await new Promise((s) => setTimeout(s, 2000 * (i + 1))); }
}
function source(k) { return (cache[k] ??= (() => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', `${RAW}${k}.mp3`, '-ac', '1', '-ar', SR, '-f', 'f32le', '-'], { maxBuffer: 1 << 29 }); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); })()); }
function filter(x, type, f) { // two passes of a second-order Butterworth
  const w = (2 * Math.PI * f) / SR, c = Math.cos(w), al = Math.sin(w) / Math.SQRT2, a0 = 1 + al, s = type === 'lp' ? 1 - c : 1 + c, b0 = s / 2 / a0, b1 = (type === 'lp' ? s : -s) / a0, a1 = (-2 * c) / a0, a2 = (1 - al) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; const o = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) { const v = x[i], y = b0 * v + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; o[i] = y; } return o;
}
const peak = (x, a = 0, b = x.length) => { let m = 0; for (let i = Math.max(0, a); i < Math.min(b, x.length); i++) m = Math.max(m, Math.abs(x[i])); return m; };
function resample(x, rate) { if (rate === 1) return x; const n = Math.floor(x.length / rate) - 3, o = new Float32Array(Math.max(0, n)); for (let i = 0; i < n; i++) { const p = i * rate, j = Math.floor(p), t = p - j, a = x[j - 1] ?? 0, b = x[j], c = x[j + 1] ?? 0, d = x[j + 2] ?? 0; o[i] = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); } return o; }
const SYNTH = {
  /** Cords brushing the ball and each other. */
  cords: (l) => { const n = Math.round(l.d * SR), x = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; x[i] = rnd() * (1 - Math.exp(-t / 0.004)) * (Math.exp(-t / 0.045) + 0.35 * Math.exp(-(((t - 0.11) / 0.035) ** 2)) + 0.18 * Math.exp(-(((t - 0.2) / 0.04) ** 2))); } return filter(filter(x, 'hp', 420), 'lp', 2600); },
  /** Rubber catching and slipping on a painted court: a rough, buzzy whistle that bends. */
  squeak: (l) => { const [f0, f1, d] = l.p, n = Math.round(l.d * SR), x = new Float32Array(n); let ph = 0, wob = 0; for (let i = 0; i < n; i++) { const t = i / SR, u = Math.min(1, t / d); wob = wob * 0.996 + rnd() * 0.004; const f = f0 + (f1 - f0) * u ** 0.7 + 1400 * wob + 60 * Math.sin(t * 2 * Math.PI * 47); ph += (2 * Math.PI * f) / SR; const s = Math.sin(ph) + 0.55 * Math.sin(2 * ph + 0.6) + 0.35 * Math.sin(3 * ph + 1.1) + 0.2 * Math.sin(4 * ph); x[i] = (s * (0.75 + 0.25 * Math.sin(t * 2 * Math.PI * 95)) * 0.4 + rnd() * 0.18) * Math.min(1, t / 0.006) * Math.max(0, 1 - u) ** 0.6; } return filter(x, 'hp', 700); },
};
/** One layer, cut out, filtered, and faded so no hiss or neighbouring sound is left. Impact at sample `pre`. */
function layer(l) {
  if (l.src === 'synth') { const x = SYNTH[l.at](l), p = peak(x); return x.map((v) => (v / p) * l.g); }
  const s = source(l.src), rate = l.rate ?? 1, pre = l.pre ?? 0.002, room = Math.round(0.12 * SR), at = Math.round(l.at * SR), d = l.d * rate;
  let x = s.slice(Math.max(0, at - room), at + Math.round((l.long ? l.d : d) * SR) + room); x = filter(x, 'hp', l.hp ?? 90); if (l.lp) x = filter(filter(x, 'lp', l.lp), 'lp', l.lp * 1.4);
  if (l.long) {
    const n = Math.round(l.d * SR), fadeIn = 0.03 * SR, o = x.slice(room, room + n); if (l.loop) { const c = Math.round(l.loop * SR), m = n - c, y = o.slice(0, m); for (let i = 0; i < c; i++) { const k = i / c; y[i] = o[i] * Math.sqrt(k) + o[m + i] * Math.sqrt(1 - k); } return y; }
    const f = (l.fade ?? 1) * SR; for (let i = 0; i < n; i++) o[i] *= Math.min(1, i / fadeIn) * Math.min(1, (n - i) / f) ** 1.6; return o;
  }
  let on = room; if (!l.raw) { const p = peak(x, room - 1300, room + 1300); on = room - 1300; while (Math.abs(x[on]) < p * 0.22) on++; }
  const a = on - Math.round(pre * rate * SR), n = Math.round((pre * rate + d) * SR), o = resample(x.slice(a, a + n), rate), P = Math.round(pre * SR), p = peak(o); // fades: a short lead-in, then a tail that closes smoothly
  for (let i = 0; i < o.length; i++) { const u = Math.max(0, (i - P) / (o.length - P)); o[i] *= (l.g / p) * Math.min(1, i / Math.max(20, P * 0.7)) * (1 - u) ** 1.5; } return o;
}
function clip(layers) {
  const pre = Math.max(...layers.map((l) => (l.long || l.src === 'synth' ? 0 : l.pre ?? 0.002))), parts = layers.map((l) => [Math.round((pre - (l.long || l.src === 'synth' ? 0 : l.pre ?? 0.002) + (l.wait ?? 0)) * SR), layer(l)]), o = new Float32Array(Math.max(...parts.map(([s, x]) => s + x.length)));
  for (const [s, x] of parts) for (let i = 0; i < x.length; i++) o[s + i] += x[i]; return { x: o, pre };
}
const MARK = 0.05, GAP = 0.06; // a click near the start of each file shows how much silence the decoder added
function pack(name, set, { kbps, level }) {
  const at = {}, all = [new Float32Array(Math.round(0.15 * SR))]; all[0][Math.round(MARK * SR)] = 0.9; let t = all[0].length;
  for (const [k, list] of Object.entries(set)) at[k] = list.map((layers) => {
    const { x, pre } = clip(layers), loop = layers[0].loop; let g; if (layers[0].long) { let s = 0; for (const v of x) s += v * v; g = Math.min(level / Math.sqrt(s / x.length), 0.95 / peak(x)); } else g = 0.89 / peak(x);
    // a loop gets a copy of its own ends on both sides, so it stays seamless whatever the decoder does at the edges
    const pad = loop ? Math.round(0.1 * SR) : 0, y = new Float32Array(x.length + pad * 2); for (let i = 0; i < y.length; i++) y[i] = g * x[(i - pad + x.length) % x.length]; if (!loop) for (let i = 0; i < y.length; i++) y[i] = g * x[i];
    const e = [+((t + pad) / SR).toFixed(5), +(x.length / SR).toFixed(5)]; if (pre > 0.004) e.push(+pre.toFixed(4)); all.push(y, new Float32Array(Math.round(GAP * SR))); t += y.length + Math.round(GAP * SR); return e;
  });
  const pcm = new Float32Array(t); let o = 0; for (const a of all) { pcm.set(a, o); o += a.length; }
  const tmp = `${RAW}${name}.f32`; writeFileSync(tmp, Buffer.from(pcm.buffer)); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', SR, '-ac', '1', '-i', tmp, '-map_metadata', '-1', '-codec:a', 'libmp3lame', '-b:a', `${kbps}k`, '-compression_level', '0', `${OUT}${name}.mp3`]);
  if (!process.env.KEEP) rmSync(tmp); console.log(name, `${(t / SR).toFixed(1)} s`, `${Math.round(readFileSync(`${OUT}${name}.mp3`).length / 1024)} KB`, Object.entries(at).map(([k, v]) => `${k}:${v.length}`).join(' ')); return at;
}
for (const k of Object.keys(SRC)) await fetchSource(k);
writeFileSync('client/src/sounds.json', JSON.stringify({ mark: MARK, hits: pack('hits', HITS, { kbps: 128 }), places: pack('places', PLACES, { kbps: 80, level: 0.12 }) }));
