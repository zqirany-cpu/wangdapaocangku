import { z } from 'zod';

const identifier = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const officialEmbedSchema = z.url().refine(value => {
  const url = new URL(value);
  return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
    ((url.hostname === 'open.spotify.com' && /^\/embed\/(track|album|playlist)\/[A-Za-z0-9]+$/.test(url.pathname)) ||
     (url.hostname === 'w.soundcloud.com' && url.pathname === '/player/' && /^https:\/\/(api\.)?soundcloud\.com\//.test(url.searchParams.get('url') ?? '')) ||
     (url.hostname === 'embed.music.apple.com' && /^\/[a-z]{2}\/(album|playlist)\//.test(url.pathname)));
}, '请填写 Spotify、SoundCloud 或 Apple Music 官方嵌入地址。');

export const playlistSchema = z.strictObject({
  id: identifier, name: z.string().trim().min(1), trackIds: z.array(identifier)
    .refine(ids => new Set(ids).size === ids.length, '播放列表中不能重复添加歌曲。')
});
export const playlistsSchema = z.array(playlistSchema)
  .refine(lists => new Set(lists.map(list => list.id)).size === lists.length, '播放列表标识不能重复。');
export type Playlist = z.infer<typeof playlistSchema>;

export function parseLrc(source: string): Array<{ time: number; text: string }> {
  const result: Array<{ time: number; text: string }> = [];
  for (const line of source.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const matches = [...line.matchAll(/\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g)];
    if (!matches.length) continue;
    const text = line.replace(/\[[^\]]*\]/g, '').trim();
    if (!text) continue;
    for (const match of matches) {
      const minutes = Number(match[1]), seconds = Number(match[2]);
      if (seconds >= 60) throw new Error('歌词时间中的秒必须小于 60。');
      const fraction = match[3] ? Number('0.' + match[3]) : 0;
      result.push({ time: minutes * 60 + seconds + fraction, text });
    }
  }
  if (source.trim() && !result.length) throw new Error('未找到带时间戳的歌词，请上传 LRC 文件。');
  return result.sort((a, b) => a.time - b.time);
}

export function nextMusicIndex(current: number, length: number, direction: number, shuffle: boolean, random = Math.random): number {
  if (length === 0) return -1;
  if (shuffle && length > 1) return (current + 1 + Math.floor(random() * (length - 1))) % length;
  return (current + direction + length) % length;
}
