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
test('ACTIVE AERO requires a fast straight and disables on a corner', () => {
  const s = createDriverState();
  s.speed = 60;
  stepPlayer(s, { aero: true, throttle:true }, 0.02, track);
  assert.equal(s.aeroOpen, true);
  stepPlayer(s, { aero: true, throttle:true }, 0.02, { ...track, curvatureAt: () => 0.012 });
  assert.equal(s.aeroOpen, false);
});
test('off-track car hits a barrier without being auto-reset onto the racing line', () => {
  const s = createDriverState(0, 40);
  s.speed = 90;
  stepPlayer(s, { throttle: true }, 0.02, track);
  assert.equal(s.justReset, true); // impact flag, not a position reset
  assert.ok(Math.abs(s.offset) > track.width / 2, 'car must stay outside track after impact');
  assert.ok(Math.abs(s.offset) <= track.width / 2 + 4.7);
  assert.ok(s.speed <= 8);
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
  // Steering symmetry is exact on a straight. On a bend the circuit itself
  // rotates, so left/right trajectories correctly differ relative to it.
  const straight = { ...track, curvatureAt: () => 0 };
  for (let i = 0; i < 25; i++) {
    stepPlayer(left, { steer: steeringAxis(true, false), throttle: true }, 0.02, straight);
    stepPlayer(right, { steer: steeringAxis(false, true), throttle: true }, 0.02, straight);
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

test('manual driving does not follow a bend with neutral steering', () => {
  const turnTrack = { ...track, curvatureAt: () => 0.011 };
  const car = createDriverState();
  car.speed = 37;
  for (let i = 0; i < 25; i++) stepPlayer(car, { throttle: true }, 0.02, turnTrack);
  assert.equal(car.steer, 0);
  assert.ok(car.heading < -0.12, 'relative heading must drift opposite the rotating circuit');
  assert.ok(car.offset < -0.01, 'car must leave the racing line without steering');
});

test('manual cornering requires input and is not driven by automatic speed control', () => {
  const bend = { ...track, curvatureAt: () => 0.012 };
  const neutral = createDriverState(100);
  const steering = createDriverState(100);
  neutral.speed = steering.speed = 42;
  for (let i = 0; i < 28; i++) {
    stepPlayer(neutral, { throttle: true, steer: 0 }, 0.02, bend);
    stepPlayer(steering, { throttle: true, steer: 1 }, 0.02, bend);
  }
  assert.ok(steering.offset > neutral.offset + 1, 'player input must determine the cornering line');
  assert.ok(neutral.speed > 0, 'player should not be auto-braked for approaching a corner');
});

test('car remains stationary without throttle or outside forces', () => {
  const car = createDriverState();
  for (let i = 0; i < 100; i++) stepPlayer(car, {}, 0.02, track);
  assert.equal(car.speed, 0);
  assert.equal(car.distance, 0);
  assert.equal(car.offset, 0);
});

test('A and D physically turn the player car rather than merely updating HUD',()=>{
 const left=createDriverState(),right=createDriverState();
 const straight={...track,width:80,curvatureAt:()=>0};
 left.speed=right.speed=32;
 for(let i=0;i<12;i++){
  stepPlayer(left,{steer:-1,throttle:true},.025,straight);
  stepPlayer(right,{steer:1,throttle:true},.025,straight);
 }
 assert.ok(left.offset<-.3,'A must move car left at speed');
 assert.ok(right.offset>.3,'D must move car right at speed');
 assert.ok(left.heading<0&&right.heading>0);
});

test('continuous AI throttle and brake fractions remain bounded and proportional',()=>{
 const flat={...track,width:60,curvatureAt:()=>0};
 const full=createDriverState(),half=createDriverState(),zero=createDriverState();
 for(let i=0;i<80;i++){
  stepPlayer(full,{throttle:true},.02,flat);
  stepPlayer(half,{throttle:true,throttleFraction:.5},.02,flat);
  stepPlayer(zero,{throttle:false,throttleFraction:0},.02,flat);
 }
 assert.ok(full.speed>half.speed);
 assert.ok(half.speed>zero.speed);
 const fast=createDriverState();fast.speed=28;
 const slow=createDriverState();slow.speed=28;
 stepPlayer(fast,{brake:true},.04,flat);
 stepPlayer(slow,{brake:true,brakeFraction:.25},.04,flat);
 assert.ok(fast.speed<slow.speed,'partial braking must decelerate less');
});

test('contact severity is distinct from accumulated car damage',()=>{
 const flat={width:18,length:1200,laps:3,curvatureAt:()=>0};
 const player=createDriverState(200,0);
 player.speed=21;player.damage=90;
 const ai={distance:203,offset:0,speed:21};
 assert.equal(preventOverlaps(player,[ai],flat,.025),true);
 assert.equal(player.lastContactRelativeSpeed,6);
 const wall=createDriverState(170,flat.width/2+5.5);
 wall.speed=8;
 stepPlayer(wall,{throttle:true,steer:1},.04,flat);
 assert.ok(wall.lastImpactSpeed>0);
});
