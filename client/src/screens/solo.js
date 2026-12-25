// Practice against bots.
import { S, prefs } from '../app/state.js';
import { net } from '../app/session.js';
import { h } from '../app/dom.js';
import { btn, corner, seg, show } from '../app/widgets.js';
import { LEVEL, charPicker, venuePicker } from './pickers.js';
import { unlockAudio } from '../sound/audio.js';
import { home } from './home.js';
import { syncVenue } from '../app/stage.js';

/** Practice: pick a look, a court and how good the bots are. Medium unless you say otherwise. */
export function solo() {
  let char = prefs.char;
  const cfg = { level: 'medium', doubles: false, venue: prefs.venue },
    opts = h('div.row'),
    put = (o) => {
      Object.assign(cfg, o);
      draw();
    };
  const draw = () =>
    opts.replaceChildren(
      seg('Bots', LEVEL, cfg.level, (v) => put({ level: v })),
      seg(
        'Players',
        [
          [false, 'Singles'],
          [true, 'Doubles'],
        ],
        cfg.doubles,
        (v) => put({ doubles: v }),
      ),
    );
  draw();
  show(
    'solo',
    h(
      'form.sheet.solo',
      {
        onsubmit: (e) => {
          e.preventDefault();
          unlockAudio();
          S.solo = true;
          S.device = 'screen';
          net.practise({ name: prefs.name || 'You', char, cfg });
        },
      },
      h('h2', null, 'Play against bots'),
      h(
        'div.solobody',
        null,
        h(
          'section',
          null,
          h('h3', null, 'Your player'),
          charPicker(char, (c) => {
            char = prefs.char = c;
          }),
        ),
        h(
          'section',
          null,
          h('h3', null, 'Court'),
          venuePicker(cfg.venue, (v) => {
            cfg.venue = prefs.venue = v;
            syncVenue();
          }),
        ),
      ),
      h(
        'div.solofoot',
        null,
        opts,
        h('div.row', null, btn('Back', home), h('button.btn.go', { type: 'submit' }, 'Start match')),
      ),
    ),
    corner(),
  );
}

/** From the results of a practice match back to its settings. */
export function soloAgain() {
  net.leave();
  home();
  solo();
}
