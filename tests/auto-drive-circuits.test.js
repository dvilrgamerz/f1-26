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
   assert.ok(hits<=2,'avoid repeated barrier strikes '+diag);
   assert.ok(offroad<200,'avoid prolonged off-track driving '+diag);
   assert.ok(maxSpeed>20,'accelerate at racing speeds '+diag);
 });
}
