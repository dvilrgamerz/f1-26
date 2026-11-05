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
test('rival AI makes a simulated stop and can respond to yellow/safety car',()=>{
 const car={distance:200,offset:1,lane:1,speed:50,maxSpeed:75,skill:1,number:4,tireWear:20};
 const caution=computeAIDecision(car,[],track,{safetyCar:true});
 assert.equal(caution.targetSpeed,30);
 stepRivalAI(car,.04,track,[],{enablePits:true,grip:1});
 assert.ok(car.pitPlanned);
 car.distance=car.pitAt+.1;
 stepRivalAI(car,.04,track,[],{enablePits:true,grip:1});
 assert.ok(car.pitTimer>0);
 for(let i=0;i<350;i++)stepRivalAI(car,.04,track,[],{enablePits:true,grip:1});
 assert.ok(car.pitStops>=1);
});
