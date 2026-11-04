import test from 'node:test';
import assert from 'node:assert/strict';
import {WHEELBASE,tireGrip,getSteeringDynamics,updateTires,estimateGear} from '../src/vehicle-dynamics.js';
import {createDriverState,stepPlayer} from '../src/physics.js';
const track={length:1300,width:18,laps:3,curvatureAt:()=>0};
test('high-speed tire demand is grip-limited and manual steering creates yaw',()=>{
 const low=createDriverState(),high=createDriverState();
 low.speed=25;high.speed=75;low.steer=1;high.steer=1;
 const yawLow=getSteeringDynamics(low,.05,true,'precision');
 const yawHigh=getSteeringDynamics(high,.05,true,'precision');
 assert.ok(yawLow>0&&yawHigh>0);
 assert.ok(high.lateralG<4.3);
 assert.ok(WHEELBASE>=3.4);
 assert.equal(getSteeringDynamics(createDriverState(),.05),0);
});
test('off road, worn and cold tires lose grip',()=>{
 const car=createDriverState();car.compound='soft';
 car.tireTemp=100;
 const peak=tireGrip(car,true);
 car.tireWear=80;
 assert.ok(tireGrip(car,true)<peak);
 car.tireWear=0;car.tireTemp=62;
 assert.ok(tireGrip(car,true)<peak);
 assert.ok(tireGrip(car,false)<peak*.55);
});
test('tires heat under load; wear increases with lateral work and braking warms brakes',()=>{
 const car=createDriverState();
 car.speed=52;car.lateralG=3;car.brakeTemp=300;car.tireTemp=75;
 for(let i=0;i<50;i++)updateTires(car,.05,{onRoad:true,brake:true});
 assert.ok(car.tireTemp>75);
 assert.ok(car.brakeTemp>300);
 assert.ok(car.tireWear>0);
});
test('gear readout rises with speed and never exceeds eight',()=>{
 assert.equal(estimateGear(0),1);
 assert.equal(estimateGear(12),2);
 assert.equal(estimateGear(95),8);
});
test('no steering input never produces automatic world steering on a curved circuit',()=>{
 const car=createDriverState();
 car.speed=38;
 const bend={...track,curvatureAt:()=>.009};
 for(let i=0;i<20;i++)stepPlayer(car,{throttle:true},.03,bend);
 assert.ok(Math.abs(car.heading)>.05);
 assert.ok(car.offset<0);
});
