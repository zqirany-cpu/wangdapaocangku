import { useState } from "react";
import { ArrowDown, ArrowUp, GripVertical, X } from "lucide-react";
import { animationFor, type NotebookElement, type NotebookDocument } from "./model";

interface Props {
  document: NotebookDocument;
  page: number;
  update: (document: NotebookDocument, finish?: boolean) => void;
  close: () => void;
}
export default function AnimationOrder({ document, page, update, close }: Props) {
  const [dragging, setDragging] = useState<string | null>(null);
  const elements = document.pageData[page].elements;
  const list = [...elements].sort((a, b) => animationFor(a, elements.indexOf(a)).order - animationFor(b, elements.indexOf(b)).order);
  function replace(id: string, change: Partial<ReturnType<typeof animationFor>>) {
    update({ ...document, pageData: document.pageData.map((p, i) => i === page ? { ...p, elements: p.elements.map((el, j) =>
      el.id === id ? { ...el, animation: { ...animationFor(el, j), ...change } } : el) } : p) }, true);
  }
  function move(id: string, to: number) {
    const order = list.map(el => el.id);
    const from = order.indexOf(id);
    order.splice(from, 1);
    order.splice(Math.max(0, Math.min(order.length, to)), 0, id);
    update({ ...document, pageData: document.pageData.map((p, i) => i === page ? { ...p, elements: p.elements.map((el, j) => ({
      ...el, animation: { ...animationFor(el, j), order: order.indexOf(el.id) },
    })) } : p) }, true);
  }
  function title(el: NotebookElement) {
    if (el.type === "text") return el.content.slice(0, 24) || "空白文字";
    if (el.type === "polaroid") return el.caption || "拍立得照片";
    if (el.type === "drawing") return document.assets?.find(asset => asset.id === el.assetId)?.name ?? "手绘图案";
    return "普通图片";
  }
  return <section className="nc-settings nc-animation-order" role="dialog" aria-label="动画顺序" aria-modal="true">
    <header><h2>动画顺序</h2><button title="关闭动画顺序" onClick={close}><X/></button></header>
    <div className="nc-settings-body">
      <p className="nc-panel-help">拖动调整出场顺序。勾选「与上一项同时」即可一起播放，图层顺序保持独立。</p>
      <ol>{list.map((el, i) => {
        const animation = animationFor(el, elements.indexOf(el));
        return <li key={el.id} draggable data-animation-id={el.id} data-dragging={dragging === el.id}
          onDragStart={event => { setDragging(el.id); event.dataTransfer.setData("text/plain", el.id); event.dataTransfer.effectAllowed = "move"; }}
          onDragEnd={() => setDragging(null)} onDragOver={event => event.preventDefault()}
          onDrop={event => { event.preventDefault(); const id = event.dataTransfer.getData("text/plain"); if (list.some(item => item.id === id)) move(id, i); setDragging(null); }}>
          <div className="nc-order-title"><GripVertical/><span>{i + 1}</span><strong>{title(el)}</strong>
            <button title="动画上移" disabled={i === 0} onClick={() => move(el.id, i - 1)}><ArrowUp/></button>
            <button title="动画下移" disabled={i === list.length - 1} onClick={() => move(el.id, i + 1)}><ArrowDown/></button>
          </div>
          <label className="nc-checkbox"><input type="checkbox" checked={animation.withPrevious} disabled={i === 0}
            onChange={event => replace(el.id, { withPrevious: event.target.checked })}/>与上一项同时</label>
          <div className="nc-property-pair">
            <label>等待秒数<input aria-label="等待秒数" type="number" min="0" max="5" step=".05" value={animation.delay}
              onChange={event => { if (event.target.valueAsNumber >= 0) replace(el.id, { delay: event.target.valueAsNumber }); }}/></label>
            <label>播放秒数<input aria-label="播放秒数" type="number" min=".08" max=".4" step=".02" value={animation.duration}
              onChange={event => { if (event.target.valueAsNumber >= .08 && event.target.valueAsNumber <= .4) replace(el.id, { duration: event.target.valueAsNumber }); }}/></label>
          </div>
        </li>;
      })}</ol>
      {!list.length && <p className="nc-panel-help">在纸张上添加内容后，可在这里调整动画。</p>}
    </div>
  </section>;
}
