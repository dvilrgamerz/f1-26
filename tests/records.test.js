import test from 'node:test';
import assert from 'node:assert/strict';
import { bestLapKey, readBestLap, saveBestLap } from '../src/records.js';

test('personal bests are circuit-specific and slower laps do not replace records', () => {
  const memory = new Map();
  const storage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
  assert.equal(saveBestLap('apex', 70.123, storage), true);
  assert.equal(saveBestLap('apex', 75, storage), false);
  assert.equal(readBestLap('apex', storage), 70.123);
  assert.equal(readBestLap('harbor', storage), null);
  assert.equal(saveBestLap('apex', 68.4, storage), true);
  assert.equal(readBestLap('apex', storage), 68.4);
  assert.notEqual(bestLapKey('apex'), bestLapKey('harbor'));
});

test('invalid and blocked storage cannot crash a race', () => {
  const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
  assert.equal(readBestLap('apex', blocked), null);
  assert.equal(saveBestLap('apex', 65, blocked), false);
  assert.equal(saveBestLap('apex', 0, null), false);
  assert.equal(saveBestLap('apex', Infinity, null), false);
  assert.equal(saveBestLap('apex', NaN, null), false);
  assert.equal(saveBestLap('apex', -1, null), false);
  assert.equal(saveBestLap('apex', 10000, null), false);
});
