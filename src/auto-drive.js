/**
 * Arcade Auto Drive: a feedback controller operating the SAME player physics
 * as human inputs. No snapping, teleportation, perfect line, or hidden speed.
 * It follows the game's original circuits; optional auto-pit supplies
 * lane/speed targets when a pit stop is requested.
 */
import {tireGrip} from './vehicle-dynamics.js';
import {setupModifiers} from './car-setup.js';
import {WHEELBASE} from './vehicle-dynamics.js';
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const angle=(x)=>Math.atan2(Math.sin(x),Math.cos(x));

export function computeAutoDriveInputs(player,track,traffic=[],conditions={}){
 if(!player||!track||!Number.isFinite(player.distance)||!Number.isFinite(player.offset))
  return {steer:0,throttle:false,brake:true,gearboxMode:'automatic',aero:false,ers:false,overtake:false};
 const speed=Math.max(0,player.speed||0);
 const wetness=clamp(conditions.wetness??player.wetness??0,0,1);
 const grip=clamp(tireGrip({...player,wetness},!player.offTrack),.35,1.15);
 const maxSide=track.width/2-3;
 const distance=player.distance;
 const curveAt=dist=>clamp(track.curvatureAt(dist)||0,-.1,.1);
 const lookAhead=clamp(11+speed*.5,11,43);
 let targetLane=Number.isFinite(conditions.targetOffset)?
   clamp(conditions.targetOffset,-Math.max(28,maxSide),maxSide):0;
 let mode=conditions.pitMode?'pit':'track';
 let speedCap=clamp(conditions.maxSpeed??94,0,94);
 // Predict braking from corners up to 115 metres ahead. Each future
 // curvature is converted into a lateral-acceleration-based safe speed.
 const deceleration=Math.max(4,23.0*grip);
 for(const look of [0,12,24,40,60,82,110,145,175]){
  const curve=Math.max(Math.abs(curveAt(distance+look)),.00015);
  // Allow a higher but bounded corner pace. The physical tire model has
  // speed-dependent lateral grip; this remains a conservative envelope.
  const cornerSpeed=Math.sqrt((39.0*grip)/curve);
  const allowable=Math.sqrt(cornerSpeed*cornerSpeed+2*deceleration*Math.max(0,look-6));
  speedCap=Math.min(speedCap,allowable);
 }
 // Early, deliberate overtaking: pick a lane before reaching the rear wing.
 // Maintain clearance across the ENTIRE lateral merge corridor, not merely
 // at the destination. Avoid instant lane switches or blind-side dives.
 if(!conditions.pitMode && !conditions.skipTraffic && !conditions.safetyCar && !conditions.yellowFlag){
   const cars=(traffic||[]).filter(car=>car&&car!==player&&!car.finished&&
     !car.retired&&!(car.pitTimer>0)&&car.aiMode!=='pit' &&
     Number.isFinite(car.distance)&&Number.isFinite(car.offset) &&
     Math.abs(car.distance-distance)<180 &&
     Math.abs(car.offset)<track.width/2+2);
   const gapTo=car=>car.distance-distance;
   const margin=4.6;
   const corridorClear=(lane,leader)=>{
     const lo=Math.min(player.offset,lane)-margin;
     const hi=Math.max(player.offset,lane)+margin;
     return cars.every(other=>{
       if(other===leader)return true;
       const gap=gapTo(other);
       // Cars close behind, alongside, or ahead can occupy the swept path.
       return gap<-(14+speed*.28)||gap>Math.max(75,speed*1.6)||
         other.offset<lo||other.offset>hi;
     });
   };
   let pass=player.autoPass;
   let targetCar=pass&&cars.find(car=>car.number===pass.number);
   if(pass && (!targetCar || gapTo(targetCar)<-17 ||
      (gapTo(targetCar)>175 && Math.abs(player.offset-pass.lane)<1))){
     player.autoPass=null;pass=null;targetCar=null;
   }
   if(!pass){
     const leader=cars.filter(car=>gapTo(car)>4&&gapTo(car)<150&&
       Math.abs(car.offset-player.offset)<4.8&&
       speed-(car.speed||0)>1.8).sort((a,b)=>gapTo(a)-gapTo(b))[0];
     if(leader){
       const sideMax=Math.max(4,maxSide-.15);
       const preferred=leader.offset>1?-1:leader.offset< -1?1:
         (player.number||0)%2===0?1:-1;
       const candidates=[preferred*sideMax,-preferred*sideMax];
       const choice=candidates.find(lane=>
         Math.abs(lane-leader.offset)>margin &&
         corridorClear(lane,leader));
       if(Number.isFinite(choice)){
         pass={number:leader.number,lane:choice};
         player.autoPass=pass;
         targetCar=leader;
       }
     }
   }
   if(pass&&targetCar){
     // Cancel a pass if a new rival enters the lateral transition corridor.
     // Holding the present lane is safer than forcing an occupied gap.
     if(corridorClear(pass.lane,targetCar)){
       targetLane=pass.lane;
       mode='passing';
     }else{
       player.autoPass=null;pass=null;targetCar=null;
       targetLane=clamp(player.offset,-maxSide,maxSide);
       mode='following';
     }
   }
   // Dynamic following distance based on closing speed and time-to-contact.
   // Only release the speed cap after *actual* lateral separation exists.
   const blockers=cars.filter(car=>gapTo(car)>-3&&gapTo(car)<170&&
     Math.abs(car.offset-player.offset)<4.7).sort((a,b)=>gapTo(a)-gapTo(b));
   for(const car of blockers.slice(0,4)){
     const gap=gapTo(car);
     const closing=Math.max(0,speed-(car.speed||0));
     const minGap=11+closing*.65;
     // Avoid braking 100m behind a slower car when a safe pass is already
     // committed. Retain strict collision buffering while actually alongside.
     const responseDistance=Math.max(32,closing*1.55+minGap);
     const safePass=mode==='passing' &&
       Math.abs(targetLane-car.offset)>4.6 &&
       corridorClear(targetLane,car) &&
       gap>Math.max(21,closing*1.05);
     if(gap<responseDistance && !safePass){
       const safeSpeed=Math.max(0,(car.speed||0)+
         clamp((gap-minGap)*.9,-24,26));
       speedCap=Math.min(speedCap,safeSpeed);
       if(mode!=='passing')mode='following';
     }
   }
   if(pass){
     for(const other of cars){
       if(other===targetCar)continue;
       const gap=gapTo(other);
       if(gap>0&&gap<100&&Math.abs(other.offset-pass.lane)<margin){
         speedCap=Math.min(speedCap,Math.max(0,(other.speed||0)+
           clamp((gap-17)*.85,-20,25)));
       }
     }
   }
 }else if(player.autoPass){
   player.autoPass=null;
 }
 // Respect yellow/safety-car periods: hold the lane alongside rivals and
 // use actual gap / relative speed to avoid contact with a slower car.
 if((conditions.safetyCar||conditions.yellowFlag) && !conditions.pitMode){
   const alongside=(traffic||[]).some(car=>car&&car!==player&&!car.finished&&
     Number.isFinite(car.distance)&&Number.isFinite(car.offset)&&
     Math.abs(car.distance-distance)<10&&Math.abs(car.offset-player.offset)<5.5);
   if(alongside)targetLane=clamp(player.offset,-maxSide,maxSide);
   for(const car of traffic||[]){
     if(!car||car===player||car.finished||car.retired ||
       !Number.isFinite(car.distance)||!Number.isFinite(car.offset)||
       car.pitTimer>0)continue;
     const gap=car.distance-distance;
     if(gap<0||gap>65||Math.abs(car.offset-player.offset)>3.5)continue;
     const closing=Math.max(0,speed-(car.speed||0));
     const minGap=11+closing*.35;
     const safe=Math.max(0,(car.speed||0)+clamp((gap-minGap)*.68,-10,14));
     speedCap=Math.min(speedCap,safe);
   }
 }
 if(conditions.safetyCar){speedCap=Math.min(speedCap,27);mode='safety-car';}
 else if(conditions.yellowFlag){speedCap=Math.min(speedCap,38);mode='yellow-flag';}
 // The driver stays out of the pit lane. No automatic pit requests or stops.
 if(!conditions.pitMode&&(conditions.pitLane||Math.abs(player.offset)>track.width/2+2)){
  speedCap=Math.min(speedCap,15);
  targetLane=0;
  mode='recovery';
 }
 // Frenet-frame lane and heading feedback. The zero point is the circuit
 // tangent, so feedforward cancels the tangent rotation in stepPlayer().
 // At racing speed a lane change continues laterally while steering
 // is correcting. Predict that motion to avoid overshooting the edge.
 // Keep the original controller for the ordinary center racing line and
 // the validated low-speed pit-stop positioning sequence.
 const laneChange=!conditions.pitMode &&
   (Math.abs(targetLane)>2 || Math.abs(player.offset)>3.1);
 const horizon=laneChange?clamp(.19+speed*.0025,.19,.4):0;
 const predictedOffset=player.offset+Math.sin(player.heading||0)*speed*horizon;
 const desiredHeading=clamp(
   Math.atan2((targetLane-predictedOffset)*1.55,lookAhead),-.66,.66);
 const headingError=angle(desiredHeading-(player.heading||0));
 const upcomingCurve=.7*curveAt(distance)+.3*curveAt(distance+lookAhead*.5);
 const desiredYaw=speed*upcomingCurve+
   clamp(headingError*2.75,-1.9,1.9);
 const mods=setupModifiers(player.setup);
 const speedRatio=clamp(speed/95,0,1);
 const handling=conditions.handling==='precision'?'precision':'balanced';
 const maxFrontAngle=(.38-.25*speedRatio)*(handling==='precision'?1.07:.88)*mods.steering;
 const steer=clamp(Math.atan(desiredYaw*WHEELBASE/Math.max(speed,3))/maxFrontAngle,-1,1);
 // Racing uses continuous, proportional pedal commands instead of repeatedly
 // alternating between FULL throttle and FULL braking at a speed threshold.
 // Pit mode intentionally retains the existing binary control, including
 // precise zero-speed positioning required by the garage alignment rules.
 let throttle,brake;
 let pedals={};
 if(conditions.pitMode){
  brake=speed>speedCap+.45;
  throttle=!brake&&speed<speedCap-.5;
 }else{
  const speedError=speedCap-speed;
  const throttleFraction=clamp((speedError+1.8)/6.0,0,1);
  const brakeFraction=clamp((-speedError-.65)/5.0,0,1);
  throttle=throttleFraction>.03;
  brake=brakeFraction>.03;
  pedals={throttleFraction,brakeFraction};
 }
 const straight=Math.abs(upcomingCurve)<.0027 && !player.offTrack;
 const useErs=!conditions.pitMode && throttle && !brake && straight &&
   speed>30 && speed<speedCap-6 && (player.ers||0)>46 &&
   !conditions.safetyCar && !conditions.yellowFlag;
 // Deploy racing boost only after physically clearing the other car's
 // lateral position. Keep it off during close following or safety car.
 const target=player.autoPass&&traffic.find(car=>car.number===player.autoPass.number);
 const safeToBoost=target&&Math.abs(player.offset-target.offset)>4.2 &&
   target.distance-distance>-12 && target.distance-distance<100;
 const useOvertake=!!conditions.overtakeEligible && !conditions.pitMode &&
   !conditions.safetyCar && !conditions.yellowFlag && throttle && !brake && !!safeToBoost &&
   (player.ers||0)>43 && speed<speedCap-2;
 return {
  steer,throttle,brake,...pedals,gearboxMode:'automatic',
  aero:!conditions.pitMode&&throttle&&straight&&speed>33,
  ers:useErs,overtake:useOvertake,
  targetSpeed:Math.round(speedCap*10)/10,targetOffset:targetLane,mode
 };
}

export function isHumanDriveOverride(keys,pressed){
 const k=keys||new Set();
 return ['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown',
   'ArrowLeft','ArrowRight','Space'].some(code=>k.has(code)) ||
   ['throttle','brake','left','right'].some(action=>!!pressed?.[action]);
}
