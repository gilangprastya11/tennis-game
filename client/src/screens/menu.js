// The menu window and the help text.
import { h } from '../app/dom.js';
import { S, hosting, me, touch } from '../app/state.js';
import { $, dialog, icon } from '../app/widgets.js';
import { net } from '../app/session.js';
import { home } from './home.js';
import { Net } from '../app/net.js';

function helpBlock() {
  const keys = (...k) => k.map((x) => [h('kbd', null, x), ' ']),
    rows = touch
      ? [
          ['Left thumb', 'steers'],
          ['Right thumb', 'tap to swing, flick to aim'],
          ['Slice, Lob, Drop', 'change your next swing'],
          ['To serve', 'hold for power, let go to toss, tap to hit'],
        ]
      : [
          [keys('Space'), 'swing'],
          [keys('W', 'A', 'S', 'D'), 'steer, and aim when you swing'],
          [keys('K', 'L', 'I'), 'slice, lob, drop shot'],
          [keys('V'), 'change the camera'],
          ['To serve', 'hold Space for power, let go to toss, press to hit'],
        ];
  return h(
    'div.help',
    null,
    h('p', null, 'You run to the ball by yourself. Swing when the ring closes on your feet.'),
    h(
      'dl',
      null,
      rows.map(([k, what]) => [h('dt', null, k), h('dd', null, what)]),
    ),
    h('p', null, 'A full-power serve is fast, but needs better timing. A soft one is safe.'),
  );
}

/** One line in the menu. It closes the menu, then does its job. */
const item = (ico, label, act, cls = '') =>
  h(
    'button.item',
    {
      type: 'button',
      class: cls,
      onclick: () => {
        $('dialog')?.close();
        act();
      },
    },
    h('i', { html: icon[ico] }),
    label,
  );

function fullScreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(() => {});
}

export function menu() {
  const m = me(),
    inMatch = S.screen === 'match',
    onPad = S.device === 'pad';
  dialog(
    'Menu',
    inMatch || m?.plays ? helpBlock() : null,
    h(
      'div.items',
      null,
      m?.plays && touch && !S.solo
        ? item(onPad ? 'screen' : 'phone', onPad ? 'Show the court on this phone' : 'Use this phone as a racket', () =>
            setDevice(onPad ? 'screen' : 'pad'),
          )
        : null,
      document.documentElement.requestFullscreen
        ? item('full', document.fullscreenElement ? 'Leave full screen' : 'Full screen', fullScreen)
        : null,
      hosting() && !S.solo && S.screen !== 'lobby'
        ? item('stop', 'End match, back to lobby', () => net.send({ k: 'lobby' }))
        : null,
      item(
        'leave',
        !S.solo ? 'Leave the room' : inMatch ? 'End match' : 'Back to home',
        () => {
          net.leave();
          home();
        },
        'warn',
      ),
    ),
  );
}

function setDevice(d) {
  S.device = d;
  net.send({ k: 'device', device: d });
  if (net.want) net.want.device = d;
  const seat = Net.seat.get();
  if (seat) net.enter({ k: 'join', pin: seat.pin, token: seat.token, device: d });
}
