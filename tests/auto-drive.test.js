import test from 'node:test';
import assert from 'node:assert/strict';
import {createDriverState,stepPlayer} from '../src/physics.js';
import {computeAutoDriveInputs,isHumanDriveOverride} from '../src/auto-drive.js';
const track={width:18,length:6000,laps:3,curvatureAt:()=>.003};

test('Auto Drive follows a gentle bend through the real player physics and accelerates',()=>{
 const car=createDriverState();
 for(let i=0;i<900;i++){
  const input=computeAutoDriveInputs(car,track,[],{handling:'balanced'});
  stepPlayer(car,{...input,handling:'balanced'},.03,track);
 }
 assert.ok(car.distance>160,'car should drive without manual throttle');
 assert.ok(Math.abs(car.offset)<4,'controller must follow the spline rather than hit barriers');
 assert.ok(car.speed>8);
 assert.equal(car.collisions,0);
 assert.equal(car.damage,0);
});
test('controller recovers lane offset without snapping the car',()=>{
 const car=createDriverState(170,5);
 car.speed=26;
 const decision=computeAutoDriveInputs(car,track);
 assert.ok(decision.steer<0,'positive lateral offset must steer toward center');
 assert.equal(car.offset,5,'controller must not teleport the state');
});
test('controller slows for sharp bends and poor wet traction',()=>{
 const base=createDriverState(0,0);
 base.speed=31;
 const sharp={...track,curvatureAt:()=>.014};
 const dry=computeAutoDriveInputs(base,sharp);
 const wet=computeAutoDriveInputs({...base,wetness:.8},sharp,[],{wetness:.8});
 assert.ok(dry.targetSpeed<60);
 assert.ok(wet.targetSpeed<dry.targetSpeed);
});
test('controller slows for nearby traffic and can change lane',()=>{
 const car=createDriverState(200,0);car.number=44;car.speed=35;
 const rival={...createDriverState(214,0),speed:13,number:2};
 const decision=computeAutoDriveInputs(car,track,[rival]);
 assert.ok(decision.targetSpeed<20);
 assert.ok(Math.abs(decision.targetOffset)>3);
});
test('controller obeys safety car and leaves gearbox in automatic',()=>{
 const car=createDriverState(200);
 car.speed=42;
 const input=computeAutoDriveInputs(car,track,[],{safetyCar:true});
 assert.ok(input.targetSpeed<=27);
 assert.equal(input.brake,true);
 assert.equal(input.gearboxMode,'automatic');
});
test('real steering and pedals override Auto Drive; other keys do not',()=>{
 assert.equal(isHumanDriveOverride(new Set(['KeyA']),{}),true);
 assert.equal(isHumanDriveOverride(new Set(['ArrowUp']),{}),true);
 assert.equal(isHumanDriveOverride(new Set(),{brake:true}),true);
 assert.equal(isHumanDriveOverride(new Set(['KeyM']),{}),false);
});

test('Auto Drive raises straight-line target without exceeding arcade top speed',()=>{
 const straight={...track,curvatureAt:()=>0.00005};
 const car=createDriverState();car.speed=45;
 const input=computeAutoDriveInputs(car,straight);
 assert.ok(input.targetSpeed>=83,'auto pace should permit over 300 km/h on straight');
 assert.ok(input.targetSpeed<=94);
});
test('pit-mode guidance overrides racing line and can brake to zero',()=>{
 const car=createDriverState();car.speed=6;car.offset=-20;
 const input=computeAutoDriveInputs(car,track,[],{
  pitMode:true,targetOffset:-24.5,maxSpeed:0,skipTraffic:true
 });
 assert.equal(input.brake,true);
 assert.equal(input.throttle,false);
 assert.equal(input.mode,'pit');
 assert.equal(input.targetOffset,-24.5);
});

test('Auto Drive uses partial pedals near the target instead of full-stop pulses',()=>{
 const flat={...track,curvatureAt:()=>0};
 const car=createDriverState();car.speed=52;car.ers=80;
 const decision=computeAutoDriveInputs(car,flat,[],{maxSpeed:52});
 assert.equal(decision.throttle,true);
 assert.ok(decision.throttleFraction>0&&decision.throttleFraction<1);
 assert.ok(decision.brakeFraction===0);
 const above=computeAutoDriveInputs({...car,speed:55},flat,[],{maxSpeed:52});
 assert.ok(above.brakeFraction>0&&above.brakeFraction<1);
 assert.equal(above.throttleFraction,0);
});
test('ERS assist is only used on appropriate straights and preserves reserve',()=>{
 const flat={...track,curvatureAt:()=>0};
 const car=createDriverState();car.speed=40;car.ers=85;
 assert.equal(computeAutoDriveInputs(car,flat).ers,true);
 assert.equal(computeAutoDriveInputs({...car,ers:30},flat).ers,false);
 assert.equal(computeAutoDriveInputs(car,flat,[],{safetyCar:true}).ers,false);
 assert.equal(computeAutoDriveInputs(car,flat,[],{pitMode:true,maxSpeed:20}).ers,false);
});

test('Auto Drive holds gap during yellow / safety car without overtaking',()=>{
 const me={...createDriverState(120,0),speed:45,ers:90,number:44};
 const slow={...createDriverState(137,0),speed:15,number:5};
 me.autoPass={number:5,lane:5};
 const safety=computeAutoDriveInputs(me,track,[slow],{safetyCar:true,overtakeEligible:true});
 assert.equal(safety.mode,'safety-car');
 assert.ok(safety.targetSpeed<27);
 assert.equal(safety.overtake,false);
 assert.equal(me.autoPass,null);
 const yellow=computeAutoDriveInputs(me,track,[slow],{yellowFlag:true,overtakeEligible:true});
 assert.equal(yellow.mode,'yellow-flag');
 assert.ok(yellow.targetSpeed<38);
 assert.equal(yellow.ers,false);
 assert.equal(yellow.overtake,false);
});

test('Auto Drive begins an overtake early without rear-ending a slower rival',()=>{
 const car=createDriverState(200,0);Object.assign(car,{number:44,speed:68,ers:85});
 const rival={...createDriverState(310,0),number:2,speed:35};
 const input=computeAutoDriveInputs(car,track,[rival],{overtakeEligible:true});
 assert.equal(input.mode,'passing');
 assert.ok(Math.abs(input.targetOffset)>4,'must plan a full passing lane');
 assert.equal(input.overtake,false,'do not boost until lateral clearance');
 assert.ok(input.targetSpeed<=94);
});
test('Auto Drive refuses to merge through an occupied passing corridor',()=>{
 const car=createDriverState(200,0);Object.assign(car,{number:44,speed:65});
 const leader={...createDriverState(285,0),number:2,speed:35};
 const left={...createDriverState(210,-3),number:3,speed:60};
 const right={...createDriverState(214,3),number:4,speed:60};
 const input=computeAutoDriveInputs(car,track,[leader,left,right]);
 assert.notEqual(input.mode,'passing');
 assert.ok(Math.abs(input.targetOffset)<1,'hold lane while boxed in');
});
test('Auto Drive keeps distance from a closing car until physically alongside',()=>{
 const car=createDriverState(200,0);Object.assign(car,{number:44,speed:66});
 const rival={...createDriverState(218,0),number:2,speed:27};
 const input=computeAutoDriveInputs(car,track,[rival]);
 assert.ok(input.targetSpeed<40,'close following must slow down even if pass queued');
 assert.equal(input.overtake,false);
});
test('Auto Drive will not pass under yellow or safety-car conditions',()=>{
 const car=createDriverState(200,0);Object.assign(car,{number:44,speed:65});
 const rival={...createDriverState(270,0),number:2,speed:25};
 for(const flags of [{yellowFlag:true},{safetyCar:true}]){
  const input=computeAutoDriveInputs(car,track,[rival],flags);
  assert.notEqual(input.mode,'passing');
  assert.equal(input.overtake,false);
  assert.equal(car.autoPass,null);
 }
});
