import {CIRCUITS} from './circuits.js';
import {TEAMS} from './teams.js';
export const POINTS=Object.freeze([25,18,15,12,10,8,6,4,2,1]);
export const CAREER_KEY='f1-26-career-v1';
export const CAREER_UPGRADES=Object.freeze({aero:90,engine:120,handling:90,reliability:70});
const driverIndex=()=>TEAMS.flatMap(team=>team.drivers.map(driver=>({...driver,teamId:team.id})));
export function createChampionship(playerNumber){
 const selected=driverIndex().find(x=>x.number===playerNumber);
 if(!selected)throw new Error('Unknown championship driver');
 return {version:1,playerNumber,round:0,credits:0,upgrades:{aero:0,engine:0,handling:0,reliability:0},
  rounds:CIRCUITS.map(c=>({id:c.id,name:c.name})),results:[],complete:false};
}
export function recordChampionshipRound(state,circuitId,finishOrder){
 if(state.complete)return false;
 if(state.rounds[state.round]?.id!==circuitId)return false;
 const valid=new Set(driverIndex().map(d=>d.number));
 if(!Array.isArray(finishOrder)||finishOrder.length!==22||
    new Set(finishOrder).size!==22||!finishOrder.every(n=>valid.has(n)))return false;
 const winner=finishOrder[0];
 const position=finishOrder.indexOf(state.playerNumber)+1;
 state.results.push({circuitId,order:[...finishOrder],playerPosition:position,winner});
 state.round++;
 state.credits+= Math.max(12,65-position*2);
 state.complete=state.round>=state.rounds.length;
 return true;
}
export function championshipStandings(state){
 const data=driverIndex().map(driver=>({...driver,points:0,wins:0}));
 const byNumber=new Map(data.map(row=>[row.number,row]));
 for(const event of state.results){
  event.order.forEach((number,index)=>{
   const row=byNumber.get(number);
   if(!row)return;
   row.points+=POINTS[index]||0;
   if(index===0)row.wins++;
  });
 }
 const drivers=data.sort((a,b)=>b.points-a.points||b.wins-a.wins||a.number-b.number);
 const teams=TEAMS.map(team=>({id:team.id,name:team.name,
  points:drivers.filter(d=>d.teamId===team.id).reduce((s,d)=>s+d.points,0)}))
  .sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name));
 return {drivers,teams};
}
export function buyCareerUpgrade(state,key){
 if(!Object.hasOwn(CAREER_UPGRADES,key))return false;
 const level=state.upgrades[key]||0;
 const price=CAREER_UPGRADES[key]*(level+1);
 if(level>=3||state.credits<price)return false;
 state.credits-=price;state.upgrades[key]=level+1;
 return true;
}
// Access localStorage INSIDE the try block: browsers/embedded previews can throw
// SecurityError from the property getter itself when storage is restricted.
// A rejected storage permission must never stop the entire game from booting.
export function saveChampionship(state,storage){
 try{
  const target=storage===undefined?globalThis.localStorage:storage;
  if(!target||typeof target.setItem!=='function')return false;
  target.setItem(CAREER_KEY,JSON.stringify(state));
  return true;
 }catch{return false;}
}
export function loadChampionship(storage){
 try{
  const target=storage===undefined?globalThis.localStorage:storage;
  const parsed=JSON.parse(target?.getItem(CAREER_KEY)||'null');
  if(!parsed||parsed.version!==1||!driverIndex().some(d=>d.number===parsed.playerNumber)||
    !Array.isArray(parsed.results)||!Array.isArray(parsed.rounds)||
    parsed.rounds.length!==CIRCUITS.length||!Number.isInteger(parsed.round)||
    parsed.round<0||parsed.round>parsed.rounds.length||
    parsed.results.length!==parsed.round ||
    !Number.isInteger(parsed.credits)||parsed.credits<0 ||
    !parsed.upgrades || typeof parsed.upgrades!=='object' ||
    !Object.keys(CAREER_UPGRADES).every(k=>Number.isInteger(parsed.upgrades[k])&&
      parsed.upgrades[k]>=0&&parsed.upgrades[k]<=3) ||
    !parsed.rounds.every((r,i)=>r.id===CIRCUITS[i].id) ||
    !parsed.results.every((r,i)=>r.circuitId===CIRCUITS[i].id &&
      Array.isArray(r.order)&&r.order.length===22&&
      new Set(r.order).size===22))return null;
  // Avoid unexpected mutation of embedded metadata when resuming.
  return parsed;
 }catch{return null;}
}
