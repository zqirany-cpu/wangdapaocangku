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
