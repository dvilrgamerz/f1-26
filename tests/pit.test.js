import test from 'node:test';
import assert from 'node:assert/strict';
import {PIT, COMPOUNDS, pitLocalDistance, pitOffsetAt, isPitAccess,
 isPitLanePosition, crossesPitWall, createPitState, canBeginPitStop, stepPitStop} from '../src/pit.js';
import {createDriverState, stepPlayer} from '../src/physics.js';

const track={length:1500,width:18,laps:3,curvatureAt:()=>0.0001};

test('pit entry wraps across start-finish and pit lane follows the entry and exit',()=>{
 assert.equal(pitLocalDistance(1500-60,1500),-60);
 assert.equal(pitLocalDistance(1500+PIT.box,1500),PIT.box);
 assert.equal(isPitAccess(1500-85,1500),true);
 assert.equal(isPitAccess(500,1500),false);
 assert.equal(pitOffsetAt(PIT.box),PIT.offset);
 assert.ok(pitOffsetAt(PIT.entryStart)>PIT.offset);
 assert.ok(pitOffsetAt(PIT.exitEnd)>PIT.offset);
 assert.equal(isPitLanePosition(1500+PIT.box,PIT.offset,1500),true);
 assert.equal(isPitLanePosition(1500+PIT.box,0,1500),false);
 assert.equal(crossesPitWall(-18,-9,1500+PIT.box,1500),true);
 assert.equal(crossesPitWall(-18,-9,1500-85,1500),false);
});

test('pit lane speed limiter restricts car but does not accelerate by itself',()=>{
 const car=createDriverState(1500+PIT.box,PIT.offset);
 car.speed=49;
 stepPlayer(car,{throttle:true},.04,track);
 assert.ok(car.speed<=PIT.speedLimit+0.0001);
 assert.equal(car.offTrack,false,'pit lane is a valid drivable surface');
 car.speed=0;
 stepPlayer(car,{},.04,track);
 assert.equal(car.speed,0);
});

test('stop requires manually arriving at the box and a PIT command',()=>{
 const p=createPitState();
 const car=createDriverState(1500+PIT.box,PIT.offset);
 assert.equal(canBeginPitStop(p,car,1500),true);
 assert.equal(stepPitStop(p,car,.02,1500,false),null);
 assert.equal(p.status,'idle','do not automatically park driver');
 car.speed=15;
 assert.equal(canBeginPitStop(p,car,1500),false);
 assert.equal(stepPitStop(p,car,.02,1500,true),null);
 car.speed=2;
 car.offset=PIT.offset+1.5;
 assert.equal(stepPitStop(p,car,.02,1500,true),'started');
 assert.equal(p.status,'servicing');
 assert.equal(car.speed,0);
});

test('pit crew changes four tires once, resets wear and releases after service timer',()=>{
 const pit=createPitState();
 pit.selectedCompound='hard';
 const car=createDriverState(1500+PIT.box,PIT.offset);
 car.compound='medium';
 car.tireWear=58;
 assert.equal(stepPitStop(pit,car,0,1500,true),'started');
 let changes=0,releases=0;
 for(let i=0;i<250;i++){
   const e=stepPitStop(pit,car,.02,1500);
   if(e==='tires-changed')changes++;
   if(e==='release')releases++;
 }
 assert.equal(changes,1);
 assert.equal(releases,1);
 assert.equal(car.compound,'hard');
 assert.equal(car.tireWear,0);
 assert.equal(pit.stopped,1);
 assert.equal(pit.status,'release');
 assert.equal(pit.lastStopTime,PIT.serviceTime);
 assert.ok(COMPOUNDS.soft.grip>COMPOUNDS.medium.grip);
 assert.ok(COMPOUNDS.medium.grip>COMPOUNDS.hard.grip);
 car.distance += 9;
 assert.equal(stepPitStop(pit,car,.02,1500),'departed');
 assert.equal(pit.status,'idle');
});

test('paused service does not progress without physics ticks',()=>{
 const pit=createPitState();
 const car=createDriverState(PIT.box,PIT.offset);
 stepPitStop(pit,car,0,1500,true);
 assert.equal(pit.elapsed,0);
 stepPitStop(pit,car,0,1500);
 assert.equal(pit.elapsed,0);
});

test('pit lane wall blocks driving across at the middle, entry remains open',()=>{
 const car=createDriverState(PIT.box,-14.8);
 car.speed=20;
 car.heading=Math.PI/3;
 stepPlayer(car,{steer:1,throttle:true},.05,track);
 assert.ok(car.offset < -14.6, 'player cannot drive through the solid pit divider');
 assert.ok(car.speed < 20, 'wall collision slows the car');
});

test('five second penalty delays tire crew before service begins',()=>{
 const pit=createPitState(),car=createDriverState();
 pit.status='servicing';pit.penaltyHoldRemaining=5;pit.penaltyHoldServed=0;
 for(let i=0;i<99;i++)stepPitStop(pit,car,.05,1000);
 assert.equal(pit.elapsed,0,'no tire work while serving stewards hold');
 assert.equal(pit.changed,false);
 assert.equal(stepPitStop(pit,car,.05,1000),'penalty-served');
 assert.equal(pit.penaltyHoldRemaining,0);
 assert.ok(pit.penaltyHoldServed>=4.99);
 stepPitStop(pit,car,.05,1000);
 assert.ok(pit.elapsed>0,'service begins after hold');
});
