import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import * as T from 'three';

const audit = '.local/tilt-audit-20261210/';
const sourcePath = 'content/media/models/pocket3-rigged.glb';
const targetPaths = ['content/media/models/pocket3-tilt-calibrated.glb','apps/site/public/local-models/pocket3-tilt-calibrated.glb'];
const source = fs.readFileSync(sourcePath);
const sha = value => crypto.createHash('sha256').update(value).digest('hex');
const original = JSON.parse(source.toString('utf8',20,20+source.readUInt32LE(12)));
const doc = structuredClone(original);
let oldBin;
for (let o=12;o<source.length;) {
  const length=source.readUInt32LE(o);
  if(source.readUInt32LE(o+4)===0x004e4942) oldBin=source.subarray(o+8,o+8+length);
  o+=8+length;
}
assert(oldBin);
const bin=Buffer.from(oldBin);
const parents=new Map();
doc.nodes.forEach((n,i)=>(n.children||[]).forEach(c=>parents.set(c,i)));
function matrices(document) {
  const cache=new Map();
  function world(i) {
    if(cache.has(i)) return cache.get(i);
    const n=document.nodes[i],m=new T.Matrix4();
    if(n.matrix) m.fromArray(n.matrix);
    else m.compose(new T.Vector3(...(n.translation||[0,0,0])),new T.Quaternion(...(n.rotation||[0,0,0,1])),new T.Vector3(...(n.scale||[1,1,1])));
    if(parents.has(i)) m.premultiply(world(parents.get(i)));
    cache.set(i,m); return m;
  }
  return world;
}
const world=matrices(original);
const index=name=>{const i=doc.nodes.findIndex(n=>n.name===name);assert(i>=0,`Missing ${name}`);return i;};
const pivot=index('TiltPivot'),child=index('Cam Rotate_12'),fixed=index('Cam tilt_18');
assert.deepEqual(doc.nodes[pivot].children,[child]);
assert(!doc.nodes[pivot].matrix && !doc.nodes[pivot].rotation && !doc.nodes[pivot].scale);
const shaft=new T.Vector3(-.0028905394443248912,1.26702398647,-.1194524750306214);
const newTranslation=shaft.clone().applyMatrix4(world(parents.get(pivot)).clone().invert());
const shift=newTranslation.clone().sub(new T.Vector3(...doc.nodes[pivot].translation));
doc.nodes[pivot].translation=newTranslation.toArray();
doc.nodes[child].translation=new T.Vector3(...doc.nodes[child].translation).sub(shift).toArray();
const calibratedWorld=matrices(doc);
const axisLocal=new T.Vector3(0,-1,0).transformDirection(calibratedWorld(pivot).clone().invert()).toArray();

const trials=JSON.parse(fs.readFileSync(audit+'clearance-refine.json','utf8'));
const selected=trials.find(r=>r.selected);
assert(selected,'No dense-scan clearance candidate');
assert(selected.denseOneDegree.every(r=>r.rotorFixed.every(v=>v===0)&&r.rotorOuter.every(v=>v===0)));
const radius=selected.radius;
const cap=index('Object_37'),prim=doc.meshes[doc.nodes[cap].mesh].primitives[0];
assert.equal(doc.meshes[doc.nodes[cap].mesh].primitives.length,1);
const positionId=prim.attributes.POSITION;
const a=doc.accessors[positionId],bv=doc.bufferViews[a.bufferView];
assert.equal(a.componentType,5126); assert.equal(a.type,'VEC3'); assert(!bv.byteStride);
const offset=(bv.byteOffset||0)+(a.byteOffset||0);
const capWorld=world(cap),inv=capWorld.clone().invert();
const edits=[];
const localMin=new T.Vector3(Infinity,Infinity,Infinity),localMax=new T.Vector3(-Infinity,-Infinity,-Infinity);
const oldBounds=new T.Box3(),newBounds=new T.Box3();
const unique=new Map();
for(let i=0;i<a.count;i++) {
  const local=new T.Vector3(...[0,1,2].map(c=>oldBin.readFloatLE(offset+12*i+4*c)));
  const before=local.clone().applyMatrix4(capWorld),after=before.clone();
  oldBounds.expandByPoint(before);
  const dx=before.x-shaft.x,dz=before.z-shaft.z,r=Math.hypot(dx,dz);
  if((before.y<1.14 || before.y>1.395) && r<radius) {
    after.x=shaft.x+dx*radius/r;
    after.z=shaft.z+dz*radius/r;
    const target=after.clone().applyMatrix4(inv);
    for(let c=0;c<3;c++) bin.writeFloatLE(target.getComponent(c),offset+12*i+4*c);
    edits.push({vertexIndex:i,originalLocal:local.toArray(),revisedLocal:target.toArray(),originalWorld:before.toArray(),revisedWorld:after.toArray(),worldDisplacement:before.distanceTo(after)});
    unique.set(before.toArray().join(','),after.toArray());
  }
  const stored=new T.Vector3(...[0,1,2].map(c=>bin.readFloatLE(offset+12*i+4*c)));
  localMin.min(stored);localMax.max(stored);newBounds.expandByPoint(stored.clone().applyMatrix4(capWorld));
}
a.min=localMin.toArray();a.max=localMax.toArray();
const movingMeshNames=['Object_27','Object_29','Object_31','Object_33','Object_13','Object_15','Object_17','Object_19','Object_21','Object_23','Object_25','Object_11'];
const fixedMeshNames=['Object_35','Object_37','Object_39','Object_41','Object_8'];
const contactWitnesses=[
  {name:'bearing-a-axis-witness',fixedPlane:1.130587,movingPlane:1.1311660519368412},
  {name:'bearing-b-axis-witness',fixedPlane:1.403150,movingPlane:1.402881921002288}
].map(w=>({name:w.name,fixedNode:'Object_8',movingNode:'Object_11',fixedPointLocal:new T.Vector3(shaft.x,w.fixedPlane,shaft.z).applyMatrix4(calibratedWorld(index('Object_8')).clone().invert()).toArray(),movingPointLocal:new T.Vector3(shaft.x,w.movingPlane,shaft.z).applyMatrix4(calibratedWorld(index('Object_11')).clone().invert()).toArray(),baselineAxialGap:Math.abs(w.fixedPlane-w.movingPlane),kind:'axis-projected bearing end-plane witness, not sampled skin contact'}));
const clearance={meshName:'Object_37',positionAccessor:positionId,axisRadius:radius,changedAccessorVertices:edits.length,changedUniqueVertices:unique.size,maxWorldDisplacement:Math.max(...edits.map(e=>e.worldDisplacement)),method:'Radially relieve only two inner end-lips; retain Y, fixed C-frame Object_8, topology, normals, UVs, materials, and every other mesh. Object_37 inner-lip minimum Z retreats slightly; its X/Y bounds and maximum Z are unchanged.',verifiedAnglesDegrees:selected.denseOneDegree.map(r=>r.angle),surfaceCrossingsAllZero:true};
doc.asset.extras={...doc.asset.extras,pocketTiltBinding:{version:1,pivotNode:'TiltPivot',axisLocal,shaftCenterWorld:shaft.toArray(),shaftDirectionWorld:[0,1,0],positiveTiltWorldAxis:[0,-1,0],rotorRootName:'Cam Rotate_12',fixedRootName:'Cam tilt_18',movingMeshNames,fixedMeshNames,contactWitnesses,clearance,canonicalPose:'Original exported parked pose preserved; runtime Shutdown/Ready calibration is separate.'}};

let maxUneditedMatrixDelta=0;
for(let i=0;i<doc.nodes.length;i++) {
  if(i===pivot) continue;
  for(let c=0;c<16;c++) maxUneditedMatrixDelta=Math.max(maxUneditedMatrixDelta,Math.abs(world(i).elements[c]-calibratedWorld(i).elements[c]));
}
assert(maxUneditedMatrixDelta<1e-12);
for(const name of ['PanPivot','RollPivot','ScreenPivot']) assert.deepEqual(doc.nodes[index(name)],original.nodes[index(name)]);
const diffs=[];
function diff(a,b,path='') {
  if(JSON.stringify(a)===JSON.stringify(b)) return;
  if(a!==null && b!==null && typeof a==='object' && typeof b==='object') {
    for(const k of new Set([...Object.keys(a),...Object.keys(b)])) diff(a[k],b[k],path?path+'.'+k:k);
  } else diffs.push(path);
}
diff(original,doc);
const expected=new Set([`nodes.${pivot}.translation`,`nodes.${child}.translation`,`accessors.${positionId}.min`,`accessors.${positionId}.max`,'asset.extras']);
for(const p of diffs) assert([...expected].some(e=>p===e||p.startsWith(e+'.')),`Unexpected JSON change ${p}`);
const changedBinBytes=[];
for(let i=0;i<bin.length;i++) if(bin[i]!==oldBin[i]) changedBinBytes.push(i);
assert(changedBinBytes.every(i=>i>=offset&&i<offset+a.count*12));
const rawJson=Buffer.from(JSON.stringify(doc));
const json=Buffer.alloc(Math.ceil(rawJson.length/4)*4,32);rawJson.copy(json);
const result=Buffer.alloc(12+8+json.length+8+bin.length);
result.writeUInt32LE(0x46546c67,0);result.writeUInt32LE(2,4);result.writeUInt32LE(result.length,8);
result.writeUInt32LE(json.length,12);result.writeUInt32LE(0x4e4f534a,16);json.copy(result,20);
const binOffset=20+json.length;result.writeUInt32LE(bin.length,binOffset);result.writeUInt32LE(0x004e4942,binOffset+4);bin.copy(result,binOffset+8);
for(const path of targetPaths) fs.writeFileSync(path,result);
assert.equal(sha(fs.readFileSync(sourcePath)),sha(source));
const report={sourcePath,sourceSHA256:sha(source),targetPaths,targetSHA256:sha(result),jsonChanges:diffs,binaryChanges:{bytes:changedBinBytes.length,allowedBufferView:a.bufferView,byteRange:[offset,offset+a.count*12],otherBinaryBytesPreserved:true},nodesUnchanged:['PanPivot','RollPivot','ScreenPivot'],maxNonPivotWorldMatrixElementDelta:maxUneditedMatrixDelta,clearance,outerBoundsBefore:[oldBounds.min.toArray(),oldBounds.max.toArray()],outerBoundsAfter:[newBounds.min.toArray(),newBounds.max.toArray()],binding:doc.asset.extras.pocketTiltBinding,vertices:edits};
fs.writeFileSync(audit+'calibrated-copy-report.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({...report,vertices:undefined,binding:undefined},null,2));
