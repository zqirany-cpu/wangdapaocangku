import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {writeFileSync} from 'node:fs';
// @ts-expect-error three has no declaration package in this project.
import * as THREE from 'three';
// @ts-expect-error three has no declaration package in this project.
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {applyPocketPose,createCalibratedPoses,createPocketCameraRig} from '../src/components/pocket-camera/PocketCameraRig.ts';
import {PocketStabilizer} from '../src/components/pocket-camera/PocketStabilizer.ts';
const calibratedUrl=new URL('../public/local-models/pocket3-tilt-calibrated.glb',import.meta.url);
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


async function fixture(name: 'ReadyPose'|'SelfiePose'|'ShutdownPose'='ReadyPose') {
 const rig=await loadRig(); const poses=createCalibratedPoses(rig);const base=poses[name];
 const body=new THREE.Group();body.add(rig.model);applyPocketPose(rig,base);body.updateWorldMatrix(true,true);
 const controller=new PocketStabilizer(rig,body,poses.ReadyPose);controller.step(0,base,true,true);
 return {rig,body,controller,base,poses};
}


const rows=[];
for(const mode of ['ReadyPose','SelfiePose'] as const)for(const aim of [[0,0],[-20,-15],[-20,15],[20,-15],[20,15]])for(const angles of [[0,0],[-15,-8],[-15,8],[15,-8],[15,8]]){
 const {rig,base,controller}=await fixture(mode);controller.aim={panDeg:aim[0],tiltDeg:aim[1]};
 // Establish the selected optical goal through the same joystick path, then hold exact boundary offsets.
 controller.setJoystick(.13,.13);controller.step(0,base,true,true);controller.setJoystick(0,0);
 controller.test(angles[0],angles[1]);let sample;for(let i=0;i<240;i++)sample=controller.step(1/120,base,true,true);
 rows.push({mode,aim,bodyRoll:sample!.bodyRoll,bodyPitch:sample!.bodyPitch,error:sample!.errorDeg,roll:base.rollDeg+sample!.compensation.rollDeg,tilt:base.tiltDeg+controller.aim.tiltDeg+sample!.compensation.tiltDeg});
}
writeFileSync('.local/pocket-final-before-20261211/compensation-cases.json',JSON.stringify(rows,null,2));

