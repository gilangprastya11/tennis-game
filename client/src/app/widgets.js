// Small building blocks shared by all screens: buttons, icons, messages and windows.
import { h } from './dom.js';
import { GAME, S } from './state.js';
import { tune } from '../sound/synth.js';
import { setSound, soundOn, unlockAudio } from '../sound/audio.js';
import { sfx } from '../sound/sfx.js';
import { controls } from './input.js';

export const $ = (q, r = document) => r.querySelector(q),
  ui = $('#ui');

/** The points on the score bar. */
export const plates = (s, cls = '') =>
  h(
    'span.plates',
    { class: cls, role: 'text', 'aria-label': s },
    [...s].map((c) => h('b', { 'aria-hidden': 'true' }, c)),
  );

/** The name of the game. The dot on its i is a tennis ball, drawn in base.css. */
export const logo = (tag = 'div') => {
  const [a, b] = GAME.split('i');
  return h(`${tag}.logo`, { role: tag === 'h1' ? null : 'img', 'aria-label': GAME }, a, h('span', null, '\u0131'), b);
};

export const icon = {
  sound:
    '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 19V5L7.500 9.500z"/><path class="on" d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11"/><path class="off" d="m16 9.500 5 5m0-5-5 5"/></svg>',
  camera:
    '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="12" height="10" rx="2.500"/><path d="m15 11 6-3v8l-6-3"/></svg>',
  menu: '<svg viewBox="0 0 24 24"><path d="M5 7h14M5 12h14M5 17h14"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="m7 7 10 10M17 7 7 17"/></svg>',
  phone: '<svg viewBox="0 0 24 24"><rect x="7" y="3" width="10" height="18" rx="2.500"/><path d="M11 18h2"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2.500"/><path d="M16 8V6.500A2.500 2.500 0 0 0 13.500 4h-7A2.500 2.500 0 0 0 4 6.500v7A2.500 2.500 0 0 0 6.500 16H8"/></svg>',
  share:
    '<svg viewBox="0 0 24 24"><path d="M12 15V4m0 0L8 8m4-4 4 4M5 12v5.500A2.500 2.500 0 0 0 7.500 20h9a2.500 2.500 0 0 0 2.500-2.500V12"/></svg>',
  bot: '<svg viewBox="0 0 24 24"><rect x="4" y="8" width="16" height="11" rx="3"/><path d="M12 8V4.500M9 13v1.500M15 13v1.500"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  swap: '<svg viewBox="0 0 24 24"><path d="M4 9h15m0 0-4-4m4 4M20 15H5m0 0 4 4m-4-4"/></svg>',
  dice: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3.500"/><path d="M9 9h.01M15 9h.01M9 15h.01M15 15h.01" stroke-width="2.800"/></svg>',
  full: '<svg viewBox="0 0 24 24"><path d="M4 9V6a2 2 0 0 1 2-2h3M15 4h3a2 2 0 0 1 2 2v3M20 15v3a2 2 0 0 1-2 2h-3M9 20H6a2 2 0 0 1-2-2v-3"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="3"/></svg>',
  leave:
    '<svg viewBox="0 0 24 24"><path d="M14 4H7.500A2.500 2.500 0 0 0 5 6.500v11A2.500 2.500 0 0 0 7.500 20H14M10.500 12H20m0 0-3.500-3.500M20 12l-3.500 3.500"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M19 12H5m0 0 6-6m-6 6 6 6"/></svg>',
  screen: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="12" rx="2"/><path d="M9 20.500h6"/></svg>',
};

export const ibtn = (i, label, onclick, cls = '') =>
  h('button.ibtn', { class: cls, 'aria-label': label, title: label, onclick, html: icon[i], type: 'button' });

/** A button with words, and a small picture before them if `ico` is given. kind: go, dark, quiet, bare, glass; add small. */
export const btn = (label, onclick, kind = 'quiet', ico, props) =>
  h(
    'button.btn',
    { type: 'button', class: kind, onclick, ...props },
    ico ? h('i', { html: icon[ico] }) : null,
    h('span', null, label),
  );

let toastT;
export function toast(text, ms = 3200) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('on'), ms);
}

export const hideToast = () => $('#toast').classList.remove('on');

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
        ibtn('x', 'Close', () => d.close(), 'bare'),
      ),
      kids,
    ),
  );
  hideToast();
  document.body.append(d);
  d.showModal();
  controls.release();
  return d;
}
