// The bar along the top of a match.
import { S, fmt, who } from '../app/state.js';
import { face, h } from '../app/dom.js';
import { $, corner, ibtn, plates } from '../app/widgets.js';
import { cameraButton } from './camera-panel.js';
import { menu } from '../screens/menu.js';
import { joinIn, onlyWatching } from '../screens/join-in.js';

function scoreRow() {
  const L = S.lineup,
    s = S.score;
  const side = (t) =>
    h(
      'div.side',
      { class: `t${t}` },
      h(
        'span.faces',
        null,
        L.court[t].map((id) => face(who(id)?.char ?? 'ayu')),
      ),
      h(
        'span.names',
        null,
        L.court[t].map((id) => h('span', { class: id === S.serving ? 'serving' : '' }, who(id)?.name ?? '')),
      ),
    );
  const pts = (t) => plates(s.points[t], `pts t${t}`);
  return h(
    'div.score',
    { role: 'group', 'aria-label': `Games ${s.games.join(' to ')}, points ${s.points.join(' to ')}` },
    side(0),
    pts(0),
    h('span.games', { title: 'Games' }, h('b', null, s.games[0]), h('i'), h('b', null, s.games[1])),
    pts(1),
    side(1),
  );
}

export function drawTop() {
  const top = $('.hud .top');
  if (!top || !S.lineup) return;
  top.replaceChildren(
    ...(onlyWatching() ? [h('button.btn.host.joinin', { type: 'button', onclick: joinIn }, 'Join match')] : []),
    h('div.pin', { title: 'Room PIN' }, h('span', null, 'PIN'), h('b', null, fmt(S.pin))),
    scoreRow(),
    h('div.right', null, corner(ibtn('menu', 'Menu', menu), cameraButton())),
  );
}
