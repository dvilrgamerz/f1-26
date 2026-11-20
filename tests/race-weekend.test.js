import test from 'node:test';
import assert from 'node:assert/strict';
import {WEEKEND_SESSIONS,createRaceWeekend,selectWeekendSession,
 recordWeekendResult,getWeekendSession} from '../src/race-weekend.js';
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
test('weekend still provides five selectable sessions without weather forecasts',()=>{
 const weekend=createRaceWeekend({seed:900});
 assert.equal(WEEKEND_SESSIONS.length,5);
 assert.equal(getWeekendSession(weekend).id,'fp1');
 assert.equal(selectWeekendSession(weekend,'race'),true);
 assert.equal(getWeekendSession(weekend).id,'race');
});
