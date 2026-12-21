import DOMPurify from "dompurify";
import artwork from "./sketches.html?raw";
import type { NotebookAsset } from "./model";

const ns = "http://www.w3.org/2000/svg";
const names = ["灯塔与海岸", "椅子结构手记", "街道建筑", "无花果叶", "咖啡与旅途"];

export function svgDataUrl(svg: string) {
  return "data:image/svg+xml," + encodeURIComponent(svg);
}

export function sanitizeSvg(source: string): string {
  const input = new DOMParser().parseFromString(source, "image/svg+xml");
  if (input.querySelector("parsererror")) throw new Error("SVG 图案格式不正确");
  const permitted = new Set(["fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "stroke-dashoffset", "stroke-opacity", "fill-opacity", "opacity", "fill-rule", "clip-rule", "font-family", "font-size", "font-weight", "vector-effect"]);
  for (const style of input.querySelectorAll("style")) {
    for (const rule of style.textContent.matchAll(/([^{}]+)\{([^{}]+)\}/g)) {
      if (rule[1].includes("@")) continue;
      let matches: NodeListOf<SVGElement>;
      try { matches = input.querySelectorAll<SVGElement>(rule[1].trim()); } catch { continue; }
      const declarations = rule[2].split(";").map(part => part.split(":").map(value => value.trim()));
      for (const [name, value] of declarations) {
        if (!permitted.has(name) || !value || /url\(|javascript:|expression\(/i.test(value)) continue;
        matches.forEach(node => node.style.setProperty(name, value));
      }
    }
  }
  source = new XMLSerializer().serializeToString(input.documentElement);
  const clean = DOMPurify.sanitize(source, {
    USE_PROFILES: { svg: true, svgFilters: false },
    FORBID_TAGS: ["script", "foreignObject", "iframe", "audio", "video", "animate", "animateMotion", "animateTransform", "set", "style"],
  });
  const parsed = new DOMParser().parseFromString(clean, "image/svg+xml");
  const svg = parsed.documentElement;
  if (svg.localName !== "svg" || parsed.querySelector("parsererror")) throw new Error("SVG 图案格式不正确");
  for (const element of [svg, ...svg.querySelectorAll("*")]) {
    for (const attribute of [...element.attributes]) {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim();
      const externalUrl = [...value.matchAll(/url\(([^)]+)\)/gi)].some(match => !match[1].trim().replace(/^["']|["']$/g, "").startsWith("#"));
      const embeddedImage = element.localName === "image" && /^data:image\/(?:png|webp|jpeg|gif);base64,/i.test(value);
      if (name.startsWith("on") || ((name === "href" || name === "xlink:href") && !value.startsWith("#") && !embeddedImage)
        || externalUrl || /(?:@import|javascript:|expression\()/i.test(value)) element.removeAttribute(attribute.name);
    }
  }
  if (!svg.hasAttribute("viewBox")) {
    const width = Number.parseFloat(svg.getAttribute("width") ?? "");
    const height = Number.parseFloat(svg.getAttribute("height") ?? "");
    if (!(width > 0 && height > 0)) throw new Error("SVG 需要 viewBox 或有效的宽高");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  }
  return new XMLSerializer().serializeToString(svg);
}

function dimensions(svg: string) {
  const node = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement as unknown as SVGSVGElement;
  const box = node.viewBox.baseVal;
  if (!(box.width > 0 && box.height > 0)) throw new Error("SVG 图案的尺寸无效");
  return box.width / box.height;
}

export function builtInAssets(): NotebookAsset[] {
  const source = document.createElement("template");
  source.innerHTML = artwork;
  return [...source.content.querySelectorAll<HTMLTemplateElement>("template[data-pagina]")].map((template, index) => {
    const svg = template.content.querySelector("svg")!.cloneNode(true) as SVGSVGElement;
    svg.setAttribute("xmlns", ns);
    svg.removeAttribute("class");
    svg.querySelectorAll("text").forEach(node => node.remove());
    svg.querySelectorAll<SVGElement>(".t").forEach(path => {
      path.style.fill = "none";
      path.style.stroke = path.classList.contains("r") ? "var(--matita-rossa,#d0483b)" : "var(--inchiostro,#22305c)";
      path.style.strokeWidth = path.classList.contains("r") ? "1.8" : "2.1";
      path.style.strokeLinecap = "round";
      path.style.strokeLinejoin = "round";
    });
    const styles: Record<string, Record<string, string>> = {
      postit__ombra: { fill: "#281c0a33" }, ritaglio__ombra: { fill: "#281c0a33" }, biglietto__ombra: { fill: "#281c0a33" },
      postit__colla: { fill: "#0000000d" }, ritaglio__stoffa: { fill: "var(--stoffa,#b5552f)" },
      ritaglio__trama: { stroke: "#ffe6d238", "stroke-width": "2", fill: "none" },
      biglietto__carta: { fill: "#fbf7ee", stroke: "#3c321e40", "stroke-width": "1" },
      biglietto__strappo: { fill: "none", stroke: "#3c321e66", "stroke-width": "1.4", "stroke-dasharray": "3 4" },
      graffetta__filo: { fill: "none", stroke: "#9aa1aa", "stroke-width": "2.6", "stroke-linecap": "round", "stroke-linejoin": "round" },
    };
    for (const [name, attrs] of Object.entries(styles)) svg.querySelectorAll<SVGElement>("." + name).forEach(node => {
      for (const [property, value] of Object.entries(attrs)) node.style.setProperty(property, value);
    });
    svg.querySelectorAll<SVGElement>(".postit__carta").forEach(node => {
      node.style.fill = node.closest(".postit--rosa") ? "var(--rosa,#f4a3b4)" : "var(--giallo,#f6d455)";
    });
    const markup = new XMLSerializer().serializeToString(svg);
    return { id: `original-sketch-${index}`, name: names[index], kind: "svg", svg: markup, src: svgDataUrl(markup), aspectRatio: 568 / 400 };
  });
}

export async function importAsset(file: File): Promise<NotebookAsset> {
  const svgFile = file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg");
  if (svgFile) {
    const svg = sanitizeSvg(await file.text());
    return { id: crypto.randomUUID(), name: file.name.replace(/\.svg$/i, ""), kind: "svg", src: svgDataUrl(svg), svg, aspectRatio: dimensions(svg) };
  }
  if (!["image/png", "image/webp", "image/jpeg", "image/gif"].includes(file.type)) throw new Error("请选择 PNG、WebP 或 SVG 手绘素材");
  const src = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("无法读取手绘素材"));
    reader.readAsDataURL(file);
  });
  const aspectRatio = await new Promise<number>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image.naturalWidth / image.naturalHeight);
    image.onerror = () => reject(new Error("无法读取图案尺寸"));
    image.src = src;
  });
  return { id: crypto.randomUUID(), name: file.name.replace(/\.[^.]+$/, ""), kind: "image", src, aspectRatio };
}
