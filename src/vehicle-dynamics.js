/**
 * Deterministic 2026-style arcade vehicle dynamics. This is NOT a validated
 * tire force model: it combines a speed-dependent bicycle steering model,
 * aerodynamic grip, finite yaw response, tire temperatures and degradation.
 * Manual and optional Auto Drive both use the same vehicle response.
 */
import { COMPOUNDS } from './pit.js';
import {setupModifiers,updateBrakeAndHandling} from './car-setup.js';
const clamp = (x,min,max) => Math.max(min,Math.min(max,x));
export const WHEELBASE = 3.4;

export function tireGrip(state, onRoad=true) {
  const wear=clamp(state.tireWear ?? 0,0,100);
  const temp=Number.isFinite(state.tireTemp)?state.tireTemp:85;
  const compound=COMPOUNDS[state.compound] ?? COMPOUNDS.medium;
  const ideal=state.compound==='hard'?95:state.compound==='soft'?99:97;
  const temperatureMultiplier=clamp(1-Math.abs(temp-ideal)*.0035,.74,1);
  // Gentle opening degradation followed by a steep end-of-stint performance cliff.
  const cliff=Math.pow(Math.max(0,wear-73)/27,1.55)*.19;
  const wornMultiplier=clamp(1-wear*.00255-cliff,.53,1);
  const setup=setupModifiers(state.setup);
  const damageMultiplier=clamp(1-(state.suspensionDamage||0)*.0028,.72,1);
  return compound.grip*temperatureMultiplier*wornMultiplier*damageMultiplier*
    setup.compliance*(onRoad?1:.45);
}

export function getSteeringDynamics(state,dt,onRoad=true,handling='balanced') {
  const speed=Math.max(0,state.speed);
  const grip=tireGrip(state,onRoad);
  const speedRatio=clamp(speed/95,0,1);
  const mods=setupModifiers(state.setup);
  const maxFrontWheelAngle=(0.38-0.25*speedRatio)*(handling==='precision'?1.07:.88)*mods.steering;
  const setupDownforce=mods.downforce;
  const desiredYaw=speed*Math.tan((state.steer||0)*maxFrontWheelAngle)/WHEELBASE;
  // Tire lateral capability rises with downforce and falls on loose surfaces.
  const maxLateralAcceleration=(30+speed*speed*.0065*setupDownforce)*grip;
  const maxYaw=maxLateralAcceleration/Math.max(speed,2);
  const limitedYaw=clamp(desiredYaw,-maxYaw,maxYaw);
  const responseRate=(handling==='precision'?10.5:8)+(speed*.017);
  const alpha=1-Math.exp(-responseRate*clamp(dt,0,.05));
  state.yawRate=(state.yawRate||0)+(limitedYaw-(state.yawRate||0))*alpha;
  state.slip=clamp(Math.abs(desiredYaw-limitedYaw)/Math.max(maxYaw,.08),0,2);
  state.lateralG=Math.abs(state.yawRate*speed)/9.81;
  state.grip=clamp(grip,0,1.1);
  return state.yawRate;
}

// Fictional short-circuit 2026-inspired tyre lifecycle. One 1.5 km lap
// should cost a few wear points, NOT 20-25. Wear is based on metres
// actually driven, so 3, 5, 20 and 204 lap races use the same physics.
export const TYRE_WEAR_SCALE=Object.freeze({
 soft:1.48,medium:1,hard:.72
});
/** Shared player / AI distance-based wear, with bounded load and flat-spot
 * effects. Approximation only; not official Pirelli race telemetry. */
export function updateTires(state,dt,{onRoad=true,throttle=false,brake=false}={}) {
 dt=clamp(dt,0,.05);
 const speed=Math.max(0,state.speed||0);
 const lateralG=Math.max(0,state.lateralG||0);
 const current=Number.isFinite(state.tireTemp)?state.tireTemp:85;
 const ideal=state.compound==='soft'?99:state.compound==='hard'?95:97;
 const target=70+Math.min(37,lateralG*7)+(brake?11:0)+(throttle&&speed<19?4:0);
 state.tireTemp=clamp(current+(target-current)*(1-Math.exp(-dt*.24)),55,145);
 state.brakeTemp=clamp((state.brakeTemp??315)+
   (brake?1000*dt:-(speed>10?20:12)*dt),120,920);
 // Determine the CURRENT lockup once. This does not modify tyre wear.
 updateBrakeAndHandling(state,{braking:brake,turn:Math.abs(state.steer||0),dt});
 const slip=clamp(state.slip||0,0,2);
 const distance=speed*dt;
 const load=1+Math.min(.35,lateralG*.055);
 const heat=1+Math.min(.35,Math.max(0,state.tireTemp-ideal-10)*.024);
 const perMetre=.00072+.00016*Math.min(6,lateralG)+.00035*slip;
 // Previous code charged 1.8% PER SECOND of lockup. Flat spots now cost
 // distance-based damage, max ~0.7% per 1 km of locked travel.
 const flatSpot=state.lockup ? .00070 : 0;
 const abrasion=distance*(perMetre*load*heat+flatSpot)*
   (onRoad?1:2.2)*(TYRE_WEAR_SCALE[state.compound]||1);
 state.tireWear=clamp((state.tireWear??0)+abrasion,0,100);
 return state;
}

export function estimateGear(speedMps) {
  if(speedMps<=.5)return 1;
  const boundaries=[12,21,30,41,53,66,78];
  return 1+boundaries.filter(limit=>speedMps>=limit).length;
}
