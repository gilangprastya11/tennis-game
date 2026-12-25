// Results after a match.
import { S, TEAMS, hosting } from '../app/state.js';
import { lobby } from './lobby.js';
import { ensureWorld, view } from '../app/stage.js';
import { corner, ibtn, show } from '../app/widgets.js';
import { face, h } from '../app/dom.js';
import { net } from '../app/session.js';
import { menu } from './menu.js';

export function podium() {
  const r = S.result;
  if (!r) return lobby();
  const first = S.screen !== 'podium';
  if (S.device !== 'pad' && first)
    ensureWorld()
      .then(() => {
        if (S.screen === 'podium') {
          view.hideTags = false;
          view.me = S.you;
          view.showPodium(r);
        }
      })
      .catch(() => {});
  const mine = r.table.findIndex((p) => p.id === S.you),
    rows = r.table.slice(0, 8),
    hostName = S.room.people.find((p) => p.id === S.room.host)?.name ?? 'the host';
  show(
    'podium',
    h(
      'div.sheet.results',
      { class: `t${r.winner}` },
      h('h2', null, `${TEAMS[r.winner]} wins ${Math.max(...r.games)}\u2009\u2013\u2009${Math.min(...r.games)}`),
      h(
        'p',
        null,
        mine >= 0 && S.device === 'pad'
          ? `You finished ${['first', 'second', 'third'][mine] ?? `number ${mine + 1}`} with ${r.table[mine].score} points. `
          : '',
        `Longest rally: ${r.longest} shots.`,
      ),
      h(
        'div.scroll',
        null,
        h(
          'table',
          null,
          h(
            'thead',
            null,
            h(
              'tr',
              null,
              h('th', { scope: 'col' }, 'Player'),
              ['Score', 'Winners', 'Aces', 'Perfect'].map((t) => h('th', { scope: 'col' }, t)),
            ),
          ),
          h(
            'tbody',
            null,
            rows.map((p) =>
              h(
                'tr',
                { class: `${p.id === S.you ? 'you' : ''} t${p.team}` },
                h('th', { scope: 'row' }, face(p.char), h('span', null, p.name)),
                [p.score, p.winners, p.aces, p.perfect].map((v) => h('td', null, v)),
              ),
            ),
          ),
        ),
      ),
      hosting()
        ? h(
            'div.stack.row',
            null,
            h('button.btn.go', { type: 'button', onclick: () => net.send({ k: 'start' }) }, 'Play again'),
            h('button.btn.quiet', { type: 'button', onclick: () => net.send({ k: 'lobby' }) }, 'Back to lobby'),
          )
        : h('p.wait', null, `Waiting for ${hostName}`),
    ),
    corner(ibtn('menu', 'Menu', menu)),
  );
}
