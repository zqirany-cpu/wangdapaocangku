// @ts-expect-error three has no declaration package in this project.
import * as THREE from "three";
import type { PocketPlayback, PocketPhoto } from "./PocketPlayback.ts";
export interface PocketCapture { id: string; createdAt: string; source: "simulated-viewfinder"; mode: "ready" | "selfie"; dataUrl: string; width: number; height: number }
export interface PocketPhotoFrame { rect: { x: number; y: number; width: number; height: number }; preview: string; width: number; height: number }
/** One physical screen texture. Captures draw only the simulated image layer. */
export class PocketViewfinder {
  canvas = document.createElement("canvas");
  texture: any;
  private photo = new Image();
  private ready = false;
  private key = "";
  private flashUntil = 0;
  private disposed = false;
  private stateSignature = "";
  private wasSliding = false;
  private fadeUntil = 0;
  private previousCanvas: HTMLCanvasElement | null = null;
  private library: PocketPlayback["library"];
  private frames = new Map<string, PocketPhotoFrame>();
  private logical = { width: 584, height: 1024 };
  private photoDetached = false;
  detachPhoto(value: boolean): void { this.photoDetached = value; this.settle(); }
  photoFrame(id: string): PocketPhotoFrame | null { return this.frames.get(id) ?? null; }
  primePhoto(photo: PocketPhoto, image: HTMLImageElement): void { this.images.set(photo.thumbnailUrl, { image, state: "ready" }); }
  settle(): void { this.key = ""; this.stateSignature = ""; this.fadeUntil = 0; }
  emptyFrame(angle: number): PocketPhotoFrame {
    const output = document.createElement('canvas'); output.width = Math.round(this.logical.width); output.height = Math.round(this.logical.height);
    const ctx = output.getContext('2d'); if (!ctx) throw new Error('无法读取空相册屏幕');
    ctx.translate(output.width / 2, output.height / 2); ctx.rotate(angle * Math.PI / 180); ctx.drawImage(this.canvas, -292, -512);
    return { rect: { x: 0, y: 0, width: 1, height: 1 }, preview: output.toDataURL(), width: output.width, height: output.height };
  }
  private images = new Map<string, { image: HTMLImageElement; state: "loading" | "ready" | "error" }>();
  private taps: { x: number; y: number; width: number; height: number; action: () => void }[] = [];
  private playback: PocketPlayback;
  constructor(playback: PocketPlayback) {
    this.playback = playback; this.library = playback.library;
    this.canvas.width = 584; this.canvas.height = 1024;
    this.texture = new THREE.CanvasTexture(this.canvas); this.texture.colorSpace = THREE.SRGBColorSpace;
    this.photo.onload = () => { if (!this.disposed) { this.ready = true; this.key = ""; } };
    this.photo.src = "/media/coast.jpg";
  }
  private scene(ctx: CanvasRenderingContext2D, width: number, height: number, pan: number, tilt: number): void {
    ctx.fillStyle = "#10191e"; ctx.fillRect(0, 0, width, height);
    if (!this.ready) return;
    const scale = Math.max(width / this.photo.naturalWidth, height / this.photo.naturalHeight) * 1.15;
    const w = this.photo.naturalWidth * scale, h = this.photo.naturalHeight * scale;
    const x = (width - w) / 2 + THREE.MathUtils.clamp(pan / 235, -1, 1) * (w - width) / 2;
    const y = (height - h) / 2 + THREE.MathUtils.clamp(tilt / 120, -1, 1) * (h - height) / 2;
    ctx.drawImage(this.photo, x, y, w, h);
  }
  private image(ctx: CanvasRenderingContext2D, photo: PocketPhoto | null, x: number, y: number, w: number, h: number): void {
    if (!photo) return;
    const url = photo.thumbnailUrl;
    let asset = this.images.get(url);
    if (!asset) {
      const image = new Image(); asset = { image, state: "loading" }; this.images.set(url, asset);
      image.onload = () => { if (!this.disposed) { asset!.state = "ready"; this.key = ""; } };
      image.onerror = () => { if (!this.disposed) { asset!.state = "error"; this.key = ""; } };
      image.src = url;
    }
    if (asset.state !== "ready") {
      ctx.fillStyle = "#aab5bd"; ctx.font = "32px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(asset.state === "error" ? "图片加载失败" : "加载中", x + w / 2, y + h / 2); return;
    }
    const scale = Math.min(w / asset.image.naturalWidth, h / asset.image.naturalHeight);
    const iw = asset.image.naturalWidth * scale, ih = asset.image.naturalHeight * scale;
    this.frames.set(photo.id, { rect: { x: (x + (w - iw) / 2) / this.logical.width, y: (y + (h - ih) / 2) / this.logical.height, width: iw / this.logical.width, height: ih / this.logical.height }, preview: asset.image.src, width: asset.image.naturalWidth, height: asset.image.naturalHeight });
    if (this.photoDetached) return;
    ctx.drawImage(asset.image, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  }
  private button(ctx: CanvasRenderingContext2D, label: string, x: number, y: number, w: number, h: number, width: number, height: number, action: () => void): void {
    ctx.fillStyle = "rgba(6,12,17,.78)"; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#f6f7f8"; ctx.font = "500 42px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(label, x + w / 2, y + h / 2 + 14, w - 12);
    this.taps.push({ x: x / width, y: y / height, width: w / width, height: h / height, action });
  }
  private view(ctx: CanvasRenderingContext2D, w: number, h: number, pan: number, tilt: number, mode: string): void {
    this.scene(ctx, w, h, pan, tilt);
    ctx.fillStyle = "rgba(3,10,15,.55)"; ctx.fillRect(0, 0, w, 100);
    ctx.fillStyle = "white"; ctx.font = "500 42px sans-serif"; ctx.textAlign = "left";
    ctx.fillText(mode === "selfie" ? "PHOTO · 自拍" : "PHOTO · 正常", 28, 64);
    ctx.textAlign = "right"; ctx.font = "30px sans-serif"; ctx.fillText("100%", w - 28, 60);
    ctx.textAlign = "left"; ctx.font = "30px sans-serif"; ctx.fillText(w > h ? "横屏" : "竖屏", 28, 145);
    ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.lineWidth = 2; ctx.strokeRect(w / 2 - 30, h / 2 - 30, 60, 60);
    const latest = this.playback.sessions[this.playback.sessions.length - 1];
    const photo: PocketPhoto | null = latest ? { id: latest.id, albumId: "session", source: "session", url: latest.dataUrl, thumbnailUrl: latest.dataUrl, title: "", alt: "最新模拟照片" } : this.playback.photos[0] ?? null;
    const x = w * .62, y = h * .70, tw = w * .25, th = h * .18;
    ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.fillRect(x - 4, y - 4, tw + 8, th + 8);
    this.image(ctx, photo, x, y, tw, th);
    ctx.fillStyle = "white"; ctx.font = "34px sans-serif"; ctx.textAlign = "center"; ctx.fillText("回放", x + tw / 2, y + th - 10);
    this.taps.push({ x: .60, y: .68, width: .29, height: .22, action: () => { this.playback.openRecent(); } });
    ctx.textAlign = "left"; ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.font = "30px sans-serif";
    ctx.fillText("左侧右滑进入回放", w * .06, h * .94, w * .5);
  }
  private playbackPanel(ctx: CanvasRenderingContext2D, w: number, h: number, x = 0): void {
    const p = this.playback;
    ctx.save(); ctx.translate(x, 0); ctx.fillStyle = "#10151a"; ctx.fillRect(0, 0, w, h);
    const header = 100, footer = h * .76, buttonHeight = Math.min(100, h * .14);
    const ui = (label: string, bx: number, by: number, bw: number, bh: number, action: () => void) => this.button(ctx, label, bx, by, bw, bh, w, h, action);
    if (p.mode === "photo" || p.transition === "enter") {
      const drawPhoto = (photo: PocketPhoto | null, offset: number) => {
        ctx.save(); ctx.beginPath(); const top = p.detail ? 76 : header, bottom = p.detail ? h * .80 : footer;
        ctx.rect(offset, top, w, bottom - top); ctx.clip();
        this.image(ctx, photo, offset + 18, top, w - 36, bottom - top - 10); ctx.restore();
      };
      const offset = p.transition === "photo" ? p.slide * w : 0;
      drawPhoto(p.current, offset);
      if (p.transition === "photo" && p.photos.length > 1) drawPhoto(p.photos[(p.index + (p.slide < 0 ? 1 : -1) + p.photos.length) % p.photos.length], offset + (p.slide < 0 ? w : -w));
      if (!p.current) { ctx.fillStyle = "#d4dbe1"; ctx.font = "42px sans-serif"; ctx.textAlign = "center"; ctx.fillText("暂无照片", w / 2, h / 2); }
      ctx.fillStyle = "white"; ctx.font = "34px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(p.current?.source === "session" ? "本次拍摄 · 临时" : "网站照片", w / 2, 58);
      if (p.current) ctx.fillText(`${p.index + 1} / ${p.photos.length}`, w / 2, footer - 12);
      if (p.current?.title && !p.detail) { ctx.font = "32px sans-serif"; ctx.fillText(p.current.title, w / 2, footer - 53, w * .85); }
      if (p.current) this.taps.push({ x: .08, y: .18, width: .84, height: .50, action: () => p.requestExpand() });
      ui(p.detail ? "返回" : "取景", w * .04, h * .80, w * .25, buttonHeight, () => p.detail ? p.back() : p.viewfinder());
      ui("相册", w * .36, h * .80, w * .26, buttonHeight, () => p.showAlbums());
      ui("下一张", w * .66, h * .80, w * .25, buttonHeight, () => p.browse(1));
    } else {
      const albums = p.mode === "albums";
      const entries = albums ? p.albums : p.photos;
      const cols = Math.min(w > h ? 3 : 2, Math.max(1, entries.length)), perPage = cols * 2;
      const rows = Math.max(1, Math.min(2, Math.ceil((entries.length - p.page * perPage) / cols)));
      const pages = Math.max(1, Math.ceil(entries.length / perPage)); p.page = Math.min(p.page, pages - 1);
      ctx.fillStyle = "white"; ctx.font = "42px sans-serif"; ctx.textAlign = "center"; ctx.fillText(albums && p.onExpand ? "相册 · 展开目录" : albums ? "相册" : p.albums.find(a => a.id === p.albumId)?.name ?? "照片", w / 2, 64, w * .9);
      if (albums && p.onExpand) this.taps.push({ x: .05, y: .02, width: .9, height: .12, action: () => p.expandDirectory() });
      const cellW = w * .90 / cols, cellH = (footer - header) / rows;
      entries.slice(p.page * perPage, (p.page + 1) * perPage).forEach((entry, index) => {
        const bx = w * .05 + index % cols * cellW, by = header + Math.floor(index / cols) * cellH;
        const album = albums ? p.albums[p.page * perPage + index] : null;
        const photo = album ? album.cover : entry as PocketPhoto;
        this.image(ctx, photo, bx + 8, by + 5, cellW - 16, cellH - 66);
        ctx.fillStyle = "#f0f2f4"; ctx.font = "32px sans-serif"; ctx.textAlign = "center";
        ctx.fillText(album ? `${album.name} · ${album.count}` : (entry as PocketPhoto).title, bx + cellW / 2, by + cellH - 20, cellW - 12);
        this.taps.push({ x: bx / w, y: by / h, width: cellW / w, height: cellH / h, action: () => { if (album) p.expandAlbum(album.id); else { p.selectPhoto(entry.id); if (p.onExpand) p.requestExpand(); } } });
      });
      if (!entries.length) { ctx.fillStyle = "white"; ctx.font = "42px sans-serif"; ctx.fillText(albums ? "暂无公开相册" : "相册暂无照片", w / 2, h / 2); }
      ui(albums ? "取景" : "返回", w * .04, h * .80, w * .25, buttonHeight, () => albums ? p.viewfinder() : p.back());
      ui("上一页", w * .36, h * .80, w * .26, buttonHeight, () => { p.page = (p.page - 1 + pages) % pages; p.changed(); });
      ui("下一页", w * .66, h * .80, w * .25, buttonHeight, () => { p.page = (p.page + 1) % pages; p.changed(); });
    }
    if (p.error) { ctx.fillStyle = "#f4c6a0"; ctx.font = "26px sans-serif"; ctx.textAlign = "center"; ctx.fillText(p.error, w / 2, h * .97, w * .94); }
    ctx.restore();
  }
  update(angle: number, pan: number, tilt: number, mode: string, now: number): void {
    if (this.library !== this.playback.library) {
      this.library = this.playback.library;
      const urls = new Set(this.playback.library.photos.map(p => "/camera-thumbnails/" + encodeURIComponent(p.id) + ".webp?image=" + encodeURIComponent(p.image)));
      for (const p of this.playback.sessions) urls.add(p.dataUrl);
      for (const [url, asset] of this.images) if (!urls.has(url)) { asset.image.onload = null; asset.image.onerror = null; this.images.delete(url); }
    }
    const signature = [this.playback.mode, this.playback.albumId, this.playback.photoId, this.playback.detail].join("/");
    if (signature !== this.stateSignature && this.stateSignature && !this.wasSliding && !this.playback.transition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      if (!this.previousCanvas) this.previousCanvas = document.createElement("canvas");
      this.previousCanvas.width = this.canvas.width; this.previousCanvas.height = this.canvas.height;
      this.previousCanvas.getContext("2d")!.drawImage(this.canvas, 0, 0); this.fadeUntil = now + 150;
    }
    this.stateSignature = signature; this.wasSliding = this.playback.transition !== null;
    const flash = now < this.flashUntil;
    const fade = now < this.fadeUntil;
    const key = [angle.toFixed(1), pan.toFixed(1), tilt.toFixed(1), mode, flash, this.ready, this.playback.revision, fade ? Math.round(now / 16) : 0].join("/");
    if (key === this.key) return; this.key = key;
    const ctx = this.canvas.getContext("2d"); if (!ctx) throw new Error("无法绘制相机屏幕");
    ctx.resetTransform(); ctx.clearRect(0, 0, 584, 1024); ctx.translate(292, 512);
    const radians = angle * Math.PI / 180; ctx.rotate(-radians);
    const w = 584 * Math.abs(Math.cos(radians)) + 1024 * Math.abs(Math.sin(radians));
    const h = 1024 * Math.abs(Math.cos(radians)) + 584 * Math.abs(Math.sin(radians));
    this.logical = { width: w, height: h }; this.frames.clear();
    ctx.translate(-w / 2, -h / 2); ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip(); this.taps = [];
    if (this.playback.mode === "viewfinder" || this.playback.transition === "exit") { ctx.save(); if (this.playback.transition === "exit") ctx.translate((1 - this.playback.slide) * w, 0); if (this.playback.transition === "enter") ctx.translate(this.playback.slide * w, 0); this.view(ctx, w, h, pan, tilt, mode); ctx.restore(); }
    if (this.playback.mode !== "viewfinder" || this.playback.transition === "enter") this.playbackPanel(ctx, w, h, this.playback.transition === "enter" ? (this.playback.slide - 1) * w : this.playback.transition === "exit" ? -this.playback.slide * w : 0);
    if (flash) { ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.fillRect(0, 0, w, h); }
    ctx.restore();
    if (fade && this.previousCanvas) { ctx.save(); ctx.resetTransform(); ctx.globalAlpha = (this.fadeUntil - now) / 150; ctx.drawImage(this.previousCanvas, 0, 0); ctx.restore(); }
    this.playback.setTapRegions(this.taps); this.texture.needsUpdate = true;
  }
  capture(mode: "ready" | "selfie", pan: number, tilt: number, landscape: boolean): PocketCapture | null {
    if (!this.ready) return null;
    const photo = document.createElement("canvas"); photo.width = landscape ? 2048 : 1168; photo.height = landscape ? 1168 : 2048;
    const ctx = photo.getContext("2d"); if (!ctx) throw new Error("无法生成模拟照片");
    this.scene(ctx, photo.width, photo.height, pan, tilt);
    this.flashUntil = performance.now() + 80; this.key = "";
    return { id: crypto.randomUUID(), createdAt: new Date().toISOString(), source: "simulated-viewfinder", mode, dataUrl: photo.toDataURL("image/jpeg", .9), width: photo.width, height: photo.height };
  }
  dispose(): void {
    this.disposed = true; this.photo.onload = null; this.texture.dispose();
    for (const asset of this.images.values()) { asset.image.onload = null; asset.image.onerror = null; } this.images.clear();
    if (this.previousCanvas) { this.previousCanvas.width = 0; this.previousCanvas.height = 0; this.previousCanvas = null; }
  }
}
