// Turns keys, touches and phone swings into moves on court.
import { S, me } from './state.js';
import { hostView } from '../match/camera.js';
import { Controls } from './controls.js';
import { $ } from './widgets.js';
import { net } from './session.js';
import { view } from './stage.js';
import { padTime } from '../match/racket.js';
import { h } from './dom.js';
import { myServe, servePower, toss } from '../match/serve-power.js';

const playing = () => S.screen === 'match' && me()?.plays && S.lineup?.court.flat().includes(S.you);
/** 1 when this player's screen shows the court from team 0's end, -1 from the other end, 'tv' from the side. */
function facing() {
  const v =
    S.device === 'pad'
      ? S.room.people.find((p) => p.id === S.room.host && p.device === 'screen')
        ? hostView()
        : String(me().team)
      : S.cam;
  if (v === 'tv') return 'tv';
  if (v === 'split') return me().team === 0 ? 1 : -1;
  return v === '1' ? -1 : 1;
}

function toCourt([x, y]) {
  const f = facing();
  return f === 'tv' ? [-y, x] : [x * f, y * f];
}

export const controls = new Controls({
  active: () => S.screen === 'match' && !$('dialog[open]'),
  move: (x, y) => {
    if (!playing()) return;
    const [cx, cz] = toCourt([x, y]);
    net.send({ k: 'in', x: +cx.toFixed(2), z: +cz.toFixed(2) });
    if (view) view.input = { x: cx, z: cz };
  },
  swing: ({ type, aim, power, motion, at = 0 }) => {
    if (!playing()) {
      if (S.lineup?.bench.flat().includes(S.you)) net.send({ k: 'cheer' });
      return;
    }
    if (myServe()) return toss(motion ? 0.5 : power);
    const court = aim ? toCourt(aim).map((v) => +v.toFixed(2)) : null;
    const t = (S.device === 'pad' ? padTime() : view.rt) - at / 1000;
    net.send({
      k: 'sw',
      s: type,
      a: court,
      p: +power.toFixed(2),
      m: motion ? 1 : 0,
      t: +t.toFixed(3),
    });
    if (S.device !== 'pad')
      view.localSwing({ type, aim: court && { x: court[0], z: court[1] }, power, motion: !!motion }, t);
  },
  cheer: () => net.send({ k: 'cheer' }),
  serve: { ...servePower, ready: () => playing() && servePower.ready() },
});

export function touchControls(root) {
  const knob = h('div.knob', null, h('i')),
    L = h('div.zone.left', { 'aria-hidden': 'true' }, knob),
    R = h(
      'div.zone.right',
      { 'aria-hidden': 'true' },
      h('span', null, S.device === 'pad' ? 'Flick where you want the ball' : 'Tap or flick'),
    );
  const arms = h(
    'div.arms',
    null,
    [
      ['slice', 'Slice'],
      ['lob', 'Lob'],
      ['drop', 'Drop'],
    ].map(([t, n]) =>
      h(
        'button',
        {
          type: 'button',
          'data-t': t,
          'aria-pressed': 'false',
          onclick: () => controls.arm(controls.armed === t ? null : t),
        },
        n,
      ),
    ),
  );
  controls.onArm = (t) => {
    for (const b of arms.children) b.setAttribute('aria-pressed', String(b.dataset.t === t));
  };
  root.append(L, R, arms);
  controls.touch(L, R, knob);
}
