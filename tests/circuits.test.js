import test from 'node:test';
import assert from 'node:assert/strict';
import { CIRCUITS, getCircuit, circuitBounds, SECTOR_FRACTIONS } from '../src/circuits.js';

test('four distinct fictional circuits with bounded geometry and unique identifiers', () => {
  assert.equal(CIRCUITS.length, 4);
  assert.equal(new Set(CIRCUITS.map(c => c.id)).size, 4);
  assert.equal(new Set(CIRCUITS.map(c => JSON.stringify(c.points))).size, 4);
  for (const circuit of CIRCUITS) {
    const bounds = circuitBounds(circuit.points);
    assert.ok(bounds.maxX - bounds.minX > 300);
    assert.ok(bounds.maxZ - bounds.minZ > 180);
    assert.ok(circuit.points.length >= 16);
    assert.ok(circuit.points.every(p => p.length === 2 && p.every(Number.isFinite)));
    assert.ok(circuit.name && circuit.description && circuit.landscape);
  }
});

test('unknown circuit ids cannot instantiate an undefined track', () => {
  assert.equal(getCircuit('apex').name, 'APEX CIRCUIT');
  assert.equal(getCircuit('missing').id, 'apex');
  assert.equal(getCircuit().id, 'apex');
});

test('sectors partition an entire lap without overlapping boundaries', () => {
  assert.deepEqual(SECTOR_FRACTIONS, [0, 1 / 3, 2 / 3]);
  assert.throws(() => circuitBounds([]), /at least three/);
});
