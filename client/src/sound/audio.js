// Sound. Rackets, balls, shoes, crowds and places are recordings (see docs/SOUNDS.md); menus and jingles are synthesised.
import MAP from '../sounds.json';
import { echo, setPlace, venue } from './places.js';

export let ctx,
  end,
  master,
  music,
  fx,
  wet,
  crowd,
  place,
  noise,
  on = localStorage.getItem('sound') !== 'off',
  raw,
  room = null;

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  R = Math.random,
  buf = {},
  off = {},
  last = {};

const VOL = 0.85;
/** What was played most recently, for tests: [name, clock time it is due, gain, pan]. */
export const played = [];
export const soundOn = () => on;
export function setSound(v) {
  on = v;
  localStorage.setItem('sound', v ? 'on' : 'off');
  if (master) master.gain.setTargetAtTime(v ? VOL : 0, ctx.currentTime, 0.05);
}

/** Fetches the recordings. Phones used only as rackets never call this. */
export function loadSounds() {
  return (
    (raw ??= Object.fromEntries(
      ['hits', 'places'].map((f) => [
        f,
        fetch(`/assets/${f}.mp3`)
          .then((r) => (r.ok ? r.arrayBuffer() : null))
          .catch(() => null),
      ]),
    )),
    decode()
  );
}

let decoding;
function decode() {
  if (!ctx || !raw) return;
  return (decoding ??= Promise.all(
    Object.entries(raw).map(async ([f, job]) => {
      const a = await job;
      if (!a) return;
      const b = await ctx.decodeAudioData(a).catch(() => null);
      if (!b) return;
      // decoders add different amounts of silence in front: the click at a known time tells how much
      const d = b.getChannelData(0),
        n = Math.round(0.14 * b.sampleRate);
      let k = 0;
      for (let i = 1; i < n; i++) if (Math.abs(d[i]) > Math.abs(d[k])) k = i;
      off[f] = k / b.sampleRate - MAP.mark;
      buf[f] = b;
      if (f === 'places') setPlace(venue, true);
    }),
  ));
}

export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = on ? VOL : 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 10;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.16;
    end = ctx.createGain();
    end.gain.value = 0.62;
    master.connect(comp).connect(end).connect(ctx.destination); // a slow enough attack to let the crack of a hit through
    const bus = (g, to = master) => {
      const n = ctx.createGain();
      n.gain.value = g;
      n.connect(to);
      return n;
    };
    music = bus(0.34);
    fx = bus(1);
    crowd = bus(1);
    place = bus(1);
    wet = bus(0);
    room = ctx.createConvolver();
    wet.connect(room).connect(master);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1;
    echo();
    decode();
    document.addEventListener('visibilitychange', () => (document.hidden ? ctx.suspend() : ctx.resume())); // no harbour behind another tab
  }
  if (ctx.state === 'suspended') ctx.resume();
}

const ear = { x: 0, y: 8, z: 24, rx: 1, rz: 0, set: false };
/** Where the camera is, and which way is right. */
export function setEar(p, rx, rz) {
  ear.x = p.x;
  ear.y = p.y;
  ear.z = p.z;
  ear.rx = rx;
  ear.rz = rz;
  ear.set = true;
}

export const panner = (v) => {
  if (!ctx.createStereoPanner) return ctx.createGain();
  const p = ctx.createStereoPanner();
  p.pan.value = clamp(v, -1, 1);
  return p;
};

/** Seconds between asking for a sound and hearing it. */
export const lag = () => (ctx ? clamp(ctx.outputLatency || ctx.baseLatency || 0, 0, 0.12) : 0);
export const ready = () => ctx && on && ctx.state === 'running' && !document.hidden;
/** name: a list in sounds.json. o: { p: place on court, v: volume, rate, wait: seconds until it should be heard, wet, wide } */
export function play(
  name,
  { p = null, v = 1, rate = 1, wait = 0, echo: e = 1, out = fx, wide = false, jitter = 0.05 } = {},
) {
  const f = MAP.hits[name] ? 'hits' : 'places',
    list = MAP[f][name],
    b = buf[f];
  if (!b || !ready() || v < 0.004) return;
  let i = Math.floor(R() * list.length);
  if (list.length > 1 && i === last[name]) i = (i + 1) % list.length;
  last[name] = i;
  const [at, d, pre = 0] = list[i]; // never the same one twice running
  rate *= 1 + (R() - 0.5) * 2 * jitter;
  let gain = v * (1 - R() * 0.12),
    pan = 0,
    dull = 0;
  if (p && ear.set) {
    const dx = p.x - ear.x,
      dy = (p.y ?? 0) - ear.y,
      dz = p.z - ear.z,
      D = Math.hypot(dx, dy, dz) || 1;
    pan = clamp(((dx * ear.rx + dz * ear.rz) / D) * 1.7, -0.85, 0.85);
    gain *= clamp(22 / (D + 4), 0.32, 1.15);
    dull = clamp((D - 16) / 40, 0, 1);
  }
  const lead = lag() + pre / rate,
    T = ctx.currentTime + Math.max(0, wait - lead),
    skip = wait > 0 ? clamp((lead - wait) * rate, 0, pre * 0.8) : 0;
  played.push([name, performance.now() / 1000 + Math.max(0, wait), +gain.toFixed(3), +pan.toFixed(2)]);
  if (played.length > 80) played.shift();
  for (const side of wide ? [-0.65, 0.65] : [pan]) {
    const s = ctx.createBufferSource(),
      g = ctx.createGain();
    s.buffer = b;
    s.playbackRate.value = rate * (wide && side > 0 ? 0.985 : 1);
    g.gain.value = wide ? gain * 0.75 : gain;
    let n = s;
    if (dull > 0.05) {
      const l = ctx.createBiquadFilter();
      l.type = 'lowpass';
      l.frequency.value = 15000 * (1 - dull) + 3800 * dull;
      l.Q.value = 0.3;
      n = n.connect(l);
    }
    n = n.connect(g).connect(panner(side));
    n.connect(out);
    if (e) {
      const w = ctx.createGain();
      w.gain.value = e * (0.7 + 0.6 * dull);
      n.connect(w).connect(wet);
    }
    if (skip) {
      g.gain.setValueAtTime(0, T);
      g.gain.linearRampToValueAtTime(wide ? gain * 0.75 : gain, T + 0.003);
    }
    s.start(T, at + off[f] + skip, d - skip);
  }
}

/** For tests: everything that reaches the speakers. */
export const output = () => (ctx ? { ctx, end, loaded: Object.keys(buf) } : null);
