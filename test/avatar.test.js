import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { FIELDS, PRESETS, decode, encode, isAvatar, isLook, randomAvatar } from '../shared/avatar.js';
import { CHARACTERS } from '../shared/match.js';
import { VENUE_IDS } from '../shared/venues.js';

test('every avatar survives being sent as a code', () => {
  for (let i = 0; i < 2000; i++) {
    const a = randomAvatar(),
      c = encode(a);
    assert.ok(isAvatar(c), c);
    assert.deepEqual(decode(c), a);
  }
});
test('every single choice in the editor makes a valid code', () => {
  for (const [f, list] of FIELDS)
    for (let i = 0; i < list.length; i++) assert.equal(decode(encode({ ...decode('ayu'), [f]: i }))[f], i);
});
test('ready-made characters are looks and match the game list', () => {
  assert.deepEqual(Object.keys(PRESETS).sort(), [...CHARACTERS].sort());
  for (const c of CHARACTERS) {
    assert.ok(isLook(c));
    assert.ok(isAvatar(encode(decode(c))));
  }
});
test('made-up looks are refused and never crash', () => {
  const ok = encode(decode('ayu'));
  for (const bad of [
    null,
    7,
    {},
    [],
    '',
    'x',
    'toString',
    '__proto__',
    ok + '0',
    ok.slice(1),
    ok.slice(0, -1),
    `x${'z'.repeat(FIELDS.length)}`,
    `${ok.slice(0, -1)}<`,
    ok.toUpperCase(),
  ]) {
    if (bad === ok) continue;
    assert.equal(isLook(bad), false, String(bad));
    assert.equal(decode(bad).base, 0);
  }
});
test('every court has its files, and only the ones it needs', () => {
  for (const v of VENUE_IDS)
    for (const f of [
      'near.glb',
      'near.webp',
      'near-lo.webp',
      'ground.webp',
      'ground-lo.webp',
      'thumb.webp',
      ...(['harbour', 'terraces'].includes(v) ? ['far.glb', 'far.webp', 'far-lo.webp'] : []),
    ])
      assert.ok(existsSync(new URL(`../client/public/assets/venues/${v}/${f}`, import.meta.url)), `${v}/${f}`);
});
