import test from 'node:test';
import assert from 'node:assert/strict';
import {TEAMS,DRIVER_COUNT,getTeamDriver,raceGridOpponents} from '../src/teams.js';

test('2026 roster contains all 11 teams and 22 regular drivers',()=>{
  assert.equal(TEAMS.length,11);
  assert.equal(DRIVER_COUNT,22);
  assert.equal(new Set(TEAMS.map(x=>x.id)).size,11);
  assert.ok(TEAMS.every(x=>x.drivers.length===2));
  assert.ok(TEAMS.some(x=>x.id==='audi'));
  assert.ok(TEAMS.some(x=>x.id==='cadillac'));
});
test('driver numbers and codes are unique and Ferrari includes Hamilton',()=>{
 const drivers=TEAMS.flatMap(x=>x.drivers);
 assert.equal(new Set(drivers.map(x=>x.number)).size,22);
 assert.equal(new Set(drivers.map(x=>x.code)).size,22);
 assert.ok(drivers.every(x=>Number.isInteger(x.number) && x.number>=1 && x.number<=99));
 assert.equal(TEAMS.find(x=>x.id==='ferrari').drivers[1].name,'Lewis Hamilton');
 assert.equal(getTeamDriver(0,1).number,44);
 assert.equal(getTeamDriver(0,99).number,16);
 assert.equal(getTeamDriver(-1,0),null);
});

test('full grid includes 21 opponents and light grid includes ten',()=>{
 const compact=raceGridOpponents(0,1,11),full=raceGridOpponents(0,1,22);
 assert.equal(compact.length,10);
 assert.equal(full.length,21);
 assert.equal(new Set(full.map(x=>x.driver.number)).size,21);
 assert.ok(full.some(x=>x.driver.name==='Charles Leclerc'));
 assert.ok(full.every(x=>x.driver.number!==44));
 assert.equal(raceGridOpponents(-1,0,22).length,0);
});
