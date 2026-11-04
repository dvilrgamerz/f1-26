import test from 'node:test';
import assert from 'node:assert/strict';
import {createOvertakeState,nearestAheadSeconds,updateOvertakeStatus} from '../src/overtake.js';
import {createDriverState,stepPlayer} from '../src/physics.js';

const track={length:1000,width:18,laps:3,curvatureAt:()=>0};
test('overtake qualifies within 1s at detection and unlocks on next lap only',()=>{
 const s=createOvertakeState();
 const p={distance:925,speed:55};
 const ai={distance:972,speed:54,finished:false};
 assert.equal(updateOvertakeStatus(s,p,[ai],1000),'qualified');
 assert.equal(s.available,false);
 p.distance=1020;ai.distance=1060;
 assert.equal(updateOvertakeStatus(s,p,[ai],1000),'available');
 assert.equal(s.available,true);
 p.distance=2005;
 assert.equal(updateOvertakeStatus(s,p,[],1000),'expired');
 assert.equal(s.available,false);
});
test('no opponent in range means no obertake eligibility',()=>{
 const s=createOvertakeState();
 const p={distance:945,speed:40};
 assert.equal(nearestAheadSeconds(p,[]),Infinity);
 assert.equal(updateOvertakeStatus(s,p,[{distance:1030,speed:50}],1000),null);
 p.distance=1100;
 assert.equal(updateOvertakeStatus(s,p,[],1000),null);
 assert.equal(s.available,false);
});
test('overtake boost only works while manually accelerating and eligible',()=>{
 const make=()=>{const x=createDriverState();x.speed=50;x.ers=100;return x};
 const eligible=make(),locked=make();
 stepPlayer(eligible,{throttle:true,overtake:true,overtakeEligible:true},.05,track);
 stepPlayer(locked,{throttle:true,overtake:true,overtakeEligible:false},.05,track);
 assert.equal(eligible.overtakeActive,true);
 assert.ok(eligible.speed>locked.speed);
 assert.ok(eligible.ers<locked.ers);
 stepPlayer(eligible,{overtake:true,overtakeEligible:true},.05,track);
 assert.equal(eligible.overtakeActive,false,'not an autopilot power source');
});
