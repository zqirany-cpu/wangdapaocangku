import type { Album, Photo } from "@folio/shared";
import type { PocketCapture } from "./PocketViewfinder.ts";
export interface PocketPhoto { id: string; source: "website" | "session"; albumId: string; url: string; thumbnailUrl: string; title: string; alt: string }
export interface PocketLibrary { albums: Album[]; photos: Photo[] }
export interface ScreenPoint { x: number; y: number }
export interface PocketExpandRequest { source: "website" | "session"; albumId: string | null; photoId: string | null; kind?: "photo" | "directory" }
export type PlaybackMode = "viewfinder" | "photo" | "albums" | "album-photos";
export class PocketPlayback {
  library: PocketLibrary;
  sessions: PocketCapture[] = [];
  mode: PlaybackMode = "viewfinder";
  albumId: string | null = null;
  photoId: string | null = null;
  page = 0;
  detail = false;
  revision = 0;
  error = "";
  slide = 0;
  transition: "enter" | "exit" | "photo" | null = null;
  private target = 0;
  private dragging = false;
  private start: ScreenPoint | null = null;
  private moved = false;
  private taps: { x: number; y: number; width: number; height: number; action: () => void }[] = [];
  onEnter: (() => void) | null = null;
  onExpand: ((request: PocketExpandRequest) => void) | null = null;
  private listeners = new Set<() => void>();
  subscribe = (listener: () => void): (() => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener); };
  constructor(library: PocketLibrary) { this.library = library; }
  get photos(): PocketPhoto[] {
    if (this.albumId === "session") return [...this.sessions].reverse().map(p => ({ id: p.id, source: "session", albumId: "session", url: p.dataUrl, thumbnailUrl: p.dataUrl, title: "", alt: "本次会话的模拟照片" }));
    return this.library.photos.filter(p => this.albumId === null || p.albumId === this.albumId).map(p => ({ id: p.id, source: "website", albumId: p.albumId, url: "/media/" + encodeURIComponent(p.image), thumbnailUrl: "/camera-thumbnails/" + encodeURIComponent(p.id) + ".webp?image=" + encodeURIComponent(p.image), title: p.title, alt: p.alt }));
  }
  get index(): number { const index = this.photos.findIndex(p => p.id === this.photoId); return index < 0 ? 0 : index; }
  get current(): PocketPhoto | null { return this.photos[this.index] ?? null; }
  get albums(): { id: string; name: string; count: number; cover: PocketPhoto | null }[] {
    const albums: { id: string; name: string; count: number; cover: PocketPhoto | null }[] = this.library.albums.map(album => {
      const photos = this.library.photos.filter(p => p.albumId === album.id);
      const cover = photos.find(p => p.id === album.coverPhotoId) ?? photos[0];
      return { id: album.id, name: album.name, count: photos.length, cover: cover ? { id: cover.id, source: "website" as const, albumId: album.id, url: "/media/" + encodeURIComponent(cover.image), thumbnailUrl: "/camera-thumbnails/" + encodeURIComponent(cover.id) + ".webp?image=" + encodeURIComponent(cover.image), title: cover.title, alt: cover.alt } : null };
    });
    if (this.sessions.length) { const latest = this.sessions[this.sessions.length - 1]; albums.unshift({ id: "session", name: "本次拍摄 · 临时", count: this.sessions.length, cover: { id: latest.id, source: "session", albumId: "session", url: latest.dataUrl, thumbnailUrl: latest.dataUrl, title: "", alt: "最近模拟照片" } }); }
    return albums;
  }
  changed(): void { this.revision++; this.listeners.forEach(listener => listener()); }
  updateLibrary(library: PocketLibrary): void {
    this.library = library;
    if (this.albumId !== null && this.albumId !== "session" && !library.albums.some(a => a.id === this.albumId)) { this.albumId = null; this.mode = this.mode === "viewfinder" ? "viewfinder" : "albums"; }
    if (this.photoId && !this.photos.some(p => p.id === this.photoId)) this.photoId = this.photos[0]?.id ?? null;
    this.changed();
  }
  openRecent(): void {
    this.albumId = this.sessions.length ? "session" : null; this.photoId = this.photos[0]?.id ?? null;
    this.transition = "enter"; this.slide = 0; this.target = 1; this.dragging = false; this.changed();
  }
  enter(latest = true): void {
    if (latest) { this.albumId = this.sessions.length ? "session" : null; this.photoId = this.photos[0]?.id ?? null; }
    this.mode = "photo"; this.detail = false; this.changed(); this.onEnter?.();
  }
  browse(direction: number): void {
    if (this.photos.length < 2) return;
    this.photoId = this.photos[(this.index + direction + this.photos.length) % this.photos.length].id;
    this.detail = false; this.changed();
  }
  selectAlbum(id: string): void { this.albumId = id; this.page = 0; this.mode = "album-photos"; this.detail = false; this.changed(); }
  selectPhoto(id: string): void { this.photoId = id; this.mode = "photo"; this.detail = false; this.changed(); }
  showAlbums(): void { this.mode = "albums"; this.page = 0; this.detail = false; this.changed(); }
  back(): boolean {
    const pending = this.transition !== null;
    this.cancel();
    if (this.detail) this.detail = false;
    else if (this.mode === "album-photos") this.mode = "albums";
    else if (this.mode === "photo" && this.albumId !== null) { this.mode = "album-photos"; this.page = 0; }
    else if (this.mode !== "viewfinder") this.mode = "viewfinder";
    else { if (pending) this.changed(); return pending; }
    this.changed(); return true;
  }
  viewfinder(): void { this.cancel(); this.transition = null; this.slide = 0; this.mode = "viewfinder"; this.detail = false; this.changed(); }
  requestExpand(): void {
    const photo = this.current;
    if (this.onExpand) { this.onExpand({ source: photo?.source ?? "website", albumId: this.albumId, photoId: photo?.id ?? null, kind: "photo" }); return; }
    this.detail = !this.detail; this.changed();
  }
  expandAlbum(id: string): void {
    if (!this.onExpand) { this.selectAlbum(id); return; }
    const album = this.albums.find(item => item.id === id);
    if (album) this.onExpand({ source: id === "session" ? "session" : "website", albumId: id, photoId: album.cover?.id ?? null, kind: "photo" });
  }
  expandDirectory(): void {
    const cover = this.albums.find(album => album.cover)?.cover;
    this.onExpand?.({ source: cover?.source ?? "website", albumId: null, photoId: cover?.id ?? null, kind: "directory" });
  }
  setTapRegions(regions: typeof this.taps): void { this.taps = regions; }
  down(point: ScreenPoint): void { if (this.transition && !this.dragging) return; this.start = point; this.moved = false; this.dragging = true; }
  move(point: ScreenPoint): void {
    if (!this.start) return;
    const dx = point.x - this.start.x, dy = point.y - this.start.y;
    if (!this.moved && Math.hypot(dx, dy) < .035) return;
    this.moved = true;
    if (Math.abs(dy) > Math.abs(dx) * 1.4 && !this.transition) return;
    if (this.transition === "enter") { this.slide = Math.max(0, Math.min(1, dx / .65)); this.changed(); }
    else if (this.transition === "exit") { this.slide = Math.max(0, Math.min(1, -dx / .65)); this.changed(); }
    else if (this.transition === "photo") { this.slide = Math.max(-1, Math.min(1, dx)); this.changed(); }
    else if (this.mode === "viewfinder" && this.start.x <= .22 && dx > 0) { if (!this.transition) { this.albumId = this.sessions.length ? "session" : null; this.photoId = this.photos[0]?.id ?? null; } this.transition = "enter"; this.slide = Math.min(1, dx / .65); this.changed(); }
    else if (this.mode === "photo" && this.start.x >= .78 && dx < 0) { this.transition = "exit"; this.slide = Math.min(1, -dx / .65); this.changed(); }
    else if (this.mode === "photo") { this.transition = "photo"; this.slide = Math.max(-1, Math.min(1, dx)); this.changed(); }
  }
  up(point: ScreenPoint, cancelled: boolean): void {
    if (!this.start) return;
    this.dragging = false;
    if (this.transition) {
      const committed = !cancelled && (this.transition !== "photo" ? this.slide >= .28 : Math.abs(this.slide) >= .18 && this.photos.length > 1);
      this.target = committed ? (this.transition !== "photo" ? 1 : Math.sign(this.slide)) : 0;
    } else if (!cancelled && !this.moved) {
      const hit = this.taps.find(r => point.x >= r.x && point.x <= r.x + r.width && point.y >= r.y && point.y <= r.y + r.height);
      hit?.action();
    }
    this.start = null; this.changed();
  }
  cancel(): void { this.start = null; this.dragging = false; this.target = 0; if (this.transition) this.changed(); }
  step(seconds: number, reduced: boolean): void {
    if (!this.transition || this.dragging) return;
    this.slide += (this.target - this.slide) * (reduced ? 1 : 1 - Math.exp(-Math.min(seconds, .05) / .045));
    if (Math.abs(this.target - this.slide) < .003) {
      const transition = this.transition, target = this.target; this.transition = null; this.slide = 0;
      if (target !== 0) { if (transition === "enter") this.enter(); else if (transition === "exit") this.viewfinder(); else this.browse(target < 0 ? 1 : -1); }
    }
    this.changed();
  }
  key(key: string): boolean {
    if (key === "Escape") return this.back();
    if (this.mode === "viewfinder") return false;
    if (key === "ArrowLeft" || key === "ArrowRight") { if (this.mode === "photo") this.browse(key === "ArrowRight" ? 1 : -1); return true; }
    if (key === "Enter" && this.mode === "photo") { this.requestExpand(); return true; }
    return false;
  }
  snapshot() { return { mode: this.mode, albumId: this.albumId, photoId: this.current?.id ?? null, source: this.current?.source ?? null, index: this.photos.length ? this.index + 1 : 0, count: this.photos.length, albums: this.library.albums.length, detail: this.detail, transition: this.transition, error: this.error }; }
}
