// Words over the court: the umpire, your timing, and what to do next.
import { $ } from '../app/widgets.js';
import { h } from '../app/dom.js';
import { S, TEAMS, me, touch, who } from '../app/state.js';

let callT;
export function call(title, sub, ms = 1700, cls = '') {
  const c = $('.call');
  if (!c) return;
  c.replaceChildren(h('strong', null, title), sub ? h('span', null, sub) : '');
  c.className = `call on ${cls}`;
  void c.offsetWidth;
  clearTimeout(callT);
  callT = setTimeout(() => c.classList.remove('on'), ms);
}

const REASON = { winner: 'Winner', ace: 'Ace', net: 'Net', out: 'Out', 'double fault': 'Double fault' };
export function pointText(e) {
  const by = who(e.by)?.name ?? '';
  const s = e.score;
  if (e.match) return [`${TEAMS[e.team]} wins`, `${s.games[0]} to ${s.games[1]}`, 3200];
  if (e.game) return [`Game, ${TEAMS[e.team]}`, `Games ${s.games[0]} to ${s.games[1]}`, 2700];
  const good = e.reason === 'ace' || e.reason === 'winner';
  const next = s.deuce
    ? 'Deuce'
    : s.points.includes('AD')
      ? `Advantage, ${TEAMS[s.points.indexOf('AD')]}`
      : `${s.points[0]} \u2013 ${s.points[1]}`;
  return [good ? `${REASON[e.reason]}, ${by}` : REASON[e.reason], next, 1900];
}

const early = {};
export function pop(e, by) {
  const el = $('.pop');
  if (!el) return;
  const off = early.off;
  early.off = null;
  const t = !e
    ? 'Missed'
    : by
      ? `${by}, ${e.kmh} km/h`
      : e.q === 'perfect'
        ? e.type === 'serve'
          ? `Perfect, ${e.kmh} km/h`
          : 'Perfect'
        : e.q === 'good'
          ? 'Good'
          : off === undefined || off === null
            ? e.q === 'ok'
              ? 'OK'
              : 'Mishit'
            : off < 0
              ? 'Early'
              : 'Late';
  // your own serve always shows its speed, so you can feel what the power bar does
  el.textContent = e?.type === 'serve' && !by && !t.includes('km/h') ? `${t}, ${e.kmh} km/h` : t;
  el.className = `pop on ${e?.q ?? 'miss'}`;
  clearTimeout(pop.t);
  pop.t = setTimeout(() => el.classList.remove('on'), 750);
}

export function noteTiming(ev) {
  for (const e of ev ?? []) if (e.e === 'swing' && e.id === S.you) early.off = e.off ?? null;
}

const HOLD = touch ? 'Hold for power, let go to toss' : 'Hold Space for power, let go to toss';

export function prompt() {
  const p = who(S.serving),
    mine = S.serving === S.you,
    m = me(),
    waiting = m?.plays && S.lineup?.bench.flat().includes(S.you);
  if (waiting && S.lineup.court[m.team].some((id) => who(id)?.filler))
    return 'You\u2019re in! You take over from a bot at the next point';
  if (S.phase === 'serve')
    return mine
      ? S.second
        ? `Second serve. ${HOLD}`
        : `Your serve. ${HOLD}`
      : p && !p.bot
        ? `${p.name} to serve`
        : '';
  if (S.phase === 'toss' && mine) return 'Swing when the ring closes';
  if (waiting) return touch ? 'You play after this game. Tap to cheer' : 'You play after this game. Press C to cheer';
  return '';
}

export function hint() {
  const el = $('.hint');
  if (!el) return;
  const t = prompt();
  if (el.textContent !== t) {
    el.textContent = t;
    el.classList.toggle('on', !!t);
  }
}
