// Lets a host who is only watching become a player, from the lobby or in the middle of a match.
import { h } from '../app/dom.js';
import { S, hosting, me, prefs } from '../app/state.js';
import { net } from '../app/session.js';
import { $, dialog } from '../app/widgets.js';
import { charPicker } from './pickers.js';

/** True when this screen runs the room but nobody plays on it. */
export const onlyWatching = () => !!hosting() && !me()?.plays;

/** Asks for a name and a character, then joins the side with fewer players. */
export function joinIn() {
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
      S.screen === 'match' ? h('p.note', null, 'You take over from a bot when the next point starts.') : null,
      h('button.btn.go', { type: 'submit' }, 'Start playing'),
    ),
  );
}
