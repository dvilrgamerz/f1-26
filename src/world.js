import * as THREE from 'three';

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
      const p = track.sample((i + 0.5) * track.length / count, side * (track.width / 2 + 6.3));
      dummy.position.copy(p.position);
      dummy.position.y = 0.7;
      dummy.rotation.y = -Math.atan2(p.tangent.z, p.tangent.x);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      mesh.setColorAt(idx, i % 4 < 2 ? white : red);
      idx++;
    }
  }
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
  const n = 164;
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

function addScenery(scene, track) {
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1800, 1800),
    new THREE.MeshStandardMaterial({ color: '#4f864d', roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.12;
  ground.receiveShadow = true;
  scene.add(ground);
  const detail = new THREE.MeshStandardMaterial({ color: '#456b4b', roughness: 1, side: THREE.DoubleSide });
  const runOff = new THREE.MeshStandardMaterial({ color: '#5b676a', roughness: 1, side: THREE.DoubleSide });
  const asphalt = new THREE.MeshStandardMaterial({ color: '#292f37', roughness: 0.93, metalness: 0.03, side: THREE.DoubleSide });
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
  addCrashBarriers(scene, track);
  addTrees(scene, track);
  addPaddock(scene, track);
}

export function createCircuit(scene) {
  const points = POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(points, true, 'centripetal', 0.5);
  curve.arcLengthDivisions = 2000;
  const length = curve.getLength();
  const track = {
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
