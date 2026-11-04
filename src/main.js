import * as THREE from 'three';
import { createCircuit, CIRCUIT_NAME } from './world.js';
import { TEAMS, createCar } from './car.js';
import { createPitCrew } from './pit-crew.js';
import {
  PIT, COMPOUNDS, PIT_COMPOUND_ORDER, pitLocalDistance, pitOffsetAt,
  createPitState, stepPitStop, canBeginPitStop
} from './pit.js';
import {
  clamp, kmh, formatTime, raceLap, createDriverState,
  stepPlayer, stepAI, getStandings, preventOverlaps, steeringAxis
} from './physics.js';

const $ = id => document.getElementById(id);
const viewport = $('viewport');
const scene = new THREE.Scene();
scene.background = new THREE.Color('#91b4d1');
scene.fog = new THREE.FogExp2('#a6bfd1', 0.00115);
const mobile = window.matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.4 : 1.8));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
renderer.shadowMap.enabled = !mobile;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
viewport.appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.08, 1800);
const hemi = new THREE.HemisphereLight('#f0f8ff', '#516b4e', 2.3);
scene.add(hemi);
const sunlight = new THREE.DirectionalLight('#fff0cf', 3.1);
sunlight.position.set(120, 240, -80);
sunlight.castShadow = !mobile;
sunlight.shadow.mapSize.set(2048, 2048);
sunlight.shadow.camera.left = -330;
sunlight.shadow.camera.right = 330;
sunlight.shadow.camera.top = 330;
sunlight.shadow.camera.bottom = -330;
sunlight.shadow.camera.near = 5;
sunlight.shadow.camera.far = 650;
sunlight.shadow.bias = -0.00025;
scene.add(sunlight);
const track = createCircuit(scene);
const pitCrew = createPitCrew(scene,track);

let teamIndex = 0;
let selectedLaps = 3;
let selectedDifficulty = 'pro';
const DIFFICULTY = {rookie: 0.86, pro: 1, expert: 1.1};
let player = null;
let playerModel = null;
let rivals = [];
let phase = 'menu';
let phaseBeforePause = 'racing';
let cameraMode = 0;
let countdownRemaining = 3;
let raceTime = 0;
let lapStartTime = 0;
let completedLaps = 0;
let bestLap = Infinity;
let lapTimes = [];
let lapBannerUntil = 0;
let lastCollisionTime = -10;
let tick = 0;
let lastStamp = 0;
let hudAccumulator = 0;
let drsRequest = false;
let pit = createPitState();
let pitRequest = false;
let audioMuted = false;
const pressed = { throttle: false, brake: false, left: false, right: false, ers: false };
const keys = new Set();
const clock = new THREE.Clock();

class EngineAudio {
  constructor() {
    this.context = null;
    this.oscillators = [];
    this.gain = null;
  }
  start() {
    if (!this.context) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      this.context = new AudioContext();
      const filter = this.context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 720;
      this.gain = this.context.createGain();
      this.gain.gain.value = 0;
      filter.connect(this.gain);
      this.gain.connect(this.context.destination);
      for (const [type, factor] of [['sawtooth', 1], ['triangle', 0.49]]) {
        const osc = this.context.createOscillator();
        osc.type = type;
        osc.frequency.value = 70 * factor;
        osc.connect(filter);
        osc.start();
        this.oscillators.push({ osc, factor });
      }
      this.filter = filter;
    }
    this.context.resume().catch(() => {});
  }
  update(speed, throttle) {
    if (!this.context) return;
    const t = this.context.currentTime;
    const active = !audioMuted && phase === 'racing';
    this.gain.gain.setTargetAtTime(active ? 0.015 + speed / 8000 : 0, t, 0.11);
    const rev = 70 + speed * 4.4 + (throttle ? 30 : 0);
    for (const { osc, factor } of this.oscillators) {
      osc.frequency.setTargetAtTime(rev * factor, t, 0.04);
    }
    this.filter.frequency.setTargetAtTime(430 + speed * 19, t, 0.09);
  }
}
const engine = new EngineAudio();

function createTeamCards() {
  const grid = $('team-grid');
  grid.replaceChildren();
  TEAMS.forEach((team, index) => {
    const button = document.createElement('button');
    button.className = 'team-card';
    button.type = 'button';
    button.style.setProperty('--team-color', team.color);
    button.setAttribute('aria-label', 'Select ' + team.name);
    button.innerHTML = '<span class="team-color"></span><span class="team-number">' +
      String(index + 1).padStart(2, '0') + '</span><span class="team-name">' +
      team.name + '</span><small>' + team.tagline + '</small>';
    button.addEventListener('click', () => selectTeam(index));
    grid.appendChild(button);
  });
  selectTeam(0);
}

function destroyCar(car) {
  if (!car) return;
  scene.remove(car);
  car.userData.dispose?.();
  car.traverse(obj => {
    if (obj.isMesh && obj.geometry) obj.geometry.dispose();
    // Materials shared between car instances are intentionally retained.
  });
}

function setModelPosition(model, distance, offset, heading = 0) {
  const frame = track.sample(distance, offset);
  model.position.copy(frame.position);
  model.position.y = 0.055;
  model.rotation.set(0, -Math.atan2(frame.tangent.z, frame.tangent.x) - heading, 0);
}

function populateGrid() {
  destroyCar(playerModel);
  for (const rival of rivals) destroyCar(rival.model);
  rivals = [];
  const selected = TEAMS[teamIndex];
  pitCrew.setTeam(selected);
  player = createDriverState(0, 0);
  player.name = 'YOU';
  player.team = selected;
  player.number = selected.number;
  playerModel = createCar(selected, selected.number, true);
  playerModel.userData.setCompound(player.compound);
  scene.add(playerModel);
  setModelPosition(playerModel, 0, 0);

  const opponentTeams = TEAMS.filter((_, index) => index !== teamIndex);
  const names = ['HART', 'SATO', 'REYES', 'KELLER', 'VALE'];
  const lanes = [-5.4, 4.8, -4.8, 4.2, -3.7];
  opponentTeams.forEach((team, index) => {
    const ai = createDriverState(16 + 14 * index, lanes[index]);
    ai.team = team;
    ai.name = names[index];
    ai.number = team.number;
    ai.lane = lanes[index];
    ai.phase = index * 1.73;
    ai.maxSpeed = (68 + ((index * 7 + 11) % 14)) * DIFFICULTY[selectedDifficulty];
    ai.skill = (0.88 + (index % 3) * 0.055) * (0.96 + (DIFFICULTY[selectedDifficulty] - 1) * 0.55);
    ai.model = createCar(team, ai.number, false);
    rivals.push(ai);
    scene.add(ai.model);
    setModelPosition(ai.model, ai.distance, ai.offset);
  });
}

function selectTeam(index) {
  if (phase !== 'menu') return;
  teamIndex = index;
  const buttons = $('team-grid').querySelectorAll('.team-card');
  buttons.forEach((btn, n) => {
    btn.classList.toggle('selected', index === n);
    btn.setAttribute('aria-pressed', String(index === n));
  });
  $('team-label').textContent = String(index + 1).padStart(2, '0') + ' / 06';
  populateGrid();
}

function hideAllOverlays() {
  for (const id of ['menu', 'pause-overlay', 'finish-overlay', 'countdown', 'race-banner', 'track-warning']) {
    $(id).classList.add('hidden');
  }
}

function setGameplayHUD(visible) {
  for (const id of ['race-top', 'leaderboard', 'minimap-panel', 'telemetry', 'corner-advisor', 'pit-hud']) {
    $(id).classList.toggle('hidden', !visible);
  }
  $('touch-controls').classList.toggle('hidden', !visible || !mobile);
  $('pause-btn').disabled = !visible;
}

function clearInputs() {
  keys.clear();
  for (const action of Object.keys(pressed)) pressed[action] = false;
  pitRequest = false;
  for (const element of document.querySelectorAll('.touch-btn')) element.classList.remove('pressed');
}

function startRace() {
  hideAllOverlays();
  pit = createPitState();
  pitRequest = false;
  track.laps = selectedLaps;
  populateGrid();
  clearInputs();
  drsRequest = false;
  pitRequest = false;
  raceTime = 0;
  lapStartTime = 0;
  completedLaps = 0;
  bestLap = Infinity;
  lapTimes = [];
  lapBannerUntil = 0;
  lastCollisionTime = -10;
  cameraMode = 0;
  phase = 'countdown';
  countdownRemaining = 3;
  $('countdown').classList.remove('hidden', 'go');
  $('countdown').textContent = '3';
  setGameplayHUD(true);
  engine.start();
  updateHUD();
}

function pauseRace() {
  if (phase === 'paused') {
    phase = phaseBeforePause;
    $('pause-overlay').classList.add('hidden');
  } else if (phase === 'racing' || phase === 'countdown') {
    phaseBeforePause = phase;
    phase = 'paused';
    clearInputs();
    $('pause-overlay').classList.remove('hidden');
  }
}

function goToGarage() {
  hideAllOverlays();
  phase = 'menu';
  clearInputs();
  drsRequest = false;
  pitRequest = false;
  pit = createPitState();
  setGameplayHUD(false);
  $('menu').classList.remove('hidden');
  populateGrid();
}

function finishRace() {
  phase = 'finished';
  clearInputs();
  $('countdown').classList.add('hidden');
  const standings = getStandings(player, rivals);
  const position = standings.findIndex(driver => driver.isPlayer) + 1;
  $('finish-title').textContent = position === 1 ? 'RACE WINNER' : 'P' + position + ' · FINISHED';
  $('finish-message').textContent = position === 1
    ? 'You took the chequered flag in first place. Championship drive.'
    : selectedLaps + ' laps complete. Try a cleaner racing line and use ERS on the straights.';
  $('finish-stats').innerHTML =
    '<div><small>FINISH POSITION</small><strong>P' + position + ' / 6</strong></div>' +
    '<div><small>RACE TIME</small><strong>' + formatTime(raceTime) + '</strong></div>' +
    '<div><small>BEST LAP</small><strong>' + formatTime(bestLap) + '</strong></div>' +
    '<div><small>CONTACTS</small><strong>' + player.collisions + '</strong></div>' +
    '<div><small>PIT STOPS</small><strong>' + pit.stopped + '</strong></div>' +
    '<div><small>TYRES</small><strong>' + (COMPOUNDS[player.compound]?.label || 'MEDIUM') + '</strong></div>';
  $('finish-overlay').classList.remove('hidden');
  $('touch-controls').classList.add('hidden');
}

let toastTimeout = 0;
function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.remove('hidden');
  toastTimeout = performance.now() + 1700;
}

function toggleDRS() {
  drsRequest = !drsRequest;
  if (phase === 'racing') toast(drsRequest ? 'DRS ARMED · ACTIVATES ON STRAIGHTS' : 'DRS CLOSED');
}

function resetToTrack() {
  if (!player || phase !== 'racing' || pit.status === 'servicing') return;
  player.offset = 0;
  player.heading = 0;
  player.steer = 0;
  pit.status = 'idle';
  pit.inLane = false;
  player.speed = Math.min(18, player.speed);
  player.drs = false;
  drsRequest = false;
  toast('RESET TO RACING LINE');
}

function changeCamera() {
  cameraMode = (cameraMode + 1) % 3;
  $('camera-btn').classList.toggle('active', cameraMode === 1);
  if (phase !== 'menu') toast(['CHASE CAMERA', 'COCKPIT CAMERA', 'REAR-CHASE TV CAMERA'][cameraMode]);
}

function toggleSound() {
  audioMuted = !audioMuted;
  $('sound-btn').classList.toggle('active', !audioMuted);
  $('sound-btn').setAttribute('aria-label', audioMuted ? 'Unmute sound' : 'Mute sound');
  if (!audioMuted) engine.start();
}

function selectCompound(compound) {
  if (phase !== 'racing' || pit.status === 'servicing' || !COMPOUNDS[compound]) return;
  pit.selectedCompound = compound;
  updatePitHUD();
  toast(COMPOUNDS[compound].label + ' TYRES SELECTED · STOP IN PIT BOX');
}

function requestPitStop() {
  if (phase !== 'racing') return;
  if (canBeginPitStop(pit, player, track.length)) {
    pitRequest = true;
  } else if(pit.status === 'servicing') {
    toast('PIT CREW WORKING · HOLD POSITION');
  } else if(pit.status === 'release') {
    toast('GREEN LIGHT · DRIVE OUT WITH W');
  } else {
    toast('PIT: PARK AT BOX, BRAKE TO <15 KM/H, THEN PRESS T');
  }
}

function bindControls() {
  $('start-btn').addEventListener('click', startRace);
  $('resume-btn').addEventListener('click', pauseRace);
  $('again-btn').addEventListener('click', startRace);
  $('restart-from-pause').addEventListener('click', startRace);
  $('garage-from-pause').addEventListener('click', goToGarage);
  $('garage-btn').addEventListener('click', goToGarage);
  $('camera-btn').addEventListener('click', changeCamera);
  $('sound-btn').addEventListener('click', toggleSound);
  $('pause-btn').addEventListener('click', pauseRace);
  $('pit-stop-btn').addEventListener('click', requestPitStop);
  for(const btn of document.querySelectorAll('.compound-btn')) {
    btn.addEventListener('click', () => selectCompound(btn.dataset.compound));
  }
  $('sound-btn').classList.add('active');
  $('pause-btn').disabled = true;
  for (const button of document.querySelectorAll('[data-laps]')) {
    button.addEventListener('click', () => {
      if (phase !== 'menu') return;
      selectedLaps = Number(button.dataset.laps);
      for (const peer of document.querySelectorAll('[data-laps]')) {
        const selected = Number(peer.dataset.laps) === selectedLaps;
        peer.classList.toggle('selected', selected);
        peer.setAttribute('aria-pressed', String(selected));
      }
    });
  }
  for (const button of document.querySelectorAll('[data-difficulty]')) {
    button.addEventListener('click', () => {
      if (phase !== 'menu') return;
      selectedDifficulty = button.dataset.difficulty;
      for (const peer of document.querySelectorAll('[data-difficulty]')) {
        const selected = peer.dataset.difficulty === selectedDifficulty;
        peer.classList.toggle('selected', selected);
        peer.setAttribute('aria-pressed', String(selected));
      }
      populateGrid();
    });
  }

  window.addEventListener('keydown', event => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(event.code)) event.preventDefault();
    const fresh = !keys.has(event.code);
    keys.add(event.code);
    if (!fresh) return;
    if (event.code === 'KeyP' || event.code === 'Escape') {
      if (phase === 'racing' || phase === 'countdown' || phase === 'paused') pauseRace();
    }
    if (event.code === 'KeyC') changeCamera();
    if (event.code === 'KeyM') toggleSound();
    if (event.code === 'KeyF') toggleDRS();
    if (event.code === 'KeyR') resetToTrack();
    if (event.code === 'KeyT') requestPitStop();
    if (['Digit1','Digit2','Digit3'].includes(event.code)) {
      selectCompound(PIT_COMPOUND_ORDER[Number(event.code.slice(-1))-1]);
    }
    if (event.code === 'Enter' && phase === 'menu') startRace();
  });
  window.addEventListener('keyup', event => { keys.delete(event.code); });
  window.addEventListener('blur', () => {
    clearInputs();
    if (phase === 'racing') pauseRace();
  });
  for (const button of document.querySelectorAll('.touch-btn')) {
    const action = button.dataset.action;
    button.addEventListener('pointerdown', event => {
      if (phase !== 'racing') return;
      event.preventDefault();
      if (action === 'drs') {
        toggleDRS();
        return;
      }
      if (action === 'pit') {
        requestPitStop();
        return;
      }
      button.setPointerCapture(event.pointerId);
      pressed[action] = true;
      button.classList.add('pressed');
    });
    const release = event => {
      if (action === 'drs' || action === 'pit') return;
      pressed[action] = false;
      button.classList.remove('pressed');
    };
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
  }
}

function currentInputs() {
  const steerLeft = keys.has('KeyA') || keys.has('ArrowLeft') || pressed.left;
  const steerRight = keys.has('KeyD') || keys.has('ArrowRight') || pressed.right;
  return {
    throttle: keys.has('KeyW') || keys.has('ArrowUp') || pressed.throttle,
    brake: keys.has('KeyS') || keys.has('ArrowDown') || keys.has('Space') || pressed.brake,
    steer: steeringAxis(steerLeft, steerRight),
    ers: keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyE') || pressed.ers,
    drs: drsRequest
  };
}

function raceTick(dt) {
  const input = currentInputs();
  let pitEvent = null;
  if (pit.status === 'servicing') {
    // Mechanics do the servicing; no car steering/throttle input is applied.
    pitEvent = stepPitStop(pit, player, dt, track.length);
  } else {
    // Full manual driving all the way into the bay and back out.
    stepPlayer(player, input, dt, track);
    pitEvent = stepPitStop(pit, player, dt, track.length, pitRequest);
    pitRequest = false;
  }
  if (pitEvent === 'started') {
    drsRequest = false;
    toast('PIT STOP · CREW MOVING · CHANGING FOUR TYRES');
  } else if (pitEvent === 'tires-changed') {
    playerModel.userData.setCompound(player.compound);
    toast(COMPOUNDS[player.compound].label + ' TYRES FITTED');
  } else if (pitEvent === 'release') {
    toast('GREEN LIGHT · PIT STOP COMPLETE · DRIVE OUT');
  }
  for (const ai of rivals) stepAI(ai, dt, track);
  if (pit.status !== 'servicing' && !pit.inLane &&
      preventOverlaps(player, rivals, track, dt) && raceTime - lastCollisionTime > 1.3) {
    lastCollisionTime = raceTime;
    toast('CONTACT · SPEED LOST');
  }
  if (player.justReset) toast('BARRIER IMPACT · STEER BACK OR PRESS R');
  if (player.offTrack) $('track-warning').classList.remove('hidden');
  else $('track-warning').classList.add('hidden');

  raceTime += dt;
  const lapsNow = Math.floor(player.distance / track.length);
  if (lapsNow > completedLaps) {
    while (completedLaps < lapsNow && completedLaps < track.laps) {
      const lapTime = raceTime - lapStartTime;
      lapTimes.push(lapTime);
      bestLap = Math.min(bestLap, lapTime);
      lapStartTime = raceTime;
      completedLaps++;
    }
    if (completedLaps < track.laps) {
      $('race-banner').textContent = 'LAP ' + completedLaps + ' COMPLETE · ' + formatTime(lapTimes.at(-1));
      $('race-banner').classList.remove('hidden');
      lapBannerUntil = raceTime + 2.8;
    }
  }
  if (raceTime > lapBannerUntil) $('race-banner').classList.add('hidden');
  if (player.finished) finishRace();
}

function updateCars(dt) {
  if (playerModel) {
    setModelPosition(playerModel, player.distance, player.offset, player.heading);
    playerModel.userData.update(player.speed, player.steer, dt, player.drs);
    playerModel.userData.setPitService(pit.status,pit.elapsed);
    if(pit.status==='servicing') {
      const raise=Math.min(1,pit.elapsed/.45);
      const lower=Math.min(1,(PIT.serviceTime-pit.elapsed)/.5);
      playerModel.position.y+=.15*Math.max(0,Math.min(raise,lower));
    }
  }
  for (const ai of rivals) {
    setModelPosition(ai.model, ai.distance, ai.offset);
    ai.model.userData.update(ai.speed, track.curvatureAt(ai.distance) * 20, dt, false);
  }
}

const mini = $('minimap');
const minimapCtx = mini.getContext('2d');
const route = [];
for (let i = 0; i <= 210; i++) {
  const pt = track.sample(track.length * i / 210).position;
  route.push({ x: pt.x, z: pt.z });
}
const minX = Math.min(...route.map(p => p.x));
const maxX = Math.max(...route.map(p => p.x));
const minZ = Math.min(...route.map(p => p.z));
const maxZ = Math.max(...route.map(p => p.z));
const toMap = p => ({
  x: 13 + (p.x - minX) / (maxX - minX) * 184,
  y: 12 + (p.z - minZ) / (maxZ - minZ) * 155
});

function drawMinimap() {
  if (phase === 'menu') return;
  const ctx = minimapCtx;
  ctx.clearRect(0, 0, 210, 180);
  ctx.lineCap = 'round';
  ctx.beginPath();
  route.forEach((p, i) => {
    const c = toMap(p);
    if (i === 0) ctx.moveTo(c.x, c.y);
    else ctx.lineTo(c.x, c.y);
  });
  ctx.strokeStyle = '#344a5b';
  ctx.lineWidth = 12;
  ctx.stroke();
  ctx.strokeStyle = '#9fb0ba';
  ctx.lineWidth = 5;
  ctx.stroke();
  // Pit lane and stop location are separate from the racing line.
  ctx.beginPath();
  for(let i=0;i<=62;i++) {
    const d=PIT.entryStart+(PIT.exitEnd-PIT.entryStart)*i/62;
    const p=toMap(track.sample(d,pitOffsetAt(d)).position);
    if(i===0) ctx.moveTo(p.x,p.y); else ctx.lineTo(p.x,p.y);
  }
  ctx.strokeStyle='#ffd974';
  ctx.lineWidth=3;
  ctx.stroke();
  const pitMarker=toMap(track.sample(PIT.box,PIT.offset).position);
  ctx.fillStyle='#5cffbe';
  ctx.fillRect(pitMarker.x-4,pitMarker.y-4,8,8);
  for (const ai of rivals) {
    const p = toMap(track.sample(ai.distance).position);
    ctx.fillStyle = ai.team.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4.2, 0, 2 * Math.PI);
    ctx.fill();
  }
  if (player) {
    const p = toMap(track.sample(player.distance).position);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#f94358';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5.8, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
  }
}

function updateHUD() {
  if (!player) return;
  const standings = getStandings(player, rivals);
  const rank = standings.findIndex(d => d.isPlayer) + 1;
  $('position').innerHTML = rank + ' <span>/ 6</span>';
  $('lap').innerHTML = raceLap(player.distance, track.length, track.laps) + ' <span>/ ' + track.laps + '</span>';
  $('race-time').textContent = formatTime(raceTime);
  $('best-lap').textContent = formatTime(bestLap);
  const speed = kmh(player.speed);
  $('speed').textContent = String(speed).padStart(3, '0');
  $('gear').textContent = speed < 2 ? 'N' : String(clamp(Math.floor(speed / 43) + 1, 1, 8));
  $('rev-fill').style.width = (20 + (player.speed / 98) * 80) + '%';
  $('battery-fill').style.width = player.ers.toFixed(0) + '%';
  $('ers-pct').textContent = Math.round(player.ers) + '%';
  const available = Math.abs(track.curvatureAt(player.distance)) < 0.0042 && player.speed >= 32 && !player.offTrack;
  const indicator = $('drs-indicator');
  indicator.textContent = player.drs ? 'OPEN' : available ? 'READY' : 'OFF';
  indicator.classList.toggle('on', player.drs);
  $('surface-status').textContent = pit.inLane ? 'PIT · 80' : player.offTrack ? 'GRAVEL' : 'TRACK';
  $('surface-status').style.color = pit.inLane ? '#ffe172' : player.offTrack ? '#ffd34d' : '#b1c0ce';
  const steering = currentInputs().steer;
  $('steering-indicator').textContent = steering < 0 ? '← LEFT' : steering > 0 ? 'RIGHT →' : 'STRAIGHT';
  $('steering-indicator').dataset.direction = steering < 0 ? 'left' : steering > 0 ? 'right' : 'straight';
  const corner = track.curvatureAt(player.distance + 52);
  const cornerLabel = Math.abs(corner) > 0.004
    ? (corner > 0 ? 'RIGHT' : 'LEFT') + ' TURN'
    : 'STRAIGHT';
  $('corner-advisor').textContent = pit.inLane ? 'PIT LIMIT · 80 KM/H' : cornerLabel;
  $('corner-advisor').classList.toggle('corner', pit.inLane || Math.abs(corner) > 0.004);

  const list = $('leader-list');
  list.replaceChildren();
  for (const [index, driver] of standings.entries()) {
    const row = document.createElement('div');
    row.className = 'driver-row' + (driver.isPlayer ? ' player' : '');
    const gap = index === 0 ? 'LEAD' :
      '+' + Math.max(0, (standings[0].distance - driver.distance) / Math.max(1, standings[0].speed)).toFixed(1);
    row.innerHTML = '<span class="driver-rank">' + (index + 1) + '</span>' +
      '<span class="driver-bar" style="background:' + driver.team.color + '"></span>' +
      '<span class="driver-name">' + driver.name + '</span><span class="driver-gap">' + gap + '</span>';
    list.appendChild(row);
  }
  drawMinimap();
  updatePitHUD();
}

function updatePitHUD() {
  if (!player) return;
  const d = pitLocalDistance(player.distance, track.length);
  const allowed = canBeginPitStop(pit,player,track.length);
  const active = pit.status === 'servicing' || pit.status === 'release';
  const readyText = active
    ? pit.status === 'servicing' ? 'CREW WORKING' : 'RELEASED'
    : allowed ? 'BOX NOW · PRESS T'
    : pit.inLane ? 'PIT LANE · 80 KM/H'
    : (d >= PIT.entryStart - 100 && d < PIT.entryStart ? 'PIT ENTRY AHEAD' : 'ON TRACK');
  $('pit-status').textContent = readyText;
  $('pit-status').classList.toggle('ready', allowed || pit.status === 'release');
  $('pit-current').textContent = COMPOUNDS[player.compound]?.label || 'MEDIUM';
  $('pit-wear').textContent = Math.floor(player.tireWear) + '%';
  $('pit-stops').textContent = String(pit.stopped);
  $('pit-time').textContent = active ? pit.elapsed.toFixed(2) + 's' :
    pit.lastStopTime !== null ? pit.lastStopTime.toFixed(2) + 's' : '—';
  $('pit-progress-fill').style.width = active ? (pit.elapsed/PIT.serviceTime*100).toFixed(1) + '%' : '0%';
  $('pit-stop-btn').disabled = !allowed;
  $('pit-stop-btn').textContent = allowed ? 'CHANGE TIRES · T' : pit.status === 'servicing'
    ? 'CREW CHANGING TIRES' : pit.status === 'release' ? 'GO GO GO' : 'PIT BOX · T';
  const instruction = pit.status === 'servicing'
    ? pit.elapsed < PIT.changeAt ? 'WHEEL GUNS · REMOVING OLD TYRES' : 'NEW TYRES FITTED · CLEARING CREW'
    : pit.status === 'release' ? 'GREEN LIGHT · W TO EXIT MANUALLY'
    : allowed ? 'STOP MARK REACHED · PRESS T'
    : pit.inLane ? 'SLOW TO 80 KM/H · PARK AT WHITE PIT BOX'
    : 'PIT ENTRY BEFORE START/FINISH · STEER TO GARAGE SIDE';
  $('pit-instruction').textContent = instruction;
  for(const btn of document.querySelectorAll('.compound-btn')) {
    const selected=btn.dataset.compound===pit.selectedCompound;
    btn.classList.toggle('selected',selected);
    btn.setAttribute('aria-pressed',String(selected));
    btn.disabled=pit.status==='servicing';
  }
}

const lookAtVector = new THREE.Vector3();
const cameraDesired = new THREE.Vector3();
const cameraTarget = new THREE.Vector3();
function updateCamera(dt, elapsed) {
  if (!playerModel) return;
  const desired = cameraDesired;
  const target = cameraTarget;
  if (pit.status === 'servicing' && phase !== 'menu') {
    // Broadcast pit-stop angle makes the mechanics and tire change visible.
    pitCrew.group.localToWorld(desired.set(1.3, 5.4, 12.3));
    pitCrew.group.localToWorld(target.set(0, .96, 0));
  } else if (phase === 'menu') {
    const orbit = elapsed * 0.17;
    playerModel.localToWorld(desired.set(-10 + 2.5 * Math.cos(orbit), 5 + Math.sin(orbit) * 0.9, 12 + Math.sin(orbit) * 2));
    playerModel.localToWorld(target.set(0, 0.91, 0));
  } else if (cameraMode === 0) {
    playerModel.localToWorld(desired.set(-14 - player.speed * 0.048, 6.1 + player.speed * 0.011, 0));
    playerModel.localToWorld(target.set(7.5 + player.speed * 0.05, 1.3, 0));
  } else if (cameraMode === 1) {
    playerModel.localToWorld(desired.set(0.27, 1.79, 0));
    playerModel.localToWorld(target.set(19, 1.42, 0));
  } else {
    playerModel.localToWorld(desired.set(-6.5, 3.1, 0));
    playerModel.localToWorld(target.set(16, 1.0, 0));
  }
  const response = (cameraMode === 1 && phase !== 'menu') ? 16 : pit.status === 'servicing' ? 7 : 5;
  camera.position.lerp(desired, 1 - Math.exp(-response * Math.min(dt, 0.2)));
  lookAtVector.lerp(target, 1 - Math.exp(-9 * Math.min(dt, 0.2)));
  camera.lookAt(lookAtVector);
  const fov = cameraMode === 0 && phase !== 'menu' ? 68 + player.speed / 14 : 68;
  camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
  camera.updateProjectionMatrix();
}

function onResize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', onResize);

function animate(stamp) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.25, lastStamp ? (stamp - lastStamp) / 1000 : 0.016);
  lastStamp = stamp;
  tick += dt;
  if (phase === 'countdown') {
    countdownRemaining -= dt;
    if (countdownRemaining <= 0) {
      phase = 'racing';
      toast('MANUAL DRIVE · W ACCELERATE · A/D STEER');
      $('countdown').textContent = 'GO!';
      $('countdown').classList.add('go');
      setTimeout(() => $('countdown').classList.add('hidden'), 770);
    } else {
      $('countdown').textContent = String(Math.ceil(countdownRemaining));
    }
  } else if (phase === 'racing') {
    // Simulate elapsed wall time in safe substeps instead of slowing the race on low FPS devices.
    let remaining = dt;
    while (remaining > 0.000001 && phase === 'racing') {
      const substep = Math.min(remaining, 0.04);
      raceTick(substep);
      remaining -= substep;
    }
  }
  if (phase !== 'paused') {
    updateCars(phase === 'racing' ? dt : 0);
    pitCrew.update(pit, tick);
    updateCamera(dt, tick);
  }
  engine.update(player?.speed || 0, currentInputs().throttle);
  hudAccumulator += dt;
  if (hudAccumulator >= 0.1) {
    hudAccumulator = 0;
    if (phase !== 'menu') updateHUD();
    if (toastTimeout && stamp > toastTimeout) {
      $('toast').classList.add('hidden');
      toastTimeout = 0;
    }
  }
  renderer.render(scene, camera);
}

// Deterministic smoke-test interface exists only in the Vite dev server and
// only when the explicit test query flag is present; production excludes it.
if(import.meta.env.DEV && new URLSearchParams(location.search).has('pitSmoke')) {
  window.__pitSmoke = {
    park() {
      if (phase !== 'racing') return false;
      // The real game requires driving. The test positions the car in
      // the stopping box to check the actual 3D crew/timer workflow.
      player.distance=track.length+PIT.box;
      player.offset=PIT.offset;
      player.speed=0;
      player.heading=0;
      player.steer=0;
      setModelPosition(playerModel,player.distance,player.offset);
      updatePitHUD();
      return true;
    },
    details(){ return {status:pit.status, compound:player.compound,displayCompound:playerModel.userData.compound,wear:player.tireWear,stops:pit.stopped,crewCount:pitCrew.group.children.length}; }
  };
}
createTeamCards();
bindControls();
setGameplayHUD(false);
camera.position.set(-12, 8, 14);
requestAnimationFrame(animate);
