import test from 'node:test';
import assert from 'node:assert/strict';
import {createSportingState,recordCompoundUse,checkDryTyreRule,
 checkPitEntrySpeed,checkCautionPass,trackCautionOvertakes} from '../src/sporting-rules.js';
test('sunny GP requires two distinct slick compounds; wet tyres are rejected',()=>{
 const s=createSportingState();
 recordCompoundUse(s,'soft');recordCompoundUse(s,'soft');
 assert.equal(checkDryTyreRule(s).ok,false);
 recordCompoundUse(s,'medium');assert.equal(checkDryTyreRule(s).ok,true);
 const mandatory=createSportingState();
 recordCompoundUse(mandatory,'soft');recordCompoundUse(mandatory,'hard');
 assert.equal(checkDryTyreRule(mandatory).ok,false,'medium is mandatory on game tracks');
 const w=createSportingState();assert.equal(recordCompoundUse(w,'intermediate'),false);
 assert.equal(recordCompoundUse(w,'wet'),false);
 assert.equal(checkDryTyreRule(w).ok,false);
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

test('illegal yellow overtake penalized once after crossing alongside gradually',()=>{
 const s=createSportingState(),player={distance:100,number:44};
 const rival={distance:125,number:2};
 assert.deepEqual(trackCautionOvertakes(s,player,[rival],true),[]);
 player.distance=124;
 assert.deepEqual(trackCautionOvertakes(s,player,[rival],true),[]);
 player.distance=134;
 assert.deepEqual(trackCautionOvertakes(s,player,[rival],true),[2]);
 assert.equal(s.flagOvertakes,1);
 assert.deepEqual(trackCautionOvertakes(s,player,[rival],true),[]);
 trackCautionOvertakes(s,player,[rival],false);
 assert.equal(s.cautionWatch.size,0);
});
