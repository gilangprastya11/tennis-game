// Starts the app. Each folder holds one part of the game; docs/CODE.md says where everything is.
import '@fontsource/bagel-fat-one/400.css';
import '@fontsource-variable/bricolage-grotesque/index.css';
import './styles/base.css';
import './styles/buttons.css';
import './styles/windows.css';
import './styles/pickers.css';
import './styles/editor.css';
import './styles/home.css';
import './styles/join.css';
import './styles/solo.css';
import './styles/lobby.css';
import './styles/match.css';
import './styles/camera.css';
import './styles/touch.css';
import './styles/racket.css';
import './styles/podium.css';
import './styles/small-screens.css';
import { output, played, unlockAudio } from './sound/audio.js';
import { S, touch } from './app/state.js';
import { Net } from './app/net.js';
import { home } from './screens/home.js';
import { net } from './app/session.js';
import { joinForm } from './screens/join.js';
import { controls } from './app/input.js';
import { view, world } from './app/stage.js';

for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, unlockAudio, { passive: true });
addEventListener('contextmenu', (e) => {
  if (touch) e.preventDefault();
});
const q = new URLSearchParams(location.search),
  pin = q.get('pin')?.replace(/\D/g, ''),
  seat = Net.seat.get();

if (q.has('faces'))
  import('./dev/faces.js'); // build tool, see tools/faces.js
else if (import.meta.env.DEV && q.has('lab'))
  import('./dev/lab.js'); // motion check, see tools/lab.js
else if (seat && (!pin || pin === seat.pin)) {
  S.device = q.get('as') === 'pad' ? 'pad' : (sessionStorage.getItem('device') ?? 'screen');
  home();
  net.enter({ k: 'join', pin: seat.pin, token: seat.token, device: S.device });
} else if (pin?.length === 6) joinForm(pin);
else home();
addEventListener('pagehide', () => S.room && sessionStorage.setItem('device', S.device));
if (import.meta.env.DEV || q.has('debug'))
  window.__game = {
    S,
    net,
    controls,
    played,
    output,
    get view() {
      return view;
    },
    get world() {
      return world;
    },
  };
