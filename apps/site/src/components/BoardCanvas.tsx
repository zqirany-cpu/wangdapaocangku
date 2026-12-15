import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { ChevronLeft, ChevronRight, Compass, MountainSnow, RotateCw, Scaling, TreePine, X } from 'lucide-react';
import { boardItemScale, boardPlacement, bringBoardItemToFront, canDragBoardItem, defaultExperience, moveBoardItem, noteImages, normalizeBoardLayers, resizeBoardItem, rotateBoardItem, type Board, type GuestInteraction, type Note, type Placement } from '@folio/shared';
import '../styles/board.css';

export interface BoardCanvasProps {
  notes: Note[]; board: Board; mediaBase?: string; editable?: boolean; selectedId?: string; interactions?: GuestInteraction;
  onSelect?: (id: string) => void; onChange?: (notes: Note[]) => void; onCommit?: (notes: Note[]) => void;
}
type Gesture = { id: string; pointerId: number; mode: 'move' | 'resize' | 'rotate'; x: number; y: number; original: Placement; latest: Placement; moved: boolean; zoom: number; centerX: number; centerY: number; angle: number; measured: { width: number; height: number }; layeredNotes?: Note[] };
const motifs = { compass: Compass, mountain: MountainSnow, pine: TreePine };
const publicMedia = import.meta.env.BASE_URL.replace(/\/$/, '') + '/media/';

export default function BoardCanvas({ notes, board, mediaBase = publicMedia, editable = false, selectedId, interactions = defaultExperience.pinboard, onSelect, onChange, onCommit }: BoardCanvasProps) {
  const stage = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const suppressClick = useRef(false);
  const [draggingId, setDraggingId] = useState<string>();
  const [positions, setPositions] = useState<Record<string, Placement>>({});
  const [zoom, setZoom] = useState(1);
  const [reading, setReading] = useState<Note>();
  const [imageIndex, setImageIndex] = useState(0);
  const titleId = useId();
  useEffect(() => { setPositions({}); }, [notes, board]);
  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setZoom(element.clientWidth / board.width));
    observer.observe(element);
    setZoom(element.clientWidth / board.width);
    return () => observer.disconnect();
  }, [board.width]);
  const media = (file: string) => mediaBase + encodeURIComponent(file);
  function begin(event: PointerEvent<HTMLElement>, note: Note, index: number, mode: Gesture['mode']) {
    if (!event.isPrimary || gesture.current && gesture.current.pointerId !== event.pointerId) return;
    suppressClick.current = false;
    if (!canDragBoardItem(note.kind, interactions, editable)) return;
    if (event.button !== 0) return;
    event.stopPropagation();
    if (editable) onSelect?.(note.id);
    const canvas = stage.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const initial = positions[note.id] ?? boardPlacement(note, index, notes.length);
    const object = event.currentTarget.closest<HTMLElement>('.board-object');
    if (!object) return;
    const original = mode === 'resize' && initial.height === undefined && object ? { ...initial, height: object.offsetHeight } : initial;
    const centerX = rect.left + rect.width * original.x / 100;
    const centerY = rect.top + rect.height * original.y / 100;
    gesture.current = { id: note.id, pointerId: event.pointerId, mode, x: event.clientX, y: event.clientY, original, latest: original, moved: false, zoom: rect.width / board.width, centerX, centerY, angle: Math.atan2(event.clientY - centerY, event.clientX - centerX), measured: { width: object.offsetWidth, height: object.offsetHeight } };
    const captureTarget = event.target instanceof Element ? event.target.closest<HTMLElement>('.board-note-content,.board-handle') : null;
    (captureTarget ?? event.currentTarget).setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent<HTMLElement>) {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const dx = (event.clientX - current.x) / current.zoom;
    const dy = (event.clientY - current.y) / current.zoom;
    if (Math.hypot(event.clientX - current.x, event.clientY - current.y) < 6 && !current.moved) return;
    if (!current.moved && current.mode === 'move') {
      current.layeredNotes = bringBoardItemToFront(notes.map((note, index) => ({ ...note, placement: positions[note.id] ?? boardPlacement(note, index, notes.length) })), current.id);
      current.original = current.layeredNotes.find(note => note.id === current.id)!.placement!;
      setPositions(previous => ({ ...previous, ...Object.fromEntries(current.layeredNotes!.map(note => [note.id, note.placement!])) }));
    }
    current.moved = true;
    suppressClick.current = true;
    setDraggingId(current.id);
    event.currentTarget.setPointerCapture(event.pointerId);
    let next: Placement;
    if (current.mode === 'rotate') {
      const angle = Math.atan2(event.clientY - current.centerY, event.clientX - current.centerX);
      next = rotateBoardItem(current.original, angle - current.angle);
    } else if (current.mode === 'resize') {
      next = resizeBoardItem(current.original, dx, dy);
    } else next = moveBoardItem(current.original, dx, dy, board, current.measured);
    current.latest = next;
    setPositions(previous => ({ ...previous, [current.id]: next }));
    if (editable) onChange?.(notes.map(note => note.id === current.id ? { ...note, placement: next } : note));
  }
  function end(event: PointerEvent<HTMLElement>) {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    gesture.current = null;
    setDraggingId(undefined);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    setPositions(previous => ({ ...previous }));
    if (editable && current.moved) onCommit?.(normalizeBoardLayers((current.layeredNotes ?? notes).map(note => note.id === current.id ? { ...note, placement: current.latest } : note)));
  }
  function cancel(event: PointerEvent<HTMLElement>) {
    if (gesture.current?.pointerId !== event.pointerId) return;
    gesture.current = null;
    setDraggingId(undefined);
  }
  function open(note: Note, element: HTMLElement, clickCount: number) {
    if (suppressClick.current && clickCount > 0) { suppressClick.current = false; return; }
    suppressClick.current = false;
    if (editable) { onSelect?.(note.id); return; }
    if (note.kind === 'magnet') return;
    trigger.current = element;
    setReading(note); setImageIndex(0);
    dialog.current?.showModal();
  }
  function close() {
    const element = dialog.current;
    if (!element?.open) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { element.close(); return; }
    const animation = element.animate([{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(6px)' }], { duration: 160 });
    void animation.finished.then(() => element.close(), () => element.close());
  }
  const background = board.background;
  const canvasStyle = {
    aspectRatio: `${board.width} / ${board.height}`, minWidth: Math.min(590, board.width),
    backgroundColor: background.type === 'image' ? undefined : background.color,
    backgroundImage: background.type === 'image' ? `url("${media(background.image)}")` : undefined
  } as CSSProperties;
  const pictures = reading?.kind === 'image' ? noteImages(reading) : [];
  return <>
    <div className="board-canvas-viewport">
      <div ref={stage} className="board-canvas" data-background={background.type} data-editable={editable} style={canvasStyle} aria-label={editable ? '灵感板编辑画布' : '灵感板自由画布'}>
        {!notes.length && <p className="board-empty">画布还没有内容</p>}
        {notes.map((note, index) => {
          const placement = positions[note.id] ?? boardPlacement(note, index, notes.length);
          const style = {
            left: placement.x + '%', top: placement.y + '%', width: placement.width,
            height: placement.height, zIndex: placement.z,
            transform: `translate(-50%,-50%) rotate(${placement.rotation}deg) scale(${boardItemScale * zoom})`,
            '--object-scale': boardItemScale * zoom,
            '--note-paper': note.style?.paperColor, '--note-ink': note.style?.inkColor,
            '--note-size': note.style?.fontSize === undefined ? undefined : note.style.fontSize + 'px',
            '--note-weight': note.style?.fontWeight, '--note-leading': note.style?.lineHeight,
            fontFamily: note.style?.fontFamily, textAlign: note.style?.textAlign
          } as CSSProperties;
          const Motif = note.kind === 'magnet' ? motifs[note.motif] : null;
          const label = note.kind === 'text' ? note.text : note.kind === 'image' ? note.caption || '图片便签' : note.label || '冰箱贴';
          const draggable = canDragBoardItem(note.kind, interactions, editable);
          return <div key={note.id} className="board-object" style={style} data-item-id={note.id} data-kind={note.kind} data-selected={editable && selectedId === note.id} data-draggable={draggable} data-dragging={draggingId === note.id} data-shape={note.style?.shape ?? 'paper'}
            role="group" tabIndex={draggable ? 0 : -1} aria-label={label}
            onPointerDown={event => begin(event, note, index, 'move')} onPointerMove={move} onPointerUp={end}
            onPointerCancel={cancel}
            onKeyDown={event => {
              if (!draggable || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
              event.preventDefault();
              const lifted = bringBoardItemToFront(notes.map((item, i) => ({ ...item, placement: positions[item.id] ?? boardPlacement(item, i, notes.length) })), note.id);
              const front = lifted.find(item => item.id === note.id)!;
              const next = moveBoardItem(front.placement!, event.key === 'ArrowRight' ? 8 : event.key === 'ArrowLeft' ? -8 : 0, event.key === 'ArrowDown' ? 8 : event.key === 'ArrowUp' ? -8 : 0, board, { width: event.currentTarget.offsetWidth, height: event.currentTarget.offsetHeight });
              const updated = lifted.map(item => item.id === note.id ? { ...item, placement: next } : item);
              setPositions(Object.fromEntries(updated.map(item => [item.id, item.placement!])));
              if (editable) onCommit?.(updated);
            }}>
            {note.kind === 'text' && <button className="board-note-content board-paper" type="button" data-lined={note.style?.lined !== false} onClick={event => open(note, event.currentTarget, event.detail)} aria-haspopup={editable ? undefined : 'dialog'}>
              <span className="board-tape" aria-hidden="true"/><span className="board-note-text">{note.text}</span>{note.signature && <span className="board-byline">— {note.signature}</span>}
            </button>}
            {note.kind === 'image' && <button className="board-note-content board-polaroid" type="button" onClick={event => open(note, event.currentTarget, event.detail)} aria-haspopup={editable ? undefined : 'dialog'}>
              <span className="board-tape" aria-hidden="true"/><img src={media(note.image)} alt={note.caption} loading="lazy" draggable={false} style={{ aspectRatio: note.imageRatio ?? 1.75 }}/>{(note.caption || noteImages(note).length > 1) && <span className="board-caption">{note.caption}{noteImages(note).length > 1 && `${note.caption ? ' · ' : ''}${noteImages(note).length} 张`}</span>}
            </button>}
            {note.kind === 'magnet' && Motif && <div className="board-magnet" data-motion={note.motion !== false}><span><Motif size={43} strokeWidth={1.25}/>{note.label && <strong>{note.label}</strong>}</span></div>}
            {editable && selectedId === note.id && <>
              <button className="board-handle board-rotate" type="button" aria-label="拖动旋转对象" onPointerDown={event => begin(event, note, index, 'rotate')}><RotateCw size={18}/></button>
              <button className="board-handle board-resize" type="button" aria-label="拖动缩放对象" onPointerDown={event => begin(event, note, index, 'resize')}><Scaling size={18}/></button>
            </>}
          </div>;
        })}
      </div>
    </div>
    <dialog ref={dialog} className="board-reading" aria-labelledby={titleId} onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.target === event.currentTarget) close(); }} onClose={() => trigger.current?.focus({ preventScroll: true })}
      onKeyDown={event => { if (pictures.length > 1 && ['ArrowLeft', 'ArrowRight'].includes(event.key)) { event.preventDefault(); setImageIndex(index => (index + (event.key === 'ArrowRight' ? 1 : -1) + pictures.length) % pictures.length); } }}>
      <button type="button" className="board-close" aria-label="关闭阅读窗口" onClick={close} autoFocus><X size={20}/></button>
      {reading?.kind === 'text' && <article><h2 id={titleId}>便签</h2><p className="board-full-text">{reading.text}</p><p>{reading.signature}</p></article>}
      {reading?.kind === 'image' && <article><h2 id={titleId}>{reading.caption}</h2><img className="board-full-image" src={media(pictures[imageIndex])} alt={reading.caption}/>{pictures.length > 1 && <div className="board-gallery-controls"><button type="button" aria-label="上一张图片" onClick={() => setImageIndex(index => (index - 1 + pictures.length) % pictures.length)}><ChevronLeft size={20}/></button><span>{imageIndex + 1} / {pictures.length}</span><button type="button" aria-label="下一张图片" onClick={() => setImageIndex(index => (index + 1) % pictures.length)}><ChevronRight size={20}/></button></div>}</article>}
    </dialog>
  </>;
}
