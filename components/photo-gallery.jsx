import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { BeachIcon, BridgeIcon, CloudIcon, SunsetIcon } from '@hugeicons/core-free-icons';
import CardSwap from './CardSwap';
import './photo-gallery.css';

const icons = [SunsetIcon, BeachIcon, BridgeIcon, CloudIcon];
function PhotoGallery({ items, onOpen, isDemo }) {
  const swap = useRef(null), front = useRef(0), stage = useRef(null);
  const [current, setCurrent] = useState(0), [autoplay, setAutoplay] = useState(true);
  const [reduce, setReduce] = useState(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [dialogOpen, setDialogOpen] = useState(false), [focused, setFocused] = useState(false);
  const [entered, setEntered] = useState(false);
  useEffect(() => { front.current = 0; setCurrent(0); }, [reduce]);
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotion = () => setReduce(media.matches);
    media.addEventListener('change', onMotion);
    const dialog = document.getElementById('studio-dialog');
    const observer = new MutationObserver(() => setDialogOpen(dialog.open));
    observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
    const intersection = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) { setEntered(true); intersection.disconnect(); }
    }, { threshold: .15 });
    intersection.observe(stage.current);
    return () => { media.removeEventListener('change', onMotion); observer.disconnect(); intersection.disconnect(); };
  }, []);
  const cards = items.map((item, index) => ({ ...item, icon: <HugeiconsIcon icon={icons[index % icons.length]} size={14} strokeWidth={1.8} /> }));
  return <>
    <div ref={stage} className="photo-gallery-stage" onFocusCapture={() => setFocused(true)} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
      {entered && <CardSwap key={reduce ? 'reduced' : 'motion'} ref={swap} items={cards} delay={4000}
        autoplay={autoplay && !reduce && !dialogOpen && !focused}
        onChange={index => { front.current = index; setCurrent(index); }}
        onCardClick={index => { if (index === front.current) onOpen(items[index]); }} />}
    </div>
    <div className="photo-stack-controls">
      <button className="stack-control" aria-label="上一张照片" onClick={() => swap.current.prev()} disabled={!entered || items.length < 2}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m14 6-6 6 6 6" /></svg></button>
      <span className="stack-counter">{current + 1} / {items.length}</span>
      <button className="stack-control" aria-label="下一张照片" onClick={() => swap.current.next()} disabled={!entered || items.length < 2}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m10 6 6 6-6 6" /></svg></button>
      <button className="stack-control stack-pause" aria-pressed={!autoplay} disabled={reduce || items.length < 2} onClick={() => setAutoplay(!autoplay)}>{reduce ? '已减少动态效果' : autoplay ? '暂停轮换' : '继续轮换'}</button>
    </div>
    <p className="photo-stack-help">{isDemo ? '示意照片 · 上传后展示你的作品' : '拖动照片切换 · 点击前面的照片查看大图'}</p>
  </>;
}

window.createPhotoStack = function (container, items, onOpen, isDemo) {
  const root = createRoot(container);
  flushSync(() => root.render(<PhotoGallery items={items} onOpen={onOpen} isDemo={isDemo} />));
  return { destroy() { root.unmount(); } };
};
