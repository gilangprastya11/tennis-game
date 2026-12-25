// Choosing a court, a player and match settings.
import { VENUES, VENUE_IDS } from '../../../shared/venues.js';
import { isAvatar } from '../../../shared/avatar.js';
import { CHARACTERS, CHAR_NAMES } from '../../../shared/rules.js';
import { face, h } from '../app/dom.js';
import { sfx } from '../sound/sfx.js';
import { editLook } from './editor.js';
import { prefs } from '../app/state.js';
import { btn } from '../app/widgets.js';

export const thumb = (v) => h('img', { src: `/assets/venues/${v}/thumb.webp`, alt: '', draggable: false });
export function venuePicker(value, pick) {
  const g = h(
    'div.venues',
    { role: 'radiogroup', 'aria-label': 'Court' },
    VENUE_IDS.map((v) =>
      h(
        'button',
        {
          type: 'button',
          role: 'radio',
          'aria-checked': String(v === value),
          title: VENUES[v].line,
          onclick: (e) => {
            for (const b of g.children) b.setAttribute('aria-checked', String(b === e.currentTarget));
            sfx('tap');
            pick(v);
          },
        },
        thumb(v),
        h('b', null, VENUES[v].name),
      ),
    ),
  );
  return g;
}

/** Eight ready-made players, plus one of your own. */
export function charPicker(value, pick, team = 0) {
  let cur = value;
  const box = h('div.looks'),
    set = (c) => {
      cur = c;
      pick(c);
      draw();
    },
    edit = () => editLook(isAvatar(cur) ? cur : (prefs.own ?? cur), team, set);
  const draw = () => {
    const own = isAvatar(cur) ? cur : prefs.own;
    box.replaceChildren(
      h(
        'div.chars',
        { role: 'radiogroup', 'aria-label': 'Character' },
        CHARACTERS.map((c) =>
          h(
            'button',
            {
              type: 'button',
              role: 'radio',
              'aria-checked': String(c === cur),
              'aria-label': CHAR_NAMES[c],
              title: CHAR_NAMES[c],
              onclick: () => {
                sfx('tap');
                set(c);
              },
            },
            face(c),
          ),
        ),
      ),
      own
        ? h(
            'div.own',
            null,
            h(
              'button',
              {
                type: 'button',
                'aria-pressed': String(own === cur),
                onclick: () => {
                  sfx('tap');
                  set(own);
                },
              },
              face(own),
              h('b', null, 'My player'),
            ),
            btn('Change', edit),
          )
        : btn('Make your own player', edit, 'quiet make', 'plus'),
    );
  };
  draw();
  return box;
}

export const LEVEL = [
  ['easy', 'Easy'],
  ['medium', 'Medium'],
  ['hard', 'Hard'],
];

export const PACE = [
  ['chill', 'Chill'],
  ['normal', 'Normal'],
  ['pro', 'Pro'],
];
