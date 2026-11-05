import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,CatmullRomCurve3} from 'three';
import {CIRCUITS} from '../src/circuits.js';
import {PIT,createPitState,stepPitStop,canBeginPitStop} from '../src/pit.js';
import {createDriverState,stepPlayer} from '../src/physics.js';
import {computeAutoDriveInputs} from '../src/auto-drive.js';
import {createAutoPitState,queueAutoPit,getAutoPitGuidance,autoPitComplete} from '../src/auto-pit.js';

// Match world.js curvature exactly without a DOM or WebGL renderer.
function createTestCircuit(profile){
 const curve=new CatmullRomCurve3(
   profile.points.map(([x,z])=>new Vector3(x,0,z)),true,'centripetal',.5);
 curve.arcLengthDivisions=2000;
 const length=curve.getLength();
 const tangent=d=>curve.getTangentAt((((d%length)+length)%length)/length).normalize();
 return {length,laps:3,width:18,
   curvatureAt(distance){
     const a=tangent(distance-8),b=tangent(distance+8);
     return Math.atan2(a.x*b.z-a.z*b.x,a.x*b.x+a.z*b.z)/16;
   }
 };
}
for(const circuit of CIRCUITS){
 test('Auto Pit physically drives '+circuit.name+' entry, box and exit',()=>{
  const track=createTestCircuit(circuit);
  const pit=createPitState(),autoPit=createAutoPitState();
  const player=createDriverState(track.length-360,0);
  player.speed=22;player.compound='medium';
  pit.selectedCompound='soft';
  assert.ok(queueAutoPit(autoPit,player,pit,track.length));
  const dt=.035;
  const events=[];
  let wallHits=0,completed=false,minOffset=0;
  const sample=[];
  for(let i=0;i<10000;i++){
    const guide=getAutoPitGuidance(autoPit,player,pit,track.length);
    if(pit.status!=='servicing'){
      const input=computeAutoDriveInputs(player,track,[],{
        targetOffset:guide?.targetOffset??0,maxSpeed:guide?.targetSpeed??84,
        skipTraffic:true,pitMode:!!guide,handling:'precision'
      });
      stepPlayer(player,{...input,handling:'precision'},dt,track);
    }
    const event=stepPitStop(pit,player,dt,track.length,
      (autoPit.phase==='box'&&canBeginPitStop(pit,player,track.length)));
    if(event)events.push(event);
    if(player.justReset)wallHits++;
    minOffset=Math.min(minOffset,player.offset);
    if(i%200===0)sample.push([
      +((player.distance-track.length).toFixed(1)),
      +(player.offset.toFixed(1)),+(player.speed.toFixed(1)),autoPit.phase,pit.status
    ]);
    if(autoPitComplete(autoPit,player,pit)){completed=true;break;}
  }
  const debug=JSON.stringify({circuit:circuit.id,events,wallHits,minOffset,
    local:(player.distance-track.length).toFixed(2),
    offset:player.offset.toFixed(2),speed:player.speed.toFixed(2),
    phase:autoPit.phase,pit:pit.status,sample:sample.slice(0,35)});
  assert.equal(events.filter(e=>e==='started').length,1,'start once '+debug);
  assert.equal(events.filter(e=>e==='tires-changed').length,1,'change once '+debug);
  assert.equal(events.filter(e=>e==='release').length,1,'release once '+debug);
  assert.equal(player.compound,'soft','correct tires '+debug);
  assert.equal(wallHits,0,'avoid barrier impacts '+debug);
  assert.ok(completed,'rejoin track after pit '+debug);
 });
}
