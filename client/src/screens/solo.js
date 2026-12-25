// Practice against bots.
import { prefs } from '../app/state.js';
import { h } from '../app/dom.js';
import { corner, seg, show } from '../app/widgets.js';
import { LEVEL, charPicker, venuePicker } from './pickers.js';
import { unlockAudio } from '../sound/audio.js';
import { home, host } from './home.js';
import { syncVenue } from '../app/stage.js';

/** Practice: pick a look, a court and how good the bots are. Medium unless you say otherwise. */
export function solo() {
  let char = prefs.char;
  const cfg = { level: 'medium', doubles: false, venue: prefs.venue },
    opts = h('div.settings'),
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
          host({ char, cfg });
        },
      },
      h('h2', null, 'Play against bots'),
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
      opts,
      h(
        'div.stack.row',
        null,
        h('button.btn.go', { type: 'submit' }, 'Start match'),
        h('button.btn.quiet', { type: 'button', onclick: home }, 'Back'),
      ),
    ),
    corner(),
  );
}
