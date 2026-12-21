import { AlignCenter, AlignLeft, AlignRight, ArrowDownToLine, ArrowUpToLine, Copy, Layers2, Trash2 } from "lucide-react";
import type { NotebookElement } from "./model";
import { polaroidAspectRatio } from "./PolaroidPhoto";

interface Props {
  element: NotebookElement;
  ink: string;
  update: (element: NotebookElement, finish?: boolean) => void;
  commit: () => void;
  duplicate: () => void;
  remove: () => void;
  layer: (direction: "up" | "down") => void;
  replaceAsset: () => void;
}
export default function ElementProperties({ element, ink, update, commit, duplicate, remove, layer, replaceAsset }: Props) {
  const number = (name: string, key: "x" | "y" | "width" | "height" | "rotation", value: number, multiplier = 1) =>
    <label>{name}<input aria-label={name} type="number" step={key === "rotation" ? 1 : .1} value={Number((value * multiplier).toFixed(2))}
      onChange={event => {
        if (!Number.isFinite(event.target.valueAsNumber)) return;
        let next = { ...element, [key]: event.target.valueAsNumber / multiplier };
        if (element.type !== "text" && (key === "width" || key === "height")) {
          const ratio = element.type === "polaroid" ? polaroidAspectRatio(element.aspectRatio) : element.aspectRatio;
          next = { ...next, ...(key === "width" ? { height: next.width * 568 / (ratio * 400) } : { width: next.height * 400 * ratio / 568 }) };
        }
        if (next.width > 0 && next.height > 0) update(next);
      }} onBlur={commit}/></label>;
  return <aside className="nc-properties" aria-label="元素属性">
    <h2>{element.type === "text" ? "文字属性" : element.type === "drawing" ? "手绘图案" : element.type === "polaroid" ? "拍立得照片" : "图片属性"}</h2>
    {(element.type === "image" || element.type === "polaroid") && <label>展示方式<select aria-label="展示方式" value={element.type} onChange={event => {
      if (event.target.value === "polaroid") {
        update({ ...element, type: "polaroid",
          caption: "caption" in element ? String(element.caption) : "", captionColor: "#43423b", captionFont: '"Caveat Variable", "Microsoft YaHei", cursive',
          height: element.width * 568 / (400 * polaroidAspectRatio(element.aspectRatio)),
        }, true);
      } else update({ ...element, type: "image", height: element.width * 568 / (400 * element.aspectRatio) }, true);
    }}><option value="image">普通图片</option><option value="polaroid">拍立得照片</option></select></label>}
    {element.type === "polaroid" && <>
      <label>照片底部文字<input aria-label="照片底部文字" value={element.caption}
        onChange={event => update({ ...element, caption: event.target.value })} onBlur={commit}/></label>
      <label>照片文字颜色<input aria-label="照片文字颜色" type="color" value={element.captionColor}
        onChange={event => update({ ...element, captionColor: event.target.value })} onBlur={commit}/></label>
    </>}
    {element.type === "drawing" && <>
      {element.svg && <label>线条颜色<input aria-label="线条颜色" type="color" value={element.color === "var(--inchiostro)" ? ink : element.color}
        onChange={event => update({ ...element, color: event.target.value })} onBlur={commit}/></label>}
      <button className="nc-replace-asset" onClick={replaceAsset}>替换手绘素材</button>
    </>}
    {element.type === "text" && <>
      <label>字体<select aria-label="字体" value={element.fontFamily} onChange={event => update({ ...element, fontFamily: event.target.value }, true)}>
        <option value={'"Caveat Variable", "Microsoft YaHei", cursive'}>Caveat 手写体</option>
        <option value={'"Mona Sans Variable", "Microsoft YaHei", sans-serif'}>Mona Sans</option>
        <option value={'"Microsoft YaHei", sans-serif'}>微软雅黑</option>
        <option value={'Georgia, "SimSun", serif'}>衬线体 / 宋体</option>
      </select></label>
      <div className="nc-property-pair">
        <label>字号<input aria-label="字号" type="number" min="6" max="160" value={element.fontSize} onChange={event => {
          if (event.target.valueAsNumber >= 6) update({ ...element, fontSize: event.target.valueAsNumber });
        }} onBlur={commit}/></label>
        <label>粗细<select aria-label="粗细" value={element.fontWeight} onChange={event => update({ ...element, fontWeight: Number(event.target.value) }, true)}>
          {[400, 500, 520, 560, 600, 640, 680, 700, 720, 800].map(weight => <option key={weight} value={weight}>{weight}</option>)}
        </select></label>
      </div>
      <label>文字颜色<input aria-label="文字颜色" type="color" value={element.color === "var(--inchiostro)" ? ink : element.color}
        onChange={event => update({ ...element, color: event.target.value })} onBlur={commit}/></label>
      <div className="nc-align" aria-label="文字对齐">
        {[["left", AlignLeft, "左对齐"], ["center", AlignCenter, "居中对齐"], ["right", AlignRight, "右对齐"]].map(([align, Icon, name]) => {
          const Control = Icon as typeof AlignLeft;
          return <button key={String(align)} title={String(name)} aria-pressed={element.align === align}
            onClick={() => update({ ...element, align: align as "left" | "center" | "right" }, true)}><Control/></button>;
        })}
      </div>
    </>}
    <h3>位置与尺寸</h3>
    <div className="nc-property-pair">{number("水平位置 %", "x", element.x, 100)}{number("垂直位置 %", "y", element.y, 100)}</div>
    <div className="nc-property-pair">{number("宽度 %", "width", element.width, 100)}{number("高度 %", "height", element.height, 100)}</div>
    {number("旋转角度", "rotation", element.rotation)}
    <div className="nc-layer-buttons">
      <button title="上移一层" onClick={() => layer("up")}><ArrowUpToLine/>上移</button>
      <button title="下移一层" onClick={() => layer("down")}><ArrowDownToLine/>下移</button>
    </div>
    <div className="nc-layer-buttons">
      <button title="复制元素" onClick={duplicate}><Copy/>复制</button>
      <button title="删除元素" onClick={remove}><Trash2/>删除</button>
    </div>
    <p><Layers2 size={14}/> 拖动选框调整大小，使用上方手柄旋转。双击文字直接编辑。</p>
  </aside>;
}
