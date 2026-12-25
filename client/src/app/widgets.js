// Small building blocks shared by all screens: buttons, number plates, messages and windows.
import { h } from './dom.js';
import { S } from './state.js';
import { tune } from '../sound/synth.js';
import { setSound, soundOn, unlockAudio } from '../sound/audio.js';
import { sfx } from '../sound/sfx.js';
import { controls } from './input.js';

export const $ = (q, r = document) => r.querySelector(q),
  ui = $('#ui');

export const plates = (s, cls = '') =>
  h(
    'span.plates',
    { class: cls, role: 'text', 'aria-label': s },
    [...s].map((c) => (c === ' ' ? h('i.gap') : h('b', { 'aria-hidden': 'true' }, c))),
  );

export const icon = {
  sound:
    '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 19V5L7.500 9.500z"/><path class="on" d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11"/><path class="off" d="m16 9.500 5 5m0-5-5 5"/></svg>',
  camera:
    '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="12" height="10" rx="2.500"/><path d="m15 11 6-3v8l-6-3"/></svg>',
  menu: '<svg viewBox="0 0 24 24"><path d="M5 7h14M5 12h14M5 17h14"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="m7 7 10 10M17 7 7 17"/></svg>',
  phone: '<svg viewBox="0 0 24 24"><rect x="7" y="3" width="10" height="18" rx="2.500"/><path d="M11 18h2"/></svg>',
  screen: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="12" rx="2"/><path d="M9 20.500h6"/></svg>',
};

export const ibtn = (i, label, onclick, cls = '') =>
  h('button.ibtn', { class: cls, 'aria-label': label, title: label, onclick, html: icon[i], type: 'button' });

let toastT;
export function toast(text, ms = 3200) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('on'), ms);
}

export function show(name, ...kids) {
  S.screen = name;
  document.body.dataset.screen = name;
  document.body.dataset.device = S.room ? S.device : 'screen';
  ui.replaceChildren(...kids);
  tune(name === 'home' || name === 'lobby' || name === 'join');
}

export function shake() {
  const e = $('.pinbox') ?? $('.sheet');
  e?.classList.remove('no');
  void e?.offsetWidth;
  e?.classList.add('no');
}

export function corner(...extra) {
  const b = ibtn(
    'sound',
    'Sound',
    () => {
      unlockAudio();
      setSound(!soundOn());
      b.classList.toggle('muted', !soundOn());
    },
    soundOn() ? '' : 'muted',
  );
  return h('div.corner', null, extra, b);
}

export const seg = (label, opts, value, set, ro) =>
  h(
    'fieldset.seg',
    { disabled: ro },
    h('legend', null, label),
    h(
      'div',
      null,
      opts.map(([v, t]) =>
        h(
          'button',
          {
            type: 'button',
            'aria-pressed': String(v === value),
            onclick: () => {
              sfx('tap');
              set(v);
            },
          },
          t,
        ),
      ),
    ),
  );

export function dialog(title, ...kids) {
  $('dialog')?.remove();
  const d = h(
    'dialog',
    {
      onclose: () => d.remove(),
      onclick: (e) => {
        if (e.target === d) d.close();
      },
    },
    h(
      'div.sheet',
      null,
      h(
        'div.sheethead',
        null,
        h('h2', null, title),
        ibtn('x', 'Close', () => d.close()),
      ),
      kids,
    ),
  );
  document.body.append(d);
  d.showModal();
  controls.release();
  return d;
}
