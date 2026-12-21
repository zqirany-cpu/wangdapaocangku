import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import Moveable from "react-moveable";
import { ImagePlus, PenTool, Type, X } from "lucide-react";
import { createElementSvg, createPageSvg } from "./page-content";
import type { NotebookDocument, NotebookElement } from "./model";

const W = 568, H = 400;
function drawingHit(element: NotebookElement) {
  const svg = window.document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${element.width * W} ${element.height * H}`);
  svg.append(createElementSvg({ ...element, x: 0, y: 0, rotation: 0 }));
  return new XMLSerializer().serializeToString(svg);
}
type Point = { x: number; y: number };
interface Props {
  document: NotebookDocument;
  page: number;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onChange: (element: NotebookElement, finish: boolean) => void;
  onAdd: (type: "text" | "image" | "drawing", point: Point) => void;
  tool: "text" | "image" | "drawing" | null;
  editing: string | null;
  onEdit: (id: string | null) => void;
}
export default function PaperCanvas({ document, page, selected, onSelect, onChange, onAdd, tool, editing, onEdit }: Props) {
  const area = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const handles = useRef<Moveable>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const [scale, setScale] = useState(1);
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [menu, setMenu] = useState<Point | null>(null);
  const elements = document.pageData[page].elements;
  const element = elements.find(item => item.id === selected);
  const active = useRef(element);
  const interacting = useRef(false);
  const drag = useRef<{ id: string; clientX: number; clientY: number; x: number; y: number; moved: boolean } | null>(null);
  active.current = element;
  const markup = useMemo(() => {
    const svg = createPageSvg(document, page, { includeElements: true });
    if (editing) svg.querySelector(`[data-element-id="${editing}"]`)?.remove();
    return new XMLSerializer().serializeToString(svg);
  }, [document, page, editing]);
  const vars = Object.fromEntries(Object.entries(document.colors).map(([key, value]) => ["--" + key, value]));

  useLayoutEffect(() => {
    if (interacting.current) return;
    const observer = new ResizeObserver(() => {
      const rect = area.current!.getBoundingClientRect();
      setScale(Math.max(.15, Math.min(1.65, (rect.width - 64) / W, (rect.height - 90) / H)));
    });
    observer.observe(area.current!);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    setTarget(selected ? paper.current!.querySelector<HTMLElement>(`[data-target-id="${selected}"]`) : null);
    handles.current?.updateRect();
  }, [selected, elements, scale]);
  useEffect(() => { setMenu(null); }, [page, selected, tool]);
  useEffect(() => {
    if (editing) {
      textarea.current!.focus();
      textarea.current!.select();
    }
  }, [editing]);

  function point(event: React.MouseEvent) {
    const rect = paper.current!.getBoundingClientRect();
    return { x: Math.max(0, Math.min(.98, (event.clientX - rect.left) / rect.width)), y: Math.max(0, Math.min(.98, (event.clientY - rect.top) / rect.height)) };
  }
  return <div className="nc-canvas" ref={area} data-tool={tool} onPointerDown={event => {
    if (event.target === area.current) { onSelect(null); setMenu(null); onEdit(null); }
  }}>
    <div className="nc-paper-space" style={{ width: W * scale, height: H * scale }}>
      <div ref={paper} className={`nc-paper field-notebook carta-${document.paper}`} style={{
        ...vars, "--W": "568px", "--H": "400px", "--passo": "21.846px", "--m0": "40.634px", "--s2": "6.117px",
        "--n": 23, "--fy": "12.234px", "--foro-l": "3.277px", "--foro-a": "4.806px", transform: `scale(${scale})`,
      } as CSSProperties} onClick={event => {
        if ((event.target as HTMLElement).closest(".nc-object,.moveable-control-box,.nc-place-menu")) return;
        onEdit(null);
        onSelect(null);
        const at = point(event);
        if (tool) onAdd(tool, at);
        else setMenu(at);
      }}>
        <div className="foglio nc-flat-sheet">
          <div className="nc-art" dangerouslySetInnerHTML={{ __html: markup }}/>
          <div className="foglio__fori" aria-hidden="true"/>
        </div>
        <div className="nc-object-layer">
          {elements.map((item, i) => <div key={item.id}
            className="nc-object" data-target-id={item.id} data-kind={item.type} data-vector={item.type === "drawing" && Boolean(item.svg)} data-selected={selected === item.id}
            role="button" tabIndex={0} aria-label={item.type === "text" ? "文字 " + item.content : item.type === "drawing" ? "手绘图案" : item.type === "polaroid" ? "拍立得照片" : "图片"}
            style={{ width: item.width * W, height: item.height * H, zIndex: i, transform: `translate(${item.x * W}px, ${item.y * H}px) rotate(${item.rotation}deg)` }}
            onPointerDown={event => {
              if (editing === item.id) return;
              event.stopPropagation();
              setMenu(null);
              onEdit(null);
              interacting.current = true;
              drag.current = { id: item.id, clientX: event.clientX, clientY: event.clientY, x: item.x, y: item.y, moved: false };
              event.currentTarget.setPointerCapture(event.pointerId);
              flushSync(() => onSelect(item.id));
            }}
            onPointerMove={event => {
              const start = drag.current;
              if (!start || start.id !== item.id) return;
              const dx = event.clientX - start.clientX;
              const dy = event.clientY - start.clientY;
              if (!start.moved && Math.hypot(dx, dy) < 3) return;
              start.moved = true;
              const factor = paper.current!.getBoundingClientRect().width / W;
              flushSync(() => onChange({ ...active.current!, x: start.x + dx / (factor * W), y: start.y + dy / (factor * H) }, false));
              handles.current?.updateRect();
            }}
            onPointerUp={event => {
              const gesture = drag.current;
              if (!gesture || gesture.id !== item.id) return;
              drag.current = null;
              interacting.current = false;
              setTarget(event.currentTarget);
              if (gesture.moved) onChange(active.current!, true);
            }}
            onPointerCancel={() => {
              if (drag.current?.id !== item.id) return;
              drag.current = null;
              interacting.current = false;
              onChange(active.current!, true);
            }}
            onDoubleClick={() => { if (item.type === "text") onEdit(item.id); }}
            onKeyDown={event => {
              if (event.key === "Enter") { event.preventDefault(); onSelect(item.id); if (item.type === "text") onEdit(item.id); }
            }}>
            {item.type === "drawing" && item.svg && <div className="nc-drawing-hit" aria-hidden="true" dangerouslySetInnerHTML={{ __html: drawingHit(item) }}/>}
            {editing === item.id && item.type === "text" && <textarea ref={textarea} aria-label="直接编辑文字" value={item.content}
              style={{ fontFamily: item.fontFamily, fontSize: item.fontSize, fontWeight: item.fontWeight, color: item.color, textAlign: item.align }}
              onChange={event => onChange({ ...item, content: event.target.value }, false)}
              onBlur={() => { onChange(active.current!, true); onEdit(null); }}
              onKeyDown={event => { if (event.key === "Escape") textarea.current!.blur(); event.stopPropagation(); }}/>}
          </div>)}
        </div>
        <Moveable ref={handles} target={editing ? null : target} zoom={1 / scale} origin={false}
          resizable rotatable keepRatio={element?.type !== "text"} throttleResize={0} throttleRotate={.1}
          renderDirections={element?.type !== "text" ? ["nw", "ne", "se", "sw"] : ["nw", "n", "ne", "w", "e", "sw", "s", "se"]}
          onResizeStart={event => {
            interacting.current = true;
            event.set([element!.width * W, element!.height * H]);
            if (event.dragStart) event.dragStart.set([element!.x * W, element!.y * H]);
          }}
          onResize={event => {
            const item = active.current!;
            flushSync(() => onChange({ ...item, x: event.drag.beforeTranslate[0] / W, y: event.drag.beforeTranslate[1] / H,
              width: Math.max(12, event.width) / W, height: Math.max(12, event.height) / H }, false));
          }}
          onResizeEnd={() => { interacting.current = false; onChange(active.current!, true); }}
          onRotateStart={event => { interacting.current = true; event.set(element!.rotation); }}
          onRotate={event => { flushSync(() => onChange({ ...active.current!, rotation: event.beforeRotation }, false)); }}
          onRotateEnd={() => { interacting.current = false; onChange(active.current!, true); }}/>
      </div>
    </div>
    {menu && <div className="nc-place-menu" role="menu" style={{
      left: Math.min(area.current!.clientWidth - 180, (area.current!.clientWidth - W * scale) / 2 + menu.x * W * scale),
      top: Math.min(area.current!.clientHeight - 96, (area.current!.clientHeight - H * scale) / 2 + menu.y * H * scale),
    }}>
      <button role="menuitem" onClick={() => { onAdd("text", menu); setMenu(null); }}><Type/>添加文字</button>
      <button role="menuitem" onClick={() => { onAdd("image", menu); setMenu(null); }}><ImagePlus/>添加图片</button>
      <button role="menuitem" onClick={() => { onAdd("drawing", menu); setMenu(null); }}><PenTool/>手绘图案</button>
      <button className="nc-menu-close" title="关闭添加菜单" onClick={() => setMenu(null)}><X/></button>
    </div>}
  </div>;
}
