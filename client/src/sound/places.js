// How each court sounds: its background and its echo.
import { R, buf, ctx, off, panner, place, room, wet } from './audio.js';
import MAP from '../sounds.json';

export let venue = null,
  spot = null,
  hush = 1,
  calm = 1;

/** How each court answers: seconds of echo, how much of it, a first slap back (s), how bright, and how loud its background is. */
export const PLACE = {
  harbour: { t60: 0.5, wet: 0.1, slap: 0.045, bright: 3500, bed: 0.34, stands: 0.35 },
  terraces: { t60: 1.1, wet: 0.09, slap: 0.12, bright: 2200, bed: 0.4, stands: 0.35 },
  rooftop: { t60: 0.7, wet: 0.17, slap: 0.06, bright: 5000, bed: 0.26, stands: 0.35 },
  stadium: { t60: 1.9, wet: 0.24, slap: 0.09, bright: 3800, bed: 0.3, stands: 1 },
};

export function echo() {
  if (!ctx) return;
  const P = PLACE[venue] ?? PLACE.harbour,
    sr = ctx.sampleRate,
    n = Math.round(P.t60 * sr),
    b = ctx.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr,
        k = 1 - Math.exp((-6.283 * P.bright * Math.exp(-t * 1.6)) / sr);
      lp += (R() * 2 - 1 - lp) * k;
      d[i] = lp * Math.exp((-6.9 * t) / P.t60) * Math.min(1, t / 0.012) * 0.5;
    }
    for (const [t, g] of [
      [P.slap, 0.5],
      [P.slap * 1.7, 0.3],
      [P.slap * 2.9, 0.18],
    ]) {
      const i = Math.round((t + c * 0.004) * sr);
      for (let k = 0; k < 24 && i + k < n; k++) d[i + k] += g * Math.sin((k / 24) * Math.PI) * 0.35;
    }
  }
  room.normalize = true;
  room.buffer = b;
  wet.gain.setTargetAtTime(P.wet * 4, ctx.currentTime, 0.1);
}

/** Changes the background and the echo to those of a court. */
export function setPlace(id, again = false) {
  if (!id || (id === venue && !again)) return;
  venue = id;
  if (!ctx) return;
  echo();
  if (!buf.places || !MAP.places[id]) return;
  if (spot?.id === id) return;
  const T = ctx.currentTime;
  if (spot) {
    spot.g.gain.setTargetAtTime(0, T, 0.4);
    spot.s.forEach((s) => s.stop(T + 2));
  }
  const [at, d] = MAP.places[id][0],
    g = ctx.createGain();
  g.gain.value = 0;
  g.connect(place);
  spot = {
    id,
    g,
    s: [-0.7, 0.7].map((pan, i) => {
      const s = ctx.createBufferSource(),
        p = panner(pan);
      s.buffer = buf.places;
      s.loop = true;
      s.loopStart = at + off.places;
      s.loopEnd = s.loopStart + d;
      s.connect(p).connect(g);
      s.start(T, s.loopStart + d * 0.37 * i);
      return s;
    }),
  };
  bed();
}

function bed(k = 0.6) {
  if (spot)
    spot.g.gain.setTargetAtTime(PLACE[spot.id].bed * (spot.id === 'stadium' ? hush : 1) * calm, ctx.currentTime, k);
}

/** The stands go quiet while the ball is in play. */
export function setHush(v) {
  v = v ? 0.35 : 1;
  if (v === hush) return;
  hush = v;
  if (ctx) bed(v < 1 ? 0.35 : 1);
}

/** Turns the background down behind menus. */
export function setCalm(v) {
  v = v ? 0.55 : 1;
  if (v === calm) return;
  calm = v;
  if (ctx) bed();
}
