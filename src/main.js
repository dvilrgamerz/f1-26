import * as THREE from 'three';
import { createCircuit } from './world.js';
import { CIRCUITS, SECTOR_FRACTIONS } from './circuits.js';
import {SECTOR_COLORS,sectorIndex,nextTurnInfo,suggestedCornerSpeed} from './circuit-detail.js';
import { readBestLap, saveBestLap } from './records.js';
import { TEAMS, createCar } from './car.js';
import { getTeamDriver,raceGridOpponents } from './teams.js';
import { createPitCrew } from './pit-crew.js';
import {showPodiumCeremony} from './podium-ceremony.js';
import {
  PIT, COMPOUNDS, PIT_COMPOUND_ORDER, pitLocalDistance, pitOffsetAt,
  createPitState, stepPitStop, canBeginPitStop
} from './pit.js';
import {
  clamp, kmh, formatTime, raceLap, createDriverState,
  stepPlayer, stepAI, getStandings, preventOverlaps, steeringAxis
} from './physics.js';
import {shiftGear,stepGearbox} from './gearbox.js';
import {computeAutoDriveInputs,isHumanDriveOverride} from './auto-drive.js';
import {resolveRaceLaps,describeRaceLength,shouldPlanStrategyPit} from './race-length.js';
import {createAutoPitState,queueAutoPit,cancelAutoPit,
  autoPitActive,getAutoPitGuidance,autoPitComplete,autoPitSuggestedCompound} from './auto-pit.js';
import {normalizeSetup} from './car-setup.js';
import {createQualifying,completeQualifyingStage,startingOrder,QUALIFYING_STAGES} from './qualifying.js';
import {createWeather,weatherGrip} from './weather.js';
import {createSafetyCar} from './safety-car.js';
import {createRaceControl,stepRaceControl,reportIncident,reportTrackLimits,
  addRacePenalty,serveRacePenalty,classificationWithPenalties} from './race-control.js';
import {createCareerController} from './career-ui.js';
import {championshipStandings} from './championship.js';
import {createOvertakeState,updateOvertakeStatus} from './overtake.js';
import {WEEKEND_SESSIONS,createRaceWeekend,selectWeekendSession,recordWeekendResult,getWeekendSession} from './race-weekend.js';
import {createRadioState,radioAnswer,engineerUpdate} from './race-radio.js';
import {createSportingState,recordCompoundUse,checkDryTyreRule,
  checkPitEntrySpeed,trackCautionOvertakes} from './sporting-rules.js';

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
let trackWorld = new THREE.Group();
scene.add(trackWorld);
let track = createCircuit(trackWorld, 'apex');
let pitCrew = createPitCrew(trackWorld, track);
let safetyCar=createSafetyCar(trackWorld,track);

let teamIndex = 0;
let driverIndex = 1; // Default Ferrari / Hamilton; user may select any 2026 driver.
let selectedRaceLength='5';
let selectedLaps=5;
let selectedDifficulty = 'pro';
let selectedHandling = 'balanced';
let selectedGearbox='automatic';
let selectedDriveMode='manual';
let lastAutoInput=null;
let autoPit=createAutoPitState();
let autoPitStrategy=true;
let autoPitStrategyTriggered=false;
let selectedGridSize=11;
let selectedQuality=mobile?'performance':'quality';
let selectedCarSetup=normalizeSetup();
let selectedCircuitId = 'apex';
let selectedMode = 'race';
let qualifying=null;
let qualifyingGridOrder=null;
const career=createCareerController();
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
let aeroRequest = false;
let overtakeState=createOvertakeState();
let pit = createPitState();
let pitRequest = false;
let weather=createWeather('dry',1);
let weekend=null;
let selectedStartCompound='medium';
let radioState=createRadioState(),radioVoice=false,radioRecognition=null;
let sporting=createSportingState();
let raceControl=createRaceControl();
let offTrackDuration=0;
let audioMuted = false;
const pressed = { throttle: false, brake: false, left: false, right: false, ers: false, overtake:false };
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
  update(speed, throttle, rpm=0) {
    if (!this.context) return;
    const t = this.context.currentTime;
    const active = !audioMuted && phase === 'racing';
    this.gain.gain.setTargetAtTime(active ? 0.015 + speed / 8000 : 0, t, 0.11);
    const rev = rpm>0?65+rpm*.024+(throttle?12:0):70+speed*4.4+(throttle?30:0);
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
      String(index + 1).padStart(2,'0') + '</span><span class="team-name">' +
      team.name + '</span><small>' + team.short + ' · ' + team.tagline + '</small>';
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
  const selectedDriver = getTeamDriver(teamIndex, driverIndex);
  pitCrew.setTeam(selected);
  let startDistance=0;
  let startOffset=0;
  if(qualifyingGridOrder && selectedMode==='race'){
    const pos=qualifyingGridOrder.indexOf(selectedDriver.number);
    if(pos>=0){startDistance=250-pos*10;startOffset=pos%2?4.0:-4.0;}
  }
  player = createDriverState(startDistance, startOffset);
  player.compound=selectedStartCompound;
  player.name = selectedDriver.code;
  stepGearbox(player,selectedGearbox);
  player.fullName = selectedDriver.name;
  player.team = selected;
  player.number = selectedDriver.number;
  player.setup={...selectedCarSetup};
  if(career.active&&career.saved){
    const upgrades=career.saved.upgrades;
    player.setup.aeroBalance=Math.min(80,player.setup.aeroBalance+(upgrades.aero||0)*3);
    player.setup.steeringSensitivity=Math.min(90,
      player.setup.steeringSensitivity+(upgrades.handling||0)*4);
    player.setup.suspension=Math.min(80,player.setup.suspension+(upgrades.reliability||0)*3);
    player.engineLevel=upgrades.engine||0;
    player.damageReduction=(upgrades.reliability||0)*.08;
  }
  playerModel = createCar(selected, player.number, true);
  playerModel.userData.setCompound(player.compound);
  scene.add(playerModel);
  setModelPosition(playerModel, player.distance, player.offset);

  // Real 22-driver grid is optional to preserve mobile frame rates.
  const opponents=raceGridOpponents(teamIndex,driverIndex,selectedGridSize);
  // Only the selected car is rendered in the garage/menu. Construct the
  // expensive 10/21-car AI grid when the player actually starts a race.
  // Otherwise tapping each team/grid option rebuilds dozens of WebGL meshes.
  if (selectedMode === 'race' && phase !== 'menu') opponents.forEach(({team,driver}, index) => {
    const pos=qualifyingGridOrder?.indexOf(driver.number)??-1;
    const lane=pos>=0?(pos%2?4.0:-4.0):(index%2?4.5:-4.5);
    const distance=pos>=0?250-pos*10:17+(selectedGridSize===22?10.2:12.7)*index;
    const ai = createDriverState(distance, lane);
    ai.team = team;
    ai.name = driver.code;
    ai.fullName = driver.name;
    ai.number = driver.number;
    ai.lane = lane;
    ai.phase = index * 1.37;
    const pace = team.performance / 5; // approximate game balancing, not results data
    ai.maxSpeed = (70 + (index % 5) * 1.35 + 5 * pace) * DIFFICULTY[selectedDifficulty];
    ai.skill = (0.89 + (index % 3) * 0.038 + .024 * pace) *
      (0.96 + (DIFFICULTY[selectedDifficulty] - 1) * 0.55);
    ai.model = createCar(team, driver.number, false);
    rivals.push(ai);
    scene.add(ai.model);
    setModelPosition(ai.model, ai.distance, ai.offset);
  });
}

/** Rebuild all scene objects and timing geometry when choosing another course. */
function disposeTrackWorld(root) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  root.traverse(object => {
    if (!object.isMesh) return;
    if (object.geometry) geometries.add(object.geometry);
    for (const material of (Array.isArray(object.material) ? object.material : [object.material])) {
      if (material) materials.add(material);
    }
  });
  for (const material of materials) {
    if (material.map) textures.add(material.map);
    material.dispose();
  }
  for (const geometry of geometries) geometry.dispose();
  for (const texture of textures) texture.dispose();
}

function updateRaceDistanceUI(){
 selectedLaps=resolveRaceLaps(selectedRaceLength,track.length);
 for(const button of document.querySelectorAll('[data-laps]')){
   const active=button.dataset.laps===selectedRaceLength;
   button.classList.toggle('selected',active);
   button.setAttribute('aria-pressed',String(active));
 }
 $('race-length-note').textContent=describeRaceLength(selectedRaceLength,track.length)+
  (selectedRaceLength==='full'?' · LONG SESSION; NO AUTOSAVE':'');
}
function updateCircuitSelection() {
  for (const button of document.querySelectorAll('[data-circuit]')) {
    const selected = button.dataset.circuit === selectedCircuitId;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  }
  $('circuit-count').textContent =
    String(CIRCUITS.findIndex(c => c.id === selectedCircuitId) + 1).padStart(2, '0') +
    ' / ' + String(CIRCUITS.length).padStart(2, '0');
  const personalBest = readBestLap(track.id);
  $('circuit-description').textContent =
    track.description + ' · ' + Math.round(track.length) + ' m · PB ' +
    (personalBest === null ? '—' : formatTime(personalBest));
  $('minimap-title').textContent = track.name;
  $('track-brand').textContent = track.name;
  updateRaceDistanceUI();
}

function selectCircuit(id) {
  if (phase !== 'menu' || id === selectedCircuitId || !CIRCUITS.some(c => c.id === id)) return;
  destroyCar(playerModel);
  playerModel = null;
  for (const rival of rivals) destroyCar(rival.model);
  rivals = [];
  scene.remove(trackWorld);
  disposeTrackWorld(trackWorld);
  selectedCircuitId = id;
  trackWorld = new THREE.Group();
  scene.add(trackWorld);
  track = createCircuit(trackWorld, selectedCircuitId);
  pitCrew = createPitCrew(trackWorld, track);
  safetyCar=createSafetyCar(trackWorld,track);
  scene.background.set(track.profile.sky);
  scene.fog.color.set(track.profile.fog);
  sunlight.color.set(track.profile.landscape === 'desert' ? '#ffe1bf' : '#fff0cf');
  rebuildMinimap();
  populateGrid();
  updateCircuitSelection();
  applyGraphicsQuality();
}

function createCircuitCards() {
  const grid = $('circuit-grid');
  grid.replaceChildren();
  CIRCUITS.forEach(circuit => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'circuit-card';
    button.dataset.circuit = circuit.id;
    button.innerHTML = '<span>' + circuit.name + '</span><small>' + circuit.region + '</small>';
    button.addEventListener('click', () => selectCircuit(circuit.id));
    grid.appendChild(button);
  });
  updateCircuitSelection();
  drawCircuitPreview();
}

function renderDrivers() {
  const grid = $('driver-grid');
  grid.replaceChildren();
  TEAMS[teamIndex].drivers.forEach((driver,index)=>{
    const button=document.createElement('button');
    button.type='button';
    button.className='driver-card'+(driverIndex===index?' selected':'');
    button.setAttribute('aria-label','Drive as '+driver.name);
    button.setAttribute('aria-pressed',String(driverIndex===index));
    button.innerHTML='<span>#'+driver.number+' · '+driver.code+'</span><strong>'+driver.name+'</strong>';
    button.addEventListener('click',()=>selectDriver(index));
    grid.appendChild(button);
  });
}
function selectDriver(index) {
  if (phase !== 'menu' || !TEAMS[teamIndex].drivers[index]) return;
  driverIndex=index;
  renderDrivers();
  populateGrid();
}
function selectTeam(index) {
  if (phase !== 'menu') return;
  if (index!==teamIndex) driverIndex=0;
  teamIndex = index;
  const buttons = $('team-grid').querySelectorAll('.team-card');
  buttons.forEach((btn, n) => {
    btn.classList.toggle('selected', index === n);
    btn.setAttribute('aria-pressed', String(index === n));
  });
  $('team-label').textContent = String(index + 1).padStart(2, '0') + ' / ' +
    String(TEAMS.length).padStart(2,'0');
  renderDrivers();
  populateGrid();
}

function hideAllOverlays() {
  for (const id of ['menu','weekend-garage','settings-overlay','pause-overlay','finish-overlay','qualifying-overlay','career-standings-overlay','countdown','race-banner','track-warning']) {
    $(id).classList.add('hidden');
  }
}

function setGameplayHUD(visible) {
  for (const id of ['race-top', 'leaderboard', 'minimap-panel', 'telemetry', 'corner-advisor', 'pit-hud','race-control-hud','race-radio']) {
    $(id).classList.toggle('hidden', !visible);
  }
  $('touch-controls').classList.toggle('hidden', !visible || !mobile);
  syncGearboxUI();
  syncDriveModeUI();
  syncAutoPitUI();
  $('pause-btn').disabled = !visible;
}

function syncGearboxUI(){
  for(const button of document.querySelectorAll('[data-gearbox]')){
    const active=button.dataset.gearbox===selectedGearbox;
    button.classList.toggle('selected',active);
    button.setAttribute('aria-pressed',String(active));
  }
  $('gearbox-toggle').textContent=selectedGearbox==='manual'?'MANUAL':'AUTO';
  $('gearbox-toggle').setAttribute('aria-label',
    'Gearbox '+selectedGearbox+'. Click or press G to switch.');
  $('manual-shift-controls').classList.toggle('hidden',
    !mobile||selectedGearbox!=='manual'||(phase!=='racing'&&phase!=='countdown'));
}
function syncDriveModeUI(){
  for(const button of document.querySelectorAll('[data-drive-mode]')){
    const active=button.dataset.driveMode===selectedDriveMode;
    button.classList.toggle('selected',active);
    button.setAttribute('aria-pressed',String(active));
  }
  const auto=selectedDriveMode==='auto';
  const toggle=$('drive-toggle');
  toggle.textContent=auto?'AUTO DRIVE ON':'MANUAL DRIVE';
  toggle.setAttribute('aria-pressed',String(auto));
  toggle.setAttribute('aria-label',auto?
    'Auto Drive enabled. Click or press V to drive manually.':
    'Manual Drive enabled. Click or press V to enable Auto Drive.');
  toggle.classList.toggle('auto-active',auto);
  toggle.classList.toggle('hidden',phase==='menu'||phase==='finished'||phase==='qualifying-results');
  $('drive-status').textContent=auto?'AUTO STEERING + PEDALS':'YOU ARE DRIVING';
  $('drive-status').classList.toggle('auto-active',auto);
}
function syncAutoPitUI(){
  for(const button of document.querySelectorAll('[data-auto-pit-strategy]')){
    const on=button.dataset.autoPitStrategy===(autoPitStrategy?'on':'off');
    button.classList.toggle('selected',on);
    button.setAttribute('aria-pressed',String(on));
  }
  const active=autoPitActive(autoPit);
  const button=$('auto-pit-btn');
  button.textContent=active?'CANCEL AUTO PIT · Q':'AUTO PIT STOP · Q';
  button.setAttribute('aria-pressed',String(active));
  button.classList.toggle('active',active);
}
function restoreAfterAutoPit(){
  const previousDrive=autoPit.returnDriveMode;
  const previousGearbox=autoPit.returnGearbox;
  cancelAutoPit(autoPit);
  if(previousDrive==='auto'){
    selectedDriveMode='auto';
    selectedGearbox='automatic';
    stepGearbox(player,'automatic');
  }else{
    selectedDriveMode='manual';
    selectedGearbox=previousGearbox;
    stepGearbox(player,previousGearbox);
  }
  lastAutoInput=null;
  syncGearboxUI();
  syncDriveModeUI();
  syncAutoPitUI();
}
function requestAutoPit(reason='requested'){
  if(phase!=='racing'||!player)return;
  if(autoPitActive(autoPit)){
    if(pit.status==='servicing'){
      toast('PIT SERVICE IN PROGRESS · CANNOT CANCEL');
      return;
    }
    restoreAfterAutoPit();
    autoPitStrategyTriggered=true;
    toast('AUTO PIT CANCELED · CONTROL RETURNED');
    return;
  }
  if(pit.inLane||pit.status==='servicing'||pit.status==='release'){
    toast('AUTO PIT: REQUEST ON TRACK BEFORE ENTRY');
    return;
  }
  if(!queueAutoPit(autoPit,player,pit,track.length,{
     driveMode:selectedDriveMode,gearboxMode:selectedGearbox,reason
  })){
    toast('AUTO PIT NOT AVAILABLE');
    return;
  }
  autoPitStrategyTriggered=true;
  if(reason==='strategy'){
    pit.selectedCompound=autoPitSuggestedCompound(player.compound,weather.wetness);
  }
  clearInputs();
  selectedGearbox='automatic';
  stepGearbox(player,'automatic');
  selectedDriveMode='auto';
  lastAutoInput=null;
  syncGearboxUI();
  syncDriveModeUI();
  syncAutoPitUI();
  toast('AUTO PIT QUEUED · AI WILL DRIVE TO BOX');
}
function setDriveMode(mode){
  if(!['auto','manual'].includes(mode))return;
  if(!['menu','garage','racing','countdown'].includes(phase))return;
  if(pit.status==='servicing'&&autoPitActive(autoPit)){
    toast('PIT CREW WORKING · TAKE OVER AFTER RELEASE');
    return;
  }
  if(mode==='manual'&&autoPitActive(autoPit)&&pit.status!=='servicing'){
    restoreAfterAutoPit();
  }
  if(mode==='auto'&&phase==='racing'&&(pit.inLane||pit.status==='servicing')){
    toast('AUTO DRIVE UNAVAILABLE IN PIT LANE');
    return;
  }
  if(mode==='auto'&&selectedGearbox!=='automatic')setGearboxMode('automatic');
  selectedDriveMode=mode;
  lastAutoInput=null;
  syncDriveModeUI();
  if(phase==='racing')toast(mode==='auto'?
    'AUTO DRIVE ON · PRESS STEER OR PEDAL TO TAKE OVER':
    'MANUAL DRIVE · YOU HAVE CONTROL');
}
function setGearboxMode(mode){
  if(!['automatic','manual'].includes(mode))return;
  if(!['menu','garage','racing','countdown'].includes(phase))return;
  if(mode==='manual'&&autoPitActive(autoPit)&&pit.status!=='servicing'){
    restoreAfterAutoPit();
  }
  selectedGearbox=mode;
  if(mode==='manual'&&selectedDriveMode==='auto'){
    selectedDriveMode='manual';
    lastAutoInput=null;
    syncDriveModeUI();
  }
  if(player)stepGearbox(player,mode);
  syncGearboxUI();
}
function requestGearShift(direction){
  if(phase!=='racing'||selectedGearbox!=='manual'||!player)return;
  const result=shiftGear(player,direction);
  if(!result.ok){
    toast(result.reason.toUpperCase());
  }else{
    $('gear').textContent=String(player.gear);
    $('rev-fill').style.width=Math.min(100,player.engineRpm/14700*100)+'%';
  }
}
function clearInputs() {
  keys.clear();
  for (const action of Object.keys(pressed)) pressed[action] = false;
  pitRequest = false;
  for (const element of document.querySelectorAll('.touch-btn')) element.classList.remove('pressed');
}


function openSettings(){
 if(!['menu','garage','paused'].includes(phase))return;
 // The weekend garage decides which session to drive and always uses 22 cars.
 // Hide Quick Race-only mode/grid controls to avoid inert settings.
 $('settings-session-mode').classList.toggle('hidden',!!weekend);
 $('settings-grid').classList.toggle('hidden',!!weekend);
 $('settings-overlay').classList.remove('hidden');
}
function closeSettings(){
 $('settings-overlay').classList.add('hidden');
 if(weekend&&phase==='garage')updateWeekendGarage();
}
function updateStartingTyres(){
 for(const b of document.querySelectorAll('[data-start-compound]')){
  const active=b.dataset.startCompound===selectedStartCompound;
  b.classList.toggle('selected',active);
  b.setAttribute('aria-pressed',String(active));
 }
}
function updateWeekendGarage(){
 if(!weekend)return;
 const s=getWeekendSession(weekend);
 $('weekend-identity').textContent=TEAMS[teamIndex].name+' · '+
  getTeamDriver(teamIndex,driverIndex).name+' · '+track.name;
 const grid=$('weekend-session-grid');grid.replaceChildren();
 for(const [i,session] of WEEKEND_SESSIONS.entries()){
  const button=document.createElement('button'),active=session.id===weekend.selected;
  const complete=weekend.status[session.id]==='complete';
  button.type='button';
  button.className='weekend-session-card'+(active?' selected':'')+(complete?' complete':'');
  button.setAttribute('aria-pressed',String(active));
  button.dataset.session=session.id;
  const day=document.createElement('span');day.className='session-day';
  day.textContent=(i<2?'FRIDAY':i<4?'SATURDAY':'SUNDAY')+(complete?' · COMPLETE':'');
  const title=document.createElement('strong');title.textContent=session.short;
  const subtitle=document.createElement('small');subtitle.textContent=session.subtitle;
  button.append(day,title,subtitle);
  button.addEventListener('click',()=>{
   if(selectWeekendSession(weekend,session.id))updateWeekendGarage();
  });
  grid.appendChild(button);
 }
 $('garage-session-name').textContent=s.title;
 $('garage-session-stage').textContent=s.subtitle;
 $('garage-session-description').textContent=s.kind==='practice'?
  'A three-lap practice run. Test car setup and learn the circuit. Choose FP1, FP2 or FP3 in any order.':
  s.kind==='qualifying'?'Three knockout stages, Q1, Q2 and Q3. Set a lap and qualify for a better grid position.':
  'Start the Grand Prix from your qualifying position when available. Manage tyres and penalties.';
 $('garage-status').textContent=(weekend.status[s.id]==='complete'?'REPLAY · ':'SELECTED · ')+
  (s.kind==='race'?describeRaceLength(selectedRaceLength,track.length):
   s.kind==='practice'?'3-LAP PRACTICE RUN':'Q1 / Q2 / Q3');
 $('weekend-start-btn').textContent='DRIVE '+s.short+' →';
 updateStartingTyres();
}
function showWeekendGarage(){
 if(!weekend){goToGarage();return;}
 hideAllOverlays();phase='garage';clearInputs();
 $('start-lights').classList.add('hidden');
 setGameplayHUD(false);
 $('weekend-garage').classList.remove('hidden');
 updateWeekendGarage();
}
function enterTeamGarage(){
 if(phase!=='menu')return;
 career.leave();qualifying=null;qualifyingGridOrder=null;
 const driver=getTeamDriver(teamIndex,driverIndex);
 weekend=createRaceWeekend({circuitId:track.id,driverNumber:driver.number,
  teamName:TEAMS[teamIndex].name,seed:Math.floor(Math.random()*9999999)});
 weekend.previousGridSize=selectedGridSize;
 selectedGridSize=22;selectedStartCompound='medium';
 showWeekendGarage();
}
function driveWeekendSession(){
 if(phase!=='garage'||!weekend)return;
 const s=getWeekendSession(weekend);
 selectedMode=s.kind;selectedGridSize=22;
 if(s.kind==='qualifying'){
  qualifying=createQualifying(getTeamDriver(teamIndex,driverIndex).number,track.length,
    weekend.seed%100);
  qualifyingGridOrder=null;
 }
 startRace();
}
function exitWeekendToMenu(){
 const previousGrid=weekend?.previousGridSize??11;
 weekend=null;
 // Restore Quick Race after a weekend practice or qualifying session.
 selectedMode='race';
 for(const button of document.querySelectorAll('[data-mode]')){
  const active=button.dataset.mode==='race';
  button.classList.toggle('selected',active);
  button.setAttribute('aria-pressed',String(active));
 }
 selectedGridSize=previousGrid;
 for(const button of document.querySelectorAll('[data-grid]')){
  const active=Number(button.dataset.grid)===previousGrid;
  button.classList.toggle('selected',active);
  button.setAttribute('aria-pressed',String(active));
 }
 closeSettings();
 goToGarage();
}
function sayEngineer(message,speaker='ENGINEER'){
 if(!message)return;
 $('radio-speaker').textContent=speaker;
 $('radio-message').textContent=message;
 if(radioVoice&&!audioMuted&&'speechSynthesis' in window){
  try{
   window.speechSynthesis.cancel();
   const voice=new SpeechSynthesisUtterance(message);
   voice.lang='en-US';voice.rate=1.02;voice.pitch=.9;voice.volume=.8;
   window.speechSynthesis.speak(voice);
  }catch(e){}
 }
}
function askEngineer(question){
 if(!['racing','countdown'].includes(phase))return;
 const answer=radioAnswer(question,{player,weather,pit,flag:raceControl.flag,
   lap:raceLap(player.distance,track.length,track.laps),laps:track.laps});
 sayEngineer(answer,'ENGINEER · REPLY');
}
function startRadioMicrophone(){
 if(phase!=='racing')return;
 const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!Recognition){
  sayEngineer('Speech recognition unavailable. Use the TYRES, WEATHER, BOX or STATUS buttons.','RADIO');
  return;
 }
 if(radioRecognition){try{radioRecognition.stop()}catch(e){}radioRecognition=null;return;}
 try{
  const rec=new Recognition();radioRecognition=rec;
  rec.lang='en-US';rec.interimResults=false;rec.maxAlternatives=1;
  rec.onresult=e=>{const q=e.results?.[0]?.[0]?.transcript;if(q)askEngineer(q);};
  rec.onerror=()=>sayEngineer('Radio mic unavailable. Use the text radio buttons.','RADIO');
  rec.onend=()=>{radioRecognition=null};
  rec.start();
  $('radio-speaker').textContent='LISTENING · SPEAK';
 }catch(e){radioRecognition=null;sayEngineer('Radio microphone could not start.','RADIO');}
}

function startRace() {
  if(selectedMode==='qualifying'&&!qualifying){
    qualifying=createQualifying(getTeamDriver(teamIndex,driverIndex).number,track.length,8);
    qualifyingGridOrder=null;
  }
  if(selectedMode!=='qualifying' && !qualifyingGridOrder)qualifying=null;
  hideAllOverlays();
  pit = createPitState();
  pit.selectedCompound=selectedStartCompound==='soft'?'medium':'soft';
  sporting=createSportingState();
  recordCompoundUse(sporting,selectedStartCompound);
  radioState=createRadioState();
  autoPit=createAutoPitState();
  autoPitStrategyTriggered=false;
  overtakeState=createOvertakeState();
  weather=createWeather('dry',1);
  raceControl=createRaceControl();
  offTrackDuration=0;
  pitRequest = false;
  selectedLaps=resolveRaceLaps(selectedRaceLength,track.length);
  track.laps = selectedMode==='qualifying'?1:weekend&&selectedMode==='practice'?3:selectedLaps;
  // Transition BEFORE spawning opponents; menu previews never spawn the grid.
  phase = 'countdown';
  populateGrid();
  clearInputs();
  aeroRequest = false;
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
  countdownRemaining=selectedMode==='race'?5:3;
  $('countdown').classList.remove('hidden', 'go');
  $('countdown').textContent=selectedMode==='race'?'5 RED LIGHTS':String(Math.ceil(countdownRemaining));
  $('start-lights').classList.toggle('hidden',selectedMode!=='race');
  setGameplayHUD(true);
  engine.start();
  sayEngineer('Engineer on the radio. Good luck; report tyres, pit strategy or car condition as needed.','RACE ENGINEER');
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
  $('qualifying-overlay').classList.add('hidden');
  $('start-lights').classList.add('hidden');
  qualifying=null;qualifyingGridOrder=null;
  career.leave();
  phase = 'menu';
  clearInputs();
  aeroRequest = false;
  pitRequest = false;
  pit = createPitState();
  overtakeState=createOvertakeState();
  raceControl=createRaceControl();
  weather=createWeather('dry',1);
  offTrackDuration=0;
  setGameplayHUD(false);
  $('menu').classList.remove('hidden');
  populateGrid();
  career.render();
}

function finishQualifyingStage() {
  if(!qualifying||phase==='qualifying-results')return;
  const result=completeQualifyingStage(qualifying,raceTime);
  phase='qualifying-results';
  clearInputs();
  $('countdown').classList.add('hidden');
  $('start-lights').classList.add('hidden');
  $('touch-controls').classList.add('hidden');
  const grid=qualifying.results.at(-1).times;
  $('qualifying-title').textContent=result.stage+' · '+(result.knockedOut?'ELIMINATED':'CLASSIFIED P'+result.position);
  $('qualifying-message').textContent='Your flying lap '+formatTime(raceTime)+'. '+
    (result.allowedToAdvance?'Advance to the next knockout stage.':
      'All stages complete. The 22-car starting order is ready.');
  $('qualifying-table').replaceChildren();
  for(const [i,entry] of grid.slice(0,22).entries()){
    const row=document.createElement('div');
    row.className=entry.number===player.number?'qualifying-row player':'qualifying-row';
    row.textContent=(i+1)+'. '+entry.code+'  '+(Number.isFinite(entry.time)?formatTime(entry.time):'NO TIME');
    $('qualifying-table').appendChild(row);
  }
  $('qualifying-next-btn').textContent=result.allowedToAdvance?'START '+QUALIFYING_STAGES[qualifying.stage]:
    weekend?'RETURN TO TEAM GARAGE':'START GRAND PRIX FROM QUALIFYING GRID';
  $('qualifying-overlay').classList.remove('hidden');
}

function nextQualifyingStep() {
  if(!qualifying||phase!=='qualifying-results')return;
  $('qualifying-overlay').classList.add('hidden');
  if(qualifying.complete){
    qualifyingGridOrder=startingOrder(qualifying);
    if(weekend){
      recordWeekendResult(weekend,'qualifying',{
        gridPosition:qualifyingGridOrder.indexOf(player.number)+1,
        grid:qualifyingGridOrder
      });
      selectedMode='race';
      showWeekendGarage();
      return;
    }
    selectedGridSize=22;
    selectedMode='race';
    for(const peer of document.querySelectorAll('[data-grid]')){
      const selected=Number(peer.dataset.grid)===22;
      peer.classList.toggle('selected',selected);
      peer.setAttribute('aria-pressed',String(selected));
    }
    for(const peer of document.querySelectorAll('[data-mode]')){
      const selected=peer.dataset.mode==='race';
      peer.classList.toggle('selected',selected);
      peer.setAttribute('aria-pressed',String(selected));
    }
    qualifying=null;
  }
  startRace();
}

function finishRace() {
  if(selectedMode==='qualifying')return finishQualifyingStage();
  const tyreRule=checkDryTyreRule(sporting,{isRace:selectedMode==='race'});
  if(!tyreRule.ok){
   player.disqualified=true;
   sayEngineer('Unfortunately the car is disqualified. Both dry tyre compounds were not used in the race.','RACE ENGINEER');
  }
  if(weekend&&['race','practice'].includes(selectedMode)){
    recordWeekendResult(weekend,weekend.selected,{
      bestLap:Number.isFinite(bestLap)?bestLap:null,time:raceTime,stops:pit.stopped
    });
  }
  phase='finished';
  $('weekend-after-finish-btn').classList.toggle('hidden',!weekend);
  clearInputs();
  $('countdown').classList.add('hidden');
  const standings = classificationWithPenalties(getStandings(player,rivals));
  const position = standings.findIndex(driver => driver.isPlayer) + 1;
  if(career.active&&career.saved){
    const success=career.record(track.id,standings.map(driver=>driver.number));
    $('career-result').classList.toggle('hidden',!success);
    if(success){
      const score=championshipStandings(career.saved);
      const personal=score.drivers.find(d=>d.number===career.saved.playerNumber);
      $('career-result').textContent='ROUND '+career.saved.round+'/'+career.saved.rounds.length+
       ' · P'+position+' · '+(personal?.points||0)+' DRIVER POINTS · '+
       career.saved.credits+' GARAGE CREDITS'+
       (career.saved.complete?' · CHAMPIONSHIP COMPLETE':'');
    }
    $('career-next-btn').classList.toggle('hidden',career.saved.complete);
  }else{
    $('career-result').classList.add('hidden');
    $('career-next-btn').classList.add('hidden');
  }
  $('finish-title').textContent = player.disqualified?'DISQUALIFIED · TYRE RULE':
    selectedMode === 'practice'?'PRACTICE COMPLETE':
    selectedMode === 'time-trial'?'TIME TRIAL COMPLETE':
    position===1?'RACE WINNER':'P'+position+' · FINISHED';
  $('finish-message').textContent = player.disqualified?
    '2026-inspired dry tyre rule: two different dry compounds including mandatory MEDIUM required unless intermediate or wet tyres were used.':
    ['time-trial','practice'].includes(selectedMode)
    ? track.name + ': ' + track.laps + ' timed laps complete. Best: ' + formatTime(bestLap) + '.'
    : position === 1 ? 'You took the chequered flag in first place. Championship drive.'
    : selectedLaps + ' laps complete. Try a cleaner racing line and use ERS on the straights.';
  $('finish-stats').innerHTML =
    '<div><small>SESSION</small><strong>' + (selectedMode === 'race' ? 'P' + position + ' / ' + (rivals.length+1) : 'SOLO') + '</strong></div>' +
    '<div><small>RACE TIME</small><strong>' + formatTime(raceTime+raceControl.penaltySeconds) + '</strong></div>' +
    '<div><small>BEST LAP</small><strong>' + formatTime(bestLap) + '</strong></div>' +
    '<div><small>CONTACTS</small><strong>' + player.collisions + '</strong></div>' +
    '<div><small>PIT STOPS</small><strong>' + pit.stopped + '</strong></div>' +
    '<div><small>TYRES</small><strong>' + (COMPOUNDS[player.compound]?.label || 'MEDIUM') + '</strong></div>'+
    '<div><small>PENALTIES</small><strong>+'+raceControl.penaltySeconds+'s</strong></div>'+
    '<div><small>CAR DAMAGE</small><strong>'+Math.round(player.damage||0)+'%</strong></div>';
  if(selectedMode==='race')showPodiumCeremony($('podium-ceremony'),standings);
  else {$('podium-ceremony').replaceChildren();$('podium-ceremony').classList.add('hidden');}
  $('finish-overlay').classList.remove('hidden');
  $('touch-controls').classList.add('hidden');
}

let toastTimeout = 0;
function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.remove('hidden');
  toastTimeout = performance.now() + 1700;
}

function toggleAero() {
  aeroRequest = !aeroRequest;
  if (phase === 'racing') toast(aeroRequest ? 'STRAIGHT MODE ARMED · ACTIVE WINGS' : 'CORNER MODE · WINGS CLOSED');
}

function resetToTrack() {
  if (!player || phase !== 'racing' || pit.status === 'servicing') return;
  player.offset = 0;
  player.heading = 0;
  player.steer = 0;
  pit.status = 'idle';
  pit.inLane = false;
  if(autoPitActive(autoPit)){restoreAfterAutoPit();autoPitStrategyTriggered=true;}
  player.speed = Math.min(18, player.speed);
  player.aeroOpen = false;
  aeroRequest = false;
  toast('RESET TO RACING LINE');
}

function changeCamera() {
  cameraMode = (cameraMode + 1) % 3;
  $('camera-btn').classList.toggle('active', cameraMode === 1);
  if (phase === 'racing') toast(['CHASE CAMERA', 'COCKPIT CAMERA', 'REAR-CHASE TV CAMERA'][cameraMode]);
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

function startCareerRound() {
  const season=career.saved;
  if(!season||season.complete)return;
  const teamNumber=season.playerNumber;
  const ti=TEAMS.findIndex(team=>team.drivers.some(driver=>driver.number===teamNumber));
  const di=TEAMS[ti]?.drivers.findIndex(driver=>driver.number===teamNumber);
  if(ti<0||di<0)return;
  phase='menu';
  hideAllOverlays();
  teamIndex=ti;driverIndex=di;
  selectedMode='race';selectedGridSize=22;selectedRaceLength='5';selectedLaps=5;
  qualifying=null;qualifyingGridOrder=null;
  for(const button of document.querySelectorAll('[data-mode],[data-grid],[data-laps]')){
    const yes=button.dataset.mode==='race' ||
      (button.dataset.grid!==undefined && Number(button.dataset.grid)===22) ||
      button.dataset.laps==='5';
    button.classList.toggle('selected',yes);
    button.setAttribute('aria-pressed',String(yes));
  }
  updateRaceDistanceUI();
  const next=season.rounds[season.round].id;
  if(selectedCircuitId!==next)selectCircuit(next);
  const buttons=$('team-grid').querySelectorAll('.team-card');
  buttons.forEach((button,i)=>{
    button.classList.toggle('selected',i===ti);
    button.setAttribute('aria-pressed',String(i===ti));
  });
  $('team-label').textContent=String(ti+1).padStart(2,'0')+' / '+TEAMS.length;
  renderDrivers();
  startRace();
}
function startNewCareer() {
  if(phase!=='menu')return;
  if(career.saved&&!career.saved.complete &&
     !window.confirm('Start a new championship? This overwrites the saved season.'))return;
  career.newSeason(getTeamDriver(teamIndex,driverIndex).number);
  startCareerRound();
}
function resumeCareer() {
  if(phase!=='menu'||!career.resume())return;
  startCareerRound();
}
function buyCareerUpgradeUI(key) {
  if(phase!=='menu')return;
  if(career.buy(key)){career.render();toast('GARAGE UPGRADE · '+key.toUpperCase());}
}

function updateGraphicsButtons(){
 for(const button of document.querySelectorAll('[data-quality]')){
   const selected=button.dataset.quality===selectedQuality;
   button.classList.toggle('selected',selected);
   button.setAttribute('aria-pressed',String(selected));
 }
}
function applyGraphicsQuality(){
 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,
   selectedQuality==='quality'?(mobile?1.4:1.8):1.0));
 renderer.shadowMap.enabled=selectedQuality==='quality'&&!mobile;
 if(trackWorld.userData.detailGroup){
   trackWorld.userData.detailGroup.visible=selectedQuality==='quality';
 }
 updateGraphicsButtons();
}
function bindControls() {
  $('start-btn').addEventListener('click',enterTeamGarage);
  $('quick-race-btn').addEventListener('click',()=>{
    // Quick-session mode comes from Settings: race, practice, time trial, Q+GP.
    weekend=null;
    startRace();
  });
  $('menu-settings-btn').addEventListener('click',openSettings);
  $('garage-settings-btn').addEventListener('click',openSettings);
  $('settings-from-pause').addEventListener('click',openSettings);
  $('settings-close-btn').addEventListener('click',closeSettings);
  $('weekend-start-btn').addEventListener('click',driveWeekendSession);
  $('weekend-return-btn').addEventListener('click',exitWeekendToMenu);
  $('weekend-after-finish-btn').addEventListener('click',showWeekendGarage);
  for(const button of document.querySelectorAll('[data-start-compound]')){
    button.addEventListener('click',()=>{
      if(phase!=='garage')return;
      selectedStartCompound=button.dataset.startCompound;
      updateStartingTyres();
    });
  }
  for(const button of document.querySelectorAll('[data-radio]')){
    button.addEventListener('click',()=>askEngineer(button.dataset.radio));
  }
  $('radio-voice-btn').addEventListener('click',()=>{
    radioVoice=!radioVoice;
    $('radio-voice-btn').textContent=radioVoice?'VOICE ON':'VOICE OFF';
    $('radio-voice-btn').setAttribute('aria-pressed',String(radioVoice));
    if(!radioVoice&&'speechSynthesis' in window)window.speechSynthesis.cancel();
    if(radioVoice)sayEngineer('Team radio enabled. Radio check.','ENGINEER');
  });
  $('radio-mic-btn').addEventListener('click',startRadioMicrophone);
  $('radio-expand-btn').addEventListener('click',()=>{
    const compact=$('race-radio').classList.toggle('compact');
    $('radio-expand-btn').setAttribute('aria-expanded',String(!compact));
    $('radio-expand-btn').textContent=compact?'OPEN':'HIDE';
  });
  $('career-new-btn').addEventListener('click',startNewCareer);
  $('career-continue-btn').addEventListener('click',resumeCareer);
  $('career-next-btn').addEventListener('click',startCareerRound);
  $('career-open-standings-btn').addEventListener('click',()=>{
    if(phase==='menu')$('career-standings-overlay').classList.remove('hidden');
  });
  $('career-close-standings-btn').addEventListener('click',()=>{
    $('career-standings-overlay').classList.add('hidden');
  });
  for(const button of document.querySelectorAll('[data-career-upgrade]')){
    button.addEventListener('click',()=>buyCareerUpgradeUI(button.dataset.careerUpgrade));
  }
  $('resume-btn').addEventListener('click', pauseRace);
  $('again-btn').addEventListener('click',()=>{
    if(weekend){showWeekendGarage();return;}
    if(career.active&&!career.saved?.complete)startCareerRound();
    else{career.leave();startRace();}
  });
  $('restart-from-pause').addEventListener('click', startRace);
  $('garage-from-pause').addEventListener('click',()=>weekend?showWeekendGarage():goToGarage());
  $('garage-btn').addEventListener('click',()=>weekend?showWeekendGarage():goToGarage());
  $('camera-btn').addEventListener('click', changeCamera);
  $('sound-btn').addEventListener('click', toggleSound);
  $('pause-btn').addEventListener('click', pauseRace);
  $('pit-stop-btn').addEventListener('click', requestPitStop);
  $('auto-pit-btn').addEventListener('click',()=>requestAutoPit());
  for(const button of document.querySelectorAll('[data-auto-pit-strategy]')){
    button.addEventListener('click',()=>{
      if(phase!=='menu'&&phase!=='garage')return;
      autoPitStrategy=button.dataset.autoPitStrategy==='on';
      syncAutoPitUI();
    });
  }
  for(const btn of document.querySelectorAll('.compound-btn')) {
    btn.addEventListener('click', () => selectCompound(btn.dataset.compound));
  }
  $('sound-btn').classList.add('active');
  $('pause-btn').disabled = true;
  $('qualifying-next-btn').addEventListener('click',nextQualifyingStep);
  $('gearbox-toggle').addEventListener('click',()=>setGearboxMode(
    selectedGearbox==='automatic'?'manual':'automatic'));
  for(const button of document.querySelectorAll('[data-gearbox]')){
    button.addEventListener('click',()=>setGearboxMode(button.dataset.gearbox));
  }
  for(const button of document.querySelectorAll('[data-drive-mode]')){
    button.addEventListener('click',()=>setDriveMode(button.dataset.driveMode));
  }
  $('drive-toggle').addEventListener('click',()=>setDriveMode(
    selectedDriveMode==='auto'?'manual':'auto'));
  $('gear-up-btn').addEventListener('click',()=>requestGearShift(1));
  $('gear-down-btn').addEventListener('click',()=>requestGearShift(-1));
  for(const button of document.querySelectorAll('[data-grid]')){
    button.addEventListener('click',()=>{
      if(phase!=='menu'&&phase!=='garage')return;
      selectedGridSize=Number(button.dataset.grid);
      for(const peer of document.querySelectorAll('[data-grid]')){
        const selected=Number(peer.dataset.grid)===selectedGridSize;
        peer.classList.toggle('selected',selected);
        peer.setAttribute('aria-pressed',String(selected));
      }
      populateGrid();
    });
  }
  for(const button of document.querySelectorAll('[data-quality]')){
    button.addEventListener('click',()=>{
      if(phase!=='menu'&&phase!=='garage')return;
      selectedQuality=button.dataset.quality;
      applyGraphicsQuality();
    });
  }
  for (const button of document.querySelectorAll('[data-laps]')) {
    button.addEventListener('click', () => {
      if(phase!=='menu'&&phase!=='garage')return;
      selectedRaceLength=button.dataset.laps;
      updateRaceDistanceUI();
    });
  }
  for (const button of document.querySelectorAll('[data-mode]')) {
    button.addEventListener('click', () => {
      if(phase!=='menu'&&phase!=='garage')return;
      selectedMode = button.dataset.mode;
      qualifying=null;qualifyingGridOrder=null;
      for (const peer of document.querySelectorAll('[data-mode]')) {
        const selected = peer.dataset.mode === selectedMode;
        peer.classList.toggle('selected', selected);
        peer.setAttribute('aria-pressed', String(selected));
      }
      populateGrid();
    });
  }
  for(const slider of document.querySelectorAll('.setup-input')){
    slider.addEventListener('input',()=>{
      if(phase!=='menu'&&phase!=='garage')return;
      selectedCarSetup=normalizeSetup({...selectedCarSetup,[slider.dataset.setup]:Number(slider.value)});
      $(slider.dataset.valueId).textContent=String(selectedCarSetup[slider.dataset.setup]);
    });
  }
  for (const button of document.querySelectorAll('[data-handling]')) {
    button.addEventListener('click',()=>{
      if(phase!=='menu'&&phase!=='garage')return;
      selectedHandling=button.dataset.handling;
      for(const peer of document.querySelectorAll('[data-handling]')){
        const on=peer.dataset.handling===selectedHandling;
        peer.classList.toggle('selected',on);
        peer.setAttribute('aria-pressed',String(on));
      }
    });
  }
  for (const button of document.querySelectorAll('[data-difficulty]')) {
    button.addEventListener('click', () => {
      if(phase!=='menu'&&phase!=='garage')return;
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
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space',
      'KeyA','KeyD','KeyW','KeyS'].includes(event.code)&&phase==='racing')
      event.preventDefault();
    const fresh = !keys.has(event.code);
    keys.add(event.code);
    if (!fresh) return;
    if(phase==='racing'&&isHumanDriveOverride(keys,pressed)){
      if(autoPitActive(autoPit)&&pit.status!=='servicing'){
        restoreAfterAutoPit();
        autoPitStrategyTriggered=true;
      }
      if(selectedDriveMode==='auto')setDriveMode('manual');
    }
    if(phase==='racing' && ['KeyA','KeyD'].includes(event.code) &&
       (player?.speed||0)<2 && !keys.has('KeyW')&&!keys.has('ArrowUp'))
      toast('HOLD W TO MOVE · A LEFT · D RIGHT');
    if (event.code === 'KeyP' || event.code === 'Escape') {
      if (phase === 'racing' || phase === 'countdown' || phase === 'paused') pauseRace();
    }
    if (event.code === 'KeyC') changeCamera();
    if (event.code === 'KeyM') toggleSound();
    if (event.code === 'KeyF') toggleAero();
    if (event.code === 'KeyR') resetToTrack();
    if (event.code === 'KeyT') requestPitStop();
    if (event.code === 'KeyQ')requestAutoPit();
    if (event.code === 'KeyV')setDriveMode(
      selectedDriveMode==='auto'?'manual':'auto');
    if (event.code === 'KeyG')setGearboxMode(
      selectedGearbox==='automatic'?'manual':'automatic');
    if (event.code === 'KeyX'||event.code === 'BracketRight')requestGearShift(1);
    if (event.code === 'KeyZ'||event.code === 'BracketLeft')requestGearShift(-1);
    if (['Digit1','Digit2','Digit3','Digit4','Digit5'].includes(event.code)) {
      selectCompound(PIT_COMPOUND_ORDER[Number(event.code.slice(-1))-1]);
    }
    if(event.code==='KeyB'&&phase==='racing')askEngineer('status');
    if(event.code==='Enter'&&phase==='menu'&&$('settings-overlay').classList.contains('hidden'))enterTeamGarage();
    else if(event.code==='Enter'&&phase==='garage'&&$('settings-overlay').classList.contains('hidden'))driveWeekendSession();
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
      if(['left','right','throttle','brake'].includes(action)&&selectedDriveMode==='auto')
        setDriveMode('manual');
      if (action === 'aero') {
        toggleAero();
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
      if (action === 'aero' || action === 'pit') return;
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
    handling: selectedHandling,
    gearboxMode:selectedGearbox,
    ers: keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyE') || pressed.ers,
    aero: aeroRequest,
    overtake: keys.has('KeyO') || pressed.overtake,
    overtakeEligible: overtakeState.available,
    setup:player?.setup||selectedCarSetup,
    wetness:weather.wetness,
    speedCap:raceControl.flag==='safety-car'?34:Infinity
  };
}

function raceTick(dt) {
  const flagEvent=stepRaceControl(raceControl,dt);
  if(flagEvent==='green')toast('GREEN FLAG · SAFETY CAR IN · RACING RESUMED');
  const energyEvent=updateOvertakeStatus(overtakeState,player,rivals,track.length);
  const radioLine=engineerUpdate(radioState,raceTime,{
    player,weather,pit,flag:raceControl.flag,
    lap:raceLap(player.distance,track.length,track.laps),laps:track.laps
  });
  if(radioLine)sayEngineer(radioLine);
  if(energyEvent==='available')toast('OVERTAKE UNLOCKED · HOLD O');
  const input = currentInputs();
  // Short races: one pit stop; long races: repeat once tires wear down.
  if(autoPitStrategy && !autoPitStrategyTriggered &&
     !autoPitActive(autoPit) && selectedDriveMode==='auto' &&
     selectedMode==='race' &&
     shouldPlanStrategyPit({raceLaps:selectedLaps,trackLength:track.length,
       distance:player.distance,tireWear:player.tireWear,stops:pit.stopped})){
    requestAutoPit('strategy');
  }
  if(autoPitActive(autoPit)&&pit.status!=='servicing'&&
     isHumanDriveOverride(keys,pressed)){
    restoreAfterAutoPit();
    autoPitStrategyTriggered=true;
    selectedDriveMode='manual';
    syncDriveModeUI();
    toast('AUTO PIT ABORTED · YOU ARE DRIVING');
  }
  const pitGuide=autoPitActive(autoPit)?
     getAutoPitGuidance(autoPit,player,pit,track.length):null;
  if(pitGuide && pit.status!=='servicing' && autoPitActive(autoPit)){
    lastAutoInput=computeAutoDriveInputs(player,track,[],{
      targetOffset:pitGuide.targetOffset,maxSpeed:pitGuide.targetSpeed,
      skipTraffic:true,pitMode:true,handling:'precision',
      wetness:weather.wetness
    });
    Object.assign(input,lastAutoInput);
    input.handling='precision';
  }else if(selectedDriveMode==='auto'&&pit.status!=='servicing'){
    if(isHumanDriveOverride(keys,pressed)){
      setDriveMode('manual');
    }else{
      lastAutoInput=computeAutoDriveInputs(player,track,rivals,{
        handling:selectedHandling,wetness:weather.wetness,
        safetyCar:raceControl.flag==='safety-car',
         yellowFlag:raceControl.flag==='yellow',pitLane:pit.inLane,
        overtakeEligible:overtakeState.available
      });
      Object.assign(input,lastAutoInput);
    }
  }
  let pitEvent = null;
  const wasInPitLane=pit.inLane;
  const speedBeforePitEntry=player.speed;
  if (pit.status === 'servicing') {
    // Mechanics do the servicing; no car steering/throttle input is applied.
    pitEvent = stepPitStop(pit, player, dt, track.length);
  } else {
    // Both drive modes use the real player physics; only input origin changes.
    stepPlayer(player, input, dt, track);
    pitEvent = stepPitStop(pit, player, dt, track.length,
      pitRequest||(autoPitActive(autoPit)&&autoPit.phase==='box'&&
        canBeginPitStop(pit,player,track.length)));
    pitRequest = false;
  }
  if(selectedMode==='race'&&checkPitEntrySpeed(sporting,{
    entered:!wasInPitLane&&pit.inLane,
    speedMps:speedBeforePitEntry,limitMps:PIT.speedLimit
  })){
    addRacePenalty(raceControl,5,'PIT LANE SPEEDING');
    sayEngineer('Five second penalty for speeding in the pit lane. Serve it at your next stop.','RACE ENGINEER');
    toast('PIT LANE SPEEDING · +5 SECONDS');
  }
  if (pitEvent === 'penalty-served') {
    serveRacePenalty(raceControl,pit.penaltyHoldServed);
    pit.penaltyHoldServed=0;
    sayEngineer('Penalty served. Crew can work on the car now.','RACE ENGINEER');
  }
  if (pitEvent === 'started') {
    pit.penaltyHoldRemaining=raceControl.pendingServiceSeconds||0;
    pit.penaltyHoldServed=0;
    if(pit.penaltyHoldRemaining>0)
      sayEngineer('Stop the car. Penalty hold first. Mechanics must wait.','RACE ENGINEER');
    if(autoPitActive(autoPit))autoPit.phase='service';
    player.overtakeActive=false;
    aeroRequest = false;
    toast('PIT STOP · CREW MOVING · CHANGING FOUR TYRES');
  } else if (pitEvent === 'tires-changed') {
    if(selectedMode==='race')recordCompoundUse(sporting,player.compound);
    playerModel.userData.setCompound(player.compound);
    toast(COMPOUNDS[player.compound].label + ' TYRES FITTED');
  } else if (pitEvent === 'release') {
    toast('GREEN LIGHT · PIT STOP COMPLETE · DRIVE OUT');
  }
  if(autoPitComplete(autoPit,player,pit)){
    restoreAfterAutoPit();
    if(selectedLaps>=20)autoPitStrategyTriggered=false;
    toast('AUTO PIT COMPLETE · BACK ON TRACK');
  }
  const traffic=[player,...rivals];
  for (const ai of rivals) {
    stepAI(ai,dt,track,traffic,{
      grip:weatherGrip(weather,ai.compound),
      safetyCar:raceControl.flag==='safety-car',
       yellowFlag:raceControl.flag==='yellow',
       enablePits: selectedMode==='race'
    });
    if(ai.finished && ai.finishTime===null)ai.finishTime=raceTime+dt;
  }
  // An actual completed overtake under yellow/SC earns a 10-second penalty.
  // A stopped pit car or retired rival is not counted as an illegal pass.
  const flaggedPasses=trackCautionOvertakes(sporting,player,rivals,
    selectedMode==='race'&&raceControl.flag!=='green'&&!pit.inLane);
  if(flaggedPasses.length){
    addRacePenalty(raceControl,10,'OVERTAKE UNDER CAUTION');
    toast('ILLEGAL OVERTAKE UNDER CAUTION · +10 SECONDS');
    sayEngineer('Ten second penalty. You overtook under yellow or safety car.','RACE ENGINEER');
  }
  if (pit.status !== 'servicing' && !pit.inLane &&
      preventOverlaps(player, rivals, track, dt) && raceTime - lastCollisionTime > 1.3) {
    lastCollisionTime = raceTime;
    const incident=reportIncident(raceControl,raceTime,
      player.lastContactRelativeSpeed||0);
    toast(incident==='safety-car'?'SAFETY CAR DEPLOYED':'CONTACT · CAR DAMAGE');
  }
  if (player.justReset && raceTime-lastCollisionTime>1.3) {
    const incident=reportIncident(raceControl,raceTime,
      player.lastImpactSpeed||0);
    toast(incident==='safety-car'?'SAFETY CAR · BARRIER INCIDENT':'BARRIER IMPACT · DAMAGE');
    lastCollisionTime=raceTime;
  }
  if(player.offTrack){
    offTrackDuration+=dt;
    if(offTrackDuration>.7){
      const warning=reportTrackLimits(raceControl,raceTime,offTrackDuration);
      if(warning){
        toast(warning==='five-second-penalty'?'TRACK LIMITS · +5 SECOND PENALTY':
          'TRACK LIMIT WARNING '+raceControl.warnings+'/4');
        offTrackDuration=0;
      }
    }
  }else offTrackDuration=0;
  player.penaltySeconds=raceControl.penaltySeconds;
  if (player.offTrack) $('track-warning').classList.remove('hidden');
  else $('track-warning').classList.add('hidden');

  raceTime += dt;
  const lapsNow = Math.floor(player.distance / track.length);
  if (lapsNow > completedLaps) {
    while (completedLaps < lapsNow && completedLaps < track.laps) {
      const lapTime = raceTime - lapStartTime;
      lapTimes.push(lapTime);
      bestLap = Math.min(bestLap, lapTime);
      if (saveBestLap(track.id, lapTime)) toast('NEW ' + track.name + ' LAP RECORD');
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
  if (player.finished){
    if(player.finishTime===null)player.finishTime=raceTime;
    finishRace();
  }
}

function updateCars(dt) {
  if (playerModel) {
    setModelPosition(playerModel, player.distance, player.offset, player.heading);
    playerModel.userData.update(player.speed, player.steer, dt, player.aeroOpen);
    playerModel.userData.setPitService(pit.status,pit.elapsed);
    if(pit.status==='servicing') {
      const raise=Math.min(1,pit.elapsed/.45);
      const lower=Math.min(1,(PIT.serviceTime-pit.elapsed)/.5);
      playerModel.position.y+=.15*Math.max(0,Math.min(raise,lower));
    }
  }
  for (const ai of rivals) {
    setModelPosition(ai.model, ai.distance, ai.offset);
    ai.model.userData.update(ai.speed,ai.pitPhase&&ai.pitPhase!=='none'?ai.aiSteer||0:
      track.curvatureAt(ai.distance)*20,dt,false);
    if(ai.model.userData.compound!==ai.compound)
      ai.model.userData.setCompound(ai.compound);
    const servicing=ai.pitPhase==='service';
    ai.model.userData.setPitService(servicing?'servicing':'idle',ai.pitServiceElapsed||0);
    if(servicing){
      const elapsed=ai.pitServiceElapsed||0;
      const raise=Math.min(1,elapsed/.45);
      const lower=Math.min(1,(PIT.serviceTime-elapsed)/.5);
      ai.model.position.y+=.15*Math.max(0,Math.min(raise,lower));
    }
  }
}

const mini = $('minimap');
const minimapCtx = mini.getContext('2d');
const preview = $('circuit-preview');
const previewCtx = preview.getContext('2d');
let route = [];
let mapBounds = null;

function mapPoint(position, width, height, padding) {
  const rangeX = Math.max(1, mapBounds.maxX - mapBounds.minX);
  const rangeZ = Math.max(1, mapBounds.maxZ - mapBounds.minZ);
  const scale = Math.min((width - padding * 2) / rangeX, (height - padding * 2) / rangeZ);
  return {
    x: width * 0.5 + (position.x - (mapBounds.minX + mapBounds.maxX) * 0.5) * scale,
    y: height * 0.5 + (position.z - (mapBounds.minZ + mapBounds.maxZ) * 0.5) * scale
  };
}

const toMap = position => mapPoint(position, mini.width, mini.height, 12);
const toPreview = position => mapPoint(position, preview.width, preview.height, 10);

function rebuildMinimap() {
  route = [];
  for (let i = 0; i <= 260; i++) {
    const p = track.sample(track.length * i / 260).position;
    route.push({ x: p.x, z: p.z, d: track.length*i/260 });
  }
  mapBounds = {
    minX: Math.min(...route.map(p => p.x)),
    maxX: Math.max(...route.map(p => p.x)),
    minZ: Math.min(...route.map(p => p.z)),
    maxZ: Math.max(...route.map(p => p.z))
  };
  drawCircuitPreview();
}

function drawCircuitPreview() {
  if (!route.length) return;
  const ctx = previewCtx;
  const backgrounds = {
    woodland: '#142b30', coastal: '#0d3445',
    desert: '#3c2922', alpine: '#182e3b'
  };
  ctx.fillStyle = backgrounds[track.profile.landscape] || '#0c2030';
  ctx.fillRect(0, 0, preview.width, preview.height);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  route.forEach((point, index) => {
    const p = toPreview(point);
    if (index === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.strokeStyle = '#304959';
  ctx.lineWidth = 12;
  ctx.stroke();
  for(let sector=0;sector<3;sector++){
    const start=Math.floor(sector*260/3);
    const end=Math.ceil((sector+1)*260/3);
    ctx.beginPath();
    for(let i=start;i<=end;i++){
      const p=toPreview(route[Math.min(i,route.length-1)]);
      if(i===start)ctx.moveTo(p.x,p.y); else ctx.lineTo(p.x,p.y);
    }
    ctx.strokeStyle=SECTOR_COLORS[sector];ctx.lineWidth=3.8;ctx.stroke();
  }
  for (const fraction of SECTOR_FRACTIONS.slice(1)) {
    const p = toPreview(track.sample(track.length * fraction).position);
    ctx.beginPath();
    ctx.fillStyle = '#64d7f2';
    ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.font='900 7px Inter,sans-serif';
  ctx.fillStyle='#f4f4f4';
  track.turns.forEach(turn=>{
    const p=toPreview(track.sample(turn.distance).position);
    ctx.fillText(String(turn.number),p.x+6,p.y-5);
  });
  // Yellow pit-lane trace is visually distinct from the raceway.
  ctx.beginPath();
  for(let i=0;i<=52;i++){
    const d=PIT.entryStart+(PIT.exitEnd-PIT.entryStart)*i/52;
    const p=toPreview(track.sample(d,pitOffsetAt(d)).position);
    if(i===0)ctx.moveTo(p.x,p.y); else ctx.lineTo(p.x,p.y);
  }
  ctx.strokeStyle='#ffd767';ctx.lineWidth=2;ctx.stroke();
  const start = toPreview(track.sample(0).position);
  ctx.fillStyle = '#fb5067';
  ctx.fillRect(start.x - 4, start.y - 4, 8, 8);
  const pitBox = toPreview(track.sample(PIT.box, PIT.offset).position);
  ctx.fillStyle = '#6bffb3';
  ctx.beginPath();
  ctx.arc(pitBox.x, pitBox.y, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

rebuildMinimap();

function drawMinimap() {
  if (phase === 'menu') return;
  const ctx = minimapCtx;
  const width=mini.width,height=mini.height;
  // Saturated broadcast map with a distinct sector palette, pit trace,
  // numbered turns, separate driver markers and orientation arrow.
  ctx.clearRect(0,0,width,height);
  const background=ctx.createLinearGradient(0,0,width,height);
  background.addColorStop(0,'#0d1b2a');
  background.addColorStop(1,'#19304a');
  ctx.fillStyle=background;
  ctx.fillRect(0,0,width,height);
  ctx.lineJoin='round';ctx.lineCap='round';
  ctx.beginPath();
  route.forEach((point,index)=>{
    const p=toMap(point);
    if(index===0)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);
  });
  ctx.strokeStyle='#a9bdc444';ctx.lineWidth=15;ctx.stroke();
  ctx.strokeStyle='#273a4d';ctx.lineWidth=11;ctx.stroke();
  for(let sector=0;sector<3;sector++){
    ctx.beginPath();
    const start=Math.floor(sector*260/3);
    const end=Math.ceil((sector+1)*260/3);
    for(let i=start;i<=end;i++){
      const p=toMap(route[Math.min(i,route.length-1)]);
      if(i===start)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);
    }
    ctx.strokeStyle=SECTOR_COLORS[sector];
    ctx.lineWidth=5;ctx.stroke();
  }
  // Colored sector heads identify the track in all four layouts.
  for(const [index,fraction] of SECTOR_FRACTIONS.entries()){
    const p=toMap(track.sample(track.length*fraction).position);
    ctx.fillStyle=SECTOR_COLORS[index];
    ctx.beginPath();ctx.arc(p.x,p.y,4,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#ebf1f7';
    ctx.font='900 9px Inter,sans-serif';ctx.textAlign='center';
    ctx.fillText('S'+(index+1),p.x,p.y-10);
  }
  // Corner labels are generated from actual spline curvature, not invented names.
  for(const turn of track.turns){
    const p=toMap(track.sample(turn.distance).position);
    ctx.fillStyle='#fff2d2';ctx.font='800 9px Inter,sans-serif';ctx.textAlign='left';
    ctx.fillText(String(turn.number),p.x+6,p.y-5);
  }
  ctx.beginPath();
  for(let i=0;i<=70;i++){
    const d=PIT.entryStart+(PIT.exitEnd-PIT.entryStart)*i/70;
    const p=toMap(track.sample(d,pitOffsetAt(d)).position);
    if(i===0)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);
  }
  ctx.strokeStyle='#ffc867';ctx.lineWidth=3;ctx.stroke();
  const box=toMap(track.sample(PIT.box,PIT.offset).position);
  ctx.fillStyle='#71ffc7';ctx.fillRect(box.x-3,box.y-3,6,6);
  for (const ai of rivals) {
    const p=toMap(track.sample(ai.distance,ai.offset).position);
    ctx.fillStyle='#071521';ctx.beginPath();ctx.arc(p.x,p.y,5.2,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=ai.team.color;ctx.beginPath();ctx.arc(p.x,p.y,3.5,0,Math.PI*2);ctx.fill();
  }
  if(player){
    const frame=track.sample(player.distance,player.offset);
    const p=toMap(frame.position);
    const angle=Math.atan2(frame.tangent.z,frame.tangent.x)+player.heading;
    ctx.save();ctx.translate(p.x,p.y);ctx.rotate(angle);
    ctx.fillStyle='#fdfdfd';ctx.strokeStyle='#f1435b';ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(9,0);ctx.lineTo(-7,-5.4);ctx.lineTo(-5,0);
    ctx.lineTo(-7,5.4);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
  }
  ctx.fillStyle='#bed1e0';
  ctx.font='700 10px Inter,sans-serif';ctx.textAlign='left';
  ctx.fillText('S'+(sectorIndex(player?.distance||0,track.length)+1)+' / 3',10,height-8);
  ctx.textAlign='right';ctx.fillText(Math.round(track.length)+' m',width-10,height-8);
}

function updateHUD() {
  if (!player) return;
  const standings = getStandings(player, rivals);
  const rank = standings.findIndex(d => d.isPlayer) + 1;
  $('position').innerHTML = selectedMode==='qualifying'
    ? 'Q'+(qualifying?.stage+1)+' <span>/ 3</span>'
    : rank + ' <span>/ ' + (rivals.length+1) + '</span>';
  $('lap').innerHTML = raceLap(player.distance, track.length, track.laps) + ' <span>/ ' + track.laps + '</span>';
  $('race-time').textContent = formatTime(raceTime);
  $('best-lap').textContent = formatTime(bestLap);
  const speed = kmh(player.speed);
  $('speed').textContent = String(speed).padStart(3, '0');
  $('gear').textContent=String(player.gear||1);
  $('gearbox-toggle').textContent=selectedGearbox==='manual'?'MANUAL':'AUTO';
  $('telemetry-grip').textContent = Math.round((player.grip||0)*100)+'%';
  $('telemetry-tire-temp').textContent = Math.round(player.tireTemp||0)+'°C';
  $('telemetry-g').textContent = (player.lateralG||0).toFixed(1)+'G';
  $('telemetry-slip').textContent = (player.slip||0) > .4 ? 'SLIP' : 'GRIP';
  $('telemetry-slip').classList.toggle('warning',(player.slip||0)>.4);
  $('damage-status').textContent=Math.round(player.damage||0)+'% DAMAGE';
  $('damage-status').classList.toggle('warning',player.damage>25);
  $('handling-status').textContent=player.lockup?'FRONT LOCKUP':
    player.understeer>.5?'UNDERSTEER':player.oversteer>.5?'OVERSTEER':'GRIP OK';
  $('handling-status').classList.toggle('warning',
    player.lockup||player.understeer>.5||player.oversteer>.5);
  $('race-flag').textContent=raceControl.flag==='safety-car'?'SAFETY CAR':
    raceControl.flag.toUpperCase()+' FLAG';
  $('race-flag').dataset.flag=raceControl.flag;
  $('race-penalty').textContent='+'+raceControl.penaltySeconds+'s';
  $('race-warnings').textContent=String(raceControl.warnings);
  $('rule-status').textContent=raceControl.pendingServiceSeconds>0?
    ' · SERVE '+raceControl.pendingServiceSeconds.toFixed(1)+'s AT NEXT PIT':
    selectedMode==='race'&&!checkDryTyreRule(sporting).ok?
      ' · CHANGE DRY COMPOUND BEFORE FINISH':' · STEWARDS OK';
  $('rev-fill').style.width=Math.min(100,(player.engineRpm||3500)/14700*100)+'%';
  $('battery-fill').style.width = player.ers.toFixed(0) + '%';
  $('ers-pct').textContent = Math.round(player.ers) + '%';
  $('overtake-indicator').textContent = player.overtakeActive ? 'DEPLOYING' :
    overtakeState.available ? 'READY · O' : 'LOCKED';
  $('overtake-indicator').classList.toggle('on',overtakeState.available);
  const available = Math.abs(track.curvatureAt(player.distance)) < 0.0042 && player.speed >= 32 && !player.offTrack && !pit.inLane;
  const indicator = $('aero-indicator');
  indicator.textContent = player.aeroOpen ? 'STRAIGHT' : available ? 'ARM · F' : 'CORNER';
  indicator.classList.toggle('on', player.aeroOpen);
  $('surface-status').textContent = pit.inLane ? 'PIT · 80' : player.offTrack ? 'GRAVEL' : 'TRACK';
  $('surface-status').style.color = pit.inLane ? '#ffe172' : player.offTrack ? '#ffd34d' : '#b1c0ce';
  const steering = selectedDriveMode==='auto'?player.steer:currentInputs().steer;
  $('steering-indicator').textContent = steering < 0 ? '← LEFT' : steering > 0 ? 'RIGHT →' : 'STRAIGHT';
  $('steering-indicator').dataset.direction = steering < 0 ? 'left' : steering > 0 ? 'right' : 'straight';
  // Driving advisor uses curvature and grip but never changes controls.
  const turn=nextTurnInfo(player.distance,track.length,track.turns);
  const approach=turn&&turn.distanceAhead<260;
  const targetSpeed=approach?suggestedCornerSpeed(turn.curvature,player.grip):null;
  const currentSpeed=kmh(player.speed);
  const brakingDistance=targetSpeed === null ? 0 :
    Math.max(0,(player.speed*player.speed-Math.pow(targetSpeed/3.6,2))/(2*19))+20;
  const needsBrake=approach && currentSpeed>targetSpeed+12 &&
    turn.distanceAhead < brakingDistance;
  const info=pit.inLane?'PIT LIMIT · 80 KM/H':
    approach?(needsBrake?'BRAKE · ':'')+'T'+turn.number+' '+turn.direction.toUpperCase()+
      ' · '+Math.round(turn.distanceAhead)+'m · '+targetSpeed+' KM/H':
    'STRAIGHT · PUSH';
  $('corner-advisor').textContent=info;
  $('corner-advisor').classList.toggle('corner',approach||pit.inLane);
  $('corner-advisor').classList.toggle('brake',needsBrake);

  const list = $('leader-list');
  list.replaceChildren();
  for (const [index, driver] of standings.entries()) {
    const row = document.createElement('div');
    row.className = 'driver-row' + (driver.isPlayer ? ' player' : '');
    const gap = index === 0 ? 'LEAD' :
      '+' + Math.max(0, (standings[0].distance - driver.distance) / Math.max(1, standings[0].speed)).toFixed(1);
    const pitVisible=driver.isPlayer?(pit.status==='servicing'||pit.inLane):
      (driver.pitPhase&&driver.pitPhase!=='none');
    const tyreInfo=(COMPOUNDS[driver.compound]?.label||'MEDIUM').slice(0,3)+
      ' '+Math.round(driver.tireWear||0)+'%';
    row.innerHTML = '<span class="driver-rank">' + (index + 1) + '</span>' +
      '<span class="driver-bar" style="background:' + driver.team.color + '"></span>' +
      '<span class="driver-name">' + driver.name + '</span>' +
      '<span class="driver-tyres">'+(pitVisible?'PIT · ':'')+tyreInfo+'</span>' +
      '<span class="driver-gap">' + gap + '</span>';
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
  const readyText = autoPitActive(autoPit)&&pit.status!=='servicing'
    ? 'AUTO PIT · '+autoPit.phase.toUpperCase()
    : active
    ? pit.status === 'servicing' ? 'CREW WORKING' : 'RELEASED'
    : allowed ? 'BOX NOW · PRESS T'
    : pit.inLane ? 'PIT LANE · 80 KM/H'
    : (d >= PIT.entryStart - 100 && d < PIT.entryStart ? 'PIT ENTRY AHEAD' : 'ON TRACK');
  $('pit-status').textContent = pit.penaltyHoldRemaining>0?
    'PENALTY HOLD · NO CREW':readyText;
  $('pit-status').classList.toggle('ready', allowed || pit.status === 'release');
  $('pit-current').textContent = COMPOUNDS[player.compound]?.label || 'MEDIUM';
  $('pit-wear').textContent = Math.floor(player.tireWear) + '%';
  $('pit-stops').textContent = String(pit.stopped);
  $('pit-time').textContent = pit.penaltyHoldRemaining>0?
    'HOLD '+pit.penaltyHoldRemaining.toFixed(1)+'s':
    active ? pit.elapsed.toFixed(2) + 's' :
    pit.lastStopTime !== null ? pit.lastStopTime.toFixed(2) + 's' : '—';
  $('pit-progress-fill').style.width = active ? (pit.elapsed/PIT.serviceTime*100).toFixed(1) + '%' : '0%';
  $('pit-stop-btn').disabled = !allowed;
  $('pit-stop-btn').textContent = allowed ? 'CHANGE TIRES · T' : pit.status === 'servicing'
    ? 'CREW CHANGING TIRES' : pit.status === 'release' ? 'GO GO GO' : 'PIT BOX · T';
  const instruction = autoPitActive(autoPit) && pit.status!=='servicing'
    ? 'AUTO PIT · '+autoPit.phase.toUpperCase()+' · AI CONTROLS ENTRY AND EXIT'
    : pit.status === 'servicing'
    ? pit.elapsed < PIT.changeAt ? 'WHEEL GUNS · REMOVING OLD TYRES' : 'NEW TYRES FITTED · CLEARING CREW'
    : pit.status === 'release' ? 'GREEN LIGHT · W TO EXIT MANUALLY'
    : allowed ? 'STOP MARK REACHED · PRESS T'
    : pit.inLane ? 'SLOW TO 80 KM/H · PARK AT WHITE PIT BOX'
    : 'PIT ENTRY BEFORE START/FINISH · STEER TO GARAGE SIDE';
  $('pit-instruction').textContent = instruction;
  syncAutoPitUI();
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
      $('start-lights').classList.add('hidden');
      toast(selectedMode==='qualifying'?'QUALIFYING · SET YOUR FLYING LAP':
        selectedDriveMode==='auto'?'AUTO DRIVE ON · PRESS A/D OR W TO TAKE OVER':
        'MANUAL DRIVE · HOLD W + A/D TO STEER');
      $('countdown').textContent = 'GO!';
      $('countdown').classList.add('go');
      setTimeout(() => $('countdown').classList.add('hidden'), 770);
    } else {
      $('countdown').textContent=selectedMode==='race'?
        Math.ceil(countdownRemaining)+' RED LIGHTS':String(Math.ceil(countdownRemaining));
      if(selectedMode==='race'){
        const lit=5-Math.ceil(countdownRemaining)+1;
        for(const [i,lamp] of [...$('start-lights').children].entries())lamp.classList.toggle('lit',i<lit);
      }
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
    trackWorld.userData.animate?.(tick);
    let leaderDistance=player?.distance||0;
    for(const ai of rivals)leaderDistance=Math.max(leaderDistance,ai.distance);
    safetyCar.update(dt,raceControl.flag,leaderDistance,tick);
    // The shared animated crew serves the player's car first and the next
    // rival in the garage second; each rival also animates its own wheels.
    const servicingRival=rivals.find(ai=>ai.pitPhase==='service');
    const playerCrew=pit.status==='servicing'||pit.status==='release';
    pitCrew.setTeam(playerCrew||!servicingRival?TEAMS[teamIndex]:servicingRival.team);
    pitCrew.update(playerCrew||!servicingRival?pit:{
      status:'servicing',elapsed:servicingRival.pitServiceElapsed||0,
      selectedCompound:servicingRival.nextCompound||'medium'
    },tick);
    updateCamera(dt, tick);
  }
  engine.update(player?.speed || 0,
    selectedDriveMode==='auto' ? !!player?.throttleLevel : currentInputs().throttle,
    player?.engineRpm||0);
  hudAccumulator += dt;
  if (hudAccumulator >= 0.1) {
    hudAccumulator = 0;
    if(['racing','countdown','paused','finished'].includes(phase))updateHUD();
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
    seedSteeringTest(){
      if(phase!=='racing'||!player)return false;
      let least=Infinity,straight=track.length*.15;
      for(let i=20;i<195;i++){
        const d=track.length*i/200,c=Math.abs(track.curvatureAt(d));
        if(c<least){least=c;straight=d;}
      }
      player.distance=straight;
      player.offset=0;
      player.heading=0;
      player.steer=0;
      player.yawRate=0;
      player.speed=32;
      player.damage=0;
      player.suspensionDamage=0;
      player.contactCooldown=0;
      player.offTrack=false;
      return true;
    },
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
    finishCurrentSession(){
      if(phase!=='racing'||pit.status==='servicing')return false;
      raceTime=Math.max(raceTime,track.length/65);
      player.distance=track.length*track.laps+.02;
      player.finished=true;
      return true;
    },
    flagIncident(){
      if(phase!=='racing')return null;
      return reportIncident(raceControl,raceTime,16);
    },
    details(){return {
      phase,mode:selectedMode,selectedGridSize,rivalCount:rivals.length,
       weekendSession:weekend?.selected??null,weekendStatus:weekend?.status??null,
       startingCompound:selectedStartCompound,ruleCompounds:sporting.usedCompounds,
       pendingPenalty:raceControl.pendingServiceSeconds,disqualified:player?.disqualified||false,
      selectedRaceLength,selectedLaps,raceLaps:track.laps,
      completedLaps,lapTimes:lapTimes.length,
      gearboxMode:selectedGearbox,gear:player?.gear,engineRpm:player?.engineRpm,revLimiter:player?.revLimiter,
      driveMode:selectedDriveMode,autoDriveInput:lastAutoInput,
      autoPitPhase:autoPit.phase,autoPitEntry:autoPit.entryDistance,autoPitStrategy,
      playerDistance:player?.distance,playerOffset:player?.offset,
      playerHeading:player?.heading,playerSteer:player?.steer,playerSpeed:player?.speed,
      weather:weather.wetness,weatherMode:weather.mode,
      selectedSetup:selectedCarSetup,carSetup:player.setup,
      damage:player.damage,flag:raceControl.flag,safetyCarVisible:safetyCar.group.visible,
      rainVisible:!!scene.getObjectByName('Animated 3D rain')?.visible,
      qualifyingStage:qualifying?.stage,qualifyingComplete:qualifying?.complete,
      careerRound:career.saved?.round??null,careerActive:career.active,
      careerCredits:career.saved?.credits??null,
      status:pit.status,compound:player.compound,
      displayCompound:playerModel.userData.compound,
      wear:player.tireWear,stops:pit.stopped,
      crewCount:pitCrew.group.children.length,
      graphics:selectedQuality,detailsVisible:trackWorld.userData.detailGroup?.visible
    }; }
  };
}
createTeamCards();
createCircuitCards();
bindControls();
career.render();
applyGraphicsQuality();
setGameplayHUD(false);
if(mobile){
 $('race-radio').classList.add('compact');
 $('radio-expand-btn').setAttribute('aria-expanded','false');
 $('radio-expand-btn').textContent='OPEN';
}
camera.position.set(-12, 8, 14);
requestAnimationFrame(animate);
