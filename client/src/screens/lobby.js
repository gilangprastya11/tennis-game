// The room before a match: PIN, QR code, teams and settings.
import { VENUES } from '../../../shared/venues.js';
import QRCode from 'qrcode';
import { S, TEAMS, fmt, hosting, me, prefs, touch } from '../app/state.js';
import { net } from '../app/session.js';
import { ensureWorld, view } from '../app/stage.js';
import { face, h } from '../app/dom.js';
import { $, corner, dialog, ibtn, icon, plates, seg, show, toast } from '../app/widgets.js';
import { LEVEL, PACE, charPicker, thumb, venuePicker } from './pickers.js';
import { unlockAudio } from '../sound/audio.js';
import { menu } from './menu.js';

function joinUrl() {
  const i = S.info,
    local = /^(localhost|127\.|\[::1\])/.test(location.hostname);
  const base = i?.publicUrl || (local && i?.lan ? `http://${i.lan}:${location.port || 80}` : location.origin);
  return { base, full: `${base}/?pin=${S.pin}`, short: base.replace(/^https?:\/\//, '') };
}

fetch('/api/info')
  .then((r) => r.json())
  .then((i) => {
    S.info = i;
    if (S.screen === 'lobby') lobby();
  })
  .catch(() => {});
export function lobby() {
  const r = S.room,
    mine = me(),
    isHost = hosting(),
    ps = r.people.filter((p) => p.plays),
    c = r.cfg,
    cfg = (o) => net.send({ k: 'cfg', ...o });
  if (!mine) return;
  if (S.look) {
    net.send({ k: 'me', char: S.look });
    S.look = null;
  }
  if (S.device !== 'pad')
    ensureWorld()
      .then(() => {
        if (S.screen === 'lobby') {
          view.me = S.you;
          view.hideTags = false;
          view.showLobby(S.room.people);
          frameLobby();
        }
      })
      .catch(() => {});
  const url = joinUrl();
  const column = (t) =>
    h(
      'section.team',
      { class: `t${t}` },
      h('h3', null, TEAMS[t]),
      h(
        'ul',
        null,
        ps
          .filter((p) => p.team === t)
          .map((p) =>
            h(
              'li',
              { class: `${p.id === S.you ? 'you' : ''} ${p.away ? 'away' : ''}` },
              face(p.char),
              h('span', null, p.name),
              h('i', {
                html: icon[p.device === 'pad' ? 'phone' : 'screen'],
                title: p.device === 'pad' ? 'Playing with a phone controller' : 'Playing on their own screen',
              }),
              isHost && p.id !== S.you ? ibtn('x', `Remove ${p.name}`, () => net.send({ k: 'kick', id: p.id })) : null,
            ),
          ),
        ps.some((p) => p.team === t) ? null : h('li.empty', null, 'Bots will play'),
      ),
      mine.plays && mine.team !== t
        ? h('button.link', { type: 'button', onclick: () => net.send({ k: 'me', team: t }) }, 'Switch to this side')
        : null,
    );
  const place = h(
    'fieldset.seg.place',
    { disabled: !isHost },
    h('legend', null, 'Court'),
    h(
      'button',
      {
        type: 'button',
        onclick: () => {
          const d = dialog(
            'Choose a court',
            venuePicker(c.venue, (v) => {
              prefs.venue = v;
              cfg({ venue: v });
              d.close();
            }),
          );
        },
      },
      thumb(c.venue),
      h('b', null, VENUES[c.venue].name),
    ),
  );
  const set = h(
    'div.settings',
    null,
    place,
    seg(
      'Players',
      [
        [false, 'Singles'],
        [true, 'Doubles'],
      ],
      c.doubles,
      (v) => cfg({ doubles: v }),
      !isHost,
    ),
    seg('Ball', PACE, c.pace, (v) => cfg({ pace: v }), !isHost),
    seg(
      'First to',
      [
        [1, '1 game'],
        [2, '2'],
        [3, '3'],
      ],
      c.games,
      (v) => cfg({ games: v }),
      !isHost,
    ),
    seg('Bots', LEVEL, c.level, (v) => cfg({ level: v }), !isHost),
  );
  const start = isHost
    ? h(
        'button.btn.go.start',
        {
          type: 'button',
          onclick: () => {
            unlockAudio();
            net.send({ k: 'start' });
          },
        },
        'Start match',
      )
    : h('p.wait', null, `Waiting for ${r.people.find((p) => p.id === r.host)?.name ?? 'the host'} to start`);
  if (mine.plays && !isHost) {
    // a player's own page
    show(
      'lobby',
      h(
        'div.sheet.mine',
        { class: `t${mine.team}` },
        h(
          'div.me',
          null,
          face(mine.char, 'xl'),
          h('div', null, h('h2', null, mine.name), h('p', null, `You\u2019re on the ${TEAMS[mine.team]} side`)),
        ),
        charPicker(
          mine.char,
          (x) => {
            prefs.char = x;
            if (S.room?.stage === 'match') S.look = x;
            else net.send({ k: 'me', char: x });
          },
          mine.team,
        ),
        h(
          'button.btn.quiet',
          { type: 'button', onclick: () => net.send({ k: 'me', team: 1 - mine.team }) },
          `Move to ${TEAMS[1 - mine.team]}`,
        ),
        start,
      ),
      corner(ibtn('menu', 'Menu', menu)),
    );
    return;
  }
  const qr = h('div.qr', { role: 'img', 'aria-label': `QR code for ${url.full}` });
  QRCode.toString(url.full, {
    type: 'svg',
    margin: 0,
    errorCorrectionLevel: 'M',
    color: { dark: '#0b2f3c', light: '#0000' },
  }).then((s) => {
    qr.innerHTML = s;
  });
  const n = ps.length,
    need = c.doubles ? 4 : 2,
    note = !n
      ? 'No players yet. Start now to watch the bots play.'
      : n < need
        ? `${need - n} ${need - n === 1 ? 'spot goes' : 'spots go'} to bots`
        : n > need
          ? 'Extra players rotate in after every game'
          : '';
  show(
    'lobby',
    h(
      'div.lobby',
      null,
      h(
        'div.board',
        null,
        h(
          'div.how',
          null,
          h('p', null, 'Join at ', h('strong', null, url.short)),
          plates(fmt(S.pin), 'huge'),
          h(
            'button.link',
            {
              type: 'button',
              onclick: async () => {
                try {
                  if (touch && navigator.share) await navigator.share({ title: 'Dermaga Open', url: url.full });
                  else {
                    await navigator.clipboard.writeText(url.full);
                    toast('Invite link copied');
                  }
                } catch {
                  toast(url.full, 8000);
                }
              },
            },
            touch && navigator.share ? 'Share the invite link' : 'Copy the invite link',
          ),
        ),
        qr,
      ),
      column(0),
      column(1),
      h(
        'div.dock',
        null,
        set,
        h(
          'div.launch',
          null,
          start,
          h(
            'p.note',
            null,
            note,
            isHost
              ? h(
                  'button.link',
                  { type: 'button', onclick: () => (mine.plays ? net.send({ k: 'watch' }) : profile()) },
                  mine.plays ? 'Leave the court, just host' : 'Play on this screen too',
                )
              : null,
          ),
        ),
      ),
    ),
    corner(ibtn('menu', 'Menu', menu)),
  );
}

/** The part of the screen the panels leave free, so the camera can frame the players there. */
function frameLobby() {
  if (!view || S.screen !== 'lobby') return;
  const H = innerHeight,
    box = (q) => {
      const e = $(q);
      return e && getComputedStyle(e).position === 'absolute' ? e.getBoundingClientRect() : null;
    },
    a = (box('.board')?.bottom ?? 60) / H,
    b = (box('.dock') ?? box('.mine'))?.top / H;
  view.band = b - a > 0.2 ? [a + 0.015, b - 0.01] : null;
}

addEventListener('resize', frameLobby);
function profile() {
  let char = prefs.char;
  const name = h('input.text', {
    value: prefs.name,
    maxLength: 14,
    placeholder: 'Your name',
    'aria-label': 'Your name',
  });
  dialog(
    'Play on this screen',
    h(
      'form',
      {
        onsubmit: (e) => {
          e.preventDefault();
          prefs.name = name.value.trim() || 'Host';
          prefs.char = char;
          net.send({ k: 'me', name: prefs.name });
          net.send({ k: 'play', char });
          $('dialog')?.close();
        },
      },
      name,
      charPicker(char, (c) => {
        char = c;
      }),
      h('button.btn.go', { type: 'submit' }, 'Join the match'),
    ),
  );
}
