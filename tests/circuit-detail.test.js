import test from 'node:test';
import assert from 'node:assert/strict';
import {findTurnMarkers,SECTOR_COLORS,sectorIndex} from '../src/circuit-detail.js';

test('braking markers are ordered, numbered, spaced and work over track wrap',()=>{
  const length=1800;
  const mock=s=>.001+.014*Math.sin(2*Math.PI*s/length*8);
  const turns=findTurnMarkers(mock,length,{minSpacing:70,maxTurns:12});
  assert.ok(turns.length>=6&&turns.length<=12);
  assert.deepEqual(turns.map(x=>x.number),turns.map((_,i)=>i+1));
  assert.ok(turns.every(x=>x.distance>=0&&x.distance<length));
  assert.ok(turns.every((x,i)=>i===0||turns[i-1].distance<x.distance));
});
test('sector colors and distances are deterministic',()=>{
 assert.equal(SECTOR_COLORS.length,3);
 assert.deepEqual([sectorIndex(0,900),sectorIndex(300,900),sectorIndex(600,900)],[0,1,2]);
 assert.equal(sectorIndex(-100,900),2);
 assert.deepEqual(findTurnMarkers(()=>0,1000),[]);
 assert.deepEqual(findTurnMarkers(()=>.01,0),[]);
});

test('next corner across lap wrap and conservative manual braking advice',async()=>{
 const {nextTurnInfo,suggestedCornerSpeed}=await import('../src/circuit-detail.js');
 const turns=[{distance:75,number:1,curvature:.018,direction:'right'},
              {distance:500,number:2,curvature:-.008,direction:'left'}];
 assert.equal(nextTurnInfo(960,1000,turns).number,1);
 assert.equal(nextTurnInfo(960,1000,turns).distanceAhead,115);
 assert.equal(nextTurnInfo(100,1000,turns).number,2);
 assert.equal(nextTurnInfo(100,0,turns),null);
 assert.ok(suggestedCornerSpeed(.02)<suggestedCornerSpeed(.009));
 assert.ok(suggestedCornerSpeed(.015,.7)<suggestedCornerSpeed(.015,1));
 assert.equal(suggestedCornerSpeed(0),320);
});
