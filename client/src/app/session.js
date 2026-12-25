// The connection to the room: every message from the server arrives here.
import { Net } from './net.js';
import { S } from './state.js';
import { stopDemo, syncVenue, view } from './stage.js';
import { $, shake, toast } from './widgets.js';
import { enterMatch, refreshMatch } from '../match/match.js';
import { drawPad, padFeed } from '../match/racket.js';
import { podium } from '../screens/podium.js';
import { noteTiming } from '../match/calls.js';
import { h } from './dom.js';
import { home } from '../screens/home.js';
import { lobby } from '../screens/lobby.js';

export const net = new Net((m) => {
  switch (m.k) {
    case 'welcome':
      S.you = m.you;
      S.pin = m.pin;
      S.room = m.room;
      S.result = m.result;
      S.off = null;
      stopDemo();
      syncVenue();
      $('.offline')?.remove();
      if (!S.solo) history.replaceState(null, '', `/?pin=${m.pin}`);
      if (m.match) enterMatch(m.match);
      else route();
      keepAwake();
      break;
    case 'room': {
      const was = S.room?.stage;
      S.room = m.room;
      syncVenue();
      if (m.room.stage !== was || S.screen === 'lobby') route();
      else if (S.screen === 'match') {
        refreshMatch();
        if (S.device === 'pad') drawPad();
      } else if (S.screen === 'podium') podium();
      break;
    }
    case 'match':
      S.result = null;
      enterMatch(m.match);
      break;
    case 's':
      if (S.device === 'pad') padFeed(m);
      else if (S.early) S.early.push(m);
      else if (view && S.screen === 'match') {
        noteTiming(m.ev);
        view.feed(m);
      }
      break;
    case 'result':
      S.result = m.result;
      break;
    case 'cheer':
      if (S.device !== 'pad') view?.cheer(m.id);
      break;
    case 'notice':
      toast(m.text, 6000);
      break;
    case 'offline':
      if (!$('.offline'))
        document.body.append(h('div.offline', { role: 'alert' }, 'Reconnecting. Your place is saved.'));
      break;
    case 'kicked':
      home();
      toast('The host removed you from the room.');
      break;
    case 'replaced':
      home();
      toast('This seat is now open in another tab.');
      break;
    case 'error':
      S.busy = false;
      {
        const text =
          {
            'no-room': 'No room has that PIN. Check the host screen and try again.',
            'slow-down': 'Too many tries. Wait a minute, then enter the PIN again.',
            full: 'That room is full. It holds 12 players.',
            busy: 'Too many rooms right now. Try again in a minute.',
          }[m.code] ?? 'Something went wrong. Try again.';
        $('.offline')?.remove();
        if (S.screen !== 'home') home();
        toast(text, 5000);
        shake();
      }
      break;
    default:
  }
});

let lock;
export function letSleep() {
  lock?.release?.();
  lock = null;
}

async function keepAwake() {
  try {
    lock ??= await navigator.wakeLock?.request('screen');
    lock?.addEventListener('release', () => {
      lock = null;
    });
  } catch {
    /* optional */
  }
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && S.room) keepAwake();
  if (S.solo && view) view.off = null; // practice stood still meanwhile, so set the clock again
});
function route() {
  const r = S.room;
  if (!r) return home();
  if (S.solo && r.stage === 'lobby') {
    // practice has no lobby; this only happens before the first match, or when one was stopped
    if (S.screen === 'match') {
      net.leave();
      home();
    }
    return;
  }
  if (r.stage === 'lobby') return lobby();
  if (r.stage === 'podium') return podium();
}
