import * as THREE from 'three';
import { PIT, pitLocalDistance, pitOffsetAt } from './pit.js';
import { getCircuit, SECTOR_FRACTIONS } from './circuits.js';

export const CIRCUIT_NAME = 'APEX CIRCUIT';
export const CIRCUIT_WIDTH = 18;
export const RACE_LAPS = 3;

const POINTS = [
  [-245, -70], [-220, -140], [-155, -176], [-70, -164],
  [18, -168], [115, -179], [215, -137], [255, -73],
  [260, 3], [196, 47], [166, 109], [92, 148],
  [7, 141], [-66, 113], [-127, 153], [-208, 144],
  [-270, 86], [-286, -2]
];

function makeRibbon(curve, width, offset, y, segments, material, colorful = false) {
  const positions = [];
  const colors = [];
  const uvs = [];
  const indices = [];
  const colorA = new THREE.Color('#de3544');
  const colorB = new THREE.Color('#f3f5f1');
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const p = curve.getPointAt(u);
    const tangent = curve.getTangentAt(u).normalize();
    const n = new THREE.Vector3(-tangent.z, 0, tangent.x);
    for (const side of [-1, 1]) {
      const pos = p.clone().addScaledVector(n, offset + side * width / 2);
      positions.push(pos.x, y, pos.z);
      uvs.push(u * 45, side === -1 ? 0 : 1);
      if (colorful) {
        const c = Math.floor(i / 4) % 2 ? colorA : colorB;
        colors.push(c.r, c.g, c.b);
      }
    }
    if (i < segments) {
      const b = 2 * i;
      indices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (colorful) geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  const mesh = new THREE.Mesh(geom, material);
  mesh.receiveShadow = true;
  return mesh;
}

function box(parent, width, height, depth, color, x = 0, y = 0, z = 0, metalness = 0, roughness = 0.8) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshStandardMaterial({ color, metalness, roughness })
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function getLocalFrame(track, distance, offset) {
  const frame = track.sample(distance, offset);
  const yaw = -Math.atan2(frame.tangent.z, frame.tangent.x);
  return { frame, yaw };
}

function addStartingLine(scene, track) {
  const { frame, yaw } = getLocalFrame(track, 0, 0);
  const group = new THREE.Group();
  group.position.copy(frame.position);
  group.rotation.y = yaw;
  scene.add(group);
  const tileLength = 1.45;
  const tileWidth = 1.5;
  for (let x = 0; x < 2; x++) {
    for (let z = 0; z < 12; z++) {
      box(group, tileLength, 0.028, tileWidth, (x + z) % 2 ? '#fafafa' : '#171d21',
        x * tileLength, 0.075, -8.25 + z * tileWidth);
    }
  }
  for (let i = 0; i < 10; i++) {
    const at = track.sample(17 + i * 12, i % 2 ? 3.4 : -3.4);
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 5.2),
      new THREE.MeshBasicMaterial({ color: '#f4f5f5', side: THREE.DoubleSide }));
    mark.rotation.set(-Math.PI / 2, 0, -Math.atan2(at.tangent.z, at.tangent.x));
    mark.position.copy(at.position);
    mark.position.y = 0.075;
    scene.add(mark);
  }
}

function addCrashBarriers(scene, track) {
  const count = Math.floor(track.length / 11);
  const geometry = new THREE.BoxGeometry(8.1, 1.15, 0.75);
  const material = new THREE.MeshStandardMaterial({ roughness: 0.76, metalness: 0.12 });
  const mesh = new THREE.InstancedMesh(geometry, material, count * 2);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const red = new THREE.Color('#e5eaf0');
  const white = new THREE.Color('#ec354a');
  let idx = 0;
  for (let side of [-1, 1]) {
    for (let i = 0; i < count; i++) {
      const d = (i + .5) * track.length / count;
      // Leave a genuine gap on the pit-building side for entry and exit.
      const relative = pitLocalDistance(d, track.length);
      if (side === -1 && relative >= PIT.entryStart - 9 && relative <= PIT.exitEnd + 9) continue;
      const p = track.sample(d, side * (track.width / 2 + 6.3));
      dummy.position.copy(p.position);
      dummy.position.y = 0.7;
      dummy.rotation.y = -Math.atan2(p.tangent.z, p.tangent.x);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      mesh.setColorAt(idx, i % 4 < 2 ? white : red);
      idx++;
    }
  }
  mesh.count = idx;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  scene.add(mesh);
}

function seededRandom() {
  let state = 27617;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function addTrees(scene, track) {
  const rng = seededRandom();
  const n = track.profile.trees;
  const trunkGeom = new THREE.CylinderGeometry(0.52, 0.65, 4.7, 5);
  const leafGeom = new THREE.ConeGeometry(3.2, 10, 7);
  const trunk = new THREE.InstancedMesh(trunkGeom, new THREE.MeshStandardMaterial({ color: '#6b5236' }), n);
  const crown = new THREE.InstancedMesh(leafGeom, new THREE.MeshStandardMaterial({ color: '#235a37', roughness: 1 }), n);
  const obj = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const distance = rng() * track.length;
    const offset = (rng() < 0.5 ? -1 : 1) * (44 + rng() * 130);
    const p = track.sample(distance, offset).position;
    const scale = 0.7 + rng() * 0.85;
    obj.position.set(p.x, 2.3 * scale, p.z);
    obj.rotation.y = rng() * 6.28;
    obj.scale.setScalar(scale);
    obj.updateMatrix();
    trunk.setMatrixAt(i, obj.matrix);
    obj.position.y = 8.3 * scale;
    obj.updateMatrix();
    crown.setMatrixAt(i, obj.matrix);
    crown.setColorAt(i, new THREE.Color().setHSL(0.33 + rng() * 0.055, 0.38, 0.20 + rng() * 0.13));
  }
  trunk.instanceMatrix.needsUpdate = true;
  crown.instanceMatrix.needsUpdate = true;
  trunk.castShadow = true;
  crown.castShadow = true;
  scene.add(trunk, crown);
}

function makeSignTexture(title, subtitle, background = '#141d2a') {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 230;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 1024, 230);
  ctx.fillStyle = '#f03e50';
  ctx.fillRect(0, 0, 28, 230);
  ctx.font = '900 130px Arial';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(title, 516, 139);
  ctx.font = 'bold 29px Arial';
  ctx.letterSpacing = '7px';
  ctx.fillStyle = '#bfcddc';
  ctx.fillText(subtitle, 520, 202);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function addPaddock(scene, track) {
  const start = getLocalFrame(track, 0, 0);
  const group = new THREE.Group();
  group.position.copy(start.frame.position);
  group.rotation.y = start.yaw;
  scene.add(group);

  // Pit buildings and glass-faced garages: safely outside the left barrier.
  for (let i = 0; i < 7; i++) {
    const x = i * 18 - 44;
    box(group, 17.6, 9.5, 16, '#d3dce5', x, 5, -39, 0.18);
    box(group, 17.7, 2, 16.4, i % 2 ? '#253b55' : '#bf273f', x, 9.6, -39, 0.2);
    box(group, 14, 5.3, 0.25, '#31566d', x, 3.6, -30.9, 0.4, 0.2);
    for (let k = -1; k <= 1; k++) {
      box(group, 0.25, 5.4, 0.34, '#d2e1ef', x + k * 4.4, 3.6, -30.7, 0.3);
    }
  }

  // Main grandstand faces the pit straight.
  const stand = new THREE.Group();
  stand.position.set(22, 0, 54);
  group.add(stand);
  box(stand, 118, 3.8, 22, '#34475e', 0, 2, 0);
  for (let j = 0; j < 8; j++) {
    box(stand, 116, 0.3, 2.4, j % 2 ? '#c8d5e0' : '#da404f',
      0, 4.2 + j * 1.12, 11 - j * 2.3);
  }
  box(stand, 122, 0.9, 29, '#1b2b3d', 0, 15.5, -2);
  for (let i = 0; i < 11; i++) {
    box(stand, 0.8, 13, 0.8, '#b5bfc8', -58 + i * 11.5, 8, -10);
  }
  // Start/finish gantry over the tarmac.
  box(group, 1.6, 14, 1.6, '#cad4dd', 3, 7.2, -11.4);
  box(group, 1.6, 14, 1.6, '#cad4dd', 3, 7.2, 11.4);
  box(group, 2.0, 3.9, 25.8, '#192b3b', 3, 14.1, 0);
  const material = new THREE.MeshBasicMaterial({ map: makeSignTexture('APEX 26', 'RACING SERIES'), side: THREE.DoubleSide });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(24, 5), material);
  board.position.set(4.2, 14.1, 0);
  board.rotation.y = Math.PI / 2;
  group.add(board);

  // Tower with timing screens.
  box(group, 10, 23, 9, '#273e53', -55, 12, -62);
  for (let floor = 0; floor < 4; floor++) {
    box(group, 9, 2.8, 0.3, '#66a7c0', -55, 5.5 + floor * 5, -57.4, 0.5);
  }
}


/** Low-cost original procedural racing-surface textures. */
function surfaceTexture(kind = 'asphalt') {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(256, 256);
  const rand = seededRandom();
  for (let i = 0; i < image.data.length; i += 4) {
    const grain = (rand() - 0.5) * (kind === 'asphalt' ? 39 : 43);
    const c = kind === 'asphalt' ? 113 : 118;
    image.data[i] = Math.round(c + grain);
    image.data[i + 1] = Math.round(c + grain + (kind === 'asphalt' ? 2 : 15));
    image.data[i + 2] = Math.round(c + grain + (kind === 'asphalt' ? 5 : -15));
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function signLabel(number) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 300;
  const c = canvas.getContext('2d');
  c.fillStyle = '#f7f9fd';
  c.fillRect(0, 0, 256, 300);
  c.strokeStyle = '#e83f53';
  c.lineWidth = 17;
  c.strokeRect(9, 9, 238, 282);
  c.fillStyle = '#162c43';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '900 103px Arial';
  c.fillText(number, 128, 138);
  c.font = '900 24px Arial';
  c.fillStyle = '#da2e43';
  c.fillText('METRES', 128, 233);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Original sponsors, corner brake boards and floodlights around the circuit. */
function addTracksideDetails(scene, track) {
  const sponsors = [
    ['APEX', 'RACING SERIES', '#172943'],
    ['VECTOR', 'RACE TECHNOLOGY', '#294455'],
    ['ZENITH', 'PERFORMANCE', '#112925'],
    ['NOVA', 'FULL THROTTLE', '#402628'],
    ['VOLT', 'ELECTRIC POWER', '#222d21']
  ];
  const adMaterials = sponsors.map(([title, sub, bg]) =>
    new THREE.MeshBasicMaterial({ map: makeSignTexture(title, sub, bg), side: THREE.DoubleSide }));
  const boardGeometry = new THREE.PlaneGeometry(9.5, 2.1);
  for (let i = 0; i < 24; i++) {
    const distance = track.length * (i + 0.35) / 24;
    const side = i % 2 ? -1 : 1;
    const at = track.sample(distance, side * (track.width / 2 + 8.7));
    const board = new THREE.Mesh(boardGeometry, adMaterials[i % adMaterials.length]);
    board.position.copy(at.position);
    board.position.y = 2.15;
    board.rotation.y = -Math.atan2(at.tangent.z, at.tangent.x);
    scene.add(board);
    const frame = new THREE.Group();
    frame.position.copy(at.position);
    frame.rotation.y = board.rotation.y;
    scene.add(frame);
    box(frame, 10, 0.26, 0.24, '#c2cbd3', 0, 3.32, 0);
    for (const dx of [-4.4, 4.4]) box(frame, 0.22, 2.65, 0.3, '#94a3b3', dx, 1.4, 0);
  }

  const poleGeometry = new THREE.CylinderGeometry(0.18, 0.28, 15, 7);
  const poleMat = new THREE.MeshStandardMaterial({color:'#a5b3bc',metalness:0.65,roughness:0.46});
  const glowMat = new THREE.MeshBasicMaterial({color:'#fff1c7'});
  for (let i = 0; i < 28; i++) {
    const at = track.sample(track.length * (i + 0.1) / 28,
      (i % 2 ? 1 : -1) * (track.width / 2 + 19));
    const pole = new THREE.Mesh(poleGeometry, poleMat);
    pole.position.set(at.position.x, 7.45, at.position.z);
    scene.add(pole);
    const lightHead = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.45, 1.05), glowMat);
    lightHead.position.set(at.position.x, 15, at.position.z);
    scene.add(lightHead);
  }

  const brakeMaterials = ['150', '100', '50'].map(n =>
    new THREE.MeshBasicMaterial({ map: signLabel(n), side: THREE.DoubleSide }));
  const brakeGeom = new THREE.PlaneGeometry(2.65, 3.0);
  // Find distinct high-curvature zones, then mount three pre-corner boards.
  const corners = [];
  for (let d = 100; d < track.length - 80; d += 22) {
    const curvature = track.curvatureAt(d);
    if (Math.abs(curvature) > 0.007 &&
        corners.every(existing => Math.abs(existing - d) > 190)) corners.push(d);
    if (corners.length === 6) break;
  }
  for (const corner of corners) {
    for (const [i, remaining] of [150, 100, 50].entries()) {
      const at = track.sample(corner - remaining, -track.width / 2 - 9.5);
      const sign = new THREE.Mesh(brakeGeom, brakeMaterials[i]);
      sign.position.copy(at.position);
      sign.position.y = 2.65;
      sign.rotation.y = -Math.atan2(at.tangent.z, at.tangent.x);
      scene.add(sign);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 4, 6), poleMat);
      pole.position.set(at.position.x, 2, at.position.z);
      scene.add(pole);
    }
  }

  // Distant low-poly terrain provides a more convincing horizon without dense meshes.
  const hillMaterials = track.profile.hill.map(color =>
    new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true }));
  for (let i = 0; i < 26; i++) {
    const angle = i * Math.PI * 2 / 26;
    const radius = 635 + (i % 3) * 37;
    const hill = new THREE.Mesh(new THREE.ConeGeometry(100 + (i % 5) * 13, 83 + (i % 4) * 16, 6),
      hillMaterials[i % 2]);
    hill.position.set(Math.cos(angle) * radius, 12, Math.sin(angle) * radius);
    hill.rotation.y = angle;
    hill.receiveShadow = true;
    scene.add(hill);
  }
}


function pitRibbon(track, width, shift, y, material) {
  const positions=[],indices=[];
  const segments=250;
  for(let i=0;i<=segments;i++) {
    const distance=PIT.entryStart+(PIT.exitEnd-PIT.entryStart)*i/segments;
    const offset=pitOffsetAt(distance)+shift;
    for(const side of [-1,1]) {
      const point=track.sample(distance,offset+side*width/2).position;
      positions.push(point.x,y,point.z);
    }
    if(i<segments) {
      const q=i*2;
      indices.push(q,q+2,q+1,q+1,q+2,q+3);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const road=new THREE.Mesh(geometry,material);
  road.receiveShadow=true;
  return road;
}

function addPitLane(scene,track) {
  const roadMat=new THREE.MeshStandardMaterial({color:'#424c58',roughness:0.93,side:THREE.DoubleSide});
  const edgeMat=new THREE.MeshBasicMaterial({color:'#eeeeee',side:THREE.DoubleSide});
  const limitMat=new THREE.MeshBasicMaterial({color:'#ffce56',side:THREE.DoubleSide});
  scene.add(pitRibbon(track,10.2,0,.012,roadMat));
  for(const side of [-1,1]) scene.add(pitRibbon(track,.15,side*4.95,.045,edgeMat));
  // A continuous yellow speed-control boundary by the entry.
  const entry = track.sample(PIT.entryEnd,pitOffsetAt(PIT.entryEnd));
  const entryGate = new THREE.Group();
  entryGate.position.copy(entry.position);
  entryGate.rotation.y=-Math.atan2(entry.tangent.z,entry.tangent.x);
  scene.add(entryGate);
  const stripe=new THREE.Mesh(new THREE.PlaneGeometry(.65,10.1),limitMat);
  stripe.rotation.x=-Math.PI/2;
  stripe.position.y=.055;
  entryGate.add(stripe);

  const innerMaterial=new THREE.MeshStandardMaterial({color:'#dce0e6',roughness:.68});
  const outerMaterial=new THREE.MeshStandardMaterial({color:'#dde5ed',roughness:.8});
  const dividerMat=new THREE.MeshStandardMaterial({color:'#c93347',roughness:.79});
  // The service lane is segregated in the middle, open at either end.
  for(let d=PIT.wallStart;d<=PIT.wallEnd;d+=6.0) {
    for(const [offset,mat] of [[-14.6,innerMaterial],[-31.9,outerMaterial]]) {
      const at=track.sample(d,offset);
      const segment=new THREE.Mesh(new THREE.BoxGeometry(6,.90,.56),mat);
      segment.position.copy(at.position);
      segment.position.y=.50;
      segment.rotation.y=-Math.atan2(at.tangent.z,at.tangent.x);
      segment.castShadow=true;
      scene.add(segment);
    }
    const stripeAt=track.sample(d,-14.6);
    const stripe=new THREE.Mesh(new THREE.BoxGeometry(6,.12,.62),dividerMat);
    stripe.position.copy(stripeAt.position);
    stripe.position.y=1.03;
    stripe.rotation.y=-Math.atan2(stripeAt.tangent.z,stripeAt.tangent.x);
    scene.add(stripe);
  }

  const signMat=new THREE.MeshBasicMaterial({color:'#eaf0f4',side:THREE.DoubleSide});
  for(const [d,subtitle] of [[PIT.entryEnd,'PIT IN 80'],[PIT.exitStart,'PIT OUT']]) {
    const at=track.sample(d,pitOffsetAt(d)-7.4);
    const support=new THREE.Group();
    support.position.copy(at.position);
    support.rotation.y=-Math.atan2(at.tangent.z,at.tangent.x);
    scene.add(support);
    box(support,.14,3.7,.18,'#dce5ee',0,1.85,0);
    box(support,.20,2.0,3.5,'#f7f7f5',0,3.30,0);
    const signTex=makeSignTexture(subtitle,'PIT LANE');
    const face=new THREE.Mesh(new THREE.PlaneGeometry(3.5,1.1),
      new THREE.MeshBasicMaterial({map:signTex,side:THREE.DoubleSide}));
    face.rotation.y=Math.PI/2;
    face.position.set(.13,3.4,0);
    support.add(face);
  }
}

/** Visible sector timing lines and map split locations. */
function addSectorLines(scene, track) {
  const stripeMaterial = new THREE.MeshBasicMaterial({ color: '#49c7ee', side: THREE.DoubleSide });
  for (const fraction of SECTOR_FRACTIONS.slice(1)) {
    const { frame, yaw } = getLocalFrame(track, track.length * fraction, 0);
    const group = new THREE.Group();
    group.position.copy(frame.position);
    group.rotation.y = yaw;
    scene.add(group);
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.4, track.width - 0.6), stripeMaterial);
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.y = 0.082;
    group.add(stripe);
  }
}

/** Procedural track-specific horizon and coastal details, away from driveable surfaces. */
function addRegionalScenery(scene, track) {
  if (track.profile.landscape === 'coastal') {
    const water = new THREE.Mesh(new THREE.PlaneGeometry(1400, 540),
      new THREE.MeshStandardMaterial({ color: '#3c9fbd', roughness: 0.26, metalness: 0.15 }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, -0.045, 480);
    water.receiveShadow = true;
    scene.add(water);
    for (let i = 0; i < 13; i++) {
      box(scene, 23, 1, 38, '#c0a58a', -380 + i * 65, 0.22, 222 + (i % 3) * 9);
    }
  }
  if (track.profile.landscape === 'desert') {
    const rand = seededRandom();
    const rockGeom = new THREE.DodecahedronGeometry(3.8, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: '#95684f', roughness: 1, flatShading: true });
    const rocks = new THREE.InstancedMesh(rockGeom, rockMat, 90);
    const obj = new THREE.Object3D();
    for (let i = 0; i < rocks.count; i++) {
      const d = track.length * rand();
      const p = track.sample(d, (rand() < 0.5 ? -1 : 1) * (58 + rand() * 100)).position;
      const scale = 0.6 + rand() * 3.3;
      obj.position.set(p.x, scale * 1.7, p.z);
      obj.rotation.set(rand(), rand() * Math.PI, rand());
      obj.scale.set(scale, scale * (0.65 + rand()), scale);
      obj.updateMatrix();
      rocks.setMatrixAt(i, obj.matrix);
    }
    rocks.instanceMatrix.needsUpdate = true;
    rocks.castShadow = true;
    scene.add(rocks);
  }
}

function addScenery(scene, track) {
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1800, 1800),
    new THREE.MeshStandardMaterial({ color: track.profile.ground, roughness: 1, map: surfaceTexture('grass') })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.12;
  ground.receiveShadow = true;
  const grassMap = ground.material.map;
  grassMap.repeat.set(56, 56);
  scene.add(ground);
  const detail = new THREE.MeshStandardMaterial({ color: track.profile.landscape === 'desert' ? '#987c5f' : '#456b4b', roughness: 1, side: THREE.DoubleSide });
  const runOff = new THREE.MeshStandardMaterial({ color: track.profile.runoff, roughness: 1, side: THREE.DoubleSide });
  const asphalt = new THREE.MeshStandardMaterial({ color: '#bdc4ce', map: surfaceTexture('asphalt'),
    roughness: 0.95, metalness: 0.02, side: THREE.DoubleSide });
  const line = new THREE.MeshBasicMaterial({ color: '#f0f1e5', side: THREE.DoubleSide });
  const curb = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 });
  const SEGMENTS = 720;
  scene.add(makeRibbon(track.curve, 45, 0, -0.065, SEGMENTS, detail));
  scene.add(makeRibbon(track.curve, 30, 0, -0.035, SEGMENTS, runOff));
  scene.add(makeRibbon(track.curve, track.width, 0, 0.005, SEGMENTS, asphalt));
  for (const side of [-1, 1]) {
    scene.add(makeRibbon(track.curve, 1.65, side * (track.width / 2 + 0.55), 0.034, SEGMENTS, curb, true));
    scene.add(makeRibbon(track.curve, 0.17, side * (track.width / 2 - 0.12), 0.052, SEGMENTS, line));
  }
  addStartingLine(scene, track);
  addSectorLines(scene, track);
  addPitLane(scene,track);
  addCrashBarriers(scene, track);
  addTrees(scene, track);
  addPaddock(scene, track);
  addTracksideDetails(scene, track);
  addRegionalScenery(scene, track);
}

export function createCircuit(scene, circuitId = 'apex') {
  const profile = getCircuit(circuitId);
  const points = profile.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(points, true, 'centripetal', 0.5);
  curve.arcLengthDivisions = 2000;
  const length = curve.getLength();
  const track = {
    id: profile.id,
    name: profile.name,
    region: profile.region,
    description: profile.description,
    profile,
    curve,
    length,
    width: CIRCUIT_WIDTH,
    laps: RACE_LAPS,
    sample(distance, offset = 0) {
      const fraction = ((distance % length) + length) % length / length;
      const position = curve.getPointAt(fraction);
      const tangent = curve.getTangentAt(fraction).normalize();
      const normal = new THREE.Vector3(-tangent.z, 0, tangent.x);
      position.addScaledVector(normal, offset);
      return { position, tangent, normal };
    },
    curvatureAt(distance) {
      const ahead = this.sample(distance + 8).tangent;
      const behind = this.sample(distance - 8).tangent;
      const cross = behind.x * ahead.z - behind.z * ahead.x;
      const dot = behind.x * ahead.x + behind.z * ahead.z;
      return Math.atan2(cross, dot) / 16;
    }
  };
  addScenery(scene, track);
  return track;
}
