import * as THREE from 'three';
import { PIT, COMPOUNDS } from './pit.js';

function addBox(parent, w, h, d, material, x=0, y=0, z=0) {
  const obj = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  obj.position.set(x, y, z); obj.castShadow = true; parent.add(obj);
  return obj;
}
function addCylinder(parent, radiusTop, radiusBottom, height, mat, x=0, y=0, z=0, sides=9) {
  const obj = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, sides), mat);
  obj.position.set(x, y, z); obj.castShadow = true; parent.add(obj);
  return obj;
}
function addSphere(parent, radius, mat, x, y, z) {
  const obj = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 8), mat);
  obj.position.set(x, y, z); obj.castShadow = true; parent.add(obj);
  return obj;
}
function rod(parent, start, end, radius, mat) {
  const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end);
  const cylinder = addCylinder(parent, radius, radius, a.distanceTo(b), mat);
  cylinder.position.copy(a).add(b).multiplyScalar(.5);
  cylinder.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), b.sub(a).normalize());
  return cylinder;
}
function smooth(v) {
  const t = Math.max(0, Math.min(1, v));
  return t*t*(3-2*t);
}

/** A visible 3D human mechanic with articulated arms and wheel-gun prop. */
function makeMechanic(parent, x, z, shirt, helmetMat, toolMat, side=1, tool='gun') {
  const root = new THREE.Group();
  root.position.set(x,0,z);
  root.rotation.y = side > 0 ? Math.PI : 0;
  parent.add(root);
  const pants = new THREE.MeshStandardMaterial({color:'#152232',roughness:.82});
  const skin = new THREE.MeshStandardMaterial({color:'#c79269',roughness:.89});
  addBox(root,.48,.65,.30,shirt,0,1.12,0);
  addBox(root,.49,.15,.31,pants,0,.75,0);
  for(const sign of [-1,1]) {
    addBox(root,.17,.7,.2,pants,sign*.14,.42,0);
    addBox(root,.22,.14,.34,pants,sign*.14,.08,.08);
  }
  addCylinder(root,.16,.17,.18,skin,0,1.56,0);
  addSphere(root,.29,helmetMat,0,1.78,0);
  addBox(root,.39,.12,.065,toolMat,0,1.82,.245);
  const arms=[];
  for (const sign of [-1,1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(sign*.31,1.38,.01);
    root.add(shoulder);
    addBox(shoulder,.19,.64,.2,shirt,0,-.30,.03);
    addSphere(shoulder,.115,skin,0,-.63,.08);
    arms.push(shoulder);
  }
  if(tool==='gun') {
    addBox(root,.25,.17,.44,toolMat,.21,.65,.41);
    addCylinder(root,.065,.065,.31,toolMat,.21,.65,.75);
  }
  return {root,arms,x,z,side};
}
function makeSpareWheel(parent, x, z, stripeColor) {
  const wheel = new THREE.Group();
  wheel.position.set(x,.68,z);
  parent.add(wheel);
  const tyre = new THREE.MeshStandardMaterial({color:'#101114',roughness:1});
  const rim = new THREE.MeshStandardMaterial({color:'#454b52',metalness:.75,roughness:.35});
  const stripe = new THREE.MeshStandardMaterial({color:stripeColor,roughness:.8});
  const body = addCylinder(wheel,.64,.64,.43,tyre);
  body.rotation.x=Math.PI/2;
  const face = addCylinder(wheel,.31,.31,.45,rim);
  face.rotation.x=Math.PI/2;
  for(const sign of [-1,1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.50,.035,5,32),stripe);
    ring.position.z=sign*.229; wheel.add(ring);
  }
  return {group:wheel,stripe};
}

/** Procedural pit crew: four wheel-gun operators, four tire carriers, jack
 *  operators and a pit-release signal. No prerecorded video or licensed assets. */
export function createPitCrew(scene, track) {
  const group = new THREE.Group();
  const frame = track.sample(PIT.box,PIT.offset);
  group.position.copy(frame.position);
  group.rotation.y=-Math.atan2(frame.tangent.z,frame.tangent.x);
  scene.add(group);

  const shirt = new THREE.MeshStandardMaterial({color:'#f34450',roughness:.65});
  const helmets = new THREE.MeshStandardMaterial({color:'#e6edf2',roughness:.38,metalness:.24});
  const tool = new THREE.MeshStandardMaterial({color:'#2a3641',metalness:.48,roughness:.6});
  const platform = new THREE.MeshStandardMaterial({color:'#2b313d',roughness:1});
  const white = new THREE.MeshBasicMaterial({color:'#fff4dc'});
  const green = new THREE.MeshBasicMaterial({color:'#44f4a1'});
  const red = new THREE.MeshBasicMaterial({color:'#f34252'});

  // Dedicated box and jack points remain visible on the pit lane.
  const bay = addBox(group,8.7,.037,7.2,platform,0,.085,0);
  bay.receiveShadow=true;
  for(const x of [-4.1,4.1]) addBox(group,.15,.05,7.1,white,x,.112,0);
  for(const z of [-3.45,3.45]) addBox(group,8.45,.05,.15,white,0,.114,z);
  addBox(group,.13,.06,3.6,white,3.25,.126,0);
  const garage = addBox(group,9.0,4,1.15,tool,0,2,-7.35);
  garage.receiveShadow=true;
  addBox(group,8.2,1.1,.09,shirt,0,3.2,-6.71);

  const mechanics=[],spares=[];
  for (const x of [1.65,-1.72]) {
    for(const side of [-1,1]) {
      mechanics.push(makeMechanic(group,x,side*3.9,shirt,helmets,tool,side));
      spares.push(makeSpareWheel(group,x+.35,side*5.55,COMPOUNDS.soft.color));
    }
  }
  const frontJack=makeMechanic(group,4.2,-.8,shirt,helmets,tool,-1,'jack');
  const rearJack=makeMechanic(group,-4.2,.8,shirt,helmets,tool,1,'jack');
  const signal=makeMechanic(group,4.9,-2.9,shirt,helmets,tool,-1,'signal');
  const lightHousing=addBox(group,.4,.64,.58,tool,4.1,2.9,-1.15);
  const light=addBox(group,.42,.42,.12,red,4.1,2.9,-.79);
  rod(group,[4.1,0,-1.15],[4.1,2.7,-1.15],.09,tool);
  const sign=addBox(group,3.4,.54,.15,shirt,0,3.7,-6.58);
  const tireColors = Object.values(COMPOUNDS);

  return {
    group,
    setTeam(team) { shirt.color.set(team.color); },
    update(pit, t) {
      const running=pit.status==='servicing';
      const release=pit.status==='release';
      const elapsed=running||release?pit.elapsed:0;
      const approach=smooth((elapsed-.09)/.38);
      const retreat=smooth((elapsed-PIT.serviceTime*.70)/.54);
      const approachAmount=running?(approach*(1-retreat)):0;
      for(let i=0;i<mechanics.length;i++){
        const p=mechanics[i];
        p.root.position.z=p.z-p.side*1.35*approachAmount;
        p.root.position.y=-.29*approachAmount;
        p.root.rotation.z= (i%2?1:-1)*.13*approachAmount;
        p.arms[0].rotation.x= -.65*approachAmount+.12*Math.sin(elapsed*25+i)*approachAmount;
        p.arms[1].rotation.x= -.76*approachAmount-.12*Math.sin(elapsed*25+i)*approachAmount;
        const spare=spares[i];
        const tireTravel=smooth((elapsed-.35)/.68)*(1-smooth((elapsed-PIT.serviceTime*.73)/.42));
        spare.group.position.z=p.side*(5.55-2.83*tireTravel);
        spare.group.position.y=.68-.16*tireTravel;
        spare.stripe.color.set(COMPOUNDS[pit.selectedCompound].color);
      }
      const jackTravel=running?smooth(elapsed/.34)*(1-smooth((elapsed-PIT.serviceTime*.85)/.33)):0;
      frontJack.root.position.x=4.2-jackTravel*.8;
      rearJack.root.position.x=-4.2+jackTravel*.8;
      frontJack.arms[0].rotation.x=rearJack.arms[0].rotation.x=-.8*jackTravel;
      signal.arms[0].rotation.x=release?-1.25:-.12;
      light.material=release?green:red;
      // A subtle animated signal still moves while waiting, not the car.
      sign.position.y=3.7+(running?.03*Math.sin(t*8):0);
    },
    dispose() {
      group.traverse(o=>{if(o.isMesh)o.geometry.dispose();});
      scene.remove(group);
    }
  };
}
