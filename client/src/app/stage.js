// The 3D court on this device: loading it, drawing every frame, and the match behind the home screen.
import { Match } from '../../../shared/match.js';
import { loadSounds } from '../sound/audio.js';
import { $, toast } from './widgets.js';
import { onView } from '../match/match.js';
import { S, prefs } from './state.js';
import { controls } from './input.js';
import { net } from './session.js';
import { hint } from '../match/calls.js';

export let world = null,
  view = null,
  loading = null,
  demo = null;

export function ensureWorld() {
  loadSounds();
  return (loading ??= (async () => {
    const [{ World }, { bodies }, { View }] = await Promise.all([
      import('../court/world.js'),
      import('../players/studio.js'),
      import('../court/view.js'),
    ]);
    let all = 0,
      done = 0;
    const step = (p) => {
        all++;
        return p.then((v) => {
          document.documentElement.style.setProperty('--load', ++done / all);
          return v;
        });
      },
      w = new World($('#gl'));
    await Promise.all([bodies(step), w.setVenue(venueNow(), step)]);
    world = w;
    view = new View(world, $('#tags'), onView);
    world.renderer.compile(world.scene, view.cams[0]);
    syncVenue();
    document.body.classList.add('ready');
    startLoop();
    return view;
  })().catch((e) => {
    console.error(e);
    loading = null;
    document.body.classList.add('no3d');
    toast('The 3D court could not load. Check your connection and refresh. You can still join as a controller.', 9000);
    throw e;
  }));
}

const venueNow = () => S.room?.cfg.venue ?? prefs.venue;
/** Moves the 3D scene to the room's court. The old court stays up until the new one has loaded. */
export function syncVenue() {
  if (world && world.want !== venueNow())
    world.setVenue(venueNow()).catch((e) => {
      console.warn(e);
      toast('That court could not load, so you stay on this one. Check your connection.', 5000);
    });
}

let last = 0;
function startLoop() {
  const tick = (t) => {
    requestAnimationFrame(tick);
    const dt = Math.min(0.1, (t - last) / 1000 || 0.016);
    last = t;
    controls.poll();
    if (S.device === 'pad' && S.room) return;
    if (demo) stepDemo(dt);
    view.rtt = net.rtt;
    view.frame(dt);
    view.render();
    world.adapt(dt);
    if (S.screen === 'match') hint();
  };
  requestAnimationFrame(tick);
}

export function startDemo() {
  if (!view || S.room) return;
  view.quiet = true;
  view.clear();
  view.mode = 'home';
  const m = new Match({ pace: 'normal', level: 'hard', games: 3 });
  m.start();
  m.flush();
  demo = { m, acc: 0 };
  view.startMatch(m.state());
}

function stepDemo(dt) {
  demo.acc += dt;
  let n = 0;
  while (demo.acc > 1 / 60) {
    demo.m.step(1 / 60);
    demo.acc -= 1 / 60;
    n++;
  }
  if (n) view.feed({ ...demo.m.snapshot(), ev: demo.m.flush() });
  if (demo.m.phase === 'over') startDemo();
}

export function stopDemo() {
  if (!demo) return;
  demo = null;
  view.clear();
  view.quiet = false;
}
