// Serving: hold to fill the power bar, let go to toss the ball. The rules behind it are SERVE in shared/rules.js.
import { S } from '../app/state.js';
import { h } from '../app/dom.js';
import { $ } from '../app/widgets.js';
import { net } from '../app/session.js';
import { view } from '../app/stage.js';
import { buzz } from '../app/controls.js';
import { sfx } from '../sound/sfx.js';
import { SERVE } from '../../../shared/rules.js';

let since = 0, // when the press began, 0 when nothing is held
  level = 0,
  tossed = false;

export const myServe = () => S.phase === 'serve' && S.serving === S.you;

const word = (v) => (v < 0.3 ? 'Soft' : v < 0.7 ? 'Normal' : v < 1 ? 'Strong' : 'Full power');

function paint() {
  let bar = $('.power');
  if (!bar) {
    bar = h('div.power', { 'aria-hidden': 'true' }, h('b'), h('div', null, h('i')));
    $('.hud, .pad')?.append(bar);
  }
  bar.firstChild.textContent = word(level);
  bar.querySelector('i').style.scale = `${Math.max(0.02, level)} 1`;
  bar.classList.toggle('strong', level >= 0.7);
}
const hide = () => $('.power')?.remove();

function fill() {
  if (!since) return;
  const was = level;
  level = Math.min(1, (performance.now() - since) / 1000 / SERVE.fill);
  if (level === 1 && was < 1) {
    sfx('tap');
    buzz(20);
  }
  paint();
  requestAnimationFrame(fill);
}

/** Sends the toss. Presses after that wait for the ball to go up. */
export function toss(power) {
  if (tossed) return;
  tossed = true;
  since = 0;
  level = power;
  if (view) view.charge = power;
  net.send({ k: 'toss', p: +power.toFixed(2) });
  buzz(18);
}

/** What the controls call when a swing button goes down and comes up again. */
export const servePower = {
  ready: () => myServe() && !tossed,
  start() {
    if (since) return;
    since = performance.now();
    level = 0;
    fill();
  },
  letGo() {
    if (!since) return;
    level = Math.min(1, (performance.now() - since) / 1000 / SERVE.fill);
    toss(level);
    paint();
  },
  cancel() {
    if (since) hide();
    since = 0;
  },
};

/** The match moved on. The bar makes room for the hint, and a new serve starts empty. */
export function servePhase(phase) {
  since = 0;
  hide();
  if (phase === 'toss') return; // the ball is up with the power you chose
  tossed = false;
  if (view) view.charge = 0.5;
}
