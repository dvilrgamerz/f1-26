import { PIT, isPitAccess, isPitLanePosition, crossesPitWall } from './pit.js';
import { tireGrip, getSteeringDynamics, updateTires } from './vehicle-dynamics.js';
import {setupModifiers,applyCollisionDamage} from './car-setup.js';
import {stepRivalAI} from './race-ai.js';
import {stepGearbox,gearSpeedLimit,gearboxTorqueFactor,engineRpm} from './gearbox.js';

/**
 * Arcade-leaning track-relative vehicle model.
 * Units: metres, seconds, radians, metres/second.
 * Deterministic and intentionally independent of browser/Three.js APIs.
 */
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const mod = (value, period) => ((value % period) + period) % period;
export const kmh = metresPerSecond => Math.round(metresPerSecond * 3.6);
// +1 moves toward the right edge of the player's forward-facing car,
// -1 toward the left. Right and left pressed together cancel.
export const steeringAxis = (left, right) => Number(Boolean(right)) - Number(Boolean(left));
export const raceLap = (distance, circuitLength, laps = 3) =>
  clamp(Math.floor(Math.max(0, distance) / circuitLength) + 1, 1, laps);
export const isFinished = (distance, circuitLength, laps = 3) =>
  distance >= circuitLength * laps;

export function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '—';
  const millis = Math.max(0, Math.floor(seconds * 1000));
  const minutes = Math.floor(millis / 60000);
  const remainder = millis % 60000;
  return String(minutes).padStart(2, '0') + ':' +
    String(Math.floor(remainder / 1000)).padStart(2, '0') + '.' +
    String(remainder % 1000).padStart(3, '0');
}

export function createDriverState(distance = 0, offset = 0) {
  return {
    distance, offset, speed: 0, heading: 0, ers: 100, aeroOpen: false,
    finished: false, collisions: 0, offTrack: false, justReset: false,
    steer: 0, lateralG: 0, grip: 1, contactCooldown: 0,
    lastImpactSpeed:0,lastContactRelativeSpeed:0,
    compound: 'medium', tireWear: 0, tireTemp: 85, brakeTemp: 315,
    yawRate: 0, slip: 0, throttleLevel: 0, overtakeActive:false,
    wetness:0, setup:null, damage:0, suspensionDamage:0, damageCooldown:0,
    understeer:0, oversteer:0, lockup:false, penaltySeconds:0, finishTime:null,
    gear:1,gearboxMode:'automatic',engineRpm:3500,revLimiter:false
  };
}

export function stepPlayer(state, input, dt, track) {
  if (state.finished) return state;
  dt = clamp(dt, 0, 0.05);
  state.wetness=clamp(input.wetness??state.wetness??0,0,1);
  if(input.setup)state.setup=input.setup;
  state.damageCooldown=Math.max(0,(state.damageCooldown||0)-dt);
  const setup=setupModifiers(state.setup);
  stepGearbox(state,input.gearboxMode||'automatic');
  // Human keys remain digital. AI may supply continuous pedals to prevent
  // rapid full-throttle/full-brake toggling. Clamp untrusted control inputs.
  const throttle=clamp(Number.isFinite(input.throttleFraction)?
    input.throttleFraction:(input.throttle?1:0),0,1);
  const brake=clamp(Number.isFinite(input.brakeFraction)?
    input.brakeFraction:(input.brake?1:0),0,1);
  const isBraking=brake>.001;
  const turn = clamp(input.steer || 0, -1, 1);
  // Smooth discrete keyboard/button presses, never steer for the driver.
  // Short A/D keypresses produce a prompt response, subject to tire grip.
  const steeringResponse = input.handling === 'precision' ? 13 : 9.5;
  state.steer += (turn - state.steer) * (1-Math.exp(-dt*steeringResponse));
  const curvature = Math.abs(track.curvatureAt(state.distance));
  const inPitLane = isPitLanePosition(state.distance, state.offset, track.length);
  const onRoad = Math.abs(state.offset) <= track.width / 2 + 0.7 || inPitLane;
  const aeroAllowed = onRoad && !inPitLane && !isBraking && throttle>.1 && curvature < 0.0042 && state.speed >= 32;
  state.aeroOpen = !!input.aero && aeroAllowed;
  const useErs = !!input.ers && throttle>.1 && !isBraking && state.ers > 2 && state.speed > 5;
  const useOvertake=!!input.overtake && !!input.overtakeEligible &&
    throttle>.1 && !isBraking && state.ers > 4;
  state.overtakeActive=useOvertake;
  state.throttleLevel += ((isBraking?0:throttle) - state.throttleLevel) *
    (1-Math.exp(-dt*(input.handling==='precision'?12:9)));
  state.ers = clamp(state.ers +
    ((useErs?-19:isBraking?15:3.2)-(useOvertake?12:0))*dt,0,100);

  const aero = (state.aeroOpen ? 0.00048 : 0.00077)*setup.drag;
  const drag = aero * state.speed * state.speed + 0.023 * state.speed + (throttle>.01 ? 0 : 1.7);
  const thermalGrip=tireGrip(state,onRoad);
  const usableTraction=clamp(thermalGrip,0.5,1.07);
  const engine = (isBraking||throttle<.001?0:state.throttleLevel) *
    Math.max(5.1, 16.2 - 0.062 * state.speed) *
    (state.speed < 20 ? .85 + .15*usableTraction : 1) *
    clamp(1-(state.damage||0)*.0045,.55,1)*
    (1+Math.min(3,state.engineLevel||0)*.022)*
    gearboxTorqueFactor(state.speed,state.gear);
  const braking = brake * (21 + .13*state.speed)*usableTraction*
    clamp(1-Math.max(0,state.brakeTemp-750)/800,.5,1)*
    (state.lockup?.65:1);
  const ersBoost = (useErs ? 3.5 : 0) + (useOvertake ? 2.8 : 0);
  const offRoadPenalty = onRoad ? 0 : 8.2;
  // Tire scrub taxes speed when the front tires exceed lateral grip.
  const tireScrub=Math.min(5,(state.slip||0)*1.9+
    Math.abs(state.steer||0)*Math.pow(state.speed/90,2)*.35);
  state.speed = clamp(
    state.speed + (engine + ersBoost - drag - braking - offRoadPenalty - tireScrub) * dt,
    0, Math.min(inPitLane ? PIT.speedLimit : 98,
      Number.isFinite(input.speedCap)?input.speedCap:98,gearSpeedLimit(state))
  );
  state.revLimiter=throttle>.1 && !isBraking &&
    state.speed>=gearSpeedLimit(state)-.05;
  state.engineRpm=engineRpm(state.speed,state.gear);

  // MANUAL DRIVING: the player's car never inherits the track's steering angle.
  // Coordinates are relative to the racing-line spline, but we subtract the
  // tangent's rotation so zero steering preserves the car's WORLD heading.
  // With no steering on a bend, the player runs wide instead of following it.
  const signedCurvature = track.curvatureAt(state.distance);
  const yawRate = getSteeringDynamics(state,dt,onRoad,input.handling);

  // Frenet frame: longitudinal progress is adjusted for lateral track offset.
  // A manual steering impulse changes world yaw, NOT an auto-steering lane target.
  const distanceStep = Math.cos(state.heading) * state.speed * dt /
    clamp(1 - signedCurvature * state.offset, 0.35, 1.65);
  const previousOffset = state.offset;
  state.offset += Math.sin(state.heading) * state.speed * dt;
  state.distance = Math.max(0, state.distance + distanceStep);
  state.heading += yawRate * dt - signedCurvature * distanceStep;
  state.heading = Math.atan2(Math.sin(state.heading), Math.cos(state.heading));

  const boundary = track.width / 2;
  const nowPit = isPitLanePosition(state.distance, state.offset, track.length);
  if (nowPit) state.speed = Math.min(state.speed, PIT.speedLimit);
  state.offTrack = Math.abs(state.offset) > boundary && !nowPit;
  state.justReset = false;

  // Pit wall physically separates the raceway from the service lane except at
  // the entry and exit. Car must use the openings; steering is always manual.
  if (crossesPitWall(previousOffset, state.offset, state.distance, track.length)) {
    state.lastImpactSpeed=state.speed;
    const wall = -14.6;
    state.offset = previousOffset < wall ? wall - .65 : wall + .65;
    state.speed = Math.min(state.speed * .35, 7);
    state.justReset = true;
    if(state.damageCooldown===0){
      applyCollisionDamage(state,state.speed+14,.42);state.damageCooldown=1.3;
    }
  }

  // The side fence is opened only around the actual pit entry and exit.
  const pitSide = state.offset < 0 && isPitAccess(state.distance, track.length);
  const barrierCenterLimit = pitSide ? PIT.outerLimit : boundary + 4.7;
  if (Math.abs(state.offset) > barrierCenterLimit) {
    state.lastImpactSpeed=state.speed;
    state.offset = Math.sign(state.offset) * barrierCenterLimit;
    state.speed = Math.min(state.speed * 0.28, 8);
    state.aeroOpen = false;
    state.justReset = true;
    if(state.damageCooldown===0){
      applyCollisionDamage(state,state.speed+17,.6);state.damageCooldown=1.3;
    }
  }
  updateTires(state,dt,{onRoad,throttle:throttle>.1,brake:isBraking});
  state.offTrack = Math.abs(state.offset) > boundary &&
    !isPitLanePosition(state.distance, state.offset, track.length);
  state.finished = isFinished(state.distance, track.length, track.laps);
  return state;
}

export function stepAI(ai,dt,track,traffic=[],conditions={}) {
  return stepRivalAI(ai,dt,track,traffic,conditions);
}

export function getStandings(player, opponents) {
  return [{ ...player, isPlayer: true }, ...opponents.map(ai => ({ ...ai, isPlayer: false }))]
    .sort((a, b) => b.distance - a.distance);
}

export function preventOverlaps(player, opponents, track, dt) {
  player.contactCooldown = Math.max(0, (player.contactCooldown || 0) - dt);
  if (player.finished || player.speed < 2 || player.contactCooldown > 0 ||
      isPitLanePosition(player.distance, player.offset, track.length)) return false;
  for (const ai of opponents) {
    if (Math.abs(player.distance - ai.distance) < 4.2 &&
        Math.abs(player.offset - ai.offset) < 2.3) {
      const impactSpeed=Math.abs(player.speed-ai.speed)+6;
      player.lastContactRelativeSpeed=impactSpeed;
      if(!player.damageCooldown){
        applyCollisionDamage(player,impactSpeed,.95);player.damageCooldown=1.2;
      }
      player.speed = Math.min(player.speed, Math.max(0, ai.speed - 6));
      player.offset = clamp(player.offset + (player.offset >= ai.offset ? 1 : -1) * 2.5 * dt,
        -track.width / 2 - 12, track.width / 2 + 12);
      player.collisions++;
      player.contactCooldown = 1.1;
      return true;
    }
  }
  return false;
}
