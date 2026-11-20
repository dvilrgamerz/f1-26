/**
 * Deterministic pit-stop rules shared by manual driving and Auto Pit.
 * Distances are metres along the main racing-line spline; negative local
 * distances wrap across start/finish. Service requires valid box alignment:
 * manually with T/PIT, or via the optional auto-pit driving controller.
 */
export const PIT = Object.freeze({
  entryStart: -115,
  entryEnd: -58,
  wallStart: -38,
  box: 37,
  exitStart: 100,
  exitEnd: 160,
  wallEnd: 98,
  offset: -24.5,
  laneHalfWidth: 5.1,
  outerLimit: 31,
  speedLimit: 80 / 3.6,
  serviceTime: 2.85,
  changeAt: 1.55
});

export const COMPOUNDS = Object.freeze({
  soft: { label: 'SOFT', color: '#fb4051', grip: 1.08 },
  medium: { label: 'MEDIUM', color: '#ffe34b', grip: 1 },
  hard: { label: 'HARD', color: '#f4f7fb', grip: 0.95 },
  intermediate: { label: 'INTER', color: '#65c869', grip: 0.87 },
  wet: { label: 'WET', color: '#528cef', grip: 0.82 }
});

export const PIT_COMPOUND_ORDER = ['soft', 'medium', 'hard', 'intermediate', 'wet'];
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const smoothstep = v => v * v * (3 - 2 * v);

export function pitLocalDistance(distance, length) {
  if (!Number.isFinite(length) || length <= 0) return Infinity;
  const s = ((distance % length) + length) % length;
  return s > length + PIT.entryStart - 10 ? s - length : s;
}

export function isPitAccess(distance, length) {
  const d = pitLocalDistance(distance, length);
  return d >= PIT.entryStart - 5 && d <= PIT.exitEnd + 5;
}

export function pitOffsetAt(localDistance) {
  const d = localDistance;
  if (d <= PIT.entryStart) return -9.7;
  if (d < PIT.entryEnd) {
    const t = smoothstep(clamp((d - PIT.entryStart) / (PIT.entryEnd - PIT.entryStart), 0, 1));
    return -9.7 + (PIT.offset + 9.7) * t;
  }
  if (d <= PIT.exitStart) return PIT.offset;
  if (d < PIT.exitEnd) {
    const t = smoothstep(clamp((d - PIT.exitStart) / (PIT.exitEnd - PIT.exitStart), 0, 1));
    return PIT.offset + (-9.7 - PIT.offset) * t;
  }
  return -9.7;
}

export function isPitLanePosition(distance, offset, length) {
  const d = pitLocalDistance(distance, length);
  return d >= PIT.entryStart && d <= PIT.exitEnd &&
    offset < -11.4 && Math.abs(offset - pitOffsetAt(d)) < PIT.laneHalfWidth;
}

export function crossesPitWall(previousOffset, nextOffset, distance, length) {
  const d = pitLocalDistance(distance, length);
  if (d < PIT.wallStart || d > PIT.wallEnd) return false;
  const wall = -14.6;
  return (previousOffset - wall) * (nextOffset - wall) <= 0 &&
    Math.abs(previousOffset - nextOffset) > 1e-7;
}

export function createPitState() {
  return { status: 'idle', elapsed: 0, stopped: 0,
    selectedCompound: 'soft', lastStopTime: null, changed: false, inLane: false,
    penaltyHoldRemaining:0,penaltyHoldServed:0 };
}

export function canBeginPitStop(pit, driver, length) {
  if (!pit || !driver || pit.status !== 'idle') return false;
  const d = pitLocalDistance(driver.distance, length);
  return Math.abs(d - PIT.box) <= 3.7 &&
    Math.abs(driver.offset - PIT.offset) <= 2.7 &&
    Math.abs(driver.heading) < 0.40 &&
    driver.speed <= 4.2 &&
    isPitLanePosition(driver.distance, driver.offset, length);
}

/** Mutates pit/driver only at service stages; returns a one-shot event name. */
export function stepPitStop(pit, driver, dt, trackLength, request = false) {
  pit.inLane = isPitLanePosition(driver.distance, driver.offset, trackLength);
  if (pit.status === 'servicing') {
    driver.speed = 0;
    driver.steer = 0;
    driver.aeroOpen = false;
    // Per the simulated steward rule the crew cannot touch the car until
    // the outstanding hold has fully elapsed.
    if(pit.penaltyHoldRemaining>0){
      const step=Math.min(pit.penaltyHoldRemaining,clamp(dt,0,.05));
      pit.penaltyHoldRemaining=Math.max(0,pit.penaltyHoldRemaining-step);
      pit.penaltyHoldServed+=step;
      if(pit.penaltyHoldRemaining<=.000001){
        pit.penaltyHoldRemaining=0;
        return 'penalty-served';
      }
      return null;
    }
    pit.elapsed = Math.min(PIT.serviceTime, pit.elapsed + clamp(dt, 0, 0.05));
    if (!pit.changed && pit.elapsed >= PIT.changeAt) {
      pit.changed = true;
      driver.compound = pit.selectedCompound;
      driver.tireWear = 0;
      driver.tireTemp = 83;
      return 'tires-changed';
    }
    if (pit.elapsed >= PIT.serviceTime) {
      pit.status = 'release';
      pit.lastStopTime = pit.elapsed;
      pit.stopped++;
      return 'release';
    }
    return null;
  }
  if (pit.status === 'release') {
    const d = pitLocalDistance(driver.distance, trackLength);
    if (d > PIT.box + 8 || !pit.inLane) {
      pit.status = 'idle';
      pit.elapsed = 0;
      return 'departed';
    }
    return null;
  }
  if (request && canBeginPitStop(pit, driver, trackLength)) {
    // The player drove into the box; parking snaps the remaining small error
    // to the jack targets, not an automated pit entry or steering assist.
    const currentLap = Math.floor(driver.distance / trackLength);
    driver.distance = currentLap * trackLength + PIT.box;
    driver.offset = PIT.offset;
    driver.heading = 0;
    driver.steer = 0;
    driver.speed = 0;
    driver.aeroOpen = false;
    pit.status = 'servicing';
    pit.elapsed = 0;
    pit.changed = false;
    pit.penaltyHoldServed=0;
    pit.inLane = true;
    return 'started';
  }
  return null;
}
