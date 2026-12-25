// The first screen: enter a PIN, host, or practise.
import { S, prefs } from '../app/state.js';
import { letSleep, net } from '../app/session.js';
import { h } from '../app/dom.js';
import { sfx } from '../sound/sfx.js';
import { corner, shake, show, toast } from '../app/widgets.js';
import { joinForm } from './join.js';
import { solo } from './solo.js';
import { demo, ensureWorld, startDemo } from '../app/stage.js';

export function home() {
  Object.assign(S, { room: null, you: null, lineup: null, busy: false, device: 'screen' });
  history.replaceState(null, '', '/');
  letSleep();
  const input = h('input', {
    inputMode: 'numeric',
    autocomplete: 'off',
    maxLength: 7,
    'aria-label': 'Room PIN',
    pattern: '[0-9 ]*',
    enterKeyHint: 'go',
    oninput: () => {
      const v = (input.value = input.value.replace(/\D/g, '').slice(0, 6));
      cells.forEach((c, i) => {
        c.textContent = v[i] ?? '';
        c.classList.toggle('cur', i === v.length);
      });
      if (v.length === 6) sfx('tap');
    },
    onfocus: () => box.classList.add('focus'),
    onblur: () => box.classList.remove('focus'),
  });
  const cells = Array.from({ length: 6 }, (_, i) => h('b', { class: i === 0 ? 'cur' : '' })),
    box = h('label.pinbox', null, h('span.plates.big', { 'aria-hidden': 'true' }, cells), input);
  show(
    'home',
    h(
      'div.home',
      null,
      h(
        'header',
        null,
        h('h1', null, 'Dermaga Open'),
        h('p', null, 'Tennis for up to twelve people. Share a PIN and play together from any phone or computer.'),
      ),
      h(
        'form.joinrow',
        {
          onsubmit: (e) => {
            e.preventDefault();
            if (input.value.length < 6) {
              input.focus();
              toast('Enter the 6-digit PIN from the host screen.');
              return shake();
            }
            joinForm(input.value);
          },
        },
        box,
        h('button.btn.go', { type: 'submit' }, 'Join'),
      ),
      h(
        'div.homealt',
        null,
        h('button.btn.host', { type: 'button', onclick: () => host(false) }, 'Host a match'),
        h('button.btn.quiet', { type: 'button', onclick: () => solo() }, 'Play against bots'),
      ),
    ),
    corner(),
  );
  ensureWorld()
    .then(() => S.screen === 'home' && !demo && startDemo())
    .catch(() => {});
}

export function host(o) {
  if (S.busy) return;
  S.busy = true;
  S.device = 'screen';
  S.autostart = !!o;
  net.enter({
    k: 'host',
    name: prefs.name || (o ? 'You' : 'Host'),
    char: o?.char ?? prefs.char,
    auto: !o && !localStorage.getItem('char'),
    plays: !!o,
    device: 'screen',
    cfg: { venue: prefs.venue, ...o?.cfg },
  });
  setTimeout(() => {
    S.busy = false;
  }, 1500);
}
