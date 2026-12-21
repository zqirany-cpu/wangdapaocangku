import type { NotebookPolaroid } from "./model";

const ns = "http://www.w3.org/2000/svg";
function node<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) {
  const result = document.createElementNS(ns, tag);
  for (const [name, value] of Object.entries(attrs)) result.setAttribute(name, String(value));
  return result;
}

export function polaroidAspectRatio(imageAspectRatio: number) {
  return 1 / (.88 / imageAspectRatio + .25);
}

export function createPolaroidPhoto(element: NotebookPolaroid, width: number, height: number): SVGGElement {
  const group = node("g", {});
  const shadow = node("g", { "data-photo-shadow": "" });
  shadow.append(
    node("rect", { x: width * .015, y: height * .017, width: width * .99, height: height * .99, rx: .6, fill: "#29251b", opacity: .16 }),
    node("rect", { x: width * .025, y: height * .032, width: width * .98, height: height * .98, rx: 1, fill: "#29251b", opacity: .07 }),
  );
  const paper = node("g", { "data-photo-paper": "" });
  paper.append(
    node("rect", { x: .3, y: .9, width: width - .3, height: height - .3, rx: .7, fill: "#ccc7b9" }),
    node("rect", { width, height: height - .7, rx: .7, fill: "#f8f5eb", stroke: "#e5e0d3", "stroke-width": .6 }),
    node("path", { d: `M.7 ${height-.9}H${width-.7}`, stroke: "#cfc9b9", "stroke-width": .45, opacity: .75 }),
  );
  const border = width * .06;
  const photoWidth = width - border * 2;
  const photoHeight = Math.min(photoWidth / element.aspectRatio, height - width * .25);
  paper.append(node("rect", { x: border, y: border, width: photoWidth, height: photoHeight, fill: "#e9e6dd" }));
  paper.append(node("image", { x: border, y: border, width: photoWidth, height: photoHeight, href: element.src, preserveAspectRatio: "xMidYMid meet" }));
  const grain = node("g", { opacity: .14, "pointer-events": "none" });
  for (let i = 0; i < 32; i++) {
    const x = width * ((i * .61803398875) % 1);
    const y = height * ((i * .41421356237) % 1);
    if (x < border || x > width-border || y < border || y > border+photoHeight) grain.append(node("circle", { cx: x, cy: y, r: .22, fill: i % 2 ? "#978f7a" : "#fffef9" }));
  }
  paper.append(grain);
  if (element.caption) {
    const caption = node("text", { x: width / 2, y: Math.min(height - width * .055, border + photoHeight + width * .12), "text-anchor": "middle", fill: element.captionColor });
    caption.style.fontFamily = element.captionFont;
    caption.style.fontSize = Math.min(18, width * .09) + "px";
    caption.textContent = element.caption;
    paper.append(caption);
  }
  group.append(shadow, paper);
  return group;
}
