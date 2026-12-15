import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
// @ts-expect-error three has no declaration package in this project.
import * as THREE from 'three';
// @ts-expect-error three has no declaration package in this project.
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {applyAngle,applyPocketPose,createCalibratedPoses,createPocketCameraRig} from '../src/components/pocket-camera/PocketCameraRig.ts';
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

import {PocketMechanicalInteraction,screenPush,screenSnap} from '../src/components/pocket-camera/PocketMechanicalInteraction.ts';
test('screen left push and reverse snap use a 35 degree threshold',()=>{
 assert.equal(screenPush(0,-40),57.6);assert.equal(screenSnap(0,54),90);
 assert.equal(screenPush(0,-3),0);assert.equal(screenPush(90,0,-3),90);assert.equal(screenSnap(0,34),0);assert.equal(screenSnap(90,56),90);
 assert.equal(screenSnap(90,55),0);assert.equal(screenPush(90,0,-80),0);
});
async function inputFixture(screenInput?: PocketPlayback, blank?: () => void) {
 const f=await fixture();const listeners=new Map<string,any>(),windowListeners=new Map<string,any>();let captured:number|null=null;
 Object.defineProperty(globalThis,'window',{configurable:true,value:{addEventListener:(name:string,fn:any)=>windowListeners.set(name,fn),removeEventListener:(name:string)=>windowListeners.delete(name)}});
 const canvas={focus:()=>{},getBoundingClientRect:()=>({left:0,top:0,width:800,height:600}),addEventListener:(name:string,fn:any)=>listeners.set(name,fn),removeEventListener:(name:string)=>listeners.delete(name),setPointerCapture:(id:number)=>{captured=id;},hasPointerCapture:(id:number)=>captured===id,releasePointerCapture:()=>{captured=null;}} as unknown as HTMLCanvasElement;
 const camera=new THREE.PerspectiveCamera(28,800/600,.01,20);camera.position.set(0,.7,3);camera.lookAt(0,.7,0);camera.updateMatrixWorld(true);
 let toggles=0,photos=0,screen=90;const ui={mode:true,phase:'ready'};
 const input=new PocketMechanicalInteraction(canvas,f.rig,camera,f.controller,{screenInput,blank,state:()=>ui,markers:()=>[],screen:()=>screen,screenMove:(a:number)=>{screen=a;},screenEnd:(a:number)=>{screen=a;},stopScreenAnimation:()=>{},toggleFacing:()=>{toggles++;},capture:()=>{photos++;}});
 let time=0;
 const dispatch=(type:string,point:any,id=1)=>listeners.get(type)({type,pointerId:id,button:0,clientX:point.x,clientY:point.y,timeStamp:time+=70,preventDefault(){},stopImmediatePropagation(){}});
 const at=(v:any)=>{const p=v.clone().project(camera);return {x:(p.x+1)*400,y:(1-p.y)*300};};
 return {...f,input,dispatch,at,listeners,windowListeners,ui,counts:()=>({toggles,photos,captured})};
}
test('real controls distinguish double click, rate drag, shutter, body, cancellation and shutdown',async()=>{
 const f=await inputFixture();const left=f.at(new THREE.Vector3(-.0873,.27804,.15)),right=f.at(new THREE.Vector3(.07168,.26453,.14));
 const click=(p:any)=>{f.dispatch('pointerdown',p);f.dispatch('pointerup',p);};
 click(left);click(left);assert.equal(f.counts().toggles,1);
 f.dispatch('pointerdown',left);f.dispatch('pointermove',{x:left.x+30,y:left.y-24});
 for(let i=0;i<100;i++){f.controller.step(1/120,f.base,true,true);f.input.step(1/120);}
 assert(Math.abs(f.controller.aim.panDeg)>5&&f.controller.aim.tiltDeg>5);
 f.dispatch('pointerup',{x:left.x+30,y:left.y-24});assert.deepEqual(f.controller.joystick,{x:0,y:0});assert.equal(f.counts().toggles,1);
 const aim={...f.controller.aim};for(let i=0;i<100;i++)f.controller.step(1/120,f.base,true,true);assert.deepEqual(f.controller.aim,aim);
 click(right);assert.equal(f.counts().photos,1);
 f.dispatch('pointerdown',right);f.dispatch('pointercancel',right);assert.equal(f.counts().photos,1);assert(!f.input.busy);assert.equal(f.counts().captured,null);assert.equal(f.controller.bodyRoll,0);assert.equal(f.controller.bodyPitch,0);
 f.dispatch('pointerdown',left);f.dispatch('pointermove',{x:left.x+40,y:left.y});f.windowListeners.get('blur')();assert(!f.input.busy);assert.equal(f.counts().captured,null);assert.deepEqual(f.controller.joystick,{x:0,y:0});
 f.ui.phase='off';click(right);click(left);click(left);assert.equal(f.counts().photos,1);assert.equal(f.counts().toggles,1);
 f.input.dispose();assert.equal(f.listeners.size,0);assert.equal(f.windowListeners.size,0);
});
test('shutter accent uses the real button surface and moves with its press',async()=>{
 const f=await inputFixture();let button:any;f.rig.model.traverse((n:any)=>{if((n.userData.name||n.name)==='Object_71')button=n;});
 assert(!f.rig.model.getObjectByName('PreviewShutterRing'));const position=button.position.clone(),geometry=button.geometry,material=button.material;
 const point=f.at(new THREE.Vector3(.07168,.26453,.14));f.dispatch('pointerdown',point);f.input.step(1/60);
 assert(button.position.distanceTo(position)>0);assert.equal(button.geometry,geometry);assert.equal(button.material,material);assert.equal(button.children.length,0);
 f.dispatch('pointerup',point);f.input.step(1/60);assert(button.position.equals(position));f.input.dispose();assert.notEqual(button.material,material);
});

import {PocketPlayback} from '../src/components/pocket-camera/PocketPlayback.ts';
test('real display ray hits lock inner playback apart from bezel rotation and all mechanical joints',async()=>{
 const playback=new PocketPlayback({albums:[],photos:[]});const f=await inputFixture(playback);
 applyAngle(f.rig.screen,0);f.rig.model.updateWorldMatrix(true,true);
 const display=new THREE.Mesh(new THREE.PlaneGeometry(.259,.454),new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));display.name='ReferenceScreenReadout';
 const local=f.rig.screen.node.matrixWorld.clone().invert().multiply(new THREE.Matrix4().makeTranslation(0,.64888,.1409));local.decompose(display.position,display.quaternion,display.scale);f.rig.screen.node.add(display);
 applyAngle(f.rig.screen,90);f.rig.model.updateWorldMatrix(true,true);
 const at=(u:number,v:number)=>f.at(display.localToWorld(new THREE.Vector3((v-.5)*.259,(u-.5)*.454,0)));
 const quaternions=[f.rig.pan,f.rig.tilt,f.rig.roll,f.rig.screen].map(axis=>axis.node.quaternion.clone());
 const projection=f.input.screenContentPolygon({x:.12,y:.2,width:.5,height:.4});
 const expected=[at(.12,.2),at(.62,.2),at(.62,.6),at(.12,.6)];
 projection.forEach((point,i)=>{assert(Math.abs(point.x-expected[i].x)<1e-8);assert(Math.abs(point.y-expected[i].y)<1e-8);});
 const start=at(.12,.5),end=at(.7,.5);f.dispatch('pointerdown',start);f.dispatch('pointermove',end);f.dispatch('pointerup',end);
 for(let i=0;i<60;i++)playback.step(1/120,false);assert.equal(playback.mode,'photo');assert(!f.input.busy);
 [f.rig.pan,f.rig.tilt,f.rig.roll,f.rig.screen].forEach((axis,i)=>assert(axis.node.quaternion.equals(quaternions[i])));
 playback.viewfinder();const edge=at(.99,.5);f.dispatch('pointerdown',edge);f.dispatch('pointermove',{x:edge.x,y:edge.y-65});f.dispatch('pointerup',{x:edge.x,y:edge.y-65});
 assert.equal(playback.mode,'viewfinder');assert.equal(f.controller.bodyRoll,0);assert.equal(f.controller.bodyPitch,0);f.input.dispose();
});


test('production blank hits exit only outside real geometry and remain disabled during transitions',async()=>{
 let exits=0;const f=await inputFixture(undefined,()=>{exits++;});
 const blank={x:0,y:0};f.dispatch('pointerdown',blank);assert.equal(exits,0);f.dispatch('pointerup',blank);assert.equal(exits,1);assert.equal(f.counts().captured,null);
 const shutter=f.at(new THREE.Vector3(.07168,.26453,.14));f.dispatch('pointerdown',shutter);f.dispatch('pointerup',shutter);assert.equal(exits,1);assert.equal(f.counts().photos,1);
 for(const phase of ['booting','switching','paused']){f.ui.phase=phase;f.dispatch('pointerdown',blank);}assert.equal(exits,1);
 f.ui.phase='off';f.dispatch('pointerdown',blank);f.dispatch('pointerup',blank);assert.equal(exits,2);
 f.input.dispose();assert.equal(f.listeners.size,0);assert.equal(f.windowListeners.size,0);
});
