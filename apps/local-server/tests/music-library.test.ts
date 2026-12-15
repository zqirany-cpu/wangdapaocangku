import assert from 'node:assert/strict';
import { cp, mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { musicAlbumSchema } from '@folio/shared';
import { contentDirectory, resolveMediaFile } from '@folio/shared/server';
import { readMusicLibrary, saveMusicLibrary, readMusicMetadata, handleMusicLibraryRequest } from '../src/music-library.ts';

async function fixture(t: TestContext) {
  const dir = await mkdtemp(join(tmpdir(),'folio-music-library-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  await cp(contentDirectory,dir,{recursive:true,filter:path=>!path.split(/[\\/]/).includes('.local')});
  return dir;
}
test('music-library saves song and album association together, detects CAS conflict and retains historical playlists byte-for-byte',async t=>{
  const dir=await fixture(t), history='[{"id":"legacy","name":"History","trackIds":["old-reference"]}]\n';
  await writeFile(join(dir,'playlists.json'),history);
  const before=await readMusicLibrary(dir), first=before.music[0]!;
  const song={...first,id:'new-audio',title:'',artist:'',cover:undefined};
  const album=musicAlbumSchema.parse({id:'new-album',status:'published',name:'',artist:'',spineText:'',spineColor:'#64778b',trackIds:[song.id],defaultTrackId:song.id,showInShelf:true});
  const next=await saveMusicLibrary(dir,{music:[...before.music,song],musicAlbums:[...before.musicAlbums,album],expected:before});
  assert.equal(next.music.at(-1)!.id,song.id); assert.deepEqual((await readMusicLibrary(dir)).musicAlbums.at(-1),album);
  await assert.rejects(saveMusicLibrary(dir,{...before,expected:before}),error=>(error as {code:number}).code===409);
  assert.equal(await readFile(join(dir,'playlists.json'),'utf8'),history);
});
test('music-library rejects broken references and audition bounds before changing either file; deleting an album never deletes audio',async t=>{
  const dir=await fixture(t), before=await readMusicLibrary(dir), album=before.musicAlbums[0]!;
  const musicBytes=await readFile(join(dir,'music.json')), albumBytes=await readFile(join(dir,'music-albums.json'));
  await assert.rejects(saveMusicLibrary(dir,{...before,musicAlbums:[{...album,trackIds:['missing'],defaultTrackId:'missing',preview:{...album.preview,trackId:null}}],expected:before}),/引用的歌曲不存在/);
  const first=before.music[0]!;
  await assert.rejects(saveMusicLibrary(dir,{...before,music:before.music.map(track=>track.id===first.id?{...track,durationSeconds:12}:track),musicAlbums:[{...album,preview:{enabled:true,start:12,duration:15,trackId:first.id}}],expected:before}),/起点/);
  assert.deepEqual(await readFile(join(dir,'music.json')),musicBytes); assert.deepEqual(await readFile(join(dir,'music-albums.json')),albumBytes);
  await saveMusicLibrary(dir,{...before,musicAlbums:[],expected:before});
  assert.deepEqual((await readMusicLibrary(dir)).music,before.music);
  assert(first.audio); assert((await readFile(await resolveMediaFile(first.audio,dir))).length>0);
});
test('music metadata parses real WAV duration and embedded RIFF title, artist and album',async t=>{
  const dir=await fixture(t), source=await readFile(await resolveMediaFile('ambient.wav',dir));
  const chunk=(id:string,data:Buffer)=>{const size=Buffer.alloc(4);size.writeUInt32LE(data.length);return Buffer.concat([Buffer.from(id),size,data,data.length%2?Buffer.alloc(1):Buffer.alloc(0)]);};
  const info=Buffer.concat([Buffer.from('INFO'),chunk('INAM',Buffer.from('Tagged song\0')),chunk('IART',Buffer.from('Tagged artist\0')),chunk('IPRD',Buffer.from('Tagged album\0'))]);
  const wav=Buffer.concat([source,chunk('LIST',info)]); wav.writeUInt32LE(wav.length-8,4);
  await mkdir(join(dir,'media','audio'),{recursive:true}); await writeFile(join(dir,'media','audio','tagged.wav'),wav);
  const metadata=await readMusicMetadata(dir,'tagged.wav');
  assert.equal(metadata.title,'Tagged song'); assert.equal(metadata.artist,'Tagged artist'); assert.equal(metadata.album,'Tagged album'); assert.equal(metadata.durationSeconds,12);
  await assert.rejects(readMusicMetadata(dir,'../site.json'));
});
test('music-library HTTP requires JSON and admin marker, returns current data and maps stale saves to 409',async t=>{
  const dir=await fixture(t), server=createServer((req,res)=>handleMusicLibraryRequest(req,res,req.url!,dir));
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve())));
  const address=server.address();assert(address&&typeof address==='object');const base='http://127.0.0.1:'+address.port+'/api/editor/';
  const before=await(await fetch(base+'music-library')).json(); assert.deepEqual(before,await readMusicLibrary(dir));
  const input={...before,expected:before}, headers={'Content-Type':'application/json','X-Folio-Admin':'1'};
  assert.equal((await fetch(base+'music-library',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)})).status,403);
  const changed={...input,music:input.music.map((track:{title:string})=>({...track,title:'Updated'}))};
  assert.equal((await fetch(base+'music-library',{method:'PUT',headers,body:JSON.stringify(changed)})).status,200);
  assert.equal((await fetch(base+'music-library',{method:'PUT',headers,body:JSON.stringify(input)})).status,409);
  const metadata=await fetch(base+'music-metadata',{method:'POST',headers,body:JSON.stringify({filename:'ambient.wav'})});assert.equal(metadata.status,200);assert.equal((await metadata.json()).durationSeconds,12);
});
