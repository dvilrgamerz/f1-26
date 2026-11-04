import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COMPOUNDS } from './pit.js';

export { TEAMS } from './teams.js';

const black = new THREE.MeshStandardMaterial({ color: '#11171a', roughness: 0.94 });
const rubber = new THREE.MeshStandardMaterial({ color: '#0d1011', roughness: 1 });
const wheelMetal = new THREE.MeshStandardMaterial({ color: '#292e34', metalness: 0.75, roughness: 0.39 });
const carbon = new THREE.MeshStandardMaterial({ color: '#20282b', metalness: 0.25, roughness: 0.67 });
const gold = new THREE.MeshStandardMaterial({ color: '#e8d16c', metalness: 0.32, roughness: 0.6 });
const redLight = new THREE.MeshBasicMaterial({ color: '#fa2643' });
const softSteel = new THREE.MeshStandardMaterial({color:'#75828b',metalness:0.7,roughness:0.48});
const visorMaterial = new THREE.MeshStandardMaterial({color:'#132c49',metalness:0.76,roughness:0.14});

function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function box(parent, w, h, d, material, x = 0, y = 0, z = 0) {
  return mesh(parent, new THREE.BoxGeometry(w, h, d), material, x, y, z);
}

function rod(parent, from, to, radius, material) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const length = a.distanceTo(b);
  const cylinder = mesh(parent, new THREE.CylinderGeometry(radius, radius, length, 7), material);
  cylinder.position.copy(a.clone().add(b).multiplyScalar(0.5));
  cylinder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
  return cylinder;
}

function taper(parent, x0, x1, w0, w1, y0, y1, material) {
  // A four-sided nose / side-pod segment, +X points forward.
  const vertices = new Float32Array([
    x0,y0,-w0/2, x0,y0,w0/2, x0,y1,-w0/2, x0,y1,w0/2,
    x1,y0,-w1/2, x1,y0,w1/2, x1,y1,-w1/2, x1,y1,w1/2
  ]);
  const indices = [
    0,4,1, 1,4,5, 2,3,6, 3,7,6,
    0,2,4, 2,6,4, 1,5,3, 3,5,7,
    0,1,2, 1,3,2, 4,6,5, 5,6,7
  ];
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return mesh(parent, geom, material);
}

function numberTexture(number, accent) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0d1522';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 240);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 170px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(number), 128, 142);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildWheel(car, x, z, isFront, brightColor, highDetail) {
  const pivot = new THREE.Group();
  pivot.position.set(x, 0.69, z);
  car.add(pivot);
  const roll = new THREE.Group();
  pivot.add(roll);
  const tire = mesh(roll, new THREE.CylinderGeometry(0.65, 0.65, 0.46, 24, 1), rubber);
  tire.rotation.x = Math.PI / 2;
  const rim = mesh(roll, new THREE.CylinderGeometry(0.34, 0.34, 0.478, 18), wheelMetal);
  rim.rotation.x = Math.PI / 2;
  for (const sign of [-1, 1]) {
    const outside = sign * 0.248;
    const side = mesh(roll, new THREE.CircleGeometry(0.56, 28), black, 0, 0, outside);
    if (sign < 0) side.rotation.y = Math.PI;
    const ring = mesh(roll, new THREE.TorusGeometry(0.52, 0.027, 5, 34), brightColor, 0, 0, outside + sign * 0.008);
    if (highDetail) {
      for (let s = 0; s < 7; s++) {
        const theta = s * Math.PI * 2 / 7;
        const spoke = box(roll, 0.055, 0.45, 0.022, wheelMetal,
          Math.sin(theta) * 0.13, Math.cos(theta) * 0.13, outside + sign * 0.014);
        spoke.rotation.z = -theta;
      }
      mesh(roll, new THREE.CylinderGeometry(0.085, 0.085, 0.50, 12), gold).rotation.x = Math.PI / 2;
    }
  }
  if (highDetail) {
    const brakeDisc = mesh(pivot, new THREE.CylinderGeometry(0.4, 0.4, 0.075, 24), softSteel, 0, 0, 0);
    brakeDisc.rotation.x = Math.PI / 2;
    const caliper = box(pivot, 0.23, 0.29, 0.07, brightColor, -0.28, -0.03, z > 0 ? 0.252 : -0.252);
    caliper.rotation.z = -0.3;
  }
  return { pivot, roll, isFront };
}


/**
 * Rival-only draw-call reduction: combine non-animated body meshes that
 * share a material. Wheels, front/rear active aero and tire animations remain
 * separate. Target is functional performance scaling for 22-car grids.
 */
function optimizeRivalCar(root, animated) {
  const batches=new Map();
  for(const child of [...root.children]) {
    if(!child.isMesh || animated.has(child))continue;
    const mat=child.material;
    if(Array.isArray(mat)||!mat)continue;
    if(!batches.has(mat))batches.set(mat,[]);
    batches.get(mat).push(child);
  }
  for(const [material,objects] of batches){
    if(objects.length<2)continue;
    const prepared=[];
    for(const obj of objects){
      obj.updateMatrix();
      let geometry=obj.geometry.clone();
      if(geometry.index){
        const flat=geometry.toNonIndexed();
        geometry.dispose();
        geometry=flat;
      }
      for(const attribute of Object.keys(geometry.attributes)) {
        if(attribute!=='position'&&attribute!=='normal')geometry.deleteAttribute(attribute);
      }
      if(!geometry.getAttribute('normal'))geometry.computeVertexNormals();
      geometry.applyMatrix4(obj.matrix);
      prepared.push(geometry);
    }
    const mergedGeometry=mergeGeometries(prepared,false);
    for(const geo of prepared)geo.dispose();
    if(!mergedGeometry)continue; // keep originals on incompatible geometry
    for(const obj of objects){
      root.remove(obj);
      obj.geometry.dispose();
    }
    const combined=new THREE.Mesh(mergedGeometry,material);
    combined.castShadow=true;combined.receiveShadow=true;
    combined.name='Rival merged body';
    root.add(combined);
  }
}

export function createCar(team, number = team.drivers?.[0]?.number ?? 26, highDetail = true) {
  const group = new THREE.Group();
  group.name = team.name + ' car';
  const primary = new THREE.MeshStandardMaterial({ color: team.color, metalness: 0.35, roughness: 0.42 });
  const accent = new THREE.MeshStandardMaterial({ color: team.accent, metalness: 0.18, roughness: 0.5 });
  const darkPrimary = new THREE.MeshStandardMaterial({ color: team.color, metalness: 0.25, roughness: 0.73 });
  const tireStripe = new THREE.MeshStandardMaterial({ color: '#ffdc42', roughness: 0.75 });
  const glass = new THREE.MeshStandardMaterial({ color: '#111e30', metalness: 0.4, roughness: 0.16 });
  // Materials shared across cars are module-level; dispose only materials owned by this instance.
  const ownedMaterials = new Set([primary, accent, darkPrimary, tireStripe, glass]);

  // Floor, survival cell, tapered nose, aerodynamic sidepods.
  box(group, 4.9, 0.13, 1.52, carbon, 0.05, 0.42, 0);
  box(group, 2.9, 0.56, 1.08, primary, -0.53, 0.81, 0);
  taper(group, 0.6, 2.6, 0.91, 0.24, 0.56, 1.03, primary);
  taper(group, 2.6, 3.1, 0.24, 0.14, 0.52, 0.69, darkPrimary);
  taper(group, -2.6, -1.35, 0.75, 1.1, 0.58, 1.22, primary);
  box(group, 1.1, 0.62, 0.7, primary, -1.6, 1.16, 0);
  for (const sign of [-1, 1]) {
    box(group, 2.06, 0.55, 0.46, primary, -0.66, 0.70, sign * 0.74);
    taper(group, -0.45, 0.58, 0.37, 0.2, 0.58, 0.86, darkPrimary).position.z = sign * 0.71;
    box(group, 1.48, 0.09, 0.15, accent, -0.82, 0.99, sign * 0.73);
    box(group, 2.4, 0.065, 0.21, carbon, -0.53, 0.45, sign * 0.96);
    // Side impact bars and low-profile mirror pods.
    rod(group, [0.13, 1.06, sign * 0.53], [0.28, 1.26, sign * 0.89], 0.034, carbon);
    box(group, 0.34, 0.13, 0.22, glass, 0.35, 1.27, sign * 0.96);
  }

  // Open cockpit with dark opening, seat, driver helmet and halo.
  const cockpit = mesh(group, new THREE.SphereGeometry(0.61, 18, 12), carbon, -0.28, 1.16, 0);
  cockpit.scale.set(1.15, 0.65, 0.89);
  box(group, 0.62, 0.18, 0.49, glass, -0.25, 1.45, 0);
  const helmet = mesh(group, new THREE.SphereGeometry(0.31, 16, 12), accent, -0.37, 1.47, 0);
  helmet.scale.set(1.05, 0.93, 0.96);
  box(group, 0.13, 0.13, 0.49, glass, -0.13, 1.47, 0);
  // Glossy visor and two driver gloves reaching for the steering wheel.
  const visor = mesh(group, new THREE.SphereGeometry(0.22, 14, 8), visorMaterial, -0.09, 1.54, 0);
  visor.scale.set(0.36, 0.47, 1.18);
  if (highDetail) {
    for (const side of [-1, 1]) {
      rod(group, [-0.38, 1.25, side * 0.21], [0.04, 1.20, side * 0.12], 0.075, carbon);
      mesh(group, new THREE.SphereGeometry(0.095, 10, 8), accent, 0.06, 1.21, side * 0.12);
    }
  }
  rod(group, [-0.98,1.24,-0.36], [-0.13,1.89,-0.31], 0.071, carbon);
  rod(group, [-0.98,1.24,0.36], [-0.13,1.89,0.31], 0.071, carbon);
  rod(group, [-0.13,1.89,-0.31], [0.45,1.64,0], 0.079, carbon);
  rod(group, [-0.13,1.89,0.31], [0.45,1.64,0], 0.079, carbon);
  rod(group, [0.45,1.64,0], [0.63,1.11,0], 0.078, carbon);
  // Visible steering wheel and top display.
  if (highDetail) {
    const steeringWheel = mesh(group, new THREE.TorusGeometry(0.17, 0.034, 8, 14), black, 0.13, 1.19, 0);
    steeringWheel.rotation.y = Math.PI / 2;
    box(group, 0.12, 0.11, 0.24, accent, 0.13, 1.2, 0);
    box(group, 0.1, 0.05, 0.13, glass, 0.22, 1.3, 0);
  }

  // Tall airbox inlet and sculpted engine cover spine.
  const inlet = mesh(group, new THREE.TorusGeometry(0.2, 0.065, 8, 14), carbon, -0.96, 1.66, 0);
  inlet.rotation.y = Math.PI / 2;
  box(group, 1.1, 0.12, 0.16, accent, -1.53, 1.65, 0);
  // Front wing: main element, split planes, winglets and tall endplates.
  box(group, 0.64, 0.10, 3.22, primary, 2.95, 0.3, 0);
  box(group, 0.35, 0.055, 2.84, carbon, 3.12, 0.21, 0);
  box(group, 0.37, 0.04, 2.32, accent, 2.73, 0.43, 0);
  for (const sign of [-1, 1]) {
    box(group, 0.9, 0.42, 0.055, primary, 2.96, 0.45, sign * 1.55);
    box(group, 0.35, 0.04, 0.62, accent, 2.62, 0.54, sign * 1.19);
    box(group, 0.31, 0.04, 0.8, carbon, 2.93, 0.56, sign * 1.12);
    box(group, 0.19, 0.04, 0.61, accent, 3.12, 0.63, sign * 1.15);
  }

  // Rear wing and animated ACTIVE AERO flap.
  for (const sign of [-1, 1]) {
    box(group, 0.83, 0.78, 0.065, primary, -2.61, 1.49, sign * 1.23);
    rod(group, [-2.28,0.70,sign*0.5], [-2.57,1.26,sign*0.55], 0.055, carbon);
  }
  box(group, 0.71, 0.12, 2.56, carbon, -2.60, 1.38, 0);
  const flap = box(group, 0.57, 0.09, 2.54, primary, -2.71, 1.82, 0);
  // 2026 active aerodynamic front-wing elements move with the rear wing.
  const frontFlaps=[];
  for(const sign of [-1,1]){
    frontFlaps.push(box(group,.35,.056,1.05,accent,2.83,.50,sign*.69));
  }
  for (const side of [-1, 1]) {
    box(group, 0.19, 0.08, 0.28, accent, -2.45, 1.70, side * 0.98);
  }
  box(group, 0.22, 0.05, 2.35, accent, -2.83, 1.91, 0);

  // Diffuser, LED rain light, engine cover and exhaust.
  box(group, 1.3, 0.12, 1.6, carbon, -2.2, 0.32, 0);
  box(group, 0.19, 0.18, 0.23, redLight, -2.82, 0.66, 0);
  mesh(group, new THREE.CylinderGeometry(0.16,0.16,0.45,10), wheelMetal, -2.39, 1.0, 0).rotation.z = Math.PI / 2;
  taper(group, -2.0, -0.7, 0.27, 0.45, 1.19, 1.63, primary);
  // Bargeboards and horizontal strakes define the high-downforce silhouette.
  for (const side of [-1, 1]) {
    box(group, 0.72, 0.39, 0.055, carbon, 0.52, 0.61, side * 0.92);
    box(group, 0.45, 0.05, 0.44, accent, 0.31, 0.89, side * 0.93);
    for (let k = 0; k < 4; k++) {
      box(group, 0.045, 0.23, 0.025, carbon, -1.35 + 0.17 * k, 1.03, side * 0.88);
    }
  }

  // Four rotating tires, steering pivots, brake calipers, wishbone suspension.
  const wheels = [];
  for (const isFront of [true, false]) {
    const x = isFront ? 1.65 : -1.72;
    for (const sign of [-1, 1]) {
      const z = sign * (isFront ? 1.04 : 1.12);
      wheels.push(buildWheel(group, x, z, isFront, tireStripe, highDetail));
      for (const y of [0.63, 0.96]) {
        rod(group, [x + (isFront ? -0.45 : 0.32), y, sign * 0.39],
          [x, 0.69, z * 0.78], 0.039, carbon);
      }
      if (highDetail) {
        rod(group, [x - 0.32, 0.53, sign * 0.46], [x + 0.16, 0.69, z * 0.78], 0.026, wheelMetal);
      }
    }
  }

  if (highDetail) {
    // Team number panels and sidepod vents.
    const decal = new THREE.MeshBasicMaterial({ map: numberTexture(number, team.color), side: THREE.DoubleSide });
    ownedMaterials.add(decal);
    for (const sign of [-1, 1]) {
      const panel = mesh(group, new THREE.PlaneGeometry(0.59, 0.52), decal, -0.76, 0.79, sign * 1.007);
      if (sign === -1) panel.rotation.y = Math.PI;
      for (let i = 0; i < 3; i++) {
        const vent = box(group, 0.09, 0.24, 0.012, black, -1.2 + i * 0.2, 0.82, sign * 1.009);
        vent.rotation.z = -0.36;
      }
    }
    box(group, 0.8, 0.07, 0.23, accent, 1.65, 1.056, 0);
    box(group, 0.44, 0.05, 0.28, accent, -1.1, 1.5, 0);
    for (const side of [-1, 1]) {
      // Vertical fins, floor edge and nose striping.
      box(group, 0.73, 0.17, 0.055, accent, -2.06, 0.74, side * 0.43);
      box(group, 1.6, 0.06, 0.09, accent, 1.53, 0.61, side * 0.29);
      box(group, 1.95, 0.045, 0.075, accent, -0.57, 0.42, side * 0.97);
    }
  }

  if(!highDetail)optimizeRivalCar(group,new Set([flap,...frontFlaps]));
  group.userData = {
    wheels, flap, spin: 0, number, compound: 'medium',
    setCompound(next) {
      if (!COMPOUNDS[next]) return;
      this.compound = next;
      tireStripe.color.set(COMPOUNDS[next].color);
    },
    setPitService(status, elapsed) {
      // The old wheels slide away from their hubs while wheel guns work;
      // the new compound slides home after the tire-swap event.
      const smooth = v => {
        const t = Math.max(0,Math.min(1,v));
        return t*t*(3-2*t);
      };
      const extraction=status==='servicing'
        ? smooth((elapsed-1.0)/.52)*(1-smooth((elapsed-2.35)/.72)) : 0;
      for(const wheel of wheels) {
        const side=Math.sign(wheel.pivot.position.z);
        wheel.roll.position.z=side*.44*extraction;
        wheel.roll.position.y=.09*extraction;
      }
    },
    dispose() {
      for (const material of ownedMaterials) {
        material.map?.dispose();
        material.dispose();
      }
    },
    update(speed, steering, dt, aeroOpen = false) {
      this.spin -= (speed / 0.65) * dt;
      for (const wheel of wheels) {
        wheel.roll.rotation.z = this.spin;
        if (wheel.isFront) wheel.pivot.rotation.y = -steering * 0.18;
      }
      flap.rotation.z += ((aeroOpen ? 0.28 : 0) - flap.rotation.z) * Math.min(1, dt * 8);
      for(const f of frontFlaps){
        f.rotation.z+=((aeroOpen?-.17:0)-f.rotation.z)*Math.min(1,dt*8);
      }
    }
  };
  return group;
}
