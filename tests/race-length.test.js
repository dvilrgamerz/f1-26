import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,CatmullRomCurve3} from 'three';
import {CIRCUITS} from '../src/circuits.js';
import {resolveRaceLaps,describeRaceLength,shouldPlanStrategyPit} from '../src/race-length.js';
import {raceLap,isFinished,createDriverState,stepAI} from '../src/physics.js';

test('race length presets and strictly over 305km',()=>{
 assert.equal(resolveRaceLaps('3',1500),3);
 assert.equal(resolveRaceLaps('5',1500),5);
 assert.equal(resolveRaceLaps('20',1500),20);
 assert.equal(resolveRaceLaps('full',1500),204);
 assert.equal(resolveRaceLaps('full',5000),62);
 assert.throws(()=>resolveRaceLaps('full',0),RangeError);
 assert.throws(()=>resolveRaceLaps('200',1500),RangeError);
 assert.match(describeRaceLength('full',1500),/204 LAPS/);
});
for(const c of CIRCUITS)test('full race distance and chequered flag on '+c.id,()=>{
 const curve=new CatmullRomCurve3(c.points.map(([x,z])=>new Vector3(x,0,z)),true,'centripetal',.5);
 curve.arcLengthDivisions=2000;
 const length=curve.getLength(),laps=resolveRaceLaps('full',length);
 assert.ok(laps*length>305000&&(laps-1)*length<=305000);
 assert.equal(isFinished(laps*length-.01,length,laps),false);
 assert.equal(isFinished(laps*length,length,laps),true);
 assert.equal(raceLap((laps-1.2)*length,length,laps),laps-1);
 assert.equal(raceLap(laps*length,length,laps),laps);
});
test('strategic pit once for short GP; repeat in long GP when worn',()=>{
 const base={raceLaps:204,trackLength:1500,distance:12000,tireWear:80,stops:1};
 assert.equal(shouldPlanStrategyPit(base),true);
 assert.equal(shouldPlanStrategyPit({...base,tireWear:10}),false);
 assert.equal(shouldPlanStrategyPit({...base,distance:204*1500-100}),false);
 assert.equal(shouldPlanStrategyPit({raceLaps:5,trackLength:1500,distance:2500,stops:0}),true);
 assert.equal(shouldPlanStrategyPit({raceLaps:5,trackLength:1500,distance:2500,stops:1}),false);
});
test('rival AI can service two tire sets in 20+ lap race',()=>{
 const track={length:1500,width:18,laps:204,curvatureAt:()=>0};
 const ai=createDriverState(10000);Object.assign(ai,{number:44,skill:1,maxSpeed:60,pitTimer:0,
  pitPlanned:false,pitTaken:false,tireWear:76,pitStops:0,lane:0});
 for(let i=0;i<9000&&ai.pitStops<2;i++){
  if(ai.pitStops===1&&ai.pitPhase==='none'&&!ai.pitPlanned)ai.tireWear=76;
  stepAI(ai,.05,track,[],{enablePits:true});
 }
 assert.equal(ai.pitStops,2);
 assert.equal(ai.pitPlanned,false);
});

test('20-lap GP schedules the AI mandatory dry-compound pit without premature wear',()=>{
 const track={length:1500,width:18,laps:20,curvatureAt:()=>0};
 const ai=createDriverState(9*1500);Object.assign(ai,{
  speed:52,number:44,skill:1,maxSpeed:60,pitStops:0,compound:'medium'
 });
 for(let i=0;i<6500 && (ai.pitStops||0)<1;i++)
   stepAI(ai,.05,track,[ai],{enablePits:true});
 assert.equal(ai.pitStops,1,'AI must stop once for different dry tyres');
 assert.equal(ai.compound,'hard');
 assert.ok(ai.tireWear<15,'first 20-lap stop should not require 65% damage');
});
