import test from 'node:test';
import assert from 'node:assert/strict';
import {createDriverState} from '../src/physics.js';
import {updateTires,tireGrip} from '../src/vehicle-dynamics.js';
import {nextRivalPitEntry,stepRivalAI} from '../src/race-ai.js';
import {PIT,isPitLanePosition} from '../src/pit.js';
import {getPodiumFinishers} from '../src/podium-ceremony.js';

const track={length:1500,laps:5,width:18,curvatureAt:()=>.0013};
test('2026-inspired soft/medium/hard compounds degrade at different rates',()=>{
 const cars=['soft','medium','hard'].map(compound=>{
   const car=createDriverState();
   Object.assign(car,{compound,speed:66,lateralG:2.6,tireTemp:100});
   for(let i=0;i<1000;i++)updateTires(car,.04,{onRoad:true,throttle:true});
   return car;
 });
 assert.ok(cars[0].tireWear>cars[1].tireWear);
 assert.ok(cars[1].tireWear>cars[2].tireWear);
 assert.ok(cars[0].tireWear>2&&cars[0].tireWear<15);
});
test('tire end-of-stint performance cliff is shared by rivals and player',()=>{
 const fresh=createDriverState(),old=createDriverState();
 old.tireWear=96;fresh.tireWear=0;
 assert.ok(tireGrip(old)<tireGrip(fresh)*.80);
});
test('pit entrance always falls before a finish line and allows approach',()=>{
 assert.equal(nextRivalPitEntry(200,1500),1385);
 assert.equal(nextRivalPitEntry(1350,1500),2885);
});
test('rival traverses lane without position teleport, changes all four tires and rejoins',()=>{
 const ai=createDriverState(950,3);
 Object.assign(ai,{speed:68,maxSpeed:76,skill:1,number:44,lane:0,compound:'soft',
   tireWear:18});
 let lastDistance=ai.distance,lastOffset=ai.offset;
 let seenLane=false,seenService=false,seenExit=false,finishedStop=false;
 for(let i=0;i<8000;i++){
   stepRivalAI(ai,.04,track,[ai],{enablePits:true,grip:1});
   assert.ok(ai.distance>=lastDistance-1e-8,'rival cannot reverse/teleport');
   assert.ok(ai.distance-lastDistance<=4,'rival cannot skip large track segments');
   assert.ok(Math.abs(ai.offset-lastOffset)<1.6,'no instant lateral move into pit box');
   if(isPitLanePosition(ai.distance,ai.offset,track.length)){
     seenLane=true;
     if(ai.pitPhase==='service')seenService=true;
   }
   if(ai.pitPhase==='exit')seenExit=true;
   lastDistance=ai.distance;lastOffset=ai.offset;
   if(seenExit && ai.pitPhase==='none'){finishedStop=true;break;}
 }
 assert.ok(seenLane,'AI physically reaches pit lane');
 assert.ok(seenService,'AI stops in the garage');
 assert.ok(seenExit,'AI exits after the tire change');
 assert.ok(finishedStop,'AI rejoins the track after the stop');
 assert.equal(ai.pitStops,1);
 assert.equal(ai.compound,'medium');
 assert.ok(ai.tireWear<15);
});
test('top-three ceremony uses actual race order and driver names',()=>{
 const finishers=getPodiumFinishers([
  {name:'HAM',fullName:'Lewis Hamilton',number:44,team:{name:'Ferrari',color:'#dc263a'}},
  {name:'VER',fullName:'Max Verstappen',number:3,team:{name:'Red Bull Racing',color:'#284982'}},
  {name:'RUS',fullName:'George Russell',number:63,team:{name:'Mercedes',color:'#25cab8'}}
 ]);
 assert.deepEqual(finishers.map(d=>d.name),[
   'Lewis Hamilton','Max Verstappen','George Russell'
 ]);
 assert.deepEqual(finishers.map(d=>d.position),[1,2,3]);
});

test('204-lap race: first 2 of 204 laps do not burn through 44 percent tyres',()=>{
 const lapDistance=1500,fullRaceLaps=204,totalDistance=lapDistance*fullRaceLaps;
 assert.ok(totalDistance>=305000,'full distance is the intended Grand Prix');
 const wearByCompound={};
 for(const compound of ['soft','medium','hard']){
   const car=createDriverState(0,0);
   Object.assign(car,{compound,speed:65,lateralG:2.6,tireTemp:97});
   let distance=0;
   while(distance<lapDistance*2){
     const dt=.04;
     updateTires(car,dt,{onRoad:true,throttle:true,brake:false});
     distance+=car.speed*dt;
   }
   wearByCompound[compound]=car.tireWear;
   assert.ok(car.tireWear>1 && car.tireWear<11,
     compound+' wear must be sensible after two laps: '+car.tireWear);
 }
 assert.ok(wearByCompound.soft>wearByCompound.medium);
 assert.ok(wearByCompound.medium>wearByCompound.hard);
});
test('repeated wheel lockups no longer add 1.8% wear per second',()=>{
 const car=createDriverState();
 Object.assign(car,{speed:75,compound:'medium',lateralG:3,tireTemp:110,
   brakeTemp:890,setup:{brakeBias:48}});
 for(let metres=0;metres<3000;metres+=car.speed*.04)
   updateTires(car,.04,{onRoad:true,brake:true});
 assert.ok(car.tireWear>0&&car.tireWear<12,
   'Even persistent lockups across 2 laps should not create 44% wear: '+car.tireWear);
});
