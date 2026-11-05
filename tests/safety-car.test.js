import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createSafetyCar} from '../src/safety-car.js';

test('safety car appears ahead of leaders even on later laps',()=>{
 const scene=new THREE.Group();
 const track={sample(d){return {position:new THREE.Vector3(d,0,0),
  tangent:new THREE.Vector3(1,0,0)};}};
 const car=createSafetyCar(scene,track);
 car.update(.03,'green',9200,1);
 assert.equal(car.group.visible,false);
 car.update(.03,'safety-car',9200,1.2);
 assert.equal(car.group.visible,true);
 assert.ok(Math.abs(car.group.position.x-9275)<.01);
 car.update(.03,'green',9500,1.3);
 assert.equal(car.group.visible,false);
 car.update(.03,'safety-car',9500,1.4);
 assert.ok(Math.abs(car.group.position.x-9575)<.01);
 car.dispose();
 assert.equal(scene.children.length,0);
});
