// @ts-expect-error three has no declaration package in this project.
import * as THREE from "three";

export interface PocketCapture { id: string; createdAt: string; source: "simulated-viewfinder"; mode: "ready" | "selfie"; dataUrl: string; width: number; height: number }
/** Session-only synthetic viewfinder. Never reads a camera, desktop or browser surface. */
export class PocketViewfinder {
  canvas = document.createElement("canvas");
  texture: any;
  private photo = new Image();
  private ready = false;
  private key = "";
  private flashUntil = 0;
  private thumbUntil = 0;
  private lastPhoto: HTMLCanvasElement | null = null;
  private disposed = false;
  constructor() {
    this.canvas.width = 512; this.canvas.height = 1024;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.photo.onload = () => { if (!this.disposed) { this.ready = true; this.key = ""; } };
    this.photo.src = "/media/coast.jpg";
  }
  private drawView(ctx: CanvasRenderingContext2D, width: number, height: number, pan: number, tilt: number, mode: string): void {
    ctx.fillStyle = "#10191e"; ctx.fillRect(0, 0, width, height);
    if (this.ready) {
      const scale = Math.max(width / this.photo.naturalWidth, height / this.photo.naturalHeight) * 1.15;
      const w = this.photo.naturalWidth * scale, h = this.photo.naturalHeight * scale;
      const x = (width - w) / 2 + pan / 20 * (w - width) / 2;
      const y = (height - h) / 2 + tilt / 15 * (h - height) / 2;
      ctx.drawImage(this.photo, x, y, w, h);
    }
    ctx.fillStyle = "#fff"; ctx.font = "500 25px sans-serif"; ctx.textAlign = "left";
    ctx.fillText(mode === "selfie" ? "SELFIE · 模拟取景" : "PHOTO · 模拟取景", 22, 38);
    ctx.font = "20px sans-serif"; ctx.fillText("1/120   F2.0   ISO 100", 22, height - 24);
    ctx.strokeStyle = "rgba(255,255,255,.65)"; ctx.lineWidth = 2;
    ctx.strokeRect(width / 2 - 24, height / 2 - 24, 48, 48);
  }
  update(angle: number, pan: number, tilt: number, mode: string, now: number): void {
    const flash = now < this.flashUntil, thumb = now < this.thumbUntil;
    const key = [angle.toFixed(1), pan.toFixed(1), tilt.toFixed(1), mode, flash, thumb, this.ready].join("/");
    if (key === this.key) return;
    this.key = key;
    const ctx = this.canvas.getContext("2d");
    if (!ctx) throw new Error("无法绘制模拟取景");
    ctx.resetTransform(); ctx.clearRect(0, 0, 512, 1024); ctx.translate(256, 512);
    const radians = angle * Math.PI / 180;
    ctx.rotate(-radians);
    const width = 512 * Math.abs(Math.cos(radians)) + 1024 * Math.abs(Math.sin(radians));
    const height = 1024 * Math.abs(Math.cos(radians)) + 512 * Math.abs(Math.sin(radians));
    ctx.translate(-width / 2, -height / 2);
    this.drawView(ctx, width, height, pan, tilt, mode);
    if (thumb && this.lastPhoto) { ctx.fillStyle = "white"; ctx.fillRect(width - 133, height - 101, 115, 79); ctx.drawImage(this.lastPhoto, width - 130, height - 98, 109, 73); }
    if (flash) { ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.fillRect(0, 0, width, height); }
    this.texture.needsUpdate = true;
  }
  capture(mode: "ready" | "selfie", pan: number, tilt: number, landscape: boolean): PocketCapture | null {
    if (!this.ready) return null;
    const photo = document.createElement("canvas"); photo.width = landscape ? 1200 : 800; photo.height = landscape ? 800 : 1200;
    const ctx = photo.getContext("2d"); if (!ctx) throw new Error("无法生成模拟照片");
    this.drawView(ctx, photo.width, photo.height, pan, tilt, mode);
    this.lastPhoto = photo; this.flashUntil = performance.now() + 80; this.thumbUntil = performance.now() + 1600; this.key = "";
    return { id: crypto.randomUUID(), createdAt: new Date().toISOString(), source: "simulated-viewfinder", mode, dataUrl: photo.toDataURL("image/jpeg", .9), width: photo.width, height: photo.height };
  }
  dispose(): void { this.disposed = true; this.photo.onload = null; this.texture.dispose(); this.lastPhoto = null; }
}
