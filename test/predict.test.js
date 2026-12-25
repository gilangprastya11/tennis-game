import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Predictor } from '../client/src/court/predict.js';
import { HUMAN_SPEED } from '../shared/rules.js';

const DT = 1 / 60,
  LAG = 0.3;
/** Steers right for half a second, with the server's picture arriving LAG late. Returns what the screen shows. */
function run() {
  const p = new Predictor(),
    truth = [];
  let x = 0,
    v = 0;
  const shown = [];
  for (let i = 0; i < 90; i++) {
    const on = i < 30;
    v += Math.max(-40 * DT, Math.min(40 * DT, (on ? HUMAN_SPEED : 0) - v));
    x += v * DT;
    truth.push(x);
    p.update(DT, { x: on ? 1 : 0, z: 0 }, LAG, 0.8, true);
    shown.push((truth[i - Math.round(LAG / DT)] ?? 0) + p.x);
  }
  return { truth, shown };
}

test('your player moves at once, even with a slow connection', () => {
  const { shown } = run();
  assert.ok(shown[6] > 0.15, `${shown[6]} m after a tenth of a second`);
});
test('the prediction matches where the server puts you, without stalls or sliding back', () => {
  const { truth, shown } = run();
  shown.forEach((s, i) => assert.ok(Math.abs(s - truth[i]) < 0.12, `frame ${i}: ${s} and ${truth[i]}`));
  for (let i = 1; i < shown.length; i++) assert.ok(shown[i] >= shown[i - 1] - 0.1, `frame ${i} slides back`);
});
test('nothing is added while the game moves the player itself', () => {
  const p = new Predictor();
  for (let i = 0; i < 30; i++) p.update(DT, { x: 1, z: 0 }, LAG, 0.8, false);
  assert.equal(p.x, 0);
});
