// Every sound in the game by name. Change what a hit or a bounce sounds like here.
import { crowd, fx, lag, play, ready } from './audio.js';
import { bar, burst, tone } from './synth.js';
import { PLACE, venue } from './places.js';

const POWER = { drive: 0.85, slice: 0.66, lob: 0.68, drop: 0.46, smash: 1.1, serve: 1.05 },
  SET = {
    hard: ['hard', 'stepHard', 'squeak'],
    clay: ['clay', 'stepClay', 'slide'],
    grass: ['grass', 'stepGrass', 'slide'],
  };

const S = {
  // ---- on court. o: { p, wait, v }
  hit(q, type, { v = 1, ...o } = {}) {
    const w = (POWER[type] ?? 0.85) * { perfect: 1.15, good: 1, ok: 0.85, poor: 0.7, miss: 0.4 }[q] * v,
      big = type === 'smash' || type === 'serve';
    if (q === 'poor') {
      play('frame', { v: w, ...o });
      return;
    }
    if (big) play('slam', { v: w, rate: q === 'perfect' ? 0.97 : 1.04, echo: 1.3, ...o });
    else if (type === 'slice' || type === 'drop') play('brush', { v: w, ...o });
    else {
      play('hit', { v: w, rate: type === 'lob' ? 0.94 : 1, ...o });
      if (q === 'perfect') play('slam', { v: w * 0.55, ...o });
    }
    if (q === 'perfect') {
      const t = Math.max(0, (o.wait ?? 0) - lag()) + 0.03;
      tone(1568, { t, d: 0.5, g: 0.035 * v, out: fx });
      tone(2349, { t: t + 0.04, d: 0.6, g: 0.026 * v, out: fx });
    }
  },
  bounce(ground, k, { v = 1, ...o } = {}) {
    play(SET[ground][0], { v: (0.22 + 0.6 * k) * v, rate: 0.95 + 0.12 * k, ...o });
  },
  net(k = 0.6, { v = 1, ...o } = {}) {
    play('net', { v: (0.45 + 0.5 * k) * v, ...o });
  },
  whoosh({ v = 1, ...o } = {}) {
    play('whoosh', { v: 0.42 * v, echo: 0.2, ...o });
  },
  step(ground, k, { v = 1, ...o } = {}) {
    play(SET[ground][1], { v: (0.05 + 0.17 * k) * v, jitter: 0.09, echo: 0.4, ...o });
  },
  skid(ground, k, { v = 1, ...o } = {}) {
    play(SET[ground][2], { v: (ground === 'hard' ? 0.09 : 0.26) * (0.6 + 0.6 * k) * v, jitter: 0.1, echo: 0.5, ...o });
  },
  land(k = 1, { v = 1, ...o } = {}) {
    play('land', { v: 0.3 * k * v, ...o });
  },
  // ---- the stands
  crowd(k = 1) {
    const n = PLACE[venue]?.stands ?? 0.35,
      o = { out: crowd, echo: 0.5, wide: true, jitter: 0.02 };
    play('claps', { v: 0.45 + 0.35 * k, wait: 0.12, ...o });
    if (n < 1) {
      if (k > 0.75) play('applause', { v: 0.22 * k, wait: 0.3, ...o });
      return;
    }
    play('applause', { v: 0.35 + 0.45 * k, wait: 0.2, ...o });
    if (k > 0.45) play(k > 0.85 ? 'ovation' : 'cheer', { v: 0.35 + 0.45 * k, ...o });
    if (k > 0.85) play('roar', { v: 0.55 * k, wait: 0.1, ...o });
  },
  gasp(k = 0.6) {
    if ((PLACE[venue]?.stands ?? 0) < 1) return;
    play('ooh', { v: 0.3 + 0.5 * k, out: crowd, echo: 0.5, wide: true, jitter: 0.02 });
  },
  cheer() {
    play('cheer', { v: 0.32, out: crowd, wide: true, jitter: 0.08 });
  },
  pop(o = {}) {
    play('slam', { v: 0.5, rate: 0.55, ...o });
    burst({ f: 900, to: 300, d: 0.25, g: 0.12, q: 0.5 });
  },
  // ---- menus and jingles
  tap() {
    bar(740, 0, 0.13, 0.12);
  },
  join() {
    [523, 659, 784].forEach((f, i) => bar(f, i * 0.07, 0.2, 0.34));
  },
  leave() {
    [520, 390].forEach((f, i) => bar(f, i * 0.09, 0.14, 0.3));
  },
  aww() {
    [392, 330].forEach((f, i) => bar(f, i * 0.14, 0.11, 0.4));
  },
  point() {
    [659, 880].forEach((f, i) => bar(f, i * 0.09, 0.14, 0.4));
  },
  start() {
    [523, 784, 1047].forEach((f, i) => bar(f, 0.05 + i * 0.11, 0.19, 0.45));
  },
  game() {
    [523, 659, 784, 1047].forEach((f, i) => bar(f, i * 0.11, 0.18, 0.5));
  },
  match() {
    [523, 523, 659, 784, 659, 784, 1047].forEach((f, i) => bar(f, [0, 0.12, 0.24, 0.4, 0.62, 0.74, 0.9][i], 0.19, 0.6));
  },
};

export function sfx(name, ...a) {
  if (!ready()) return;
  try {
    S[name](...a);
  } catch (e) {
    if (import.meta.env.DEV) console.error(e); /* a missing sound must never stop play */
  }
}
