import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, X } from 'lucide-react';
import gsap from 'gsap';
import type { PocketPlayback, PocketPhoto } from './PocketPlayback';
import type { PocketPhotoFrame } from './PocketViewfinder';
import { containGalleryRect, galleryMatrix, mixGalleryQuad, rectGalleryQuad, type GalleryQuad } from './PocketGalleryGeometry';
import '../../styles/pocket-gallery.css';

export type GalleryStage = 'closed' | 'opening' | 'open' | 'closing';
export interface GalleryOpening { kind: 'photo' | 'directory'; photo: PocketPhoto | null; frame: PocketPhotoFrame; quad: GalleryQuad }
export interface GalleryBridge {
  project: (id: string) => GalleryQuad | null;
  prepareReturn: (photo: PocketPhoto | null, image: HTMLImageElement | null, mode: 'photo' | 'albums') => GalleryQuad | null;
  finishReturn: () => void;
}
const images = new Map<string, Promise<HTMLImageElement>>();
function loadGalleryImage(url: string): Promise<HTMLImageElement> {
  const existing = images.get(url);
  if (existing) return existing;
  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => { void image.decode().then(() => resolve(image), error => { images.delete(url); reject(error); }); };
    image.onerror = () => { images.delete(url); reject(new Error('照片加载失败')); };
    image.src = url;
  });
  images.set(url, promise);
  if (images.size > 12) images.delete(images.keys().next().value!);
  return promise;
}

export default function PocketGallery({ playback, opening, bridge, cameraHost, onStage, onClosed }: {
  playback: PocketPlayback; opening: GalleryOpening; bridge: GalleryBridge; cameraHost: HTMLElement;
  onStage: (stage: GalleryStage) => void; onClosed: () => void;
}) {
  useSyncExternalStore(playback.subscribe, () => playback.revision, () => 0);
  const [level, setLevel] = useState(opening.kind === 'directory' ? 'directory' : 'photo');
  const [stage, setStage] = useState<GalleryStage>('opening');
  const [source, setSource] = useState(opening.photo?.thumbnailUrl ?? opening.frame.preview);
  const [sourceId, setSourceId] = useState(opening.photo?.id);
  const [imageError, setImageError] = useState('');
  const [retry, setRetry] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null), layout = useRef<HTMLDivElement>(null), hero = useRef<HTMLImageElement>(null);
  const backdrop = useRef<HTMLDivElement>(null), photoBox = useRef<HTMLDivElement>(null), photoImage = useRef<HTMLImageElement>(null);
  const animation = useRef<gsap.core.Timeline | null>(null), stageRef = useRef<GalleryStage>('opening');
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);
  const lastImage = useRef<{ id: string; image: HTMLImageElement } | null>(null);
  const viewedPhoto = useRef(opening.kind === 'photo');
  const current = playback.current, photos = playback.photos, albums = playback.albums;
  const currentRef = useRef(current); currentRef.current = current;
  const album = albums.find(item => item.id === playback.albumId);
  const metadata = current?.source === 'website' ? playback.library.photos.find(item => item.id === current.id) : null;
  const changeStage = (value: GalleryStage) => { stageRef.current = value; if (dialog.current) dialog.current.dataset.stage = value; setStage(value); onStage(value); };
  const targetQuad = (photo: PocketPhoto | null, width: number, height: number): GalleryQuad => {
    const image = level === 'directory' && photo ? [...layout.current!.querySelectorAll<HTMLImageElement>('[data-gallery-photo]')].find(node => node.dataset.galleryPhoto === photo.id) : null;
    const bounds = (image ?? photoBox.current ?? layout.current!).getBoundingClientRect();
    return rectGalleryQuad(containGalleryRect({ x: bounds.left, y: bounds.top, width: bounds.width, height: bounds.height }, width, height));
  };
  const paint = (quad: GalleryQuad) => { hero.current!.style.transform = `matrix3d(${galleryMatrix(quad).join(',')})`; };

  useEffect(() => {
    if (!current) return;
    let alive = true;
    setSource(current.thumbnailUrl); setSourceId(current.id); setImageError('');
    void loadGalleryImage(current.url).then(image => { if (alive) setSource(image.src); }).catch(error => { if (alive) setImageError(error.message); });
    for (const offset of [-1, 1]) {
      if (photos.length < 2) break;
      const photo = photos[(playback.index + offset + photos.length) % photos.length];
      if (photo) void loadGalleryImage(photo.url).catch(() => {});
    }
    return () => { alive = false; };
  }, [current?.id, current?.url, retry]);

  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    hero.current!.src = opening.frame.preview;
    paint(opening.quad);
    gsap.set(backdrop.current, { opacity: 0 });
    gsap.set(layout.current, { opacity: 0 });
    const value = { t: 0 };
    const tl = gsap.timeline({ onComplete: () => {
      hero.current!.style.opacity = '0'; gsap.set(layout.current, { opacity: 1 });
      changeStage('open'); node.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
    } });
    animation.current = tl;
    tl.to(value, { t: 1, duration: reduced ? 0 : .36, ease: 'power3.inOut', onUpdate: () => paint(mixGalleryQuad(opening.quad, targetQuad(opening.photo, opening.frame.width, opening.frame.height), value.t)) }, 0)
      .to(backdrop.current, { opacity: 1, duration: reduced ? 0 : .4 }, 0)
      .to(cameraHost, { opacity: 0, duration: reduced ? 0 : .4 }, 0)
      .to(layout.current, { opacity: 1, duration: reduced ? 0 : .2 }, reduced ? 0 : .20);
    return () => { tl.kill(); animation.current?.kill(); cameraHost.style.opacity = '1'; if (node.open) node.close(); };
  }, [opening]);

  const close = () => {
    if (stageRef.current !== 'open') return;
    const returnToDirectory = opening.kind === 'directory' && !viewedPhoto.current;
    const photo = returnToDirectory ? opening.photo : currentRef.current;
    const directoryImage = level === 'directory' && photo ? [...layout.current!.querySelectorAll<HTMLImageElement>('[data-gallery-photo]')].find(node => node.dataset.galleryPhoto === photo.id) : null;
    const image = photoImage.current ?? directoryImage ?? (lastImage.current && lastImage.current.id === photo?.id ? lastImage.current.image : null);
    const loaded = image?.complete && image.naturalWidth ? image : null;
    const end = bridge.prepareReturn(photo, loaded, returnToDirectory ? 'albums' : 'photo');
    const width = loaded?.naturalWidth ?? opening.frame.width, height = loaded?.naturalHeight ?? opening.frame.height;
    const start = targetQuad(photo, width, height);
    hero.current!.src = loaded?.src ?? photo?.thumbnailUrl ?? opening.frame.preview;
    hero.current!.style.opacity = end ? '1' : '0';
    if (end) paint(start);
    changeStage('closing');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const value = { t: 0 };
    const tl = gsap.timeline({ onComplete: () => { bridge.finishReturn(); dialog.current!.close(); changeStage('closed'); onClosed(); } });
    animation.current = tl;
    tl.to(layout.current, { opacity: 0, duration: reduced ? 0 : .16 }, 0)
      .to(value, { t: 1, duration: reduced ? 0 : .36, ease: 'power3.inOut', onUpdate: () => { const target = photo ? bridge.project(photo.id) : end; if (target) paint(mixGalleryQuad(start, target, value.t)); } }, 0)
      .to(cameraHost, { opacity: 1, duration: reduced ? 0 : .3 }, reduced ? 0 : .1)
      .to(backdrop.current, { opacity: 0, duration: reduced ? 0 : .24 }, reduced ? 0 : .16);
  };
  const back = () => { if (stageRef.current !== 'open') return; if (level === 'photo') setLevel('directory'); else close(); };
  const browse = (direction: number) => { if (stageRef.current === 'open' && level === 'photo') playback.browse(direction); };
  const selectAlbum = (id: string) => { if (stageRef.current !== 'open') return; viewedPhoto.current = true; playback.selectAlbum(id); const first = playback.photos[0]; if (first) playback.selectPhoto(first.id); setLevel('photo'); };

  return createPortal(<dialog ref={dialog} className="pocket-gallery" aria-label="Pocket 3 完整相册" data-stage={stage}
    onCancel={event => { event.preventDefault(); back(); }} onKeyDown={event => {
      if (['Escape', 'ArrowLeft', 'ArrowRight'].includes(event.key)) { event.preventDefault(); event.stopPropagation(); if (event.key === 'Escape') back(); else if (!(event.target instanceof HTMLInputElement)) browse(event.key === 'ArrowRight' ? 1 : -1); }
    }}>
    <div ref={backdrop} className="pg-backdrop" onClick={close}/>
    <img ref={hero} className="pg-transition-photo" alt="" aria-hidden="true"/>
    <div ref={layout} className="pg-layout" inert={stage !== 'open'}>
      <header className="pg-header"><button type="button" onClick={back}><ArrowLeft size={17}/>{level === 'photo' ? '相册目录' : '返回相机'}</button><div className="pg-heading"><span>{level === 'directory' ? 'PHOTO LIBRARY' : current?.source === 'session' ? 'SESSION · 临时模拟照片' : 'PHOTOGRAPHS'}</span><h2>{level === 'directory' ? '相册' : album?.name ?? '网站照片'}</h2></div><div className="pg-header-end">{level === 'photo' && <span aria-live="polite">{photos.length ? playback.index + 1 : 0} / {photos.length}</span>}<button type="button" aria-label="收回完整相册" onClick={close}><X size={20}/></button></div></header>
      {level === 'directory' ? <div className="pg-directory" role="group" aria-label="全部相册">{albums.map(item => <button key={item.id} type="button" className="pg-album" aria-label={`打开相册 ${item.name}（${item.count}张）`} onClick={() => selectAlbum(item.id)}>
        <div>{item.cover ? <img src={item.cover.thumbnailUrl} data-gallery-photo={item.cover.id} alt={item.cover.alt} loading="lazy"/> : <span>暂无照片</span>}</div><strong>{item.name}</strong><span>{item.count} 张{item.id === 'session' ? ' · 仅当前会话' : ''}</span>
      </button>)}{!albums.length && <p>暂无公开相册。</p>}</div> : <>
        <div className="pg-stage" onPointerDown={event => { if (stageRef.current !== 'open' || event.button !== 0 || (event.target as Element).closest('button')) return; swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY }; event.currentTarget.setPointerCapture(event.pointerId); }}
          onPointerUp={event => { const start = swipe.current; swipe.current = null; if (start?.id === event.pointerId) { const dx = event.clientX - start.x, dy = event.clientY - start.y; if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) browse(dx < 0 ? 1 : -1); if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); } }} onPointerCancel={() => { swipe.current = null; }}>
          <div ref={photoBox} className="pg-photo-box">{current ? <img key={current.id} ref={photoImage} className="pg-photo" src={sourceId === current.id ? source : current.thumbnailUrl} alt={current.alt || current.title} draggable={false} onLoad={event => { lastImage.current = { id: current.id, image: event.currentTarget }; }}/> : <p>此相册暂无照片，可返回目录选择其他相册。</p>}</div>
          <button type="button" className="pg-prev" aria-label="上一张照片" disabled={photos.length < 2} onClick={() => browse(-1)}><ChevronLeft size={24}/></button><button type="button" className="pg-next" aria-label="下一张照片" disabled={photos.length < 2} onClick={() => browse(1)}><ChevronRight size={24}/></button>
          {imageError && <button type="button" className="pg-image-error" onClick={() => setRetry(value => value + 1)}>{imageError}，点击重试高清图</button>}
        </div>
        <footer className="pg-footer"><div className="pg-caption">{current?.title && <h3>{current.title}</h3>}{metadata && (metadata.date || metadata.location) && <p>{[metadata.date, metadata.location].filter(Boolean).join(' · ')}</p>}{metadata?.description && <p>{metadata.description}</p>}</div>
          <div className="pg-thumbnails" aria-label="照片缩略图">{photos.map((photo, index) => <button type="button" key={photo.id} aria-label={'查看第' + (index + 1) + '张照片'} aria-current={current?.id === photo.id ? 'true' : undefined} onClick={() => playback.selectPhoto(photo.id)}><img src={photo.thumbnailUrl} alt={photo.alt} loading="lazy"/></button>)}</div>
        </footer>
      </>}
      {level === 'directory' && current && <button type="button" className="pg-continue" onClick={() => { viewedPhoto.current = true; setLevel('photo'); }}><img data-gallery-photo={current.id} src={current.thumbnailUrl} alt={current.alt}/>继续查看当前照片</button>}
      {playback.error && <p className="pg-data-error" role="status">{playback.error}</p>}
    </div>
  </dialog>, document.body);
}
