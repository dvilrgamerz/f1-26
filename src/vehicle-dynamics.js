/**
 * Deterministic 2026-style arcade vehicle dynamics. This is NOT a validated
 * tire force model: it combines a speed-dependent bicycle steering model,
 * aerodynamic grip, finite yaw response, tire temperatures and degradation.
 * Driving remains 100% manual. No steering/accelerating/braking autopilot.
 */
import { COMPOUNDS } from './pit.js';
import {setupModifiers,updateBrakeAndHandling} from './car-setup.js';
import {weatherGrip} from './weather.js';
const clamp = (x,min,max) => Math.max(min,Math.min(max,x));
export const WHEELBASE = 3.4;

export function tireGrip(state, onRoad=true) {
  const wear=clamp(state.tireWear ?? 0,0,100);
  const temp=Number.isFinite(state.tireTemp)?state.tireTemp:85;
  const compound=COMPOUNDS[state.compound] ?? COMPOUNDS.medium;
  const ideal=state.compound==='hard'?95:state.compound==='soft'?99:97;
  const temperatureMultiplier=clamp(1-Math.abs(temp-ideal)*.0035,.74,1);
  const wornMultiplier=clamp(1-wear*.0035,.64,1);
  const setup=setupModifiers(state.setup);
  const wetGrip=weatherGrip({wetness:state.wetness||0},state.compound);
  const damageMultiplier=clamp(1-(state.suspensionDamage||0)*.0028,.72,1);
  return compound.grip*temperatureMultiplier*wornMultiplier*wetGrip*damageMultiplier*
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
  const maxLateralAcceleration=(14.5+speed*speed*.0031*setupDownforce)*grip;
  const maxYaw=maxLateralAcceleration/Math.max(speed,2);
  const limitedYaw=clamp(desiredYaw,-maxYaw,maxYaw);
  const responseRate=(handling==='precision'?8.0:5.8)+(speed*.015);
  const alpha=1-Math.exp(-responseRate*clamp(dt,0,.05));
  state.yawRate=(state.yawRate||0)+(limitedYaw-(state.yawRate||0))*alpha;
  state.slip=clamp(Math.abs(desiredYaw-limitedYaw)/Math.max(maxYaw,.08),0,2);
  state.lateralG=Math.abs(state.yawRate*speed)/9.81;
  state.grip=clamp(grip,0,1.1);
  return state.yawRate;
}

export function updateTires(state,dt,{onRoad=true,throttle=false,brake=false}={}) {
  const speed=Math.max(0,state.speed);
  const lateralG=Math.max(0,state.lateralG||0);
  const current=Number.isFinite(state.tireTemp)?state.tireTemp:85;
  const target=70+Math.min(36,lateralG*7)+(brake?13:0)+(throttle&&speed<19?4:0);
  state.tireTemp=clamp(current+(target-current)*Math.min(1,dt*.22),55,145);
  state.brakeTemp=clamp((state.brakeTemp??315)+
    (brake?1000*dt:-(speed>10?20:12)*dt),120,920);
  const abrade=speed*dt*(.0034+.0022*lateralG+.012*(state.slip||0))*(onRoad?1:2.7);
  state.tireWear=clamp((state.tireWear??0)+abrade,0,100);
  updateBrakeAndHandling(state,{braking:brake,turn:Math.abs(state.steer||0),dt,rain:state.wetness||0});
  return state;
}

export function estimateGear(speedMps) {
  if(speedMps<=.5)return 1;
  const boundaries=[12,21,30,41,53,66,78];
  return 1+boundaries.filter(limit=>speedMps>=limit).length;
}
