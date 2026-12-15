import type { LanyardConfig, LanyardText } from '@folio/shared';

export const LANYARD_DESIGN_WIDTH = 1024;
export type LanyardSide = 'front' | 'back';
const imageCache = new Map<string, Promise<HTMLImageElement>>();
const revisions = new WeakMap<HTMLCanvasElement, number>();

function loadImage(url: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(url);
  if (cached) return cached;
  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => { imageCache.delete(url); reject(new Error('名片图片读取失败，请检查已上传的文件。')); };
    image.src = url;
  });
  imageCache.set(url, promise);
  if (imageCache.size > 24) imageCache.delete(imageCache.keys().next().value!);
  return promise;
}

export function fitLanyardImage(sourceWidth: number, sourceHeight: number, x: number, y: number, width: number, height: number, fit: 'cover' | 'contain') {
  const ratio = fit === 'cover' ? Math.max(width / sourceWidth, height / sourceHeight) : Math.min(width / sourceWidth, height / sourceHeight);
  const drawnWidth = sourceWidth * ratio;
  const drawnHeight = sourceHeight * ratio;
  return { x: x + (width - drawnWidth) / 2, y: y + (height - drawnHeight) / 2, width: drawnWidth, height: drawnHeight };
}

function fitImage(ctx: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, width: number, height: number, fit: 'cover' | 'contain') {
  const rect = fitLanyardImage(image.naturalWidth, image.naturalHeight, x, y, width, height, fit);
  ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height);
}

export function lanyardTextureSize(width: number, height: number, maxResolution = 4096) {
  const longSide = Math.max(1, Math.floor(maxResolution));
  return { width: Math.round(longSide * width / Math.max(width, height)), height: Math.round(longSide * height / Math.max(width, height)) };
}

export function wrapLanyardText(content: string, width: number, measure: (line: string) => number, maxLines?: number) {
  const lines: string[] = [];
  for (const paragraph of content.split('\n')) {
    let line = '';
    for (const character of paragraph) {
      if (line && measure(line + character) > width) { lines.push(line); line = character; }
      else line += character;
    }
    lines.push(line);
  }
  return maxLines === undefined ? lines : lines.slice(0, maxLines);
}

export function lanyardTextLayout(ctx: CanvasRenderingContext2D, text: LanyardText) {
  ctx.font = `${text.fontWeight} ${text.fontSize}px ${text.fontFamily}`;
  const width = text.width * LANYARD_DESIGN_WIDTH;
  const measure = (line: string) => ctx.measureText(line).width + Math.max(0, Array.from(line).length - 1) * text.letterSpacing;
  const lines = wrapLanyardText(text.content, width, measure, text.maxLines);
  return { lines, measure, height: Math.max(1, lines.length) * text.fontSize * text.lineHeight };
}

/** Draw once per content revision. WebGL receives this canvas directly, without PNG encoding or a second downsample. */
export async function drawLanyardFace(canvas: HTMLCanvasElement, config: LanyardConfig, side: LanyardSide, mediaUrl: (filename: string) => string, maxResolution = 4096): Promise<void> {
  const revision = (revisions.get(canvas) ?? 0) + 1;
  revisions.set(canvas, revision);
  const face = config[side];
  await Promise.all(face.texts.filter(text => text.visible && text.content).map(text => document.fonts.load(`${text.fontWeight} ${text.fontSize}px ${text.fontFamily}`, text.content)));
  await document.fonts.ready;
  const [background, avatar] = await Promise.all([
    face.backgroundImage ? loadImage(mediaUrl(face.backgroundImage)) : undefined,
    face.avatar.visible && face.avatar.image ? loadImage(mediaUrl(face.avatar.image)) : undefined
  ]);
  if (revisions.get(canvas) !== revision) return;
  const { width, height } = lanyardTextureSize(config.width, config.height, maxResolution);

  const output = document.createElement('canvas');
  output.width = width;
  output.height = height;
  const ctx = output.getContext('2d');
  if (!ctx) throw new Error('浏览器无法创建名片绘图画布。');
  const logicalWidth = LANYARD_DESIGN_WIDTH;
  const logicalHeight = logicalWidth * config.height / config.width;
  ctx.scale(width / logicalWidth, height / logicalHeight);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const modelRadius = 0.03 + (Math.min(config.width, config.height) * 0.2 - 0.03) * config.cornerRadius;
  const radius = modelRadius / config.width * logicalWidth;
  ctx.beginPath();
  ctx.roundRect(0, 0, logicalWidth, logicalHeight, radius);
  ctx.clip();
  ctx.fillStyle = face.backgroundColor;
  ctx.fillRect(0, 0, logicalWidth, logicalHeight);
  if (background) fitImage(ctx, background, 0, 0, logicalWidth, logicalHeight, 'cover');
  if (side === 'front') {
    ctx.save();
    ctx.strokeStyle = 'rgba(28,25,23,0.14)';
    ctx.lineWidth = 2; ctx.setLineDash([8, 8]);
    ctx.beginPath(); ctx.moveTo(68, logicalHeight * 568 / 728); ctx.lineTo(logicalWidth - 68, logicalHeight * 568 / 728); ctx.stroke();
    ctx.restore();
  }
  if (avatar) {
    const item = face.avatar;
    const x = item.x * logicalWidth, y = item.y * logicalHeight;
    const w = item.width * logicalWidth, h = item.height * logicalHeight;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, Math.min(w, h) * item.radius);
    ctx.clip();
    fitImage(ctx, avatar, x, y, w, h, item.fit);
    ctx.restore();
  }
  ctx.textBaseline = 'top';
  for (const text of face.texts) {
    if (!text.visible || !text.content) continue;
    const { lines, measure } = lanyardTextLayout(ctx, text);
    ctx.fillStyle = text.color;
    const available = text.width * logicalWidth;
    lines.forEach((line, index) => {
      const lineWidth = measure(line);
      let x = text.x * logicalWidth + (text.align === 'center' ? (available - lineWidth) / 2 : text.align === 'right' ? available - lineWidth : 0);
      const y = text.y * logicalHeight + index * text.fontSize * text.lineHeight;
      if (text.letterSpacing === 0) ctx.fillText(line, x, y);
      else for (const character of line) { ctx.fillText(character, x, y); x += ctx.measureText(character).width + text.letterSpacing; }
    });
  }
  if (config.borderWidth > 0) {
    ctx.strokeStyle = config.borderColor;
    ctx.lineWidth = config.borderWidth;
    const inset = config.borderWidth / 2;
    ctx.beginPath();
    ctx.roundRect(inset, inset, logicalWidth - config.borderWidth, logicalHeight - config.borderWidth, Math.max(0, radius - inset));
    ctx.stroke();
  }
  // Match the procedural mesh's attachment slot in the planar editor too.
  ctx.globalCompositeOperation = 'destination-out';
  const slotWidth = 0.34 / config.width * logicalWidth;
  const slotHeight = 0.07 / config.width * logicalWidth;
  ctx.beginPath();
  ctx.roundRect((logicalWidth - slotWidth) / 2, 0.13 / config.width * logicalWidth - slotHeight / 2, slotWidth, slotHeight, slotHeight / 2);
  ctx.fill();
  canvas.width = width;
  canvas.height = height;
  const target = canvas.getContext('2d');
  if (!target) throw new Error('浏览器无法更新名片绘图画布。');
  target.drawImage(output, 0, 0);
}


