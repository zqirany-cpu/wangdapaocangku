// React Bits' current spring/drag engine drives custom polaroid contents.
// https://github.com/DavidHDev/react-bits/tree/main/src/ts-default/Components/CardSwap
// Copyright (c) 2026 David Haz. License: ./card-swap-LICENSE.txt
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react';
import { coverFirst, defaultCardSwap, type CardSwapConfig, type Photo } from '@folio/shared';
import CardSwap, { Card } from './ReactBitsCardSwap';
import { mediaPath } from '../lib/paths';

type Props = { albumId: string; albumName?: string; photos: Photo[]; coverPhotoId: string | null; limit?: number; config?: CardSwapConfig; mediaUrl?: (file: string) => string };

export default function PhotoStack({ albumId, albumName, photos, coverPhotoId, limit, config = defaultCardSwap, mediaUrl = mediaPath }: Props) {
  const ordered = useMemo(() => coverFirst(photos, coverPhotoId), [photos, coverPhotoId]);
  const [front, setFront] = useState(0);
  const [ready, setReady] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [view, setView] = useState<Photo>();
  const [zoomed, setZoomed] = useState(false);
  const [closing, setClosing] = useState(false);
  const [exploded, setExploded] = useState(false);
  const [explodedClosing, setExplodedClosing] = useState(false);
  const [dragged, setDragged] = useState<string>();
  const dragOrigin = useRef<{ id: string; x: number; y: number; left: number; top: number } | null>(null);
  const dragMoved = useRef(false);
  const showcase = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const heading = useId();
  const signature = ordered.map(photo => photo.id).join('/');
  useEffect(() => { setFront(0); }, [signature]);
  useEffect(() => {
    ordered.forEach(photo => { const image = new Image(); image.src = mediaUrl(photo.image); });
  }, [ordered, mediaUrl]);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(query.matches);
    const update = () => setReduced(query.matches);
    query.addEventListener('change', update);
    return () => { query.removeEventListener('change', update); clearTimeout(closeTimer.current); };
  }, []);
  useEffect(() => {
    const root = showcase.current;
    if (!root) return;
    const section = root.closest<HTMLElement>('[data-home-section="photos"]');
    let visible = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function update() {
      clearTimeout(timer);
      if (!visible) { setReady(false); return; }
      if (section && section.dataset.revealComplete !== 'true') return;
      timer = setTimeout(() => setReady(true), section ? 0 : 300);
    }
    const observer = new IntersectionObserver(entries => { visible = entries[entries.length - 1].isIntersecting; update(); }, { threshold: .1 });
    observer.observe(root);
    window.addEventListener('folio:photos-ready', update);
    return () => { clearTimeout(timer); observer.disconnect(); window.removeEventListener('folio:photos-ready', update); };
  }, [signature]);
  function open(photo: Photo) {
    trigger.current = showcase.current?.querySelector<HTMLElement>('.card-swap-slot[data-front] .swap-image, .static-photo .swap-image') ?? null;
    setZoomed(false); setClosing(false); setView(photo);
    dialog.current?.showModal();
  }
  function close() {
    if (closing) return;
    setClosing(true);
    closeTimer.current = setTimeout(() => { dialog.current?.close(); setClosing(false); setView(undefined); trigger.current?.focus({ preventScroll: true }); }, reduced ? 0 : 150);
  }
  function browse(direction: 1 | -1) {
    if (!view) return;
    const index = photos.findIndex(photo => photo.id === view.id);
    setView(photos[(index + direction + photos.length) % photos.length]); setZoomed(false);
  }
  function closeExploded() {
    if (explodedClosing) return;
    setExplodedClosing(true);
    window.setTimeout(() => { setExploded(false); setExplodedClosing(false); }, reduced ? 0 : 420);
  }
  function beginDrag(event: React.PointerEvent<HTMLButtonElement>, photo: Photo) {
    const target = event.currentTarget;
    const rect = target.getBoundingClientRect();
    target.setPointerCapture(event.pointerId);
    dragOrigin.current = { id: photo.id, x: event.clientX, y: event.clientY, left: rect.left, top: rect.top };
    dragMoved.current = false;
    setDragged(photo.id);
  }
  function moveDrag(event: React.PointerEvent<HTMLButtonElement>, photo: Photo) {
    const origin = dragOrigin.current;
    if (!origin || origin.id !== photo.id) return;
    const target = event.currentTarget;
    const maxLeft = window.innerWidth - target.offsetWidth;
    const maxTop = window.innerHeight - target.offsetHeight;
    const left = Math.max(0, Math.min(maxLeft, origin.left + event.clientX - origin.x));
    const top = Math.max(0, Math.min(maxTop, origin.top + event.clientY - origin.y));
    dragMoved.current = Math.abs(event.clientX - origin.x) > 4 || Math.abs(event.clientY - origin.y) > 4;
    target.style.setProperty('--drag-x', `${left - origin.left}px`);
    target.style.setProperty('--drag-y', `${top - origin.top}px`);
  }
  function endDrag(event: React.PointerEvent<HTMLButtonElement>) {
    const target = event.currentTarget;
    target.style.animation = 'none';
    target.style.setProperty('transform', 'translate(calc(var(--x) - 50% + var(--drag-x, 0px)), calc(var(--y) - 50% + var(--drag-y, 0px))) rotate(var(--r)) scale(1)');
    if (target.hasPointerCapture(event.pointerId)) target.releasePointerCapture(event.pointerId);
    dragOrigin.current = null;
    setDragged(undefined);
  }
  function settleExploded(event: React.AnimationEvent<HTMLButtonElement>) {
    const target = event.currentTarget;
    target.style.animation = 'none';
    target.style.setProperty('transform', 'translate(calc(var(--x) - 50% + var(--drag-x, 0px)), calc(var(--y) - 50% + var(--drag-y, 0px))) rotate(var(--r)) scale(1)');
  }
  if (!ordered.length || limit === 0) return <div className="photo-showcase empty-deck"><p>暂无展示照片。</p></div>;
  const visible = Math.min(config.visibleCards, limit === undefined ? config.visibleCards : limit, photos.length);
  const contents = (photo: Photo, index: number) => <>
    <button type="button" className="swap-image" tabIndex={index === front ? 0 : -1} aria-label={photo.title ? '查看照片 ' + photo.title : '查看照片'} aria-haspopup="dialog">
      <img src={mediaUrl(photo.image)} alt={photo.alt} loading="lazy" draggable={false}/>
    </button>
    <div className="stack-caption">{photo.title && <strong>{photo.title}</strong>}</div>
  </>;
  return <>
    <div ref={showcase} className="photo-showcase interactive-showcase" data-stack-album-id={albumId} data-stack-album-name={albumName} style={{ maxWidth: config.width }}>
        <CardSwap key={signature} className="photo-flat-swap" width={config.width} height={config.height}
          cardDistance={config.cardDistance} verticalDistance={config.verticalDistance} depth={config.depth} skewAmount={config.skewAmount}
          visibleCards={visible} cardRadius={config.cardRadius} delay={config.delay} speed={Math.min(4, 1200 / config.speed)}
          autoplay={config.autoplay && ready && !reduced && !view} draggable={config.draggable} pauseOnHover={config.pauseOnHover}
          parallax={config.parallax} hoverSpread={config.hoverSpread} dim={0} intro={false} theme="light" onChange={setFront}
          onCardClick={index => { if (index === front) { if (albumName === '山野') setExploded(true); else open(ordered[index]); } }}>
          {ordered.map((photo, index) => <Card key={photo.id} className="stack-card photo-swap-card" data-photo-id={photo.id} data-front={index === front ? 'true' : undefined}>{contents(photo, index)}</Card>)}
        </CardSwap>
        {albumName === '山野' && <div className="photo-stack-label" aria-label={`${albumName} ${photos.length}张`}><strong>{albumName}</strong><span>{photos.length}张</span></div>}
    </div>
    {exploded && createPortal(<div className={'album-exploded' + (explodedClosing ? ' closing' : '')} role="dialog" aria-label="山野照片" tabIndex={-1} autoFocus onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); closeExploded(); } }}>
      <button className="album-exploded-close" type="button" aria-label="关闭照片" onClick={closeExploded}><X size={22}/></button>
      <div className="album-exploded-stage">
        {photos.map((photo, index) => <button key={photo.id} type="button" className={'album-exploded-photo' + (dragged === photo.id ? ' is-dragged' : '')} style={{ '--i': String(index), '--x': `${[-31, -8, 18, 40, -37, -12, 15, 38, 2][index % 9]}vw`, '--y': `${[-31, -34, -28, -30, 14, 18, 12, 17, 36][index % 9]}vh`, '--r': `${[-11, 7, -5, 10, 5, -8, 12, -3, 6][index % 9]}deg` } as Record<string, string>} onAnimationEnd={settleExploded} onContextMenu={event => event.preventDefault()} onPointerCancel={endDrag} onPointerDown={event => beginDrag(event, photo)} onPointerMove={event => moveDrag(event, photo)} onPointerUp={endDrag} onClick={event => { event.stopPropagation(); if (!dragMoved.current) open(photo); }}>
          <img src={mediaUrl(photo.image)} alt={photo.alt} loading="eager" decoding="async" draggable={false}/>
        </button>)}
      </div>
    </div>, document.body)}
    <dialog ref={dialog} className={'album-viewer' + (closing ? ' closing' : '')} aria-label={view?.title ? undefined : '照片查看'} aria-labelledby={view?.title ? heading : undefined}
      onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.target === event.currentTarget) close(); }}
      onKeyDown={event => { if (event.key === 'ArrowLeft') { event.preventDefault(); browse(-1); } if (event.key === 'ArrowRight') { event.preventDefault(); browse(1); } }}>
      {view && <div className="album-viewer-body">
        <div className="album-viewer-tools"><button className="icon-button" type="button" aria-label={zoomed ? '缩小照片' : '放大照片'} onClick={() => setZoomed(!zoomed)}>{zoomed ? <ZoomOut size={20}/> : <ZoomIn size={20}/>}</button>
          <button className="icon-button" type="button" aria-label="关闭图片查看" autoFocus onClick={close}><X size={20}/></button></div>
        <div className={'album-viewer-image' + (zoomed ? ' zoomed' : '')}><img src={mediaUrl(view.image)} alt={view.alt}/></div>
        <div className="album-viewer-info"><button className="icon-button" type="button" aria-label="上一张照片" disabled={photos.length < 2} onClick={() => browse(-1)}><ChevronLeft size={20}/></button>
          <div>{view.title && <h2 id={heading}>{view.title}</h2>}{view.description && <p>{view.description}</p>}{(view.date || view.location) && <p>{[view.location, view.date].filter(Boolean).join(' · ')}</p>}<small>{photos.findIndex(photo => photo.id === view.id) + 1} / {photos.length}</small></div>
          <button className="icon-button" type="button" aria-label="下一张照片" disabled={photos.length < 2} onClick={() => browse(1)}><ChevronRight size={20}/></button></div>
      </div>}
    </dialog>
  </>;
}
