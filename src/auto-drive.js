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
 const deceleration=Math.max(4,20.0*grip);
 for(const look of [0,12,24,40,60,82,110,145,175]){
  const curve=Math.max(Math.abs(curveAt(distance+look)),.00015);
  // Allow a higher but bounded corner pace. The physical tire model has
  // speed-dependent lateral grip; this remains a conservative envelope.
  const cornerSpeed=Math.sqrt((32.0*grip)/curve);
  const allowable=Math.sqrt(cornerSpeed*cornerSpeed+2*deceleration*Math.max(0,look-6));
  speedCap=Math.min(speedCap,allowable);
 }
 // Make a measured attempt to pass on an open section; leave the opposite
 // vehicle room and slow down while the lanes still intersect.
 let nearest=null;
 for(const car of traffic){
  if(!car||car===player||car.finished||car.retired||!Number.isFinite(car.distance))continue;
  const gap=car.distance-distance;
  if(gap>-3&&gap<48&&(!nearest||gap<nearest.gap))nearest={car,gap};
 }
 if(nearest&&!conditions.skipTraffic&&!conditions.pitMode){
  const {car,gap}=nearest;
  const lateralGap=Math.abs(player.offset-car.offset);
  if(gap<34&&lateralGap<3.6){
   const side=(car.offset||0)>1?-1:(car.offset||0)<-1?1:
     (player.number||0)%2===0?1:-1;
   const proposed=clamp((car.offset||0)+side*4.7,-maxSide,maxSide);
   if(Math.abs(proposed-(car.offset||0))>3.25){
     targetLane=proposed;mode='passing';
   }else{
     mode='following';
   }
   if(gap<26 && lateralGap<3.5){
    speedCap=Math.min(speedCap,Math.max(3,(car.speed||0)+clamp((gap-7)*.6,-4,10)));
   }
  }
 }
 if(conditions.safetyCar){speedCap=Math.min(speedCap,27);mode='safety-car';}
 // The driver stays out of the pit lane. No automatic pit requests or stops.
 if(!conditions.pitMode&&(conditions.pitLane||Math.abs(player.offset)>track.width/2+2)){
  speedCap=Math.min(speedCap,15);
  targetLane=0;
  mode='recovery';
 }
 // Frenet-frame lane and heading feedback. The zero point is the circuit
 // tangent, so feedforward cancels the tangent rotation in stepPlayer().
 const desiredHeading=clamp(Math.atan2((targetLane-player.offset)*1.55,lookAhead),-.66,.66);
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
   !conditions.safetyCar;
 return {
  steer,throttle,brake,...pedals,gearboxMode:'automatic',
  aero:!conditions.pitMode&&throttle&&straight&&speed>33,
  ers:useErs,overtake:false,
  targetSpeed:Math.round(speedCap*10)/10,targetOffset:targetLane,mode
 };
}

export function isHumanDriveOverride(keys,pressed){
 const k=keys||new Set();
 return ['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown',
   'ArrowLeft','ArrowRight','Space'].some(code=>k.has(code)) ||
   ['throttle','brake','left','right'].some(action=>!!pressed?.[action]);
}
