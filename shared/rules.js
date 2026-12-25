// Numbers that decide how the game plays: speeds, timing windows, power and bot skill.

export const PACES = { chill: 0.62, normal: 0.8, pro: 1 };
export const CHARACTERS = ['ayu', 'bagas', 'komo', 'otan', 'loreng', 'bekan', 'tari', 'jambul'];
export const CHAR_NAMES = {
  ayu: 'Ayu',
  bagas: 'Bagas',
  komo: 'Komo',
  otan: 'Otan',
  loreng: 'Loreng',
  bekan: 'Bekan',
  tari: 'Tari',
  jambul: 'Jambul',
};

export const LEVELS = {
  easy: { serve: 0.3, sigma: 0.135, miss: 0.12, speed: 3.9, react: 0.42, smart: 0.25 },
  medium: { serve: 0.5, sigma: 0.058, miss: 0.028, speed: 5.0, react: 0.21, smart: 0.8 },
  hard: { serve: 0.75, sigma: 0.036, miss: 0.012, speed: 5.5, react: 0.15, smart: 0.95 },
};

export const MAX_LAG = 0.4; // how far back in time a swing may be judged, for players far from the server
export const LATE_NEWS = 0.3; // how long the umpire waits for a swing that may still be travelling here
export const LEAD = 0.1; // seconds between pressing and the racket meeting the ball
export const EARLY = 0.34,
  LATE = 0.17; // how far off a swing may be and still connect (normal pace)

export const REACH = 0.9,
  LUNGE = 1.6;

export const HUMAN_SPEED = 5.7,
  ASSIST_SPEED = [2.8, 2.4]; // auto-run in singles, doubles. Slow enough that good aim wins and steering pays // scaled by pace, see _speed()

export const TOSS_V = 5.42,
  TOSS_Y = 1.25,
  TOSS_K = 0.9;

/** How hard you serve, chosen by holding the button. Each list is for a soft, a normal and a full-power serve. */
export const SERVE = {
  fill: 0.9, // seconds to fill the bar
  power: [0.72, 1, 1.3],
  timing: [1.25, 1, 0.65], // how wide the timing windows are
  risk: [0.3, 1, 4.5], // how often a badly timed serve is a fault
  heavy: [0.8, 1, 2], // how exact the timing of the return has to be
};
/** Reads one of those lists at a power between 0 and 1. */
export const serveAt = ([soft, normal, full], v) =>
  v < 0.5 ? soft + (normal - soft) * v * 2 : normal + (full - normal) * (v * 2 - 1);

export const TOSS_IDEAL = 0.78 / TOSS_K;
export const QUALITY = ['poor', 'ok', 'good', 'perfect'];
export const POWER = { perfect: 1.34, good: 1.1, ok: 0.94, poor: 0.72 };
export const SCATTER = { perfect: 0.12, good: 0.36, ok: 0.8, poor: 1.1 };
export const MARGIN = { perfect: 0.45, good: 0.75, ok: 1.1, poor: 1.6 };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
