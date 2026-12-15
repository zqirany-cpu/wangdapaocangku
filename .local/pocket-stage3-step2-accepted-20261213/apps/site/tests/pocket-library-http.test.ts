import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dev } from 'astro';
import sharp from 'sharp';
import { contentDirectory } from '@folio/shared/server';
test('public camera feed and thumbnails reflect additions, edits, order, deletion and visibility',async t=>{
 const directory=await mkdtemp(join(tmpdir(),'pocket-public-library-'));t.after(()=>rm(directory,{recursive:true}));
 await cp(contentDirectory,directory,{recursive:true,filter:source=>!source.includes(sep+'models')});
 const source=JSON.stringify(fileURLToPath(import.meta.resolve('@folio/shared/server')).replaceAll('\\','/'));
 const stub='\0pocket-test-content';
 const server=await dev({root:fileURLToPath(new URL('../',import.meta.url)),server:{host:'127.0.0.1',port:0},logLevel:'silent',vite:{plugins:[{
  name:'pocket-test-content',enforce:'pre',resolveId(id){if(id==='@folio/shared/server')return stub;},
  load(id){if(id===stub)return `import {loadPublicContent as read,resolveMediaFile as resolve} from ${source};export const loadPublicContent=()=>read(${JSON.stringify(directory)});export const resolveMediaFile=(file)=>resolve(file,${JSON.stringify(directory)});`;}
 }]}});t.after(()=>server.stop());
 const origin='http://127.0.0.1:'+server.address.port;
 const albums=[{id:'album-a',name:'山野',status:'published',coverPhotoId:'photo-a'},{id:'album-b',name:'日常',status:'published',coverPhotoId:'photo-b'},{id:'album-private',name:'隐藏相册',status:'hidden',coverPhotoId:'photo-private'}];
 const photos=[{id:'photo-a',albumId:'album-a',status:'published',image:'ridge.jpg',title:''},{id:'photo-b',albumId:'album-b',status:'published',image:'studio.jpg',title:'桌面'},{id:'photo-hidden',albumId:'album-a',status:'hidden',image:'forest.jpg',title:'隐藏照片'},{id:'photo-private',albumId:'album-private',status:'published',image:'lake.jpg',title:'隐藏相册中的照片'}];
 const save=async(a:any[],p:any[])=>writeFile(join(directory,'photos.json'),JSON.stringify({albums:a,photos:p}));
 const read=async()=>{const response=await fetch(origin+'/camera-library.json');assert.equal(response.status,200);return response.json() as Promise<any>;};
 await save(albums,photos);let data=await read();assert.deepEqual(data.albums.map((a:any)=>a.id),['album-a','album-b']);assert.deepEqual(data.photos.map((p:any)=>p.id),['photo-a','photo-b']);assert.equal(data.photos[0].title,'');
 assert.equal((await fetch(origin+'/camera-thumbnails/photo-hidden.webp')).status,404);assert.equal((await fetch(origin+'/camera-thumbnails/photo-private.webp')).status,404);
 const image=await fetch(origin+'/camera-thumbnails/photo-a.webp');assert.equal(image.status,200);assert.match(image.headers.get('content-type')!,/image\/webp/);
 const bytes=Buffer.from(await image.arrayBuffer());const metadata=await sharp(bytes).metadata();assert(metadata.width!<=512&&metadata.height!<=512);assert.equal(metadata.format,'webp');
 const added={id:'photo-new',albumId:'album-a',status:'published',image:'coast.jpg',title:'新增'};
 await save([albums[1],albums[0],albums[2]],[added,{...photos[1],title:'修改后'},photos[0],photos[2],photos[3]]);data=await read();assert.deepEqual(data.albums.map((a:any)=>a.id),['album-b','album-a']);assert.deepEqual(data.photos.map((p:any)=>p.id),['photo-new','photo-b','photo-a']);assert.equal(data.photos[1].title,'修改后');
 await save([albums[1],albums[2]],[photos[1],photos[3]]);data=await read();assert.deepEqual(data.photos.map((p:any)=>p.id),['photo-b']);assert.equal((await fetch(origin+'/camera-thumbnails/photo-a.webp')).status,404);
 await save([],[]);data=await read();assert.deepEqual(data,{albums:[],photos:[]});
});
