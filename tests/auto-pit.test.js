import test from 'node:test';
import assert from 'node:assert/strict';
import {PIT,createPitState,stepPitStop,canBeginPitStop} from '../src/pit.js';
import {createDriverState,stepPlayer} from '../src/physics.js';
import {computeAutoDriveInputs} from '../src/auto-drive.js';
import {createAutoPitState,queueAutoPit,cancelAutoPit,getAutoPitGuidance,
 autoPitComplete,autoPitActive,autoPitSuggestedCompound} from '../src/auto-pit.js';
const length=1800;
const track={width:18,length,laps:4,curvatureAt:()=>0.0001};

test('queue uses a safely reachable next pit entry and can cancel',()=>{
 const p=createPitState(),a=createAutoPitState(),car=createDriverState(500);
 assert.equal(queueAutoPit(a,car,p,length,{driveMode:'auto',gearboxMode:'manual'}),true);
 assert.equal(a.entryDistance,length+PIT.entryStart);
 assert.equal(a.returnGearbox,'manual');
 assert.equal(queueAutoPit(a,car,p,length),false);
 assert.equal(cancelAutoPit(a),true);
 assert.equal(autoPitActive(a),false);
 car.distance=length+PIT.entryStart-12;
 assert.equal(queueAutoPit(a,car,p,length),true);
 assert.equal(a.entryDistance,length*2+PIT.entryStart);
});
test('the automatic pit controller must physically enter, service and leave',()=>{
 const a=createAutoPitState(),pit=createPitState();
 const car=createDriverState(length-360,0);
 car.speed=33;
 assert.ok(queueAutoPit(a,car,pit,length));
 let start=0,change=0,release=0,finished=false,wallContacts=0;
 let minOffset=0;
 for(let i=0;i<9500;i++){
  const guidance=getAutoPitGuidance(a,car,pit,length);
  const input= guidance?.service?{}:computeAutoDriveInputs(car,track,[],{
   targetOffset:guidance?.targetOffset??0,
   maxSpeed:guidance?.targetSpeed??80,skipTraffic:true,handling:'precision',
   pitMode:!!guidance
  });
  const dt=.025;
  if(pit.status!=='servicing')stepPlayer(car,{...input,handling:'precision'},dt,track);
  const request=!!guidance?.request||canBeginPitStop(pit,car,length)&&a.phase==='box';
  const event=stepPitStop(pit,car,dt,length,request);
  if(event==='started')start++;
  if(event==='tires-changed')change++;
  if(event==='release')release++;
  if(car.justReset)wallContacts++;
  minOffset=Math.min(minOffset,car.offset);
  if(autoPitComplete(a,car,pit)){finished=true;break;}
 }
 assert.equal(start,1,'service must start in real pit box; '+JSON.stringify({
  distance:car.distance,offset:car.offset,speed:car.speed,heading:car.heading,
  pitStatus:pit.status,autoPhase:a.phase,entry:a.entryDistance,box:a.boxDistance,
  wallContacts,minOffset
 }));
 assert.equal(change,1,'only one tyre change');
 assert.equal(release,1,'service must release once');
 assert.equal(pit.stopped,1);
 assert.equal(wallContacts,0,'must steer through actual openings, not collide with pit wall');
 assert.ok(minOffset<PIT.offset+2,'car must physically enter the pit lane');
 assert.ok(finished,'must rejoin track after servicing');
});
test('the pit controller never auto-services an unqueued manual stop',()=>{
 const pit=createPitState(),a=createAutoPitState(),car=createDriverState(length+PIT.box,PIT.offset);
 assert.equal(getAutoPitGuidance(a,car,pit,length),null);
 assert.equal(stepPitStop(pit,car,.04,length,false),null);
 assert.equal(pit.stopped,0);
});

test('automatic tire strategy only chooses dry compounds for short and long races',()=>{
 assert.equal(autoPitSuggestedCompound('medium',5),'soft');
 assert.equal(autoPitSuggestedCompound('soft',5),'medium');
 assert.equal(autoPitSuggestedCompound('medium',204),'hard');
 assert.equal(autoPitSuggestedCompound('hard',204),'medium');
});
