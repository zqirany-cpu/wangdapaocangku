import fs from 'node:fs';import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';import * as THREE from 'three';import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';import {applyPocketPose,createCalibratedPoses,createPocketCameraRig} from '../../apps/site/src/components/pocket-camera/PocketCameraRig.ts';import {PocketStabilizer} from '../../apps/site/src/components/pocket-camera/PocketStabilizer.ts';const calibratedUrl=new URL('../../apps/site/public/local-models/pocket3-tilt-calibrated.glb',import.meta.url);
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

const cases=[];for(const mode of ['ReadyPose','SelfiePose']){const {controller,base}=await fixture(mode);for(const [roll,pitch] of [[-15,-8],[-15,8],[15,-8],[15,8],[0,8],[15,0]]){controller.test(roll,pitch);let sample;for(let i=0;i<180;i++)sample=controller.step(1/120,base,true,true);cases.push({mode,bodyRoll:sample.bodyRoll,bodyPitch:sample.bodyPitch,error:sample.errorDeg,roll:base.rollDeg+sample.compensation.rollDeg,tilt:base.tiltDeg+sample.compensation.tiltDeg});}controller.home();controller.startDemo();for(let i=0;i<360;i++){const sample=controller.step(1/120,base,true,true);if(i%12===0)cases.push({mode,error:sample.errorDeg,roll:base.rollDeg+sample.compensation.rollDeg,tilt:base.tiltDeg+sample.compensation.tiltDeg});}}
fs.writeFileSync('.local/stabilizer-before-20261211/compensation-cases.json',JSON.stringify(cases,null,2));console.log(cases.length);
