import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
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


const {rig}=await fixture();let button:any;rig.model.traverse((n:any)=>{if((n.userData.name||n.name)==='Object_71')button=n;});const g=button.geometry,pos=g.attributes.position,idx=g.index;const groups=new Map();
for(let i=0;i<(idx?idx.count:pos.count);i+=3){const vs=[0,1,2].map(k=>new THREE.Vector3().fromBufferAttribute(pos,idx?idx.getX(i+k):i+k).applyMatrix4(button.matrixWorld));const n=vs[1].clone().sub(vs[0]).cross(vs[2].clone().sub(vs[0]));const area=n.length()/2;n.normalize();if(Math.abs(n.z)<.4)continue;if(n.z<0)n.negate();const zz=vs.reduce((a:number,v:any)=>a+v.z,0)/3;const key=Math.round(zz*1000)+'/'+n.toArray().map((v:number)=>Math.round(v*10)/10).join(',');const row=groups.get(key)||{area:0,center:new THREE.Vector3(),normal:n};const c=vs[0].clone().add(vs[1]).add(vs[2]).multiplyScalar(1/3);row.center.addScaledVector(c,area);row.area+=area;groups.set(key,row);}
console.log([...groups.values()].sort((a,b)=>b.area-a.area).slice(0,12).map(x=>({area:x.area,center:x.center.divideScalar(x.area).toArray(),normal:x.normal.toArray()})));

