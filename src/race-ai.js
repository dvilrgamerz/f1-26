import {PIT,pitLocalDistance,pitOffsetAt} from './pit.js';
import {tireGrip,updateTires} from './vehicle-dynamics.js';
/**
 * CPU-friendly awareness-aware AI for 11/22 car grids.
 * Uses track-relative positions; not a full nonlinear MPC racing controller.
 * AI may change line, overtake, defend, avoid blocking and make simulated stops.
 */
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const approach=(x,target,amount)=>x+(target-x)*clamp(amount,0,1);
export function computeAIDecision(ai,traffic,track,conditions={}){
 const d=ai.distance||0;
 const caution=!!(conditions.safetyCar||conditions.yellowFlag);
 const other=(traffic||[]).filter(c=>c!==ai&&!c.finished&&Number.isFinite(c.distance));
 const ahead=other.filter(c=>c.distance>=d && c.distance-d<72).sort((a,b)=>a.distance-b.distance)[0];
 const behind=other.filter(c=>c.distance<d && d-c.distance<24).sort((a,b)=>b.distance-a.distance)[0];
 const curve=Math.max(
  Math.abs(track.curvatureAt(d)),Math.abs(track.curvatureAt(d+25)),
  Math.abs(track.curvatureAt(d+58)));
 const cornerSpeed=Math.sqrt(40/Math.max(curve,.0002));
 const pace=Math.min(ai.maxSpeed||75,cornerSpeed*(ai.skill||1));
 const half=track.width/2-2.9;
 // Prevent AI rivals from cutting laterally THROUGH another car, including
 // the player car in their blind spot. Check the entire lane-change corridor,
 // not just the target lane. This catches mid-maneuver side-swipes.
 const blockedMerge=(requestedLane,exclude)=>{
  const current=ai.offset||0;
  if(Math.abs(requestedLane-current)<.12)return false;
  const lo=Math.min(current,requestedLane)-3.6;
  const hi=Math.max(current,requestedLane)+3.6;
  return other.some(car=>car!==exclude&&!car.finished&&!car.retired&&
   !car.pitTimer&&Number.isFinite(car.offset) &&
   Math.abs(car.distance-d)<Math.max(20,Math.max(ai.speed||0,car.speed||0)*.45) &&
   car.offset>=lo&&car.offset<=hi);
 };
 let target=clamp(ai.lane||0,-half,half);
 let speed=pace,mode='racing';
 if(ahead&&!caution){
  const gap=ahead.distance-d;
  const lateralGap=Math.abs((ahead.offset||0)-(ai.offset||0));
  const faster=(ai.maxSpeed||75)>(ahead.maxSpeed||70)*.98;
  if(gap<29&&lateralGap<3.9){
   // Pass to the side we are ALREADY on first. Crossing through the
   // rival's present lane when only metres behind causes sideswipes.
   const lateral=(ai.offset||0)-(ahead.offset||0);
   const preferred=lateral<-.75?-1:lateral>.75?1:
      ((ai.number||0)%2?1:-1);
   let proposed=null;
   for(const side of [preferred,-preferred]){
     const lane=clamp((ahead.offset||0)+side*4.9,-half,half);
     if(Math.abs(lane-(ahead.offset||0))<4.3)continue;
     if(blockedMerge(lane,ahead))continue;
     proposed=lane;
     break;
   }
   if(proposed!==null){
     target=proposed;
     mode=faster?'overtaking':'avoiding';
   }else{
     target=clamp(ai.offset??target,-half,half);
     mode='following';
   }
   // Maintain a buffer until actual lateral clearance is established.
   if(lateralGap<3.3) speed=Math.min(speed,Math.max(4,(ahead.speed||0)+(gap-7)*.65));
  }
 }
 if(behind&&!ahead&&!caution){
  const closing=(behind.speed||0)-(ai.speed||0);
  if(closing>1.5&&d-behind.distance<19){
   const proposed=clamp(target+(((ai.number||0)%2)?1:-1)*1.25,-half,half);
   if(!blockedMerge(proposed,null)){target=proposed;mode='defending';}
  }
 }
 // Even when no slower car is directly ahead, a rival should not dive
 // back to its default lane through a side-by-side competitor.
 if(blockedMerge(target,(mode==='overtaking'||mode==='avoiding')?ahead:null)){
   target=clamp(ai.offset??target,-half,half);
   if(!caution)mode='holding';
 }
 if(caution){
  target=clamp(ai.offset??target,-half,half);
  speed=Math.min(speed,conditions.safetyCar?30:38);
  mode=conditions.safetyCar?'safety-car':'yellow-flag';
 }
 return {targetOffset:target,targetSpeed:clamp(speed,5,ai.maxSpeed||80),mode};
}

// Every rival uses a physical progress-based pit route, not an instantaneous
// lateral position change. The same 2026-inspired tire model serves humans and AI.
export function nextRivalPitEntry(distance,length,minimumApproach=190){
 if(!Number.isFinite(length)||length<=300)return Infinity;
 let next=(Math.floor(distance/length)+1)*length+PIT.entryStart;
 if(next-distance<minimumApproach)next+=length;
 return next;
}
function advancePitCar(ai,dt,targetSpeed,targetOffset,track){
 const before=ai.speed||0;
 const maxBraking=21*dt,maxAcceleration=10*dt;
 ai.speed=clamp(before+clamp(targetSpeed-before,-maxBraking,maxAcceleration),0,
  Math.max(before,targetSpeed+1.5));
 const distance=ai.speed*dt;
 const previous=ai.offset||0;
 const maxSide=(3.1+Math.max(0,ai.speed)*.32)*dt;
 ai.offset=previous+clamp(targetOffset-previous,-maxSide,maxSide);
 ai.distance+=distance;
 ai.aiSteer=(ai.offset-previous)/Math.max(dt,.001)/12;
 ai.lateralG=Math.pow(ai.speed,2)*Math.abs(track.curvatureAt(ai.distance))/9.81;
 updateTires(ai,dt,{onRoad:true,throttle:ai.speed>=before,brake:targetSpeed<before});
}
function updateRivalPit(ai,dt,track){
 const length=track.length;
 const boxDistance=ai.pitAt+PIT.box-PIT.entryStart;
 if(ai.pitPhase==='service'){
  ai.speed=0;ai.aiMode='pit';ai.pitTimer=Math.max(0,(ai.pitTimer||0)-dt);
  ai.pitServiceElapsed=(ai.pitServiceElapsed||0)+dt;
  if(!ai.pitTyresChanged && ai.pitServiceElapsed>=PIT.changeAt){
   ai.compound=ai.nextCompound||'medium';ai.tireWear=0;ai.tireTemp=83;
   ai.pitTyresChanged=true;
  }
  if(ai.pitTimer<=0){
   ai.pitStops=(ai.pitStops||0)+1;
   ai.pitPlanned=false;ai.pitTaken=true;ai.pitPhase='exit';
   ai.pitServiceElapsed=PIT.serviceTime;
  }
  return;
 }
 if(ai.pitPhase==='approach'||ai.pitPhase==='entry'){
  const toEntry=ai.pitAt-ai.distance;
  if(toEntry<=10)ai.pitPhase='entry';
  // Position the car at the pit opening, not through the pit wall.
  const lead=clamp(ai.speed*.35+4,5,18);
  const local=pitLocalDistance(ai.distance+lead,length);
  const targetOffset=toEntry>28?-9.7:pitOffsetAt(local);
  const toBox=boxDistance-ai.distance;
  const limiter=Math.min(50,Math.sqrt(PIT.speedLimit**2+
   2*16*Math.max(0,toEntry-9)));
  // Smoothly approach the garage at a realistic limiter speed.
  const stopSpeed=Math.sqrt(Math.max(0,2*9.5*Math.max(0,toBox-.5)));
  const targetSpeed=Math.max(0,Math.min(limiter,stopSpeed));
  advancePitCar(ai,dt,targetSpeed,targetOffset,track);
  ai.aiMode='pit';
  if(Math.abs(boxDistance-ai.distance)<=2.8 && ai.speed<=4.2 &&
      Math.abs(ai.offset-PIT.offset)<3.5){
   ai.speed=0;ai.pitPhase='service';ai.pitTimer=PIT.serviceTime;
   ai.pitServiceElapsed=0;ai.pitTyresChanged=false;
  }
  // A deceleration corner case must not let the AI miss its stop forever.
  if(ai.distance>boxDistance+3 && ai.pitPhase!=='service'){
   ai.pitAt=nextRivalPitEntry(ai.distance,length);
   ai.pitPhase='approach';
  }
  return;
 }
 if(ai.pitPhase==='exit'){
  const local=pitLocalDistance(ai.distance,length);
  const lead=clamp(ai.speed*.4+5,6,16);
  let targetOffset=pitOffsetAt(local+lead);
  if(local>112)targetOffset=-24.5+24.5*clamp((local-112)/70,0,1);
  const targetSpeed=local<132?PIT.speedLimit*.9:Math.min(ai.maxSpeed||70,35);
  advancePitCar(ai,dt,targetSpeed,targetOffset,track);
  ai.aiMode='pit';
  if(pitLocalDistance(ai.distance,length)>PIT.exitEnd+25 &&
      ai.offset>-10.8){
   ai.pitPhase='none';ai.lane=clamp(ai.lane||0,-track.width/2+3,track.width/2-3);
   ai.aiMode='racing';
  }
 }
}
export function stepRivalAI(ai,dt,track,traffic=[],conditions={}){
 if(ai.finished||ai.retired)return ai;
 dt=clamp(dt,0,.05);
 const laps=track.laps||3,length=track.length;
 if(ai.pitPhase && ai.pitPhase!=='none'){
  updateRivalPit(ai,dt,track);
  ai.finished=ai.distance>=length*laps;
  return ai;
 }
 if(conditions.enablePits && laps>=3 && !ai.pitPlanned &&
     ai.distance<(laps-1.25)*length){
  // Every GP needs a first dry compound change, even if a 20-lap race
  // finishes before the tyre set reaches its natural wear threshold.
  // A 204-lap race pits when tyres age, then repeats on later stints.
  const firstStop=(ai.pitStops||0)===0;
  const shortFirst=firstStop && laps<20;
  const scheduledLong=firstStop && laps>=20 &&
    ai.distance/length>=Math.max(2,Math.floor(laps*.46));
  const wornOut=laps>=20 && (ai.tireWear||0)>=65;
  if(shortFirst||scheduledLong||wornOut){
   ai.pitPlanned=true;ai.pitTaken=false;
   const preferred=Math.max(1,Math.floor(laps*.40));
   ai.pitAt=shortFirst && ai.distance<preferred*length+PIT.entryStart-200?
     preferred*length+PIT.entryStart:nextRivalPitEntry(ai.distance,length);
   ai.nextCompound=ai.compound==='medium'?(laps>=20?'hard':'soft'):'medium';
  }
 }
 if(ai.pitPlanned && ai.distance>=ai.pitAt-190){
  ai.pitPhase='approach';ai.aiMode='pit';
  updateRivalPit(ai,dt,track);
  return ai;
 }
 const decision=computeAIDecision(ai,traffic,track,conditions);
 const grip=clamp(tireGrip(ai,true),.5,1.12);
 const targetSpeed=decision.targetSpeed*clamp(Math.sqrt(grip),.77,1.05);
 const oldSpeed=ai.speed||0;
 ai.speed=clamp(oldSpeed+clamp(targetSpeed-oldSpeed,-23*dt,11*dt),0,ai.maxSpeed||80);
 const previousOffset=ai.offset||0;
 const maxLateralStep=(1.2+ai.speed*.085)*dt;
 ai.offset=approach(previousOffset,decision.targetOffset,
  Math.min(1,maxLateralStep/Math.max(.01,Math.abs(decision.targetOffset-previousOffset))));
 ai.aiSteer=(ai.offset-previousOffset)/Math.max(dt,.001)/12;
 ai.distance+=ai.speed*dt;
 ai.lateralG=Math.pow(ai.speed,2)*Math.abs(track.curvatureAt(ai.distance))/9.81;
 ai.slip=clamp(Math.max(0,ai.lateralG-4.4)*.12,0,1);
 updateTires(ai,dt,{onRoad:true,throttle:ai.speed>=oldSpeed,brake:ai.speed<oldSpeed});
 ai.aiMode=decision.mode;
 ai.finished=ai.distance>=length*laps;
 return ai;
}
