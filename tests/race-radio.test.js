import test from 'node:test';
import assert from 'node:assert/strict';
import {createRadioState,radioAnswer,engineerUpdate} from '../src/race-radio.js';
test('engineer responds to tire, weather, pit and energy requests',()=>{
 const context={player:{tireWear:75,ers:42},weather:{wetness:.65},lap:3,laps:20};
 assert.match(radioAnswer('tyres',context),/fresh tyres/);
 assert.match(radioAnswer('what is the weather?',context),/65 percent/);
 assert.match(radioAnswer('box box',context),/Box this lap/);
 assert.match(radioAnswer('engine',context),/42 percent/);
});
test('radio warnings are rate-limited and not repeated every simulation tick',()=>{
 const s=createRadioState(),context={flag:'safety-car',player:{tireWear:5}};
 assert.match(engineerUpdate(s,5,context),/Safety car/);
 assert.equal(engineerUpdate(s,6,context),null);
 assert.equal(engineerUpdate(s,17,context),null);
 assert.equal(s.messages.length,1);
});
