import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,CatmullRomCurve3} from 'three';
import {CIRCUITS} from '../src/circuits.js';
import {createDriverState,stepPlayer} from '../src/physics.js';
import {computeAutoDriveInputs} from '../src/auto-drive.js';

// Match the game's real Catmull-Rom splines, without WebGL or the DOM.
function makeTrack(profile){
 const curve=new CatmullRomCurve3(
   profile.points.map(([x,z])=>new Vector3(x,0,z)),true,'centripetal',.5);
 curve.arcLengthDivisions=2000;
 const length=curve.getLength();
 const tangent=d=>curve.getTangentAt((((d%length)+length)%length)/length).normalize();
 return {length,laps:3,width:18,
   curvatureAt(d){
     const a=tangent(d-8),b=tangent(d+8);
     return Math.atan2(a.x*b.z-a.z*b.x,a.x*b.x+a.z*b.z)/16;
   }
 };
}
for(const profile of CIRCUITS){
 test('Auto Drive drives real '+profile.name+' with physical steering/braking',()=>{
   const track=makeTrack(profile),car=createDriverState();
   let hits=0,maxAbsOffset=0,maxSpeed=0,offroad=0,completed=false,elapsed=0;
   let sumAbsSteerDelta=0,steerSamples=0,brakeTransitions=0,lastBrake=false;
   let pedalChangeSum=0,lastThrottle=0,lastBrakeFraction=0;
   for(let i=0;i<13000;i++){
     const input=computeAutoDriveInputs(car,track,[],{handling:'precision'});
     const steerBefore=car.steer;
     const t=input.throttleFraction??(input.throttle?1:0);
     const b=input.brakeFraction??(input.brake?1:0);
     pedalChangeSum+=Math.abs(t-lastThrottle)+Math.abs(b-lastBrakeFraction);
     lastThrottle=t;
     lastBrakeFraction=b;
     stepPlayer(car,{...input,handling:'precision'},.04,track);
     sumAbsSteerDelta+=Math.abs(car.steer-steerBefore);
     steerSamples++;
     if(input.brake!==lastBrake)brakeTransitions++;
     lastBrake=input.brake;
     elapsed+=.04;
     if(car.justReset)hits++;
     if(car.offTrack)offroad++;
     maxAbsOffset=Math.max(maxAbsOffset,Math.abs(car.offset));
     maxSpeed=Math.max(maxSpeed,car.speed);
     if(car.distance>=track.length){completed=true;break;}
   }
   const diag=JSON.stringify({id:profile.id,distance:car.distance.toFixed(1),
     length:track.length.toFixed(1),speed:car.speed.toFixed(1),
     offset:car.offset.toFixed(1),hits,offroad,maxAbsOffset,
     maxSpeed:maxSpeed.toFixed(1),elapsed:elapsed.toFixed(1),
     avgAbsSteerDelta:(sumAbsSteerDelta/Math.max(1,steerSamples)).toFixed(4),
     brakeTransitions,
     pedalChangePerSecond:(pedalChangeSum/elapsed).toFixed(2)});
   console.log('AUTO_DRIVE_METRICS '+diag);
   assert.ok(completed,'Auto Drive must complete a real circuit lap '+diag);
   assert.equal(hits,0,'do not strike barriers '+diag);
   assert.equal(offroad,0,'stay on paved circuit '+diag);
   assert.ok(maxAbsOffset<3.0,'hold a tidy racing line '+diag);
   assert.ok(brakeTransitions<80,'avoid rapid on/off brake chatter '+diag);
   // Deterministic target lap budgets on the real, unshortened circuits.
   // The longer canyon circuit is necessarily slower than Apex in this game.
   const expectedMax={apex:29.8,harbor:30.3,canyon:37.5,alpine:32.0};
   assert.ok(elapsed<=expectedMax[profile.id],
     'meet high-performance Auto Drive lap target '+diag);
   assert.ok(maxSpeed>20,'accelerate at racing speeds '+diag);
 });
}

for(const profile of CIRCUITS){
 test('Auto Drive remains on-track in heavy rain at '+profile.name,()=>{
   const track=makeTrack(profile),car=createDriverState();
   car.compound='wet';car.wetness=.78;
   let hits=0,offroad=0,completed=false,maxOffset=0;
   for(let i=0;i<18000;i++){
     const input=computeAutoDriveInputs(car,track,[],{handling:'precision',wetness:.78});
     stepPlayer(car,{...input,handling:'precision',wetness:.78},.04,track);
     if(car.justReset)hits++;
     if(car.offTrack)offroad++;
     maxOffset=Math.max(maxOffset,Math.abs(car.offset));
     if(car.distance>=track.length){completed=true;break;}
   }
   const debug=JSON.stringify({id:profile.id,distance:car.distance,
     speed:car.speed,hits,offroad,maxOffset});
   assert.ok(completed,'finish heavy-rain lap '+debug);
   assert.equal(hits,0,'no wall impact in rain '+debug);
   assert.equal(offroad,0,'no off-track time in rain '+debug);
 });
}

for(const profile of CIRCUITS){
 test('Auto Drive in default BALANCED handling tracks '+profile.name+' cleanly',()=>{
   const track=makeTrack(profile),car=createDriverState();
   let elapsed=0,hits=0,offroad=0,maxOffset=0,completed=false;
   for(let i=0;i<13000;i++){
     const input=computeAutoDriveInputs(car,track,[],{handling:'balanced'});
     stepPlayer(car,{...input,handling:'balanced'},.04,track);
     elapsed+=.04;
     if(car.justReset)hits++;
     if(car.offTrack)offroad++;
     maxOffset=Math.max(maxOffset,Math.abs(car.offset));
     if(car.distance>=track.length){completed=true;break;}
   }
   const summary={circuit:profile.id,elapsed:Number(elapsed.toFixed(2)),
      maxOffset:Number(maxOffset.toFixed(2)),hits,offroad};
   console.log('AUTO_DRIVE_BALANCED '+JSON.stringify(summary));
   assert.ok(completed,'balanced mode should finish lap: '+JSON.stringify(summary));
   assert.equal(hits,0,'balanced mode barrier collisions: '+JSON.stringify(summary));
   assert.equal(offroad,0,'balanced mode leaves track: '+JSON.stringify(summary));
   const expectedMax={apex:30.0,harbor:30.5,canyon:38.0,alpine:32.0};
   assert.ok(elapsed<=expectedMax[profile.id],
     'balanced handling should remain fast: '+JSON.stringify(summary));
 });
}
