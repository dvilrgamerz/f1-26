import test from 'node:test';import assert from 'node:assert/strict';
import {computeAIDecision,stepRivalAI} from '../src/race-ai.js';
const track={width:18,length:1500,laps:3,curvatureAt:()=>.001};
test('AI plans different line around close slower opponent, rather than ghosting',()=>{
 const fast={distance:100,offset:0,lane:0,speed:50,maxSpeed:76,skill:1,number:44};
 const slow={distance:115,offset:0,lane:0,speed:28,maxSpeed:55,skill:1,number:55};
 const decision=computeAIDecision(fast,[fast,slow],track);
 assert.ok(Math.abs(decision.targetOffset)>3.9);
 assert.ok(decision.targetSpeed<76);
 assert.ok(['overtaking','avoiding'].includes(decision.mode));
});
test('rival AI drives through the actual pit lane, services tires and rejoins',()=>{
 const car={distance:200,offset:1,lane:1,speed:50,maxSpeed:75,skill:1,
   number:4,tireWear:20,tireTemp:90,compound:'medium'};
 const caution=computeAIDecision(car,[],track,{safetyCar:true});
 assert.equal(caution.targetSpeed,30);
 for(let i=0;i<10000 && (car.pitStops||0)<1;i++)
   stepRivalAI(car,.04,track,[],{enablePits:true,grip:1});
 assert.equal(car.pitStops,1,'AI must stop at a pit box');
 assert.equal(car.compound,'hard');
 assert.ok(car.tireWear<10,'new tires must reset wear');
 assert.ok(car.distance<track.length*track.laps);
});

test('rivals stop changing lane and limit speed during caution',()=>{
 const car={distance:100,offset:-4.2,lane:-4.2,speed:53,maxSpeed:82,number:44};
 const ahead={distance:118,offset:-4.2,speed:19,number:2};
 for(const [condition,limit,mode] of [
  [{safetyCar:true},30,'safety-car'],[{yellowFlag:true},38,'yellow-flag']]){
  const decision=computeAIDecision(car,[car,ahead],track,condition);
  assert.equal(decision.mode,mode);
  assert.equal(decision.targetOffset,-4.2);
  assert.ok(decision.targetSpeed<=limit);
 }
});

test('rival AI refuses to sweep across the player car while overtaking',()=>{
 const car={distance:548,offset:-3.1,lane:-4.5,speed:65,maxSpeed:82,number:1};
 const blockingPlayer={distance:546.1,offset:-.7,speed:60,number:44};
 const slower={distance:564,offset:-4.5,speed:23,maxSpeed:50,number:2};
 const decision=computeAIDecision(car,[car,blockingPlayer,slower],track);
 assert.ok(Math.abs(decision.targetOffset-car.offset)<.01,
   'AI must hold position when another car occupies its crossing corridor');
 assert.notEqual(decision.mode,'overtaking');
});
test('rival AI still plans an overtake when both lanes are clear',()=>{
 const car={distance:100,offset:-4.5,lane:-4.5,speed:60,maxSpeed:80,number:1};
 const slow={distance:114,offset:-4.5,speed:27,maxSpeed:52,number:2};
 const decision=computeAIDecision(car,[car,slow],track);
 assert.ok(Math.abs(decision.targetOffset-car.offset)>3,'must use a clear lane');
 assert.ok(['overtaking','avoiding'].includes(decision.mode));
});

test('rival AI overtakes on its existing side instead of crossing the leading car',()=>{
 const car={distance:1048.3,offset:-2.9,lane:-4.5,speed:46.6,maxSpeed:80,number:1};
 const player={distance:1052.2,offset:-.5,speed:40.6,number:44};
 const decision=computeAIDecision(car,[car,player],track);
 assert.equal(decision.mode,'overtaking');
 assert.ok(decision.targetOffset<car.offset,
  'AI behind left of player must pass left, not merge across player');
});
