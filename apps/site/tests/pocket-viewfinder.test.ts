import test from 'node:test';
import assert from 'node:assert/strict';
import { PocketPlayback } from '../src/components/pocket-camera/PocketPlayback.ts';
import { PocketViewfinder } from '../src/components/pocket-camera/PocketViewfinder.ts';
test('capture contains only the image layer and matches both screen proportions',()=>{
 const originalDocument=Object.getOwnPropertyDescriptor(globalThis,'document'),originalImage=Object.getOwnPropertyDescriptor(globalThis,'Image');
 const contexts:any[]=[];
 const document={createElement:()=>{const calls:any[]=[];const context:any={fillRect:(...args:any[])=>calls.push(['fillRect',...args]),drawImage:(...args:any[])=>calls.push(['drawImage',...args]),fillText:(...args:any[])=>calls.push(['text',...args]),strokeRect:(...args:any[])=>calls.push(['stroke',...args])};const canvas={width:0,height:0,getContext:()=>context,toDataURL:()=>'data:image/jpeg;base64,test'};contexts.push({canvas,calls});return canvas;}};
 class Image { naturalWidth=1600;naturalHeight=1000;onload:(()=>void)|null=null;set src(_value:string){this.onload?.();} }
 Object.defineProperty(globalThis,'document',{configurable:true,value:document});Object.defineProperty(globalThis,'Image',{configurable:true,value:Image});
 try{
  const viewfinder=new PocketViewfinder(new PocketPlayback({albums:[],photos:[]}));
  const a=viewfinder.capture('ready',235,-120,true)!,b=viewfinder.capture('selfie',-235,70,false)!;
  assert.equal(a.width,2048);assert.equal(a.height,1168);assert.equal(b.width,1168);assert.equal(b.height,2048);assert.notEqual(a.id,b.id);
  for(const {canvas,calls} of contexts.slice(1)){
   assert(!calls.some((call:any[])=>call[0]==='text'||call[0]==='stroke'));
   const draw=calls.find((call:any[])=>call[0]==='drawImage');assert(draw);const [, , x,y,w,h]=draw;
   assert(x<=0&&y<=0&&x+w>=canvas.width&&y+h>=canvas.height);
  }
  viewfinder.dispose();
 }finally{
  if(originalDocument)Object.defineProperty(globalThis,'document',originalDocument);else Reflect.deleteProperty(globalThis,'document');
  if(originalImage)Object.defineProperty(globalThis,'Image',originalImage);else Reflect.deleteProperty(globalThis,'Image');
 }
});

test('both screen orientations draw adjacent panels following entry and exit gestures',()=>{
 const originals=['document','Image','window'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)] as const);
 const translations:number[][]=[];
 const context=new Proxy({}, {get:(_target,key)=>key==='translate'?(...args:number[])=>translations.push(args):()=>{},set:()=>true});
 Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({width:0,height:0,getContext:()=>context})}});
 Object.defineProperty(globalThis,'Image',{configurable:true,value:class {onload=null;src='';}});
 Object.defineProperty(globalThis,'window',{configurable:true,value:{matchMedia:()=>({matches:false})}});
 try {
  for(const angle of [0,90]) {
   const p=new PocketPlayback({albums:[],photos:[]}),v=new PocketViewfinder(p);
   let offset=0;(v as any).view=()=>{};(v as any).playbackPanel=(_ctx:any,_w:number,_h:number,x:number)=>{offset=x;};
   const width=angle===90?1024:584;
   p.down({x:.1,y:.5});p.move({x:.36,y:.5});v.update(angle,0,0,'ready',1000);
   assert.equal(p.transition,'enter');assert(Math.abs(offset+(1-p.slide)*width)<.001);assert(translations.some(([x,y])=>Math.abs(x-p.slide*width)<.001&&y===0));
   p.up({x:.36,y:.5},false);for(let i=0;i<60;i++)p.step(1/120,false);
   p.down({x:.85,y:.5});p.move({x:.59,y:.5});translations.length=0;v.update(angle,0,0,'ready',2000);
   assert.equal(p.transition,'exit');assert(Math.abs(offset+p.slide*width)<.001);assert(translations.some(([x,y])=>Math.abs(x-(1-p.slide)*width)<.001&&y===0));
   v.dispose();
  }
 } finally { for(const [key,descriptor] of originals) {if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key);} }
});
