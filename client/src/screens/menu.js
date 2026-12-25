// The menu window and the help text.
import { h } from '../app/dom.js';
import { S, hosting, me, touch } from '../app/state.js';
import { $, dialog } from '../app/widgets.js';
import { net } from '../app/session.js';
import { home } from './home.js';
import { Net } from '../app/net.js';

function helpBlock() {
  return h(
    'div.help',
    null,
    h(
      'p',
      null,
      'Your player runs to the ball. When it comes to you, a ring closes on your feet: swing when it meets the disc.',
    ),
    touch
      ? h(
          'ul',
          null,
          h('li', null, h('b', null, 'Left thumb'), ' steers'),
          h('li', null, h('b', null, 'Right thumb'), ' flicks where the ball should go; a tap is a plain swing'),
          h('li', null, h('b', null, 'Slice, Lob'), ' change your next swing; flick down for a drop shot'),
        )
      : h(
          'ul',
          null,
          h('li', null, h('kbd', null, 'Space'), ' swing'),
          h('li', null, h('kbd', null, 'W A S D'), ' or arrows steer, and aim when you swing'),
          h(
            'li',
            null,
            h('kbd', null, 'K'),
            ' slice ',
            h('kbd', null, 'L'),
            ' lob ',
            h('kbd', null, 'I'),
            ' drop shot',
          ),
          h('li', null, h('kbd', null, 'V'), ' switches the camera'),
          h('li', null, 'A gamepad works too'),
        ),
    h('p', null, 'Serving takes two swings: one tosses the ball, the next one hits it.'),
  );
}

export function menu() {
  const m = me(),
    inMatch = S.screen === 'match';
  const close = () => $('dialog')?.close();
  dialog(
    'Menu',
    inMatch || m?.plays ? helpBlock() : null,
    h(
      'div.stack',
      null,
      m?.plays && touch
        ? h(
            'button.btn.quiet',
            {
              type: 'button',
              onclick: () => {
                close();
                setDevice(S.device === 'pad' ? 'screen' : 'pad');
              },
            },
            S.device === 'pad' ? 'Show the court on this phone' : 'Use this phone as a racket',
          )
        : null,
      document.documentElement.requestFullscreen
        ? h(
            'button.btn.quiet',
            {
              type: 'button',
              onclick: () => {
                close();
                if (document.fullscreenElement) document.exitFullscreen();
                else document.documentElement.requestFullscreen().catch(() => {});
              },
            },
            'Full screen on or off',
          )
        : null,
      hosting() && S.screen !== 'lobby'
        ? h(
            'button.btn.quiet',
            {
              type: 'button',
              onclick: () => {
                close();
                net.send({ k: 'lobby' });
              },
            },
            'End match, back to lobby',
          )
        : null,
      h(
        'button.btn.quiet.warn',
        {
          type: 'button',
          onclick: () => {
            close();
            net.leave();
            home();
          },
        },
        'Leave the room',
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
