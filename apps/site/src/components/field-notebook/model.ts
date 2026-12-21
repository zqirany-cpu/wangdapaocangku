import type { NotebookSettings } from "./settings";
import artwork from "./sketches.html?raw";
import { builtInAssets } from "./sketch-assets";

export const PAGE_WIDTH = 568;
export const PAGE_HEIGHT = 400;

export interface NotebookAnimation {
  order: number;
  withPrevious: boolean;
  delay: number;
  duration: number;
}

interface ElementGeometry {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  animation?: NotebookAnimation;
}

export interface NotebookText extends ElementGeometry {
  type: "text";
  content: string;
  fontFamily: string;
  fontSize: number;
  color: string;
  fontWeight: number;
  align: "left" | "center" | "right";
  letterSpacing?: number;
}

export interface NotebookImage extends ElementGeometry {
  type: "image";
  src: string;
  aspectRatio: number;
}

export interface NotebookPolaroid extends ElementGeometry {
  type: "polaroid";
  src: string;
  aspectRatio: number;
  caption: string;
  captionColor: string;
  captionFont: string;
}

export interface NotebookDrawing extends ElementGeometry {
  type: "drawing";
  src: string;
  svg?: string;
  assetId?: string;
  name?: string;
  color: string;
  aspectRatio: number;
}

export interface NotebookAsset {
  id: string;
  name: string;
  kind: "svg" | "image";
  src: string;
  svg?: string;
  aspectRatio: number;
}

export type NotebookElement = NotebookText | NotebookImage | NotebookPolaroid | NotebookDrawing;

export interface NotebookPage {
  id: string;
  title: string;
  templateIndex: number | null;
  date?: string;
  createdAt?: string;
  updatedAt?: string;
  // First element is painted first. This same order is used in the editor and reader.
  elements: NotebookElement[];
}

export interface NotebookDocument extends NotebookSettings {
  version: 2 | 3;
  pageData: NotebookPage[];
  assets?: NotebookAsset[];
}

export function pageTemplates() {
  const source = document.createElement("template");
  source.innerHTML = artwork;
  return [...source.content.querySelectorAll<HTMLTemplateElement>("template[data-pagina]")];
}

export function isNotebookDocument(settings: NotebookSettings): settings is NotebookDocument {
  return "version" in settings && (settings.version === 2 || settings.version === 3) && "pageData" in settings;
}

export function animationFor(element: NotebookElement, index = 0): NotebookAnimation {
  return element.animation ?? { order: index, withPrevious: false, delay: 0, duration: element.type === "image" ? .3 : .4 };
}

export function localDiaryDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function sortPages(document: NotebookDocument): NotebookDocument {
  const pageData = [...document.pageData].sort((a, b) => {
    if (!a.date || !b.date || !a.createdAt || !b.createdAt) throw new Error("日记缺少日期或创建时间");
    return b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);
  });
  return { ...document, pages: pageData.length, pageData };
}

function fontFor(label: SVGTextElement) {
  if (label.classList.contains("postit__testo")) return { fontSize: 22, fontWeight: 600, fontFamily: '"Caveat Variable", "Microsoft YaHei", cursive', color: "#3a2c14" };
  if (label.classList.contains("biglietto__testo")) {
    const small = label.classList.contains("biglietto__testo--piccolo");
    return { fontSize: small ? 11 : 17, fontWeight: small ? 560 : 720, fontFamily: '"Mona Sans Variable", "Microsoft YaHei", sans-serif', color: "#33302a", letterSpacing: small ? 1.32 : 1.02 };
  }
  const large = label.classList.contains("nota--grande");
  const small = label.classList.contains("nota--piccola");
  return { fontSize: large ? 38 : small ? 18 : 23, fontWeight: large ? 640 : 520, fontFamily: '"Caveat Variable", "Microsoft YaHei", cursive', color: "var(--inchiostro)" };
}

function inheritedMatrix(label: SVGTextElement, svg: SVGSVGElement) {
  let matrix = new DOMMatrix();
  for (let node: Element | null = label; node && node !== svg; node = node.parentElement) {
    if (node instanceof SVGGraphicsElement) {
      const transform = node.transform.baseVal.consolidate();
      if (transform) matrix = new DOMMatrix([transform.matrix.a, transform.matrix.b, transform.matrix.c, transform.matrix.d, transform.matrix.e, transform.matrix.f]).multiply(matrix);
    }
  }
  return matrix;
}

export function migrateDocument(settings: NotebookSettings | NotebookDocument): NotebookDocument {
  if (isNotebookDocument(settings) && settings.version === 3) return sortPages({ ...settings, assets: settings.assets ?? [] });
  const templates = pageTemplates();
  const legacyPages = isNotebookDocument(settings) ? settings.pageData : settings.sketches.map((sketch, index): NotebookPage => {
    const template = templates[index];
    if (!template) throw new Error("旧日记缺少对应的插画模板");
    const svg = template.content.querySelector<SVGSVGElement>("svg")!;
    const labels = [...svg.querySelectorAll<SVGTextElement>("text")];
    if (labels.length !== sketch.lines.length) throw new Error("旧日记的文字数量与模板不一致");
    const elements = labels.map((label, line): NotebookText => {
      const font = fontFor(label);
      const transform = inheritedMatrix(label, svg);
      const localX = label.x.baseVal.getItem(0).value;
      const localY = label.y.baseVal.getItem(0).value - font.fontSize * .82;
      const origin = new DOMPoint(localX, localY).matrixTransform(transform);
      const content = sketch.lines[line];
      const width = Math.max(40, content.length * font.fontSize * .72 + 12);
      const height = font.fontSize * 1.2;
      // Editable boxes rotate around their centre. Preserve the old SVG's
      // rotation about its parent origin when moving it into page coordinates.
      const rotation = Math.atan2(transform.b, transform.a);
      const cx = width / 2;
      const cy = height / 2;
      return {
        id: `legacy-${index}-${line}`,
        type: "text",
        content,
        x: (origin.x - cx + Math.cos(rotation) * cx - Math.sin(rotation) * cy) / PAGE_WIDTH,
        y: (origin.y - cy + Math.sin(rotation) * cx + Math.cos(rotation) * cy) / PAGE_HEIGHT,
        width: width / PAGE_WIDTH,
        height: height / PAGE_HEIGHT,
        rotation: rotation * 180 / Math.PI,
        ...font,
        align: "left",
      };
    });
    return { id: `legacy-page-${index}`, title: sketch.name, templateIndex: index, elements };
  });
  // Keep legacy arrays as part of the document, including pages currently hidden by
  // the old page-count control. A migration never truncates older diary content.
  const originals = builtInAssets();
  const oldAssets = isNotebookDocument(settings) && settings.assets ? settings.assets : [];
  const assets = [...oldAssets, ...originals.filter(asset => !oldAssets.some(old => old.id === asset.id))];
  const now = Date.now();
  const pageData = legacyPages.map((page, index): NotebookPage => {
    const asset = page.templateIndex === null ? undefined : originals[page.templateIndex];
    const elements: NotebookElement[] = asset ? [{
      id: `legacy-drawing-${page.id}`, type: "drawing", assetId: asset.id, name: asset.name,
      src: asset.src, svg: asset.svg, color: "var(--inchiostro)", aspectRatio: PAGE_WIDTH / PAGE_HEIGHT,
      x: 0, y: 0, width: 1, height: 1, rotation: 0,
    }, ...page.elements] : page.elements;
    return {
      ...page, templateIndex: null, date: page.date ?? localDiaryDate(),
      createdAt: page.createdAt ?? new Date(now - index).toISOString(),
      updatedAt: page.updatedAt ?? new Date(now - index).toISOString(),
      elements: elements.map((element, order) => ({ ...element, animation: animationFor(element, order) })),
    };
  });
  return sortPages({ ...settings, version: 3, pageData, assets });
}

export function blankPage(date = localDiaryDate()): NotebookPage {
  const now = new Date().toISOString();
  return { id: crypto.randomUUID(), title: "新日记", templateIndex: null, date, createdAt: now, updatedAt: now, elements: [] };
}
