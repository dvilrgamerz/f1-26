import test from 'node:test';import assert from 'node:assert/strict';
import {createQualifying,completeQualifyingStage,startingOrder} from '../src/qualifying.js';
test('22-driver 2026 qualifying eliminates 6 then 6, finishes with top 10',()=>{
 const q=createQualifying(44,4000);
 const one=completeQualifyingStage(q,30);
 assert.equal(one.stage,'Q1');assert.equal(q.active.length,16);
 assert.equal(q.results[0].knockout.length,6);
 const two=completeQualifyingStage(q,30);
 assert.equal(two.stage,'Q2');assert.equal(q.active.length,10);
 assert.equal(q.results[1].knockout.length,6);
 completeQualifyingStage(q,30);
 assert.equal(q.complete,true);
 assert.equal(startingOrder(q).length,22);
 assert.equal(new Set(startingOrder(q)).size,22);
});
test('knockout player cannot re-enter later stages',()=>{
 const q=createQualifying(44,4000);
 const result=completeQualifyingStage(q,Infinity);
 assert.equal(result.knockedOut,true);
 assert.equal(q.complete,true);
 assert.equal(q.grid[q.grid.length-1],44);
 assert.equal(q.results.length,3);
});
