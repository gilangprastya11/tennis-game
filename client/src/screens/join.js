// Joining a room with a PIN.
import { S, fmt, prefs, touch } from '../app/state.js';
import { h } from '../app/dom.js';
import { btn, corner, hideToast, icon, show, toast } from '../app/widgets.js';
import { unlockAudio } from '../sound/audio.js';
import { net } from '../app/session.js';
import { charPicker } from './pickers.js';
import { home } from './home.js';
import { demo, ensureWorld, startDemo } from '../app/stage.js';

export function joinForm(pin) {
  let char = prefs.char,
    auto = !localStorage.getItem('char');
  const name = h('input.text', {
    value: prefs.name,
    maxLength: 14,
    placeholder: 'Your name',
    'aria-label': 'Your name',
    autocomplete: 'nickname',
    enterKeyHint: 'done',
  });
  hideToast();
  const go = (device) => {
    const n = name.value.trim();
    if (!n) {
      name.focus();
      toast('Type a name so people know who you are.');
      return;
    }
    prefs.name = n;
    if (!auto) prefs.char = char;
    S.device = device;
    unlockAudio();
    net.enter({ k: 'join', pin, name: n, char, auto, device });
  };
  const pad = h(
      'button.choice',
      { type: 'button', onclick: () => go('pad') },
      h('span', { html: icon.phone }),
      h('b', null, 'Use as a racket'),
      h('small', null, 'I can see the host\u2019s screen'),
    ),
    full = h(
      'button.choice',
      { type: 'button', onclick: () => go('screen') },
      h('span', { html: icon.screen }),
      h('b', null, 'Show the court here'),
      h('small', null, 'I\u2019m somewhere else'),
    );
  show(
    'join',
    h(
      'form.sheet.join',
      {
        onsubmit: (e) => {
          e.preventDefault();
          if (!touch) go('screen');
          else name.blur();
        },
      },
      h(
        'div.sheethead',
        null,
        h('h2', null, 'Join room'),
        h('span.pincode', { 'aria-label': `PIN ${fmt(pin)}` }, fmt(pin)),
      ),
      name,
      charPicker(char, (c) => {
        char = c;
        auto = false;
      }),
      touch ? h('div.choices', null, pad, full) : h('button.btn.go', { type: 'submit' }, 'Join the match'),
      btn('Use a different PIN', home, 'bare small'),
    ),
    corner(),
  );
  if (!touch) {
    name.focus();
    ensureWorld()
      .then(() => S.screen === 'join' && !demo && startDemo())
      .catch(() => {});
  }
}
