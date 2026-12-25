// What this device knows: the room, who you are, and what you chose last time.
import { isAvatar, isLook } from '../../../shared/avatar.js';
import { CHARACTERS } from '../../../shared/rules.js';
import { VENUE_IDS } from '../../../shared/venues.js';

export const GAME = 'Tennis Yuk';
export const TEAMS = ['Orange', 'Purple'];
export const touch = matchMedia('(pointer: coarse)').matches;
export const S = {
  room: null,
  you: null,
  pin: null,
  screen: 'home',
  device: 'screen',
  info: null,
  result: null,
  score: null,
  phase: null,
  serving: null,
  lineup: null,
  off: null,
  booted: false,
};

export const me = () => S.room?.people.find((p) => p.id === S.you),
  hosting = () => S.room && S.room.host === S.you,
  who = (id) => S.lineup?.people.find((p) => p.id === id);

export const prefs = {
  get name() {
    return localStorage.getItem('name') ?? '';
  },
  set name(v) {
    localStorage.setItem('name', v);
  },
  get char() {
    const c = localStorage.getItem('char');
    return isLook(c) ? c : CHARACTERS[Math.floor(Math.random() * 8)];
  },
  set char(v) {
    localStorage.setItem('char', v);
    if (isAvatar(v)) localStorage.setItem('own', v);
  },
  get own() {
    const c = localStorage.getItem('own');
    return isAvatar(c) ? c : null;
  },
  get venue() {
    const v = localStorage.getItem('venue');
    return VENUE_IDS.includes(v) ? v : 'harbour';
  },
  set venue(v) {
    localStorage.setItem('venue', v);
  },
};

export const fmt = (p) => `${p.slice(0, 3)} ${p.slice(3)}`;
