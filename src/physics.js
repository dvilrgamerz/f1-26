import { PIT, COMPOUNDS, isPitAccess, isPitLanePosition, crossesPitWall } from './pit.js';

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
    distance, offset, speed: 0, heading: 0, ers: 100, drs: false,
    finished: false, collisions: 0, offTrack: false, justReset: false,
    steer: 0, lateralG: 0, grip: 1, contactCooldown: 0,
    compound: 'medium', tireWear: 0
  };
}

export function stepPlayer(state, input, dt, track) {
  if (state.finished) return state;
  dt = clamp(dt, 0, 0.05);
  const turn = clamp(input.steer || 0, -1, 1);
  // Physically stable input transition: reduces instant lane jumps on mobile.
  state.steer += (turn - state.steer) * Math.min(1, dt * (state.speed < 10 ? 6.5 : 4.2));
  const curvature = Math.abs(track.curvatureAt(state.distance));
  const inPitLane = isPitLanePosition(state.distance, state.offset, track.length);
  const onRoad = Math.abs(state.offset) <= track.width / 2 + 0.7 || inPitLane;
  const drsAllowed = onRoad && !inPitLane && !input.brake && curvature < 0.0042 && state.speed >= 32;
  state.drs = !!input.drs && drsAllowed;
  const useErs = !!input.ers && !!input.throttle && !input.brake && state.ers > 2 && state.speed > 5;
  state.ers = clamp(state.ers + (useErs ? -19 : input.brake ? 15 : 3.2) * dt, 0, 100);

  const aero = state.drs ? 0.00048 : 0.00077;
  const drag = aero * state.speed * state.speed + 0.023 * state.speed + (input.throttle ? 0 : 1.7);
  const engine = input.throttle ? Math.max(4.7, 14.8 - 0.061 * state.speed) : 0;
  const braking = input.brake ? 26 : 0;
  const ersBoost = useErs && input.throttle ? 3.5 : 0;
  const offRoadPenalty = onRoad ? 0 : 8.2;
  state.speed = clamp(
    state.speed + (engine + ersBoost - drag - braking - offRoadPenalty) * dt,
    0, inPitLane ? PIT.speedLimit : 98
  );

  // MANUAL DRIVING: the player's car never inherits the track's steering angle.
  // Coordinates are relative to the racing-line spline, but we subtract the
  // tangent's rotation so zero steering preserves the car's WORLD heading.
  // With no steering on a bend, the player runs wide instead of following it.
  const signedCurvature = track.curvatureAt(state.distance);
  const gripMultiplier = (COMPOUNDS[state.compound]?.grip || 1) *
    clamp(1 - state.tireWear * .003, .7, 1);
  const maximumYawRate = clamp((onRoad ? 46 : 19) * gripMultiplier / Math.max(state.speed, 12), 0.12, 1.25);
  const yawRate = clamp(state.steer * 1.25, -maximumYawRate, maximumYawRate);
  state.lateralG = Math.abs(yawRate * state.speed) / 9.81;
  state.grip = clamp(1 - Math.max(0, state.lateralG - 4.4) * 0.14 - (onRoad ? 0 : 0.25), 0.45, 1);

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
    const wall = -14.6;
    state.offset = previousOffset < wall ? wall - .65 : wall + .65;
    state.speed = Math.min(state.speed * .35, 7);
    state.justReset = true;
  }

  // The side fence is opened only around the actual pit entry and exit.
  const pitSide = state.offset < 0 && isPitAccess(state.distance, track.length);
  const barrierCenterLimit = pitSide ? PIT.outerLimit : boundary + 4.7;
  if (Math.abs(state.offset) > barrierCenterLimit) {
    state.offset = Math.sign(state.offset) * barrierCenterLimit;
    state.speed = Math.min(state.speed * 0.28, 8);
    state.drs = false;
    state.justReset = true;
  }
  const cornerLoading = Math.abs(yawRate) / Math.max(maximumYawRate, .1);
  state.tireWear = clamp(state.tireWear +
    state.speed * dt * (.0038 + .0035 * cornerLoading), 0, 100);
  state.offTrack = Math.abs(state.offset) > boundary &&
    !isPitLanePosition(state.distance, state.offset, track.length);
  state.finished = isFinished(state.distance, track.length, track.laps);
  return state;
}

export function stepAI(ai, dt, track) {
  if (ai.finished) return ai;
  dt = clamp(dt, 0, 0.05);
  const s = ai.distance;
  const curveAhead = Math.max(
    Math.abs(track.curvatureAt(s)),
    Math.abs(track.curvatureAt(s + 24)),
    Math.abs(track.curvatureAt(s + 55))
  );
  const cornerSpeed = Math.sqrt(43 / Math.max(curveAhead, 0.0003));
  const desired = Math.min(ai.maxSpeed, cornerSpeed * ai.skill);
  ai.speed = clamp(ai.speed + clamp(desired - ai.speed, -25 * dt, 10 * dt), 0, ai.maxSpeed);
  ai.distance += ai.speed * dt;
  ai.offset = ai.lane + Math.sin(ai.distance / 60 + ai.phase) * 0.45;
  ai.finished = isFinished(ai.distance, track.length, track.laps);
  return ai;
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
