import { Component, lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import gsap from 'gsap';
import type { PocketLibrary } from './PocketPlayback';
import '../../styles/pocket-home.css';
const Camera = lazy(() => import('./PocketCamera3DLab'));
const DEFAULT_SHUTDOWN_PREVIEW = '/media/images/pocket3-shutdown-v3.png';
class CameraBoundary extends Component<{children: ReactNode; onExit: () => void}, {failed: boolean}> {
  state = {failed: false};
  static getDerivedStateFromError() { return {failed: true}; }
  render() { return this.state.failed ? <div className="pocket-home-loading" role="alert"><p>相机暂不可用</p><a href="/photos/">浏览网站相册</a><button onClick={this.props.onExit}>返回桌面</button></div> : this.props.children; }
}
type Bounds = { x: number; y: number; width: number; height: number };
type CameraModalState = 'CLOSED' | 'OPENING' | 'OPEN' | 'CLOSING';
export default function PocketHomeCamera({ editMode, slotRotate, library }: { editMode: boolean; slotRotate: number; library: PocketLibrary }) {
  const trigger = useRef<HTMLButtonElement>(null), dialog = useRef<HTMLDialogElement>(null), canvas = useRef<HTMLDivElement>(null), hero = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false), [ready, setReady] = useState(false), [mounted, setMounted] = useState(false);
  const [modalState, setModalState] = useState<CameraModalState>('CLOSED');
  const modalStateRef = useRef<CameraModalState>('CLOSED');
  modalStateRef.current = modalState;
  const active = modalState !== 'CLOSED';
  const interactive = modalState === 'OPEN';
  const snapshotBounds = useRef<Bounds | null>(null), pending = useRef(false), timeline = useRef<gsap.core.Timeline | null>(null);
  const openedAtRef = useRef(0), readyRef = useRef(false), flightDone = useRef(false);
  const flightTarget = useRef<Bounds | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    setMounted(true);
    const prepare = () => setLoaded(true);
    let cancel: () => void;
    if (typeof window.requestIdleCallback === 'function') {
      const idle = window.requestIdleCallback(prepare, {timeout: 2000}); cancel = () => window.cancelIdleCallback(idle);
    } else {
      const timer = setTimeout(prepare, 1000); cancel = () => clearTimeout(timer);
    }
    return () => { cancel(); timeline.current?.kill(); };
  }, []);
  const rect = (target: HTMLElement) => {
    const r = target.getBoundingClientRect(), radians = slotRotate * Math.PI / 180;
    const ratio = 238 / 930, height = r.height / (Math.abs(Math.cos(radians)) + ratio * Math.abs(Math.sin(radians)));
    const image = target.querySelector('img')!;
    const imageRatio = image.naturalWidth / image.naturalHeight;
    const width = Math.min(height * ratio, height * imageRatio), fittedHeight = width / imageRatio;
    return {x: r.x + r.width / 2 - width / 2, y: r.y + r.height / 2 - fittedHeight / 2, width, height: fittedHeight};
  };
  const centerRect = () => {
    const image = trigger.current!.querySelector('img')!;
    const ratio = image.naturalWidth / image.naturalHeight;
    const height = Math.min(window.innerHeight * .76, window.innerWidth * .8 / ratio);
    return {x: (window.innerWidth - height * ratio) / 2, y: (window.innerHeight - height) / 2, width: height * ratio, height};
  };
  const modelRect = () => {
    const b = snapshotBounds.current; if (!b) throw new Error('相机预览尚未准备完成');
    const r = canvas.current!.getBoundingClientRect();
    return { x: r.x + b.x * r.width, y: r.y + b.y * r.height, width: b.width * r.width, height: b.height * r.height };
  };
  const alignModel = () => {
    const b = snapshotBounds.current, target = flightTarget.current;
    if (!b || !target || !canvas.current) return;
    const width = canvas.current.clientWidth, height = canvas.current.clientHeight;
    const scale = target.height / (b.height * height);
    gsap.set(canvas.current, {transformOrigin: '0 0', scale,
      x: target.x + target.width / 2 - (b.x + b.width / 2) * width * scale,
      y: target.y - b.y * height * scale});
  };
  const paint = (box: Bounds, rotation: number) => { gsap.set(hero.current, { x: box.x + box.width / 2 - .5, y: box.y + box.height / 2 - .5, scaleX: box.width, scaleY: box.height, rotation, transformOrigin: '50% 50%' }); };
  const finishOpen = () => {
    if (!readyRef.current || !flightDone.current || modalStateRef.current !== 'OPENING') return;
    alignModel();
    gsap.set(canvas.current, {opacity: 1});
    hero.current!.style.opacity = '0';
    openedAtRef.current = performance.now();
    modalStateRef.current = 'OPEN'; setModalState('OPEN');
    canvas.current?.querySelector('canvas')?.focus();
  };
  const animateOpen = () => {
    if (!dialog.current || !hero.current || modalStateRef.current !== 'OPENING') return;
    pending.current = false; flightDone.current = false;
    timeline.current?.kill();
    const start = rect(trigger.current!), target = centerRect();
    flightTarget.current = target;
    // Freeze both visual bounds for this flight; loading never retargets the tween.
    paint(start, slotRotate); hero.current.style.opacity = '1';
    gsap.set(canvas.current, {opacity: 0});
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    timeline.current = gsap.timeline({onComplete: () => { flightDone.current = true; finishOpen(); }})
      .to(hero.current, {x: target.x + target.width / 2 - .5, y: target.y + target.height / 2 - .5, scaleX: target.width, scaleY: target.height, rotation: 0, duration: reduced ? 0 : .54, ease: 'power3.inOut'});
  };
  const open = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (editMode || modalStateRef.current !== 'CLOSED') return;
    returnFocus.current = document.activeElement as HTMLElement;
    pending.current = true;
    modalStateRef.current = 'OPENING';
    setLoaded(true);
    setModalState('OPENING');
  };
  useLayoutEffect(() => {
    if (!active || !dialog.current) return;
    if (!dialog.current.open) dialog.current.showModal();
    const old = document.body.style.overflow; document.body.style.overflow = 'hidden';
    if (pending.current && modalStateRef.current === 'OPENING') animateOpen();
    return () => { document.body.style.overflow = old; };
  }, [active]);
  const close = () => {
    // 严格状态机保护：仅在 OPEN 状态且避开打开瞬间误触时允许关闭
    if (modalStateRef.current !== 'OPEN' || !dialog.current) return;
    if (performance.now() - openedAtRef.current < 160) return;
    timeline.current?.kill();
    modalStateRef.current = 'CLOSING';
    setModalState('CLOSING');
    const target = rect(trigger.current!), start = modelRect();
    paint(start, 0); hero.current!.style.opacity = '1'; gsap.set(canvas.current, { opacity: 0 });
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    timeline.current = gsap.timeline({ onComplete: () => {
      if (dialog.current?.open) dialog.current.close();
      modalStateRef.current = 'CLOSED';
      setModalState('CLOSED');
      returnFocus.current?.focus({preventScroll:true});
    } })
      .to(hero.current, { x: target.x + target.width / 2 - .5, y: target.y + target.height / 2 - .5, scaleX: target.width, scaleY: target.height, rotation: slotRotate, duration: reduced ? 0 : .54, ease: 'power3.inOut' });
  };
  useEffect(() => {
    const resize = () => {
      if (modalStateRef.current !== 'OPEN') return;
      flightTarget.current = centerRect(); alignModel();
    };
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  const dismissFailure = () => {
    timeline.current?.kill();
    if (dialog.current?.open) dialog.current.close();
    pending.current = false;
    modalStateRef.current = 'CLOSED';
    setModalState('CLOSED');
  };
  const previewSrc = DEFAULT_SHUTDOWN_PREVIEW;
  return <>
    <button
      ref={trigger}
      type="button"
      className="pocket-home-trigger"
      data-active={active}
      data-modal-state={modalState}
      disabled={editMode}
      aria-label="打开 Pocket 3 相机"
      aria-haspopup="dialog"
      onPointerDown={e => { if (!editMode) e.stopPropagation(); }}
      onClick={open}
    >
      <img src={previewSrc} alt="关机收纳状态的 Pocket 3 相机" draggable={false} decoding="async" fetchPriority="high" />
    </button>
    {mounted && createPortal(<dialog ref={dialog} className="pocket-home-dialog" data-modal-state={modalState} aria-label="Pocket 3 相机" onCancel={event => { event.preventDefault(); }}>
      <div ref={canvas} className="pocket-home-canvas" inert={!interactive}>
        {loaded && <CameraBoundary onExit={dismissFailure}><Suspense fallback={<p className="pocket3-production-message">正在准备相机</p>}><Camera production active={interactive} library={library} onReady={(bounds) => { snapshotBounds.current = bounds; readyRef.current = true; setReady(true); if (modalStateRef.current === 'OPEN') alignModel(); finishOpen(); }} onExit={close}/></Suspense></CameraBoundary>}
      </div>
      {!ready && <div className="pocket-home-loading"><p>正在准备相机</p><button onClick={dismissFailure}>返回桌面</button><a href="/photos/">浏览网站相册</a></div>}
      <img ref={hero} className="pocket-home-hero" src={previewSrc} alt="" aria-hidden="true"/>
    </dialog>, document.body)}
  </>;
}
