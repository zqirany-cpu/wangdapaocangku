import { useEffect, useRef, useState } from 'react';
import { ChevronUp, ChevronDown, Plus, Trash2, Pencil, Disc3 } from 'lucide-react';
import { musicAlbumSchema, musicAlbumsSchema, trackSchema, parseLrc, type MusicAlbum, type Track } from '@folio/shared';
import { MusicStore } from '../../site/src/lib/music-state';
import EditorDialog from './EditorDialog';
import './music-editor.css';

type Library = { music: Track[]; musicAlbums: MusicAlbum[] };
type SongDraft = { song: Track; albumId: string; album: MusicAlbum; oldAlbumId: string | null };
const statusLabels = { draft: '草稿', published: '公开', hidden: '隐藏' };
const mediaUrl = (file: string) => '/api/editor/media/' + encodeURIComponent(file);
const newAlbum = (): MusicAlbum => musicAlbumSchema.parse({ id: 'album-' + crypto.randomUUID(), status: 'published', name: '', artist: '', spineColor: '#64778b', spineText: '', trackIds: [], defaultTrackId: null, showInShelf: true });
async function request(path: string, method = 'GET', value?: unknown) {
  const response = await fetch('/api/editor/' + path, { method, ...(value === undefined ? {} : { headers: { 'Content-Type': 'application/json', 'X-Folio-Admin': '1' }, body: JSON.stringify(value) }) });
  const body = await response.json(); if (!response.ok) throw new Error(body.error); return body;
}
async function upload(file: File, kind: 'image' | 'audio') {
  const base64 = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]!); reader.onerror = () => reject(reader.error); reader.readAsDataURL(file); });
  return String((await request('upload', 'POST', { filename: file.name, kind, base64 })).filename);
}
function reorder<T>(items: T[], index: number, direction: number) {
  const next = [...items]; if (index + direction < 0 || index + direction >= items.length) return items;
  [next[index], next[index + direction]] = [next[index + direction]!, next[index]!]; return next;
}
function removeReference(album: MusicAlbum, id: string): MusicAlbum {
  return { ...album, trackIds: album.trackIds.filter(trackId => trackId !== id), defaultTrackId: album.defaultTrackId === id ? null : album.defaultTrackId,
    preview: { ...album.preview, trackId: album.preview.trackId === id ? null : album.preview.trackId } };
}
function AuditionPreview({ tracks, album }: { tracks: Track[]; album: MusicAlbum }) {
  const player = useRef<MusicStore | null>(null), [message, setMessage] = useState('');
  useEffect(() => () => { player.current?.listeners.clear(); player.current?.dispose(); player.current = null; }, []);
  return <div className="music-preview-controls"><button type="button" onClick={() => {
    if (!player.current) {
      player.current = new MusicStore(new Audio(), mediaUrl);
      player.current.listeners.add(state => setMessage(state.error));
    }
    player.current.configure(tracks); player.current.auditionAlbum(album);
  }}>试听片段</button><button type="button" onClick={() => player.current?.stopAudition()}>停止试听</button>{message && <p role="status">{message}</p>}</div>;
}
function AlbumFields({ album, tracks, onChange, onUpload }: { album: MusicAlbum; tracks: Track[]; onChange: (value: MusicAlbum) => void; onUpload: (file: File) => Promise<void> }) {
  const patch = (value: Partial<MusicAlbum>) => onChange({ ...album, ...value });
  return <><div className="music-field-grid"><label>专辑名称<input value={album.name} onChange={event => patch({ name: event.target.value })}/></label><label>创作者<input value={album.artist} onChange={event => patch({ artist: event.target.value })}/></label>
    <label>侧脊文字<input value={album.spineText} onChange={event => patch({ spineText: event.target.value })}/></label><label>侧脊颜色<input type="color" value={album.spineColor} onChange={event => patch({ spineColor: event.target.value })}/></label>
    <label>公开状态<select value={album.status} onChange={event => patch({ status: event.target.value as MusicAlbum['status'] })}>{Object.entries(statusLabels).map(([id,label]) => <option value={id} key={id}>{label}</option>)}</select></label>
    <label className="music-check"><input type="checkbox" checked={album.showInShelf} onChange={event => patch({ showInShelf: event.target.checked })}/>显示在首页唱片架</label>
    <label>专辑封面<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => { const file = event.target.files?.[0]; if (file) void onUpload(file); event.target.value = ''; }}/></label>
    <label>默认歌曲<select value={album.defaultTrackId ?? ''} onChange={event => patch({ defaultTrackId: event.target.value || null })}><option value="">按关联歌曲顺序</option>{album.trackIds.map(id => <option value={id} key={id}>{tracks.find(track => track.id === id)?.title || '音频'}</option>)}</select></label></div>
    {album.cover && <img className="music-cover-preview" src={mediaUrl(album.cover)} alt="专辑封面"/>}
    <h3>试听片段</h3><div className="music-field-grid"><label className="music-check"><input type="checkbox" checked={album.preview.enabled} onChange={event => patch({ preview: { ...album.preview, enabled: event.target.checked } })}/>允许试听</label>
    <label>试听歌曲<select value={album.preview.trackId ?? ''} onChange={event => patch({ preview: { ...album.preview, trackId: event.target.value || null } })}><option value="">专辑默认歌曲</option>{album.trackIds.map(id => <option key={id} value={id}>{tracks.find(track => track.id === id)?.title || '音频'}</option>)}</select></label>
    <label>起始秒数<input type="number" min="0" max="86400" step="0.1" value={album.preview.start} onChange={event => { if (Number.isFinite(event.target.valueAsNumber)) patch({ preview: { ...album.preview, start: event.target.valueAsNumber } }); }}/></label>
    <label>试听秒数<input type="number" min="1" max="120" step="0.1" value={album.preview.duration} onChange={event => { if (Number.isFinite(event.target.valueAsNumber)) patch({ preview: { ...album.preview, duration: event.target.valueAsNumber } }); }}/></label></div>
    <AuditionPreview tracks={tracks} album={album}/></>;
}
export default function MusicEditor() {
  const [library, setLibrary] = useState<Library>(), [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const [songDraft, setSongDraft] = useState<SongDraft>(), [albumDraft, setAlbumDraft] = useState<MusicAlbum>(), [initial, setInitial] = useState('');
  useEffect(() => { const abort = new AbortController(); fetch('/api/editor/music-library', { signal: abort.signal }).then(async response => { const body = await response.json(); if (!response.ok) throw new Error(body.error); return body; })
    .then(setLibrary).catch(error => { if (!abort.signal.aborted) setMessage(String(error)); }); return () => abort.abort(); }, []);
  async function save(next: Library) {
    if (!library) throw new Error('音乐库未读取。');
    setBusy(true); setMessage('');
    try { const result = await request('music-library', 'PUT', { music: next.music.map(track => trackSchema.parse(track)), musicAlbums: musicAlbumsSchema.parse(next.musicAlbums), expected: library }); setLibrary(result); return result as Library; }
    finally { setBusy(false); }
  }
  async function operation(action: () => Promise<void>) { setBusy(true); setMessage(''); try { await action(); } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); } finally { setBusy(false); } }
  function editSong(song?: Track) {
    if (!library) return;
    const existing = song && library.musicAlbums.find(album => album.trackIds.includes(song.id));
    const draft: SongDraft = { song: song ? structuredClone(song) : { id: 'track-' + crypto.randomUUID(), status: 'published', title: '', artist: '', source: 'file', lyrics: [] },
      albumId: existing?.id ?? 'new', album: structuredClone(existing ?? newAlbum()), oldAlbumId: existing?.id ?? null };
    setInitial(JSON.stringify(draft)); setSongDraft(draft);
  }
  async function saveSong() {
    if (!library || !songDraft) return;
    const song = trackSchema.parse({ ...songDraft.song, cover: songDraft.song.cover ?? songDraft.album.cover });
    let albums = library.musicAlbums.map(album => songDraft.oldAlbumId === album.id && songDraft.albumId !== album.id ? removeReference(album, song.id) : album);
    const edited = { ...songDraft.album, cover: songDraft.album.cover ?? song.cover, trackIds: [...new Set([...songDraft.album.trackIds, song.id])] };
    if (songDraft.albumId === 'new') albums = [...albums, musicAlbumSchema.parse(edited)];
    else albums = albums.map(album => album.id === songDraft.albumId ? musicAlbumSchema.parse(edited) : album);
    const music = library.music.some(track => track.id === song.id) ? library.music.map(track => track.id === song.id ? song : track) : [...library.music, song];
    await save({ music, musicAlbums: albums }); setSongDraft(undefined);
  }
  if (!library) return <p role="status">{message || '正在读取音乐库…'}</p>;
  const currentAlbum = songDraft && { ...songDraft.album, trackIds: [...new Set([...songDraft.album.trackIds, songDraft.song.id])] };
  return <section className="music-editor music-library-editor"><header className="music-editor-toolbar"><h2>歌曲</h2><button type="button" disabled={busy} onClick={() => editSong()}><Plus size={16}/>添加歌曲</button></header>
    {message && <p role="status" className="music-editor-message">{message}</p>}<div className="music-library-list">{library.music.map((song,index) => <article className="music-library-row" key={song.id}>
      {song.cover ? <img src={mediaUrl(song.cover)} alt=""/> : <Disc3 size={28}/>}<div><strong>{song.title || '音频'}</strong>{song.artist && <small>{song.artist}</small>}</div>
      <select aria-label="歌曲公开状态" disabled={busy} value={song.status} onChange={event => void operation(async () => { await save({ ...library, music: library.music.map(track => track.id === song.id ? { ...track, status: event.target.value as Track['status'] } : track) }); })}>{Object.entries(statusLabels).map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select>
      <button type="button" disabled={busy || index === 0} aria-label="上移歌曲" onClick={() => void operation(async () => { await save({ ...library, music: reorder(library.music,index,-1) }); })}><ChevronUp size={16}/></button>
      <button type="button" disabled={busy || index === library.music.length - 1} aria-label="下移歌曲" onClick={() => void operation(async () => { await save({ ...library, music: reorder(library.music,index,1) }); })}><ChevronDown size={16}/></button>
      <button type="button" disabled={busy} aria-label="编辑歌曲" onClick={() => editSong(song)}><Pencil size={16}/></button><button type="button" disabled={busy} aria-label="删除歌曲" onClick={() => { if (window.confirm('删除这首歌曲及其专辑关联？原始音频和封面文件会保留。')) void operation(async () => { await save({ music: library.music.filter(track => track.id !== song.id), musicAlbums: library.musicAlbums.map(album => removeReference(album,song.id)) }); }); }}><Trash2 size={16}/></button>
    </article>)}{!library.music.length && <p>尚未添加歌曲</p>}</div>
    <header className="music-editor-toolbar"><h2>专辑</h2><button type="button" disabled={busy} onClick={() => { const album = newAlbum(); setAlbumDraft(album); setInitial(JSON.stringify(album)); }}><Plus size={16}/>添加专辑</button></header>
    <div className="music-library-list">{library.musicAlbums.map((album,index) => <article className="music-library-row" key={album.id}>{album.cover ? <img src={mediaUrl(album.cover)} alt=""/> : <Disc3 size={28}/>}<div><strong>{album.name || '专辑'}</strong><small>{album.trackIds.length} 首歌曲</small></div>
      <button type="button" disabled={busy || index === 0} aria-label="上移专辑" onClick={() => void operation(async () => { await save({ ...library, musicAlbums: reorder(library.musicAlbums,index,-1) }); })}><ChevronUp size={16}/></button>
      <button type="button" disabled={busy || index === library.musicAlbums.length - 1} aria-label="下移专辑" onClick={() => void operation(async () => { await save({ ...library, musicAlbums: reorder(library.musicAlbums,index,1) }); })}><ChevronDown size={16}/></button>
      <button type="button" disabled={busy} aria-label="编辑专辑" onClick={() => { setAlbumDraft(structuredClone(album)); setInitial(JSON.stringify(album)); }}><Pencil size={16}/></button>
      <button type="button" disabled={busy} aria-label="删除专辑" onClick={() => { if (window.confirm('删除该专辑？歌曲和媒体文件会保留。')) void operation(async () => { await save({ ...library, musicAlbums: library.musicAlbums.filter(item => item.id !== album.id) }); }); }}><Trash2 size={16}/></button></article>)}</div>
    <EditorDialog open={!!songDraft} title={library.music.some(track => track.id === songDraft?.song.id) ? '编辑歌曲' : '添加歌曲'} dirty={!!songDraft && JSON.stringify(songDraft) !== initial} saving={busy} error={message} onSave={saveSong} onClose={() => setSongDraft(undefined)} large>
      {songDraft && currentAlbum && <><div className="music-field-grid"><label>音频来源<select value={songDraft.song.source ?? 'file'} onChange={event => setSongDraft({ ...songDraft, song: { ...songDraft.song, source: event.target.value as Track['source'], audio: undefined, embedUrl: undefined, durationSeconds: undefined } })}><option value="file">本地音频</option><option value="embed">官方嵌入</option></select></label>
        {songDraft.song.source === 'embed' ? <label>官方嵌入地址<input type="url" value={songDraft.song.embedUrl ?? ''} onChange={event => setSongDraft({ ...songDraft, song: { ...songDraft.song, embedUrl: event.target.value } })}/></label> : <label>上传音频<input type="file" accept=".mp3,.wav,.ogg,.m4a" onChange={event => { const file = event.target.files?.[0]; if (!file) return;
          void operation(async () => { const filename = await upload(file,'audio'); let metadata: Partial<Track> & { album?: string } = {};
            try { metadata = await request('music-metadata','POST',{ filename }); } catch { setMessage('音频已上传，元数据未能读取，可手动填写。'); }
            setSongDraft(draft => {
              if (!draft) return draft;
              const match = draft.albumId === 'new' && metadata.album ? library.musicAlbums.find(album => album.name === metadata.album && (!metadata.artist || album.artist === metadata.artist)) : undefined;
              const album = match ?? draft.album;
              return { ...draft, albumId: match?.id ?? draft.albumId, song: { ...draft.song, audio: filename, ...(metadata.title && !draft.song.title ? { title: metadata.title } : {}), ...(metadata.artist && !draft.song.artist ? { artist: metadata.artist } : {}), ...(metadata.cover && !draft.song.cover ? { cover: metadata.cover } : {}), durationSeconds: metadata.durationSeconds },
                album: { ...album, ...(metadata.album && !album.name ? { name: metadata.album, spineText: metadata.album } : {}), ...(metadata.artist && !album.artist ? { artist: metadata.artist } : {}), ...(metadata.cover && !album.cover ? { cover: metadata.cover } : {}) } };
            });
          }); event.target.value = ''; }}/>{songDraft.song.audio && <small>音频已上传</small>}</label>}
        <label>歌曲名称<input value={songDraft.song.title} onChange={event => setSongDraft({ ...songDraft, song: { ...songDraft.song, title: event.target.value } })}/></label><label>歌手<input value={songDraft.song.artist} onChange={event => setSongDraft({ ...songDraft, song: { ...songDraft.song, artist: event.target.value } })}/></label>
        <label>歌曲封面<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => { const file = event.target.files?.[0]; if (file) void operation(async () => { const cover = await upload(file,'image'); setSongDraft(draft => draft && ({ ...draft, song: { ...draft.song, cover }, album: { ...draft.album, cover: draft.album.cover ?? cover } })); }); event.target.value = ''; }}/></label>
        <label>歌词文件<input type="file" accept=".lrc,text/plain" onChange={event => { const file = event.target.files?.[0]; if (file) void operation(async () => { const lyrics = parseLrc(await file.text()); setSongDraft(draft => draft && ({ ...draft, song: { ...draft.song, lyrics } })); }); event.target.value = ''; }}/></label>
        <label>所属专辑<select value={songDraft.albumId} onChange={event => { const id = event.target.value; const album = id === 'new' ? newAlbum() : library.musicAlbums.find(album => album.id === id)!; setSongDraft({ ...songDraft, albumId: id, album: structuredClone(album) }); }}><option value="new">创建新专辑</option>{library.musicAlbums.map(album => <option value={album.id} key={album.id}>{album.name || '专辑'}</option>)}</select></label>
        <label>公开状态<select value={songDraft.song.status} onChange={event => setSongDraft({ ...songDraft, song: { ...songDraft.song, status: event.target.value as Track['status'] } })}>{Object.entries(statusLabels).map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></label></div>
      {songDraft.song.cover && <img className="music-cover-preview" src={mediaUrl(songDraft.song.cover)} alt="歌曲封面"/>}
      {songDraft.song.lyrics.length > 0 && <div className="music-editor-lyrics">{songDraft.song.lyrics.map((line,index) => <p key={index}>{line.text}</p>)}<button type="button" onClick={() => setSongDraft({ ...songDraft, song: { ...songDraft.song, lyrics: [] } })}>移除歌词</button></div>}
      <h3>专辑与试听</h3><AlbumFields album={currentAlbum} tracks={[...library.music.filter(track => track.id !== songDraft.song.id),songDraft.song]} onChange={album => setSongDraft({ ...songDraft, album })} onUpload={file => operation(async () => { const cover = await upload(file,'image'); setSongDraft(draft => draft && ({ ...draft, album: { ...draft.album, cover } })); })}/>
      </>}
    </EditorDialog>
    <EditorDialog open={!!albumDraft} title="编辑专辑" dirty={!!albumDraft && JSON.stringify(albumDraft) !== initial} saving={busy} error={message} onClose={() => setAlbumDraft(undefined)} onSave={async () => {
      if (!albumDraft) return; const album = musicAlbumSchema.parse(albumDraft); const musicAlbums = library.musicAlbums.some(item => item.id === album.id) ? library.musicAlbums.map(item => item.id === album.id ? album : item) : [...library.musicAlbums,album];
      await save({ ...library,musicAlbums }); setAlbumDraft(undefined);
    }} large>{albumDraft && <><AlbumFields album={albumDraft} tracks={library.music} onChange={setAlbumDraft} onUpload={file => operation(async () => { const cover = await upload(file,'image'); setAlbumDraft(draft => draft && ({ ...draft,cover })); })}/>
      <label>关联歌曲<select value="" onChange={event => { if (event.target.value) setAlbumDraft({ ...albumDraft,trackIds:[...albumDraft.trackIds,event.target.value] }); }}><option value="">添加已有歌曲</option>{library.music.filter(track => !albumDraft.trackIds.includes(track.id)).map(track => <option key={track.id} value={track.id}>{track.title || '音频'}</option>)}</select></label>
      {albumDraft.trackIds.map((id,index) => <div className="music-track-row" key={id}><span>{library.music.find(track => track.id === id)?.title || '音频'}</span><button type="button" disabled={index === 0} aria-label="上移专辑歌曲" onClick={() => setAlbumDraft({ ...albumDraft,trackIds:reorder(albumDraft.trackIds,index,-1) })}><ChevronUp size={16}/></button><button type="button" disabled={index === albumDraft.trackIds.length - 1} aria-label="下移专辑歌曲" onClick={() => setAlbumDraft({ ...albumDraft,trackIds:reorder(albumDraft.trackIds,index,1) })}><ChevronDown size={16}/></button><button type="button" aria-label="移除专辑关联" onClick={() => setAlbumDraft(removeReference(albumDraft,id))}><Trash2 size={16}/></button></div>)}
    </>}</EditorDialog>
  </section>;
}
