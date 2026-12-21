import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { ArrowDown, ArrowUp, BookOpen, Check, Download, ImagePlus, ListOrdered, Maximize2, Minimize2, Monitor, NotebookTabs, Pause, PenTool, Play, Plus, Redo2, RotateCcw, Save, Settings2, Smartphone, Trash2, Type, Undo2 } from "lucide-react";
import FieldNotebook, { type NotebookHandle } from "./FieldNotebook";
import PaperCanvas from "./PaperCanvas";
import ElementProperties from "./ElementProperties";
import NotebookSettingsPanel from "./NotebookSettingsPanel";
import AnimationOrder from "./AnimationOrder";
import SketchLibrary from "./SketchLibrary";
import { animationFor, blankPage, sortPages, PAGE_HEIGHT, PAGE_WIDTH, type NotebookAsset, type NotebookDocument, type NotebookElement, type NotebookText } from "./model";
import { wrapText } from "./page-content";
import { loadNotebook, saveNotebook } from "./storage";
import "./editor.css";

interface History { entries: NotebookDocument[]; index: number; draft: NotebookDocument | null }
type Action = { type: "preview" | "commit"; document: NotebookDocument } | { type: "undo" | "redo" };
function historyReducer(state: History, action: Action): History {
  if (action.type === "preview") return { ...state, draft: action.document };
  if (action.type === "commit") {
    if (action.document === state.entries[state.index]) return { ...state, draft: null };
    const entries = [...state.entries.slice(0, state.index + 1), action.document].slice(-80);
    return { entries, index: entries.length - 1, draft: null };
  }
  if (action.type === "undo" && state.draft) return { ...state, draft: null };
  return { ...state, draft: null, index: Math.max(0, Math.min(state.entries.length - 1, state.index + (action.type === "undo" ? -1 : 1))) };
}
function imageFile(file: File): Promise<{ src: string; width: number; height: number }> {
  if (!["image/png", "image/webp", "image/jpeg", "image/gif"].includes(file.type)) return Promise.reject(new Error("请选择 PNG、WebP、JPEG 或 GIF 图片"));
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("无法读取图片"));
    reader.onload = () => {
      const src = String(reader.result);
      const image = new Image();
      image.onerror = () => reject(new Error("无法解码这张图片"));
      image.onload = () => resolve({ src, width: image.naturalWidth, height: image.naturalHeight });
      image.src = src;
    };
    reader.readAsDataURL(file);
  });
}
function textHeight(element: NotebookElement): NotebookElement {
  if (element.type !== "text") return element;
  const rows = wrapText(element.content, element.width * PAGE_WIDTH, `${element.fontWeight} ${element.fontSize}px ${element.fontFamily}`).length;
  return { ...element, height: Math.max(element.height, element.fontSize * 1.2 * rows / PAGE_HEIGHT) };
}
function nextOrder(elements: NotebookElement[]) {
  return elements.reduce((order, element, index) => Math.max(order, animationFor(element, index).order), -1) + 1;
}

function NotebookEditor({ initial }: { initial: NotebookDocument }) {
  const [history, dispatch] = useReducer(historyReducer, { entries: [initial], index: 0, draft: null });
  const document = history.draft ?? history.entries[history.index];
  const current = useRef(document);
  current.current = document;
  const [saved, setSaved] = useState(initial);
  const [savedHere, setSavedHere] = useState(false);
  const [pageId, setPageId] = useState<string | null>(initial.pageData[0]?.id ?? null);
  const found = document.pageData.findIndex(p => p.id === pageId);
  const page = found < 0 ? 0 : found;
  const activePage = document.pageData[page];
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [tool, setTool] = useState<"text" | "image" | "drawing" | null>(null);
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [panel, setPanel] = useState<"settings" | "animation" | "library" | null>(null);
  const [phone, setPhone] = useState(false);
  const [full, setFull] = useState(false);
  const [playback, setPlayback] = useState<"manual" | "auto" | "paused">("manual");
  const [rate, setRate] = useState(1);
  const [sequenceDuration, setSequenceDuration] = useState(0);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const book = useRef<NotebookHandle>(null);
  const upload = useRef<HTMLInputElement>(null);
  const anchor = useRef({ x: .15, y: .15, page: initial.pageData[0]?.id, replace: null as string | null });
  const element = activePage?.elements.find(item => item.id === selected);
  const firstPageButton = Math.max(0, page - 3);

  function update(next: NotebookDocument, finish = false) {
    const previous = current.current;
    if (next === previous) { if (finish) dispatch({ type: "commit", document: next }); return; }
    const now = new Date().toISOString();
    const old = new Map(previous.pageData.map(p => [p.id, p]));
    const normalized = sortPages({ ...next, pages: next.pageData.length, pageData: next.pageData.map(p => old.get(p.id) && old.get(p.id) !== p ? { ...p, updatedAt: now } : p) });
    current.current = normalized;
    dispatch({ type: finish ? "commit" : "preview", document: normalized });
  }
  function commit() { dispatch({ type: "commit", document: current.current }); }
  const setReaderPage = useCallback((index: number) => { setPageId(current.current.pageData[index]?.id ?? null); }, []);
  function changeElement(next: NotebookElement, finish = false) {
    const doc = current.current;
    const fixed = textHeight(next);
    update({ ...doc, pageData: doc.pageData.map(p => p.id === activePage.id ? { ...p, elements: p.elements.map(el => el.id === next.id ? fixed : el) } : p) }, finish);
  }
  function select(id: string | null) {
    if (selected !== id) commit();
    setSelected(id);
  }
  function add(kind: "text" | "image" | "drawing", point: { x: number; y: number }) {
    commit();setTool(null);
    anchor.current = { ...point, page: activePage.id, replace: null };
    if (kind === "drawing") { setPanel("library");return; }
    if (kind === "image") { upload.current!.click();return; }
    const item: NotebookText = {
      id: crypto.randomUUID(), type: "text", content: "文字", ...point, width: .36, height: .09, rotation: 0,
      fontFamily: '"Caveat Variable", "Microsoft YaHei", cursive', fontSize: 24, fontWeight: 520, color: document.colors.inchiostro, align: "left",
      animation: { order: nextOrder(activePage.elements), withPrevious: false, delay: 0, duration: .4 },
    };
    insert(item);
    setEditing(item.id);
  }
  function insert(item: NotebookElement) {
    const doc = current.current;
    update({ ...doc, pageData: doc.pageData.map(p => p.id === anchor.current.page ? { ...p, elements: [...p.elements, item] } : p) }, true);
    setSelected(item.id);
  }
  function chooseAsset(asset: NotebookAsset) {
    const doc = current.current;
    const at = anchor.current;
    const old = doc.pageData.find(p => p.id === at.page)!.elements.find(el => el.id === at.replace);
    const width = old ? old.width : Math.min(.45, .45 * PAGE_HEIGHT * asset.aspectRatio / PAGE_WIDTH);
    const item: NotebookElement = {
      id: old ? old.id : crypto.randomUUID(), type: "drawing", src: asset.src, ...(asset.svg ? { svg: asset.svg } : {}),
      assetId: asset.id, color: old?.type === "drawing" ? old.color : "var(--inchiostro)", aspectRatio: asset.aspectRatio,
      x: old ? old.x : at.x, y: old ? old.y : at.y, width, height: width * PAGE_WIDTH / (PAGE_HEIGHT * asset.aspectRatio),
      rotation: old ? old.rotation : 0,
      animation: old ? animationFor(old) : { order: nextOrder(doc.pageData.find(p => p.id === at.page)!.elements), withPrevious: false, delay: 0, duration: .4 },
    };
    if (old) update({ ...doc, pageData: doc.pageData.map(p => p.id === at.page ? { ...p, elements: p.elements.map(el => el.id === old.id ? item : el) } : p) }, true);
    else insert(item);
    setSelected(item.id);setPanel(null);
  }
  function remove() {
    const doc = current.current;
    update({ ...doc, pageData: doc.pageData.map(p => p.id === activePage.id ? { ...p, elements: p.elements.filter(el => el.id !== selected) } : p) }, true);
    setSelected(null);setEditing(null);
  }
  function duplicate() {
    if (!element) return;
    anchor.current.page = activePage.id;
    insert({ ...element, id: crypto.randomUUID(), x: element.x + .025, y: element.y + .025, animation: { ...animationFor(element), order: nextOrder(activePage.elements) } });
  }
  function layer(direction: "up" | "down") {
    const elements = [...activePage.elements];
    const index = elements.findIndex(el => el.id === selected);
    const to = index + (direction === "up" ? 1 : -1);
    if (to < 0 || to >= elements.length) return;
    [elements[index], elements[to]] = [elements[to], elements[index]];
    update({ ...document, pageData: document.pageData.map(p => p.id === activePage.id ? { ...p, elements } : p) }, true);
  }
  async function save() {
    commit();setSaving(true);setStatus("");
    const snapshot = current.current;
    try {
      const persisted = await saveNotebook(snapshot);
      if (current.current === snapshot) {
        current.current = persisted;
        dispatch({ type: "commit", document: persisted });
      }
      setSaved(persisted);
      setSavedHere(true);
      setStatus("已保存到项目，阅读端可直接读取");
    } catch (error) { setStatus("保存失败 · " + (error instanceof Error ? error.message : String(error))); }
    finally { setSaving(false); }
  }
  function switchPage(index: number) {
    commit();setEditing(null);setSelected(null);setTool(null);
    if (mode === "preview") book.current!.go(index);
    else setPageId(document.pageData[index].id);
  }
  function createPage() {
    commit();
    const next = blankPage();
    update({ ...current.current, pageData: [next, ...current.current.pageData] }, true);
    setPageId(next.id);setSelected(null);setEditing(null);setMode("edit");
  }
  function deletePage() {
    const remaining = document.pageData.filter(p => p.id !== activePage.id);
    update({ ...document, pageData: remaining }, true);
    setPageId(remaining[Math.min(page, remaining.length - 1)]?.id ?? null);
    setSelected(null);setEditing(null);setMode("edit");
  }
  function preview() {
    commit();setSelected(null);setEditing(null);setTool(null);setPlayback("manual");
    setMode(mode === "edit" ? "preview" : "edit");
  }
  useEffect(() => { if (mode === "preview" && activePage) book.current!.go(page); }, [mode]);
  useEffect(() => {
    if (playback !== "auto" || mode !== "preview") return;
    const timer = window.setTimeout(() => {
      if (page < document.pages - 1) book.current!.go(page + 1);
      else setPlayback("manual");
    }, 600 + sequenceDuration * 1000 / (document.speed * rate));
    return () => window.clearTimeout(timer);
  }, [playback, mode, page, document.pages, document.speed, rate, sequenceDuration]);
  useEffect(() => {
    const listener = (event: BeforeUnloadEvent) => { if (current.current !== saved) event.preventDefault(); };
    window.addEventListener("beforeunload", listener);
    return () => window.removeEventListener("beforeunload", listener);
  }, [saved]);
  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLElement && event.target.matches("input,textarea,select,[contenteditable]");
      if (event.key === "Escape") { setPanel(null);setFull(false);setTool(null); }
      if (typing) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") { event.preventDefault();void save(); }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") { event.preventDefault();setEditing(null);dispatch({ type: event.shiftKey ? "redo" : "undo" }); }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") { event.preventDefault();dispatch({ type: "redo" }); }
      if (mode === "edit" && selected && ["Delete", "Backspace"].includes(event.key)) { event.preventDefault();remove(); }
      if (mode === "edit" && selected && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "d") { event.preventDefault();duplicate(); }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  return <main className="notebook-canvas-editor" data-mode={mode} data-full={full} data-phone={phone} data-properties={Boolean(element && mode === "edit")}>
    <header className="nc-toolbar">
      <div className="nc-brand"><NotebookTabs/><h1>螺旋日记本</h1></div>
      <div className="nc-tools">
        <button title="撤销" disabled={history.index === 0 && !history.draft} onClick={() => { dispatch({ type: "undo" });setEditing(null); }}><Undo2/></button>
        <button title="重做" disabled={history.index === history.entries.length - 1} onClick={() => dispatch({ type: "redo" })}><Redo2/></button><i/>
        <button title="添加文字" disabled={!activePage} aria-pressed={tool === "text"} onClick={() => { setMode("edit");setTool(tool === "text" ? null : "text"); }}><Type/><span>文字</span></button>
        <button title="添加图片" disabled={!activePage} aria-pressed={tool === "image"} onClick={() => { setMode("edit");setTool(tool === "image" ? null : "image"); }}><ImagePlus/><span>图片</span></button>
        <button title="手绘图案" disabled={!activePage} aria-pressed={tool === "drawing"} onClick={() => { setMode("edit");setTool(tool === "drawing" ? null : "drawing"); }}><PenTool/><span>手绘图案</span></button>
      </div>
      <div className="nc-tools nc-right-tools">
        <button title="动画顺序" disabled={!activePage} aria-pressed={panel === "animation"} onClick={() => { commit();setPanel(panel === "animation" ? null : "animation"); }}><ListOrdered/></button>
        <button title="笔记本设置" aria-pressed={panel === "settings"} onClick={() => { commit();setPanel(panel === "settings" ? null : "settings"); }}><Settings2/></button>
        <button title={mode === "edit" ? "实际翻页预览" : "返回画布编辑"} aria-pressed={mode === "preview"} onClick={preview}><BookOpen/><span>{mode === "edit" ? "预览" : "编辑"}</span></button>
        <button className="nc-save" title="保存日记" disabled={saving} onClick={() => void save()}>{savedHere && saved === document ? <Check/> : <Save/>}<span>{saving ? "保存中" : savedHere && saved === document ? "已保存" : "保存"}</span></button>
      </div>
    </header>
    <section className="nc-workspace" aria-label={mode === "edit" ? "日记画布工作区" : "日记翻页预览"}>
      {mode === "edit" ? activePage ? <>
        <div className="nc-canvas-heading"><input aria-label="日记日期" type="date" value={activePage.date} onChange={event => {
          if (event.target.value) update({ ...document, pageData: document.pageData.map(p => p.id === activePage.id ? { ...p, date: event.target.value } : p) });
        }} onBlur={commit}/><input aria-label="页面标题" value={activePage.title}
          onChange={event => update({ ...document, pageData: document.pageData.map(p => p.id === activePage.id ? { ...p, title: event.target.value } : p) })} onBlur={commit}/></div>
        <PaperCanvas document={document} page={page} selected={selected} onSelect={select} onChange={changeElement} onAdd={add} tool={tool} editing={editing} onEdit={setEditing}/>
        <p className="nc-instruction" role="status">{tool ? `点击纸张放置${tool === "text" ? "文字" : tool === "drawing" ? "手绘图案" : "图片"}` : status || "点击纸张添加内容 · 双击文字编辑 · 拖动选框自由排版"}</p>
      </> : <div className="nc-empty"><NotebookTabs/><p>还没有日记</p>{status && <p role="status">{status}</p>}<button onClick={createPage}><Plus/>写第一篇日记</button></div> : <div className="nc-preview-window" onWheel={() => setPlayback("manual")} onTouchStart={() => setPlayback("manual")}>
        <FieldNotebook settings={document} ref={book} onPage={setReaderPage} onSequenceDuration={setSequenceDuration} playbackRate={playback === "paused" ? 0 : rate}/>
      </div>}
    </section>
    {mode === "edit" && element && <ElementProperties element={element} ink={document.colors.inchiostro} update={changeElement} commit={commit} duplicate={duplicate} remove={remove} layer={layer}
      replaceAsset={() => { anchor.current = { x: element.x, y: element.y, page: activePage.id, replace: element.id };setPanel("library"); }}/>}
    <footer className="nc-bottom">
      <button title="上一页" disabled={!activePage || page === 0} onClick={() => switchPage(page - 1)}><ArrowUp/></button>
      <div className="nc-page-list" aria-label="日记页面">{document.pageData.slice(firstPageButton, page + 4).map((p, j) => {
        const i = firstPageButton + j;
        return <button key={p.id} title={`第 ${i + 1} 页 ${p.title}`} aria-pressed={i === page} onClick={() => switchPage(i)}>{i + 1}</button>;
      })}</div>
      <button title="下一页" disabled={!activePage || page === document.pages - 1} onClick={() => switchPage(page + 1)}><ArrowDown/></button>
      <button title="新增日记" onClick={createPage}><Plus/></button>
      <button title="删除当前日记" disabled={!activePage} onClick={deletePage}><Trash2/></button>
      <output aria-label="当前页码">{activePage ? page + 1 : 0} / {document.pages}</output>
      {mode === "preview" && activePage && <div className="nc-preview-controls">
        <button title="重新播放" onClick={() => { setPlayback("manual");book.current!.replay(); }}><RotateCcw/></button>
        <button title={playback === "auto" ? "暂停播放" : "自动翻页"} onClick={() => {
          if (playback !== "auto" && page === document.pages - 1) book.current!.replay();
          setPlayback(playback === "auto" ? "paused" : "auto");
        }}>{playback === "auto" ? <Pause/> : <Play/>}</button>
        <select aria-label="预览倍速" value={rate} onChange={event => setRate(Number(event.target.value))}>{[1, .5, .25, .1].map(speed => <option key={speed} value={speed}>{speed}×</option>)}</select>
        <button title="手机预览" aria-pressed={phone} onClick={() => setPhone(!phone)}>{phone ? <Monitor/> : <Smartphone/>}</button>
        <button title={full ? "退出全屏" : "全屏预览"} onClick={() => setFull(!full)}>{full ? <Minimize2/> : <Maximize2/>}</button>
      </div>}
      <div className="nc-bottom-links">
        <a href="?view=book" target="_blank" rel="noreferrer" title="查看已保存版本"><BookOpen/></a>
        <a href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(document, null, 2))} download="field-notebook.json" title="导出日记数据"><Download/></a>
      </div>
    </footer>
    {status && mode === "preview" && <p className="nc-status" role="status">{status}</p>}
    {panel && <div className="nc-settings-overlay" onClick={event => { if (event.target === event.currentTarget) { commit();setPanel(null); } }}>
      {panel === "settings" && <NotebookSettingsPanel document={document} update={update} commit={commit} close={() => setPanel(null)}/>}
      {panel === "animation" && activePage && <AnimationOrder document={document} page={page} update={update} close={() => setPanel(null)}/>}
      {panel === "library" && <SketchLibrary assets={document.assets!} choose={chooseAsset} update={assets => update({ ...current.current, assets }, true)} close={() => setPanel(null)}/>}
    </div>}
    <input type="file" ref={upload} hidden accept="image/png,image/webp,image/jpeg,image/gif" onChange={async event => {
      const file = event.target.files?.[0];event.target.value = "";if (!file) return;
      try {
        const image = await imageFile(file);
        const at = anchor.current;
        const aspectRatio = image.width / image.height;
        const width = Math.min(.4, .4 * PAGE_HEIGHT * aspectRatio / PAGE_WIDTH);
        const item: NotebookElement = { id: crypto.randomUUID(), type: "image", src: image.src, aspectRatio, x: at.x, y: at.y, width, height: width * PAGE_WIDTH / (PAGE_HEIGHT * aspectRatio), rotation: 0,
          animation: { order: nextOrder(current.current.pageData.find(p => p.id === at.page)!.elements), withPrevious: false, delay: 0, duration: .3 } };
        insert(item);
      } catch (error) { setStatus(error instanceof Error ? error.message : String(error)); }
    }}/>
  </main>;
}

export default function NotebookPreview() {
  const [document, setDocument] = useState<NotebookDocument | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    void Promise.all([loadNotebook(), window.document.fonts.load('520 23px "Caveat Variable"'), window.document.fonts.load('500 14px "Mona Sans Variable"')])
      .then(([doc]) => { if (alive) setDocument(doc); }, reason => { if (alive) setError(reason instanceof Error ? reason.message : String(reason)); });
    return () => { alive = false; };
  }, []);
  if (error) return <div className="nc-load-error" role="alert"><p>无法打开日记 · {error}</p><button onClick={() => location.reload()}>重新连接本地服务</button></div>;
  if (!document) return <p role="status">正在读取日记…</p>;
  if (new URLSearchParams(location.search).get("view") === "book") return <FieldNotebook settings={document}/>;
  return <NotebookEditor initial={document}/>;
}
