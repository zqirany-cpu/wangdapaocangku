// Spine selection adapted from VenusUI Bookshelf (MIT, Armaan 2026).
// Sleeve/disc interaction reference: Interactive EP Visualizer (MIT, Tiago Vita 2025).
import { useEffect, useRef, type CSSProperties } from 'react';
import { Play, Disc3 } from 'lucide-react';
import { gsap } from 'gsap';
import type { MusicAlbum } from '@folio/shared';
import { mediaPath } from '../lib/paths';

type Props = { albums: MusicAlbum[]; selectedId: string | null; disabled?: boolean; mediaUrl?: (file: string) => string; onSelect: (album: MusicAlbum) => void; onPlay: (album: MusicAlbum, cover: HTMLImageElement | null) => void };
export default function RecordShelf({ albums, selectedId, disabled = false, mediaUrl = mediaPath, onSelect, onPlay }: Props) {
  const cover = useRef<HTMLImageElement>(null);
  const selected = albums.find(album => album.id === selectedId);
  useEffect(() => {
    if (!cover.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const tween = gsap.fromTo(cover.current, { opacity: .35, rotationY: -9, x: -8 }, { opacity: 1, rotationY: 0, x: 0, duration: .28, clearProps: 'transform,opacity' });
    return () => { tween.kill(); };
  }, [selectedId]);
  return <div className="record-shelf" data-record-shelf>
    <div className="record-shelf-copy"><p>挑一张唱片，让音乐陪你进入</p></div>
    <div className="record-display">
      {selected ? <div className="record-selection" key={selected.id}>
        <div className="record-sleeve"><span className="record-vinyl" aria-hidden="true"><Disc3 size={38}/></span>
          {selected.cover ? <img ref={cover} data-intro-album-cover src={mediaUrl(selected.cover)} alt={selected.name + ' 专辑封面'}/> : <Disc3 size={58} aria-label="专辑无封面"/>}
          <button type="button" className="record-play" disabled={disabled || !selected.trackIds.length} aria-label={'播放专辑 ' + selected.name + ' 并进入'} onClick={() => onPlay(selected, cover.current)}><Play size={19}/></button>
        </div><strong>{selected.name}</strong><span>{selected.artist}</span>
      </div> : <div className="record-placeholder"><Disc3 size={42} strokeWidth={1}/><p>{albums.length ? '先选一张，看看封面' : '唱片架暂时留白'}</p></div>}
    </div>
    <div className="record-spines" role="group" aria-label="音乐唱片架">{albums.map((album, index) => <button key={album.id} type="button" className="record-spine" disabled={disabled}
      aria-pressed={album.id === selectedId} aria-label={album.name + ' · ' + album.artist} style={{ '--spine': album.spineColor, '--lean': `${index % 2 ? 2 : -2}deg` } as CSSProperties}
      onClick={() => album.id === selectedId ? onPlay(album, cover.current) : onSelect(album)}>
      <span className="record-spine-top" aria-hidden="true"/><span>{album.spineText}</span><small>{album.artist}</small>
    </button>)}</div><div className="record-shelf-base" aria-hidden="true"/>
    <p className="record-help">第一次点击试听，再次点击播放并进入</p>
  </div>;
}
