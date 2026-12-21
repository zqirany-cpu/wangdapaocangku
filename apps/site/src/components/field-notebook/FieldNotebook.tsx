import { useLayoutEffect, useRef, useState, type CSSProperties, type Ref, useImperativeHandle } from "react";
import gsap from "gsap";
import { layout, pagePosition, turnProgress } from "./geometry";
import { residentPages } from "./animation-schedule";
import { createSheet } from "./sheet";
import { original, type NotebookSettings } from "./settings";
import artwork from "./sketches.html?raw";
import { isNotebookDocument } from "./model";
import "./notebook.css";

export interface NotebookHandle {
  go: (index: number) => void;
  replay: () => void;
}

interface Props {
  settings?: NotebookSettings;
  playbackRate?: number;
  ref?: Ref<NotebookHandle>;
  onPage?: (index: number) => void;
  onSequenceDuration?: (seconds: number) => void;
}

type Sheet = ReturnType<typeof createSheet>;

export default function FieldNotebook({ settings = original, playbackRate = 1, ref, onPage, onSequenceDuration }: Props) {
  const reader = useRef<HTMLDivElement>(null);
  const current = useRef(settings);
  const rate = useRef(playbackRate);
  const active = useRef(0);
  const mounted = useRef(false);
  const controller = useRef<{ refresh: () => void; replay: () => void } | null>(null);
  const [reduced, setReduced] = useState(false);
  const { pages, sketches, colors, paper, text } = settings;
  const pageData = isNotebookDocument(settings) ? settings.pageData : undefined;
  const vars = Object.fromEntries(Object.entries(colors).map(([key, color]) => ["--" + key, color]));

  function go(index: number) {
    if (!pages || !reader.current) return;
    const root = reader.current!;
    const next = Math.max(0, Math.min(pages - 1, index));
    const top = pagePosition(next, pages) * (root.scrollHeight - root.clientHeight);
    root.scrollTo({ top, behavior: reduced ? "instant" : "smooth" });
  }
  useImperativeHandle(ref, () => ({ go, replay: () => controller.current?.replay() }));

  useLayoutEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useLayoutEffect(() => {
    current.current = settings;
    rate.current = playbackRate;
    controller.current?.refresh();
  }, [settings, playbackRate]);

  useLayoutEffect(() => {
    if (!pages) {
      active.current = 0;
      mounted.current = false;
      controller.current = { refresh() {}, replay() {} };
      onSequenceDuration?.(0);
      return () => { controller.current = null; };
    }
    const root = reader.current!;
    const stage = root.querySelector<HTMLElement>(".palco")!;
    const title = stage.querySelector<HTMLElement>(".testata__titolo")!;
    const container = stage.querySelector<HTMLElement>(".pagine")!;
    const hint = stage.querySelector<HTMLElement>(".cenno")!;
    const props = stage.querySelector<HTMLElement>(".stationery")!;
    const source = document.createElement("template");
    source.innerHTML = artwork;
    const pencil = source.content.querySelector<SVGSVGElement>(".matita")!;
    props.append(pencil);
    const templates = source.content.querySelectorAll("template");
    const events = new AbortController();
    const { signal } = events;
    const sheets = new Map<number, Sheet>();
    const rebounds = new Map<number, gsap.core.Timeline>();
    const cursor = { value: 0 };
    let previous = -1;
    let tilt: number;
    let pencilAngle: number;
    let height = 0;
    let intro: gsap.core.Timeline | undefined;

    function dispose(index: number, sheet: Sheet) {
      rebounds.get(index)?.kill();
      rebounds.delete(index);
      gsap.killTweensOf(sheet.state);
      sheet.drawing?.dispose();
      sheet.el.remove();
    }
    function reconcile(index: number) {
      const wanted = residentPages(index, pages);
      const keep = new Set(wanted);
      let changed = false;
      for (const [i, sheet] of sheets) {
        if (!keep.has(i)) { dispose(i, sheet); sheets.delete(i); changed = true; }
      }
      for (const i of wanted) {
        if (sheets.has(i)) continue;
        const page = isNotebookDocument(current.current) ? current.current.pageData[i] : undefined;
        const templateIndex = page ? page.templateIndex : i;
        const sheet = createSheet(container, templateIndex === null ? undefined : templates[templateIndex], current.current, i, reduced);
        sheets.set(i, sheet);
        changed = true;
      }
      if (changed) container.append(...[...sheets].sort(([a], [b]) => a - b).map(([, sheet]) => sheet.el));
      root.dataset.residentPages = String(sheets.size);
    }
    function measure() {
      tilt = current.current.tilt;
      pencilAngle = layout(stage, tilt, pages);
      gsap.set(pencil, { rotation: pencilAngle });
      if (height && height !== root.clientHeight) root.scrollTop = cursor.value * (root.scrollHeight - root.clientHeight);
      height = root.clientHeight;
      sheets.forEach(sheet => sheet.paint(current.current.curl));
    }
    function heading(index: number) {
      const sign = index > previous ? 1 : -1;
      const name = pageData ? pageData[index].title : sketches[index].name;
      const row = document.createElement("span");
      row.className = "riga-titolo";
      row.setAttribute("aria-label", name);
      for (const letter of name) {
        const span = document.createElement("span");
        span.className = "lettera";
        span.setAttribute("aria-hidden", "true");
        span.textContent = letter;
        row.append(span);
      }
      if (reduced) title.replaceChildren(row);
      else {
        const oldRows = [...title.children] as HTMLElement[];
        oldRows.slice(0, -1).forEach(old => { gsap.killTweensOf(old.children); old.remove(); });
        for (const old of oldRows.slice(-1)) {
          gsap.killTweensOf(old.children);
          old.style.position = "absolute";
          gsap.to(old.children, { opacity: 0, y: -18 * sign, rotation: -8 * sign, duration: .22, stagger: { amount: .1 }, onComplete: () => old.remove() });
        }
        title.append(row);
        gsap.from(row.children, { y: sign * 22, rotation: sign * 10, opacity: 0, duration: .26, ease: "back.out(2.4)", stagger: { amount: .14 } });
      }
      active.current = previous = index;
      onPage?.(index);
      onSequenceDuration?.(sheets.get(index)?.drawing?.timeline.duration() ?? 0);
    }
    function render() {
      const { speed, curl } = current.current;
      const time = cursor.value * (pages > 1 ? 1.52 + (pages - 2) * 1.55 : 0);
      const turning = pages > 1 ? Math.max(0, Math.min(pages - 2, Math.floor(Math.max(0, time - .22) / 1.55))) : 0;
      const progress = pages > 1 ? turnProgress(cursor.value, pages, turning) : 0;
      const index = pages > 1 ? turning + (progress >= .5 ? 1 : 0) : 0;
      reconcile(index);
      for (const [i, sheet] of [...sheets].sort(([a], [b]) => a - b)) {
        const { state, drawing, paint } = sheet;
        const p = i === pages - 1 ? 0 : turnProgress(cursor.value, pages, i);
        const before = state.progress;
        state.progress = p;
        if (!reduced && before !== p) {
          const direction = Math.sign(p - before);
          const update = () => paint(current.current.curl);
          if (state.direction !== direction) {
            gsap.to(state, { direction, duration: .35, onUpdate: update, overwrite: "auto" });
          }
          if (previous >= 0 && ((before < .985 && p >= .985) || (before > .015 && p <= .015))) {
            rebounds.get(i)?.kill();
            rebounds.set(i, gsap.timeline({ onUpdate: update }).to(state, { bounce: -direction * 10, duration: .09 })
              .to(state, { bounce: 0, duration: .31, ease: "bounce.out" }));
          }
        }
        if (drawing) {
          const prior = i === 0 ? 1 : turnProgress(cursor.value, pages, i - 1);
          if (p > .02 || i < index) {
            if (drawing.status !== "complete") drawing.complete();
          } else if (prior >= .45) {
            if (drawing.status === "idle") {
              drawing.start();
              gsap.fromTo(pencil, { rotation: pencilAngle - 4 }, { rotation: pencilAngle, duration: .38, ease: "power2.out", overwrite: "auto" });
            }
          } else if (prior <= .25 && drawing.status !== "idle") drawing.rewind();
          drawing.timeline.timeScale(speed * rate.current);
          sheet.el.dataset.animationState = drawing.status;
        }
        paint(curl);
      }
      const stack = pages - (pages > 1 ? turning + progress : 0);
      stage.style.setProperty("--stack", String(Math.min(8, Math.max(2, stack * 1.3)) / 6.5));
      if (index !== previous) heading(index);
    }
    function scroll() {
      const distance = root.scrollHeight - root.clientHeight;
      const value = distance ? root.scrollTop / distance : 0;
      gsap.to(hint, { opacity: value > .02 ? 0 : 1, duration: reduced ? 0 : .2, overwrite: true });
      gsap.to(cursor, { value, duration: reduced ? 0 : .36, ease: "power2.out", overwrite: true, onUpdate: render });
    }
    function replay() {
      gsap.killTweensOf(cursor);
      root.scrollTop = 0;
      gsap.set(hint, { opacity: 1, overwrite: true });
      cursor.value = 0;
      previous = -1;
      rebounds.forEach(timeline => timeline.kill());
      rebounds.clear();
      for (const sheet of sheets.values()) {
        gsap.killTweensOf(sheet.state);
        Object.assign(sheet.state, { progress: 0, direction: 1, bounce: 0 });
        sheet.drawing?.rewind();
      }
      title.replaceChildren();
      render();
      if (!reduced) {
        intro?.kill();
        intro = gsap.timeline()
          .fromTo(stage.querySelector(".vista"), { y: 70, rotation: 2.5, opacity: 0 }, { opacity: 1, y: 0, rotation: 0, duration: .4, ease: "power3.out" })
          .fromTo(pencil, { x: 140, opacity: 0 }, { x: 0, opacity: 1, duration: .35, ease: "back.out(1.6)" }, .05)
          .fromTo(stage.querySelector(".gomma"), { y: -50, scale: 1.25, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: .3, ease: "bounce.out" }, .1);
      }
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    const initial = Math.min(active.current, pages - 1);
    cursor.value = pagePosition(initial, pages);
    root.scrollTop = cursor.value * (root.scrollHeight - root.clientHeight);
    if (!mounted.current) {
      mounted.current = true;
      replay();
    } else {
      gsap.set(stage.querySelector(".vista"), { opacity: 1, y: 0, rotation: 0 });
      gsap.set(stage.querySelector(".gomma"), { opacity: 1, y: 0, scale: 1 });
      render();
    }
    root.addEventListener("scroll", scroll, { signal });
    if (!reduced) {
      pencil.addEventListener("pointerenter", () => gsap.to(pencil, { keyframes: { x: [0, 10, -4, 0] }, duration: .2, overwrite: "auto" }), { signal });
      const eraser = stage.querySelector<HTMLElement>(".gomma")!;
      eraser.addEventListener("pointerenter", () => gsap.to(eraser, { keyframes: { scale: [1, 1.12, .96, 1] }, duration: .2, overwrite: "auto" }), { signal });
    }
    controller.current = { replay, refresh() {
      if (tilt !== current.current.tilt) measure();
      sheets.forEach(sheet => sheet.paint(current.current.curl));
      render();
    } };
    return () => {
      controller.current = null;
      events.abort();
      observer.disconnect();
      intro?.kill();
      rebounds.forEach(timeline => timeline.kill());
      gsap.killTweensOf([cursor, ...stage.querySelectorAll("*")]);
      for (const [i, sheet] of sheets) dispose(i, sheet);
      sheets.clear();
      title.replaceChildren();
      pencil.remove();
    };
  }, [pages, sketches, pageData, reduced, onPage, onSequenceDuration]);

  if (!pages) return <div className="field-notebook" style={{ ...vars, display: "grid", placeItems: "center" } as CSSProperties} ref={reader} role="region" aria-label="日记本"><p>还没有日记</p></div>;
  return <div className={`field-notebook carta-${paper}`} style={vars as CSSProperties} ref={reader}
    tabIndex={0} role="region" aria-label={text.studio + " " + text.series} onKeyDown={event => {
      const delta = ["ArrowDown", "ArrowRight", "PageDown"].includes(event.key) ? 1 : ["ArrowUp", "ArrowLeft", "PageUp"].includes(event.key) ? -1 : 0;
      const next = active.current + delta;
      if (delta && next >= 0 && next < pages) { event.preventDefault(); go(next); }
    }}>
    <div style={{ height: `${pages > 1 ? 160 + (pages - 1) * 120 : 100}%` }}>
      <div className="palco">
        <header className="testata">
          <p className="testata__marchio">{text.studio} <span>{text.series}</span></p>
          <p className="testata__titolo" aria-live="polite"/>
        </header>
        <div className="vista" aria-hidden="true">
          <div className="piano">
            <div className="tappetino"/>
            <div className="stationery"/>
            <div className="gomma"><span>{text.eraser}</span></div>
            <div className="cartone cartone--giu"><div className="spessore"/></div>
            <div className="cartone cartone--su">
              <div className="cartone__dentro">
                <p className="cartone__nome">{text.owner}</p>
                <p className="cartone__riga">{text.subtitle}</p>
                <p className="cartone__riga">{text.message}</p>
              </div>
              <div className="cartone__fori"/><div className="ombra"/>
            </div>
            <div className="pagine"/>
            <div className="binding-wire"/>
          </div>
        </div>
        <p className="cenno"><span>{text.scroll}</span><span>{text.swipe}</span></p>
      </div>
    </div>
  </div>;
}
