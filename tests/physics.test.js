import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clamp, mod, kmh, raceLap, isFinished, formatTime, createDriverState,
  stepPlayer, stepAI, getStandings, steeringAxis, preventOverlaps
} from '../src/physics.js';

const track = { width: 18, length: 1000, laps: 3, curvatureAt: () => 0.001 };
test('wraps negative distance and clamps numbers', () => {
  assert.equal(mod(-10, 100), 90);
  assert.equal(clamp(101, 0, 100), 100);
  assert.equal(kmh(50), 180);
});
test('tracks lap boundaries and race finish without counting a partial lap', () => {
  assert.equal(raceLap(0, 1000), 1);
  assert.equal(raceLap(999.9, 1000), 1);
  assert.equal(raceLap(1000, 1000), 2);
  assert.equal(raceLap(2999, 1000), 3);
  assert.equal(isFinished(2999, 1000), false);
  assert.equal(isFinished(3000, 1000), true);
  assert.equal(formatTime(62.456), '01:02.456');
});
test('throttle accelerates and braking reduces speed', () => {
  const s = createDriverState();
  for (let i = 0; i < 100; i++) stepPlayer(s, { throttle: true }, 0.016, track);
  assert.ok(s.speed > 10 && s.distance > 0);
  const before = s.speed;
  for (let i = 0; i < 50; i++) stepPlayer(s, { brake: true }, 0.016, track);
  assert.ok(s.speed < before);
});
test('ERS drains when deployed and regenerates after release', () => {
  const s = createDriverState();
  s.speed = 30;
  stepPlayer(s, { throttle: true, ers: true }, 0.05, track);
  assert.ok(s.ers < 100);
  const battery = s.ers;
  stepPlayer(s, {}, 0.05, track);
  assert.ok(s.ers > battery);
});
test('DRS requires a fast straight and disables on a corner', () => {
  const s = createDriverState();
  s.speed = 60;
  stepPlayer(s, { drs: true }, 0.02, track);
  assert.equal(s.drs, true);
  stepPlayer(s, { drs: true }, 0.02, { ...track, curvatureAt: () => 0.012 });
  assert.equal(s.drs, false);
});
test('off-track car slows down and cannot disappear infinitely away', () => {
  const s = createDriverState(0, 40);
  s.speed = 90;
  stepPlayer(s, { throttle: true }, 0.02, track);
  assert.equal(s.justReset, true);
  assert.ok(Math.abs(s.offset) < track.width / 2);
  assert.ok(s.speed <= 16);
});
test('AI advances independently and standings are distance ordered', () => {
  const p = { ...createDriverState(50), name: 'YOU' };
  const ai = { ...createDriverState(20), name: 'RIVAL', lane: 0, phase: 0, maxSpeed: 70, skill: 1 };
  stepAI(ai, 0.05, track);
  assert.ok(ai.distance > 20);
  const standings = getStandings(p, [ai]);
  assert.equal(standings[0].name, 'YOU');
});

test('A and Left Arrow steer left; D and Right Arrow steer right', () => {
  assert.equal(steeringAxis(true, false), -1);
  assert.equal(steeringAxis(false, true), 1);
  assert.equal(steeringAxis(true, true), 0);
  const left = createDriverState();
  const right = createDriverState();
  left.speed = 34;
  right.speed = 34;
  for (let i = 0; i < 25; i++) {
    stepPlayer(left, { steer: steeringAxis(true, false), throttle: true }, 0.02, track);
    stepPlayer(right, { steer: steeringAxis(false, true), throttle: true }, 0.02, track);
  }
  assert.ok(left.offset < -0.01, 'A must move toward left of racing direction');
  assert.ok(right.offset > 0.01, 'D must move toward right of racing direction');
  assert.ok(Math.abs(left.offset + right.offset) < 0.05, 'left/right have symmetric response');
});

test('one collision does not register dozens of contacts during repeated physics steps', () => {
  const p = createDriverState(60, 0);
  p.speed = 65;
  const rival = createDriverState(62, 0);
  rival.speed = 57;
  assert.equal(preventOverlaps(p, [rival], track, 0.016), true);
  assert.equal(preventOverlaps(p, [rival], track, 0.016), false);
  assert.equal(p.collisions, 1);
  assert.ok(p.contactCooldown > 1);
});
