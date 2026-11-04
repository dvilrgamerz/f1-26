import * as THREE from 'three';
import {PIT,pitLocalDistance} from './pit.js';

/**
 * Instanced environment details. Each circuit keeps its own meshes under its
 * trackWorld parent, so changing circuits releases geometries/materials.
 * Generic trackside props and crowds are intentionally NOT official assets.
 */
function mat(color,metalness=0,roughness=.83){
  return new THREE.MeshStandardMaterial({color,metalness,roughness});
}
function block(parent,w,h,d,material,x=0,y=0,z=0){
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
  mesh.position.set(x,y,z);
  mesh.castShadow=true;
  mesh.receiveShadow=true;
  parent.add(mesh);
  return mesh;
}
function rng(seed=10349){
 let state=seed>>>0;
 return ()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296};
}
function anchored(scene,track,distance,offset) {
 const frame=track.sample(distance,offset);
 const group=new THREE.Group();
 group.position.copy(frame.position);
 group.rotation.y=-Math.atan2(frame.tangent.z,frame.tangent.x);
 scene.add(group);
 return group;
}

/** FIA-style safety perimeter. Decorative; physics collision remains separate. */
function addSafetyFencing(scene,track){
  const count=Math.max(100,Math.ceil(track.length/11));
  const wire=mat('#97a9b7',.42,.65);
  const pole=mat('#708897',.67,.5);
  const wireGeom=new THREE.BoxGeometry(10,2.45,.045);
  const poleGeom=new THREE.BoxGeometry(.12,3.1,.12);
  const fence=new THREE.InstancedMesh(wireGeom,wire,count*2);
  const posts=new THREE.InstancedMesh(poleGeom,pole,count*2);
  const dummy=new THREE.Object3D();let idx=0;
  for(const side of [-1,1])for(let i=0;i<count;i++){
    const distance=(i+.5)*track.length/count;
    const local=pitLocalDistance(distance,track.length);
    if(side===-1 && local>=PIT.entryStart-17 && local<=PIT.exitEnd+17)continue;
    const frame=track.sample(distance,side*(track.width/2+11.2));
    dummy.position.copy(frame.position);
    dummy.position.y=1.55;
    dummy.rotation.y=-Math.atan2(frame.tangent.z,frame.tangent.x);
    dummy.scale.set(1,1,1);dummy.updateMatrix();
    fence.setMatrixAt(idx,dummy.matrix);
    dummy.position.y=1.58;dummy.updateMatrix();
    posts.setMatrixAt(idx,dummy.matrix);
    idx++;
  }
  fence.count=posts.count=idx;
  fence.instanceMatrix.needsUpdate=true;
  posts.instanceMatrix.needsUpdate=true;
  scene.add(fence,posts);
}

/** Three new elevated spectator stands, assembled with instanced fans. */
function addCrowds(scene,track){
  const rand=rng(86290);
  const structural=mat('#25394d',.35,.72);
  const seat=mat('#3d5268');
  const roof=mat('#e6eff0',.2,.65);
  const fanColors=['#e4f1f8','#f44758','#2dc6b9','#f2c855','#3d74ca','#ffffff','#e37647'];
  for(let standIndex=0;standIndex<3;standIndex++){
    const distance=track.length*[.19,.52,.79][standIndex];
    const side=standIndex%2===0?1:-1;
    const stand=anchored(scene,track,distance,side*60);
    stand.rotation.y+=side>0?0:Math.PI;
    block(stand,82,2.6,24,structural,0,1.2,0);
    block(stand,88,.8,28,roof,0,16,-1);
    for(let col=0;col<9;col++){
      block(stand,.45,13,.45,structural,-39+col*9.7,8,-10);
    }
    for(let row=0;row<8;row++){
      block(stand,79,.34,2.25,seat,0,3+row*1.35,9.2-row*2.45);
    }
    // Geometric humanoid head + jacket, all instances in only two draw calls.
    const people=200;
    const jackets=new THREE.InstancedMesh(new THREE.BoxGeometry(.55,.86,.38),
      new THREE.MeshStandardMaterial({color:'#ffffff',roughness:1}),people);
    const heads=new THREE.InstancedMesh(new THREE.SphereGeometry(.21,6,4),
      mat('#d5a783'),people);
    const dummy=new THREE.Object3D();
    for(let i=0;i<people;i++){
      const row=i%8,along=(Math.floor(i/8)/25-.5)*74;
      const z=9.2-row*2.45;
      const y=3.8+row*1.35;
      dummy.position.set(along+(rand()-.5)*.6,y,z);
      dummy.rotation.set(0,(rand()-.5)*.4,0);
      dummy.scale.set(1,1,1);dummy.updateMatrix();
      jackets.setMatrixAt(i,dummy.matrix);
      jackets.setColorAt(i,new THREE.Color(fanColors[Math.floor(rand()*fanColors.length)]));
      dummy.position.y+=.66;dummy.updateMatrix();
      heads.setMatrixAt(i,dummy.matrix);
    }
    jackets.instanceMatrix.needsUpdate=true;
    jackets.instanceColor.needsUpdate=true;
    heads.instanceMatrix.needsUpdate=true;
    stand.add(jackets,heads);
  }
}

/** Track marshals, recovery trucks, cameras and waving signal flags. */
function addMarshalsAndBroadcast(scene,track){
 const orange=mat('#f3832c'),black=mat('#162434'),white=mat('#eef7f7'),
   yellow=new THREE.MeshBasicMaterial({color:'#ffe36e',side:THREE.DoubleSide}),
   dark=mat('#313c45'),skin=mat('#be8667');
 const flags=[];
 for(let i=0;i<12;i++){
   const distance=(i+.16)*track.length/12;
   const side=i%2?1:-1;
   const unit=anchored(scene,track,distance,side*(track.width/2+19));
   block(unit,9,.36,7,dark,0,.17,0);
   block(unit,5,3.9,.24,dark,0,2.0,-3.1);
   block(unit,6,.28,6,white,0,4.15,0);
   for(let k=0;k<3;k++){
     const x=-2+k*2;
     block(unit,.55,.9,.35,orange,x,1.1,-.4);
     const head=new THREE.Mesh(new THREE.SphereGeometry(.27,8,5),skin);
     head.position.set(x,1.85,-.4);unit.add(head);
     block(unit,.48,.28,.43,white,x,2.08,-.4);
   }
   block(unit,.07,5,.07,dark,4,2.5,0);
   const flag=block(unit,2.15,1.15,.05,yellow,5.05,4.12,0);
   flags.push({flag,phase:i*.89});
   // TV camera and recovery vehicle at alternating posts.
   if(i%3===0){
     block(unit,4.3,1.5,2.2,orange,-6,1.1,5);
     block(unit,1.6,1.7,2.2,dark,-5.1,2.53,5);
     for(const x of [-7.5,-4.5])for(const z of [4.1,5.9]){
       const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.49,.49,.2,10),black);
       wheel.rotation.x=Math.PI/2;wheel.position.set(x,.49,z);unit.add(wheel);
     }
   }else{
     block(unit,.2,5,.2,dark,-5.2,2.5,4);
     block(unit,1.8,.6,1.0,black,-5.2,5,4);
     block(unit,.32,.27,1.45,white,-5.2,5.3,4);
   }
 }
 return flags;
}

function addRubberedRacingLine(scene,track){
  const positions=[];
  for(const turn of track.turns){
    for(const side of [-1,1]){
      for(let i=0;i<6;i++){
        const distance=turn.distance+side*16+(i-2.5)*6.5;
        const offset=side*1.5+.15*Math.sin(i*3.7);
        const frame=track.sample(distance,offset);
        positions.push({frame,index:i});
      }
    }
  }
  const asphaltMarks=mat('#1b252b',0,.97);
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(5,.016,.11),asphaltMarks,positions.length);
  const dummy=new THREE.Object3D();
  for(const [i,p] of positions.entries()){
    dummy.position.copy(p.frame.position);dummy.position.y=.079;
    dummy.rotation.set(0,-Math.atan2(p.frame.tangent.z,p.frame.tangent.x),0);
    dummy.scale.set(1,1,1);dummy.updateMatrix();
    mesh.setMatrixAt(i,dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate=true;
  scene.add(mesh);
}

/** Simple broadcast helicopter flying above the circuit centre. */
function addHelicopter(scene,track){
 const body=mat('#edf0f1',.3,.4);
 const dark=mat('#263a4b',.4,.55);
 const group=new THREE.Group();
 scene.add(group);
 const hull=new THREE.Mesh(new THREE.SphereGeometry(2.2,12,8),body);
 hull.scale.set(1.6,.48,.62);group.add(hull);
 block(group,6.2,.42,.5,body,-4.3,-.15,0);
 block(group,.38,1.65,.35,body,-7.0,.28,0);
 block(group,1.5,.23,.3,dark,0,.85,0);
 const rotor=block(group,11,.11,.19,dark,0,1.12,0);
 const rotorCross=block(group,.19,.10,9.2,dark,0,1.12,0);
 const windshield=block(group,1.7,.65,1.48,dark,1.6,.37,0);
 for(const side of [-1,1]){
   block(group,3.4,.11,.12,dark,0,-1.1,side*1.32);
   block(group,.13,.5,.12,dark,-1.1,-.87,side*1.25);
   block(group,.13,.5,.12,dark,1.1,-.87,side*1.25);
 }
 const circle={group,rotor,rotorCross};
 return t=>{
    const distance=t*20%track.length;
    const at=track.sample(distance,170);
    group.position.set(at.position.x,80+8*Math.sin(t*.24),at.position.z);
    group.rotation.y=-Math.atan2(at.tangent.z,at.tangent.x);
    rotor.rotation.y=t*24;
    rotorCross.rotation.y=t*24;
 };
}
export function addCircuitAtmosphere(scene,track){
 const detailGroup=new THREE.Group();
 detailGroup.name='Optional high-density trackside broadcast atmosphere';
 scene.add(detailGroup);
 scene.userData.detailGroup=detailGroup;
 addSafetyFencing(detailGroup,track);
 addCrowds(detailGroup,track);
 const flags=addMarshalsAndBroadcast(detailGroup,track);
 addRubberedRacingLine(detailGroup,track);
 const fly=addHelicopter(detailGroup,track);
 return t=>{
    for(const {flag,phase} of flags)flag.rotation.z=.09*Math.sin(t*3.2+phase);
    fly(t);
 };
}
