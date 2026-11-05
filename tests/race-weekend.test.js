import test from 'node:test';
import assert from 'node:assert/strict';
import {WEEKEND_SESSIONS,createRaceWeekend,selectWeekendSession,
 recordWeekendResult,getWeekendSession,weatherSeedForSession,sessionForecast} from '../src/race-weekend.js';
test('standard F1 weekend has three practices, qualifying and race',()=>{
 assert.deepEqual(WEEKEND_SESSIONS.map(s=>s.id),
 ['fp1','fp2','fp3','qualifying','race']);
 const weekend=createRaceWeekend({circuitId:'apex',driverNumber:44,seed:19});
 assert.equal(weekend.selected,'fp1');
 assert.equal(weekend.complete,false);
 assert.equal(getWeekendSession(weekend).kind,'practice');
});
test('driver may select any practice, qualifying or race from their team garage',()=>{
 const w=createRaceWeekend({seed:4});
 assert.equal(selectWeekendSession(w,'fp3'),true);
 assert.equal(recordWeekendResult(w,'fp3',{best:29.8}),true);
 assert.equal(w.results.fp3.best,29.8);
 assert.equal(w.status.fp3,'complete');
 assert.equal(selectWeekendSession(w,'qualifying'),true);
 assert.equal(recordWeekendResult(w,'qualifying',{gridPosition:8}),true);
 assert.equal(selectWeekendSession(w,'race'),true);
 assert.equal(recordWeekendResult(w,'race',{position:2}),true);
 assert.equal(w.complete,true);
 assert.equal(selectWeekendSession(w,'fp1'),false);
});
test('weekend forecasts use stable but session-distinct seeds',()=>{
 const w=createRaceWeekend({seed:900});
 assert.equal(weatherSeedForSession(w,'fp1'),weatherSeedForSession(w,'fp1'));
 assert.notEqual(weatherSeedForSession(w,'fp1'),weatherSeedForSession(w,'fp2'));
 assert.match(sessionForecast(w,'fp3'),/DRY|RAIN|CHANGEABLE/);
});
