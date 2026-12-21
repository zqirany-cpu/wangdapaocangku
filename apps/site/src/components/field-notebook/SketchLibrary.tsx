import { useRef, useState } from "react";
import { ImagePlus, Trash2, X } from "lucide-react";
import { importAsset } from "./sketch-assets";
import type { NotebookAsset } from "./model";

interface Props {
  assets: NotebookAsset[];
  choose: (asset: NotebookAsset) => void;
  update: (assets: NotebookAsset[]) => void;
  close: () => void;
}
export default function SketchLibrary({ assets, choose, update, close }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return <section className="nc-settings nc-sketch-library" role="dialog" aria-label="手绘素材库" aria-modal="true">
    <header><h2>手绘图案</h2><button title="关闭素材库" onClick={close}><X/></button></header>
    <div className="nc-settings-body">
      <p className="nc-panel-help">选择素材放到纸张上。SVG 路径支持逐笔绘制，PNG、WebP 保留透明背景。</p>
      <button className="nc-import-asset" disabled={busy} onClick={() => input.current!.click()}><ImagePlus/>{busy ? "正在导入" : "导入手绘素材"}</button>
      {error && <p role="alert" className="nc-panel-help">{error}</p>}
      <div className="nc-asset-grid">{assets.map(asset => <article key={asset.id}>
        <button className="nc-asset-preview" title={"使用素材 " + asset.name} onClick={() => choose(asset)}><img src={asset.src} alt={asset.name}/></button>
        <input aria-label={"素材名称 " + asset.name} value={asset.name} onChange={event => update(assets.map(item => item.id === asset.id ? { ...item, name: event.target.value } : item))}/>
        <button className="nc-asset-delete" title={"移除素材 " + asset.name} onClick={() => update(assets.filter(item => item.id !== asset.id))}><Trash2/></button>
      </article>)}</div>
    </div>
    <input ref={input} type="file" accept="image/png,image/webp,image/svg+xml" hidden onChange={async event => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;
      setBusy(true);setError("");
      try { const asset = await importAsset(file); update([...assets, asset]); }
      catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
      finally { setBusy(false); }
    }}/>
  </section>;
}
