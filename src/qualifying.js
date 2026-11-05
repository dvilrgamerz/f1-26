import {TEAMS} from './teams.js';
/** One manual flying-lap attempt per stage, with deterministic simulated AI laps.
 *  Real 2026 22-driver cut: Q1 22->16, Q2 16->10, then Q3 decides top ten.
 */
export const QUALIFYING_STAGES=['Q1','Q2','Q3'];
export function allEntries(){
 return TEAMS.flatMap(team=>team.drivers.map(driver=>({number:driver.number,teamId:team.id,code:driver.code,performance:team.performance})));
}
function simulatedTime(entry,stage,circuitLength,seed=1){
 const baseline=circuitLength/44;
 const teamBenefit=(entry.performance-3)*.95;
 const jitter=Math.sin(entry.number*17.17+stage*2.31+seed*.37)*1.28;
 return Math.max(15,baseline-teamBenefit+jitter-stage*.58);
}
export function createQualifying(playerNumber,circuitLength,seed=1){
 const entries=allEntries();
 if(!entries.some(x=>x.number===playerNumber))throw new Error('Unknown player number');
 return {stage:0,playerNumber,trackLength:circuitLength,seed,
  active:entries,eliminated:[],results:[],complete:false,grid:[]};
}
export function completeQualifyingStage(state,playerLapTime){
 if(state.complete)throw new Error('Qualifying already complete');
 const stage=state.stage;
 const times=state.active.map(entry=>({
  ...entry,
  time:entry.number===state.playerNumber
    ? (Number.isFinite(playerLapTime)&&playerLapTime>0?playerLapTime:Infinity)
    : simulatedTime(entry,stage,state.trackLength,state.seed)
 })).sort((a,b)=>a.time-b.time||a.number-b.number);
 const survivors=stage===0?16:stage===1?10:times.length;
 const qualified=times.slice(0,survivors);
 const knockout=stage<2?times.slice(survivors):[];
 state.results.push({stage:QUALIFYING_STAGES[stage],times,knockout});
 state.eliminated.unshift(...knockout);
 state.active=qualified;
 state.stage++;
 const knockedOut=knockout.some(x=>x.number===state.playerNumber);
 if(stage===2||knockedOut){
   // Simulate remaining rounds without player if eliminated.
   while(state.stage<3){
     const nextTimes=state.active.map(entry=>({...entry,
       time:simulatedTime(entry,state.stage,state.trackLength,state.seed)}))
       .sort((a,b)=>a.time-b.time||a.number-b.number);
     const keep=state.stage===1?10:nextTimes.length;
     const out=nextTimes.slice(keep);
     state.results.push({stage:QUALIFYING_STAGES[state.stage],times:nextTimes,knockout:out});
     state.eliminated.unshift(...out);
     state.active=nextTimes.slice(0,keep);
     state.stage++;
   }
   state.grid=[...state.active,...state.eliminated].map(entry=>entry.number);
   state.complete=true;
 }
 return {stage:QUALIFYING_STAGES[stage],knockedOut,complete:state.complete,
   position:times.findIndex(e=>e.number===state.playerNumber)+1,
   allowedToAdvance:!knockedOut&&!state.complete};
}
export function startingOrder(state){return [...state.grid];}
