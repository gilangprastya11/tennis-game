// Which camera angle this device shows.
import { S, hosting, me, touch } from '../app/state.js';
import { net } from '../app/session.js';
import { view } from '../app/stage.js';
import { drawTop } from './scoreboard.js';

const CAMERAS = [
  { id: '0', name: 'Orange side' },
  { id: '1', name: 'Purple side' },
  { id: 'split', name: 'Both sides' },
  { id: 'tv', name: 'From the side' },
];

/** The angles this person may choose. A player only gets their own end and the side; the host and people watching get all. */
export function cameras() {
  const m = me();
  if (hosting() || !m?.plays) return CAMERAS;
  return touch ? [] : CAMERAS.filter((c) => c.id === String(m.team) || c.id === 'tv');
}

/** The host's choice is kept by the room, because phones used as rackets aim by what the shared screen shows. */
export function setCamera(id) {
  if (hosting()) return net.send({ k: 'view', view: id });
  S.myView = id;
  applyView();
  drawTop();
}

export function hostView() {
  const r = S.room,
    hst = r.people.find((p) => p.id === r.host);
  if (r.view !== 'auto') return r.view;
  if (hst?.plays) return String(hst.team);
  const t = new Set(r.people.filter((p) => p.plays && p.device === 'pad' && !p.away).map((p) => p.team));
  return t.size === 2 ? 'split' : t.has(1) ? '1' : '0';
}

export function applyView() {
  if (S.device === 'pad' || !view) return;
  const m = me();
  S.cam = m?.plays && !hosting() ? (S.myView ?? String(m.team)) : hosting() ? hostView() : (S.myView ?? '0');
  view.cam = S.cam;
}
