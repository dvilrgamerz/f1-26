import * as THREE from 'three';
/**
 * Lightweight real-time 3D rain streaks in the car's vicinity.
 * Uses one GPU line draw, deterministic positions and no downloaded assets.
 */
export function createWeatherVFX(scene, {mobile=false}={}) {
 const count=mobile?90:230;
 const data=new Float32Array(count*6);
 const seeds=Array.from({length:count},(_,i)=>{
   const f=n=>((Math.sin((i+1)*n)*43758.5453)%1+1)%1;
   return {x:(f(12.9898)-.5)*48,z:(f(73.123)-.5)*43,
     h:3+f(3.89)*20,phase:f(43.97),speed:15+f(7.67)*24};
 });
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.BufferAttribute(data,3));
 const material=new THREE.LineBasicMaterial({color:'#bed5ec',transparent:true,opacity:.45,depthWrite:false});
 const rain=new THREE.LineSegments(geometry,material);
 rain.frustumCulled=false;
 rain.visible=false;
 rain.name='Animated 3D rain';
 scene.add(rain);
 const fogClear=new THREE.Color('#a6bfd1'),fogWet=new THREE.Color('#778c9a');
 const skyClear=new THREE.Color('#91b4d1'),skyWet=new THREE.Color('#637d91');
 return {
  update(time,driver,track,wetness){
   const wet=Math.max(0,Math.min(1,wetness||0));
   rain.visible=wet>.055 && !!driver;
   if(rain.visible){
     rain.position.set(driver.position.x,0,driver.position.z);
     for(let i=0;i<count;i++){
       const s=seeds[i],cycle=(((time*s.speed/18+s.phase)%1)+1)%1;
       const y=.8+s.h*(1-cycle);
       const k=i*6;
       data[k]=s.x;data[k+1]=y;data[k+2]=s.z;
       data[k+3]=s.x-.10;data[k+4]=y-.75-wet*.85;data[k+5]=s.z+.25;
     }
     geometry.attributes.position.needsUpdate=true;
     material.opacity=.15+wet*.56;
   }
   if(track){
     fogClear.set(track.profile.fog);
     skyClear.set(track.profile.sky);
     scene.fog?.color.lerpColors(fogClear,fogWet,wet*.55);
     scene.background.lerpColors(skyClear,skyWet,wet*.5);
   }
  },
  dispose(){scene.remove(rain);geometry.dispose();material.dispose();}
 };
}
