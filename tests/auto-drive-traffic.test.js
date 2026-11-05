import test from 'node:test';
import assert from 'node:assert/strict';
import {createDriverState,stepPlayer,stepAI,preventOverlaps} from '../src/physics.js';
import {computeAutoDriveInputs} from '../src/auto-drive.js';
import {createRaceControl,reportIncident} from '../src/race-control.js';

const track={length:6000,width:18,laps:5,curvatureAt:()=>0};

test('the passing lane is chosen early and held until a safe gap ahead',()=>{
 const car=createDriverState(180,0);
 Object.assign(car,{number:44,speed:75,ers:70});
 const rival={...createDriverState(300,0),number:8,speed:38};
 let input=computeAutoDriveInputs(car,track,[rival]);
 assert.equal(input.mode,'passing');
 assert.ok(Math.abs(input.targetOffset)>4.5);
 const lane=input.targetOffset;
 car.distance=294;car.offset=lane;
 input=computeAutoDriveInputs(car,track,[rival]);
 assert.equal(input.mode,'passing');
 assert.equal(input.targetOffset,lane,'must not cut back into rival while alongside');
 car.distance=316;
 input=computeAutoDriveInputs(car,track,[rival]);
 assert.equal(input.targetOffset,lane,'maintain passing lane until 17m clear');
 car.distance=319;
 input=computeAutoDriveInputs(car,track,[rival]);
 assert.equal(input.mode,'track');
 assert.equal(input.targetOffset,0);
});
test('avoids an occupied passing lane and follows when both sides are blocked',()=>{
 const car=createDriverState(200,0);Object.assign(car,{number:44,speed:67});
 const front={...createDriverState(235,0),number:8,speed:22};
 const left={...createDriverState(250,-5.8),number:9,speed:30};
 const right={...createDriverState(245,5.8),number:10,speed:30};
 const leftClear=computeAutoDriveInputs(car,track,[front,right]);
 assert.equal(leftClear.mode,'passing');
 assert.ok(leftClear.targetOffset<0,'do not move into the occupied right lane');
 car.autoPass=null;
 const boxed=computeAutoDriveInputs(car,track,[front,left,right]);
 assert.equal(boxed.mode,'following');
 assert.equal(boxed.targetOffset,0);
 assert.ok(boxed.targetSpeed<car.speed,'brake safely if passing is blocked');
});
test('skip cars in pit lane and obey legitimate safety-car speed limits',()=>{
 const car=createDriverState(250,0);
 Object.assign(car,{number:44,speed:54,ers:100});
 const pitCar={...createDriverState(285,-24.5),number:8,speed:0,pitTimer:3,aiMode:'pit'};
 const free=computeAutoDriveInputs(car,track,[pitCar]);
 assert.equal(free.mode,'track');
 assert.equal(free.targetOffset,0);
 const slow=computeAutoDriveInputs(car,track,[],{safetyCar:true});
 assert.equal(slow.mode,'safety-car');
 assert.ok(slow.targetSpeed<=27);
});
test('overtaking slower moving traffic avoids physical contact and unnecessary flags',()=>{
 const car=createDriverState(50,0);
 Object.assign(car,{number:44,speed:64,ers:80});
 const lead={...createDriverState(117,0),number:8,speed:31};
 const controller=createRaceControl();
 let closest=Infinity,passed=false,collisions=0;
 for(let i=0;i<1000;i++){
  const input=computeAutoDriveInputs(car,track,[lead],{handling:'balanced'});
  stepPlayer(car,{...input,handling:'balanced'},.025,track);
  lead.distance+=lead.speed*.025;
  closest=Math.min(closest,Math.abs(car.distance-lead.distance));
  if(preventOverlaps(car,[lead],track,.025)){
   collisions++;
   reportIncident(controller,i*.025,car.speed-lead.speed);
  }
  if(car.distance>lead.distance+20)passed=true;
  if(passed)break;
 }
 assert.equal(collisions,0,'clean passes should not trigger the damage/flag system');
 assert.equal(controller.flag,'green');
 assert.ok(passed,'auto driving should overtake rather than remain indefinitely stuck');
 assert.ok(closest<50,'scenario must genuinely close the gap to the rival');
});

for(const gridSize of [11,22]){
 test('Auto Drive negotiates '+gridSize+' mixed-speed rivals with no avoidable contact',()=>{
  const player=createDriverState(0,0);
  Object.assign(player,{number:44,ers:100});
  const opponents=Array.from({length:gridSize-1},(_,i)=>{
   const lane=i%3===0?0:i%2===0?5:-5;
   const ai=createDriverState(30+i*16,lane);
   Object.assign(ai,{lane,number:i+1,maxSpeed:53+(i%4)*5,
     skill:.88+(i%3)*.04,tireWear:0,pitTimer:0,pitPlanned:false});
   return ai;
  });
  let collisions=0,barriers=0,offroad=0;
  const events=[];
  const dt=.035;
  for(let i=0;i<3300;i++){
   const controls=computeAutoDriveInputs(player,track,opponents,{handling:'balanced'});
   stepPlayer(player,{...controls,handling:'balanced'},dt,track);
   const traffic=[player,...opponents];
   for(const car of opponents)stepAI(car,dt,track,traffic,{enablePits:false,grip:1});
   const contact=preventOverlaps(player,opponents,track,dt);
   if(contact)collisions++;
   if(player.justReset)barriers++;
   if(player.offTrack)offroad++;
   if((contact||player.justReset||player.offTrack)&&events.length<8){
     const closest=[...opponents].sort((a,b)=>
       Math.abs(a.distance-player.distance)-Math.abs(b.distance-player.distance))[0];
     events.push({t:+(i*dt).toFixed(1),mode:controls.mode,
       requested:controls.targetOffset,playerOffset:+player.offset.toFixed(2),
       speed:+player.speed.toFixed(1),heading:+player.heading.toFixed(2),
       pass:player.autoPass,contact,reset:player.justReset,
       nearest:closest?{d:+(closest.distance-player.distance).toFixed(1),
         offset:+closest.offset.toFixed(1),mode:closest.aiMode}:null});
   }
  }
  const metrics={gridSize,collisions,barriers,offroad,events,
    distance:Math.round(player.distance),speed:Math.round(player.speed)};
  console.log('AUTO_TRAFFIC_METRICS '+JSON.stringify(metrics));
  assert.equal(collisions,0,'avoid player-opponent contact '+JSON.stringify(metrics));
  assert.equal(barriers,0,'avoid barriers during pack traffic '+JSON.stringify(metrics));
  assert.equal(offroad,0,'stay on track '+JSON.stringify(metrics));
  assert.ok(player.distance>500,'maintain reasonable forward pace');
 });
}

test('automatic overtaking boosts only after lateral clearance and unlocking',()=>{
 const player=createDriverState(200,0);
 Object.assign(player,{number:44,speed:55,ers:80});
 const rival={...createDriverState(270,0),number:8,speed:32};
 const first=computeAutoDriveInputs(player,track,[rival],{overtakeEligible:true});
 assert.equal(first.mode,'passing');
 assert.equal(first.overtake,false,'boosting from directly behind risks contact');
 player.offset=first.targetOffset;
 const clear=computeAutoDriveInputs(player,track,[rival],{overtakeEligible:true});
 assert.equal(clear.mode,'passing');
 assert.equal(clear.overtake,true);
 assert.equal(computeAutoDriveInputs(player,track,[rival],{overtakeEligible:false}).overtake,false);
 assert.equal(computeAutoDriveInputs(player,track,[rival],{overtakeEligible:true,safetyCar:true}).overtake,false);
});
