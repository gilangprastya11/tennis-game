// The camera button in a match, the panel it opens, and the V key.
import { h } from '../app/dom.js';
import { S, touch } from '../app/state.js';
import { $, hideToast, ibtn, toast } from '../app/widgets.js';
import { cameras, setCamera } from './camera.js';
import { PICTURES } from './camera-pictures.js';

export const cameraButton = () => {
  if (cameras().length < 2) return null;
  const button = ibtn('camera', 'Camera view', toggle, 'cambtn');
  button.setAttribute('aria-expanded', String(!!$('.cams')));
  return button;
};

function toggle(e) {
  if ($('.cams')) return close();
  open();
  const byKeyboard = e.detail === 0;
  if (byKeyboard) $('.cams [aria-pressed=true]')?.focus();
}

function open() {
  hideToast();
  const choice = ({ id, name }) =>
    h(
      'button',
      { type: 'button', 'data-cam': id, 'aria-pressed': String(S.cam === id), onclick: () => choose(id) },
      h('i', { html: PICTURES[id] }),
      h('span', null, name),
    );
  $('.hud')?.append(
    h(
      'div.cams',
      { role: 'group', 'aria-label': 'Camera view' },
      h('div', null, cameras().map(choice)),
      touch ? null : h('p', null, h('kbd', null, 'V'), ' switches the view'),
    ),
  );
  $('.cambtn')?.setAttribute('aria-expanded', 'true');
}

function close() {
  $('.cams')?.remove();
  $('.cambtn')?.setAttribute('aria-expanded', 'false');
}

function choose(id) {
  close();
  setCamera(id);
}

function next() {
  const list = cameras();
  if (list.length < 2) return;
  const { id, name } = list[(list.findIndex((c) => c.id === S.cam) + 1) % list.length];
  choose(id);
  toast(`Camera: ${name.toLowerCase()}`, 1400);
}

addEventListener('pointerdown', (e) => {
  if (!e.target.closest?.('.cams, .cambtn')) close();
});
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') close();
  const plain = !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey;
  if (e.code === 'KeyV' && plain && S.screen === 'match' && S.device !== 'pad' && !$('dialog')) next();
});
