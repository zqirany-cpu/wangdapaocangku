import gsap from "gsap";
import { animationSchedule, type ScheduledContent } from "./animation-schedule";

type Graphics = SVGGraphicsElement;

// Static ink segments reveal along the real path. Only their opacity changes.
function ink(paths: SVGGeometryElement[], duration: number, timeline: gsap.core.Timeline, start: number) {
  const count = Math.max(2, Math.ceil(duration * 90));
  let marks: SVGGeometryElement[][] = [];
  const clear = () => { marks.flat().forEach(mark => mark.remove()); marks = []; };
  const pen = { progress: 0 };
  gsap.set(paths, { opacity: 0 });
  timeline.to(pen, {
    progress: 1,
    duration,
    ease: "none",
    onStart() {
      clear();
      marks = paths.map(path => Array.from({ length: count }, (_, index) => {
        const mark = path.cloneNode() as SVGGeometryElement;
        mark.removeAttribute("id");
        mark.setAttribute("pathLength", String(count));
        mark.setAttribute("stroke-dasharray", `1 ${count}`);
        mark.setAttribute("stroke-dashoffset", String(-index));
        mark.style.fill = "none";
        mark.dataset.inkSegment = String(index);
        path.after(mark);
        return mark;
      }));
    },
    onUpdate() {
      marks.forEach(row => row.forEach((mark, index) => {
        mark.style.opacity = String(Math.max(0, Math.min(1, pen.progress * count - index)));
      }));
    },
    onComplete: clear,
  }, start);
  timeline.set(paths, { opacity: 1 }, start + duration);
  return clear;
}

function revealText(groups: Graphics[], timeline: gsap.core.Timeline, start: number, duration: number) {
  const rows = groups.map(group => [...group.querySelectorAll<SVGTSpanElement>("tspan")]);
  if (!rows[0].length) {
    timeline.fromTo(groups, { opacity: 0 }, { opacity: 1, duration, ease: "none" }, start);
    return;
  }
  gsap.set(rows.flat(), { opacity: 0 });
  const step = duration / rows[0].length;
  for (let letter = 0; letter < rows[0].length; letter++) {
    timeline.fromTo(rows.map(row => row[letter]), { opacity: 0 }, { opacity: 1, duration: Math.min(.08, step), ease: "none" }, start + letter * step);
  }
}

function revealDrawing(groups: Graphics[], timeline: gsap.core.Timeline, start: number, duration: number, cleanup: (() => void)[]) {
  const paths = groups.map(group => [...group.querySelectorAll<SVGGeometryElement>("path,line,polyline,polygon,rect,circle,ellipse")]
    .filter(path => !path.closest("defs,clipPath,mask,pattern,marker") && (path.classList.contains("t") || getComputedStyle(path).stroke !== "none")));
  if (!paths[0].length) {
    timeline.fromTo(groups, { opacity: 0, y: 4 }, { opacity: 1, y: 0, duration, ease: "power2.out" }, start);
    return;
  }
  const lengths = paths[0].map(path => path.getTotalLength());
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let time = start;
  paths[0].forEach((_, index) => {
    const portion = total ? duration * lengths[index] / total : duration / paths[0].length;
    cleanup.push(ink(paths.map(row => row[index]), portion, timeline, time));
    time += portion;
  });
  const strokes = new Set(paths.flat());
  const fills = groups.flatMap(group => [...group.querySelectorAll<Graphics>("path,rect,circle,ellipse,polygon,polyline,image")])
    .filter(node => !node.closest("defs,clipPath,mask,pattern,marker") && !strokes.has(node as SVGGeometryElement));
  if (fills.length) timeline.fromTo(fills, { opacity: 0 }, { opacity: 1, duration: Math.min(.12, duration) }, start + duration - Math.min(.12, duration));
}

function legacyItems(copy: SVGSVGElement): ScheduledContent[] {
  return [...copy.querySelectorAll<Graphics>("path.t, text.nota, .postit, .ritaglio, .biglietto, .graffetta")].map((node, index) => {
    node.dataset.legacyAnimation = String(index);
    return { id: String(index), type: node.matches("path") ? "drawing" : node.matches("text") ? "text" : "image", animation: { order: index, withPrevious: false, delay: 0, duration: .18 } };
  });
}

export function createContentAnimation(copies: SVGSVGElement[], elements?: readonly ScheduledContent[]) {
  let status: "idle" | "playing" | "complete" = "idle";
  const timeline = gsap.timeline({ paused: true, onComplete: () => { status = "complete"; } });
  const cleanup: (() => void)[] = [];
  const reset: (() => void)[] = [];
  const legacy = elements === undefined;
  const source = elements ?? legacyItems(copies[0]);
  if (legacy) for (const copy of copies.slice(1)) legacyItems(copy);
  const scheduled = animationSchedule(source);
  for (const item of scheduled) {
    const outers = copies.map(copy => legacy
      ? copy.querySelector<Graphics>(`[data-legacy-animation="${item.element.id}"]`)!
      : copy.querySelector<Graphics>(`[data-element-id="${item.element.id}"]`)!);
    const groups = outers.map(outer => outer.querySelector<Graphics>("[data-content]") ?? outer);
    const { type } = item.element;
    const { start, duration } = item;
    if (type === "text") {
      revealText(groups, timeline, start, duration);
    } else if (type === "drawing") {
      if (legacy && groups[0] instanceof SVGPathElement) {
        cleanup.push(ink(groups as SVGGeometryElement[], duration, timeline, start));
      } else revealDrawing(groups, timeline, start, duration, cleanup);
    } else if (type === "polaroid") {
      const shadows = groups.flatMap(group => [...group.querySelectorAll<Graphics>("[data-photo-shadow]")]);
      const drop = { progress: 0 };
      const paint = () => {
        const lift = 1 - drop.progress;
        for (const group of groups) {
          group.style.transformBox = "fill-box";
          group.style.transformOrigin = "50% 50%";
          group.style.transform = lift ? `perspective(700px) translate3d(0,${-22 * lift}px,${8 * lift}px) rotateX(${12 * lift}deg) rotateZ(${-4 * lift}deg) scale(${1 + .045 * lift})` : "none";
          group.style.opacity = String(drop.progress);
        }
      };
      paint();
      reset.push(() => { drop.progress = 0; paint(); });
      timeline.fromTo(drop, { progress: 0 }, { progress: 1, duration, ease: "power2.out", onUpdate: paint }, start);
      if (shadows.length) timeline.fromTo(shadows,
        { opacity: .48, y: 10, scale: 1.12, transformOrigin: "50% 50%" },
        { opacity: 1, y: 0, scale: 1, duration, ease: "power2.out" }, start);
    } else {
      timeline.fromTo(groups, { opacity: 0, y: -7, scale: 1.018, transformOrigin: "50% 50%" },
        { opacity: 1, y: 0, scale: 1, duration, ease: "power2.out" }, start);
    }
    for (const outer of outers) {
      outer.dataset.animationStart = String(start);
      outer.dataset.animationEnd = String(item.end);
    }
  }
  // A completely empty page still has a usable, paused sequence.
  if (!scheduled.length) timeline.to({}, { duration: 0 });
  return {
    timeline,
    get status() { return status; },
    start() { if (status === "idle") { status = "playing"; timeline.play(); } },
    rewind() { timeline.pause(0); cleanup.forEach(clear => clear()); reset.forEach(paint => paint()); status = "idle"; },
    complete() { timeline.progress(1).pause(); cleanup.forEach(clear => clear()); status = "complete"; },
    dispose() { timeline.kill(); cleanup.forEach(clear => clear()); },
  };
}
