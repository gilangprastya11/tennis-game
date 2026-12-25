// A phone used as a racket.
import { S, me, who } from '../app/state.js';
import { noteTiming, pointText, pop, prompt } from './calls.js';
import { Controls, buzz } from '../app/controls.js';
import { unlockAudio } from '../sound/audio.js';
import { sfx } from '../sound/sfx.js';
import { $, ibtn, plates, toast } from '../app/widgets.js';
import { face, h } from '../app/dom.js';
import { controls, touchControls } from '../app/input.js';
import { net } from '../app/session.js';
import { menu } from '../screens/menu.js';
import { servePhase } from './serve-power.js';

export function padFeed(m) {
  const o = m.t - performance.now() / 1000;
  S.off = S.off === null ? o : o > S.off ? S.off + (o - S.off) * 0.35 : S.off - (S.off - o) * 0.004;
  if (!m.ev) return;
  noteTiming(m.ev);
  let draw = false;
  for (const e of m.ev) {
    if (e.e === 'lineup') {
      S.lineup = e;
      draw = true;
    } else if (e.e === 'phase') {
      S.phase = e.phase;
      S.serving = e.serving;
      S.second = e.second;
      servePhase(e.phase);
      draw = true;
    } else if (e.e === 'point') {
      S.score = e.score;
      draw = true;
      buzz(who(S.you)?.team === e.team ? [40, 60, 40] : 90);
      padSay(...pointText(e));
    } else if (e.e === 'hit' && e.id === S.you) {
      buzz(e.q === 'perfect' ? [30, 30, 60] : 35);
      unlockAudio();
      sfx('hit', e.q, e.type, 0.8);
      pop({ ...e });
    } else if (e.e === 'swing' && e.id === S.you && e.q === 'miss') pop(null);
    else if (e.e === 'fault' && S.serving === S.you) padSay('Fault', 'Second serve');
  }
  if (draw) drawPad();
}

/** What the shared screen was showing at this instant. It runs slightly behind the server. */
export const padTime = () => (S.off ?? 0) + performance.now() / 1000 - 0.08;
function padSay(a, b) {
  const el = $('.pad .say');
  if (!el) return;
  el.replaceChildren(h('strong', null, a), h('span', null, b ?? ''));
  el.classList.add('on');
  clearTimeout(padSay.t);
  padSay.t = setTimeout(() => el.classList.remove('on'), 2200);
}

export function drawPad(fresh) {
  const root = $('.pad'),
    m = me();
  if (!root || !m) return;
  const on = S.lineup?.court.flat().includes(S.you);
  if (fresh || root.dataset.on !== String(on)) {
    root.dataset.on = on;
    root.className = `pad t${m.team}`;
    root.replaceChildren(h('div.padtop'), h('div.padstate', { 'aria-live': 'polite' }), h('div.say'), h('div.pop'));
    if (on) {
      touchControls(root);
      if (Controls.motionPossible) {
        const b = h(
          'button.btn.quiet.motion',
          {
            type: 'button',
            'aria-pressed': 'false',
            onclick: async () => {
              const want = b.getAttribute('aria-pressed') !== 'true',
                r = await controls.motion(want);
              const ok = r === 'on';
              b.setAttribute('aria-pressed', String(ok));
              b.textContent = ok ? 'Swinging the phone: on' : 'Swing the phone';
              if (r === 'denied')
                toast('Motion access was refused. Allow it in your browser settings, or keep flicking.', 5000);
              if (r === 'silent') toast('This phone sent no motion data. Flicking still works.', 5000);
              if (ok) toast('Hold on tight. Swing early to go left, late to go right.', 5000);
            },
          },
          'Swing the phone',
        );
        root.append(b);
      }
    } else
      root.append(
        h(
          'button.btn.go.cheerbtn',
          {
            type: 'button',
            onclick: () => {
              buzz(20);
              net.send({ k: 'cheer' });
            },
          },
          'Cheer',
        ),
      );
  }
  $('.padtop', root).replaceChildren(
    face(m.char),
    h('b', null, m.name),
    S.score
      ? h(
          'span.padscore',
          null,
          plates(S.score.points[0], 'pts t0'),
          h('span.games', null, h('b', null, S.score.games[0]), h('i'), h('b', null, S.score.games[1])),
          plates(S.score.points[1], 'pts t1'),
        )
      : '',
    ibtn('menu', 'Menu', menu),
  );
  const st = $('.padstate', root);
  st.textContent = on
    ? prompt() || (S.phase === 'rally' || S.phase === 'toss' ? '' : 'Watch the big screen')
    : 'You play after this game';
  root.classList.toggle('serve', S.phase === 'serve' && S.serving === S.you);
  if (S.phase === 'serve' && S.serving === S.you && S.said !== S.phase) buzz([30, 40, 30]);
  S.said = S.phase;
}
