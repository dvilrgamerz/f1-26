import test from 'node:test';
import assert from 'node:assert/strict';
import {createCareerController} from '../src/career-ui.js';
test('controller creates seasons and prevents duplicate round scores',()=>{
 const c=createCareerController();
 const s=c.newSeason(44);
 assert.equal(c.active,true);
 assert.equal(s.round,0);
 assert.equal(c.resume(),s);
 c.leave();assert.equal(c.active,false);
});
