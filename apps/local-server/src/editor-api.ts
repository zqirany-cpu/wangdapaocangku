import { randomUUID, createHash } from 'node:crypto'
import { readFile, mkdir, writeFile, readdir, stat } from 'node:fs/promises'
import { join, extname } from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import sharp from 'sharp'
import { z } from 'zod'
import { deskConfigSchema, mediaSchema } from '@folio/shared'
import { filterPublicContent, loadContent, mediaCategory, readDeskConfig, resolveMediaFile } from '@folio/shared/server'
import { EditorError, readBoardDraft, saveBoardDraft, saveBoardLayout, saveModule } from './editor-store.ts'
import { handleMusicLibraryRequest } from './music-library.ts'
import { saveScheduleWindow } from './schedule-window.ts'

const mime: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.lrc': 'text/plain; charset=utf-8' }
export async function readBody(request: IncomingMessage, limit = 2 * 1024 * 1024) {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') throw new EditorError(415, '请提交 JSON。')
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > limit) { request.resume(); throw new EditorError(413, '文件或内容超过大小限制。') }
    chunks.push(chunk)
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) }
  catch { throw new EditorError(400, '无效的 JSON。') }
}
export async function saveUpload(directory: string, input: unknown) {
  const value = z.strictObject({ kind: z.enum(['image', 'audio', 'lyrics']), filename: z.string().min(1), base64: z.string().min(1) }).parse(input)
  const extension = extname(value.filename).toLowerCase()
  const allowed = value.kind === 'image' ? ['.jpg', '.jpeg', '.png', '.webp'] : value.kind === 'audio' ? ['.mp3', '.wav', '.ogg', '.m4a'] : ['.lrc']
  if (!allowed.includes(extension) || !/^[A-Za-z0-9+/]+={0,2}$/.test(value.base64)) throw new EditorError(400, '文件格式或编码不支持。')
  const data = Buffer.from(value.base64, 'base64')
  if (!data.length || data.length > (value.kind === 'audio' ? 60 : 12) * 1024 * 1024) throw new EditorError(413, '图片最多 12 MiB，音频最多 60 MiB。')
  if (value.kind === 'image') {
    const metadata = await sharp(data, { limitInputPixels: 40_000_000 }).metadata()
    if (!['jpeg', 'png', 'webp'].includes(String(metadata.format))) throw new EditorError(400, '图片无法解码。')
  } else if (value.kind === 'audio') {
    const signature = data.subarray(0, 12)
    const valid = extension === '.wav' ? signature.toString('ascii', 0, 4) === 'RIFF' && signature.toString('ascii', 8, 12) === 'WAVE' :
      extension === '.ogg' ? signature.toString('ascii', 0, 4) === 'OggS' : extension === '.m4a' ? signature.toString('ascii', 4, 8) === 'ftyp' :
      signature.toString('ascii', 0, 3) === 'ID3' || (signature[0] === 255 && (signature[1]! & 224) === 224)
    if (!valid) throw new EditorError(400, '音频内容与文件格式不符。')
  }
  if (value.kind === 'audio') {
    const hash = createHash('sha256').update(data).digest('hex')
    for (const file of await readdir(join(directory, 'media'), { recursive: true, withFileTypes: true })) {
      if (!file.isFile() || !['.mp3', '.wav', '.ogg', '.m4a'].includes(extname(file.name).toLowerCase())) continue
      const candidate = join(file.parentPath, file.name)
      if ((await stat(candidate)).size === data.length && createHash('sha256').update(await readFile(candidate)).digest('hex') === hash) return { filename: file.name }
    }
  }
  const filename = `${value.kind}-${value.kind === 'audio' ? createHash('sha256').update(data).digest('hex') : randomUUID()}${extension}`
  const folder = join(directory, 'media', mediaCategory(filename))
  await mkdir(folder, { recursive: true })
  try { await writeFile(join(folder, filename), data, { flag: 'wx' }) }
  catch (error) { if (value.kind !== 'audio' || (error as NodeJS.ErrnoException).code !== 'EEXIST') throw error }
  return { filename }
}
export async function handleEditorRequest(request: IncomingMessage, response: ServerResponse, path: string, directory: string) {
  if (path === '/api/editor/music-library' || path === '/api/editor/music-metadata') return handleMusicLibraryRequest(request, response, path, directory)
  const reply = (code: number, value: unknown) => {
    response.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
    response.end(JSON.stringify(value))
  }
  try {
    if (path === '/api/editor/preview-content' && request.method === 'GET') return reply(200, filterPublicContent(await loadContent(directory)))
    if (path === '/api/editor/china-regions' && request.method === 'GET') return reply(200, { regions: JSON.parse(await readFile(new URL('./data/china-regions.json', import.meta.url), 'utf8')) })
    if (path === '/api/editor/cities' && request.method === 'GET') {
      const name = new URL(request.url!, 'http://127.0.0.1').searchParams.get('name')
      if (!name?.trim() || name.length > 120) throw new EditorError(400, '请输入有效城市名。')
      const query = new URLSearchParams({ name, count: '8', language: 'zh', format: 'json' })
      const result = await fetch('https://geocoding-api.open-meteo.com/v1/search?' + query, { signal: AbortSignal.timeout(8000) })
      if (!result.ok) throw new EditorError(502, '城市查询服务暂时不可用。')
      const data = await result.json() as { results?: unknown[] }
      return reply(200, { results: data.results === undefined ? [] : data.results })
    }
    if (path === '/api/editor/playlists') return reply(410, { error: '已改为所有公开歌曲的统一队列，请使用音乐管理。' })
    if (path.startsWith('/api/editor/media/') && request.method === 'GET') {
      const filename = mediaSchema.parse(decodeURIComponent(path.slice('/api/editor/media/'.length)))
      const data = await readFile(await resolveMediaFile(filename, directory))
      response.writeHead(200, { 'Content-Type': mime[extname(filename).toLowerCase()] ?? 'application/octet-stream', 'Content-Length': String(data.length), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
      return response.end(data)
    }
    if (path === '/api/editor/desk' && request.method === 'GET') return reply(200, await readDeskConfig(directory))
    if (path === '/api/editor/board-draft' && request.method === 'GET') return reply(200, await readBoardDraft(directory))
    if (!['PUT', 'POST'].includes(String(request.method))) return reply(405, { error: '请使用编辑器保存接口。' })
    if (request.headers['x-folio-admin'] !== '1') return reply(403, { error: '缺少本地管理标识。' })
    const body = await readBody(request, path === '/api/editor/upload' ? 85 * 1024 * 1024 : 2 * 1024 * 1024)
    if (path === '/api/editor/desk' && request.method === 'PUT') {
      const parsed = deskConfigSchema.parse(body)
      await writeFile(join(directory, 'desk.json'), JSON.stringify(parsed, null, 2) + '\n', 'utf8')
      return reply(200, parsed)
    }
    if (path === '/api/editor/upload' && request.method === 'POST') return reply(201, await saveUpload(directory, body))
    if (path === '/api/editor/board-draft' && request.method === 'PUT') return reply(200, await saveBoardDraft(directory, body))
    if (path === '/api/editor/board-layout' && request.method === 'PUT') return reply(200, await saveBoardLayout(directory, body))
    if (path === '/api/editor/schedule-window' && request.method === 'PUT') return reply(200, await saveScheduleWindow(directory, body))
    if (request.method !== 'PUT') return reply(405, { error: '请使用 PUT 保存。' })
    const input = z.strictObject({ records: z.unknown(), expected: z.unknown() }).parse(body)
    if (!Object.hasOwn(body, 'expected')) throw new EditorError(400, '保存需要原始版本。')
    return reply(200, { records: await saveModule(directory, path.slice('/api/editor/'.length), input.records, input.expected) })
  } catch (error) {
    if (error instanceof z.ZodError) return reply(400, { error: z.prettifyError(error) })
    if (error instanceof EditorError) return reply(error.code, { error: error.message })
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return reply(404, { error: '媒体文件不存在。' })
    console.error(error)
    return reply(500, { error: '本地保存失败，请检查文件和服务日志。' })
  }
}
