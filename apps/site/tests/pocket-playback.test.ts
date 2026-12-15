import test from 'node:test';
import assert from 'node:assert/strict';
import { PocketPlayback, type PocketLibrary } from '../src/components/pocket-camera/PocketPlayback.ts';
import { screenContentPoint, screenRegion } from '../src/components/pocket-camera/PocketMechanicalInteraction.ts';
const library: PocketLibrary={albums:[{id:'album-b',name:'海岸',status:'published',coverPhotoId:'b'},{id:'album-a',name:'山野',status:'published',coverPhotoId:'a'}],photos:[{id:'b',albumId:'album-b',status:'published',title:'',image:'coast.jpg',date:'',alt:''},{id:'a',albumId:'album-a',status:'published',title:'雾',image:'ridge.jpg',date:'',alt:'山'},{id:'c',albumId:'album-a',status:'published',title:'',image:'forest.jpg',date:'',alt:''}]};
const settle=(p:PocketPlayback)=>{for(let i=0;i<60;i++)p.step(1/120,false);};
test('public album/photo order, covers and untitled photos are retained',()=>{
 const p=new PocketPlayback(library);assert.deepEqual(p.albums.map(a=>a.id),['album-b','album-a']);assert.equal(p.albums[0].cover!.id,'b');
 p.selectAlbum('album-a');assert.deepEqual(p.photos.map(p=>p.id),['a','c']);assert.equal(p.photos[1].title,'');assert.equal(p.photos[0].thumbnailUrl,'/camera-thumbnails/a.webp?image=ridge.jpg');
});
test('short swipe rebounds, committed left-edge swipe enters, cancellation cannot enter',()=>{
 const p=new PocketPlayback(library);let enters=0;p.onEnter=()=>enters++;
 p.down({x:.1,y:.5});p.move({x:.20,y:.5});p.up({x:.20,y:.5},false);assert(p.slide>0);settle(p);assert.equal(p.mode,'viewfinder');assert.equal(enters,0);
 p.down({x:.1,y:.5});p.move({x:.55,y:.5});assert(p.slide>.4);p.up({x:.55,y:.5},true);settle(p);assert.equal(p.mode,'viewfinder');
 p.down({x:.4,y:.5});p.move({x:.8,y:.5});p.up({x:.8,y:.5},false);settle(p);assert.equal(p.mode,'viewfinder');
 p.down({x:.1,y:.5});p.move({x:.6,y:.5});p.up({x:.6,y:.5},false);settle(p);assert.equal(p.mode,'photo');assert.equal(enters,1);
});
test('thumbnail entry animates and photo swipes commit once with keyboard and layered back',()=>{
 const p=new PocketPlayback(library);p.openRecent();assert.equal(p.mode,'viewfinder');assert.equal(p.transition,'enter');settle(p);assert.equal(p.mode,'photo');
 p.down({x:.7,y:.5});p.move({x:.3,y:.5});p.up({x:.3,y:.5},false);settle(p);assert.equal(p.index,1);
 p.key('ArrowLeft');assert.equal(p.index,0);let request:any;p.onExpand=r=>request=r;p.requestExpand();assert.equal(request.photoId,'b');assert(!p.detail);p.onExpand=null;p.requestExpand();assert(p.detail);
 assert(p.key('Escape'));assert(!p.detail);assert.equal(p.mode,'photo');p.showAlbums();p.selectAlbum('album-a');p.selectPhoto('c');
 p.back();assert.equal(p.mode,'album-photos');p.back();assert.equal(p.mode,'albums');p.back();assert.equal(p.mode,'viewfinder');assert(!p.key('Escape'));
});
test('session captures remain separate from the public library and open newest first',()=>{
 const p=new PocketPlayback(library);const make=(id:string)=>({id,createdAt:'2026-12-12',source:'simulated-viewfinder' as const,mode:'ready' as const,dataUrl:'data:image/jpeg;base64,'+id,width:2048,height:1168});
 p.sessions=[make('first'),make('latest')];p.enter();assert.equal(p.current!.id,'latest');assert.equal(p.current!.source,'session');assert.equal(p.photos.length,2);
 p.browse(1);assert.equal(p.current!.id,'first');assert.equal(p.library.photos.length,3);p.viewfinder();p.enter();assert.equal(p.current!.id,'latest');
});
test('live changes retain selected IDs and reconcile deletion without stale private photos',()=>{
 const p=new PocketPlayback(library);p.selectAlbum('album-a');p.selectPhoto('c');
 p.updateLibrary({...library,photos:[library.photos[2],library.photos[0],{...library.photos[1],title:''}]});assert.equal(p.current!.id,'c');assert.deepEqual(p.photos.map(x=>x.id),['c','a']);
 p.updateLibrary({...library,photos:[library.photos[0],library.photos[1]]});assert.equal(p.current!.id,'a');
 p.updateLibrary({albums:[library.albums[0]],photos:[library.photos[0]]});assert.equal(p.mode,'albums');assert.equal(p.albumId,null);
 const empty=new PocketPlayback({albums:[],photos:[]});empty.enter();assert.equal(empty.current,null);assert.equal(empty.snapshot().count,0);empty.browse(1);empty.back();
});
test('portrait/landscape normalized content coordinates keep bezel rotation separate',()=>{
 assert.deepEqual(screenContentPoint(0,0,0),{x:.5,y:.5});assert.deepEqual(screenContentPoint(0,0,90),{x:.5,y:.5});
 assert.equal(screenRegion(0,0,0),'screen-content');assert.equal(screenRegion(.125,-.22,0),'screen');assert.equal(screenRegion(-.1,0,0),'screen-content');
 assert.equal(screenRegion(0,.22,90),'screen');assert.equal(screenRegion(0,-.17,90),'screen-content');
});

test('Escape cancels an entering panel before it can escape to a parent camera',()=>{
 const p=new PocketPlayback(library);p.openRecent();p.step(1/120,false);assert(p.key('Escape'));settle(p);assert.equal(p.mode,'viewfinder');assert.equal(p.transition,null);
 assert(!p.key('Escape'));
});

test('edge gestures retain their direction when reversed and exit without changing the photo',()=>{
 const p=new PocketPlayback(library);
 p.down({x:.1,y:.5});p.move({x:.5,y:.5});p.move({x:.05,y:.5});assert.equal(p.transition,'enter');assert.equal(p.slide,0);p.up({x:.05,y:.5},false);settle(p);assert.equal(p.mode,'viewfinder');
 p.enter();const id=p.current!.id;
 p.down({x:.86,y:.5});p.move({x:.76,y:.5});assert.equal(p.transition,'exit');assert(p.slide>0);p.up({x:.76,y:.5},false);settle(p);assert.equal(p.mode,'photo');assert.equal(p.current!.id,id);
 p.down({x:.86,y:.5});p.move({x:.4,y:.5});p.move({x:.9,y:.5});assert.equal(p.transition,'exit');assert.equal(p.slide,0);p.up({x:.9,y:.5},false);settle(p);assert.equal(p.mode,'photo');
 p.down({x:.86,y:.5});p.move({x:.4,y:.5});p.up({x:.4,y:.5},false);settle(p);assert.equal(p.mode,'viewfinder');assert.equal(p.current!.id,id);
});
