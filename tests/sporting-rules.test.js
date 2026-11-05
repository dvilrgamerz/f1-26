import test from 'node:test';
import assert from 'node:assert/strict';
import {createSportingState,recordCompoundUse,checkDryTyreRule,
 checkPitEntrySpeed,checkCautionPass} from '../src/sporting-rules.js';
test('dry GP requires two distinct dry compounds; any wet use exempts',()=>{
 const s=createSportingState();
 recordCompoundUse(s,'soft');recordCompoundUse(s,'soft');
 assert.equal(checkDryTyreRule(s).ok,false);
 recordCompoundUse(s,'medium');assert.equal(checkDryTyreRule(s).ok,true);
 const w=createSportingState();recordCompoundUse(w,'intermediate');
 assert.equal(checkDryTyreRule(w).ok,true);
 assert.equal(checkDryTyreRule(createSportingState(),{isRace:false}).ok,true);
});
test('pit speeding only penalizes first entry measured before limiter',()=>{
 const s=createSportingState();
 assert.equal(checkPitEntrySpeed(s,{entered:true,speedMps:28}),true);
 assert.equal(checkPitEntrySpeed(s,{entered:false,speedMps:35}),false);
 assert.equal(checkPitEntrySpeed(s,{entered:true,speedMps:21}),false);
 assert.equal(s.pitSpeedEvents,1);
});
test('overtaking under caution needs clear completed position change',()=>{
 assert.equal(checkCautionPass({caution:true,before:7,after:-7}),true);
 assert.equal(checkCautionPass({caution:true,before:2,after:-2}),false);
 assert.equal(checkCautionPass({caution:false,before:7,after:-7}),false);
});
