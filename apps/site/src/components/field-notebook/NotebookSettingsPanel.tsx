import { X } from "lucide-react";
import type { NotebookDocument } from "./model";
import { original } from "./settings";

const colors = {
  inchiostro: "笔墨", tavolo: "桌面", "tavolo-riga": "桌面网格", cartone: "封面", "cartone-scuro": "孔洞",
  carta: "纸张正面", "carta-retro": "纸张背面", riga: "纸张格线", "margine-rosso": "页边线",
  "matita-rossa": "红笔与橡皮", giallo: "黄色便签", rosa: "粉色便签", stoffa: "布样", metallo: "金属圈",
  "metallo-scuro": "金属暗部", testo: "标题", "testo-tenue": "辅助文字",
};
const labels = { studio: "工作室", series: "系列", eraser: "橡皮印字", owner: "封面署名", subtitle: "封面第一行", message: "封面第二行", scroll: "滚动提示", swipe: "滑动提示" };
const palettes = [
  ["原版", original.colors],
  ["蓝调", { tavolo: "#203b60", cartone: "#91acc5", carta: "#fafbff", "carta-retro": "#e6eef6", inchiostro: "#1b335c", giallo: "#a4d8ff", rosa: "#ffa8a5" }],
  ["陶土", { tavolo: "#693e36", cartone: "#dba781", carta: "#fff3df", "carta-retro": "#fbe5c9", inchiostro: "#482e2b", giallo: "#ffb881", rosa: "#f2a194" }],
] as const;
interface Props {
  document: NotebookDocument;
  update: (value: NotebookDocument, finish?: boolean) => void;
  commit: () => void;
  close: () => void;
}
export default function NotebookSettingsPanel({ document, update, commit, close }: Props) {
  return <section className="nc-settings" role="dialog" aria-label="笔记本设置" aria-modal="true">
    <header><h2>笔记本设置</h2><button title="关闭设置" onClick={() => { commit(); close(); }}><X/></button></header>
    <div className="nc-settings-body">
      <h3>纸张与动画</h3>
      <label>纸张<select aria-label="纸张" value={document.paper} onChange={event => update({ ...document, paper: event.target.value }, true)}>
        <option value="lines">横线</option><option value="grid">方格</option><option value="blank">空白</option>
      </select></label>
      {([["curl", "纸张卷曲", 0, 2, .01], ["speed", "绘制速度", .3, 3, .01], ["tilt", "俯视角度", 0, 45, 1]] as const).map(([key, label, min, max, step]) =>
        <label key={key}>{label}<output>{document[key]}</output><input aria-label={label} type="range" min={min} max={max} step={step}
          value={document[key]} onChange={event => update({ ...document, [key]: event.target.valueAsNumber })} onPointerUp={commit} onKeyUp={commit}/></label>)}
      <h3>配色</h3>
      <div className="nc-palettes">{palettes.map(([label, palette]) => <button key={label}
        onClick={() => update({ ...document, colors: { ...original.colors, ...palette } }, true)}>{label}</button>)}</div>
      {(Object.keys(colors) as (keyof typeof colors)[]).map(key => {
        const value = document.colors[key];
        return <div key={key}><label className="nc-color">{colors[key]}<input aria-label={colors[key]} type="color" value={value.slice(0, 7)}
          onChange={event => update({ ...document, colors: { ...document.colors, [key]: event.target.value + value.slice(7) } })} onBlur={commit}/></label>
          {value.length === 9 && <input type="range" aria-label={colors[key] + "透明度"} min="0" max="255" value={parseInt(value.slice(7), 16)}
            onChange={event => update({ ...document, colors: { ...document.colors, [key]: value.slice(0, 7) + event.target.valueAsNumber.toString(16).padStart(2, "0") } })} onPointerUp={commit} onKeyUp={commit}/>}
        </div>;
      })}
      <h3>封面与标记</h3>
      {(Object.keys(labels) as (keyof typeof labels)[]).map(key => <label key={key}>{labels[key]}<input value={document.text[key]}
        onChange={event => update({ ...document, text: { ...document.text, [key]: event.target.value } })} onBlur={commit}/></label>)}
      <button className="nc-reset-appearance" onClick={() => update({
        ...document, paper: original.paper, curl: original.curl, speed: original.speed, tilt: original.tilt, colors: original.colors,
      }, true)}>恢复默认外观</button>
    </div>
  </section>;
}
