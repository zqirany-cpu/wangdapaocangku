import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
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
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const snapshotBounds = useRef<Bounds | null>(null), pending = useRef(false), timeline = useRef<gsap.core.Timeline | null>(null);
  const openedAtRef = useRef(0);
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
    const imageRatio = snapshotBounds.current ? snapshotBounds.current.width * canvas.current!.clientWidth / (snapshotBounds.current.height * canvas.current!.clientHeight) : ratio;
    const width = Math.min(height * ratio, height * imageRatio), fittedHeight = width / imageRatio;
    return {x: r.x + r.width / 2 - width / 2, y: r.y + r.height / 2 - fittedHeight / 2, width, height: fittedHeight};
  };
  const modelRect = () => {
    const b = snapshotBounds.current; if (!b) throw new Error('相机预览尚未准备完成');
    const r = canvas.current!.getBoundingClientRect();
    return { x: r.x + b.x * r.width, y: r.y + b.y * r.height, width: b.width * r.width, height: b.height * r.height };
  };
  const paint = (box: Bounds, rotation: number) => { gsap.set(hero.current, { x: box.x + box.width / 2 - .5, y: box.y + box.height / 2 - .5, scaleX: box.width, scaleY: box.height, rotation, transformOrigin: '50% 50%' }); };
  const animateOpen = () => {
    if (!ready || !dialog.current || !hero.current || modalStateRef.current !== 'OPENING') return;
    pending.current = false;
    timeline.current?.kill();
    const start = rect(trigger.current!), target = modelRect();
    // The image's local size is one pixel; all movement uses transforms.
    paint(start, slotRotate); hero.current.style.opacity = '1';
    gsap.set(canvas.current, { opacity: 0 });
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    timeline.current = gsap.timeline({ onComplete: () => {
      if (modalStateRef.current !== 'OPENING') return;
      gsap.set(canvas.current, {opacity: 1});
      hero.current!.style.opacity = '0';
      openedAtRef.current = performance.now();
      modalStateRef.current = 'OPEN';
      setModalState('OPEN');
      canvas.current?.querySelector('canvas')?.focus();
    } })
      .to(hero.current, { x: target.x + target.width / 2 - .5, y: target.y + target.height / 2 - .5, scaleX: target.width, scaleY: target.height, rotation: 0, duration: reduced ? 0 : .36, ease: 'power3.inOut' });
  };
  useEffect(() => { if (ready && pending.current && modalStateRef.current === 'OPENING') animateOpen(); }, [ready]);
  const open = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (editMode || modalStateRef.current !== 'CLOSED') return;
    returnFocus.current = document.activeElement as HTMLElement;
    pending.current = true;
    modalStateRef.current = 'OPENING';
    setLoaded(true);
    setModalState('OPENING');
  };
  useEffect(() => {
    if (!active || !dialog.current) return;
    if (!dialog.current.open) dialog.current.showModal();
    const old = document.body.style.overflow; document.body.style.overflow = 'hidden';
    if (ready && pending.current && modalStateRef.current === 'OPENING') animateOpen();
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
      .to(hero.current, { x: target.x + target.width / 2 - .5, y: target.y + target.height / 2 - .5, scaleX: target.width, scaleY: target.height, rotation: slotRotate, duration: reduced ? 0 : .36, ease: 'power3.inOut' });
  };
  const dismissFailure = () => {
    timeline.current?.kill();
    if (dialog.current?.open) dialog.current.close();
    pending.current = false;
    modalStateRef.current = 'CLOSED';
    setModalState('CLOSED');
  };
  const previewSrc = snapshot ?? DEFAULT_SHUTDOWN_PREVIEW;
  return <>
    <button
      ref={trigger}
      type="button"
      className="pocket-home-trigger"
      data-active={active && ready}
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
        {loaded && <CameraBoundary onExit={dismissFailure}><Suspense fallback={<p className="pocket3-production-message">正在准备相机</p>}><Camera production active={interactive} library={library} onReady={(image, bounds) => { setSnapshot(image); snapshotBounds.current = bounds; setReady(true); }} onExit={close}/></Suspense></CameraBoundary>}
      </div>
      {!ready && <div className="pocket-home-loading"><p>正在准备相机</p><button onClick={dismissFailure}>返回桌面</button><a href="/photos/">浏览网站相册</a></div>}
      <img ref={hero} className="pocket-home-hero" src={previewSrc} alt="" aria-hidden="true"/>
    </dialog>, document.body)}
  </>;
}
