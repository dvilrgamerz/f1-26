import test from 'node:test';import assert from 'node:assert/strict';
import {createChampionship,recordChampionshipRound,championshipStandings,buyCareerUpgrade,saveChampionship,loadChampionship,POINTS} from '../src/championship.js';
import {TEAMS} from '../src/teams.js';
const numbers=TEAMS.flatMap(t=>t.drivers.map(d=>d.number));
test('career records all four rounds exactly once with driver and constructors points',()=>{
 const c=createChampionship(44);
 assert.equal(c.round,0);assert.equal(c.rounds.length,4);
 for(const r of c.rounds){
  assert.equal(recordChampionshipRound(c,r.id,numbers),true);
  assert.equal(recordChampionshipRound(c,r.id,numbers),false);
 }
 assert.equal(c.complete,true);
 assert.equal(c.results.length,4);
 const standings=championshipStandings(c);
 assert.equal(standings.drivers[0].points,POINTS[0]*4);
 assert.equal(standings.teams.reduce((s,t)=>s+t.points,0),4*POINTS.reduce((a,b)=>a+b,0));
});
test('career saves safely and upgrades cannot overspend',()=>{
 const mem=new Map();
 const storage={setItem:(k,v)=>mem.set(k,v),getItem:k=>mem.get(k)};
 const c=createChampionship(44);c.credits=220;
 assert.equal(buyCareerUpgrade(c,'engine'),true);
 assert.equal(buyCareerUpgrade(c,'engine'),false);
 assert.equal(buyCareerUpgrade(c,'invalid'),false);
 assert.equal(saveChampionship(c,storage),true);
 assert.equal(loadChampionship(storage).upgrades.engine,1);
 assert.equal(loadChampionship({getItem:()=>'{broken'}),null);
});

test('career save requires working storage and rejects corrupted round data',()=>{
 const c=createChampionship(44);
 assert.equal(saveChampionship(c,null),false);
 assert.equal(loadChampionship({getItem:()=>JSON.stringify({...c,round:1,results:[]})}),null);
 assert.equal(loadChampionship({getItem:()=>JSON.stringify({...c,credits:-10})}),null);
});

test('game boot remains safe even when accessing localStorage throws SecurityError',()=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 Object.defineProperty(globalThis,'localStorage',{
   configurable:true,get(){throw new Error('SecurityError: storage blocked')}
 });
 try{
   assert.equal(loadChampionship(),null);
   assert.equal(saveChampionship(createChampionship(44)),false);
 }finally{
   if(previous)Object.defineProperty(globalThis,'localStorage',previous);
   else delete globalThis.localStorage;
 }
});
