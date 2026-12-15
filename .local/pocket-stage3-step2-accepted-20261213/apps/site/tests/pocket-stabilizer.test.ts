import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import test from 'node:test';
// @ts-expect-error three has no declaration package in this project.
import * as THREE from 'three';
// @ts-expect-error three has no declaration package in this project.
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {applyPocketPose,createCalibratedPoses,createPocketCameraRig} from '../src/components/pocket-camera/PocketCameraRig.ts';
import {PocketStabilizer,solveStabilization,classifyHandheldHit} from '../src/components/pocket-camera/PocketStabilizer.ts';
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
 const controller=new PocketStabilizer(rig,body,poses.ReadyPose);controller.step(0,base,name!=='ShutdownPose',true);
 return {rig,body,controller,base,poses};
}
for(const mode of ['ReadyPose','SelfiePose'] as const) {
 test(mode+' compensates combined body angles using existing pivots',async()=>{
  const {rig,controller,base}=await fixture(mode);
  const positions:any[]=[];rig.model.traverse((node:any)=>positions.push([node,node.position.clone(),node.scale.clone()]));
  for(const [roll,pitch] of [[-15,-8],[-15,8],[15,-8],[15,8],[0,8],[15,0]]) {
   controller.test(roll,pitch);let result;
   for(let i=0;i<180;i++)result=controller.step(1/120,base,true,true);
   assert(result!.errorDeg<.03,JSON.stringify(result));
   assert(Math.abs(result!.bodyRoll)<=15&&Math.abs(result!.bodyPitch)<=8);
   assert(Math.abs(result!.compensation.panDeg)<=25.001);
  }
  for(const [node,position,scale] of positions){assert(node.position.equals(position));assert(node.scale.equals(scale));}
  assert.equal(base.panDeg,mode==='ReadyPose'?0:-180);
 });
 test(mode+' damping returns the body without repeated oscillation',async()=>{
  const {controller,base}=await fixture(mode);controller.test(15,8);
  for(let i=0;i<180;i++)controller.step(1/120,base,true,true);
  controller.release();let previous=15,result;
  for(let i=0;i<300;i++){result=controller.step(1/120,base,true,true);assert(result.bodyRoll<=previous+.001);assert(result.bodyRoll>=-.001);previous=result.bodyRoll;}
  assert(Math.abs(result!.bodyRoll)<.001);assert(result!.errorDeg<.01);
 });
}
test('disabled stabilization follows body orientation; enabled stabilization retains the target',async()=>{
 const {controller,base}=await fixture();controller.test(15,8);let off,on;
 for(let i=0;i<180;i++)off=controller.step(1/120,base,true,false);
 for(let i=0;i<180;i++)on=controller.step(1/120,base,true,true);
 assert(off!.errorDeg>15);assert(on!.errorDeg<.03);
 console.log('comparison: off',off!.errorDeg,'on',on!.errorDeg);
});
test('moving lens orientation remains stable while its position is free to follow the mechanism',async()=>{
 const {rig,controller,base}=await fixture();const before=rig.movingRoot.getWorldPosition(new THREE.Vector3());controller.test(15,8);
 for(let i=0;i<180;i++)controller.step(1/120,base,true,true);
 assert(before.distanceTo(rig.movingRoot.getWorldPosition(new THREE.Vector3()))>.01);
});
test('shutdown and transition gates clear all body motion and preserve the accepted pose',async()=>{
 const {rig,controller,base,poses,body}=await fixture();controller.test(15,8);for(let i=0;i<30;i++)controller.step(1/60,base,true,true);
 const result=controller.step(1/60,poses.ShutdownPose,false,true);assert.equal(result.bodyRoll,0);assert(body.quaternion.equals(new THREE.Quaternion()));
 const expected=await fixture('ShutdownPose');assert(rig.movingRoot.getWorldQuaternion(new THREE.Quaternion()).angleTo(expected.rig.movingRoot.getWorldQuaternion(new THREE.Quaternion()))<.001);
});
test('automatic demonstration stays smooth with sub-degree response and bounded body motion',async()=>{
 const {controller,base}=await fixture('SelfiePose');controller.startDemo();let maxError=0;
 for(let i=0;i<600;i++){const r=controller.step(1/120,base,true,true);maxError=Math.max(maxError,r.errorDeg);assert(Math.abs(r.bodyRoll)<=15);assert(Math.abs(r.bodyPitch)<=8);}
 console.log('demo maximum error',maxError);assert(maxError<1.5);
});
test('accepted rig and model hashes are unchanged',()=>{
 const accepted=[
  [new URL('../../../content/media/models/pocket3-tilt-calibrated.glb',import.meta.url),'1E393FBED09A4F8E69DB53A998B67F2AED83148F86B64A2890FB4CE77DBAA592'],
  [new URL('../src/components/pocket-camera/PocketCameraRig.ts',import.meta.url),'03E6E323C2B41C7BBAADFC359111782B2D24BEB257EA505C15E8EE03D3A0D915']
 ] as const;
 for(const [url,hash] of accepted)assert.equal(createHash('sha256').update(readFileSync(url)).digest('hex').toUpperCase(),hash);
});
test('a fast captured drag released before the next frame still carries restrained inertia',async()=>{
 const {controller,base}=await fixture();controller.beginDrag();controller.drag(15,8);controller.release();let peak=0,last;
 for(let i=0;i<360;i++){last=controller.step(1/120,base,true,true);peak=Math.max(peak,Math.abs(last.bodyRoll));}
 assert(peak>1&&peak<5);assert(Math.abs(last!.bodyRoll)<.001);
});

test('unreachable orientations stop at compensation limits without invalid angles',async()=>{
 const {rig,body,base,poses}=await fixture();const target=rig.movingRoot.getWorldQuaternion(new THREE.Quaternion()).normalize();
 body.quaternion.setFromAxisAngle(new THREE.Vector3(0,1,0),THREE.MathUtils.degToRad(75));body.updateWorldMatrix(true,true);
 const offset=solveStabilization(rig,base,poses.ReadyPose,target,{panDeg:0,rollDeg:0,tiltDeg:0});
 assert(Math.abs(offset.panDeg)<=25.0001);assert(Math.abs(offset.rollDeg)<=25.0001);assert(Math.abs(offset.tiltDeg)<=20.0001);
 assert(Object.values(offset).every(Number.isFinite));
});
test('fast alternating hand motion remains bounded with stable compensation',async()=>{
 const {controller,base}=await fixture();let maximum=0;
 for(let i=0;i<600;i++){controller.drag(15*Math.sin(i/120*10),8*Math.cos(i/120*7));const r=controller.step(1/120,base,true,true);maximum=Math.max(maximum,r.errorDeg);assert(Math.abs(r.bodyRoll)<=15);assert(Math.abs(r.bodyPitch)<=8);}
 console.log('fast-motion maximum error',maximum);assert(maximum<3);
});

test('hidden debug axes and marker meshes cannot steal body or screen pointer hits',async()=>{
 const {rig}=await fixture();let body:any,screen:any,head:any;
 rig.model.traverse((node:any)=>{if(node.name==='Object_47')body=node;});
 rig.screen.node.traverse((node:any)=>{if(node.isMesh)screen=node;});
 rig.movingRoot.traverse((node:any)=>{if(node.isMesh)head=node;});
 const hidden=new THREE.Group();hidden.visible=false;const sphere=new THREE.Mesh(new THREE.SphereGeometry(.1));hidden.add(sphere);
 const axes=new THREE.AxesHelper();const shownMarker=new THREE.Group();const shownSphere=sphere.clone();shownMarker.add(shownSphere);
 assert.equal(classifyHandheldHit([{object:axes},{object:sphere},{object:body}],rig,[]),'body');
 assert.equal(classifyHandheldHit([{object:shownSphere},{object:screen}],rig,[shownMarker]),'screen');
 assert.equal(classifyHandheldHit([{object:head},{object:body}],rig,[]),null);
 assert.equal(classifyHandheldHit([],rig,[]),null);
});

test('repeated fast drags cannot accumulate drift from the selected shooting direction',async()=>{
 const {rig,controller,base}=await fixture('SelfiePose');const reference=rig.movingRoot.getWorldQuaternion(new THREE.Quaternion()).normalize();
 for(let n=0;n<40;n++){
  controller.beginDrag();controller.drag(15,8);for(let i=0;i<3;i++)controller.step(1/120,base,true,true);
  controller.release();for(let i=0;i<3;i++)controller.step(1/120,base,true,true);
 }
 controller.home();for(let i=0;i<600;i++)controller.step(1/120,base,true,true);
 assert(reference.angleTo(rig.movingRoot.getWorldQuaternion(new THREE.Quaternion()).normalize())<THREE.MathUtils.degToRad(.01));
});
for (const mode of ['ReadyPose','SelfiePose'] as const) {
 test(mode+' forward/backward compensation moves the actual optical mesh and Tilt joint at 0 ±4 ±8',async()=>{
  const {rig,body,controller,base}=await fixture(mode);
  let optics:any;rig.movingRoot.traverse((node:any)=>{if((node.userData.name||node.name)==='Object_17')optics=node;});
  assert(optics);const rest=optics.getWorldQuaternion(new THREE.Quaternion());
  const baselineJoint=rig.tilt.node.quaternion.clone();
  for(const pitch of [0,4,-4,8,-8]) {
   controller.test(0,pitch);let result;
   for(let i=0;i<240;i++)result=controller.step(1/120,base,true,true);
   rig.model.updateWorldMatrix(true,true);
   assert(THREE.MathUtils.radToDeg(rest.angleTo(optics.getWorldQuaternion(new THREE.Quaternion())))<.01);
   const delta=baselineJoint.clone().invert().multiply(rig.tilt.node.quaternion);
   const applied=THREE.MathUtils.radToDeg(2*Math.atan2(new THREE.Vector3(delta.x,delta.y,delta.z).dot(rig.tilt.axisLocal),delta.w));
   assert(Math.abs(applied-result!.compensation.tiltDeg)<.001);
   assert(Math.abs(Math.abs(applied)-Math.abs(pitch))<.01);
   if(pitch!==0)assert.equal(Math.sign(applied),Math.sign(pitch)*(mode==='ReadyPose'?1:-1));
   const relative=body.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(rig.movingRoot.getWorldQuaternion(new THREE.Quaternion()));
   const localOptics=new THREE.Vector3(1,0,0).applyQuaternion(relative);
   if(pitch!==0)assert.equal(Math.sign(localOptics.y),Math.sign(pitch)*(mode==='ReadyPose'?1:-1));
  }
 });
 test(mode+' joystick aim survives release and subsequent combined stabilization',async()=>{
  const {controller,base}=await fixture(mode);
  controller.test(9,-5);for(let i=0;i<180;i++)controller.step(1/120,base,true,true);
  controller.setJoystick(.7,-.8);let result;
  for(let i=0;i<90;i++)result=controller.step(1/120,base,true,true);
  const aim: { panDeg: number; tiltDeg: number } = {...result!.aim};const target: number[] = [...result!.target];assert(Math.abs(aim.panDeg)>5);assert(aim.tiltDeg>5);
  controller.setJoystick(0,0);controller.home();
  for(let i=0;i<180;i++)result=controller.step(1/120,base,true,true);
  assert.deepEqual(result!.aim,aim);assert.deepEqual(result!.target,target);assert(result!.errorDeg<.02);
  controller.test(-12,8);for(let i=0;i<240;i++)result=controller.step(1/120,base,true,true);
  assert(result!.errorDeg<.02);assert.deepEqual(result!.aim,aim);assert.deepEqual(result!.target,target);
 });
}
test('upper and lower outer-body anchors stay fixed and preserve internal geometry',async()=>{
 const {rig,body,controller,base}=await fixture();
 for(const [anchor,roll] of [[new THREE.Vector3(0,.97,0),-12],[new THREE.Vector3(0,.12,0),12]] as const){
  controller.reset();controller.step(0,base,true,true);controller.setAnchor(anchor);controller.test(roll,0);
  for(let i=0;i<240;i++)controller.step(1/120,base,true,true);
  assert(anchor.clone().applyMatrix4(body.matrixWorld).distanceTo(anchor)<1e-6);
  const grip=new THREE.Vector3(0,roll<0?.12:.97,0).applyMatrix4(body.matrixWorld);
  assert(grip.x>0);assert(rig.model.position.equals(new THREE.Vector3()));
 }
});
import { POCKET_CONTROL_RANGE, interpolateGimbal } from '../src/components/pocket-camera/PocketStabilizer.ts';
for(const mode of ['ReadyPose','SelfiePose'] as const) {
 test(mode+' sustained joystick reaches shared physical limits and retains the new target',async()=>{
  const {controller,base,poses}=await fixture(mode);
  for(const [x,y] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,1]]){
   controller.setJoystick(x,y);let result;
   for(let i=0;i<2400;i++)result=controller.step(1/120,base,true,true);
   const pan=base.panDeg+result!.aim.panDeg,tilt=base.tiltDeg+result!.aim.tiltDeg-poses.ReadyPose.tiltDeg;
   assert(pan>=-235&&pan<=58);assert(tilt>=-120&&tilt<=70);
   if(x)assert(Math.abs(pan-((x*(mode==='SelfiePose'?1:-1)>0)?58:-235))<.03);
   if(y)assert(Math.abs(tilt-(y<0?70:-120))<.03);
   controller.setJoystick(0,0);const aim: { panDeg: number; tiltDeg: number } = {...result!.aim};const target: number[] = [...result!.target];
   for(let i=0;i<120;i++)result=controller.step(1/120,base,true,true);
   assert.deepEqual(result!.aim,aim);assert.deepEqual(result!.target,target);assert(result!.errorDeg<.01);
  }
  assert.deepEqual(POCKET_CONTROL_RANGE.pan,[-235,58]);
 });
}
test('facing switches start at actual joints, preserve screen and body, then smoothly resume stabilization',async()=>{
 for(const screen of [0,90])for(const reverse of [false,true]){
  const {controller,rig,base,poses,body}=await fixture(reverse?'SelfiePose':'ReadyPose');
  const from={...base,screenDeg:screen};applyPocketPose(rig,from);controller.step(0,from,true,true);
  controller.setJoystick(.5,-.5);for(let i=0;i<60;i++)controller.step(1/120,from,true,true);controller.setJoystick(0,0);
  controller.test(8,4);for(let i=0;i<180;i++)controller.step(1/120,from,true,true);
  const start=controller.actualPose,bodyQ=body.quaternion.clone(),screenQ=rig.screen.node.quaternion.clone();
  const destination={...poses[reverse?'ReadyPose':'SelfiePose'],screenDeg:screen};
  controller.startFacingTransition(destination,.93);controller.step(0,from,false,true);
  assert.deepEqual(controller.actualPose,start);assert(body.quaternion.equals(bodyQ));assert(rig.screen.node.quaternion.equals(screenQ));
  let previous=start.panDeg,sign=Math.sign(destination.panDeg-start.panDeg),result;
  for(let i=0;i<112;i++){
   result=controller.step(1/120,from,false,true);const pan=controller.actualPose.panDeg;
   assert((pan-previous)*sign>=-1e-8);assert(Math.abs(pan-previous)<5);previous=pan;
   assert(rig.screen.node.quaternion.equals(screenQ));assert(body.quaternion.equals(bodyQ));
  }
  assert(!controller.transitioning);
  const endpoint=rig.movingRoot.getWorldQuaternion(new THREE.Quaternion());
  result=controller.step(1/120,destination,true,true);
  assert(THREE.MathUtils.radToDeg(endpoint.angleTo(rig.movingRoot.getWorldQuaternion(new THREE.Quaternion())))<.1);
  for(let i=0;i<240;i++)result=controller.step(1/120,destination,true,true);
  assert(result!.errorDeg<.01);assert(rig.screen.node.quaternion.equals(screenQ));
 }
});
test('single facing interpolation has continuous positive speed across former segment joins',()=>{
 const start={panDeg:0,rollDeg:90,tiltDeg:181,screenDeg:0},end={...start,panDeg:-180};
 for(const t of [1/3,2/3]){
  const a=interpolateGimbal(start,end,t-.001,0),b=interpolateGimbal(start,end,t,0),c=interpolateGimbal(start,end,t+.001,0);
  assert(Math.abs(b.panDeg-a.panDeg)>.1);assert(Math.abs((c.panDeg-b.panDeg)-(b.panDeg-a.panDeg))<.005);assert.equal(b.screenDeg,0);
 }
});
