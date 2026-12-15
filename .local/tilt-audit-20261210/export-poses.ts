import fs from 'node:fs';import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';import * as THREE from 'three';import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';import {createPocketCameraRig,createCalibratedPoses,applyPocketPose} from '../../apps/site/src/components/pocket-camera/PocketCameraRig.ts';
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


const gltf=await loadGeometry(new URL('../../content/media/models/pocket3-tilt-calibrated.glb',import.meta.url));const rig=createPocketCameraRig(gltf.scene,gltf.asset.extras.pocketTiltBinding);const poses=createCalibratedPoses(rig);const meshes=[];gltf.scene.traverse(n=>{if(n.isMesh)meshes.push(n)});
const geometry=meshes.map(n=>({name:n.name,vertices:Array.from(n.geometry.attributes.position.array),uvs:Object.fromEntries(Object.entries(n.geometry.attributes).filter(([name])=>name.startsWith("uv")).map(([name,a])=>[name,Array.from(a.array)])),indices:Array.from(n.geometry.index.array)}));
const sample=(pose)=>{applyPocketPose(rig,pose);gltf.scene.updateWorldMatrix(true,true);return meshes.map(n=>n.matrixWorld.toArray());};
const ease=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;const progress=(t,a,b)=>ease(Math.max(0,Math.min(1,(t-a)/(b-a))));
const sequences={};
for(const type of ['startup','selfie']){let frames=[];const duration=type==='startup'?3:2.3;for(let i=0;i<Math.ceil(duration*24);i++){let t=i/24,p;if(type==='startup'){p={...poses.ShutdownPose,tiltDeg:poses.ReadyPose.tiltDeg*progress(t,1.634,1.967),screenDeg:90*progress(t,1.067,1.4),panDeg:90*(1-progress(t,1.634,1.967)),rollDeg:90*progress(t,1.667,1.967)};}else{p={...poses.ReadyPose,panDeg:-180*progress(t,.5,1.43)};}frames.push({matrices:sample(p),light:type==='selfie'||t>=2.1});}sequences[type]=frames;}
fs.mkdirSync('docs/pocket3-poses',{recursive:true});fs.writeFileSync('.local/tilt-audit-20261210/render-poses.json',JSON.stringify({geometry,poses,staticFrames:Object.fromEntries(Object.entries(poses).map(([n,p])=>[n,{matrices:sample(p),light:n!=='ShutdownPose'}])),sequences}));console.log(poses);
