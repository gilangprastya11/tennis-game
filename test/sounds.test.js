import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { VENUE_IDS } from '../shared/venues.js';

const map = JSON.parse(readFileSync('client/src/sounds.json', 'utf8')),
  code = readFileSync('client/src/sound/sfx.js', 'utf8');

test('clips are whole, in order and never overlap', () => {
  for (const f of ['hits', 'places']) {
    const all = Object.values(map[f])
      .flat()
      .sort((a, b) => a[0] - b[0]);
    let end = map.mark;
    for (const [at, d, pre = 0] of all) {
      assert.ok(at >= end && d > 0.03 && pre >= 0 && pre < d, `${f} ${at}`);
      end = at + d;
    }
  }
});
test('the files are long enough for every clip and small enough for phones', () => {
  for (const [f, rate, max] of [
    ['hits', 128, 400],
    ['places', 80, 1100],
  ]) {
    const n = statSync(`client/public/assets/${f}.mp3`).size,
      end = Math.max(
        ...Object.values(map[f])
          .flat()
          .map((c) => c[0] + c[1]),
      );
    assert.ok((n * 8) / (rate * 1000) >= end, `${f} is cut short`);
    assert.ok(n < max * 1024, `${f} is ${n} bytes`);
  }
});
test('every court has a background', () => {
  for (const v of VENUE_IDS) assert.equal(map.places[v]?.length, 1, v);
});
test('every sound the game asks for exists', () => {
  const names = [...code.matchAll(/play\('(\w+)'/g)]
    .map((m) => m[1])
    .concat([...code.matchAll(/(?:hard|clay|grass): \[([^\]]+)\]/g)].flatMap((m) => m[1].match(/\w+/g)));
  assert.ok(names.length > 15);
  for (const n of names) assert.ok(map.hits[n] ?? map.places[n], n);
});
