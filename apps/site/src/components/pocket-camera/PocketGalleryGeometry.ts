export interface GalleryPoint { x: number; y: number }
export interface GalleryRect { x: number; y: number; width: number; height: number }
export type GalleryQuad = [GalleryPoint, GalleryPoint, GalleryPoint, GalleryPoint];

export function containGalleryRect(box: GalleryRect, width: number, height: number): GalleryRect {
  const scale = Math.min(box.width / width, box.height / height);
  return { x: box.x + (box.width - width * scale) / 2, y: box.y + (box.height - height * scale) / 2, width: width * scale, height: height * scale };
}
export function rectGalleryQuad(r: GalleryRect): GalleryQuad {
  return [{ x: r.x, y: r.y }, { x: r.x + r.width, y: r.y }, { x: r.x + r.width, y: r.y + r.height }, { x: r.x, y: r.y + r.height }];
}
/** Unit rectangle to the projected photo plane, including perspective (CSS column-major matrix). */
export function galleryMatrix(q: GalleryQuad): number[] {
  const [p0, p1, p2, p3] = q;
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
  const denominator = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(denominator) < 1e-8) throw new Error('照片投影平面不可见，请转回屏幕正面后重试。');
  const g = (dx3 * dy2 - dx2 * dy3) / denominator, h = (dx1 * dy3 - dx3 * dy1) / denominator;
  return [p1.x - p0.x + g * p1.x, p1.y - p0.y + g * p1.y, 0, g,
    p3.x - p0.x + h * p3.x, p3.y - p0.y + h * p3.y, 0, h,
    0, 0, 1, 0, p0.x, p0.y, 0, 1];
}
export function mixGalleryQuad(a: GalleryQuad, b: GalleryQuad, t: number): GalleryQuad {
  return a.map((p, i) => ({ x: p.x + (b[i].x - p.x) * t, y: p.y + (b[i].y - p.y) * t })) as GalleryQuad;
}
