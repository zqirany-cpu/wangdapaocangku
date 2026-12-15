import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { extname } from 'node:path'
import { albumActionSchema } from '@folio/shared'
import { contentDirectory, readPhotoLibrary, resolveMediaFile } from '@folio/shared/server'
import { AlbumRequestError, applyAlbumAction, maxBatchImageBytes } from './album-store.ts'

function json(response: ServerResponse, status: number, data: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(data))
}

async function body(request: IncomingMessage) {
  const limit = Math.ceil(maxBatchImageBytes * 4 / 3) + 128 * 1024
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    total += chunk.length
    if (total > limit) {
      request.resume()
      throw new AlbumRequestError(413, '批量照片最多 20 张，总大小上限为 60 MiB，单张上限为 12 MiB。')
    }
    chunks.push(chunk)
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown }
  catch { throw new AlbumRequestError(400, '请求需要有效的 JSON。') }
}

export async function handleAlbumRequest(request: IncomingMessage, response: ServerResponse, pathname: string, directory: string = contentDirectory) {
  try {
    if (pathname === '/api/albums') {
      if (request.method === 'GET') return json(response, 200, await readPhotoLibrary(directory))
      if (request.method !== 'POST') {
        response.setHeader('Allow', 'GET, POST')
        throw new AlbumRequestError(405, '相册接口支持 GET 和 POST。')
      }
      if (request.headers['x-folio-admin'] !== '1') throw new AlbumRequestError(403, '请求缺少本地管理标识。')
      if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
        throw new AlbumRequestError(415, '相册编辑需要 JSON。')
      const parsed = albumActionSchema.safeParse(await body(request))
      if (!parsed.success) throw new AlbumRequestError(400, '相册命令或字段无效。')
      return json(response, 200, await applyAlbumAction(parsed.data, directory))
    }
    const match = /^\/api\/albums\/media\/([a-z0-9-]+)$/.exec(pathname)
    if (!match) throw new AlbumRequestError(404, '相册接口不存在。')
    if (request.method !== 'GET') {
      response.setHeader('Allow', 'GET')
      throw new AlbumRequestError(405, '图片预览支持 GET。')
    }
    const photo = (await readPhotoLibrary(directory)).photos.find(item => item.id === match[1])
    if (!photo) throw new AlbumRequestError(404, '照片不存在。')
    const types: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif' }
    const mime = types[extname(photo.image).toLowerCase()]
    if (!mime) throw new AlbumRequestError(415, '图片格式无法预览。')
    const bytes = await readFile(await resolveMediaFile(photo.image, directory))
    response.writeHead(200, { 'Content-Type': mime, 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin', 'Cache-Control': 'no-store' })
    response.end(bytes)
  } catch (error) {
    if (error instanceof AlbumRequestError) return json(response, error.status, { error: error.message })
    console.error(error)
    json(response, 500, { error: '相册读写失败，请检查终端中的错误信息。' })
  }
}
