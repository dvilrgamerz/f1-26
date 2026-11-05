import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,CatmullRomCurve3} from 'three';
import {CIRCUITS} from '../src/circuits.js';
import {createDriverState,stepPlayer,stepAI,preventOverlaps} from '../src/physics.js';
import {computeAutoDriveInputs} from '../src/auto-drive.js';
import {createRaceControl,reportIncident} from '../src/race-control.js';
function makeTrack(profile){
 const curve=new CatmullRomCurve3(profile.points.map(([x,z])=>new Vector3(x,0,z)),true,'centripetal',.5);
 curve.arcLengthDivisions=2000;
 const length=curve.getLength();
 const tangent=d=>curve.getTangentAt((((d%length)+length)%length)/length).normalize();
 return {length,laps:3,width:18,curvatureAt(d){
  const a=tangent(d-8),b=tangent(d+8);
  return Math.atan2(a.x*b.z-a.z*b.x,a.x*b.x+a.z*b.z)/16;
 }};
}
for(const profile of CIRCUITS)for(const gridSize of [11,22]){
 test('Auto Drive holds racing line with '+gridSize+' AI on '+profile.id,()=>{
  const track=makeTrack(profile),player=createDriverState();
  Object.assign(player,{number:44,ers:100});
  const rivals=Array.from({length:gridSize-1},(_,i)=>{
    const offset=i%2?4.5:-4.5;
    const ai=createDriverState(17+(gridSize===22?10.2:12.7)*i,offset);
    Object.assign(ai,{number:i+1,lane:offset,maxSpeed:70+(i%5)*1.35,
      skill:.89+(i%3)*.038,pitTimer:0,pitPlanned:false,pitTaken:false});
    return ai;
  });
  const control=createRaceControl();
  let contacts=0,barriers=0,offroad=0,lapCompleted=false;
  const collisionDetails=[];
  const dt=.04;
  for(let i=0;i<5500;i++){
   const input=computeAutoDriveInputs(player,track,rivals,{handling:'balanced',safetyCar:control.flag==='safety-car'});
   stepPlayer(player,{...input,handling:'balanced'},dt,track);
   const traffic=[player,...rivals];
   for(const ai of rivals)stepAI(ai,dt,track,traffic,{enablePits:false,grip:1,safetyCar:control.flag==='safety-car'});
   const closest=rivals.filter(ai=>
      Math.abs(player.distance-ai.distance)<4.2 &&
      Math.abs(player.offset-ai.offset)<2.3);
   if(preventOverlaps(player,rivals,track,dt)){
    contacts++;
    collisionDetails.push({
      time:+(i*dt).toFixed(1),mode:input.mode,pass:player.autoPass,
      player:{d:+player.distance.toFixed(1),offset:+player.offset.toFixed(1),
        speed:+player.speed.toFixed(1),heading:+player.heading.toFixed(2)},
      other:closest.map(ai=>({number:ai.number,d:+ai.distance.toFixed(1),
        offset:+ai.offset.toFixed(1),speed:+ai.speed.toFixed(1),
        mode:ai.aiMode,lane:ai.lane}))
    });
    reportIncident(control,i*dt,player.speed+9);
   }
   if(player.justReset)barriers++;
   if(player.offTrack)offroad++;
   if(player.distance>=track.length){lapCompleted=true;break;}
  }
  const stats={circuit:profile.id,gridSize,lapCompleted,contacts,barriers,offroad,
     distance:Math.round(player.distance),flag:control.flag,incidents:control.incidents,
     collisionDetails};
  console.log('AUTO_RACECRAFT '+JSON.stringify(stats));
  assert.ok(lapCompleted,'finish real lap '+JSON.stringify(stats));
  assert.equal(contacts,0,'collision-free racing '+JSON.stringify(stats));
  assert.equal(barriers,0,'no barriers '+JSON.stringify(stats));
  assert.equal(offroad,0,'no off-road driving '+JSON.stringify(stats));
  assert.equal(control.incidents,0,'do not trigger a safety car due to contact');
 });
}
