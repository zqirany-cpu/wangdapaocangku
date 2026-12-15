import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { trackSchema, musicAlbumSchema, musicAlbumsSchema, officialEmbedSchema, defaultExperience, parseLrc, nextMusicIndex, type Track } from '@folio/shared';
import { MusicStore } from '../src/lib/music-state.ts';
class TestAudio extends EventTarget {
  preload = ''; volume = 1; paused = true; currentTime = 0; duration = 12; src = ''; plays = 0; fail = false;
  async play() { if (this.fail) throw new Error('Playback denied'); this.paused = false; this.plays++; this.dispatchEvent(new Event('play')); }
  pause() { this.paused = true; this.dispatchEvent(new Event('pause')); }
  load() { this.currentTime = 0; }
  removeAttribute(name: string) { if (name === 'src') this.src = ''; }
}
const song = (id: string): Track => ({ id, status: 'published', title: id, artist: 'Artist', audio: id + '.wav', cover: 'cover.jpg', lyrics: [] });
const album = (ids = ['one','three']) => musicAlbumSchema.parse({ id: 'mountain', status: 'published', name: '山野', artist: '作者', spineColor: '#64778b', spineText: 'MOUNTAIN', trackIds: ids, defaultTrackId: ids[0] ?? null, showInShelf: true, preview: { enabled: true,start: 2,duration: 3,trackId: ids[0] ?? null } });
function setup() { const audio = new TestAudio(); const player = new MusicStore(audio as unknown as HTMLAudioElement, file => '/media/' + file); player.configure([song('one'),song('two'),song('three')]); return { audio,player }; }

test('music keeps one Audio, position and visitor mode when subscribers or route data change', async () => {
  const { audio,player } = setup(); player.applyDefaults(defaultExperience.player); await player.play(); audio.currentTime = 5.5; audio.dispatchEvent(new Event('timeupdate'));
  player.configure([song('one'),song('two'),song('three')]); assert.equal(player.audio,audio); assert.equal(audio.currentTime,5.5); assert.equal(player.state.playing,true);
  player.volume(.6); player.update({repeat:'one',shuffle:true}); player.applyDefaults({...defaultExperience.player,defaultVolume:.1});
  assert.equal(audio.volume,.6); assert.equal(player.state.repeat,'one'); assert.equal(player.state.shuffle,true); assert.equal(player.state.durations.one,12);
  player.seek(99); assert.equal(audio.currentTime,12); player.toggle(); assert.equal(player.state.playing,false);
});
test('first-click auditions seek to the configured slice, replace previous audio, and never advance on completion', () => {
  const { audio,player } = setup(); assert.equal(player.auditionAlbum(album()),true); audio.dispatchEvent(new Event('loadedmetadata')); assert.equal(audio.currentTime,2); assert.equal(player.state.auditionAlbumId,'mountain');
  audio.currentTime = 5; audio.dispatchEvent(new Event('timeupdate')); assert.equal(audio.paused,true); assert.equal(player.state.auditionAlbumId,null);
  audio.dispatchEvent(new Event('ended')); assert.equal(player.state.trackId,'one'); assert.equal(audio.paused,true);
  const second = {...album(['three']),id:'coast'}; player.auditionAlbum(second); audio.dispatchEvent(new Event('loadedmetadata'));
  assert.equal(player.audio,audio); assert.equal(player.state.trackId,'three'); assert.equal(player.state.auditionAlbumId,'coast');
  player.stopAudition(); assert.equal(audio.paused,true); assert.equal(player.state.auditionAlbumId,null);
});
test('auditions reject a start beyond known Audio duration when legacy track metadata has no duration', () => {
  const { audio, player } = setup();
  audio.dispatchEvent(new Event('loadedmetadata'));
  assert.equal(player.state.duration, 12);
  assert.equal(player.current()?.durationSeconds, undefined);
  const selected = { ...album(), preview: { ...album().preview, start: 20 } };
  const previousPlays = audio.plays;
  assert.equal(player.auditionAlbum(selected), false);
  assert.equal(audio.plays, previousPlays);
  assert.equal(audio.paused, true);
  assert.equal(player.state.auditionAlbumId, null);
  assert.equal(player.state.trackId, 'one');
  assert.equal(audio.currentTime, 0);
  assert.match(player.state.error, /起点超出歌曲时长/);
});

test('administrator audition preview receives asynchronous audio errors and releases its subscription', () => {
  const source = readFileSync(new URL('../../admin/src/MusicEditor.tsx', import.meta.url), 'utf8');
  const component = source.slice(source.indexOf('function AuditionPreview'), source.indexOf('function AlbumFields'));
  const start = component.indexOf('onClick={() => {') + 'onClick={() => {'.length;
  const handler = component.slice(start, component.indexOf('}}>试听片段', start));
  const player: { current: MusicStore | null } = { current: null };
  let message = '';
  const click = new Function('player', 'MusicStore', 'Audio', 'mediaUrl', 'tracks', 'album', 'setMessage', 'return () => {' + handler + '};')(
    player, MusicStore, TestAudio, (file: string) => '/media/' + file, [song('one')], album(['one']), (value: string) => { message = value; }
  );
  click();
  assert.ok(player.current);
  player.current.audio.dispatchEvent(new Event('error'));
  assert.match(message, /音频无法加载/);
  const store = player.current;
  const cleanupStart = component.indexOf('useEffect(() => () => {') + 'useEffect(() => () => {'.length;
  const cleanupBody = component.slice(cleanupStart, component.indexOf('}, []);', cleanupStart));
  new Function('player', cleanupBody)(player);
  assert.equal(store.listeners.size, 0);
  assert.equal(store.audio.paused, true);
  assert.equal(player.current, null);
});

test('formal entry stops audition, restarts album default from zero and uses every published song as one queue', () => {
  const { audio,player } = setup(); const selected = {...album(),defaultTrackId:'three'}; player.auditionAlbum(selected); audio.dispatchEvent(new Event('loadedmetadata')); audio.currentTime=3;
  player.album(selected); assert.equal(player.state.trackId,'three'); assert.equal(player.state.auditionAlbumId,null); assert.equal(audio.currentTime,0);
  assert.deepEqual(player.queue().map(track=>track.id),['one','two','three']); player.next(1); assert.equal(player.state.trackId,'one');
  player.next(1); assert.equal(player.state.trackId,'two');
});
test('one-record auditions remain auditions at file end and unsupported sources do not fake timed playback', () => {
  const { audio,player }=setup(); player.configure([song('one')]); const selected={...album(['one']),preview:{enabled:true,start:0,duration:15,trackId:null}};
  player.auditionAlbum(selected); audio.dispatchEvent(new Event('loadedmetadata')); audio.currentTime=12; audio.dispatchEvent(new Event('ended'));
  assert.equal(player.state.trackId,'one'); assert.equal(audio.paused,true); assert.equal(player.state.auditionAlbumId,null);
  const embedded={...song('one'),source:'embed' as const,audio:undefined,embedUrl:'https://open.spotify.com/embed/track/abc'}; player.configure([embedded]);
  const count=audio.plays; assert.equal(player.auditionAlbum(selected),false); assert.equal(audio.plays,count); assert.match(player.state.error,/平台不支持/);
});
test('empty libraries, hidden tracks and playback failure remain explicit', async () => {
  const { audio,player }=setup(); audio.fail=true; await player.play(); assert.equal(player.state.error,'Playback denied');
  player.configure([{...song('private'),status:'draft'}]); assert.deepEqual(player.queue(),[]); assert.equal(player.state.trackId,null);
  player.configure([]); player.next(1); assert.equal(player.state.trackId,null);
});
test('repeat and shuffle operate on the single public queue', () => {
  const { audio,player }=setup(); audio.dispatchEvent(new Event('loadedmetadata')); player.update({repeat:'one'}); audio.currentTime=12; audio.dispatchEvent(new Event('ended')); assert.equal(audio.currentTime,0); assert.equal(player.state.trackId,'one');
  player.select('three',false); player.update({repeat:'none'}); audio.paused=true; audio.dispatchEvent(new Event('ended')); assert.equal(player.state.trackId,'three'); assert.equal(player.state.playing,false);
  assert.equal(nextMusicIndex(1,3,1,true,()=>0),2); assert.equal(nextMusicIndex(-1,0,1,false),-1);
});
test('music validation keeps source security, optional descriptive fields and valid audition associations', () => {
  assert.equal(trackSchema.safeParse({...song('one'),title:'',artist:'',cover:undefined}).success,true);
  assert.equal(trackSchema.safeParse({...song('one'),audio:undefined}).success,false);
  assert.equal(trackSchema.safeParse({...song('one'),source:'embed',embedUrl:'https://open.spotify.com/embed/track/abc'}).success,false);
  for(const value of ['javascript:alert(1)','https://open.spotify.com.evil.test/embed/track/abc','https://user@open.spotify.com/embed/track/abc']) assert.equal(officialEmbedSchema.safeParse(value).success,false);
  assert.equal(musicAlbumsSchema.safeParse([{...album(),preview:{enabled:true,start:0,duration:15,trackId:'outside'}}]).success,false);
  assert.equal(musicAlbumsSchema.safeParse([{...album(),preview:{enabled:true,start:-1,duration:15,trackId:null}}]).success,false);
  assert.equal(musicAlbumsSchema.safeParse([album(),album()]).success,false);
});
test('LRC import handles timed Chinese lyrics, multiple stamps and fractions, rejecting malformed input', () => {
  assert.deepEqual(parseLrc('[ar:Artist]\n[00:02.5][01:03.025] 同一句\n[00:01.00] 第一行'),[{time:1,text:'第一行'},{time:2.5,text:'同一句'},{time:63.025,text:'同一句'}]);
  assert.throws(()=>parseLrc('无时间戳'),/时间戳/); assert.throws(()=>parseLrc('[00:61] 错误'),/小于 60/); assert.deepEqual(parseLrc(''),[]);
});
