// Notes made in code: menu sounds, jingles and the home screen tune.
import { R, ctx, master, music, noise, ready } from './audio.js';

export function tone(f, { t = 0, d = 0.12, g = 0.3, type = 'sine', to = f, out = master, a = 0.002 } = {}) {
  const T = ctx.currentTime + t,
    o = ctx.createOscillator(),
    v = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, T);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), T + d);
  v.gain.setValueAtTime(0.0001, T);
  v.gain.linearRampToValueAtTime(g, T + a);
  v.gain.exponentialRampToValueAtTime(0.0001, T + d);
  o.connect(v).connect(out);
  o.start(T);
  o.stop(T + d + 0.03);
}

export function burst({
  t = 0,
  d = 0.08,
  g = 0.3,
  f = 2000,
  q = 1,
  type = 'bandpass',
  to = f,
  a = 0.002,
  out = master,
} = {}) {
  const T = ctx.currentTime + t,
    s = ctx.createBufferSource(),
    b = ctx.createBiquadFilter(),
    v = ctx.createGain();
  s.buffer = noise;
  b.type = type;
  b.Q.value = q;
  b.frequency.setValueAtTime(f, T);
  b.frequency.exponentialRampToValueAtTime(Math.max(40, to), T + d);
  v.gain.setValueAtTime(0.0001, T);
  v.gain.linearRampToValueAtTime(g, T + a);
  v.gain.exponentialRampToValueAtTime(0.0001, T + d);
  s.connect(b).connect(v).connect(out);
  s.start(T, R());
  s.stop(T + d + 0.05);
}

/** A wooden bar struck with a soft mallet: the note, its fourth partial, and the knock. */
export function bar(f, t = 0, g = 0.2, d = 0.4, out = master) {
  tone(f, { t, d, g, out });
  tone(f * 3.93, { t, d: d * 0.28, g: g * 0.28, out });
  tone(f * 9.2, { t, d: 0.03, g: g * 0.1, out });
  burst({ t, d: 0.018, g: g * 0.22, f: 1400, q: 0.8, out });
}

let tuneOn = false,
  tuneTimer;

/** A light marimba loop for the home screen and lobby. */
export function tune(play) {
  if (play === tuneOn) return;
  tuneOn = play;
  clearInterval(tuneTimer);
  if (!play) return;
  const chords = [
    [261.6, 329.6, 392, 523.3],
    [220, 261.6, 329.6, 440],
    [174.6, 261.6, 349.2, 440],
    [196, 246.9, 293.7, 392],
  ];
  let i = 0;
  tuneTimer = setInterval(() => {
    if (!ready()) return;
    const c = chords[Math.floor(i / 8) % 4],
      s = i % 8,
      m = (f, g, d) => bar(f, 0, g, d, music);
    if (s === 0 || s === 3 || s === 6) m(c[0] / 2, 0.42, 0.5);
    if ([0, 2, 3, 5, 7].includes(s) || R() < 0.2) m(c[[2, 1, 3, 2, 1, 3, 2, 3][s]] * (R() < 0.25 ? 2 : 1), 0.22, 0.34);
    if (s % 2) burst({ f: 6500, d: 0.03, g: 0.012, type: 'highpass' });
    i++;
  }, 235);
}
