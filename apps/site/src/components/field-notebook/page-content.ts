import type { NotebookSettings } from "./settings";
import { isNotebookDocument, pageTemplates, PAGE_WIDTH, PAGE_HEIGHT, type NotebookDocument, type NotebookElement } from "./model";
import { createPolaroidPhoto } from "./PolaroidPhoto";
import { sanitizeSvg } from "./sketch-assets";

const ns = "http://www.w3.org/2000/svg";
const scraps = ".postit, .graffetta, .ritaglio, .biglietto";
let measurement: CanvasRenderingContext2D | null = null;
let svgInstance = 0;

function svgNode<K extends keyof SVGElementTagNameMap>(tag: K) {
  return document.createElementNS(ns, tag);
}

function context() {
  if (!measurement) measurement = document.createElement("canvas").getContext("2d");
  if (!measurement) throw new Error("无法测量日记文字");
  return measurement;
}

export function wrapText(content: string, width: number, font: string) {
  const canvas = context();
  canvas.font = font;
  const lines: string[] = [];
  for (const paragraph of content.split("\n")) {
    if (paragraph === "") { lines.push(""); continue; }
    let row = "";
    for (const character of paragraph) {
      const candidate = row + character;
      if (row && canvas.measureText(candidate).width > width) {
        const space = row.lastIndexOf(" ");
        if (space > 0) {
          lines.push(row.slice(0, space));
          row = row.slice(space + 1) + character;
        } else {
          lines.push(row);
          row = character;
        }
      } else row = candidate;
    }
    lines.push(row);
  }
  return lines;
}

export function createElementSvg(element: NotebookElement): SVGGElement {
  const group = svgNode("g");
  const x = element.x * PAGE_WIDTH;
  const y = element.y * PAGE_HEIGHT;
  const width = element.width * PAGE_WIDTH;
  const height = element.height * PAGE_HEIGHT;
  group.dataset.elementId = element.id;
  group.dataset.elementType = element.type;
  group.setAttribute("transform", `translate(${x} ${y}) rotate(${element.rotation} ${width / 2} ${height / 2})`);
  const content = svgNode("g");
  content.dataset.content = "";
  group.append(content);
  if (element.type === "polaroid") {
    content.append(createPolaroidPhoto(element, width, height));
    return group;
  }
  if (element.type === "drawing") {
    if (element.svg) {
      const source = new DOMParser().parseFromString(sanitizeSvg(element.svg), "image/svg+xml").documentElement;
      const art = document.importNode(source, true) as unknown as SVGSVGElement;
      art.removeAttribute("class");
      art.setAttribute("width", String(width));
      art.setAttribute("height", String(height));
      art.setAttribute("x", "0");
      art.setAttribute("y", "0");
      art.setAttribute("preserveAspectRatio", "xMidYMid meet");
      art.style.overflow = "visible";
      const ids = new Map<string, string>();
      const prefix = `sketch-${element.id}-${++svgInstance}-`;
      [art, ...art.querySelectorAll("[id]")].filter(node => node.hasAttribute("id")).forEach(node => {
        const old = node.id;
        const replacement = prefix + old;
        ids.set(old, replacement);
        node.id = replacement;
      });
      for (const node of [art, ...art.querySelectorAll("*")]) for (const attr of [...node.attributes]) {
        let value = attr.value.replace(/url\(\s*["']?#([^)"']+)["']?\s*\)/g, (match, id: string) => ids.has(id) ? `url(#${ids.get(id)})` : match);
        if ((attr.localName === "href") && value.startsWith("#") && ids.has(value.slice(1))) value = "#" + ids.get(value.slice(1));
        if (value !== attr.value) node.setAttribute(attr.name, value);
      }
      const customColor = element.color !== "var(--inchiostro)";
      art.querySelectorAll<SVGGeometryElement>("path,line,polyline,polygon,rect,circle,ellipse").forEach(path => {
        function inherited(name: string) {
          for (let node: SVGElement | null = path; node; node = node.parentElement as SVGElement | null) {
            const value = node.style.getPropertyValue(name) || node.getAttribute(name);
            if (value) return value;
            if (node === art) break;
          }
          return null;
        }
        const stroke = inherited("stroke");
        const fill = inherited("fill");
        const drawn = path.classList.contains("t") || (stroke !== null && stroke !== "" && stroke !== "none" && (fill === "none" || path.localName === "line" || path.localName === "polyline"));
        if (drawn) {
          path.classList.add("t");
          if (stroke) path.style.stroke = stroke;
          for (const property of ["stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-dasharray"]) {
            const value = inherited(property);
            if (value) path.style.setProperty(property, value);
          }
        }
        if (customColor && (drawn || (stroke && stroke !== "none"))) path.style.stroke = element.color;
      });
      content.append(art);
    } else {
      const image = svgNode("image");
      image.setAttribute("href", element.src);
      image.setAttribute("width", String(width));
      image.setAttribute("height", String(height));
      image.setAttribute("preserveAspectRatio", "xMidYMid meet");
      content.append(image);
    }
    return group;
  }
  if (element.type === "image") {
    const image = svgNode("image");
    image.setAttribute("href", element.src);
    image.setAttribute("width", String(width));
    image.setAttribute("height", String(height));
    image.setAttribute("preserveAspectRatio", "xMidYMid meet");
    content.append(image);
    return group;
  }
  const text = svgNode("text");
  text.classList.add("nota", "canvas-text");
  text.style.fontFamily = element.fontFamily;
  text.style.fontSize = `${element.fontSize}px`;
  text.style.fontWeight = String(element.fontWeight);
  text.style.fill = element.color;
  if (element.letterSpacing !== undefined) text.style.letterSpacing = `${element.letterSpacing}px`;
  text.style.whiteSpace = "pre";
  const offset = element.align === "center" ? width / 2 : element.align === "right" ? width : 0;
  text.setAttribute("text-anchor", element.align === "center" ? "middle" : element.align === "right" ? "end" : "start");
  const lines = wrapText(element.content, width, `${element.fontWeight} ${element.fontSize}px ${element.fontFamily}`);
  for (const [index, row] of lines.entries()) {
    for (const [characterIndex, character] of [...row].entries()) {
      const letter = svgNode("tspan");
      if (characterIndex === 0) {
        letter.setAttribute("x", String(offset));
        letter.setAttribute("y", String(element.fontSize * (.82 + index * 1.2)));
      }
      letter.textContent = character;
      text.append(letter);
    }
  }
  content.append(text);
  return group;
}

function baseSvg(template?: HTMLTemplateElement) {
  if (template) return template.content.querySelector<SVGSVGElement>("svg")!.cloneNode(true) as SVGSVGElement;
  const svg = svgNode("svg");
  svg.setAttribute("viewBox", `0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}`);
  svg.setAttribute("class", "schizzo");
  return svg;
}

function fillDocumentPage(svg: SVGSVGElement, settings: NotebookDocument, index: number, includeElements: boolean) {
  const page = settings.pageData[index];
  if (!page) throw new Error("找不到当前日记页的数据");
  svg.querySelectorAll("text").forEach(node => node.remove());
  if (includeElements) page.elements.forEach(element => svg.append(createElementSvg(element)));
  return svg;
}

export function createPageSvg(settings: NotebookDocument, index: number, options: { includeElements?: boolean } = {}) {
  const page = settings.pageData[index];
  if (!page) throw new Error("找不到当前日记页的数据");
  const template = page.templateIndex === null ? undefined : pageTemplates()[page.templateIndex];
  return fillDocumentPage(baseSvg(template), settings, index, options.includeElements !== false);
}

export function preparePage(template: HTMLTemplateElement | undefined, settings: NotebookSettings, index: number): SVGSVGElement {
  const art = isNotebookDocument(settings)
    ? createPageSvg(settings, index)
    : baseSvg(template);
  if (!isNotebookDocument(settings)) {
    const labels = [...art.querySelectorAll<SVGTextElement>("text")];
    const lines = settings.sketches[index].lines;
    if (labels.length !== lines.length) throw new Error("笔记本插画与文字数量不一致");
    labels.forEach((label, i) => {
      label.textContent = "";
      if (!label.classList.contains("nota")) label.textContent = lines[i];
      else for (const letter of lines[i]) {
        const span = svgNode("tspan");
        span.textContent = letter;
        label.append(span);
      }
    });
  }
  art.querySelectorAll<SVGGraphicsElement>(scraps).forEach(item => {
    const transform = item.getAttribute("transform");
    if (!transform) return;
    const wrapper = svgNode("g");
    wrapper.setAttribute("transform", transform);
    item.removeAttribute("transform");
    item.replaceWith(wrapper);
    wrapper.append(item);
  });
  art.querySelectorAll<SVGPathElement>("path.t:not(.r)").forEach(path => {
    const echo = path.cloneNode() as SVGPathElement;
    echo.classList.add("bis");
    echo.setAttribute("transform", "translate(.9 -.7)");
    path.after(echo);
  });
  return art;
}
