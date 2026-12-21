import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import gsap from "gsap";
import Markdown from "react-markdown";
import { ArrowLeft, ArrowUpRight, ChevronLeft, ChevronRight, Pin, X } from "lucide-react";
import { sortNotices, type NoticeItem } from "@folio/shared";
import { mediaPath, sitePath } from "../lib/paths";
import { ENVELOPE_GEOMETRY as G, envelopeDuration, envelopeFoldProjection, envelopePocketScale, envelopeViewportLayout, isEnvelopeBusy, nextEnvelopePhase, type EnvelopeEvent, type EnvelopePhase, type EnvelopeRect } from "../lib/envelope-flow";
import "../styles/notice-envelope.css";

interface Props { notices: NoticeItem[]; editMode: boolean; slotRotate: number }
type Layout = ReturnType<typeof envelopeViewportLayout>;
const LAST_READ_MAIL_KEY = "day-miyoshi:lastReadMailId";
const photos = ["envelope-closed.png", "envelope-open.png", "letter-paper.jpg"].map(file => sitePath("images/envelope/" + file));
// 时长单位为秒，shade 为折页最大阴影。power3.out 的约33%时间对应约80%展开进度。
const FOLD = { extract: .38, unfold: .38, content: .16, close: .32, shade: .17, ease: "power3.out", revealAt: .33 };
const initialMotion = () => ({ unfold: 0, relocate: 0, flap: 0, pull: 0, detached: 0, float: 0, listAlpha: 0, content: 0, reader: 0, envelopeAlpha: 1, backdrop: 0 });
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
function mixRect(a: EnvelopeRect, b: EnvelopeRect, t: number): EnvelopeRect {
  return { left: mix(a.left, b.left, t), top: mix(a.top, b.top, t), width: mix(a.width, b.width, t), height: mix(a.height, b.height, t) };
}
function offsetLayout(layout: Layout, y: number): Layout {
  const move = (rect: EnvelopeRect) => ({ ...rect, top: rect.top + y });
  return { ...layout, envelopeRect: move(layout.envelopeRect), listRect: move(layout.listRect), readingRect: move(layout.readingRect) };
}
function imageSource(src?: string) {
  if (!src) return undefined;
  const match = /^\/media\/([a-zA-Z0-9][a-zA-Z0-9_-]*\.[a-zA-Z0-9]+)$/.exec(src);
  return match ? mediaPath(match[1]!) : src;
}

export default function NoticeEnvelope({ notices, editMode, slotRotate }: Props) {
  const ordered = useMemo(() => sortNotices(notices.filter(item => item.status === "published")), [notices]);
  const latest = useMemo(() => [...ordered].sort((a, b) => b.date.localeCompare(a.date))[0], [ordered]);
  const [lastReadId, setLastReadId] = useState<string | null>(null);
  const [readMemoryReady, setReadMemoryReady] = useState(false);
  const [newMailId, setNewMailId] = useState<string>();
  const unread = readMemoryReady && !!latest && latest.id !== lastReadId;
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const [phase, setPhase] = useState<EnvelopePhase>("closed");
  const phaseRef = useRef<EnvelopePhase>("closed");
  const [activeId, setActiveId] = useState<string>();
  const [artReady, setArtReady] = useState(false);
  const [artError, setArtError] = useState("");
  const [reduced, setReduced] = useState(false);
  const [layout, setLayout] = useState(() => envelopeViewportLayout({ width: 1280, height: 720 }));
  const layoutRef = useRef(layout);
  const motion = useRef(initialMotion());
  const queuedClose = useRef(false);
  const rotation = useRef(slotRotate);
  rotation.current = slotRotate;
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const envelope = useRef<HTMLDivElement>(null);
  const paperRatio = useRef(0);
  const openedArt = useRef<HTMLDivElement>(null);
  const closedArt = useRef<HTMLDivElement>(null);
  const foldedPaper = useRef<HTMLDivElement>(null);
  const foldLeaf = useRef<HTMLDivElement>(null);
  const foldShade = useRef<HTMLDivElement>(null);
  const foldCrease = useRef<HTMLDivElement>(null);
  const pocket = useRef<HTMLDivElement>(null);
  const listPaper = useRef<HTMLElement>(null);
  const listContent = useRef<HTMLDivElement>(null);
  const reader = useRef<HTMLElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const listHeading = useRef<HTMLHeadingElement>(null);
  const readingHeading = useRef<HTMLHeadingElement>(null);
  const prose = useRef<HTMLDivElement>(null);
  const timeline = useRef<gsap.core.Timeline | null>(null);
  const open = phase !== "closed";
  const busy = isEnvelopeBusy(phase);
  const activeIndex = ordered.findIndex(item => item.id === activeId);
  const active = ordered[activeIndex];
  const extraImages = active ? active.images.filter(file => !active.body.includes(file)) : [];

  useEffect(() => {
    try { setLastReadId(localStorage.getItem(LAST_READ_MAIL_KEY)); }
    catch (error) { console.warn("无法读取公告已读记录，本次仍可正常查看公告。", error); }
    setReadMemoryReady(true);
    const sync = (event: StorageEvent) => {
      if (event.key === LAST_READ_MAIL_KEY || event.key === null) setLastReadId(event.newValue);
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  useEffect(() => {
    if (phase === "closed") setNewMailId(undefined);
    if (phase !== "list" || !latest || !unread) return;
    setLastReadId(latest.id);
    try { localStorage.setItem(LAST_READ_MAIL_KEY, latest.id); }
    catch (error) { console.warn("无法保存公告已读记录，刷新后可能再次提醒。", error); }
  }, [phase, latest, unread]);

  const send = useCallback((event: EnvelopeEvent) => {
    const current = phaseRef.current;
    if (event.type === "CLOSE" && isEnvelopeBusy(current)) { queuedClose.current = true; return; }
    let next = nextEnvelopePhase(current, event);
    if (event.type === "ADVANCE" && (next === "list" || next === "reading") && queuedClose.current) {
      queuedClose.current = false;
      next = nextEnvelopePhase(next, { type: "CLOSE" });
    }
    if (next === current) return;
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const measure = useCallback(() => {
    const node = trigger.current;
    let anchorRect: EnvelopeRect | undefined;
    if (node) {
      const bounds = node.getBoundingClientRect();
      anchorRect = { left: bounds.left + bounds.width / 2 - node.clientWidth / 2, top: bounds.top + bounds.height / 2 - node.clientHeight / 2, width: node.clientWidth, height: node.clientHeight };
    }
    // Space for the separate visible controls, rather than a large transparent hit box.
    const viewport = dialog.current?.open ? dialog.current.getBoundingClientRect() : { width: document.documentElement.clientWidth, height: window.innerHeight };
    const next = offsetLayout(envelopeViewportLayout({ width: viewport.width, height: viewport.height, anchorRect }), 0);
    if (paperRatio.current) {
      const ratio = paperRatio.current;
      const height = Math.min(900, viewport.height - 2 * next.margin, (viewport.width - 2 * next.margin) / ratio);
      const width = height * ratio;
      next.listRect = next.readingRect = { width, height, left: (viewport.width-width)/2, top:(viewport.height-height)/2 };
    }
    if (anchorRect) {
      const scale = anchorRect.width / G.body.width;
      next.originEnvelopeRect = { left: anchorRect.left - G.body.x * scale, top: anchorRect.top - G.body.y * scale, width: G.master.width * scale, height: G.master.height * scale };
    }
    if (JSON.stringify(layoutRef.current) === JSON.stringify(next)) return;
    layoutRef.current = next;
    setLayout(next);
  }, []);

  const paint = useCallback(() => {
    const m = motion.current;
    const l = layoutRef.current;
    if (!envelope.current || !l.originEnvelopeRect) return;
    const rect = mixRect(l.originEnvelopeRect, l.envelopeRect, m.relocate);
    const scale = rect.width / G.master.width;
    const angle = rotation.current * (1 - m.relocate) * Math.PI / 180;
    const a = scale * Math.cos(angle), b = scale * Math.sin(angle), c = -b, d = a;
    const cx = G.body.x + G.body.width / 2, cy = G.body.y + G.body.height / 2;
    const tx = rect.left + cx * scale - a * cx - c * cy;
    const ty = rect.top + cy * scale - b * cx - d * cy;
    envelope.current.style.transform = "matrix(" + [a, b, c, d, tx, ty].join(",") + ")";
    envelope.current.style.opacity = String(m.envelopeAlpha);
    if (openedArt.current) openedArt.current.style.opacity = String(m.flap);
    if (closedArt.current) closedArt.current.style.opacity = String(1-m.flap);
    if (pocket.current) { pocket.current.style.transform = envelope.current.style.transform; pocket.current.style.opacity = String(m.flap * m.envelopeAlpha); }
    const target = l.listRect;
    const fold = envelopeFoldProjection(m.unfold, target.height);
    const paperScale = mix(envelopePocketScale(l.envelopeRect, target), 1, m.float) * fold.scale;
    const startX = l.envelopeRect.left + l.envelopeRect.width / 2 - target.width / 2;
    const startY = l.envelopeRect.top + (G.body.y + G.body.height) / G.master.height * l.envelopeRect.height - target.height / 2;
    const extractedY = l.envelopeRect.top + G.body.y / G.master.height * l.envelopeRect.height - target.height / 2;
    if (foldedPaper.current) {
      // Scale around the crease; keep the folded sheet centered while it moves out of the pocket.
      const y = mix(mix(startY, extractedY, m.pull), target.top + target.height * paperScale / 4 * (1 - m.unfold), m.float);
      foldedPaper.current.style.perspective = fold.perspective + "px";
      foldedPaper.current.style.transform = "translate(" + mix(startX,target.left,m.float) + "px," + y + "px) scale(" + paperScale + ")";
      foldedPaper.current.style.display = m.detached === 1 || reduced ? "none" : "block";
      foldedPaper.current.style.opacity = String(reduced ? 0 : m.flap * (1-m.detached));
    }
    if (foldLeaf.current) foldLeaf.current.style.transform = "rotateX(" + fold.angle + "deg)";
    if (foldShade.current) foldShade.current.style.opacity = String(FOLD.shade * (1-m.unfold));
    if (foldCrease.current) foldCrease.current.style.opacity = String(.2 * (1-m.unfold));
    if (listPaper.current) {
      listPaper.current.style.transform = "translate(" + target.left + "px," + target.top + "px)";
      listPaper.current.style.opacity = String(m.listAlpha);
      listPaper.current.dataset.folding = String(m.detached < 1);
      const image = listPaper.current.querySelector<HTMLElement>(".ne2-photo-paper");
      if (image) image.style.opacity = String(m.detached);
    }
    if (listContent.current) listContent.current.style.opacity = String(m.content);
    const tools = listPaper.current?.querySelector<HTMLElement>(".ne2-tools");
    if (tools) tools.style.opacity = String(m.content);
    if (reader.current) {
      reader.current.style.transform = "translate(" + l.readingRect.left + "px," + (l.readingRect.top + 16 * (1 - m.reader)) + "px) scale(" + (0.985 + 0.015 * m.reader) + ")";
      reader.current.style.opacity = String(m.reader);
    }
    if (backdrop.current) backdrop.current.style.opacity = String(m.backdrop);
  }, [reduced]);

  useEffect(() => {
    setRoot(document.body);
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(query.matches);
    const change = () => setReduced(query.matches);
    query.addEventListener("change", change);
    let alive = true;

    const preload = (urls: string[]) => Promise.all(urls.map(async src => {
      const image = new Image();

      image.src = src;
      await image.decode();
      return image;
    }));
    preload(photos).then(images => {
      if (alive) paperRatio.current = images[2]!.naturalWidth / images[2]!.naturalHeight;
    })
      .then(() => { if (alive) setArtReady(true); })
      .catch(() => { if (alive) setArtError("信封素材加载失败，请检查素材配置。"); });
    return () => { alive = false; query.removeEventListener("change", change); timeline.current?.kill(); };
  }, []);

  useEffect(() => {
    if (!open) return;
    const observer = new ResizeObserver(measure);
    if (dialog.current) observer.observe(dialog.current);
    window.addEventListener("resize", measure);
    return () => { observer.disconnect(); window.removeEventListener("resize", measure); };
  }, [open, measure]);

  useLayoutEffect(() => { paint(); }, [layout, paint]);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) { element.close(); trigger.current?.focus({ preventScroll: true }); }
  }, [open, root]);

  useLayoutEffect(() => {
    if (!root || phase === "closed") return;
    timeline.current?.kill();
    if (!isEnvelopeBusy(phase)) {
      paint();
      if (phase === "list") listHeading.current?.focus({ preventScroll: true });
      else readingHeading.current?.focus({ preventScroll: true });
      return;
    }
    const m = motion.current;
    if (phase === "resealing") measure();
    const duration = (step: Parameters<typeof envelopeDuration>[1]) => envelopeDuration(reduced, step);
    const tl = gsap.timeline({ paused: true, onUpdate: paint, onComplete: () => {
      if (timeline.current === tl && phaseRef.current === phase) send({ type: "ADVANCE" });
    } });
    timeline.current = tl;
    if (phase === "unsealing") {
      tl.to(m, { relocate: 1, backdrop: 1, duration: duration("opening"), ease: "power2.inOut" }, 0);
    } else if (phase === "opening") {
      tl.to(m, { flap: 1, duration: duration("opening"), ease: "power1.inOut" });
    } else if (phase === "extracting") {
      const t = reduced ? .12 : FOLD.extract;
      tl.to(m, {pull:1,duration:t,ease:"power2.inOut"})
        .to(m, {float:1,envelopeAlpha:0,duration:t,ease:"power2.inOut"})
        .to(m, {unfold:1,duration:reduced ? .12 : FOLD.unfold,ease:FOLD.ease})
        .set(m,{listAlpha:1}, "<" + (FOLD.revealAt * 100) + "%")
        .to(m,{content:1,duration:FOLD.content}, "<")
        .set(m,{detached:1});
    } else if (phase === "to-reading") {
      tl.to(m, { listAlpha: 0, duration: duration("feedback") }, 0)
        .to(m, { reader: 1, envelopeAlpha: 0.08, duration: duration("to-reading"), ease: "power2.out" }, 0);
    } else if (phase === "to-list") {
      tl.to(m, { reader: 0, duration: duration("feedback") }, 0)
        .to(m, { listAlpha: 1, envelopeAlpha: 0.2, duration: duration("to-list"), ease: "power2.out" }, 0);
    } else if (phase === "returning") {
      tl.to(m,{reader:0,listAlpha:1,content:0,duration:FOLD.content})
        .set(m,{detached:0,listAlpha:0})
        .to(m,{unfold:0,duration:reduced ? .12 : FOLD.close,ease:"power2.inOut"})
        .to(m,{float:0,envelopeAlpha:1,duration:reduced ? .12 : FOLD.extract,ease:"power2.inOut"})
        .to(m,{pull:0,duration:reduced ? .12 : FOLD.extract,ease:"power2.inOut"});
    } else if (phase === "closing") {
      tl.to(m, { flap: 0, duration: duration("closing"), ease: "power1.inOut" });
    } else if (phase === "resealing") {
      tl.to(m, { relocate: 0, backdrop: 0, duration: duration("opening"), ease: "power2.inOut" }, 0);
    }
    paint();
    tl.play();
    // Embedded or background views can throttle RAF; completion must still be finite.
    const completion = window.setTimeout(() => {
      if (timeline.current === tl && phaseRef.current === phase) tl.totalProgress(1, false);
    }, tl.duration() * 1000 + 100);
    return () => { window.clearTimeout(completion); tl.kill(); if (timeline.current === tl) timeline.current = null; };
  }, [phase, reduced, root, paint, send, measure]);

  useEffect(() => { if (prose.current) prose.current.scrollTop = 0; }, [activeId]);

  useEffect(() => {
    if (editMode && phaseRef.current !== "closed") {
      timeline.current?.kill();
      queuedClose.current = false;
      phaseRef.current = "closed";
      setPhase("closed");
    }
  }, [editMode]);

  function openEnvelope() {
    if (editMode || !artReady || phaseRef.current !== "closed") return;
    setNewMailId(unread ? latest!.id : undefined);
    measure();
    motion.current = initialMotion();
    queuedClose.current = false;
    send({ type: "OPEN" });
  }
  function readNotice(id: string) {
    if (phaseRef.current !== "list" || !ordered.some(item => item.id === id)) return;
    if (id === newMailId) setNewMailId(undefined);
    setActiveId(id);
    send({ type: "READ", noticeId: id });
  }
  function adjacent(delta: number) {
    if (phaseRef.current !== "reading") return;
    const item = ordered[activeIndex + delta];
    if (item) setActiveId(item.id);
  }

  const closedImage = <span className="ne2-crop"><img src={photos[0]} alt="" draggable={false}/></span>;
  const paperImage = <img className="ne2-photo-paper" src={photos[2]} alt="" draggable={false}/>;
  const panelStyle = (rect: EnvelopeRect) => ({ width: rect.width, height: rect.height });
  return <>
    <button ref={trigger} className="ne2-trigger" type="button" data-editing={editMode} data-hidden={open} data-unread={unread && !editMode && !open && artReady}
      tabIndex={editMode ? -1 : 0} disabled={!artReady || !!artError} aria-busy={!artReady} aria-haspopup="dialog" aria-expanded={open}
      aria-label={"拆开网站公告信封（共 " + ordered.length + " 条公告）"} onClick={openEnvelope}>
      <span className="ne2-unread-motion">{closedImage}</span>
    </button>
    {artError && <p className="ne2-error" role="alert">{artError}</p>}
    {root && createPortal(<dialog ref={dialog} className="ne2-dialog" data-phase={phase} data-art-mode="photo"
      aria-label="网站信笺公告" onCancel={event => { event.preventDefault(); send({ type: "CLOSE" }); }}
      onClose={event => {
        if (event.currentTarget.open || phaseRef.current === "closed") return;
        timeline.current?.kill();
        queuedClose.current = false;
        motion.current = initialMotion();
        phaseRef.current = "closed";
        setPhase("closed");
        trigger.current?.focus({ preventScroll: true });
      }}>
      <div ref={backdrop} className="ne2-backdrop" onClick={() => { if (!isEnvelopeBusy(phaseRef.current)) send({ type: "CLOSE" }); }}/>
      <div className="ne2-status" role="status" aria-live="polite">{busy ? "正在" + (phase === "returning" || phase === "closing" || phase === "resealing" ? "收回信笺" : "展开信笺") : ""}</div>
      <div ref={envelope} className="ne2-envelope" aria-hidden="true">

          <div ref={openedArt} className="ne2-open-art">
            <div className="ne2-open-crop"><img src={photos[1]} alt="" draggable={false}/></div>


          </div>
          <div ref={closedArt} className="ne2-photo-closed">{closedImage}</div>
      </div>
      <div ref={foldedPaper} className="ne2-fold-stage" style={panelStyle(layout.listRect)} aria-hidden="true">
        <div className="ne2-fold-top" style={{backgroundImage: 'url("'+photos[2]+'")'}}/>
        <div ref={foldLeaf} className="ne2-fold-leaf">
          <div className="ne2-fold-face" style={{backgroundImage: 'url("'+photos[2]+'")'}}><span ref={foldShade}/></div>
          <div className="ne2-fold-back" style={{backgroundImage: 'url("'+photos[2]+'")'}}/>
        </div>
        <div ref={foldCrease} className="ne2-fold-crease"/>
      </div>
      <div ref={pocket} className="ne2-envelope ne2-front-pocket" aria-hidden="true"><div className="ne2-open-crop ne2-photo-pocket"><img src={photos[1]} alt=""/></div></div>
      <section ref={listPaper} className="ne2-paper ne2-list-paper" style={panelStyle(layout.listRect)} aria-label="公告列表" aria-hidden={phase !== "list"} inert={phase !== "list"}>
        {paperImage}
        <div ref={listContent} className="ne2-list-content">
          <h2 ref={listHeading} tabIndex={-1}>网站公告</h2>
          <div className="ne2-list-scroll">
            {ordered.length ? <ol>{ordered.map((item, index) => <li key={item.id}><button type="button" disabled={phase !== "list"} onClick={() => readNotice(item.id)}>
              <span className="ne2-number">{String(index + 1).padStart(2, "0")}</span>
              <span className="ne2-list-title">{item.title}<time dateTime={item.date}>{item.date}</time></span>
              {item.id === newMailId && <span className="ne2-new" aria-label="新邮件">NEW</span>}
              {item.pinned && <span className="ne2-pin"><Pin size={12}/><span>置顶</span></span>}
            </button></li>)}</ol> : <p className="ne2-empty">暂无已发布公告</p>}
          </div>
          <p className="ne2-count">共 {ordered.length} 封信笺</p>
        </div>
        <div className="ne2-tools"><button type="button" onClick={() => send({ type: "CLOSE" })} aria-label="收回公告信封"><X size={16}/>收回信笺</button></div>
      </section>
      <article ref={reader} className="ne2-paper ne2-reading-paper" style={panelStyle(layout.readingRect)} aria-label={active?.title || "公告正文"} aria-hidden={phase !== "reading"} inert={phase !== "reading"}>
        {paperImage}
        <div ref={prose} className="ne2-reading-scroll" tabIndex={phase === "reading" ? 0 : -1}>
          {active ? <>
            <header className="ne2-reading-heading"><h2 ref={readingHeading} tabIndex={-1}>{active.title}</h2><div><time dateTime={active.date}>{active.date}</time>{active.pinned && <span className="ne2-pin"><Pin size={12}/>置顶公告</span>}</div></header>
            <div className="ne2-prose"><Markdown components={{
              img: ({ src, alt }) => <img src={imageSource(src)} alt={alt || "公告配图"} loading="lazy"/>,
              a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
            }}>{active.body}</Markdown>
              {extraImages.map(file => <img key={file} src={mediaPath(file)} alt={active.title + " 配图"} loading="lazy"/>)}
              {active.linkUrl && <p><a className="ne2-related-link" href={active.linkUrl} target={active.linkUrl.startsWith("mailto:") ? undefined : "_blank"} rel="noopener noreferrer">{active.linkLabel || "查看相关链接"}<ArrowUpRight size={15}/></a></p>}
            </div>
          </> : <p>该公告已移除，可返回列表查看其他公告。</p>}
        </div>
        <div className="ne2-tools ne2-reading-tools">
          <button type="button" disabled={phase !== "reading"} onClick={() => send({ type: "BACK" })}><ArrowLeft size={16}/>返回列表</button>
          <div className="ne2-adjacent"><button type="button" aria-label="上一篇公告" disabled={phase !== "reading" || activeIndex <= 0} onClick={() => adjacent(-1)}><ChevronLeft size={16}/></button><span>{activeIndex + 1} / {ordered.length}</span><button type="button" aria-label="下一篇公告" disabled={phase !== "reading" || activeIndex >= ordered.length - 1} onClick={() => adjacent(1)}><ChevronRight size={16}/></button></div>
          <button type="button" onClick={() => send({ type: "CLOSE" })} aria-label="关闭并收回公告信封"><X size={16}/><span>收回</span></button>
        </div>
      </article>
    </dialog>, root)}
  </>;
}

