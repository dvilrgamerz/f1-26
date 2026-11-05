/**
 * Original single-event Grand Prix weekend flow.
 * Practice is playable as short runs; this is not a 60-minute FIA simulator.
 * Qualifying uses the existing Q1/Q2/Q3 elimination engine.
 */
import {createWeather} from './weather.js';
export const WEEKEND_SESSIONS=Object.freeze([
 {id:'fp1',title:'PRACTICE 1',short:'FP1',subtitle:'Friday · Learn the circuit',kind:'practice'},
 {id:'fp2',title:'PRACTICE 2',short:'FP2',subtitle:'Friday · Test race pace',kind:'practice'},
 {id:'fp3',title:'PRACTICE 3',short:'FP3',subtitle:'Saturday · Final setup',kind:'practice'},
 {id:'qualifying',title:'QUALIFYING',short:'Q1–Q3',subtitle:'Saturday · Set the grid',kind:'qualifying'},
 {id:'race',title:'GRAND PRIX',short:'RACE',subtitle:'Sunday · Points and podium',kind:'race'}
]);
const validSession=id=>WEEKEND_SESSIONS.some(s=>s.id===id);
const finite=n=>Number.isFinite(n)?n:0;
export function createRaceWeekend({circuitId='apex',driverNumber=0,teamName='TEAM',seed=1}={}){
 return {circuitId,driverNumber,teamName,
  seed:Math.abs(Math.floor(finite(seed)))+1,
  selected:'fp1',status:Object.fromEntries(WEEKEND_SESSIONS.map(s=>[s.id,'ready'])),
  results:{},complete:false};
}
export function selectWeekendSession(weekend,id){
 if(!weekend||!validSession(id)||weekend.complete)return false;
 weekend.selected=id;return true;
}
export function recordWeekendResult(weekend,id,result={}){
 if(!weekend||!validSession(id)||weekend.complete)return false;
 weekend.results[id]={...result};
 weekend.status[id]='complete';
 if(id==='race')weekend.complete=true;
 const next=WEEKEND_SESSIONS.find(s=>weekend.status[s.id]!=='complete');
 if(next)weekend.selected=next.id;
 return true;
}
export function getWeekendSession(weekend){
 return WEEKEND_SESSIONS.find(s=>s.id===weekend?.selected)||WEEKEND_SESSIONS[0];
}
export function weatherSeedForSession(weekend,id){
 const index=WEEKEND_SESSIONS.findIndex(s=>s.id===id);
 return ((weekend?.seed||1)*37+(index+1)*173)%997+1;
}
export function sessionForecast(weekend,id){
 const initial=createWeather('dynamic',weatherSeedForSession(weekend,id)).wetness;
 if(initial>.5)return 'RAIN LIKELY';
 if(initial>.18)return 'CHANGEABLE';
 return 'MOSTLY DRY';
}
