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

function openExplodedAlbum(items, onView) {
  const overlay = document.createElement('div');
  overlay.className = 'exploded-album';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', '山野照片');
  overlay.innerHTML = '<button class="exploded-album-close" type="button" aria-label="关闭照片">×</button><div class="exploded-album-stage"></div>';
  overlay.style.setProperty('--origin-x', '-34vw');
  overlay.style.setProperty('--origin-y', '50vh');
  document.body.append(overlay);
  document.body.classList.add('exploded-album-open');
  const stage = overlay.querySelector('.exploded-album-stage');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cards = items.map((item, index) => {
    const card = document.createElement('button');
    card.type = 'button'; card.className = 'exploded-photo'; card.style.setProperty('--i', index);
    card.innerHTML = `<img src="${item.image}" alt="${item.title || `照片 ${index + 1}`}" draggable="false">`;
    const angle = ((index * 37) % 17) - 8;
    const x = ((index * 83) % 61) - 30;
    const y = ((index * 47) % 43) - 21;
    card.style.setProperty('--x', `${x}vw`); card.style.setProperty('--y', `${y}vh`); card.style.setProperty('--r', `${angle}deg`);
    let dragging = false, moved = false, startX = 0, startY = 0, left = 0, top = 0;
    const down = event => { if (!event.isPrimary) return; const rect = card.getBoundingClientRect(); startX = event.clientX; startY = event.clientY; left = rect.left; top = rect.top; moved = false; dragging = true; card.setPointerCapture(event.pointerId); card.classList.add('is-picked'); card.style.zIndex = String(stage.children.length + 1); };
    const move = event => { if (!dragging) return; const dx = event.clientX - startX, dy = event.clientY - startY; if (Math.hypot(dx, dy) > 10) moved = true; if (!moved) return; const bounds = stage.getBoundingClientRect(), width = card.offsetWidth, height = card.offsetHeight; const x = Math.max(width / 2, Math.min(bounds.width - width / 2, event.clientX - bounds.left)); const y = Math.max(height / 2, Math.min(bounds.height - height / 2, event.clientY - bounds.top)); card.style.left = `${x}px`; card.style.top = `${y}px`; card.style.transform = `translate(-50%, -50%) rotate(${Math.max(-6, Math.min(6, dx / 24))}deg) scale(1.05)`; };
    const up = event => { if (!dragging) return; dragging = false; card.releasePointerCapture(event.pointerId); card.classList.remove('is-picked'); if (moved) { const bounds = stage.getBoundingClientRect(), width = card.offsetWidth, height = card.offsetHeight; const x = Math.max(width / 2, Math.min(bounds.width - width / 2, event.clientX - bounds.left)); const y = Math.max(height / 2, Math.min(bounds.height - height / 2, event.clientY - bounds.top)); card.style.left = `${x}px`; card.style.top = `${y}px`; card.style.transform = 'translate(-50%, -50%) rotate(0deg)'; } else onView?.(item, card); };
    card.addEventListener('pointerdown', down); card.addEventListener('pointermove', move); card.addEventListener('pointerup', up); card.addEventListener('pointercancel', up);
    stage.append(card); return card;
  });
  requestAnimationFrame(() => overlay.classList.add('is-open'));
  const close = () => { overlay.classList.remove('is-open'); overlay.classList.add('is-closing'); document.body.classList.remove('exploded-album-open'); setTimeout(() => overlay.remove(), reduced ? 0 : 260); };
  overlay.querySelector('.exploded-album-close').addEventListener('click', close);
  overlay.addEventListener('click', event => { if (event.target === overlay || event.target === stage) close(); });
  const onKey = event => { if (event.key === 'Escape') { close(); window.removeEventListener('keydown', onKey); } };
  window.addEventListener('keydown', onKey);
}

window.openExplodedAlbum = openExplodedAlbum;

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
