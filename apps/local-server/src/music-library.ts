import { createHash } from 'node:crypto';
import { writeFile, mkdir } from 'node:fs/promises';
import { extname, join } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import sharp from 'sharp';
import { parseFile, selectCover } from 'music-metadata';
import { mediaSchema, musicAlbumsSchema, trackSchema } from '@folio/shared';
import { loadContent, resolveMediaFile } from '@folio/shared/server';
import { atomicJson, EditorError, serialize } from './editor-store.ts';

export const musicLibrarySchema = z.strictObject({ music: z.array(trackSchema), musicAlbums: musicAlbumsSchema });
export type MusicLibrary = z.infer<typeof musicLibrarySchema>;
export async function readMusicLibrary(directory: string): Promise<MusicLibrary> {
  const content = await loadContent(directory); return { music: content.music, musicAlbums: content.musicAlbums };
}
export async function saveMusicLibrary(directory: string, input: unknown) {
  const value = z.strictObject({ music: z.array(trackSchema), musicAlbums: musicAlbumsSchema, expected: musicLibrarySchema }).parse(input);
  if (new Set(value.music.map(track => track.id)).size !== value.music.length) throw new EditorError(400, '歌曲标识不能重复。');
  const byId = new Map(value.music.map(track => [track.id, track]));
  for (const album of value.musicAlbums) {
    if (album.trackIds.some(id => !byId.has(id))) throw new EditorError(400, '专辑引用的歌曲不存在。');
    const track = byId.get(album.preview.trackId ?? album.defaultTrackId ?? album.trackIds[0]!);
    if (album.preview.enabled && track?.durationSeconds !== undefined && album.preview.start >= track.durationSeconds)
      throw new EditorError(400, '试听起点必须小于歌曲时长。');
  }
  for (const record of [...value.music, ...value.musicAlbums]) {
    if (record.cover) await resolveMediaFile(record.cover, directory);
    if ('audio' in record && record.audio) await resolveMediaFile(record.audio, directory);
  }
  return serialize(async () => {
    const current = await readMusicLibrary(directory);
    if (!isDeepStrictEqual(current, value.expected)) throw new EditorError(409, '音乐库已被其他窗口修改，请重新读取后保存。');
    const next = { music: value.music, musicAlbums: value.musicAlbums };
    await atomicJson(join(directory, 'music.json'), next.music);
    try { await atomicJson(join(directory, 'music-albums.json'), next.musicAlbums); }
    catch (error) { await atomicJson(join(directory, 'music.json'), current.music); throw error; }
    return next;
  });
}

export async function readMusicMetadata(directory: string, filename: string) {
  mediaSchema.parse(filename);
  if (!['.mp3', '.wav', '.ogg', '.m4a'].includes(extname(filename).toLowerCase())) throw new EditorError(400, '请选择支持的音频文件。');
  const metadata = await parseFile(await resolveMediaFile(filename, directory), { duration: true });
  const result: { title?: string; artist?: string; album?: string; durationSeconds?: number; cover?: string } = {};
  if (metadata.common.title?.trim()) result.title = metadata.common.title.trim();
  if (metadata.common.artist?.trim()) result.artist = metadata.common.artist.trim();
  if (metadata.common.album?.trim()) result.album = metadata.common.album.trim();
  if (metadata.format.duration !== undefined && Number.isFinite(metadata.format.duration) && metadata.format.duration > 0) result.durationSeconds = metadata.format.duration;
  const picture = selectCover(metadata.common.picture);
  if (picture && picture.data.length <= 12 * 1024 * 1024) {
    const image = await sharp(picture.data, { limitInputPixels: 40_000_000 }).rotate().jpeg({ quality: 90 }).toBuffer();
    const cover = 'image-' + createHash('sha256').update(image).digest('hex').slice(0, 32) + '.jpg';
    await mkdir(join(directory, 'media', 'images'), { recursive: true });
    try { await writeFile(join(directory, 'media', 'images', cover), image, { flag: 'wx' }); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
    result.cover = cover;
  }
  return result;
}

export async function handleMusicLibraryRequest(request: IncomingMessage, response: ServerResponse, path: string, directory: string) {
  const reply = (status: number, value: unknown) => { response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); response.end(JSON.stringify(value)); };
  try {
    if (request.method === 'GET' && path === '/api/editor/music-library') return reply(200, await readMusicLibrary(directory));
    if (request.method !== (path === '/api/editor/music-metadata' ? 'POST' : 'PUT')) return reply(405, { error: '不支持的音乐管理操作。' });
    if (request.headers['x-folio-admin'] !== '1') throw new EditorError(403, '缺少本地管理标识。');
    if (request.headers['content-type']?.split(';')[0] !== 'application/json') throw new EditorError(415, '请提交 JSON。');
    const chunks: Buffer[] = []; let length = 0;
    for await (const chunk of request.iterator({ destroyOnReturn: false })) { length += chunk.length; if (length > 2 * 1024 * 1024) { request.resume(); throw new EditorError(413, '音乐库内容过大。'); } chunks.push(chunk); }
    let body: unknown;
    try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new EditorError(400, '无效的 JSON。'); }
    if (path === '/api/editor/music-metadata') {
      const input = z.strictObject({ filename: mediaSchema }).parse(body);
      return reply(200, await readMusicMetadata(directory, input.filename));
    }
    return reply(200, await saveMusicLibrary(directory, body));
  } catch (error) {
    if (error instanceof EditorError) return reply(error.code, { error: error.message });
    if (error instanceof z.ZodError) return reply(400, { error: z.prettifyError(error) });
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return reply(400, { error: '引用的媒体文件不存在。' });
    console.error('Music library:', error); return reply(500, { error: '音乐操作失败，请检查文件或手动填写信息。' });
  }
}
