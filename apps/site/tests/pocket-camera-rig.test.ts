import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
// @ts-expect-error three has no declaration package in this project.
import * as THREE from 'three';
// @ts-expect-error three has no declaration package in this project.
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  applyAngle, applyPocketPose, createCalibratedPoses, createPocketCameraRig,
  findPocketNode, signedAngleDegrees, type PocketTiltMetadata
} from '../src/components/pocket-camera/PocketCameraRig.ts';

const sourceUrl = new URL('../../../content/media/models/pocket3-rigged.glb', import.meta.url);
const calibratedUrl = new URL('../public/local-models/pocket3-tilt-calibrated.glb', import.meta.url);
const near = (actual: number, expected: number, tolerance = 1e-6) =>
  assert(Math.abs(actual - expected) < tolerance, `${actual} differs from ${expected}`);

function unpack(bytes: Buffer): { json: any; bin: Buffer } {
  assert.equal(bytes.readUInt32LE(0), 0x46546c67);
  const jsonLength = bytes.readUInt32LE(12);
  return { json: JSON.parse(bytes.subarray(20, 20 + jsonLength).toString()), bin: bytes.subarray(28 + jsonLength) };
}

// Remove only texture references in memory so Node can load real geometry without a browser DOM.
// Production GLB bytes, geometry, transforms and binding metadata stay unchanged.
async function loadGeometry(url: URL) {
  const { json, bin } = unpack(readFileSync(url));
  delete json.materials; delete json.textures; delete json.images; delete json.samplers;
  for (const mesh of json.meshes) for (const primitive of mesh.primitives) delete primitive.material;
  const encoded = Buffer.from(JSON.stringify(json));
  const padded = Buffer.alloc((encoded.length + 3) & ~3, 32); encoded.copy(padded);
  const bytes = Buffer.alloc(28 + padded.length + bin.length);
  bytes.writeUInt32LE(0x46546c67, 0); bytes.writeUInt32LE(2, 4); bytes.writeUInt32LE(bytes.length, 8);
  bytes.writeUInt32LE(padded.length, 12); bytes.writeUInt32LE(0x4e4f534a, 16); padded.copy(bytes, 20);
  bytes.writeUInt32LE(bin.length, 20 + padded.length); bytes.writeUInt32LE(0x004e4942, 24 + padded.length);
  bin.copy(bytes, 28 + padded.length);
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  gltf.scene.updateWorldMatrix(true, true);
  return gltf;
}

async function loadRig() {
  const gltf = await loadGeometry(calibratedUrl);
  return createPocketCameraRig(gltf.scene, gltf.asset.extras.pocketTiltBinding);
}

test('signed joint angles derive both calibrated poses without a 180 degree shortcut', () => {
  near(signedAngleDegrees([0, 0, 1], [1, 0, 0], [0, 1, 0]), 90);
  near(signedAngleDegrees([0, 1, 0], [-1, 0, 0], [0, 0, 1]), 90);
  near(signedAngleDegrees([0, 1, 0], [1, 0, 0], [0, 0, 1]), -90);
  assert.throws(() => signedAngleDegrees([0, 0, 0], [1, 0, 0], [0, 1, 0]), /parallel/);
  assert.throws(() => signedAngleDegrees([0, 1, 0], [1, 0, 0], [0, 0, 0]), /zero/);
});

test('missing or invalid calibrated binding data fails instead of guessing a mechanical axis', async () => {
  const gltf = await loadGeometry(sourceUrl);
  assert.throws(() => createPocketCameraRig(gltf.scene, undefined), /missing/);
  const metadata: PocketTiltMetadata = {
    version: 1, pivotNode: 'TiltPivot', axisLocal: [0, -1, 0],
    shaftCenterWorld: [-.002890539444, 1.26702398647, -.119452475031],
    shaftDirectionWorld: [0, 1, 0], rotorRootName: 'Cam Rotate_12', fixedRootName: 'Cam tilt_18'
  };
  assert.throws(() => createPocketCameraRig(gltf.scene, { ...metadata, axisLocal: [0, 2, 0] }), /unit/);
  assert.throws(() => createPocketCameraRig(gltf.scene, { ...metadata, pivotNode: 'missing' }), /found 0/);
});

test('working optical pose is distinct from the imported stowed rotor baseline', async () => {
  const rig = await loadRig();
  const { ShutdownPose, ReadyPose } = createCalibratedPoses(rig, [-1, 0, 0]);
  near(ShutdownPose.panDeg, 90, 1e-4); near(ShutdownPose.rollDeg, 0, 1e-4);
  assert.equal(ShutdownPose.tiltDeg, 0); assert.equal(ShutdownPose.screenDeg, 0);
  near(ReadyPose.panDeg, 0, 1e-4); near(ReadyPose.rollDeg, 90, 1e-4);
  assert(ReadyPose.tiltDeg > 180 && ReadyPose.tiltDeg < 182); assert.equal(ReadyPose.screenDeg, 90);
  const sourceShaft = new THREE.Vector3(...rig.metadata.shaftDirectionWorld);
  const localShaft = sourceShaft.clone().transformDirection(rig.tilt.node.matrixWorld.clone().invert());
  applyPocketPose(rig, ReadyPose); rig.model.updateWorldMatrix(true, true);
  const readyShaft = localShaft.transformDirection(rig.tilt.node.matrixWorld);
  assert(readyShaft.distanceTo(new THREE.Vector3(-1, 0, 0)) < 1e-5);
});

test('all angles are offsets from imported base quaternions and never translate a joint', async () => {
  const rig = await loadRig();
  for (const binding of [rig.pan, rig.roll, rig.tilt, rig.screen]) {
    const q = binding.node.quaternion.clone(), p = binding.node.position.clone(), s = binding.node.scale.clone();
    for (const degrees of [-30, -20, 20, 30, 0]) {
      applyAngle(binding, degrees);
      const expected = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(binding.axisLocal, degrees * Math.PI / 180));
      binding.node.quaternion.toArray().forEach((value: number, index: number) => near(value, expected.toArray()[index], 1e-12));
      assert(binding.node.position.equals(p)); assert(binding.node.scale.equals(s));
      assert(binding.baseQuaternion.equals(q));
    }
    assert(binding.node.quaternion.equals(q));
    assert.throws(() => applyAngle(binding, NaN), /finite/);
  }
  assert.deepEqual(rig.pan.axisLocal.toArray(), [0, 1, 0]);
  assert.deepEqual(rig.roll.axisLocal.toArray(), [0, 0, 1]);
  assert.deepEqual(rig.screen.axisLocal.toArray(), [0, 0, -1]);
  assert(rig.tilt.axisLocal.distanceTo(new THREE.Vector3(...rig.metadata.axisLocal)) < 1e-6);
});

test('both physical shaft ends remain at their fixed contacts for all five required Tilt angles', async () => {
  const rig = await loadRig();
  const poses = createCalibratedPoses(rig);
  const canonical = { panDeg: 0, rollDeg: 0, tiltDeg: 0, screenDeg: 0 };
  const center = new THREE.Vector3(...rig.metadata.shaftCenterWorld);
  const witnesses = [1.13116605, 1.40288192].map(y => new THREE.Vector3(center.x, y, center.z));
  const movingLocal = witnesses.map(v => rig.movingRoot.worldToLocal(v.clone()));
  const fixedLocal = witnesses.map(v => rig.fixedRoot.worldToLocal(v.clone()));
  for (const pose of [canonical, poses.ReadyPose, { ...poses.ReadyPose, panDeg: 23, rollDeg: 77 }]) {
    applyPocketPose(rig, pose); rig.model.updateWorldMatrix(true, true);
    for (const degrees of [-30, -20, 0, 20, 30]) {
      applyAngle(rig.tilt, pose.tiltDeg + degrees); rig.model.updateWorldMatrix(true, true);
      movingLocal.forEach((v, index) => {
        const moving = rig.movingRoot.localToWorld(v.clone());
        const fixed = rig.fixedRoot.localToWorld(fixedLocal[index].clone());
        assert(moving.distanceTo(fixed) < 1e-6, `Tilt ${degrees}: shaft end ${index} separated by ${moving.distanceTo(fixed)}`);
      });
    }
  }
});

test('the measured end-plane seams retain their original tiny gaps instead of claiming zero separation', async () => {
  const rig = await loadRig();
  const metadata = rig.metadata as PocketTiltMetadata & { contactWitnesses: {
    fixedNode: string; movingNode: string; fixedPointLocal: number[]; movingPointLocal: number[]; baselineAxialGap: number;
  }[] };
  const witnesses = metadata.contactWitnesses;
  assert.equal(witnesses.length, 2);
  const { ReadyPose } = createCalibratedPoses(rig);
  for (const pose of [{ panDeg: 0, rollDeg: 0, tiltDeg: 0, screenDeg: 0 }, ReadyPose]) {
    applyPocketPose(rig, pose);
    for (const degrees of [-30, -20, 0, 20, 30]) {
      applyAngle(rig.tilt, pose.tiltDeg + degrees); rig.model.updateWorldMatrix(true, true);
      for (const witness of witnesses) {
        const fixed = findPocketNode(rig.model, witness.fixedNode).localToWorld(new THREE.Vector3(...witness.fixedPointLocal));
        const moving = findPocketNode(rig.model, witness.movingNode).localToWorld(new THREE.Vector3(...witness.movingPointLocal));
        near(fixed.distanceTo(moving), witness.baselineAxialGap, 2e-7);
      }
    }
  }
});

test('calibrated zero pose preserves the original world geometry and Pan Roll Screen transforms', async () => {
  const original = await loadGeometry(sourceUrl);
  const calibrated = await loadRig();
  for (const name of ['PanPivot', 'RollPivot', 'ScreenPivot']) {
    const before = findPocketNode(original.scene, name), after = findPocketNode(calibrated.model, name);
    assert(before.position.equals(after.position), name + ' position changed');
    assert(before.quaternion.equals(after.quaternion), name + ' rest quaternion changed');
    assert(before.scale.equals(after.scale), name + ' scale changed');
  }
  // Object_37 and Object_8 have the explicitly documented inner-lip clearance correction.
  original.scene.traverse((before: any) => {
    if (!before.isMesh || ['Object_37', 'Object_8'].includes(before.name)) return;
    const after = findPocketNode(calibrated.model, before.userData.name || before.name);
    const p = before.geometry.attributes.position, q = after.geometry.attributes.position;
    assert.equal(q.count, p.count);
    for (let index = 0; index < p.count; index++) {
      const a = new THREE.Vector3().fromBufferAttribute(p, index).applyMatrix4(before.matrixWorld);
      const b = new THREE.Vector3().fromBufferAttribute(q, index).applyMatrix4(after.matrixWorld);
      assert(a.distanceTo(b) < 2e-6, before.name + ' zero pose geometry moved');
    }
  });
});

test('original GLBs remain byte-identical and the calibrated copy retains materials and hierarchy', () => {
  const originalBytes = readFileSync(sourceUrl);
  assert.equal(createHash('sha256').update(originalBytes).digest('hex'), '89bca327d9d2bebd91f679969c624001ec0df8b77e72ebc7593ce9628dc81602');
  const { json: before } = unpack(originalBytes), { json: after } = unpack(readFileSync(calibratedUrl));
  assert.deepEqual(after.materials, before.materials);
  assert.deepEqual(after.textures, before.textures); assert.deepEqual(after.images, before.images);
  assert.deepEqual(after.meshes.map((mesh: any, i: number) => ({ ...mesh, primitives: mesh.primitives.map((p: any, k: number) => ({...p, material: before.meshes[i].primitives[k].material})) })), before.meshes); assert.equal(after.nodes.length, before.nodes.length);
  for (let index = 0; index < before.nodes.length; index++) {
    assert.deepEqual(after.nodes[index].children, before.nodes[index].children);
    assert.equal(after.nodes[index].name, before.nodes[index].name);
  }
});

test('binary edits are restricted to documented connector and inner-lip POSITION vertices', () => {
  const before = unpack(readFileSync(sourceUrl)), after = unpack(readFileSync(calibratedUrl));
  assert(after.bin.length >= before.bin.length);
  const accessor = before.json.accessors[935], view = before.json.bufferViews[accessor.bufferView];
  assert.equal(accessor.componentType, 5126); assert.equal(accessor.type, 'VEC3');
  const vertexIndices = [9, 10, 11, 60, 61, 62, 63, 64, 74, 75, 220, 221, 222, 264, 265, 266, 267, 268, 279, 280];
  const allowed = new Set<number>();
  for (const vertex of vertexIndices) {
    const offset = view.byteOffset + (accessor.byteOffset || 0) + vertex * (view.byteStride || 12);
    for (let byte = offset; byte < offset + 12; byte++) allowed.add(byte);
  }
  const seat = JSON.parse(readFileSync(new URL('../../../.local/tilt-audit-20261210/roll-seat-edits.json', import.meta.url), 'utf8'));
  const seatAccessor = before.json.accessors[959], seatView = before.json.bufferViews[seatAccessor.bufferView];
  for (const vertex of seat.vertices) {
    assert(vertex.before[2] > .107); near(vertex.after[2], .107, 1e-6);
    near(vertex.before[0], vertex.after[0], 1e-8); near(vertex.before[1], vertex.after[1], 1e-8);
    const offset = seatView.byteOffset + (seatAccessor.byteOffset || 0) + vertex.i * (seatView.byteStride || 12);
    for (let byte = offset; byte < offset + 12; byte++) allowed.add(byte);
  }
  const fullLip = JSON.parse(readFileSync(new URL('../../../.local/tilt-audit-20261210/full-lip-edits.json', import.meta.url), 'utf8'));
  for (const vertex of fullLip.vertices) {
    const offset = view.byteOffset + (accessor.byteOffset || 0) + vertex.i * (view.byteStride || 12);
    for (let byte = offset; byte < offset + 12; byte++) allowed.add(byte);
  }
  let edits = 0;
  for (let byte = 0; byte < before.bin.length; byte++) {
    if (before.bin[byte] === after.bin[byte]) continue;
    assert(allowed.has(byte), 'Unapproved geometry, normals, UVs, indices or texture byte changed: ' + byte);
    edits++;
  }
  assert(edits > 102);
  assert.deepEqual(after.json.bufferViews.slice(0, before.json.bufferViews.length), before.json.bufferViews);
  assert.deepEqual(readFileSync(new URL('../../../content/media/models/pocket3-tilt-calibrated.glb', import.meta.url)), readFileSync(calibratedUrl));
});


test('selfie is a separate upright pose facing the operator and never the startup target', async () => {
  const rig = await loadRig(); const { ShutdownPose, ReadyPose, SelfiePose } = createCalibratedPoses(rig);
  near(ShutdownPose.screenDeg, 0); near(ReadyPose.panDeg, 0); near(SelfiePose.panDeg, -180);
  near(SelfiePose.rollDeg, ReadyPose.rollDeg); near(SelfiePose.tiltDeg, ReadyPose.tiltDeg); near(SelfiePose.screenDeg, 90);
});


test('three poses orient the real optical direction independently of the motor end cap', async () => {
  const rig = await loadRig(); const poses = createCalibratedPoses(rig);
  const localA = new THREE.Vector3();
  const localB = new THREE.Vector3(1, 0, 0);
  for (const [name, expected] of [['ShutdownPose', [1,0,0]], ['ReadyPose', [0,0,-1]], ['SelfiePose', [0,0,1]]] as const) {
    applyPocketPose(rig, poses[name]); rig.model.updateWorldMatrix(true, true);
    const direction = rig.movingRoot.localToWorld(localB.clone()).sub(rig.movingRoot.localToWorld(localA.clone())).normalize();
    assert(direction.dot(new THREE.Vector3(...expected)) > (name === "ShutdownPose" ? .999 : .99999), name + ' faces the wrong direction');
  }
});
