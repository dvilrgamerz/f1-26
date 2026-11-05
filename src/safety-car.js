import * as THREE from 'three';
/** Original low-poly racing safety car, no real car trademarks. */
export function createSafetyCar(scene,track) {
 const group=new THREE.Group();
 group.visible=false;group.name='Race Control safety car';
 const paint=new THREE.MeshStandardMaterial({color:'#f4d852',metalness:.45,roughness:.38});
 const dark=new THREE.MeshStandardMaterial({color:'#1c2b39',metalness:.25,roughness:.7});
 const glass=new THREE.MeshStandardMaterial({color:'#83b5ca',metalness:.7,roughness:.23});
 const yellow=new THREE.MeshBasicMaterial({color:'#ffbd37'});
 const tire=new THREE.MeshStandardMaterial({color:'#0c1319',roughness:1});
 const resources=[paint,dark,glass,yellow,tire];
 const box=(w,h,d,material,x,y,z)=>{
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
  mesh.position.set(x,y,z);mesh.castShadow=true;group.add(mesh);return mesh;
 };
 box(4.4,.65,2.1,paint,0,.76,0);
 box(2.1,.7,1.7,glass,-.12,1.34,0);
 box(1.2,.17,2.1,dark,-1.4,1.24,0);
 box(.27,.24,2.07,dark,2.05,.57,0);
 for(const x of [-1.35,1.37])for(const z of [-1.05,1.05]){
  const w=new THREE.Mesh(new THREE.CylinderGeometry(.49,.49,.3,12),tire);
  w.rotation.x=Math.PI/2;w.position.set(x,.53,z);group.add(w);
 }
 const beacon=box(.65,.21,.38,yellow,-.4,1.84,0);
 const lights=[];
 for(const side of [-1,1]){
  lights.push(box(.21,.17,.36,yellow,2.19,.78,side*.71));
 }
 scene.add(group);
 let distance=0;
 let previouslyDeployed=false;
 return {
  group,
  update(dt,flag,leaderDistance,time){
   const on=flag==='safety-car';
   group.visible=on;
   if(!on){previouslyDeployed=false;return;}
   const target=(leaderDistance||0)+75;
   // Deploy ahead of the leader, not from the starting grid on lap 10.
   if(!previouslyDeployed){distance=target;previouslyDeployed=true;}
   else distance+=(target-distance)*Math.min(1,Math.max(0,dt)*1.7);
   const frame=track.sample(distance,0);
   group.position.copy(frame.position);
   group.position.y=.1;
   group.rotation.y=-Math.atan2(frame.tangent.z,frame.tangent.x);
   beacon.visible=Math.sin(time*16)>-.2;
   lights[0].visible=beacon.visible;
   lights[1].visible=!beacon.visible;
  },
  dispose() {
   scene.remove(group);
   group.traverse(o=>o.isMesh&&o.geometry.dispose());
   for(const m of resources)m.dispose();
  }
 };
}
