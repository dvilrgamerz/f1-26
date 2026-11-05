import test from 'node:test';
import assert from 'node:assert/strict';
import {createDriverState,stepPlayer} from '../src/physics.js';
import {shiftGear,stepGearbox,GEAR_TOP_SPEED,engineRpm,gearboxTorqueFactor} from '../src/gearbox.js';
const track={width:18,length:10000,laps:3,curvatureAt:()=>0};

test('automatic gearbox upshifts and downshifts with stable hysteresis',()=>{
 const car=createDriverState();
 car.speed=23;stepGearbox(car,'automatic');assert.equal(car.gear,3);
 car.speed=18;stepGearbox(car,'automatic');assert.equal(car.gear,3);
 car.speed=16;stepGearbox(car,'automatic');assert.equal(car.gear,2);
 car.speed=0;stepGearbox(car,'automatic');assert.equal(car.gear,1);
 assert.equal(car.gearboxMode,'automatic');
});
test('manual gearbox holds gear, enforces 8-speed limits and rejects dangerous downshifts',()=>{
 const car=createDriverState();car.speed=35;
 stepGearbox(car,'manual');assert.equal(car.gear,1);
 assert.deepEqual(shiftGear(car,-1),{ok:false,reason:'Gear limit reached'});
 for(let i=0;i<7;i++)assert.equal(shiftGear(car,1).ok,true);
 assert.equal(car.gear,8);
 assert.equal(shiftGear(car,1).ok,false);
 assert.equal(shiftGear(car,-1).ok,true);
 car.speed=100;
 assert.equal(shiftGear(car,-1).ok,false);
 assert.equal(car.gear,7);
});
test('manual first gear hits a limiter; an upshift allows further acceleration',()=>{
 const car=createDriverState();
 for(let i=0;i<300;i++)stepPlayer(car,{throttle:true,gearboxMode:'manual'},.04,track);
 assert.equal(car.gear,1);
 assert.ok(car.speed<=GEAR_TOP_SPEED[0]);
 assert.equal(car.revLimiter,true);
 assert.equal(shiftGear(car,1).ok,true);
 for(let i=0;i<120;i++)stepPlayer(car,{throttle:true,gearboxMode:'manual'},.04,track);
 assert.ok(car.speed>GEAR_TOP_SPEED[0]);
 assert.ok(car.speed<=GEAR_TOP_SPEED[1]);
});
test('automatic gearbox accelerates through multiple gears without player shifts',()=>{
 const car=createDriverState();
 for(let i=0;i<260;i++)stepPlayer(car,{throttle:true,gearboxMode:'automatic'},.04,track);
 assert.ok(car.speed>GEAR_TOP_SPEED[1]);
 assert.ok(car.gear>=3);
});
test('engine rpm and torque respond to chosen gear',()=>{
 assert.ok(engineRpm(20,2)>engineRpm(20,4));
 assert.ok(gearboxTorqueFactor(8,6)<gearboxTorqueFactor(8,1));
});
test('neutral controls never enable steering autopilot in either gearbox mode',()=>{
 for(const mode of ['manual','automatic']){
  const car=createDriverState();
  car.speed=30;const bend={...track,curvatureAt:()=>.01};
  for(let i=0;i<30;i++)stepPlayer(car,{throttle:true,gearboxMode:mode},.02,bend);
  assert.ok(car.offset<0);
 }
});
