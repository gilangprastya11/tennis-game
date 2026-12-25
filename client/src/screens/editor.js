// The avatar editor: a live player to turn around, and everything that can be changed.
import { COLORS, COLOR_NAMES, FIELDS, PRESETS, decode, encode, randomAvatar } from '../../../shared/avatar.js';
import { h } from '../app/dom.js';
import { sfx } from '../sound/sfx.js';

const HAIR_NAMES = ['Black', 'Dark brown', 'Brown', 'Chestnut', 'Blond', 'Platinum', 'Grey', 'Red', 'Pink', 'Blue'],
  COAT_NAMES = ['Natural', 'Green', 'Orange', 'Grey', 'Blue', 'Pink', 'Golden', 'Brown'];

const CHOICES = Object.fromEntries(FIELDS),
  person = (a) => a.base === 0,
  animal = (a) => a.base > 0,
  bare = (a) => a.hair !== 8;

/** tab, only when, [field, label, only when] */
const TABS = [
  [
    'Body',
    null,
    [
      ['base', 'Who'],
      ['skin', 'Skin', person],
      ['coat', 'Fur or feathers', animal],
      ['tall', 'Height'],
    ],
  ],
  [
    'Head',
    person,
    [
      ['face', 'Expression'],
      ['hair', 'Hair'],
      ['hairc', 'Hair colour', (a) => a.hair > 0],
      ['beard', 'Beard', bare],
      ['hat', 'Headwear', bare],
      ['hatc', 'Headwear colour', (a) => bare(a) && a.hat > 0],
      ['eyewear', 'Glasses'],
    ],
  ],
  [
    'Clothes',
    null,
    [
      ['top', 'Shirt'],
      ['pattern', 'Shirt pattern'],
      ['trim', 'Trim and pattern colour'],
      ['bottom', 'Bottoms'],
      ['bottomc', 'Bottoms colour'],
    ],
  ],
  [
    'Gear',
    null,
    [
      ['racket', 'Racket'],
      ['shoes', 'Shoes'],
      ['band', 'Wristbands'],
    ],
  ],
];

const same = Object.fromEntries(Object.keys(PRESETS).map((k) => [encode(decode(k)), k]));
const label = (f, i) =>
  ({ skin: `Tone ${i + 1}`, hairc: HAIR_NAMES[i], coat: COAT_NAMES[i] })[f] ??
  (CHOICES[f] === COLORS ? COLOR_NAMES[i] : CHOICES[f][i]);

/** Opens the editor on a look. However it closes, `done` receives the finished look. */
export function editLook(look, team, done) {
  document.querySelector('dialog')?.close();
  const a = decode(look);
  let tab = 'Body',
    stage = null;
  const canvas = h('canvas', { 'aria-label': 'Your player. Drag to turn.', role: 'img' }),
    tabs = h('div.tabs', { role: 'tablist' }),
    body = h('div.fields', { role: 'tabpanel', tabIndex: -1 });
  const change = (f, i) => {
    const big = ['base', 'tall'].includes(f);
    a[f] = i;
    sfx('tap');
    stage?.look(encode(a));
    if (big) stage?.act();
    draw();
  };
  const draw = () => {
    const open = TABS.filter(([, when]) => !when || when(a));
    if (!open.some(([n]) => n === tab)) tab = 'Body';
    if (stage) stage.focus = tab === 'Head' ? 1 : 0;
    const keep = document.activeElement?.dataset?.key;
    tabs.replaceChildren(
      ...open.map(([n]) =>
        h(
          'button',
          {
            type: 'button',
            role: 'tab',
            'aria-selected': String(n === tab),
            'data-key': n,
            onclick: () => {
              tab = n;
              sfx('tap');
              draw();
              body.scrollTop = 0;
            },
          },
          n,
        ),
      ),
    );
    body.replaceChildren(
      ...open
        .find(([n]) => n === tab)[2]
        .filter(([, , when]) => !when || when(a))
        .map(([f, title]) => {
          const paint = ![
            'base',
            'tall',
            'face',
            'hair',
            'beard',
            'hat',
            'eyewear',
            'top',
            'pattern',
            'bottom',
          ].includes(f);
          return h(
            'fieldset',
            { class: paint ? 'paint' : 'pick' },
            h('legend', null, title),
            h(
              'div',
              { role: 'radiogroup', 'aria-label': title },
              CHOICES[f].map((v, i) =>
                h(
                  'button',
                  {
                    type: 'button',
                    role: 'radio',
                    'aria-checked': String(a[f] === i),
                    'aria-label': label(f, i),
                    title: paint ? label(f, i) : null,
                    'data-key': `${f}${i}`,
                    style: paint ? `--c:${v ?? 'conic-gradient(#6f9a4a, #c8551b, #e0b04a, #8d9099, #6f9a4a)'}` : null,
                    onclick: () => change(f, i),
                  },
                  paint ? '' : label(f, i),
                ),
              ),
            ),
          );
        }),
      tab === 'Clothes' ? h('p', null, 'Your shirt takes the colour of your side.') : '',
    );
    if (keep) d.querySelector(`[data-key="${keep}"]`)?.focus({ preventScroll: true });
  };
  const result = () => {
    const c = encode(a);
    return same[c] ?? c;
  };
  const d = h(
    'dialog.editor',
    {
      'aria-label': 'Your player',
      onclose: () => {
        stage?.dispose();
        d.remove();
        done(result());
      },
      onclick: (e) => {
        if (e.target === d) d.close();
      },
    },
    h(
      'div.sheet',
      null,
      h(
        'div.stage',
        { class: `t${team}` },
        canvas,
        h(
          'button.btn.quiet',
          {
            type: 'button',
            onclick: () => {
              Object.assign(a, randomAvatar());
              sfx('join');
              stage?.look(encode(a));
              stage?.act();
              draw();
            },
          },
          'Surprise me',
        ),
      ),
      h(
        'div.panel',
        null,
        h('h2', null, 'Your player'),
        tabs,
        body,
        h('button.btn.go', { type: 'button', onclick: () => d.close() }, 'Done'),
      ),
    ),
  );
  document.body.append(d);
  draw();
  d.showModal();
  tabs.firstChild.focus({ focusVisible: false });
  import('../players/studio.js')
    .then(async (s) => {
      await s.bodies();
      if (!d.isConnected) return;
      stage = new s.Stage(canvas, encode(a), team);
      stage.focus = tab === 'Head' ? 1 : 0;
      stage.act('wave');
      d.stage = stage;
      d.classList.add('ready');
    })
    .catch((e) => {
      console.warn('preview', e);
      d.classList.add('blind');
    });
  return d;
}
