import { nextMusicIndex, type Track, type PlayerConfig, type MusicAlbum } from '@folio/shared';

export type MusicState = {
  trackId: string | null; playing: boolean; time: number; duration: number;
  volume: number; shuffle: boolean; repeat: 'none' | 'one' | 'all';
  albumId: string | null; auditionAlbumId: string | null; durations: Record<string, number>; error: string;
};
export const initialMusicState: MusicState = { trackId: null, playing: false, time: 0, duration: 0, volume: .7,
  shuffle: false, repeat: 'all', albumId: null, auditionAlbumId: null, durations: {}, error: '' };
type Audition = { albumId: string; trackId: string; start: number; end: number; positioned: boolean };

export class MusicStore {
  audio: HTMLAudioElement;
  mediaUrl: (file: string) => string;
  state = { ...initialMusicState };
  tracks: Track[] = [];
  audition: Audition | null = null;
  auditionStopped = false;
  playVersion = 0;
  defaultsApplied = false;
  constructor(audio: HTMLAudioElement, mediaUrl: (file: string) => string) {
    this.audio = audio; this.mediaUrl = mediaUrl;
    audio.preload = 'none'; audio.volume = this.state.volume;
    for (const event of ['timeupdate', 'loadedmetadata', 'durationchange', 'play', 'pause', 'volumechange']) {
      audio.addEventListener(event, () => {
        const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
        if (this.audition && event === 'loadedmetadata' && !this.audition.positioned) {
          if (duration > 0 && this.audition.start >= duration) { this.stopAudition(); this.update({ error: '试听起点超出歌曲时长。' }); return; }
          this.audition.positioned = true; audio.currentTime = this.audition.start;
        }
        if (this.audition?.positioned && audio.currentTime >= this.audition.end) this.stopAudition();
        this.update({ playing: !audio.paused, time: audio.currentTime, duration, volume: audio.volume,
          durations: duration > 0 && this.state.trackId ? { ...this.state.durations, [this.state.trackId]: duration } : this.state.durations });
      });
    }
    audio.addEventListener('error', () => { this.stopAudition(); this.update({ playing: false, error: '音频无法加载，请检查文件格式与网络。' }); });
    audio.addEventListener('ended', () => {
      if (this.audition || this.auditionStopped) { this.stopAudition(); this.auditionStopped = false; return; }
      if (this.state.repeat === 'one') { this.seek(0); void this.play(); return; }
      const queue = this.queue(), index = queue.findIndex(track => track.id === this.state.trackId);
      if (!this.state.shuffle && this.state.repeat === 'none' && index === queue.length - 1) { this.update({ playing: false }); return; }
      this.next(1);
    });
  }
  update(patch: Partial<MusicState>) { this.state = { ...this.state, ...patch }; for (const listener of this.listeners) listener(this.state); }
  listeners = new Set<(state: MusicState) => void>();
  configure(tracks: Track[]) {
    this.tracks = tracks;
    if (!tracks.some(track => track.id === this.state.trackId)) this.select(this.queue()[0]?.id ?? null, false);
  }
  queue() { return this.tracks.filter(track => track.status === 'published'); }
  current() { return this.tracks.find(track => track.id === this.state.trackId); }
  select(id: string | null, play = true, restart = false) {
    this.playVersion++;
    const wasAudition = this.audition !== null;
    this.stopAudition();
    this.auditionStopped = false;
    const track = this.tracks.find(item => item.id === id);
    if (track && track.id === this.state.trackId) {
      if (restart || wasAudition) { this.audio.currentTime = 0; this.update({ time: 0 }); }
      if (play) void this.play(); return;
    }
    this.audio.pause(); this.audio.removeAttribute('src');
    this.update({ trackId: id, time: 0, duration: 0, playing: false, error: '' });
    if (track && track.source !== 'embed') {
      if (!track.audio) throw new Error('歌曲缺少音频文件。');
      this.audio.src = this.mediaUrl(track.audio); this.audio.currentTime = 0; if (play) void this.play();
    } else this.audio.load();
  }
  async play() {
    const track = this.current(); if (!track || track.source === 'embed') return;
    const version = ++this.playVersion;
    if (!this.audition) this.auditionStopped = false;
    this.update({ error: '' });
    try { await this.audio.play(); }
    catch (error) { if (this.state.trackId === track.id && this.playVersion === version) { this.stopAudition(); this.update({ playing: false, error: error instanceof Error ? error.message : String(error) }); } }
  }
  toggle() { if (this.audio.paused) void this.play(); else { this.playVersion++; this.audio.pause(); } }
  seek(time: number) { if (Number.isFinite(time) && this.state.duration > 0) this.audio.currentTime = Math.min(Math.max(time, 0), this.state.duration); }
  volume(value: number) { this.audio.volume = value; }
  next(direction: number) {
    const queue = this.queue(), index = nextMusicIndex(queue.findIndex(track => track.id === this.state.trackId), queue.length, direction, this.state.shuffle);
    if (index >= 0) this.select(queue[index]!.id);
  }
  album(album: Pick<MusicAlbum, 'id' | 'trackIds' | 'defaultTrackId'>, autoplay = true) {
    this.stopAudition(); this.update({ albumId: album.id });
    const first = this.queue().find(track => track.id === album.defaultTrackId) ?? this.queue().find(track => album.trackIds.includes(track.id));
    this.select(first?.id ?? null, autoplay, true);
  }
  auditionAlbum(album: Pick<MusicAlbum, 'id' | 'trackIds' | 'defaultTrackId' | 'preview'>): boolean {
    this.stopAudition(); this.audio.pause(); this.update({ error: '' });
    if (!album.preview.enabled) return false;
    const id = album.preview.trackId ?? album.defaultTrackId ?? album.trackIds[0];
    const track = this.tracks.find(item => item.id === id && album.trackIds.includes(item.id));
    if (!track || track.source === 'embed' || !track.audio) { this.update({ error: track?.source === 'embed' ? '该平台不支持指定片段试听，可正式进入后使用官方控件。' : '此专辑没有可试听的本地歌曲。' }); return false; }
    const knownDuration = track.id === this.state.trackId && this.state.duration > 0 ? this.state.duration : track.durationSeconds;
    if (knownDuration !== undefined && album.preview.start >= knownDuration) { this.update({ error: '试听起点超出歌曲时长。' }); return false; }
    this.select(track.id, false, true);
    this.audition = { albumId: album.id, trackId: track.id, start: album.preview.start, end: album.preview.start + album.preview.duration, positioned: false };
    this.update({ auditionAlbumId: album.id });
    if (this.state.duration > 0) { this.audio.currentTime = album.preview.start; this.audition.positioned = true; }
    void this.play(); return true;
  }
  stopAudition() {
    if (!this.audition) return;
    this.playVersion++; this.audition = null; this.auditionStopped = true; this.audio.pause(); this.update({ auditionAlbumId: null, playing: false });
  }
  applyDefaults(config: Pick<PlayerConfig, 'defaultVolume' | 'shuffle' | 'repeat'>) {
    if (this.defaultsApplied) return; this.defaultsApplied = true; this.audio.volume = config.defaultVolume;
    this.update({ volume: config.defaultVolume, shuffle: config.shuffle, repeat: config.repeat });
  }
  dispose() { this.stopAudition(); this.audio.pause(); this.audio.removeAttribute('src'); this.audio.load(); this.listeners.clear(); }
}
