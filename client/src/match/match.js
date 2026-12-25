// Starts a match on this device and reacts to what happens in it.
import { S, me, touch, who } from '../app/state.js';
import { $, show, toast } from '../app/widgets.js';
import { h } from '../app/dom.js';
import { drawPad } from './racket.js';
import { demo, ensureWorld, view } from '../app/stage.js';
import { applyView } from './camera.js';
import { drawTop } from './scoreboard.js';
import { touchControls } from '../app/input.js';
import { sfx } from '../sound/sfx.js';
import { call, pointText, pop } from './calls.js';
import { servePhase } from './serve-power.js';

export async function enterMatch(st) {
  S.score = st.score;
  S.phase = st.phase;
  S.serving = st.serving;
  S.lineup = st.lineup;
  S.cfg = st.cfg;
  S.off = null;
  servePhase(st.phase);
  $('dialog')?.close();
  if (S.device === 'pad') {
    show('match', h('div.pad'));
    drawPad(true);
    return;
  }
  show(
    'match',
    h('div.hud', null, h('div.top'), h('div.call', { 'aria-live': 'polite' }), h('div.hint'), h('div.pop')),
  );
  S.early = [];
  try {
    await ensureWorld();
  } catch {
    return;
  }
  if (S.screen !== 'match') return;
  view.quiet = false;
  view.hideTags = false;
  view.startMatch(st, S.you);
  for (const m of S.early) view.feed(m);
  S.early = null;
  refreshMatch();
  if (st.phase === 'intro') {
    sfx('start');
    call('Play', `First to ${st.cfg.games} ${st.cfg.games === 1 ? 'game' : 'games'}`, 1500);
    if (me()?.plays && !localStorage.getItem('helped')) {
      localStorage.setItem('helped', '1');
      setTimeout(
        () =>
          S.screen === 'match' &&
          toast(
            touch
              ? 'Tap or flick on the right when the ring closes on you.'
              : 'Space swings when the ring closes on you. WASD steers and aims.',
            7000,
          ),
        1700,
      );
    }
  }
}

/** Redraws what depends on who is in the room. Someone who joins mid-match on a phone gets their touch controls here. */
export function refreshMatch() {
  applyView();
  drawTop();
  const hud = $('.hud');
  if (hud && touch && me()?.plays && !$('.zone')) touchControls(hud);
}

export function onView(type, e) {
  if (demo || S.screen !== 'match') return;
  if (type === 'lineup') {
    S.lineup = e;
    drawTop();
  } else if (type === 'phase') {
    const ch = S.serving !== e.serving;
    S.phase = e.phase;
    S.serving = e.serving;
    S.second = e.second;
    servePhase(e.phase);
    if (ch) drawTop();
  } else if (type === 'point') {
    S.score = e.score;
    drawTop();
    call(...pointText(e), `t${e.team}`);
  } else if (type === 'fault') call('Fault', 'Second serve', 1200);
  else if (type === 'hit' && e.mine) pop(e);
  else if (type === 'miss' && e.id === S.you) pop(null);
  else if (type === 'hit' && (e.type === 'serve' || e.type === 'smash') && e.q === 'perfect') pop(e, who(e.id)?.name);
}
