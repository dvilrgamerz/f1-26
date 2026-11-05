import test from 'node:test';import assert from 'node:assert/strict';
import {createRaceControl,reportTrackLimits,reportIncident,stepRaceControl,classificationWithPenalties} from '../src/race-control.js';
test('fourth sustained track-limit infringement produces a five-second penalty',()=>{
 const c=createRaceControl();
 assert.equal(reportTrackLimits(c,3,1),'track-limits-warning');
 assert.equal(reportTrackLimits(c,3.2,1),null);
 reportTrackLimits(c,5,1);
 assert.equal(reportTrackLimits(c,7,1),'track-limits-warning');
 assert.equal(reportTrackLimits(c,9,1),'five-second-penalty');
 assert.equal(c.penaltySeconds,5);
 assert.equal(c.pendingServiceSeconds,5);
});
test('large incident triggers safety car then green flag',()=>{
 const c=createRaceControl();
 assert.equal(reportIncident(c,3,20),'safety-car');
 assert.equal(c.flag,'safety-car');
 for(let i=0;i<280;i++)stepRaceControl(c,.05);
 assert.equal(c.flag,'green');
});
test('classification orders finished drivers by elapsed time plus penalties',()=>{
 const a={finished:true,finishTime:90,penaltySeconds:5};
 const b={finished:true,finishTime:92};
 assert.equal(classificationWithPenalties([a,b])[0],b);
});

test('minor fresh contact produces yellow rather than a safety car',()=>{
 const c=createRaceControl();
 assert.equal(reportIncident(c,3,6),'yellow');
 assert.equal(c.flag,'yellow');
 stepRaceControl(c,5.1);
 assert.equal(c.flag,'green');
});

test('classification puts disqualified driver behind classified finisher',()=>{
 const drivers=[{distance:6000,finished:true,finishTime:80,disqualified:true},
  {distance:6000,finished:true,finishTime:85}];
 assert.equal(classificationWithPenalties(drivers)[0],drivers[1]);
});
