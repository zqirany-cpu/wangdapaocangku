import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { BeachIcon, BridgeIcon, CloudIcon, SunsetIcon } from '@hugeicons/core-free-icons';
import CardSwap from './CardSwap';
import './photo-gallery.css';
import './music-player';
import './studio-tools';
import './welcome-text';

const icons = [SunsetIcon, BeachIcon, BridgeIcon, CloudIcon];
function PhotoGallery({ items, onOpen }) {
  const front = useRef(0), stage = useRef(null);
  const [reduce, setReduce] = useState(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [dialogOpen, setDialogOpen] = useState(false), [focused, setFocused] = useState(false);
  const [entered, setEntered] = useState(false);
  useEffect(() => { front.current = 0; }, [reduce]);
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
  return <div ref={stage} className="photo-gallery-stage" onFocusCapture={() => setFocused(true)} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
      {entered && <CardSwap key={reduce ? 'reduced' : 'motion'} items={cards} delay={4000} theme="light" cardRadius={24}
        autoplay={!reduce && !dialogOpen && !focused}
        onChange={index => { front.current = index; }}
        onCardClick={index => { if (index === front.current) onOpen(items[index]); }} />}
    </div>;
}

window.createPhotoStack = function (container, items, onOpen) {
  const root = createRoot(container);
  flushSync(() => root.render(<PhotoGallery items={items} onOpen={onOpen} />));
  return { destroy() { root.unmount(); } };
};
