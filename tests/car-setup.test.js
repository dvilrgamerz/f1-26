import test from 'node:test';import assert from 'node:assert/strict';
import {normalizeSetup,setupModifiers,applyCollisionDamage,updateBrakeAndHandling} from '../src/car-setup.js';
test('setup clamps unsupported input and shifts actual handling coefficients',()=>{
 const s=normalizeSetup({brakeBias:500,aeroBalance:80,steeringSensitivity:-50});
 assert.equal(s.brakeBias,64);assert.equal(s.steeringSensitivity,25);
 assert.ok(setupModifiers(s).downforce>setupModifiers({}).downforce);
 assert.ok(setupModifiers(s).drag>setupModifiers({}).drag);
});
test('damage and lockup state have deterministic caps',()=>{
 const d={damage:0,speed:75,brakeTemp:890,setup:normalizeSetup({brakeBias:48})};
 applyCollisionDamage(d,35);assert.ok(d.damage>0);
 for(let i=0;i<10;i++)updateBrakeAndHandling(d,{braking:true,dt:.05});
 assert.equal(d.lockup,true);assert.equal(d.tireWear??0,0,'lockup is charged by distance in updateTires');assert.ok(d.damage<=100);
});
