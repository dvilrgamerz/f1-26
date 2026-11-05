/**
 * Autonomous pit-lane sequence for the player's existing physics.
 * No cross-wall teleports: steering/braking are normal stepPlayer inputs.
 * Uses the same garage service and tyre rules as a manual pit stop.
 */
import {PIT, pitLocalDistance, pitOffsetAt, canBeginPitStop} from './pit.js';
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export const AUTO_PIT_PHASES=Object.freeze(['idle','approach','entry','box','service','exit']);

export function createAutoPitState(){
 return {phase:'idle',entryDistance:null,boxDistance:null,exitDistance:null,
   returnDriveMode:'manual',returnGearbox:'automatic',initialStops:0,reason:'requested'};
}
/** Weather-aware one-stop choice, deliberately simple arcade strategy. */
export function autoPitSuggestedCompound(currentCompound='medium',wetness=0){
 const water=clamp(Number.isFinite(wetness)?wetness:0,0,1);
 if(water>.6)return 'wet';
 if(water>.18)return 'intermediate';
 // Medium is the mandatory dry compound on this game's fictional tracks.
 return currentCompound==='medium'?'soft':'medium';
}
export function autoPitActive(autoPit){
 return !!autoPit&&autoPit.phase!=='idle';
}
export function queueAutoPit(autoPit,player,pit,trackLength,{driveMode='manual',gearboxMode='automatic',reason='requested'}={}){
 if(!autoPit||!player||!pit||autoPitActive(autoPit)||pit.status==='servicing'||
  !Number.isFinite(trackLength)||trackLength<=300)return false;
 const d=Math.max(0,player.distance||0);
 // There is one entry before each finish line, -115m from that line.
 // Only aim for an entrance when there are at least 170m to set up.
 const nextLine=(Math.floor(d/trackLength)+1)*trackLength;
 let entry=nextLine+PIT.entryStart;
 if(entry-d<170)entry+=trackLength;
 autoPit.phase='approach';
 autoPit.entryDistance=entry;
 autoPit.boxDistance=entry+PIT.box-PIT.entryStart;
 autoPit.exitDistance=entry+PIT.exitEnd-PIT.entryStart+28;
 autoPit.returnDriveMode=driveMode;
 autoPit.returnGearbox=gearboxMode;
 autoPit.initialStops=pit.stopped;
 autoPit.reason=reason;
 return true;
}
export function cancelAutoPit(autoPit){
 if(!autoPitActive(autoPit))return false;
 autoPit.phase='idle';
 autoPit.entryDistance=autoPit.boxDistance=autoPit.exitDistance=null;
 return true;
}

/** Inspect state before the car's physics step; yields desired lane/speed. */
export function getAutoPitGuidance(autoPit,player,pit,trackLength){
 if(!autoPitActive(autoPit)||!player)return null;
 if(pit.status==='servicing'||autoPit.phase==='service'){
  autoPit.phase=pit.status==='servicing'?'service':'exit';
  if(autoPit.phase==='service')return {service:true,mode:'service'};
 }
 if(pit.stopped>autoPit.initialStops && autoPit.phase!=='exit'){
  autoPit.phase='exit';
 }
 const distance=player.distance||0;
 const remaining=autoPit.entryDistance-distance;
 if(autoPit.phase==='approach'||autoPit.phase==='entry'||autoPit.phase==='box'){
  // Missed the only safe entrance: wait for the next lap rather than drive
  // through the wall or teleport to the box.
  if(distance>autoPit.boxDistance+5 && pit.stopped===autoPit.initialStops){
   autoPit.entryDistance+=trackLength;
   autoPit.boxDistance+=trackLength;
   autoPit.exitDistance+=trackLength;
   autoPit.phase='approach';
   return {targetOffset:0,targetSpeed:28,mode:'retry'};
  }
  if(distance>=autoPit.entryDistance-10)autoPit.phase='entry';
  if(distance>=autoPit.boxDistance-36)autoPit.phase='box';
  let targetOffset=0,targetSpeed=86;
  if(remaining<=220){
   const f=clamp((220-remaining)/215,0,1);
   targetOffset=-9.5*f;
   targetSpeed=Math.min(targetSpeed,remaining>100?37:24);
  }
  if(remaining<=28){
   // Look slightly ahead on the actual curved pit-lane centerline.
   const look=clamp((player.speed||0)*.52+6,7,22);
   const local=pitLocalDistance(distance+look,trackLength);
   targetOffset=pitOffsetAt(local);
   targetSpeed=Math.min(targetSpeed,20.5);
  }
  if(autoPit.phase==='box'){
   const toBox=Math.max(0,autoPit.boxDistance-distance);
   // A continuous braking profile gives space to stop inside the box.
   targetSpeed=Math.min(targetSpeed,Math.sqrt(2*8.5*Math.max(0,toBox-.65)));
   targetOffset=PIT.offset;
  }
  return {targetOffset,targetSpeed,mode:autoPit.phase,
    request:canBeginPitStop(pit,player,trackLength)};
 }
 if(autoPit.phase==='exit'){
  const local=pitLocalDistance(distance,trackLength);
  let targetOffset=pitOffsetAt(local+17);
  // Only cross the pit wall AFTER it ends at +98m.
  if(local>112)targetOffset=-24.5+24.5*clamp((local-112)/56,0,1);
  return {targetOffset,targetSpeed:local<130?16:22,mode:'exit',
    finished:distance>=autoPit.exitDistance &&
       (player.offset||0)>-10.5};
 }
 return null;
}
export function autoPitComplete(autoPit,player,pit){
 if(autoPit?.phase!=='exit'||pit.status==='servicing')return false;
 if(pit.stopped<=autoPit.initialStops)return false;
 const beyond=(player.distance||0)>=autoPit.exitDistance;
 const merged=(player.offset||0)>-10.5;
 return beyond&&merged;
}
